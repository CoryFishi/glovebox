import { papers } from '../papers.ts';
import type { Row } from './paper.ts';
import type { Part } from './visit-lines.ts';

/** The end of the car's VIN. The whole number is nobody's business, so only its last four characters leave this file. */
/**
 * Where the rows have a VIN, up to its last four characters, so that whoever keeps the words of a paper can leave it out.
 * One that was read wrong counts too, and one in several pieces has a part in each of them.
 */
export const vinsOn: (rows: readonly Row[]) => Part[] = papers.of('papers/visit-vin', 'vinsOn');
