import type { Paper, Piece } from '../records.ts';

/**
 * What was read on a paper, as its record has it. A page can have hundreds of pieces and there can be hundreds of
 * papers, so each takes one short line: page, x, y, width and height in ten-thousandths of the page, how sure it is
 * in percent, and the words.
 */

export const packed = (pieces: readonly Piece[]): string[] =>
  pieces.map(({ page, x, y, width, height, sure = 1, text }) => `${page} ${[x, y, width, height].map((share) => Math.round(share * 10_000)).join(' ')} ${Math.round(sure * 100)} ${text}`);

export function piecesOf({ read = [] }: Pick<Paper, 'read'>): Piece[] {
  return read.flatMap((line) => {
    const [, numbers, text] = /^((?:-?\d+ ){6})(.*)$/s.exec(line) ?? [];
    if (!numbers || text === undefined) return [];
    const [page = 0, x = 0, y = 0, width = 0, height = 0, sure = 0] = numbers.trim().split(' ').map(Number);
    return { page, x: x / 10_000, y: y / 10_000, width: width / 10_000, height: height / 10_000, sure: sure / 100, text };
  });
}

/** How well it could be read, from 0 to 1. A long line counts for more than a short one. */
export const clearnessOf = (pieces: readonly Pick<Piece, 'text' | 'sure'>[]): number =>
  pieces.reduce((sum, { text, sure = 1 }) => sum + text.length * sure, 0) / Math.max(1, pieces.reduce((sum, { text }) => sum + text.length, 0));

/** All words of a paper, for a search and for Claude. */
export const wordsOn = (paper: Pick<Paper, 'read'>): string => piecesOf(paper).map(({ text }) => text).join('\n');
