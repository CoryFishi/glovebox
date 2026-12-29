import { papers } from '../papers.ts';
import type { Piece } from '../records.ts';
import type { About, Row } from './paper.ts';
import type { Placed } from './same-page.ts';

/**
 * What tells that two photos belong together. Whoever empties a glove box takes one receipt after the other, often from the
 * same shop, so that they look alike or come in a row says nothing.
 */

/** One page. What is on it is made out when somebody asks for it. */
export class Page {
  readonly number: number;
  readonly pieces: readonly Piece[];

  constructor(number: number, pieces: readonly Piece[]) {
    this.number = number;
    this.pieces = pieces;
  }

  get rows(): readonly Row[] {
    return rowsOn(this);
  }

  get placed(): readonly Placed[] {
    return placedOn(this);
  }
}
const rowsOn: (page: Page) => readonly Row[] = papers.of('papers/pages', 'rowsOn');
const placedOn: (page: Page) => readonly Placed[] = papers.of('papers/pages', 'placedOn');
/** Whether both show the same page. */
export const isRetake: (one: Page, other: Page, about: About) => boolean = papers.of('papers/pages', 'isRetake');
/** Whether both are pages of the same invoice, or of the same history. */
export const belongTogether: (one: Page, other: Page, about: About) => boolean = papers.of('papers/pages', 'belongTogether');
/** How many rows at the top of `lower` are at the bottom of `upper` as well, because somebody took a long page in parts. */
export const stripOf: (upper: readonly Row[], lower: readonly Row[]) => number = papers.of('papers/pages', 'stripOf');
