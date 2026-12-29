import { papers } from '../papers.ts';
import type { JobId } from '../jobs.ts';
import type { CarNow } from '../now.ts';
import type { Entry, NoticedEntry, Work } from '../records.ts';
import type { Visit } from './paper.ts';

/**
 * Turns what a paper says into entries of the log, without asking wherever the paper and the log leave no doubt. What
 * wasn't clear stays out and is named, because a wrong day or mileage would put the whole care plan wrong.
 */
export type Question = 
/** `choices` are the days it could be. */
{
  ask: 'day';
  choices: string[];
}
/** Nothing on it could be told for sure. `choices` are jobs that it could be. */
| {
  ask: 'work';
  choices: JobId[];
}
/** A fill-up without a readable amount. */
| {
  ask: 'fuel';
}
/** It is an estimate, and the log has no work that fits. */
| {
  ask: 'done';
}
/** Parts were bought, and the log has no work that fits. */
| {
  ask: 'fitted';
}
/** Nobody can tell what it is. */
| {
  ask: 'what';
};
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
export const fileVisit: (visit: Visit, papers: readonly string[], now: CarNow, at: Date, answers?: Answers) => Filed | Kept | Question = papers.of('papers/filing', 'fileVisit');
/** As many lines as fit into a title, and the others. */
export const headed: (lines: readonly string[]) => {
  title: string | undefined;
  more: string[];
} = papers.of('papers/filing', 'headed');
/** With semicolons, because many have a comma of their own: 'Brake rotor, front BD126153, 2'. */
export const partsText: (parts: Visit['parts']) => string | undefined = papers.of('papers/filing', 'partsText');
/** What a paper says that has no field of its own. */
export const textBeside: ({ more, seller, advice }: {
  more: readonly string[];
  seller?: string | undefined;
  advice: Visit['advice'];
}) => string | undefined = papers.of('papers/filing', 'textBeside');
/** Open problems that this work is a usual cure for. Only the owner knows whether they are gone. */
export const maybeFixed: (work: Work, now: CarNow) => NoticedEntry[] = papers.of('papers/filing', 'maybeFixed');
