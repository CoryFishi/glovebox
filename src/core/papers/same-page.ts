import { papers } from '../papers.ts';

/**
 * Whether two photos show the same page. The next receipt of the same shop has the same words at the same places, so the
 * long numbers decide: the day, the mileage, the number of the invoice.
 */
/** A word and where its middle is, in shares of the page. */
export interface Placed {
  word: string;
  x: number;
  y: number;
  /** How well it was read, from 0 to 1. */
  sure: number;
}
export const isSamePage: (one: readonly Placed[], other: readonly Placed[]) => boolean = papers.of('papers/same-page', 'isSamePage');
/** The number of an invoice as a camera sees it: 'GMCS301266' and 'CMCS301266' are the same one. */
export const asSeen: (number: string) => string = papers.of('papers/same-page', 'asSeen');
