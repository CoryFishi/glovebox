import { core } from '../core.ts';
import type { Kind } from '../looks.ts';
import type { Cause } from '../symptoms.ts';
import type { Supply } from './supplies.ts';

export const TOLD_BY_WORDS: string[] = core.constant('finder/suspects', 'TOLD_BY_WORDS');
/** `null` if there is none to look for, or if a job leads to it already. */
export const partBehind: ({ text, place, job }: Pick<Cause, 'text' | 'place' | 'job'>, car: Kind) => Supply | null = core.of('finder/suspects', 'partBehind');
