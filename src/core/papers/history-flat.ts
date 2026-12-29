import type { Piece } from '../records.ts';
import type { Row } from './paper.ts';
import { rowsOf } from './rows.ts';
import { groupBy } from './table-groups.ts';

/** Rows that were put together anew, and for each of them the one it began in before. */
export interface Moved {
  rows: Row[];
  from: number[];
}

/** Puts the pieces of a photo where they would be if the paper had lain flat and straight, so that whatever is in a column stands right below its heading. */
export function flat(rows: readonly Row[]): Moved {
  const pages = [...groupBy(rows.map((row, at) => ({ row: withoutMerged(row), at })), ({ row }) => row.page).values()].map((page): Moved => {
    const [own, from] = [page.map(({ row }) => row), page.map(({ at }) => at)];
    const filed = straight(own);
    return filed ? { rows: filed.rows, from: filed.from.map((at) => from[at]!) } : { rows: upright(level(own)), from };
  });
  return { rows: pages.flatMap((page) => page.rows), from: pages.flatMap((page) => page.from) };
}

/** Columns can be so narrow that a day and the mileage beside it are read as one text: '03/14/2024 94,207' */
const MERGED = /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}) (\d{1,3}(?:,\d{3})?|\d{4,6})$/;

function withoutMerged(row: Row): Row {
  let { text } = row;
  const pieces = row.pieces.flatMap((piece) => {
    const [all, day = '', number = ''] = MERGED.exec(piece.text) ?? [];
    if (!all) return [piece];
    text = text.replace(all, `${day}\t${number}`);
    const letter = piece.width / all.length;
    const part = (words: string, x: number): Piece => ({ ...piece, text: words, x, width: letter * words.length, ...(piece.sure !== undefined && { sure: piece.sure ** (words.length / all.length) }) });
    return [part(day, piece.x), part(number, piece.x + letter * (day.length + 1))];
  });
  return { ...row, text, pieces };
}

/* Files */

const middleOf = ({ y, height }: Piece): number => y + height / 2;

/** In a file, everything in a line stands equally high, so that a year between two visits can't slip into one of them. `null` for a photo, and for a scan with its words behind it, which can be as crooked. */
function straight(rows: readonly Row[]): Moved | null {
  const pieces = rows.flatMap((row, at) => row.pieces.map((piece) => ({ piece, at }))).sort((a, b) => middleOf(a.piece) - middleOf(b.piece));
  if (pieces.some(({ piece }) => piece.sure !== undefined)) return null;
  const lines: (typeof pieces)[] = [];
  for (const one of pieces) {
    const first = lines.at(-1)?.[0]?.piece;
    if (first && middleOf(one.piece) - middleOf(first) < 0.4 * Math.min(one.piece.height, first.height)) lines.at(-1)!.push(one);
    else lines.push([one]);
  }
  const crooked = lines.filter((line) => middleOf(line.at(-1)!.piece) - middleOf(line[0]!.piece) > 0.15 * line[0]!.piece.height).length;
  if (crooked * 5 > lines.length) return null;
  const moved: Moved = { rows: [], from: [] };
  for (const line of lines) {
    const at = Math.min(...line.map((one) => one.at));
    const isWhole = line.length === rows[at]!.pieces.length && line.every((one) => one.at === at);
    for (const row of isWhole ? [rows[at]!] : rowsOf(line.map(({ piece }) => piece))) {
      moved.rows.push(row);
      moved.from.push(at);
    }
  }
  return moved;
}

/* Lines */

/** So much of the page a line has to reach across to show how steep it is. */
const WIDE = 0.25;

function level(rows: readonly Row[]): Row[] {
  const middles = rows.map(({ pieces }) => pieces.map(({ x, y, width, height }) => [x + width / 2, y + height / 2] as const));
  const steep = middles.map((points) => slopeOf(points));
  return rows.map((row, index) => {
    const near = [0, 1, -1, 2, -2, 3, -3, 4, -4].flatMap((off) => steep[index + off] ?? []).slice(0, 3).sort((a, b) => a - b);
    const slope = near[near.length >> 1] ?? 0;
    const points = middles[index]!;
    const middle = points.reduce((sum, [x, y]) => sum + y - slope * (x - 0.5), 0) / points.length;
    return { ...row, pieces: row.pieces.map((piece) => ({ ...piece, y: middle - piece.height / 2 })) };
  });
}

function slopeOf(points: readonly (readonly [x: number, y: number])[]): number | undefined {
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last || last[0] - first[0] < WIDE) return undefined;
  const [x, y] = [0, 1].map((side) => points.reduce((sum, point) => sum + point[side as 0 | 1], 0) / points.length) as [number, number];
  return points.reduce((sum, point) => sum + (point[0] - x) * (point[1] - y), 0) / points.reduce((sum, point) => sum + (point[0] - x) ** 2, 0);
}

/* Columns */

/** How far a column moves to the right from the top of the page to its bottom: `lean` in the middle, and `fan` more for each page width to the right. */
interface Tilt {
  lean: number;
  fan: number;
}

/** So much of the page is one step to the side. The edges of a column hardly ever differ by more. */
const STEP = 0.008;

function upright(rows: readonly Row[]): Row[] {
  const tilt = tiltOf(rows.flatMap(({ pieces }) => pieces));
  return rows.map((row) => ({ ...row, pieces: row.pieces.map((piece) => moved(piece, tilt)) }));
}

function moved(piece: Piece, tilt: Tilt): Piece {
  const [left, right] = [piece.x, piece.x + piece.width].map((x) => placeOf(x, piece.y + piece.height / 2, tilt)) as [number, number];
  return { ...piece, x: left, width: right - left };
}

const placeOf = (x: number, y: number, { lean, fan }: Tilt): number => x - (lean + fan * (x - 0.5)) * (y - 0.5);

function tiltOf(pieces: readonly Piece[]): Tilt {
  const edges = pieces.map(({ x, y, width, height }) => ({ left: x, right: x + width, y: y + height / 2 }));
  // What nearly stands upright already is no photo.
  let best = { value: 1.03 * aligned(edges, { lean: 0, fan: 0 }), lean: 0, fan: 0 };
  const search = (lean: number, fan: number, reach: number, step: number) => {
    for (let a = lean - reach; a <= lean + reach + 1e-9; a += step) {
      for (let b = fan - 1.5 * reach; b <= fan + 1.5 * reach + 1e-9; b += 3 * step) {
        const value = aligned(edges, { lean: a, fan: b }) * (1 - 0.1 * (Math.abs(a) + Math.abs(b)));
        if (value > best.value) best = { value, lean: a, fan: b };
      }
    }
  };
  search(0, 0, 0.32, 0.016);
  if (best.lean !== 0 || best.fan !== 0) search(best.lean, best.fan, 0.016, 0.004);
  return best;
}

/** How many edges are right above each other. */
function aligned(edges: readonly { left: number; right: number; y: number }[], tilt: Tilt): number {
  const size = Math.ceil(2 / STEP);
  const [lefts, rights] = [new Uint16Array(size), new Uint16Array(size)];
  for (const { left, right, y } of edges) {
    lefts[Math.round((placeOf(left, y, tilt) + 0.5) / STEP)]! += 1;
    rights[Math.round((placeOf(right, y, tilt) + 0.5) / STEP)]! += 1;
  }
  let sum = 0;
  for (let at = 1; at < size; at += 1) sum += (lefts[at - 1]! + lefts[at]!) ** 2 + (rights[at - 1]! + rights[at]!) ** 2;
  return sum;
}
