import { formatOn } from '../../core/days.ts';
import { formatDistance, formatEconomy, type Units } from '../../core/format.ts';
import type { Leg } from '../../core/fuel.ts';
import { jobOf } from '../../core/jobs.ts';
import { doneIn, entryText, nameOf, onDay, placesIn, shortly, titleOf } from '../../core/logbook.ts';
import type { CarNow } from '../../core/now.ts';
import { placesOf, type PlaceId } from '../../core/places.ts';
import { happenedOn, only, type CheckUp, type Money, type NoticedEntry, type Todo, type Work } from '../../core/records.ts';
import { symptomOf } from '../../core/symptoms.ts';
import { listed, lower } from '../../core/words.ts';
import { newsOf } from '../news.ts';
import { dayIn, legsBy, monthOf, type Logged, type LoggedKind } from './timeline.ts';

/** What the line of an entry says. */
export interface Told {
  what: string;
  /** What else was done in the same visit. */
  also?: string;
  /** The day, the mileage and who did it. */
  facts: string;
  /** Parts and notes, as the owner wrote them. */
  more: string[];
  cost?: Money | undefined;
  /** Something may be wrong, and nobody has taken care of it yet. */
  needsLook?: boolean;
  /** Entries that belong to it: what a repair fixed, or what fixed a problem. */
  partners: { says: string; entry: Work | NoticedEntry }[];
  /** They light up in the car. */
  places: readonly PlaceId[];
}

/** What the lines need to know about the rest of the log. */
export interface Context {
  now: CarNow;
  units: Units;
  /** From one full tank to the next, by the fill-up at its end. */
  legs: ReadonlyMap<string, Leg>;
  news: ReadonlyMap<string, string>;
  /** Work by what it fixed. */
  fixedBy: ReadonlyMap<string, Work>;
}

export function contextOf(now: CarNow, units: Units): Context {
  const { entries, checkUps } = now;
  return {
    now,
    units,
    legs: legsBy(entries),
    news: new Map(checkUps.map((checkUp, index) => [checkUp.id, newsOf(checkUp, checkUps.slice(index + 1), units)])),
    fixedBy: new Map(only(entries, 'work').flatMap((work) => (work.fixes ?? []).map((id) => [id, work] as const))),
  };
}

/** What the car was doing during a check-up. */
export function doing({ engine, warm }: Pick<CheckUp, 'engine' | 'warm'>): string {
  if (engine === 'unknown') return '';
  if (engine === 'off') return 'engine off';
  if (engine === 'driving') return 'while driving';
  return warm === null ? 'engine running' : warm ? 'warm engine' : 'cold engine';
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** Own words often begin small, such as "replaced the alternator". "iPhone cable" is meant like that. */
const begun = (text: string): string => (/^\p{Ll}[\p{Ll}’' ]/u.test(text) ? capital(text) : text);

/** Where the owner's own words are all there is, their first line stands for them and the rest follows. */
function spoken(text: string): Pick<Told, 'what' | 'more'> {
  const [what = '', ...others] = text.trim().split('\n');
  const rest = others.join('\n').trim();
  return { what: begun(what.trim()), more: rest ? [rest] : [] };
}

/** Longer than this, it needs a break of its own. */
const SHORT = 24;
/** A line ends after a comma, and not in the middle of "warning light on". */
const inParts = (text: string): string => text.split(', ').map((part) => (part.length > SHORT ? part : part.replaceAll(' ', '\u00a0'))).join(', ');

/** `of` is what already stands above the line, see `dayIn`. */
export function tell(entry: Logged, of: string, context: Context): Told {
  const { now, units, legs, news, fixedBy } = context;
  const { model } = now.care;
  const day = dayIn(happenedOn(entry), of);
  const mileage = 'odometer' in entry && entry.odometer !== undefined && entry.kind !== 'mileage' && `at ${formatDistance(entry.odometer, units)}`;
  const byClaude = 'by' in entry && entry.by === 'claude';
  const facts = (...parts: (string | undefined | false)[]) =>
    capital([[day, mileage].filter(Boolean).join(' '), ...parts, byClaude && 'logged by Claude'].filter(Boolean).join(', ')) || 'Day not known';
  const plain = { what: entryText(entry, units, model), more: [], partners: [], places: placesIn(entry) };

  switch (entry.kind) {
    case 'work': {
      const names = doneIn(entry);
      // Two stand side by side. With more, the first one speaks for the visit.
      const [first] = names.length > 2 ? names : [];
      const isSpoken = names.length === 0 && entry.text !== undefined;
      const { what, more } = isSpoken ? spoken(entry.text!) : { what: begun(first ?? titleOf(entry)), more: entry.text ? [entry.text] : [] };
      const fixed = only(now.entries, 'noticed').filter(({ id }) => entry.fixes?.includes(id));
      return {
        ...plain,
        what,
        ...(first && { also: `Also ${listed(names.slice(1).map(lower))}` }),
        facts: facts(entry.doneBy === 'owner' ? 'by you' : entry.doneBy === 'shop' && (entry.shop ?? 'at a shop')),
        more: entry.parts ? [entry.parts, ...more] : more,
        cost: entry.cost,
        partners: fixed.map((noticed) => ({ says: `Fixed “${nameOf(noticed)}”`, entry: noticed })),
      };
    }
    case 'noticed': {
      const work = fixedBy.get(entry.id);
      const { over } = entry;
      const own = plain.places.length > 0 ? plain.places : over ? [] : (now.suggestions.find(({ about }) => about.is === 'noticed' && about.entry.id === entry.id)?.places ?? []);
      return {
        ...plain,
        ...(entry.text && (symptomOf(entry.symptom ?? '') ? { more: [entry.text] } : spoken(entry.text))),
        places: own,
        facts: facts(over ? `${over.how} ${onDay(over.on)}` : 'still open'),
        needsLook: !over,
        partners: work && over ? [{ says: `Fixed by ${shortly(work)}`, entry: work }] : [],
      };
    }
    case 'asked':
      return { ...plain, facts: facts(now.care.asked.some((asked) => asked.entry.id === entry.id) && 'still to do') };
    case 'fuel': {
      const leg = legs.get(entry.id);
      return { ...plain, facts: facts(leg && formatEconomy(leg.use, units)), cost: entry.cost, more: entry.text ? [entry.text] : [] };
    }
    case 'mileage':
      return { ...plain, facts: facts() };
    case 'to-do':
      return { ...plain, ...spoken(entry.text), facts: [reminder(entry, units), byClaude && 'by Claude'].filter(Boolean).join(', ') };
    case 'note':
      return { ...plain, ...spoken(entry.text), facts: ['Note', byClaude && 'by Claude', day && `from ${day}`].filter(Boolean).join(' ') };
    case 'check-up': {
      const same = now.checkUps.filter((other) => happenedOn(other) === happenedOn(entry)).length > 1;
      const time = same ? ` at ${new Date(entry.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : '';
      const needsLook = entry.id === now.checkUps[0]?.id && now.problems.length > 0;
      return { ...plain, needsLook, what: inParts(news.get(entry.id) ?? ''), facts: [`Check-up on ${day}${time}`, doing(entry)].filter(Boolean).join(', ') };
    }
  }
}

function reminder({ buy, due, done }: Todo, units: Units): string {
  const kind = buy ? 'Shopping list' : 'Reminder';
  if (done) return `${kind}, ${buy ? 'ticked off' : 'done'} ${onDay(done)}`;
  const when = [due?.on && formatOn(due.on), due?.odometer !== undefined && formatDistance(due.odometer, units)].filter(Boolean).join(' or ');
  return when ? `${kind} for ${when}` : kind;
}

/** The kinds as an owner would call them, the ones they look for most first. */
export const KINDS: readonly [LoggedKind, string][] = [
  ['work', 'Work'],
  ['noticed', 'Problems'],
  ['fuel', 'Fuel'],
  ['mileage', 'Mileage'],
  ['asked', 'Service messages'],
  ['check-up', 'Check-ups'],
  ['to-do', 'Reminders'],
  ['note', 'Notes'],
];
const KIND_NAMES = new Map(KINDS);

/** Everything somebody may remember about an entry, for the search. */
export function wordsAbout(entry: Logged, context: Context): string {
  const { what, also, facts, more, partners, places } = tell(entry, '', context);
  const day = happenedOn(entry);
  const month = day.length > 4 && monthOf(day);
  const jobs = entry.kind === 'work' ? entry.jobs.flatMap((id) => jobOf(id)?.words ?? []) : [];
  const names = placesOf(context.now.looks).filter(({ id }) => places.includes(id)).map(({ name }) => name);
  return [KIND_NAMES.get(entry.kind), what, also, facts, ...more, ...partners.map(({ says }) => says), month, ...jobs, ...names].filter(Boolean).join(' ');
}
