import { wishesWith, type Wish } from '../core/care.ts';
import { addDays, formatOn } from '../core/days.ts';
import type { Units } from '../core/format.ts';
import type { JobId } from '../core/jobs.ts';
import type { CarNow } from '../core/now.ts';
import type { Problem } from '../core/places.ts';
import { changed, newEntry, parseRecord, type GloveboxRecord, type Plan, type Todo } from '../core/records.ts';
import type { Suggestion } from '../core/suggestions.ts';
import { takenBack } from '../core/versions.ts';
import { firstLine } from '../core/words.ts';
import type { Say } from './parts.tsx';
import type { Route } from './route.ts';
import type { Shelf } from './shelf.ts';

/** What every page about one car works with. */
export interface OfCar {
  now: CarNow;
  demo: boolean;
  units: Units;
  shelf: Shelf;
  say: Say;
}

/** Another page about the same car: `link(at(props, { tab: 'care' }))`. */
export const at = ({ now, demo }: Pick<OfCar, 'now' | 'demo'>, there: Omit<Partial<Route>, 'demo' | 'car'> = {}): Route => ({ demo, page: 'car', car: now.car.id, ...there });

type Keeping = Pick<OfCar, 'shelf' | 'say'>;

/** Saves new or changed records, says so and offers the way back. `false` if one of them couldn't be read again later. Then none is saved. */
export function keep({ shelf, say }: Keeping, text: string, ...records: GloveboxRecord[]): boolean {
  if (!records.every((record) => parseRecord(record))) {
    say('Nothing was saved, because something here doesn’t fit into the log. Is a text very long, or a number wrong?');
    return false;
  }
  const undo = wayBack(shelf, records);
  // If it isn't on the disk, the page says so by itself.
  void shelf.save(...records).then(() => shelf.state().forgetful || say(text, undo));
  return true;
}

/** Takes back what is about to be saved, and nothing that happens to these records after that. */
export function wayBack(shelf: Shelf, records: readonly GloveboxRecord[]): () => void {
  const before = versionsOf(shelf);
  return () => {
    const added = records.filter(({ id }) => !before.has(id));
    const back = takeBack(shelf, before, records);
    if (added.length > 0) void shelf.remove(...added);
    if (back.length > 0) void shelf.save(...back);
  };
}

/** They come back as they were, with the days they are from. */
export function drop({ shelf, say }: Keeping, text: string, ...records: GloveboxRecord[]): void {
  void shelf.remove(...records);
  say(text, () => void shelf.save(...records));
}

export const versionsOf = (shelf: Shelf): Map<string, GloveboxRecord> => new Map(shelf.state().records?.map((record) => [record.id, record]));

/** The records as they are now, without these changes. What else has happened to them since stays, and one that was deleted stays away. */
export function takeBack(shelf: Shelf, before: Map<string, GloveboxRecord>, changes: readonly GloveboxRecord[]): GloveboxRecord[] {
  const now = versionsOf(shelf);
  return changes.flatMap((after) => {
    const [was, there] = [before.get(after.id), now.get(after.id)];
    return was && there ? takenBack<GloveboxRecord>(there, { before: was, after }) : [];
  });
}

/** The car's plan with something changed in it. */
export const planWith = ({ car, care: { plan } }: CarNow, changes: Partial<Plan>): Plan => (plan ? changed(plan, changes) : newEntry('plan', car.id, changes));

export const planJob = (now: CarNow, job: JobId, changes: Wish): Plan => planWith(now, { jobs: wishesWith(now.care.plan, job, changes) });

/** What is fine among the suspects of a fault. */
export function planChecked(now: CarNow, { id }: Problem, fine: string[]): Plan {
  const { [id]: _, ...others } = now.care.plan?.checked ?? {};
  return planWith(now, { checked: fine.length > 0 ? { ...others, [id]: { on: now.care.today, fine } } : others });
}

const WAIT = 30;

/** "Not now": the suggestion comes back in a month, or earlier with a new reason. */
export function putOff(props: OfCar, { id, title }: Suggestion): void {
  const { today, plan } = props.now.care;
  const until = addDays(today, WAIT);
  const still = Object.entries(plan?.later ?? {}).filter(([, { on }]) => on === undefined || on > today);
  keep(props, `“${title}” comes back on ${formatOn(until)}.`, planWith(props.now, { later: { ...Object.fromEntries(still), [id]: { on: until } } }));
}

/** Takes back a "Not now". */
export function bringBack(props: OfCar, { id, title }: Suggestion): void {
  const { [id]: _, ...later } = props.now.care.plan?.later ?? {};
  keep(props, `“${title}” is back on the list.`, planWith(props.now, { later }));
}

export function tick(props: OfCar, { auto: _, ...todo }: Todo): boolean {
  return keep(props, `Done: ${firstLine(todo.text)}`, changed<Todo>(todo, { done: props.now.care.today }));
}
