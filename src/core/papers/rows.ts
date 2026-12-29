import { papers } from '../papers.ts';
import type { Piece } from '../records.ts';
import type { Row } from './paper.ts';

/**
 * Puts the pieces of a paper into lines, page by page from top to bottom. On a photo the lines are often a little crooked,
 * and a receipt curls, so the right end of a line can be as high as the left end of the one before.
 */
export const rowsOf: (pieces: readonly Piece[]) => Row[] = papers.of('papers/rows', 'rowsOf');
