import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flatSize, type Corners } from '../src/web/scan/open-cut.ts';
import { findSheet } from '../src/web/scan/open-sheet.ts';

type Color = readonly [red: number, green: number, blue: number];
type Quad = readonly (readonly [x: number, y: number])[];

const WOOD: Color = [120, 84, 56];
const PAPER: Color = [236, 232, 224];
const INK: Color = [60, 60, 66];

/** A photo of 384 × 512 dots: what lies on a table, the last on top. Quads go clockwise. */
function photo(table: Color, ...things: (readonly [Quad, Color])[]) {
  const [width, height] = [384, 512];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at++) {
    const [x, y] = [at % width, Math.floor(at / width)];
    const [, color] = things.findLast(([quad]) => quad.every(([ax, ay], index) => {
      const [bx, by] = quad[(index + 1) % quad.length]!;
      return (bx - ax) * (y - ay) >= (by - ay) * (x - ax);
    })) ?? [[], table];
    // No table and no camera is perfectly even.
    data.set([...color.map((value) => value + ((x * 7 + y * 13) % 5) - 2), 255], at * 4);
  }
  return { data, width, height };
}

const SHEET: Quad = [[88, 62], [306, 78], [322, 440], [66, 424]];
/** Lines of print across the sheet, from its left edge to its right one. */
const line = (y: number, from = 0.1, to = 0.8, high = 5): Quad => {
  const place = (across: number, down: number): [number, number] => [88 - 22 * down + across * (218 + 38 * down), 62 + 362 * down + across * 16];
  const [top, low] = [(y - 62) / 362, (y + high - 62) / 362];
  return [place(from, top), place(to, top), place(to, low), place(from, low)];
};
const print = Array.from({ length: 12 }, (_, index) => [line(100 + index * 25), INK] as const);

/** How far the found corners are from the real ones, in dots of the photo. */
function misses(found: ReturnType<typeof findSheet>): number[] {
  assert.ok(found, 'found none');
  return found.map(({ x, y }, index) => Math.hypot(x * 384 - SHEET[index]![0], y * 512 - SHEET[index]![1]));
}

test('a sheet on a table is found with all four corners, clockwise from its top left one', () => {
  const missed = misses(findSheet(photo(WOOD, [SHEET, PAPER], ...print)));
  assert.ok(missed.every((far) => far < 7), `${missed}`);
});

test('nothing that belongs to a sheet is cut off', () => {
  const bar: Quad = line(62, 0, 1, 34);
  const found = findSheet(photo(WOOD, [SHEET, PAPER], [bar, [30, 70, 160]], ...print.slice(1)));
  if (found) assert.ok(misses(found).every((far) => far < 7), 'without its blue bar');
  const folded = findSheet(photo(WOOD, [SHEET, PAPER], [line(240, 0, 1, 2), [150, 146, 140]], ...print));
  if (folded) assert.ok(misses(folded).every((far) => far < 7), 'only up to its fold');
});

test('in doubt the whole photo stays', () => {
  const small: Quad = SHEET.map(([x, y]) => [x * 0.45, y * 0.45 + 20] as const);
  const second: Quad = small.map(([x, y]) => [x + 190, y + 210] as const);
  assert.equal(findSheet(photo(WOOD, [small, PAPER], [second, PAPER])), null, 'two receipts');
  assert.equal(findSheet(photo(WOOD)), null, 'no paper at all');
  assert.equal(findSheet(photo([233, 230, 225], [SHEET, PAPER], ...print)), null, 'white on white');
  assert.equal(findSheet(photo(WOOD, [SHEET.map(([x, y]) => [x + 140, y] as const), PAPER], ...print)), null, 'its right side isn’t in the photo');
  assert.equal(findSheet(photo([40, 44, 60], [[[40, 60], [340, 60], [340, 450], [40, 450]], PAPER])), null, 'a card on a screenshot');
});

test('a sheet seen from the side gets its real proportions back', () => {
  const size = { width: 3000, height: 4000 };
  // A letter-size sheet, 11 inches below the camera, that leans away and to the side.
  const corners = [[-4.25, -5.5], [4.25, -5.5], [4.25, 5.5], [-4.25, 5.5]].map(([x, y]) => {
    const [lean, side] = [(35 * Math.PI) / 180, (15 * Math.PI) / 180];
    const far = 16 - y! * Math.sin(lean) + x! * Math.sin(side);
    return { x: 1500 + (3000 * x! * Math.cos(side)) / far, y: 2000 + (3000 * y! * Math.cos(lean)) / far };
  }) as unknown as Corners;
  const flat = flatSize(corners, size);
  assert.ok(Math.abs(flat.height / flat.width - 11 / 8.5) < 0.04, `${flat.height / flat.width}`);
  const level = flatSize([{ x: 0, y: 0 }, { x: 850, y: 0 }, { x: 850, y: 1100 }, { x: 0, y: 1100 }], size);
  assert.deepEqual([Math.round(level.width), Math.round(level.height)], [850, 1100]);
});
