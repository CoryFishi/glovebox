import { papers } from '../papers.ts';
import type { Paper, Piece } from '../records.ts';

/**
 * What was read on a paper, as its record has it. A page can have hundreds of pieces and there can be hundreds of
 * papers, so each takes one short line: page, x, y, width and height in ten-thousandths of the page, how sure it is
 * in percent, and the words.
 */
export const packed: (pieces: readonly Piece[]) => string[] = papers.of('papers/pieces', 'packed');
export const piecesOf: ({ read }: Pick<Paper, 'read'>) => Piece[] = papers.of('papers/pieces', 'piecesOf');
/** All words of a paper, for a search and for Claude. */
export const wordsOn: (paper: Pick<Paper, 'read'>) => string = papers.of('papers/pieces', 'wordsOn');
