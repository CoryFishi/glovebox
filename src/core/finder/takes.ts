import { servicesOf, type CareItem } from '../care.ts';
import type { JobId } from '../jobs.ts';
import type { CarNow } from '../now.ts';
import { commonNeeds, fitsOf, isNone, type Fit } from './fits.ts';
import { suppliesFor, type Supply } from './supplies.ts';

/** Something that a job takes from the store. */
export interface Take {
  supply: Supply;
  /** What fits, as far as somebody has written it down. */
  fits: Fit[];
  /** The job only takes it then: 'If the old ones are worn'. `null` if it always does. */
  when: string | null;
}

export function takesOf(job: JobId, { looks, care }: Pick<CarNow, 'looks' | 'care'>): Take[] {
  const takes = suppliesFor(looks).flatMap((supply): Take[] => {
    const sometimes = supply.maybe?.[job];
    if (!supply.jobs.includes(job) && !sometimes) return [];
    const fits = fitsOf(supply, care, job);
    if (isNone(fits)) return [];
    const needs = commonNeeds(fits);
    if (needs.length > 0) return [{ supply, fits, when: `Only with ${needs.join(' and ')}` }];
    // The manual of this car wants a new one every time.
    const always = !sometimes || fits.some(({ tells }) => tells === 'new');
    return [{ supply, fits, when: always ? null : sometimes }];
  });
  return takes.sort((a, b) => Number(!!a.when) - Number(!!b.when));
}

/** What this car has none of, and the job is about nothing else: fluid for electric steering. */
export function noneFor(job: JobId, { looks, care }: Pick<CarNow, 'looks' | 'care'>): Take | null {
  const own = suppliesFor(looks).filter(({ jobs }) => jobs.includes(job)).map((supply) => ({ supply, fits: fitsOf(supply, care, job), when: null }));
  return own.every(({ fits }) => isNone(fits)) ? (own[0] ?? null) : null;
}

export interface DueTakes {
  item: CareItem;
  takes: Take[];
}

/**
 * What the jobs surely take that are due now or soon, each part once. A shop brings its own parts, so what a shop does
 * isn't in here.
 */
export function dueTakes(now: Pick<CarNow, 'looks' | 'care'>): DueTakes[] {
  const told = new Set<string>();
  return servicesOf(now.care)
    .flatMap(({ items }) => items)
    .filter(({ job }) => job.effort !== 'shop')
    .flatMap((item) => {
      const takes = takesOf(item.job.id, now).filter(({ supply, when }) => !when && !told.has(supply.id));
      for (const { supply } of takes) told.add(supply.id);
      return takes.length > 0 ? [{ item, takes }] : [];
    });
}

/** Lines of what a job needs that are parts. All others are tools and rags. */
const PART = /^(?:Oil of|A new |New |A quart|Ready-mixed|The fluid|A jug|Throttle cleaner|White lithium grease|Washer fluid)/;
export const isPart = (line: string): boolean => PART.test(line);
