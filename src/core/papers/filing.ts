import { daysBetween, isDay, lastDayOf, mayBeSame } from '../days.ts';
import { settledItems } from '../finder/bought.ts';
import { formatMoney } from '../format.ts';
import { jobOf, jobsFor, type JobId } from '../jobs.ts';
import { openNoticed } from '../logbook.ts';
import { contradicts, kmOn } from '../mileage.ts';
import { firstYear } from '../name.ts';
import type { CarNow } from '../now.ts';
import { changed, freeMoment, newEntry, only, type Entry, type EntryKind, type EntryOf, type Filled, type Fuel, type Money, type NoticedEntry, type Todo, type Work } from '../records.ts';
import { causesFor, symptomOf } from '../symptoms.ts';
import { cut, ended, firstLine } from '../words.ts';
import type { Said, Visit } from './paper.ts';
import { advisedBy, isClear, MOST_REMINDERS, settledBy } from './reminders.ts';
import { isSameShop, twinOf, twinWithoutDay, workNumbered } from './twins.ts';

/**
 * Turns what a paper says into entries of the log, without asking wherever the paper and the log leave no doubt. What
 * wasn't clear stays out and is named, because a wrong day or mileage would put the whole care plan wrong.
 */

export type Question =
  /** `choices` are the days it could be. */
  | { ask: 'day'; choices: string[] }
  /** Nothing on it could be told for sure. `choices` are jobs that it could be. */
  | { ask: 'work'; choices: JobId[] }
  /** A fill-up without a readable amount. */
  | { ask: 'fuel' }
  /** It is an estimate, and the log has no work that fits. */
  | { ask: 'done' }
  /** Parts were bought, and the log has no work that fits. */
  | { ask: 'fitted' }
  /** Nobody can tell what it is. */
  | { ask: 'what' };

/** What the owner said to these. */
export interface Answers {
  on?: string | undefined;
  jobs?: readonly JobId[] | undefined;
  title?: string | undefined;
  /** Whether the offered work was done or the parts are in the car. */
  done?: boolean | undefined;
}

export interface Filed {
  /** The one that the paper is about. */
  entry: Entry;
  /** It was in the log before, so the paper only went to it. */
  known: boolean;
  /** All that has to be saved, new and changed ones. */
  entries: Entry[];
}

/** It stays without an entry, and nobody has to do anything about it. */
export interface Kept {
  kept: true;
}

/** An offer this old has either been taken or it doesn't matter any more. */
const OLD = 365;

export function fileVisit(visit: Visit, papers: readonly string[], now: CarNow, at: Date, answers: Answers = {}): Filed | Kept | Question {
  const desk = { visit, papers, now, at, answers };
  switch (visit.is) {
    case 'work': return fileWork(desk);
    case 'fuel': return fileFuel(desk);
    case 'estimate': return fileOffer(desk);
    case 'parts': return fileParts(desk);
    case 'other': return answers.jobs?.length || answers.title ? fileWork(desk) : (slipOf(desk) ?? { ask: 'what' });
  }
}

interface Desk {
  visit: Visit;
  papers: readonly string[];
  now: CarNow;
  at: Date;
  answers: Answers;
}

function fileWork(desk: Desk): Filed | Question {
  const { visit, papers, now } = desk;
  const { jobs, open, isOpen, title, more } = workIn(desk);
  const number = visit.number && { ...visit.number, isApart: now.papers.some(({ id, apart }) => apart && papers.includes(id)) };
  const done = { jobs, title, doneBy: visit.is === 'work' ? 'shop' as const : undefined, shop: cut(visit.shop?.value, 120), cost: visit.cost?.sure ? visit.cost.value : undefined };

  const said = dayIn(desk);
  const isClear = !('ask' in said) && said.sure;
  const known = isClear ? null : twinWithoutDay({ ...done, odometer: visit.odometer?.sure ? visit.odometer.value : undefined }, number, now);
  const day = known ? { on: known.on, sure: true, choices: [] } : said;
  if ('ask' in day) return day;

  const { on } = day;
  const { km, isOpen: isMileageOpen } = mileageIn(visit.odometer, on, now);
  const unsure = [!day.sure && 'on', isOpen && 'jobs', isMileageOpen && 'odometer', visit.shop && !visit.shop.sure && 'shop', visit.cost && !visit.cost.sure && 'cost'].filter((field) => field !== false && field !== undefined);
  const read: Filled<'work'> = {
    by: 'owner', on, odometer: km, ...done,
    parts: partsText(visit.parts.filter(({ sure }) => sure)),
    text: textBeside({ more, advice: visit.advice }),
  };

  const twin = known ?? twinOf(read, number, now);
  if (!twin && jobs.length === 0 && !title) return { ask: 'work', choices: open };
  // With two more things unclear, the entry would be a guess. Its owner has the paper in front of them.
  if (!twin && !day.sure && unsure.length > 2) return { ask: 'day', choices: day.choices };
  const work = twin ? filledUp(twin, read, papers, unsure) : fresh('work', { ...read, papers: [...papers], auto: unsure.length > 0 ? { unsure } : {} }, desk);
  const added = work.jobs.filter((job) => !twin?.jobs.includes(job));
  const bought = settledItems({ lines: partsOf(visit), jobs: added, on: work.on, done: true }, now);
  const settled = settledBy(work, added, now);
  return { entry: work, known: !!twin, entries: [work, ...bought, ...settled, ...remindersFrom(visit, work, { ...desk, settled })] };
}

/** What the card reader printed says only when and how much, and that is enough to find the work it paid for. */
function slipOf({ visit: { on, cost }, papers, now }: Desk): Filed | null {
  const day = likelyDay(on);
  if (!day || !cost?.sure) return null;
  const work = only(now.entries, 'work').find((one) => one.on === day && isSameSum(one.cost, cost.value));
  return work ? attached(work, papers) : null;
}

/** A new entry with a moment of its own, without fields that nobody knows. */
export function fresh<K extends EntryKind>(kind: K, filled: Filled<K>, { now, at }: Pick<Desk, 'now' | 'at'>, taken: readonly Entry[] = []): EntryOf<K> {
  return newEntry(kind, now.car.id, filledIn(filled), freeMoment([...now.entries, ...taken], kind, now.car.id, at));
}

export const filledIn = <T extends object>(fields: T): T => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as T;

function dayIn({ visit: { on: said }, now: { car, care }, answers }: Desk): { on: string; sure: boolean; choices: string[] } | Question {
  if (answers.on) return { on: answers.on, sure: true, choices: [] };
  const possible = said ? [said.value, ...(said.or ?? [])].filter((day) => isDay(day) && day <= care.today && Number(day.slice(0, 4)) >= (firstYear(car.name) ?? 0)) : [];
  const [first] = possible;
  const choices = [...new Set(possible)];
  if (said?.sure && first === said.value) return { on: first, sure: true, choices };
  // The first reading can't be right, and that leaves one.
  if (first && first !== said?.value && possible.length === 1) return { on: first, sure: false, choices };
  // Invoices have several days on them. The likeliest one is hardly ever far off, so it is worth more than a question.
  if (first && first === said?.value && isLikely(said)) return { on: first, sure: false, choices };
  return { ask: 'day', choices };
}

/** Kilometers around what the log expects where a mileage that was hard to read still counts. */
const CLOSE = 1500;

function mileageIn(said: Said<number> | undefined, on: string, { care: { mileage } }: CarNow): { km?: number; isOpen: boolean } {
  if (!said) return { isOpen: false };
  // Of two readings from one day, nobody knows which came first.
  const stands = mileage.stands.filter((stand) => !mayBeSame(stand.on, on));
  const possible = [...new Set([said.value, ...(said.or ?? [])])].filter((km) => !contradicts({ stands }, { on: lastDayOf(on), km }));
  if (said.sure && possible[0] === said.value) return { km: said.value, isOpen: false };
  const guess = kmOn({ ...mileage, stands }, on);
  const days = Math.min(...stands.map((stand) => Math.abs(daysBetween(stand.on, on))));
  const close = guess === null ? [] : possible.filter((km) => Math.abs(km - guess) <= Math.min(CLOSE + 40 * days, 4 * CLOSE));
  return close.length === 1 ? { km: close[0]!, isOpen: false } : { isOpen: true };
}

/** What was done, as far as it is clear. */
function workIn({ visit, now: { looks }, answers }: Desk): { jobs: JobId[]; open: JobId[]; isOpen: boolean; title: string | undefined; more: string[] } {
  const here = new Set(jobsFor(looks).map(({ id }) => id));
  const clear = visit.jobs.filter(({ sure }) => sure).map(({ value }) => value);
  const jobs = [...new Set([...clear.filter((job) => here.has(job)), ...(answers.jobs ?? [])])];
  const isAnswered = !!answers.jobs || !!answers.title;
  const open = isAnswered ? [] : [...new Set(visit.jobs.filter(({ sure }) => !sure).flatMap(({ value, or = [] }) => [value, ...or]))].filter((job) => here.has(job) && !jobs.includes(job));
  // This car has no such part as far as Glovebox knows, but it is what the paper says.
  const foreign = clear.filter((job) => !here.has(job)).flatMap((job) => jobOf(job)?.done ?? []);
  const lines = [...visit.others.filter(({ sure }) => sure).map(({ value }) => value), ...foreign];
  const { title: own } = answers;
  // Whoever answers may well use the words of the paper.
  const { title, more } = headed(own ? [own, ...lines.filter((line) => !wordsOf(own).includes(wordsOf(line)))] : lines);
  return { jobs, open, isOpen: open.length > 0 || (!isAnswered && visit.others.some(({ sure }) => !sure)), title, more };
}

/** Only whole words, with a space around each: 'A/C' isn't in 'Replace battery'. */
const wordsOf = (text: string): string => ` ${(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;

/** As many lines as fit into a title, and the others. */
export function headed(lines: readonly string[]): { title: string | undefined; more: string[] } {
  let title: string | undefined;
  const more: string[] = [];
  for (const line of lines) {
    const longer: string = title ? `${title}, ${line}` : line;
    if (longer.length <= 120) title = longer;
    else more.push(line);
  }
  return title ? { title, more } : { title: cut(more[0], 120), more };
}

/** With semicolons, because many have a comma of their own: 'Brake rotor, front BD126153, 2'. */
export const partsText = (parts: Visit['parts']): string | undefined => cut(parts.map(({ value }) => value).join('; '), 500);

/** What a paper says that has no field of its own. */
export function textBeside({ more, seller, advice }: { more: readonly string[]; seller?: string | undefined; advice: Visit['advice'] }): string | undefined {
  const lines = [
    more.length > 0 && ended(`Also: ${more.join(', ')}`),
    seller && ended(`Parts from ${seller}`),
    advice.length > 0 && `The shop said: ${advice.map(({ text }) => ended(text)).join(' ')}`,
  ];
  return cut(lines.filter(Boolean).join('\n'), 2000);
}

/**
 * What the log already has stays as the owner wrote it. The paper only adds what is missing, and `auto` comes back
 * only for what is still open.
 */
export function filledUp<E extends Work | Fuel>(known: E, read: Partial<Filled<E['kind']>>, papers: readonly string[], unsure: readonly string[] = []): E {
  const { by: _, on, jobs, ...rest } = read as Partial<Filled<'work'>>;
  const gaps: Partial<Work> = Object.fromEntries(Object.entries(rest).filter(([field, value]) => value !== undefined && known[field as keyof E] === undefined));
  // Whoever did it at home has no shop, even if the parts came from one.
  if ('doneBy' in known && known.doneBy === 'owner') delete gaps.shop;
  if (on && on.length > known.on.length && on.startsWith(known.on)) gaps.on = on;
  if (known.kind === 'work' && jobs?.some((job) => !known.jobs.includes(job))) gaps.jobs = [...new Set([...known.jobs, ...jobs])];
  const isMissing = (field: string) => !(field in gaps) && (field === 'on' || field === 'jobs' ? !!known.auto?.unsure?.includes(field) : known[field as keyof E] === undefined);
  const open = [...new Set([...(known.auto?.unsure ?? []), ...unsure])].filter((field) => isMissing(field) || (field === 'full' && !!known.auto));
  const { auto: before, ...without } = known;
  const auto = open.length > 0 ? { auto: { ...before, unsure: open } } : before && !before.touched ? { auto: {} } : {};
  return changed({ ...without, ...auto } as E, { ...gaps, papers: [...new Set([...(known.papers ?? []), ...papers])] } as Partial<E>);
}

/** What a receipt for parts takes off the shopping list, even while its owner still has to say whether they are in the car. */
export function boughtOn(visit: Visit, now: CarNow): Todo[] {
  const on = likelyDay(visit.on);
  return visit.is === 'parts' && on ? settledItems({ lines: partsOf(visit), jobs: visit.meant ?? [], on, done: false }, now) : [];
}

const partsOf = ({ parts }: Visit): string[] => parts.filter(({ sure }) => sure).map(({ value }) => value);

/** What the shop wants to do next, as long as that is news. */
function remindersFrom(visit: Visit, work: Work, { papers, now, at, settled }: Pick<Desk, 'papers' | 'now' | 'at'> & { settled: readonly Todo[] }): Todo[] {
  const advised = advisedBy(visit, work, now, settled).map(({ todo, last }) => ({ todo: { ...todo, papers: [...papers], auto: {} }, last }));
  return [
    ...advised.flatMap(({ todo, last }) => (last ? changed(last, todo, at) : [])),
    ...listing(advised.flatMap(({ todo, last }) => (last ? [] : todo)), { now, at }),
  ];
}

function listing(todos: Filled<'to-do'>[], desk: Pick<Desk, 'now' | 'at'>): Todo[] {
  const made: Todo[] = [];
  for (const todo of todos) made.push(fresh('to-do', todo, desk, made));
  return made;
}

/** A day has a form of its own, so even one that was hard to read is right nine times out of ten, unless the paper has another one. */
const isLikely = ({ from, or = [] }: Said<string>) => from.length > 0 && isClear(from, or.length > 0 ? undefined : 0.4);
const likelyDay = (said: Said<string> | undefined): string | undefined => (said && (said.sure || isLikely(said)) ? said.value : undefined);

function fileFuel(desk: Desk): Filed | Question {
  const { visit, papers, now } = desk;
  const day = dayIn(desk);
  if ('ask' in day) return day;
  if (!visit.liters?.sure) return { ask: 'fuel' };
  const { on } = day;
  const { km, isOpen } = mileageIn(visit.odometer, on, now);
  const cost = visit.cost?.sure ? visit.cost.value : undefined;
  const liters = visit.liters.value;
  const fills = only(now.entries, 'fuel');
  const twin = fills.find((fuel) => mayBeSame(fuel.on, on) && (Math.abs(fuel.liters - liters) < 0.2 || isSameSum(fuel.cost, cost)));
  // No receipt tells whether the tank was full, but most people have a habit.
  const last = fills.slice(0, 5);
  const full = last.length > 1 && last.filter((fuel) => fuel.full).length > last.length / 2;
  const unsure = ['full', ...(day.sure ? [] : ['on']), ...(isOpen ? ['odometer'] : []), ...(visit.cost && !visit.cost.sure ? ['cost'] : [])];
  const entry = twin
    ? filledUp(twin, { odometer: km, cost }, papers, unsure.filter((field) => field !== 'full'))
    : fresh('fuel', { by: 'owner', on, odometer: km, liters, full, cost, text: cut(visit.shop?.value, 500), papers: [...papers], auto: { unsure } }, desk);
  return { entry, known: !!twin, entries: [entry] };
}

export const isSameSum = (a: Money | undefined, b: Money | undefined) => !!a && !!b && a.amount > 0 && a.currency === b.currency && Math.abs(a.amount - b.amount) < 0.005;

/** Days in which offered work is usually done. */
const TAKEN = 120;

function fileOffer(desk: Desk): Filed | Kept | Question {
  const { visit: { meant = [], others, on, shop, cost, number }, papers, now, answers } = desk;
  const day = likelyDay(on);
  const isTaken = (one: Work) => {
    const done = meant.filter((job) => one.jobs.includes(job)).length;
    // Another shop can have done one thing of it by chance.
    return isSameShop(one, { shop: shop?.value }) === false ? done > 0 && done === meant.length + others.length : done > 0 && done >= meant.length / 2;
  };
  const work = workNumbered(number, shop?.value, now)
    ?? (day === undefined ? undefined : only(now.entries, 'work').findLast((one) => one.on >= day.slice(0, one.on.length) && daysBetween(day, one.on) <= TAKEN && isTaken(one)));
  if (work) return attached(work, papers);
  if (answers.done === undefined) return day !== undefined && daysBetween(day, now.care.today) > OLD ? { kept: true } : { ask: 'done' };
  const offer = `Estimate${shop ? ` from ${shop.value}` : ''}${cost?.sure ? `: ${formatMoney(cost.value)}` : ''}`;
  if (!answers.done) return planned(desk, offer);
  // The bill may have come out differently, so what the offer says about money and miles stays on the paper.
  const { odometer: _, cost: __, on: ___, ...rest } = desk.visit;
  return fileWork({ ...desk, visit: { ...rest, is: 'work', on: { value: day ?? '', from: [], sure: false }, jobs: meant.map((value) => ({ value, from: [], sure: true })) } });
}

function attached(work: Work, papers: readonly string[]): Filed {
  const entry = filledUp(work, {}, papers);
  return { entry, known: true, entries: [entry] };
}

/** It goes on the list, one reminder for each job. */
function planned(desk: Desk, about: string): Filed {
  const { visit: { meant = [], others }, papers } = desk;
  const names = meant.length > 0 ? meant.map((job) => ({ job, name: jobOf(job)?.name ?? job })) : [{ job: undefined, name: firstLine(others[0]?.value) }];
  const todos = names.slice(0, MOST_REMINDERS).map(({ job, name }): Filled<'to-do'> => ({ by: 'owner', text: cut([name, ended(about)].filter(Boolean).join('\n'), 500)!, job, papers: [...papers], auto: {} }));
  const entries = listing(todos, desk);
  return { entry: entries[0]!, known: false, entries };
}

/** Days after buying parts in which they are usually put in. Some buy them just after. */
const FITTED = { before: 3, after: 60 };

function fileParts(desk: Desk): Filed | Question {
  const { visit, papers, now, answers } = desk;
  const { meant = [], on } = visit;
  if (meant.length === 0 && !answers.jobs?.length && !answers.title) return { ask: 'work', choices: [] };
  const parts = partsText(visit.parts.filter(({ sure }) => sure));
  const cost = visit.cost?.sure ? visit.cost.value : undefined;
  const day = likelyDay(on);
  const own = day
    ? only(now.entries, 'work').findLast((work) => {
        const days = daysBetween(day, work.on);
        return work.doneBy !== 'shop' && work.jobs.some((job) => meant.some((one) => one === job)) && days >= -FITTED.before && days <= FITTED.after;
      })
    : undefined;
  if (own) {
    const entry = filledUp(own, { parts, cost }, papers);
    return { entry, known: true, entries: [entry] };
  }
  if (answers.done === undefined) return { ask: 'fitted' };
  if (!answers.done) return planned(desk, `The parts are here${visit.shop ? `, from ${visit.shop.value}` : ''}`);
  // The shop only sold them.
  const { shop, odometer: _, ...rest } = visit;
  const filed = fileWork({ ...desk, visit: { ...rest, jobs: meant.map((value) => ({ value, from: [], sure: true })), advice: [] } });
  if ('ask' in filed || filed.known || filed.entry.kind !== 'work') return filed;
  const entry: Work = { ...filed.entry, doneBy: 'owner', ...(shop && !filed.entry.text && { text: textBeside({ more: [], seller: shop.value, advice: [] }) }) };
  return { ...filed, entry, entries: filed.entries.map((one) => (one.id === entry.id ? entry : one)) };
}

/** Open problems that this work is a usual cure for. Only the owner knows whether they are gone. */
export function maybeFixed(work: Work, now: CarNow): NoticedEntry[] {
  return openNoticed(now.entries).filter(({ on, symptom: id }) => {
    const symptom = id && symptomOf(id);
    return !!symptom && on <= work.on && causesFor(symptom, now.looks).some(({ job }) => !!job && work.jobs.includes(job));
  });
}
