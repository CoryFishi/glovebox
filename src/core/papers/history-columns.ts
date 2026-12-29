import { bordersOf, headingsAt, headingsIn, isWords, type Column } from './history-heads.ts';
import { OF_REPORT } from './history-told.ts';
import { BELOW_NAME } from './history-words.ts';
import { dayOf, type Day } from './table-days.ts';
import { groupBy } from './table-groups.ts';
import type { Cell, Line } from './visit-lines.ts';

/** Where the columns of a report stand. That can change from page to page. */

/** Which column has what. The last one tells what happened. */
export interface Layout {
  columns: readonly Column[];
  day: number;
  stand: number;
  source: number;
}

/** A part of a page whose columns stay the same. */
export interface Part extends Layout {
  /** Whether the headings stand right above it, and not on the page before. */
  isHeaded: boolean;
  borders: number[];
  lines: Line[];
  page: number;
}

/** What stands above the first headings only repeats what follows, unless it is on their page and has days. A page without headings, such as a photo of a single one, is read by where its texts stand. */
export function partsOf(lines: readonly Line[]): Part[] {
  const parts: Omit<Part, 'borders'>[] = [];
  const bare = lines.map(withoutColons);
  const above: Line[] = [];
  let below = 0;
  lines.forEach((line, index) => {
    if (index < below) return;
    const [layout, last] = [layoutAt(bare, index), parts.at(-1)];
    if (layout) {
      if (layout.from < index) (last?.lines ?? above).pop();
      below = layout.to + 1;
      parts.push({ ...layout, isHeaded: true, page: line.page, lines: [] });
    } else if (last && last.page === line.page) last.lines.push(line);
    else if (last) parts.push({ ...last, isHeaded: false, page: line.page, lines: [line] });
    else above.push(line);
  });
  parts.unshift(...[...groupBy(above, ({ page }) => page)].flatMap(([page, its]) => {
    const next = parts.find((part) => part.page === page);
    const layout = next ? its.some(({ cells: [first] }) => WITH_DAY.test(first!.text)) && next : layoutBelow(its);
    return layout ? [{ ...layout, isHeaded: false, page, lines: its }] : [];
  }));
  return [...groupBy(parts, ({ columns }) => columns).values()].flatMap((alike) => {
    const { columns, day } = alike[0]!;
    const edges = alike.map(edgeOf);
    const first = edges.find((edge) => edge !== undefined);
    // On a photo, the columns of the next page stand somewhere else.
    const off = edges.map((edge) => (edge === undefined ? 0 : edge - first!));
    const borders = bordersOf(columns, alike.flatMap(({ lines: own }, index) => own.map(({ pieces }) => ({ pieces: pieces.map((piece) => ({ ...piece, x: piece.x - off[index]! })) }))));
    // Whatever stands to the left of the days is about the owner.
    if (day > 0 && first !== undefined) borders[day - 1] = Math.max(borders[day - 1]!, first - 0.005);
    return alike.map((part, index) => {
      const by = off[index]!;
      return { ...part, columns: columns.map((column) => ({ ...column, left: column.left + by, right: column.right + by })), borders: borders.map((border) => border + by) };
    });
  });
}

const withoutColons = (line: Line): Line => {
  const bare = <T extends { text: string }>(one: T): T => ({ ...one, text: one.text.replace(/ ?:(?=\t|$)/g, '') });
  return { ...bare(line), cells: line.cells.map(bare), pieces: line.pieces.map(bare) };
};

/** `from` and `to` are the lines that the headings take. */
function layoutAt(lines: readonly Line[], index: number): (Layout & { from: number; to: number }) | null {
  const columns = headingsIn(lines[index]!);
  if (!columns) return null;
  const alone = layoutOf(columns);
  if (alone) return { ...alone, from: index, to: index };
  const { columns: all, from, to } = headingsAt(lines, index)!;
  const layout = layoutOf(all);
  return layout && { ...layout, from, to };
}

function layoutOf(columns: readonly Column[]): Layout | null {
  const at = (is: (column: Column) => boolean) => columns.findIndex(is);
  const [day, stand, source] = [at(({ field }) => field === 'day'), at(({ field }) => field === 'odometer'), at(({ text }) => /\bsource\b/i.test(text))] as const;
  const isPriced = columns.some(({ field }) => field === 'cost' || field === 'price' || field === 'volume');
  // Something behind the last heading was only misread.
  const told = columns.findLastIndex(({ field }) => field === 'notes' || field === 'what');
  return Math.min(day, stand, source) < 0 || source === columns.length - 1 || isPriced ? null : { columns: told > source ? columns.slice(0, told + 1) : columns, day, stand, source };
}

/** The columns of a page without headings. Each event begins with its day, and beside that stand the mileage, who told of it, and what happened. */
function layoutBelow(lines: readonly Line[]): Layout | null {
  const rows = lines.flatMap(({ cells: [first, ...others] }) => {
    const [on] = WITH_DAY.exec(first!.text) ?? [];
    // The mileage and the name of the shop can be so close to the day that they look like one.
    return on ? [{ day: { ...first!, right: first!.left + ((first!.right - first!.left) * on.length) / first!.text.length }, others }] : [];
  });
  const last = rows.flatMap(({ others }) => others.findLast(({ text }) => isWords(text)) ?? []);
  if (last.length === 0 || last.length * 2 < rows.length || (last.length < 2 && !OF_REPORT.test(last[0]!.text))) return null;
  const [day, told] = [spanOf(rows.map((row) => row.day)), spanOf(last)];
  if (last.filter(({ left }) => Math.abs(left - told.left) < 0.03).length * 2 <= last.length) return null;
  const namesIn = (cells: readonly Cell[], to: number) => cells.filter(({ text, left }) => left > day.right && left < to && /^[a-z]/i.test(text) && !BELOW_NAME.test(text));
  const own = inColumns(lines.flatMap(({ cells }) => namesIn(cells, told.left - 0.08))).reduce<Cell[]>((most, one) => (one.length > most.length ? one : most), []);
  if (own.length < 2) return null;
  const source = spanOf(own);
  const places = rows.flatMap(({ others }) => namesIn(others, source.left - 0.05).slice(0, 1));
  const place = places.length * 2 > rows.length ? [{ text: 'Location', field: undefined, ...spanOf(places) }] : [];
  const stands = rows.flatMap(({ others }) => others.filter(({ text, left }) => left < source.left && IS_STAND.test(text)));
  const stand = stands.length > 0 ? spanOf(stands) : { left: (place.at(-1) ?? day).right + 0.01, right: source.left - 0.01 };
  const columns: Column[] = [{ text: 'Date', field: 'day', ...day }, ...place, { text: 'Mileage', field: 'odometer', ...stand }, { text: 'Source', field: 'shop', ...source }, { text: 'Comments', field: 'notes', ...told }];
  return { columns, day: 0, stand: columns.length - 3, source: columns.length - 2 };
}

export const WITH_DAY = /^\W*\d{1,2}\D\d{1,2}\D(?:19|20)\d\d\b/;
const IS_STAND = /^\W*\d[\d,.]*(?: ?(?:miles|mi|km))?\W*$/i;

const spanOf = (cells: readonly Cell[]): Pick<Column, 'left' | 'right'> => {
  const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!;
  return { left: middle(cells.map(({ left }) => left)), right: middle(cells.map(({ right }) => right)) };
};

/** What begins at the same place, from left to right. */
function inColumns(cells: readonly Cell[]): Cell[][] {
  const columns: Cell[][] = [];
  for (const cell of [...cells].sort((a, b) => a.left - b.left)) {
    const last = columns.at(-1);
    if (last && cell.left - last.at(-1)!.left < 0.01) last.push(cell);
    else columns.push([cell]);
  }
  return columns;
}

/** Where the days of a part begin. */
function edgeOf(part: Omit<Part, 'borders'>): number | undefined {
  const lefts = part.lines.flatMap((line) => dayCellOf(line, part)?.left ?? []);
  return lefts.sort((a, b) => a - b)[lefts.length >> 1];
}

/** The days of the owners have two digits for the year. */
export const dayCellOf = ({ cells }: Line, { columns, day }: Layout): Cell | undefined =>
  cells.find(({ text, left }) => isWhole(dayOf(text)) && /\d{4}/.test(text) && Math.abs(left - columns[day]!.left) < 0.15);

export const isWhole = (day: Day | null): day is Day => !!day && day.year !== undefined && (day.pair ?? day.date) !== undefined;
