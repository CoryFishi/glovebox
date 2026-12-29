import assert from 'node:assert/strict';
import { test } from 'node:test';
import { columnsIn, parted, wordsIn, type Span } from '../src/web/scan/recognize-columns.ts';
import { cutOut, TALL, withHalf, type Dots } from '../src/web/scan/recognize-cut.ts';
import { stripsIn, type Strip } from '../src/web/scan/recognize-strips.ts';

type Where = (x: number, y: number) => boolean;

/** Finds the lines on a picture 100 dots high, where the network is this sure of its print. */
const found = (isPrint: Where, sure = 1, width = 200) =>
  stripsIn(Float32Array.from({ length: width * 100 }, (_, at) => (isPrint(at % width, Math.floor(at / width)) ? sure : 0)), width, 100, 0.2, 0.4);

const picture = (width: number, height: number, colorAt: (x: number, y: number) => [red: number, green: number, blue: number]): Dots => ({
  data: Uint8ClampedArray.from(Array.from({ length: width * height }, (_, at) => [...colorAt(at % width, Math.floor(at / width)), 255]).flat()),
  width,
  height,
});

const near = (actual: number, expected: number, by: number) => assert.ok(Math.abs(actual - expected) <= by, `${actual} is not ${expected}`);

/** A line that falls by a tenth of its length, 6 dots high. */
const falling: Where = (x, y) => x >= 40 && x < 160 && Math.abs(y - 40 - (x - 40) / 10) < 3;

test('a line of print is found as it lies, with some room around it', () => {
  const [strip, ...others] = found(falling);
  assert.equal(others.length, 0);
  near(strip!.tilt, Math.atan(0.1), 0.005);
  near(strip!.x, 100, 1);
  near(strip!.y, 46.5, 1);
  assert.ok(strip!.width > 125 && strip!.width < 140, `${strip!.width}`);
  assert.ok(strip!.height > 12 && strip!.height < 20, `${strip!.height}`);
});

test('a lone digit lies the way the lines around it do', () => {
  const strips = found((x, y) => falling(x, y) || (x >= 180 && x < 184 && y >= 48 && y < 58));
  assert.equal(strips.length, 2);
  for (const { tilt } of strips) near(tilt, Math.atan(0.1), 0.01);
});

test('dust and what the network doubts are no print', () => {
  assert.deepEqual(found((x, y) => x >= 50 && x < 52 && y >= 50 && y < 52), []);
  assert.deepEqual(found(falling, 0.3), []);
});

test('a line on bent paper is cut out level', () => {
  const isPrint: Where = (x, y) => x >= 20 && x < 580 && Math.abs(y - 50 - 8 * Math.sin(x / 120)) < 3;
  const [strip] = found(isPrint, 1, 600);
  const long = Math.ceil((strip!.width * TALL) / strip!.height);
  const cut = cutOut(picture(600, 100, (x, y) => (isPrint(x, y) ? [0, 0, 0] : [255, 255, 255])), strip!, long);
  for (let column = Math.ceil(long * 0.03); column < long * 0.97; column += 10) {
    const ink = Array.from({ length: TALL }, (_, row) => row).filter((row) => cut[row * long + column]! < 0);
    near(ink.reduce((sum, row) => sum + row, 0) / ink.length, (TALL - 1) / 2, 6);
  }
});

test('a line that runs down the picture is cut out from left to right', () => {
  const strip: Strip = { x: 50, y: 60, width: 48, height: 24, tilt: Math.PI / 2, bends: [0] };
  const cut = cutOut(picture(100, 120, (x, y) => [x, y, 0]), strip, 96);
  const colorAt = (color: number, column: number, row: number) => (cut[(color * TALL + row) * 96 + column]! + 1) * 127.5;
  // Blue comes first and red last. Half a dot is a quarter of one in the picture.
  for (const [column, row] of [[0, 0], [95, 0], [40, 30]] as const) {
    near(colorAt(2, column, row), 50 - (row + 0.5) / 2 + 12 - 0.5, 0.01);
    near(colorAt(1, column, row), 60 + (column + 0.5) / 2 - 24 - 0.5, 0.01);
    near(colorAt(0, column, row), 0, 0.01);
  }
});

test('print that is shown smaller loses none of its dots', () => {
  const fine = picture(400, 200, (x, y) => ((x + y) % 2 ? [0, 0, 0] : [255, 255, 255]));
  const cut = cutOut(withHalf(fine), { x: 200, y: 100, width: 300, height: 144, tilt: 0, bends: [0] }, 100);
  for (const dot of cut) near(dot, 0, 0.01);
});

/** A line of print as the networks get it, with ink from one dot to another, and with the lines of a table from top to bottom. */
function printed(long: number, words: [from: number, to: number][], table: number[] = []): Float32Array {
  const cut = new Float32Array(3 * TALL * long).fill(0.8);
  const ink = (from: number, to: number, isInk: (row: number) => boolean) => {
    for (let row = 0; row < 3 * TALL; row++) if (isInk(row % TALL)) cut.fill(-0.7, row * long + from, row * long + to);
  };
  // Letters have paper between their strokes.
  for (const [from, to] of words) ink(from, to, (row) => row % 24 > 10 && row % 24 < 18);
  for (const at of table) ink(at, at + 2, () => true);
  return cut;
}
const spans = (...ends: [from: number, to: number][]): Span[] => ends.map(([from, to]) => ({ from, to }));

test('words are where the ink is, and what is far away is read by itself', () => {
  assert.deepEqual(wordsIn(printed(400, [[20, 60], [75, 140], [300, 380]]), 400), [spans([20, 60], [75, 140]), spans([300, 380])]);
});

test('the line of a table parts two words, however close they are', () => {
  assert.deepEqual(wordsIn(printed(200, [[20, 60], [80, 120]], [69]), 200), [spans([20, 60]), spans([80, 120])]);
});

test('the gaps in a bold title are no table', () => {
  const cut = new Float32Array(3 * TALL * 200).fill(-0.7);
  const letters: [number, number][] = [[20, 58], [62, 99], [103, 140]];
  for (let row = 0; row < 3 * TALL; row++) for (const [from, to] of letters) if (row % TALL > 8 && row % TALL < 40) cut.fill(0.8, row * 200 + from, row * 200 + to);
  assert.deepEqual(wordsIn(cut, 200), [spans(...letters)]);
});

test('a long line is read in parts, and no word is cut in two', () => {
  const words = spans([0, 200], [210, 390], [420, 600], [610, 800]);
  assert.deepEqual(parted(words), [words.slice(0, 2), words.slice(2)]);
  assert.deepEqual(parted(words.slice(0, 3)), [words.slice(0, 3)]);
  assert.deepEqual(parted(spans([0, 900])), [spans([0, 900])]);
});

test('a wide space begins a new column', () => {
  assert.deepEqual(columnsIn(spans([0, 40], [55, 90], [140, 200]), 40), spans([0, 90], [140, 200]));
});
