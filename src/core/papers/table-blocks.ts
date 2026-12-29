import { jobsIn } from './job-words.ts';
import { calledIn, cardOn, isModel } from './table-cars.ts';
import { dayIn, dayOf } from './table-days.ts';
import { headOf, UNNAMED, type Head } from './table-heads.ts';
import { amountOf } from './table-numbers.ts';
import { turned } from './table-turned.ts';

/** Where the tables of a file begin and end. An app puts several below each other, and people also put two side by side. */

export interface Line {
  /** Which line of the file it is, counted from 0. */
  at: number;
  cells: readonly string[];
  /** An empty line stands before it. */
  isApart: boolean;
  /** It has the names of the columns, however they sound. */
  isHead?: boolean | undefined;
}

export interface Table {
  /** What stands right above it: 'Fill-Up Records' */
  titles: string[];
  heads: Head[];
  /** It has no heading at all. */
  isBare: boolean;
  lines: Line[];
}

export interface Blocks {
  tables: Table[];
  /** Lines above the first table and between two of them: the name of the car, a remark. */
  loose: Line[];
}

const EMPTY = /^(?:[-–—.\s]+|n\/?a|null|none|nil|undefined|nan|\?+|#(?:N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)|\p{Sc}\s*-+)$/iu;
const clean = (cell: string): string => {
  const text = cell.replace(/[\u00a0\u202f\t ]+/g, ' ').trim();
  return EMPTY.test(text) ? '' : text;
};

export function blocksIn(cells: readonly (readonly string[])[]): Blocks {
  const lines: Line[] = [];
  let isApart = true;
  turned(cells.map((row, at) => ({ at, cells: row.map(clean) }))).forEach((row) => {
    const line = { ...row, isApart };
    // A line of dashes separates as well as an empty one.
    isApart = line.cells.every((cell) => cell === '');
    if (!isApart) lines.push(line);
  });

  const tables: Table[] = [];
  let loose: Line[] = [];
  let table: Table | null = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const next = lines[index + 1];
    if (isSection(line)) {
      // In an export the headings follow at once, in whatever language.
      table = { titles: [titleOf(line)], heads: next && !isSection(next) ? next.cells.map(headOf) : [], isBare: false, lines: [] };
      tables.push(table);
      if (table.heads.length > 0) index += 1;
      continue;
    }
    const header = headerAt(lines, index, table !== null && (!line.isApart || !next));
    if (!header) {
      (table?.lines ?? loose).push(line);
      continue;
    }
    index += header.lines - 1;
    // Printed page by page, or once for each year.
    if (table && isSame(header.heads, table.heads)) {
      while (table.lines.length > 0 && filled(table.lines.at(-1)!) === 1 && table.titles.includes(titleOf(table.lines.at(-1)!))) table.lines.pop();
      continue;
    }
    const before = table?.lines ?? loose;
    // The cars of two tables next to each other can also stand a line higher.
    const above = header.above ?? (before.length > 0 && filled(before.at(-1)!) > 1 && before.at(-1)!.cells.every((cell) => !cell || isCar(cell)) ? before.pop()!.cells : undefined);
    const titles = takeTitles(before);
    const parts = sideBySide({ titles, heads: header.heads, isBare: false, lines: [] }, above);
    tables.push(...parts);
    // All parts share the lines until they are cut apart below.
    table = parts[0]!;
    for (const part of parts) part.lines = table.lines;
  }
  if (tables.length === 0) {
    const from = loose.findIndex((line, index) => filled(line) > 1 && (hasDay(line) || loose.slice(index).every((other) => filled(other) > 1)));
    if (from < 0) return { tables, loose };
    const wide = Math.max(...loose.map((line) => line.cells.length));
    tables.push({ titles: loose.slice(0, from).filter((line) => filled(line) === 1).map(titleOf), heads: Array.from({ length: wide }, () => UNNAMED), isBare: true, lines: loose.slice(from) });
    loose = loose.slice(0, from);
  }
  return { tables: tables.map(cutOut), loose };
}

const filled = ({ cells }: Pick<Line, 'cells'>): number => cells.filter(Boolean).length;
const hasDay = ({ cells }: Line): boolean => cells.some((cell) => dayOf(cell) !== null);
const titleOf = ({ cells }: Line): string => (cells.find(Boolean) ?? '').replace(/^#+\s*/, '').trim();

/** '## Log', '##Refuelling' */
const isSection = (line: Line): boolean => filled(line) === 1 && /^##\s*[\p{L}]/u.test(line.cells.find(Boolean)!);

/** Whether a cell is something that was written down, and no heading. */
function isValue(cell: string): boolean {
  if (!/\d/.test(cell) || headOf(cell).means.length > 0) return false;
  return dayOf(cell) !== null || ((amountOf(cell)?.words.replace(/[^a-z]/gi, '').length ?? 9) < 4 && !isModel(cell));
}

const isCar = (cell: string): boolean => ['car', 'kind'].includes(calledIn(cell)?.is ?? '');

interface Header {
  heads: Head[];
  /** How many lines it takes. */
  lines: number;
  /** What stands above the headings, over several columns: 'Fuel', 'Service' */
  above?: readonly string[] | undefined;
}

/** `isAmong`: it stands among the lines of a table, so it has to be clearly a new heading. */
function headerAt(lines: readonly Line[], index: number, isAmong: boolean): Header | null {
  const [line, next, after] = [lines[index]!, lines[index + 1], lines[index + 2]];
  if (line.isHead) return { heads: line.cells.map(headOf), lines: 1 };
  if (filled(line) < 2 || line.cells.some(isValue)) return null;
  // 'Vehicle: Civic' above the headings is no part of them, but 'Betsy' and 'Blue' above those of two tables are their titles.
  const isCard = () => cardOn(line.cells) !== undefined && next!.cells.filter((cell) => headOf(cell).means[0] === 'day').length < 2;
  const isClose = next && !next.isApart && !next.cells.some(isValue) && !isCard();
  if (isClose && filled(next) > 1) {
    const isWhole = isHeader(next.cells, after, isAmong) && line.cells.every((cell, column) => !cell || knownIn([next.cells[column] ?? '']) > 0);
    // Below a table, that is its last line: 'Vehicle serviced' above headings that are printed again.
    const isGroup = line.cells.every((cell) => !cell || (cell.length < 30 && (!isAmong || isCar(cell) || headOf(cell).means.length > 0)));
    if (isWhole && isGroup) return { heads: grouped(line.cells, next.cells), lines: 2, above: line.cells };
    const both = joined(line.cells, next.cells);
    const [own, below, together] = [line.cells, next.cells, both].map(knownIn) as [number, number, number];
    // 'Price per' above 'gallon', and 'Odometer' above '(miles)'.
    if (isHeader(both, after, isAmong) && together > Math.max(own, below) - (own > 0 ? 1 : 0) && next.cells.every((cell, column) => !cell || !line.cells[column] || knownIn([both[column]!]) > 0)) return { heads: both.map(headOf), lines: 2 };
  }
  return isHeader(line.cells, next, isAmong) ? { heads: line.cells.map(headOf), lines: 1 } : null;
}

/** 'Next due' above 'Date' and 'Miles' goes for both. What else stands above whole headings is a title. */
function grouped(above: readonly string[], below: readonly string[]): Head[] {
  let group = '';
  return below.map((cell, column) => {
    group = above[column] || group;
    const [own, both] = [headOf(cell), headOf(`${group} ${cell}`)];
    return both.means[0] === 'due' && (own.means[0] === 'day' || own.means.includes('odometer')) ? both : own;
  });
}

const joined = (above: readonly string[], below: readonly string[]) =>
  Array.from({ length: Math.max(above.length, below.length) }, (_, column) => [above[column], below[column]].filter(Boolean).join(' '));

/** How many cells are headings that somebody would put above a column. */
const knownIn = (cells: readonly string[]): number => cells.filter((cell) => cell && !/:$/.test(cell) && headOf(cell).means.length > 0).length;

function isHeader(cells: readonly string[], next: Line | undefined, isAmong: boolean): boolean {
  const all = cells.filter(Boolean);
  const known = knownIn(cells);
  const strange = all.filter((cell) => headOf(cell).means.length === 0 && cell.length < 30);
  const cars = all.filter(isCar).length > 1 ? strange.filter(isCar).length : 0;
  // 'Winter wheels' next to 'Garage' is one more line, unless a table begins there.
  const jobs = isAmong ? 0 : cars + strange.filter((cell) => jobsIn(cell).length > 0).length;
  if (all.length < 2 || known === 0 || known + jobs < 2 || cells.some(isValue) || all.some((cell) => cell.length > 60)) return false;
  // 'Vehicle' next to 'Truck'
  if (all.every((cell) => headOf(cell).means[0] === 'car')) return false;
  if ((known + jobs) * 2 > all.length) return true;
  // Many of the words are strange, but what stands below them is what the others say.
  const isAboveDay = cells.some((cell, column) => headOf(cell).means[0] === 'day' && dayOf(next?.cells[column] ?? '') !== null);
  return known > 1 && !!next && (isAboveDay || (known + jobs) * 2 === all.length) && next.cells.filter(isValue).length > 1;
}

const isSame = (one: readonly Head[], other: readonly Head[]) => one.map(({ words }) => words).join('|').replace(/\|+$/, '') === other.map(({ words }) => words).join('|').replace(/\|+$/, '');

/** When somebody made the list: 'Updated 3/2/2025' */
export const STAMP = /^\W*(?:(?:last|date) )?(?:updated?|printed|exported|created|generated|prepared|downloaded|revised|as of)\b/i;

/** Lines with a single text right above the headings are what the table is called. 'Bought 5/3/2019 for $9,800' isn't. */
function takeTitles(lines: Line[]): string[] {
  const titles: string[] = [];
  const isTitle = (title: string) => /^(?:19|20)\d\d$/.test(title) || STAMP.test(title) || (!isValue(title) && dayIn(title) === null) || isCar(title) || cardOn([title]) !== undefined;
  while (lines.length > 0 && filled(lines.at(-1)!) === 1 && isTitle(titleOf(lines.at(-1)!))) titles.unshift(titleOf(lines.pop()!));
  return titles;
}

interface Part extends Table {
  from?: number;
  /** The last one goes on to the end of the lines. */
  to?: number | undefined;
  /** So many of the first columns belong to it as well. */
  shared?: number | undefined;
}

/** A second 'Date' begins a table of its own. 'Service' in front of the first one is about both. */
function sideBySide(table: Part, above: readonly string[] | undefined): Part[] {
  const { heads, titles } = table;
  const [first = 0, ...others] = heads.flatMap(({ means, words }, column) => (means[0] === 'day' && heads.findIndex((head) => head.means[0] === 'day' && head.words === words) !== -1 && isAgain(heads, column) ? [column] : []));
  const begins = others.length > 0 ? [first, ...others] : [0];
  const tells = (some: readonly Head[]) => some.some(({ means }) => means[0] === 'what' || means[0] === 'kind');
  return begins.map((begin, index) => {
    const to = begins[index + 1];
    const shared = others.length > 0 && tells(heads.slice(0, first)) && !tells(heads.slice(begin, to)) ? first : 0;
    const from = index === 0 && shared === 0 ? 0 : begin;
    const own = [...(above?.slice(from, to).filter(Boolean) ?? []), ...namedIn(heads.slice(from, to))];
    return { ...table, titles: [...titles, ...own], heads: [...heads.slice(0, shared), ...heads.slice(from, to)], from, to, shared };
  });
}

/** Some people write the car where 'Date' would stand. Two of them are columns about what each one has cost. */
function namedIn(heads: readonly Head[]): string[] {
  const names = heads.filter(({ text }) => text && isCar(text));
  return names.length === 1 && names[0]!.means.length === 0 ? [names[0]!.text] : [];
}

/** Whether another column has the same name, or it is the first that has it. */
const isAgain = (heads: readonly Head[], column: number) => heads.filter(({ words }) => words === heads[column]!.words).length > 1;

/** Only its own columns, and only the lines that have something there. */
function cutOut({ from = 0, to, shared = 0, ...table }: Part): Table {
  const own = (line: Line) => line.cells.slice(from, to);
  const lines = from === 0 && to === undefined ? table.lines : table.lines.filter((line) => own(line).some(Boolean)).map((line) => ({ ...line, cells: [...line.cells.slice(0, shared), ...own(line)] }));
  // Simply Auto doesn't quote its last column, so every comma in it makes another cell.
  if (table.heads.at(-1)?.words === 'record desc') return { ...table, lines: lines.map((line) => ({ ...line, cells: [...line.cells.slice(0, table.heads.length - 1), line.cells.slice(table.heads.length - 1).filter(Boolean).join(', ')] })) };
  const wide = lines.reduce((most, { cells }) => Math.max(most, cells.length), table.heads.length);
  const heads = Array.from({ length: wide }, (_, column) => table.heads[column] ?? UNNAMED);
  return { ...table, heads, lines: dittoed(lines) };
}

export const DITTO = /^(?:["“”〃]|''|["“”] ?["“”]|[-–—]+ ?["“”] ?[-–—]+|same(?: as (?:above|last|before))?|ditto|do\.|see above|\^+|↓|as above)$/i;

/** 'Same' and '"' stand for what is written above them. */
function dittoed(lines: readonly Line[]): Line[] {
  const above: string[] = [];
  return lines.map((line) => {
    const cells = line.cells.map((cell, column) => {
      const own = DITTO.test(cell) ? (above[column] ?? '') : cell;
      if (own) above[column] = own;
      return own;
    });
    return cells.some((cell, column) => cell !== line.cells[column]) ? { ...line, cells } : line;
  });
}
