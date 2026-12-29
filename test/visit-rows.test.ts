import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rowsOf } from '../src/core/papers/rows.ts';
import type { Piece } from '../src/core/records.ts';
import { typed } from './visit-text.ts';

const PAPER = `
SADDLE ROAD GARAGE                          INVOICE 4471
412 Saddle Road, Benson, AZ 85602           03/14/2026
(520) 555-0171                              Page 1

2008 Pontiac Torrent                        Odometer 151,204
VIN 2CKDL43F3U6040417                       Tag 14

DESCRIPTION                    QTY    PRICE    AMOUNT
Oil and filter change            1    54.99     54.99
  5W-30 high mileage oil         5     6.80     34.00
  Oil filter DL-3980             1     8.49      8.49
Tire rotation                    1    20.00     20.00
Front brake pads, ceramic        1    64.00     64.00
Brake rotor, front               2    71.50    143.00
Labor, front brakes            1.5   110.00    165.00
Cabin air filter                 1    24.99     24.99
Shop supplies                                   12.40

                               Parts           274.48
                               Labor           239.99
                               Subtotal        526.87
                               Tax              23.88
                               TOTAL          $550.75

RECOMMENDED
Rear brake pads at 3 mm, replace within 5,000 miles
Coolant is due at 160,000 miles

Thank you for your business!`;

const linesOf = (pieces: readonly Piece[]) => rowsOf(pieces).map(({ text }) => text);
const FLAT = linesOf(typed(PAPER));

type Camera = (x: number, y: number) => [x: number, y: number];

/** The paper as a camera sees it. */
const photographed = (camera: Camera, text = PAPER): Piece[] => typed(text, 0.95).map((piece) => {
  const { x, y, width, height } = piece;
  const at = y + height / 2;
  const [left, middle, right] = [camera(x, at), camera(x + width / 2, at), camera(x + width, at)];
  const [wide, high] = [right[0] - left[0], camera(x + width / 2, y + height)[1] - camera(x + width / 2, y)[1]];
  return { ...piece, x: middle[0] - wide / 2, y: middle[1] - high / 2, width: wide, height: high };
});

const turned = (degrees: number, size = 0.8): Camera => (x, y) => {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return [0.5 + size * ((x - 0.5) * cos - (y - 0.5) * sin), 0.5 + size * ((x - 0.5) * sin + (y - 0.5) * cos)];
};

test('words are a space apart and columns a tab', () => {
  assert.equal(FLAT[0], 'SADDLE ROAD GARAGE\tINVOICE 4471');
  assert.ok(FLAT.includes('Oil and filter change\t1\t54.99\t54.99'));
  assert.ok(FLAT.includes('TOTAL\t$550.75'));
  const [oil, change] = typed('Oil   change', 0.9) as [Piece, Piece];
  assert.deepEqual(linesOf([oil, { ...change, x: oil.x + oil.width + oil.width / 3 }]), ['Oil change'], 'also if they were read one by one');
});

test('every piece is in one line, in whichever order they come', () => {
  const pieces = typed(PAPER);
  const mixed = pieces.map((piece, at) => ({ piece, at: (at * 37) % pieces.length })).sort((a, b) => a.at - b.at).map(({ piece }) => piece);
  assert.deepEqual(linesOf(mixed), FLAT);
  assert.deepEqual(new Set(rowsOf(mixed).flatMap((row) => row.pieces)), new Set(pieces));
});

test('pages stay apart and in their order', () => {
  const rows = rowsOf(typed('First page\fSecond page\fThird page').reverse());
  assert.deepEqual(rows.map(({ page, text }) => [page, text]), [[0, 'First page'], [1, 'Second page'], [2, 'Third page']]);
});

test('a paper held askew has the same lines', () => {
  for (const degrees of [-11, -6, -2, 2, 6, 11]) assert.deepEqual(linesOf(photographed(turned(degrees))), FLAT, `${degrees} degrees`);
});

test('a paper taken from the side or from below has the same lines, although they fan out', () => {
  const from = (across: number, down: number): Camera => (x, y) => {
    const far = 1 + across * (x - 0.5) + down * (y - 0.5);
    return [0.5 + (0.8 * (x - 0.5)) / far, 0.5 + (0.8 * (y - 0.5)) / far];
  };
  for (const [across, down] of [[0.25, 0], [-0.25, 0], [0, 0.3], [0.2, 0.2], [-0.2, 0.2]] as const) assert.deepEqual(linesOf(photographed(from(across, down))), FLAT, `${across}, ${down}`);
});

test('a curled receipt has the same lines, also if they bend by two of them', () => {
  const bends: Record<string, (x: number, y: number) => number> = { arch: (x) => 4 * (x - 0.5) ** 2, fold: (x) => 2 * Math.abs(x - 0.5), wave: (x, y) => Math.sin(3 * x + 2 * y), corner: (x, y) => (x * y) ** 2 };
  for (const [name, bend] of Object.entries(bends)) {
    for (const much of [-0.045, -0.03, -0.015, 0.015, 0.03, 0.045]) assert.deepEqual(linesOf(photographed((x, y) => [x, 0.05 + 0.9 * (y + much * bend(x, y))])), FLAT, `${name} ${much}`);
  }
});

test('small print on the left doesn’t move the amounts of the table beside it to other words', () => {
  const at = (text: string, x: number, y: number, width: number, height: number): Piece => ({ text, page: 0, x, y: y - height / 2, width, height, sure: 0.95 });
  const print = ['All work is done by the hour at the', 'posted rate unless a flat rate is', 'shown. Old parts are thrown away', 'after two days unless you ask us', 'to keep them. New parts carry the', 'warranty of their maker. We are', 'not liable for things left in the', 'vehicle. Please check your wheel', 'nuts again after fifty miles.'];
  const sums = [['Labor', '284.10'], ['Parts', '96.45'], ['Sublet', '0.00'], ['Supplies', '7.20'], ['Fees', '0.00'], ['Total charges', '387.75'], ['Less deductible', '0.00'], ['Sales tax', '19.39']] as const;
  // The columns are as far apart as they are on a form, and the small print has lines of its own.
  for (const [pitch, above] of [[0.038, 0.01], [0.044, -0.012], [0.044, 0], [0.048, -0.02]] as const) {
    for (const slope of [-0.03, -0.015, 0, 0.015, 0.03]) {
      const flat = [...print.map((text, line) => at(text, 0.02, 0.24 + above + line * pitch, 0.33, 0.034)), ...sums.flatMap(([words, amount], line) => [at(words, 0.42, 0.24 + line * 0.052, words.length * 0.013, 0.036), at(amount, 0.89 - amount.length * 0.014, 0.236 + line * 0.052, amount.length * 0.014, 0.036)])];
      const rows = rowsOf(flat.map((piece) => ({ ...piece, x: piece.x - slope * 1.7 * (piece.y - 0.5), y: piece.y + slope * (piece.x + piece.width / 2 - 0.5) })));
      for (const [words, amount] of sums) assert.ok(rows.some(({ pieces }) => pieces.some(({ text }) => text === words) && pieces.at(-1)!.text === amount), `${words} at ${slope}, lines ${pitch} apart`);
    }
  }
});

test('a small receipt in a large photo has the same lines', () => {
  for (const degrees of [-7, 0, 7]) assert.deepEqual(linesOf(photographed(turned(degrees, 0.3))), FLAT, `${degrees} degrees`);
});

test('a page with a single word or none is no trouble', () => {
  assert.deepEqual(linesOf([]), []);
  assert.deepEqual(linesOf(typed('Hello')), ['Hello']);
  assert.deepEqual(linesOf([{ text: ' ', page: 0, x: 0.1, y: 0.1, width: 0.1, height: 0.01 }]), []);
});
