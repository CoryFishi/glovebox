import { core } from '../core.ts';
import type { Todo } from '../records.ts';
import type { Logged } from './last.ts';

/**
 * Keeps the shopping list by itself: a receipt ticks off what was bought, and work that gets logged takes along what was
 * bought for it. What is ticked wrongly is missing at the store, so whatever isn't clear stays on the list.
 */
export interface Paid {
  /** What stands on the receipt or in the field for parts, one thing in each. */
  lines: readonly string[];
  /** The jobs that this is for. */
  jobs: readonly string[];
  /** The day it was bought or done. */
  on: string;
  /** These jobs are done, so nobody needs their parts any more, whether a line names them or not. */
  done: boolean;
}
/**
 * The items of the list that this settles, ticked off. They only have to be saved. `fits` has the words of the receipt from
 * then on, because the list may have asked for another brand. What was ticked off by hand on the same trip gets them too.
 */
export const settledItems: ({ lines, jobs, on, done }: Paid, now: Logged) => Todo[] = core.of('finder/bought', 'settledItems');
/**
 * What was bought for these jobs, for the field with the parts: 'Mobil 1 5W-30, 5 qt; STP oil filter S3614' from a receipt,
 * 'Engine oil SAE 5W-30; oil filter ACDelco PF47' from the list alone. Empty if nothing was.
 */
export const partsBought: (jobs: readonly string[], on: string, now: Logged) => string = core.of('finder/bought', 'partsBought');
