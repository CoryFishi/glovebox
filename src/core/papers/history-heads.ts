import type { Piece } from '../records.ts';
import { headOf, type Field } from './table-heads.ts';
import type { Line } from './visit-lines.ts';
import { alike, speller } from './visit-words.ts';

/** The headings of a printed table, and what stands in the columns below them. */

export interface Column {
  /** As it was meant: 'Mileage', also if a letter was misread. */
  text: string;
  /** What it says, if anybody knows. */
  field: Field | undefined;
  left: number;
  right: number;
}

const WORDS = `date service serviced services performed completed odometer mileage miles reading description details operation operations amount charges total price cost vendor source location comments notes remarks invoice number
technician advisor opcode gallons repair repairs maintenance work done shop dealer facility type category labor parts customer quantity vehicle history opened closed meter event location task`.split(/\s+/);
const spelling = speller();
for (const word of WORDS) spelling.learn(word);

/** One letter can be misread: 'Mileoge' */
const mended = (text: string): string => text.replace(/[A-Za-z|!\d]{6,}/g, (word) => {
  const shape = alike(word.toLowerCase());
  return spelling.exact(shape) ?? spelling.almost(shape) ?? word;
});

function meaningOf(text: string): Pick<Column, 'text' | 'field'> {
  const [field] = headOf(text).means;
  if (field) return { text, field };
  const other = mended(text);
  const [meant] = headOf(other).means;
  return meant ? { text: other, field: meant } : { text, field: undefined };
}

/** The columns that a line has the headings of. `null` if it is no such line. */
export function headingsIn(line: Line): Column[] | null {
  if (line.cells.length + line.pieces.length < 4 || /\d{3}|\d[/.:-]\d|:\s*\S/.test(line.text) || line.cells.some(({ text }) => /^[•·*▪◦‣+–—-] ?\w/.test(text))) return null;
  const columns = line.cells.flatMap(({ text, left, right }): Column[] => {
    const whole = meaningOf(text);
    const pieces = line.pieces.filter(({ x, width }) => x + width / 2 > left && x + width / 2 < right);
    // Narrow columns are so close to each other that they look like one, but not as close as two words.
    const parts: Piece[][] = [];
    for (const piece of pieces) {
      const last = parts.at(-1)?.at(-1);
      if (last && piece.x - last.x - last.width < 1.2 * Math.min(last.width / last.text.length, piece.width / piece.text.length)) parts.at(-1)!.push(piece);
      else parts.push([piece]);
    }
    if (whole.field) return [{ ...whole, left, right }];
    if (parts.length < 2) return apart({ ...whole, left, right }, line.cells.flatMap((cell) => (cell.text === text ? [] : meaningOf(cell.text).field ?? [])));
    return parts.map((part) => ({ ...meaningOf(part.map((piece) => piece.text).join(' ')), left: part[0]!.x, right: part.at(-1)!.x + part.at(-1)!.width }));
  });
  const known = columns.filter(({ field }) => field);
  const isLong = columns.some(({ text }) => text.length > 40);
  return known.length > 1 && known.length * 2 >= columns.length && !isLong ? columns : null;
}

/** 'Mileage Source' can be read as one text, although each of the two has a column of its own. `others` are the fields of the other columns. */
function apart(column: Column, others: readonly Field[]): Column[] {
  const { text, left, right } = column;
  const found = [...text.matchAll(/ /g)].map(({ index }): Column[] => {
    const at = (letters: number) => left + ((right - left) * letters) / text.length;
    return [{ ...meaningOf(text.slice(0, index)), left, right: at(index) }, { ...meaningOf(text.slice(index + 1)), left: at(index + 1), right }];
  });
  return found.find(([one, other]) => {
    const fields = [one!.field, other!.field];
    return fields.every((field) => field && !others.includes(field)) && fields[0] !== fields[1] && (fields.includes('day') || fields.includes('odometer'));
  }) ?? [column];
}

type Span = Pick<Column, 'left' | 'right'>;
const isOver = (cell: Span, other: Span): boolean => Math.min(cell.right, other.right) - Math.max(cell.left, other.left) > 0.3 * Math.min(cell.right - cell.left, other.right - other.left);

/** Headings can take three lines: 'Odometer' stands above the others, and 'Reading' below them. `from` and `to` are the lines they take. */
export function headingsAt(page: readonly Line[], index: number): { columns: Column[]; from: number; to: number } | null {
  const line = page[index]!;
  const columns = headingsIn(line);
  if (!columns) return null;
  const [above = [], below = []] = [page[index - 1], page[index + 1]].map((other) =>
    other && Math.abs(other.middle - line.middle) < 2.5 * line.height && !/\d/.test(other.text) && other.cells.every(({ text }) => text.length < 20) ? other.cells : []);
  const between = above.flatMap((cell) => {
    const under = below.find((other) => isOver(other, cell));
    const both = under && !columns.some((column) => isOver(cell, column)) ? meaningOf(`${cell.text} ${under.text}`) : undefined;
    return under && both?.field ? [{ ...both, left: Math.min(cell.left, under.left), right: Math.max(cell.right, under.right) }] : [];
  });
  const joined = (all: readonly Column[], cells: typeof above, isAbove: boolean): Column[] | null => {
    if (cells.length === 0 || !cells.every((cell) => [...all, ...between].some((column) => isOver(cell, column)))) return null;
    const both = all.map((column) => {
      const words = cells.filter((cell) => isOver(cell, column)).map(({ text }) => text).join(' ');
      return words ? { ...column, ...meaningOf(isAbove ? `${words} ${column.text}` : `${column.text} ${words}`) } : column;
    });
    return both.every(({ field }, at) => field || !all[at]!.field) ? both : null;
  };
  const withAbove = joined(columns, above, true);
  const withBelow = joined(withAbove ?? columns, below, false);
  return { columns: [...(withBelow ?? withAbove ?? columns), ...between].sort((a, b) => a.left - b.left), from: withAbove ? index - 1 : index, to: withBelow ? index + 1 : index };
}

/** Where one column ends and the next one begins. Between two headings, that is where the fewest texts cross, and wider than the space between two words. */
export function bordersOf(columns: readonly Column[], lines: readonly Pick<Line, 'pieces'>[]): number[] {
  // A sentence below a visit can run across all columns.
  const isWide = ([left, right]: readonly [number, number]) => columns.filter((column) => middleOf(column) > left && middleOf(column) < right).length > 2;
  const texts = lines.flatMap(({ pieces }) => pieces.map(({ x, width }) => [x, x + width] as const));
  const edges = [...columns.map(({ left, right }) => [left, right] as const), ...texts.filter((text) => !isWide(text))];
  return columns.slice(1).map((next, index) => {
    const [from, to] = [middleOf(columns[index]!), middleOf(next)];
    const gaps: { crossed: number; from: number; to: number }[] = [{ crossed: Infinity, from, to: from }];
    for (let at = from; at <= to; at += 0.002) {
      const crossed = edges.filter(([left, right]) => left < at - 0.003 && right > at + 0.003).length;
      const last = gaps.at(-1)!;
      if (crossed === last.crossed) last.to = at;
      else gaps.push({ crossed, from: at, to: at });
    }
    const [best] = gaps.sort((a, b) => a.crossed - b.crossed || b.to - b.from - (a.to - a.from));
    return (best!.from + best!.to) / 2;
  });
}

const middleOf = ({ left, right }: Pick<Column, 'left' | 'right'>): number => (left + right) / 2;

/** In which column something stands. */
export function columnAt(borders: readonly number[], x: number): number {
  const column = borders.findIndex((border) => x < border);
  return column < 0 ? borders.length : column;
}

/** What a line says in one column, and how surely that was read. */
export interface Bit {
  text: string;
  sure: number;
}

/** What a line says in each column. A piece across a border is cut where its nearest space is. */
export function bitsOf(line: Line, borders: readonly number[]): Bit[] {
  const bits: Bit[] = Array.from({ length: borders.length + 1 }, () => ({ text: '', sure: 1 }));
  const add = (column: number, text: string, sure: number) => {
    const bit = bits[column]!;
    if (text.trim()) bits[column] = { text: `${bit.text} ${text.trim()}`.trim(), sure: Math.min(bit.sure, sure) };
  };
  for (const piece of line.pieces) {
    const { x, width, text } = piece;
    const sure = surenessOf(piece);
    const letter = width / Math.max(1, text.length);
    let from = 0;
    borders.forEach((border, column) => {
      const at = (border - x) / letter;
      if (at <= from + 1 || at >= text.length - 1) return;
      const spaces = [...text.matchAll(/\s+/g)].map(({ index }) => index).filter((index) => index > from && Math.abs(index - at) < 4);
      const [space] = spaces.sort((a, b) => Math.abs(a - at) - Math.abs(b - at));
      if (space === undefined) return;
      add(column, text.slice(from, space), sure);
      from = space;
    });
    const rest = text.slice(from);
    // A long text begins in its column and reaches into the next one. A number does so the other way round.
    add(columnAt(borders, /^[\W\d]+$/.test(rest) ? x + width - letter : x + (from + 1) * letter), rest, sure);
  }
  return bits;
}

/** A number has to be right as a whole. A sentence with one wrong letter still says what it says. */
const surenessOf = ({ text, sure = 1 }: Piece): number => (isWords(text) ? sure ** Math.min(1, 6 / text.length) : sure);
export const isWords = (text: string): boolean => /[a-z]{3}/i.test(text);

/** Whether a line runs across the columns, as a sentence below the table does. Its words can have been read one by one. */
export function isAcross({ pieces, cells }: Line, borders: readonly number[]): boolean {
  const crosses = (text: string, left: number, right: number) => text.length > 25 && borders.filter((border) => border > left + 0.01 && border < right - 0.01).length > 1;
  const [first, ...others] = cells;
  return pieces.some(({ x, width, text }) => crosses(text, x, x + width)) || (others.length === 0 && first!.left < borders[0]! && crosses(first!.text, first!.left, first!.right));
}
