import { isSpreadsheet } from '../../core/papers/file-type.ts';
import type { About, Visit } from '../../core/papers/paper.ts';
import { onlyOnce, readIn } from '../../core/papers/stack.ts';
import type { Paper, Piece } from '../../core/records.ts';

/** One page, as its owner leafs through them. */
export interface SheetPage {
  paper: Paper;
  /** Counted in its own file. */
  page: number;
  /** Counted through all files that belong together, as in the pieces of `mattersIn`. */
  number: number;
  /** There is a clearer photo of the same page. */
  isOlder: boolean;
}

/** Of a spreadsheet there is no picture. */
export const hasPicture = ({ type }: Pick<Paper, 'type'>): boolean => !isSpreadsheet(type);

/** Every page of papers that belong together, in the order of `stackOf`. Older photos of a page come last. */
export function sheetsOf(papers: readonly Paper[], about: About): SheetPage[] {
  const again = papers.length > 1 ? onlyOnce(papers.map(readIn), about).again : new Map<number, number>();
  const all = papers.flatMap((paper) => Array.from({ length: paper.pages ?? 1 }, (_, page) => ({ paper, page })));
  const pages = all.map((one, number) => ({ ...one, number, isOlder: again.has(number) })).filter(({ paper }) => hasPicture(paper));
  return [...pages.filter(({ isOlder }) => !isOlder), ...pages.filter(({ isOlder }) => isOlder)];
}

/** What a visit says, by the names that forms and `auto.unsure` have for it. */
export type Field = 'jobs' | 'on' | 'odometer' | 'shop' | 'cost' | 'liters' | 'parts' | 'advice';

export const FIELDS: readonly Field[] = ['jobs', 'on', 'odometer', 'shop', 'cost', 'liters', 'parts', 'advice'];

export function piecesIn(visit: Visit, field: Field): readonly Piece[] {
  if (field === 'jobs') return [...visit.jobs, ...visit.others].flatMap(({ from }) => from);
  if (field === 'parts' || field === 'advice') return visit[field].flatMap(({ from }) => from);
  return visit[field]?.from ?? [];
}

/** The smallest box around all of it, in shares of the page. */
export const boxOf = (pieces: readonly Piece[]) => ({
  left: Math.min(...pieces.map(({ x }) => x)),
  top: Math.min(...pieces.map(({ y }) => y)),
  right: Math.max(...pieces.map(({ x, width }) => x + width)),
  bottom: Math.max(...pieces.map(({ y, height }) => y + height)),
});

/** A frame around print, in shares of the page. */
export interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Frames that leave the print readable. One around every word would cross out its neighbors, so words side by side and
 * lines right below each other share one.
 *
 * `shape`: the width of the page by its height.
 */
export function framesOf(pieces: readonly Piece[], shape: number): Frame[] {
  let groups: Piece[][] = [];
  for (const piece of pieces) {
    const isNear = (group: Piece[]) => group.some((other) => areNear(piece, other, shape));
    groups = [...groups.filter((group) => !isNear(group)), [piece, ...groups.filter(isNear).flat()]];
  }
  return groups.map((group) => {
    const { left, top, right, bottom } = boxOf(group);
    const line = group.reduce((sum, { height }) => sum + height, 0) / group.length;
    const [aside, above] = [(0.35 * line) / shape, 0.08 * line];
    return { left: left - aside, top: top - above, width: right - left + 2 * aside, height: bottom - top + 2 * above };
  });
}

function areNear(one: Piece, other: Piece, shape: number): boolean {
  const line = Math.min(one.height, other.height);
  /** The gaps between them in heights of a line. Less than nothing if they overlap. */
  const aside = ((Math.max(one.x, other.x) - Math.min(one.x + one.width, other.x + other.width)) * shape) / line;
  const below = (Math.max(one.y, other.y) - Math.min(one.y + one.height, other.y + other.height)) / line;
  return (below < -0.5 && aside < 1.5) || (aside < 0 && below < 0.8);
}

/** The page to open for what was read there. -1 if it is on none of them. */
export const pageWith = (pages: readonly SheetPage[], marked: readonly Piece[]): number => pages.findIndex(({ number }) => marked.some(({ page }) => page === number));
