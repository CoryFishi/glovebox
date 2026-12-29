import { core } from './core.ts';
import type { Looks } from './looks.ts';
import type { PlaceId, Problem } from './places.ts';
import type { CheckUp, Entry, NoticedEntry, Work } from './records.ts';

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
/** These places and those close to them. */
export const nearTo: <Id extends string>(ids: readonly Id[], looks: Looks) => (Id | PlaceId)[] = core.of('clues', 'nearTo');
/** `earlier` are the check-ups before this one, and `entries` the whole log. Both newest first. */
export const cluesOf: (problem: Problem, checkUp: CheckUp, earlier: readonly CheckUp[], entries: readonly Entry[], looks: Looks) => Clues = core.of('clues', 'cluesOf');
/** Where something the owner noticed can come from. */
export const pointsTo: (entry: NoticedEntry) => PlaceId[] = core.of('clues', 'pointsTo');
/** What the last check-up found that can come from one of these places. */
export const faultsAt: (places: readonly string[], problems: readonly Problem[]) => Problem[] = core.of('clues', 'faultsAt');
export const isAt: ({ main, suspects }: Problem, places: readonly string[]) => boolean = core.of('clues', 'isAt');
interface Began {
  on: string;
  /** Missing for something that isn't in the log yet. */
  id?: string;
}
/** Work shortly before it began, in these places or close to them. Something may not have been put back as it was. Newest first, like `entries`. */
export const workBefore: (began: Began, places: readonly string[], entries: readonly Entry[], looks: Looks) => Work[] = core.of('clues', 'workBefore');
/** Work in these very places since it began, that nobody has said to be the cure. Newest first, like `entries`. */
export const workSince: (entry: NoticedEntry, places: readonly string[], entries: readonly Entry[]) => Work[] = core.of('clues', 'workSince');
/** What took care of it, newest first. */
export const workFor: ({ id }: NoticedEntry, entries: readonly Entry[]) => Work[] = core.of('clues', 'workFor');
/** The same thing noticed at other times, newest first. */
export const otherTimes: (entry: NoticedEntry, entries: readonly Entry[]) => {
  before: NoticedEntry[];
  after: NoticedEntry[];
} = core.of('clues', 'otherTimes');
