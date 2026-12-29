import { papers } from '../papers.ts';
import type { Piece } from '../records.ts';
import type { Row } from './paper.ts';

const madeOf: (pieces: readonly Piece[]) => Row[] = papers.of('papers/rows', 'rowsOf');
const nameOf = ({ page, x, y, text }: Piece) => `${page} ${x} ${y} ${text}`;
/** An answer has copies of pieces, and whoever asked may look for their own. */
export function ownOf(pieces: readonly Piece[]): (copy: Piece) => Piece {
  const all = new Map(pieces.map((piece) => [nameOf(piece), piece]));
  return (copy) => all.get(nameOf(copy)) ?? copy;
}

/**
 * Puts the pieces of a paper into lines, page by page from top to bottom. On a photo the lines are often a little crooked,
 * and a receipt curls, so the right end of a line can be as high as the left end of the one before.
 */
export function rowsOf(pieces: readonly Piece[]): Row[] {
  const own = ownOf(pieces);
  return madeOf(pieces).map((row) => ({ ...row, pieces: row.pieces.map(own) }));
}
