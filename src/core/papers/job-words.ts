import { papers } from '../papers.ts';
import type { JobId } from '../jobs.ts';

/**
 * Which jobs the words of a line stand for. Shops name a thing and what they did with it, in either order and mostly in
 * short: 'R&R FRT BRK PADS', 'Air filter checked'. So things and deeds are looked up on their own and then brought together.
 */
export type Deed = 'replace' | 'flush' | 'service' | 'check' | 'top' | 'clean' | 'mend' | 'set' | 'reset' | 'rotate' | 'balance' | 'align' | 'mount' | 'swap' | 'grease' | 'wash' | 'charge' | 'update' | 'renew' | 'again' | 'handle' | 'keep';
export interface Mention {
  job: JobId;
  /** `named` if only the thing stands there, as it would on a list of parts. */
  how: Deed | 'named';
  /** It says that it was done: 'replaced', and not 'replace'. */
  past: boolean;
  /** Where the words begin and end in the line. */
  from: number;
  to: number;
  /** Something else was done in the same line, and nobody here knows what is said about this. */
  isVague?: true;
}
/** The jobs a line names, and what it says was done. One job can be in it more than once. */
export const mentionsIn: (line: string) => Mention[] = papers.of('papers/job-words', 'mentionsIn');
/**
 * The jobs a line of a receipt or a history stands for. Rather none than a wrong one, because nobody may look it over.
 * It only knows words: whether the work was done or only recommended is up to whoever asks.
 */
export const jobsIn: (line: string) => JobId[] = papers.of('papers/job-words', 'jobsIn');
/** Whether a line says nothing but the work. Anything else in it can be a 'no' that nobody here knows. */
export const isOnlyWork: (line: string) => boolean = papers.of('papers/job-words', 'isOnlyWork');
