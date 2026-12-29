import { core } from './core.ts';
import type { Cause } from './symptoms.ts';

/**
 * How an owner can tell whether it is this suspect, for the faults in stories.ts, by the words that stand there.
 *
 * Only what is safe without special tools: with the car off, or from a distance. `job` is what usually fixes it. An
 * empty one takes a shop to tell. test/checks.test.ts makes sure that every suspect is in here.
 */
type Check = Pick<Cause, 'check' | 'job'>;
export const CHECKS: Readonly<Record<string, Check>> = core.constant('checks', 'CHECKS');
