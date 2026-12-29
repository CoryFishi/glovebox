import { core } from '../core.ts';
import type { Units } from '../format.ts';
import type { CarNow } from '../now.ts';

/** Everything for one car. The addresses of the stores are left out here, because there are some for each part. */
export const partsText: (now: CarNow, units: Units) => string = core.of('finder/for-claude', 'partsText');
/** One part, by its id, its name, a number or whatever the owner calls it. */
export const partText: (words: string, now: CarNow, units: Units) => string = core.of('finder/for-claude', 'partText');
