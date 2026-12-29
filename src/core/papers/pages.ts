import { papers } from '../papers.ts';
import type { Piece } from '../records.ts';
import type { About, Row, Visit } from './paper.ts';
import type { Placed } from './same-page.ts';

/**
 * What tells that two photos belong together. Whoever empties a glove box takes one receipt after the other, often from the
 * same shop, so that they look alike or come in a row says nothing.
 */
/** One page, made out as far as somebody asks for it, because that takes a while. */
export declare class Page {
  #private;
  readonly number: number;
  readonly pieces: readonly Piece[];
  constructor(number: number, pieces: readonly Piece[]);
  get rows(): readonly Row[];
  visit(about: About): Visit | undefined;
  /** Two receipts can lie next to each other. */
  visits(about: About): readonly Visit[];
  /** It has many days, numbers and sums, and none of them is that of the paper. */
  isHistory(about: About): boolean;
  get words(): readonly string[];
  get placed(): readonly Placed[];
  /** How much could be read. */
  get legible(): number;
  get clearness(): number;
  /** 'Page 2 of 3' */
  get mark(): {
    page: number;
    of?: number;
  } | undefined;
  get goesOn(): boolean;
  /** The back of an invoice has nothing but small print. */
  isBack(about: About): boolean;
}
/** Whether both show the same page. */
export const isRetake: (one: Page, other: Page, about: About) => boolean = papers.of('papers/pages', 'isRetake');
/** Whether both are pages of the same invoice, or of the same history. */
export const belongTogether: (one: Page, other: Page, about: About) => boolean = papers.of('papers/pages', 'belongTogether');
/** How many rows at the top of `lower` are at the bottom of `upper` as well, because somebody took a long page in parts. */
export const stripOf: (upper: readonly Row[], lower: readonly Row[]) => number = papers.of('papers/pages', 'stripOf');
