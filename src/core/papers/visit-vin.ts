import { papers } from '../papers.ts';
import type { Row } from './paper.ts';
import { ownOf } from './rows.ts';
import type { Part } from './visit-lines.ts';

const partsOn: (rows: readonly Row[]) => Part[] = papers.of('papers/visit-vin', 'vinsOn');
/**
 * Where the rows have a VIN, up to its last four characters, so that whoever keeps the words of a paper can leave it out.
 * One that was read wrong counts too, and one in several pieces has a part in each of them.
 */
export function vinsOn(rows: readonly Row[]): Part[] {
  const own = ownOf(rows.flatMap(({ pieces }) => pieces));
  return partsOn(rows).map((part) => ({ ...part, piece: own(part.piece) }));
}
