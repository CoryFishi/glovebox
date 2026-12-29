import { papers } from '../papers.ts';
import type { CarNow } from '../now.ts';
import type { Entry, GloveboxRecord, Paper, Work } from '../records.ts';
import type { About } from './paper.ts';

/** For a paper that turns out to be about another car. The id of a record begins with its car, so everything gets a new one there. */
interface Bound {
  papers: Paper[];
  entries: Entry[];
}
/**
 * What has to go along: the other pages, what was made from them, and the other papers of that. The first page of an
 * invoice comes before the rest. A list that is mostly about other visits stays, and so does what it says about this one.
 */
export const boundTo: (paper: Paper, { papers, entries }: Pick<CarNow, 'papers' | 'entries'>) => Bound = papers.of('papers/moving', 'boundTo');
export interface Along extends Bound {
  /** These only lose the papers, because the log had them before any of those came in, or has them from a list that stays. */
  left: Entry[];
}
export const goingAlong: (paper: Paper, { papers, entries }: Pick<CarNow, 'papers' | 'entries'>) => Along = papers.of('papers/moving', 'goingAlong');
export interface Move {
  from: CarNow;
  to: CarNow;
  /** The record at the other car for each paper that goes along, by its old id. */
  papers: ReadonlyMap<string, Paper>;
  about: About;
}
/** What changes in both logs. */
export const movedAlong: (along: Along, move: Move) => {
  saved: GloveboxRecord[];
  gone: GloveboxRecord[];
} = papers.of('papers/moving', 'movedAlong');
type Stays = {
  entry: Entry;
  changes: Partial<Work>;
};
/**
 * What stays with the old car loses the papers, and what only those have said about it. A spreadsheet doesn't tell any
 * more what it had said, and nobody can tell what was added to an entry that its owner wrote before.
 */
export const leftBehind: ({ papers, left }: Along, from: CarNow, about: About) => Stays[] = papers.of('papers/moving', 'leftBehind');
/** The work that isn't in the old log any more: all of what goes, and of what stays the jobs that only the papers had said. */
export const workLost: ({ entries }: Along, stays: readonly Stays[]) => Work[] = papers.of('papers/moving', 'workLost');
/**
 * Where receipts on these papers wait once those are with the other car, by the ids of the papers: where they did before,
 * and where one is whose entry stays. A paper that no entry goes along with waits as a whole, so it isn't in here.
 */
export const openThere: ({ papers, entries, left }: Along, from: CarNow, about: About) => Map<string, number[]> = papers.of('papers/moving', 'openThere');
/**
 * Where a receipt waits again once its entry is gone, by the ids of the papers. A paper that has no other entry waits as a
 * whole, so it is only in here if something on it waits already.
 */
export const openWithoutIts: (entry: Entry, now: CarNow, about: About) => Map<string, number[]> = papers.of('papers/moving', 'openWithoutIts');
