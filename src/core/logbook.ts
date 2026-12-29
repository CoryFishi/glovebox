import { daysBetween, formatOn } from './days.ts';
import { formatDistance, formatVolume, type Units } from './format.ts';
import { jobOf } from './jobs.ts';
import type { Model } from './models/index.ts';
import { isPlaceId, type PlaceId } from './places.ts';
import { only, type Asked, type Entry, type NoticedEntry, type Paper, type Work } from './records.ts';
import { symptomOf } from './symptoms.ts';
import { firstLine, listed, lower } from './words.ts';

/** What the log says, in words. The page, the report and the connector all take them from here. */

type Visit = Pick<Work, 'title' | 'jobs' | 'text'>;

/** Everything that was done in one visit, the owner's words first. */
export const doneIn = ({ title, jobs }: Visit): string[] => [title, ...jobs.map((id) => jobOf(id)?.done)].flatMap((name) => name || []);

/** 'Oil and filter changed, tires rotated' */
export const titleOf = (work: Visit): string => doneIn(work).map((part, index) => (index === 0 ? part : lower(part))).join(', ') || firstLine(work.text) || 'Work done';

/** For the middle of a sentence: '“Spark plugs replaced” and 5 more'. What was done in one of these places speaks for the rest. */
export function shortly(work: Visit, near: readonly PlaceId[] = []): string {
  const names = doneIn(work);
  if (names.length < 3) return `“${titleOf(work)}”`;
  const close = work.jobs.map(jobOf).find((job) => job?.places.some((place) => near.includes(place)));
  return `“${close?.done ?? names[0]}” and ${names.length - 1} more`;
}

/** 'Squeals when braking', or what the owner wrote. */
export const nameOf = ({ symptom, text }: Pick<NoticedEntry, 'symptom' | 'text'>): string =>
  (symptom && symptomOf(symptom)?.name) || firstLine(text) || 'Something noticed';

/** 'Asked for service: B and 1' */
export function askedText({ codes }: Pick<Asked, 'codes'>, model: Model | null): string {
  const names = codes.map((code) => model?.display.codes.find(({ id }) => id === code)?.name ?? code);
  const lights = names.every((name) => name.length > 2);
  return lights ? `Light came on: ${names.join(' and ')}` : `Asked for service: ${listed(names)}`;
}

/** One line for any entry but a check-up, which has more to say. */
export function entryText(entry: Entry, units: Units, model: Model | null): string {
  switch (entry.kind) {
    case 'work': return titleOf(entry);
    case 'noticed': return nameOf(entry);
    case 'asked': return askedText(entry, model);
    case 'fuel': return `${entry.full ? 'Filled up' : 'Added fuel'}: ${formatVolume(entry.liters, units)}`;
    case 'mileage': return `Mileage: ${formatDistance(entry.odometer, units)}`;
    case 'to-do': return `${entry.done ? 'Done: ' : ''}${firstLine(entry.text)}`;
    case 'note': return entry.text;
    case 'check-up': return 'Check-up';
    case 'plan': return 'Plan';
  }
}

/** 'receipt', '2 receipts' or, for a spreadsheet, 'file' */
export function papersText(papers: readonly Pick<Paper, 'type'>[]): string {
  const [one, many] = papers.every(({ type }) => type.startsWith('image/') || type === 'application/pdf') ? ['receipt', 'receipts'] : ['file', 'files'];
  return papers.length === 1 ? one : `${papers.length} ${many}`;
}

const UNSURE: Record<string, string> = { on: 'the day', jobs: 'some of the work', odometer: 'the mileage', shop: 'the shop', cost: 'the cost' };

/** 'The day wasn’t clear. The mileage and the cost aren’t certain, so they’re left out.' Empty if everything on its paper was clear. */
export function unsureText(entry: Entry): string {
  const fields = (('auto' in entry && entry.auto?.unsure) || []).filter((field) => field in UNSURE);
  const isOut = (field: string) => entry[field as keyof Entry] === undefined;
  const said = (some: string[], one: string, many: string) => some.length > 0 && `${capital(listed(some.map((field) => UNSURE[field]!)))} ${some.length === 1 ? one : many}.`;
  return [
    said(fields.filter((field) => !isOut(field)), 'wasn’t clear', 'weren’t clear'),
    // It can be clear as print and still not fit the rest of the log.
    said(fields.filter(isOut), 'isn’t certain, so it’s left out', 'aren’t certain, so they’re left out'),
  ].filter(Boolean).join(' ');
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Where in the car an entry was about. */
export function placesIn(entry: Entry): PlaceId[] {
  if (entry.kind !== 'work' && entry.kind !== 'noticed') return [];
  const own = (entry.places ?? []).filter(isPlaceId);
  const meant = entry.kind === 'work' ? entry.jobs.flatMap((id) => jobOf(id)?.places ?? []) : [];
  return [...new Set([...own, ...meant])];
}

/** What the owner noticed and that still goes on, newest first. */
export const openNoticed = (entries: readonly Entry[]): NoticedEntry[] => only(entries, 'noticed').filter(({ over }) => !over);

/** 'on Aug 28', or 'in 2019' if nobody knows it better. */
export const onDay = (day: string): string => `${day.length === 10 ? 'on' : 'in'} ${formatOn(day)}`;

/** '3 days ago', 'yesterday', '5 weeks ago' */
export function agoText(day: string, today: string): string {
  const days = daysBetween(day, today);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return days < 700 ? `${Math.round(days / 30.44)} months ago` : `${Math.round(days / 365.25)} years ago`;
}
