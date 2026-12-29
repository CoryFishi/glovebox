import { core } from './core.ts';

/**
 * Trouble codes in plain words. Only standard codes are named here, because
 * the same maker-specific code means different things on different cars.
 */
/** Two bytes from the car as a code: 0x0171 is P0171. */
export const toCode: (high: number, low: number) => string = core.of('codes', 'toCode');
export const NAMES: Record<string, string> = core.constant('codes', 'NAMES');
/** Says in plain words what a code is about, as exactly as is certain. */
export const describeCode: (code: string) => string = core.of('codes', 'describeCode');
/** Explains "bank 1" where a description uses it. */
export const explainBank: (description: string) => string | null = core.of('codes', 'explainBank');
