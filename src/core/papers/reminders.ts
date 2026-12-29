import { addDays, addMonths, dayOf, daysBetween, formatOn, lastDayOf } from '../days.ts';
import { toKm } from '../format.ts';
import { isDoneWith, jobOf, type JobId } from '../jobs.ts';
import { kmOn } from '../mileage.ts';
import type { CarNow } from '../now.ts';
import { cameIn, changed, only, type Filled, type Piece, type Todo, type Work } from '../records.ts';
import { cut, ended, firstLine } from '../words.ts';
import type { Visit } from './paper.ts';
import { dayIn, type Day } from './table-days.ts';

/**
 * What a shop wants to do next, as reminders that still make sense when the receipt is an old one: they have the name of
 * the job, and 'in 4 months' counts from the day of the visit.
 */

type Due = NonNullable<Todo['due']>;

/** One for the list. `last` is what an older paper had said about the same thing. The newest word counts. */
export interface Advised {
  todo: Filled<'to-do'>;
  last?: Todo | undefined;
}

export const MOST_REMINDERS = 5;
/** Days after which advice is history. The log would show a job that has been done since, so that can wait longer. */
const OLD = { job: 3 * 365, other: 365 };
/** Days after which nobody has to be told any more, like that a sticker has run out. */
const OVER = 30;
/** Kilometers after the visit within which something still belongs to its work, like tightening the lug nuts once more. */
const SOON = 805;

/** It tells when the next service is due, and the care plan does that better. */
const NEXT = /\bnext\b.*\b(service|due|visit|oil|change|appointment)\b|\b(due|return)\b.*\d/i;
/** These are good until a day that only the paper tells. */
const EXPIRING: ReadonlySet<string | undefined> = new Set<JobId>(['registration', 'inspection', 'insurance']);
/** 'about 40% left': nobody has to do anything yet. */
const FINE = /\d ?(?:%|percent|mm|\/32)[^.]{0,20}\b(?:left|remaining)\b|(?<!\b(?:not|no|n’t|n't) )\b(?:fine|good|ok|okay|healthy)\b/i;
const ADVISED = /^(?:recommend(?:ed|ation)?|advised?|declined|not done(?: today)?)\b[^:.]{0,30}:\s*/i;

/** Read well enough that no letter of it should be wrong. */
export const isClear = (from: readonly Piece[], least = 0.8) => from.every(({ sure = 1 }) => sure >= least);

/** What the shop wants to do next, as long as that is news. `settled` are reminders that this work has just taken care of. */
export function advisedBy(visit: Visit, work: Work, now: CarNow, settled: readonly Todo[]): Advised[] {
  const { on } = work;
  const { items, mileage, today } = now.care;
  const start = { on, km: work.odometer ?? kmOn(mileage, on), ...readingOf(visit) };
  const age = daysBetween(on, today);
  const works = only(now.entries, 'work').filter((one) => lastDayOf(one.on) >= on);
  const todos = only(now.entries, 'to-do').filter(({ buy }) => !buy).map((todo) => settled.find(({ id }) => id === todo.id) ?? todo);

  const isDone = (job: JobId) => isDoneWith(job, { jobs: visit.jobs.map(({ value }) => value) }) || works.some((one) => isDoneWith(job, one));
  const isPlanned = (job: JobId) => items.some((item) => item.job.id === job && (item.state === 'asked' || item.state === 'due' || item.state === 'soon' || item.state === 'off'));
  const isForPlan = (text: string, job?: JobId) => NEXT.test(text) && (!job || items.some((item) => item.job.id === job && item.every !== null));

  const advised = visit.advice.flatMap(({ text, job, from }): Advised[] => {
    // It is read out loud every time the car is opened, so it can't have misread words in it.
    if (!isClear(from)) return [];
    const words = text.replace(ADVISED, '').replace(/\.$/, '');
    const { due, rest, isSoon } = dueIn(words, start);
    const name = job && jobOf(job)?.name;
    const known = todos.filter((todo) => (job ? todo.job === job : !todo.job));

    if (job && name && EXPIRING.has(job)) {
      const until = due?.on;
      if (!until || daysBetween(lastDayOf(until), today) > OVER || known.some((todo) => (todo.due?.on ?? '') >= until)) return [];
      if (works.some((one) => one.on > on && one.jobs.includes(job) && lastDayOf(until) <= addDays(one.on, 60))) return [];
      return [{ todo: { by: 'owner', text: name, job, due: { on: until } }, last: known.find(isFromPaper) }];
    }

    if (age > (job ? OLD.job : OLD.other) || (isSoon && age > OVER) || isForPlan(text, job) || (job && (isPlanned(job) || isDone(job)))) return [];
    const isFine = !due && FINE.test(words);
    const title = name && !isFine ? name : firstLine(isFine ? words : rest);
    const same = job ? known : known.filter((todo) => firstLine(todo.text) === title);
    const last = same.find(({ done }) => !done);
    if (same.some(({ done }) => done && done >= on) || (last && (!isFromPaper(last) || listedOn(last, now) >= on))) return [];
    const said = title === words ? `The shop said so on ${formatOn(on)}.` : `The shop said on ${formatOn(on)}: ${ended(words)}`;
    return [{ todo: { by: 'owner', text: cut(`${title}\n${said}`, 500)!, job, due: due ?? (isFine ? undefined : last?.due) }, last }];
  });
  const isFirst = ({ todo: { job, text } }: Advised, index: number) => advised.findIndex(({ todo }) => (job ? todo.job === job : todo.text === text)) === index;
  return advised.filter(isFirst).slice(0, MOST_REMINDERS);
}

/** It came with a paper, and its owner hasn't changed it since. */
export const isFromPaper = ({ done, papers, auto }: Todo): boolean => !done && !!papers?.length && !!auto && !auto.touched;

/** Reminders that this work takes care of. An old receipt says nothing about what was put on the list since. */
export function settledBy(work: Work, jobs: readonly string[], now: CarNow): Todo[] {
  return only(now.entries, 'to-do')
    .filter((todo) => !todo.done && !todo.buy && !!todo.job && isDoneWith(todo.job, { jobs }) && listedOn(todo, now) <= work.on && !isForLater(todo, work))
    // With the moment of the work, so that it can be opened again if that goes.
    .map((todo) => changed(todo, { done: work.on }, new Date(work.at)));
}

/** Since when it is on the list. What came from a paper is as old as the paper. */
function listedOn(todo: Todo, { entries }: CarNow): string {
  const day = dayOf(new Date(cameIn(todo)));
  const visits = entries.filter((entry): entry is Work => entry.kind === 'work' && !!entry.papers?.some((paper) => todo.papers?.includes(paper)));
  return [day, ...visits.map(({ on }) => on)].sort()[0]!;
}

/** The next oil change stays on the list when this one is done. */
const isForLater = ({ due }: Todo, { on, odometer }: Work): boolean =>
  (!!due?.on && lastDayOf(due.on) > addDays(on, 60)) || (due?.odometer !== undefined && odometer !== undefined && due.odometer > odometer + 3000);

/** The visit that it counts from, and how this paper writes a day and a distance. */
interface Start {
  on: string;
  km: number | null;
  isDayFirst: boolean;
  units: 'us' | 'metric' | null;
}

function readingOf({ on, odometer }: Visit): Pick<Start, 'isDayFirst' | 'units'> {
  const textOf = (said: { from: readonly Piece[] } | undefined) => said?.from.map(({ text }) => text).join(' ') ?? '';
  const pair = dayIn(textOf(on))?.day.pair;
  const digits = textOf(odometer).replace(/(\d)[,. ](?=\d{3}\b)/g, '$1');
  return {
    isDayFirst: !!pair && pair[0] !== pair[1] && Number(on!.value.slice(5, 7)) === pair[1],
    units: !/\d{3}/.test(digits) ? null : digits.includes(String(Math.round(odometer!.value))) ? 'metric' : 'us',
  };
}

const AMOUNT = String.raw`(\d{1,3}(?:,\d{3})+|\d+)( ?k\b)?`;
/** '5,000 miles', '3-5k miles', '105K', '2,000 mi left' */
const DISTANCE = new RegExp(String.raw`(?<![\w.,/$#-])${AMOUNT}(?: ?(?:-|–|to) ?${AMOUNT})?(?: (more|additional|extra))?(?: ?(mi(?:les?)?|kms?|kilometers?)\b)?(?: (more|left|remaining|to go)\b)?`, 'gi');
/** '4 months', 'a year', '3 to 4 weeks' */
const SPAN = /(?<![\w.,/$#-])(\d{1,2}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: ?(?:-|–|to|or) ?\d{1,2})?(?: (more|additional))? ?(day|week|wk|month|mo|year|yr)s?\b/gi;
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** The word in front of a number, or in front of the other one that it stands with: 'in 3 months or 3,000 miles'. */
const LEAD = /\b(every|per|within|in|after|for|another|next|at|by|before|until|due)\b(?:\W|\b(?:the|about|around|approx(?:imately)?|another|next|at least|only|up to|roughly|or|and|an?|\d+k?|miles?|mi|km|months?|years?|weeks?|days?)\b)*$/i;
/** It counts from the visit, and not from when the car was new. */
const FROM_THEN = /^(?:within|in|after|for|another|next)$/i;
/** '30,000 mile service' is a name. */
const NAMED = /^[- ]?(?:service|interval|maintenance|check|inspection|warranty|tune)/i;

/** When it is due, and the words without that. */
function dueIn(text: string, start: Start): { due?: Due | undefined; rest: string; isSoon: boolean } {
  const due: Due = {};
  const places: [from: number, to: number][] = [];
  const isName = ({ index, 0: words }: RegExpExecArray) => NAMED.test(text.slice(index + words.length));
  const leadOf = ({ index }: RegExpExecArray) => LEAD.exec(text.slice(0, index));
  let isSoon = false;

  for (const found of text.matchAll(DISTANCE)) {
    const [words, amount = '', isThousand, , areThousand, more, unit, left] = found;
    const lead = leadOf(found);
    if (start.km === null || due.odometer !== undefined || isName(found) || /^(?:every|per)$/i.test(lead?.[1] ?? '')) continue;
    const isFromThen = !!more || !!left || FROM_THEN.test(lead?.[1] ?? '');
    // '3 mm' and '2027' are no distances.
    if (!unit && (isFromThen || !(isThousand || amount.includes(',')))) continue;
    const count = Number(amount.replaceAll(',', '')) * (isThousand || areThousand ? 1000 : 1);
    const km = (unit ? [/^k/i.test(unit) ? 'metric' as const : 'us' as const] : start.units ? [start.units] : ['metric' as const, 'us' as const])
      .map((units) => toKm(count, units)).find((one) => isFromThen || (one > start.km! && one < start.km! + 160_000));
    if (km === undefined) continue;
    due.odometer = Math.round((isFromThen ? start.km + km : km) * 10) / 10;
    isSoon = isFromThen && km <= SOON;
    places.push([lead?.index ?? found.index, found.index + words.length]);
  }

  for (const found of text.matchAll(SPAN)) {
    const [words, amount = '', more, unit = ''] = found;
    const lead = leadOf(found);
    if (due.on || isName(found) || !(more || FROM_THEN.test(lead?.[1] ?? ''))) continue;
    const count = /^an?$/i.test(amount) ? 1 : NUMBERS.indexOf(amount.toLowerCase()) + 1 || Number(amount);
    due.on = /^[ym]/i.test(unit) ? addMonths(start.on, count * (/^y/i.test(unit) ? 12 : 1)) : addDays(start.on, count * (/^w/i.test(unit) ? 7 : 1));
    places.push([lead?.index ?? found.index, found.index + words.length]);
  }

  for (let at = 0, found; !due.on && (found = dayIn(text.slice(at))); at += found.to) {
    const day = written(found.day, start.isDayFirst);
    if (!day || day <= addDays(start.on, 7)) continue;
    due.on = day;
    const lead = /\b(?:by|on|before|until|due|expires?)\b\W*$/i.exec(text.slice(0, at + found.from));
    places.push([lead?.index ?? at + found.from, at + found.to]);
  }

  if (places.length === 0) return { rest: text, isSoon };
  const rest = [...text].filter((_, index) => !places.some(([from, to]) => index >= from && index < to)).join('').replace(/\s+/g, ' ').replace(/(?:[\s,;]*\b(?:or|and|good|fine)\b)?[\s,;:.–-]*$/i, '');
  return { due, rest: /\p{L}{2,}\W+\p{L}{2,}/u.test(rest) ? rest : text, isSoon };
}

function written({ year, month, date, pair }: Day, isDayFirst: boolean): string | undefined {
  const [m, d] = !pair ? [month, date] : pair[0] > 12 || (isDayFirst && pair[1] <= 12) ? [pair[1], pair[0]] : pair;
  return year && m ? [year, m, d].filter((part) => part !== undefined).map((part) => String(part).padStart(2, '0')).join('-') : undefined;
}
