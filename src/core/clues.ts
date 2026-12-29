import { addDays, dayOf, daysBetween } from './days.ts';
import { jobOf } from './jobs.ts';
import { openNoticed, placesIn } from './logbook.ts';
import type { Looks } from './looks.ts';
import { placesOf, type PlaceId, type Problem, type SystemId } from './places.ts';
import { happenedOn, only, type CheckUp, type Entry, type NoticedEntry, type Work } from './records.ts';
import { symptomOf } from './symptoms.ts';

/** What the log and the car say about the same parts. A hint where to look first, never a proof. */

/** What the log adds to a fault the car reports. */
export interface Clues {
  /** Noticed by the owner, and it points to the same parts. */
  noticed: NoticedEntry[];
  /** Work close by, shortly before it began. Something may not have been put back as it was. */
  before: Work[];
  /** Work close by since the check-up. Only a new one can tell if it helped. */
  since: Work[];
  /** Its parts and those close to them. */
  near: PlaceId[];
}

/** Days. How long before the first sign of it work still counts as a reason. */
const SHORTLY = 60;
/** Small enough that work on one part means touching the others. */
const CLOSE: SystemId[] = ['air', 'fuel', 'exhaust', 'cooling', 'electrical'];

/** These places and those close to them. */
export function nearTo<Id extends string>(ids: readonly Id[], looks: Looks): (Id | PlaceId)[] {
  const places = placesOf(looks);
  const systems = new Set(places.filter(({ id, system }) => CLOSE.includes(system) && (ids as readonly string[]).includes(id)).map(({ system }) => system));
  return [...new Set([...ids, ...places.filter(({ system }) => systems.has(system)).map(({ id }) => id)])];
}

/** `earlier` are the check-ups before this one, and `entries` the whole log. Both newest first. */
export function cluesOf(problem: Problem, checkUp: CheckUp, earlier: readonly CheckUp[], entries: readonly Entry[], looks: Looks): Clues {
  const ids = [problem.main, ...problem.suspects.map(({ place }) => place)].flatMap((place) => place?.id ?? []);
  const near = nearTo(ids, looks);

  const works = only(entries, 'work').filter((work) => !isOnlyLooking(work) && placesIn(work).some((id) => near.includes(id)));
  const seen = dayOf(checkUp.at);
  const first = problem.codes.map(({ since }) => since).sort()[0];
  const sound = first === undefined ? undefined : earlier.find(({ at }) => at < first);
  const window = first !== undefined && sound && { from: addDays(dayOf(sound.at), -SHORTLY), to: dayOf(first) };
  return {
    near,
    noticed: openNoticed(entries).filter((entry) => pointsTo(entry).some((id) => ids.includes(id))),
    before: window ? works.filter((work) => happenedOn(work) >= window.from && happenedOn(work) <= window.to) : [],
    since: works.filter((work) => !isEarlier(work, { on: seen, id: checkUp.id })),
  };
}

/** Where something the owner noticed can come from. */
export const pointsTo = (entry: NoticedEntry): PlaceId[] => [
  ...placesIn(entry),
  ...((entry.symptom && symptomOf(entry.symptom)?.causes) || []).flatMap(({ text, place }) => (place && !entry.ruledOut?.includes(text) ? place : [])),
];

/** What the last check-up found that can come from one of these places. */
export const faultsAt = (places: readonly string[], problems: readonly Problem[]): Problem[] => problems.filter((problem) => isAt(problem, places));

export const isAt = ({ main, suspects }: Problem, places: readonly string[]): boolean =>
  [main, ...suspects.map(({ place }) => place)].some((place) => place !== null && places.includes(place.id));

interface Began {
  on: string;
  /** Missing for something that isn't in the log yet. */
  id?: string;
}

/** Of two entries from one day, the one that was made first counts as the earlier one. */
const madeAt = (id: string) => id.slice(id.indexOf('/') + 1);
const isEarlier = (entry: Entry, { on, id }: Began) => happenedOn(entry) < on || (happenedOn(entry) === on && (id === undefined || madeAt(entry.id) < madeAt(id)));

/** Nothing was taken apart for it. */
const isOnlyLooking = ({ jobs, title, places }: Work) => !title && !places?.length && jobs.length > 0 && jobs.every((id) => ['checks', 'papers'].includes(jobOf(id)?.group ?? ''));

/** Work shortly before it began, in these places or close to them. Something may not have been put back as it was. Newest first, like `entries`. */
export function workBefore(began: Began, places: readonly string[], entries: readonly Entry[], looks: Looks): Work[] {
  const near = nearTo(places, looks);
  return only(entries, 'work').filter((work) => {
    const day = happenedOn(work);
    // Of a repair 'in 2026', nobody knows if it was shortly before.
    const isKnown = day.length > 4 && began.on.length > 4;
    return isKnown && isEarlier(work, began) && daysBetween(day, began.on) <= SHORTLY && !isOnlyLooking(work) && placesIn(work).some((place) => near.includes(place));
  });
}

/** Work in these very places since it began, that nobody has said to be the cure. Newest first, like `entries`. */
export const workSince = (entry: NoticedEntry, places: readonly string[], entries: readonly Entry[]): Work[] =>
  only(entries, 'work').filter((work) => !isEarlier(work, entry) && !work.fixes?.includes(entry.id) && !isOnlyLooking(work) && placesIn(work).some((place) => places.includes(place)));

/** What took care of it, newest first. */
export const workFor = ({ id }: NoticedEntry, entries: readonly Entry[]): Work[] => only(entries, 'work').filter(({ fixes }) => fixes?.includes(id));

/** The same thing noticed at other times, newest first. */
export function otherTimes(entry: NoticedEntry, entries: readonly Entry[]): { before: NoticedEntry[]; after: NoticedEntry[] } {
  const same = only(entries, 'noticed').filter(({ symptom, id }) => symptom !== undefined && symptom === entry.symptom && id !== entry.id);
  return { before: same.filter((other) => isEarlier(other, entry)), after: same.filter((other) => !isEarlier(other, entry)) };
}
