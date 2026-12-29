import { parseNumber } from '../core/format.ts';

/** More than anybody means. What is worked out from it could be too large for a number. */
const MOST = 1e12;

/** What was typed as a number. `null` if it can't be read. */
export function typedNumber(text: string, isWhole?: boolean): number | null {
  const number = parseNumber(text, isWhole);
  return number !== null && number > MOST ? null : number;
}
