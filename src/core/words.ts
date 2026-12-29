import { core } from './core.ts';

/** Puts texts together. Knows nothing about cars. */
/** Joins 'Tires rotated' to a sentence, but leaves 'A/C', 'HVAC' and 'Jan 2027' alone. */
export const lower: (text: string) => string = core.of('words', 'lower');
/** 'a, b and c' */
export const listed: (names: string[]) => string = core.of('words', 'listed');
/** Enough of a longer text to stand in a list. */
export const firstLine: (text: string | undefined) => string = core.of('words', 'firstLine');
/** A number and its unit stay on one line: '50 miles', '(11.7 in)'. */
export const unbroken: (text: string) => string = core.of('words', 'unbroken');
