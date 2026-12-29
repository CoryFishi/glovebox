import { core } from '../core.ts';
import type { CareItem } from '../care.ts';
import type { JobId } from '../jobs.ts';
import type { CarNow } from '../now.ts';
import type { Fit } from './fits.ts';
import type { Supply } from './supplies.ts';

/** Something that a job takes from the store. */
export interface Take {
  supply: Supply;
  /** What fits, as far as somebody has written it down. */
  fits: Fit[];
  /** The job only takes it then: 'If the old ones are worn'. `null` if it always does. */
  when: string | null;
}
export const takesOf: (job: JobId, { looks, care }: Pick<CarNow, 'looks' | 'care'>) => Take[] = core.of('finder/takes', 'takesOf');
/** What this car has none of, and the job is about nothing else: fluid for electric steering. */
export const noneFor: (job: JobId, { looks, care }: Pick<CarNow, 'looks' | 'care'>) => Take | null = core.of('finder/takes', 'noneFor');
export interface DueTakes {
  item: CareItem;
  takes: Take[];
}
/**
 * What the jobs surely take that are due now or soon, each part once. A shop brings its own parts, so what a shop does
 * isn't in here.
 */
export const dueTakes: (now: Pick<CarNow, 'looks' | 'care'>) => DueTakes[] = core.of('finder/takes', 'dueTakes');
export const isPart: (line: string) => boolean = core.of('finder/takes', 'isPart');
