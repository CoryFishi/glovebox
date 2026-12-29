import { papers } from '../papers.ts';
import type { Paper, Piece } from '../records.ts';
import type { About } from './paper.ts';
import type { Sheet } from './workbook.ts';

/**
 * Photos that belong together. An invoice of three pages is three photos, and whoever isn't happy with one takes another.
 * Nobody should have to tell Glovebox which is which.
 */
/** What was read in one file. */
export interface ReadIn {
  pages: number;
  /** Each with the page it is on, counted from 0. */
  pieces: readonly Piece[];
  /** Only for a spreadsheet. */
  sheets?: readonly Sheet[] | undefined;
}
export const readIn: (paper: Paper) => ReadIn = papers.of('papers/stack', 'readIn');
/** So little is clear on all of them that another photo helps more than an answer. */
export const areBlurred: (files: readonly ReadIn[]) => boolean = papers.of('papers/stack', 'areBlurred');
/** The papers of one invoice, in the order of their pages. `paper` can be any of them. */
export const stackOf: (paper: Paper, papers: readonly Paper[]) => Paper[] = papers.of('papers/stack', 'stackOf');
/** All pieces, with their pages counted through all of the files. */
export const inOneRow: (files: readonly ReadIn[]) => readonly Piece[] = papers.of('papers/stack', 'inOneRow');
/** The number of the invoice says that the next file is another page of it, so it doesn't matter when that comes in. */
export const isRestOf: (last: readonly ReadIn[], next: ReadIn, about: About) => boolean = papers.of('papers/stack', 'isRestOf');
/** The next photo shows another page of the same invoice: all of them in the order of their pages. `null` if it doesn't. */
export const withPage: <T extends ReadIn>(last: readonly T[], next: T, about: About) => T[] | null = papers.of('papers/stack', 'withPage');
/** The next file shows a page that is in the stack already. */
export const withRetake: <T extends ReadIn>(last: readonly T[], next: T, about: About) => T[] | null = papers.of('papers/stack', 'withRetake');
/** What is in the files of one invoice, without what is there twice. Pages are counted through all of them. */
export interface Once {
  pieces: Piece[];
  /** Pages that another photo shows better, each with the page of that one. */
  again: Map<number, number>;
}
export const onlyOnce: (files: readonly ReadIn[], about: About) => Once = papers.of('papers/stack', 'onlyOnce');
