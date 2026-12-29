import type { Paper, Piece } from '../records.ts';
import { belongTogether, isRest, isRetake, Page, pagesIn, stripOf } from './pages.ts';
import type { About } from './paper.ts';
import { clearnessOf, piecesOf } from './pieces.ts';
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

const known = new WeakMap<Paper, ReadIn>();

export function readIn(paper: Paper): ReadIn {
  const read = known.get(paper) ?? { pages: paper.pages ?? 1, pieces: piecesOf(paper) };
  known.set(paper, read);
  return read;
}

/** So little is clear on all of them that another photo helps more than an answer. */
export const areBlurred = (files: readonly ReadIn[]): boolean => files.length > 0 && files.every(({ pieces }) => pieces.length >= 5 && clearnessOf(pieces) < 0.6);

/** The papers of one invoice, in the order of their pages. `paper` can be any of them. */
export function stackOf(paper: Paper, papers: readonly Paper[]): Paper[] {
  const first = papers.find(({ id }) => id === paper.with) ?? paper;
  return [first, ...papers.filter((one) => one.with === first.id).sort((a, b) => a.id.localeCompare(b.id))];
}

/** All pieces, with their pages counted through all of the files. */
export function inOneRow(files: readonly ReadIn[]): readonly Piece[] {
  if (files.length === 1) return files[0]!.pieces;
  let before = 0;
  return files.flatMap(({ pages, pieces }) => {
    const first = before;
    before += pages;
    return first === 0 ? pieces : pieces.map((piece) => ({ ...piece, page: piece.page + first }));
  });
}

const firstOf = ({ pieces }: ReadIn): Page => pagesIn(pieces)[0] ?? new Page(0, pieces);

/** The number of the invoice says that the next file is another page of it, so it doesn't matter when that comes in. */
export const isRestOf = (last: readonly ReadIn[], next: ReadIn, about: About): boolean => last.some((file) => isRest(firstOf(file), firstOf(next), about));

/** The next photo shows another page of the same invoice: all of them in the order of their pages. `null` if it doesn't. */
export function withPage<T extends ReadIn>(last: readonly T[], next: T, about: About): T[] | null {
  const [page, ...pages] = [next, ...last].map(firstOf) as [Page, ...Page[]];
  if (pages.some((one) => one.mark && one.mark.page === page.mark?.page) || !pages.some((one) => belongTogether(one, page, about))) return null;
  const isFirst = page.mark ? pages.every(({ mark }) => mark && mark.page > page.mark!.page) : pages[0]!.isBack(about) || stripOf(page.rows, pages[0]!.rows) > 0;
  return isFirst ? [next, ...last] : [...last, next];
}

/** The next file shows a page that is in the stack already. */
export function withRetake<T extends ReadIn>(last: readonly T[], next: T, about: About): T[] | null {
  const pages = pagesIn(next.pieces);
  return last.flatMap(({ pieces }) => pagesIn(pieces)).some((one) => pages.some((page) => isRetake(one, page, about))) ? [...last, next] : null;
}

/** What is in the files of one invoice, without what is there twice. Pages are counted through all of them. */
export interface Once {
  pieces: Piece[];
  /** Pages that another photo shows better, each with the page of that one. */
  again: Map<number, number>;
}

export function onlyOnce(files: readonly ReadIn[], about: About): Once {
  let before = 0;
  const pages = files.flatMap((file) => {
    const first = before;
    before += file.pages;
    return pagesIn(file.pieces).map((page) => ({ page, number: first + page.number }));
  });
  const again = new Map<number, number>();
  const best = pages.toSorted((a, b) => b.page.legible - a.page.legible);
  best.forEach(({ page, number }, index) => {
    const alike = best.slice(0, index).filter((other) => isRetake(other.page, page, about));
    // A poor photo often only looks like the second best.
    const better = alike.find((other) => !again.has(other.number)) ?? alike[0];
    if (better) again.set(number, again.get(better.number) ?? better.number);
  });
  const left = pages.filter(({ number }) => !again.has(number)).sort((a, b) => a.number - b.number);
  return {
    pieces: left.flatMap(({ page, number }, index) => {
      const twice = index === 0 ? 0 : stripOf(left[index - 1]!.page.rows, page.rows);
      const those = new Set(page.rows.slice(0, twice).flatMap((row) => row.pieces.map(placeOf)));
      return page.pieces.filter((piece) => !those.has(placeOf(piece))).map((piece) => ({ ...piece, page: number }));
    }),
    again,
  };
}

const placeOf = ({ x, y, text }: Piece): string => `${x} ${y} ${text}`;
