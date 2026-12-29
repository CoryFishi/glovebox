import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { TALL, type Dots } from '../src/web/scan/recognize-cut.ts';
import { LETTERS } from '../src/web/scan/recognize-letters.ts';
import { readPage, type Networks } from '../src/web/scan/recognize-page.ts';
import { signsIn, STEP, textOf } from '../src/web/scan/recognize-text.ts';

/** What a network says about a line, step by step: how likely each sign is. '' means nothing new. */
function said(steps: Record<string, number>[]): Float32Array {
  const kinds = ['', ...LETTERS, ' '];
  const output = new Float32Array(steps.length * kinds.length);
  steps.forEach((likely, step) => Object.entries(likely).forEach(([sign, sure]) => void (output[step * kinds.length + kinds.indexOf(sign)] = sure)));
  return output;
}
const read = (...steps: Record<string, number>[]) => {
  const { text, sure } = textOf(signsIn(said(steps)));
  return [text, Math.round(sure * 100) / 100];
};

test('a wide letter counts once, and two of the same have a gap in between', () => {
  assert.deepEqual(read({ O: 1 }, { O: 1 }, { i: 1 }, { l: 1 }, { '': 1 }, { l: 1 }), ['Oill', 1]);
});

test('text is as sure as all of its letters together', () => {
  assert.deepEqual(read({ O: 0.9 }, { i: 1 }, { l: 0.5 }), ['Oil', 0.45]);
  assert.deepEqual(read({ '': 1 }), ['', 0]);
});

test('a price is only as sure as the point that may stand in it', () => {
  assert.deepEqual(read({ 8: 1 }, { '': 0.6, '.': 0.4 }, { 5: 1 }), ['85', 0.6]);
  assert.deepEqual(read({ 8: 1 }, { '': 0.3, '.': 0.7 }, { 5: 1 }), ['8.5', 0.7]);
});

test('a space counts between digits, where it can be a point that got lost', () => {
  assert.deepEqual(read({ 8: 1 }, { ' ': 0.6, '.': 0.4 }, { 5: 1 }), ['8 5', 0.6 * 1]);
  assert.deepEqual(read({ A: 1 }, { ' ': 0.6, '': 0.4 }, { C: 1 }), ['A C', 1]);
});

test('next to a day or a time a space is no lost point', () => {
  const line = (text: string) => read(...[...text].map((sign) => ({ [sign]: sign === ' ' ? 0.6 : 1 })));
  for (const text of ['10/12/2026 4:41', '02/28/2012 60,968', '5:10 PM 3']) assert.deepEqual(line(text), [text, 1]);
  assert.deepEqual(line('10/12/2026 4 10'), ['10/12/2026 4 10', 0.6]);
});

/**
 * Print for pretend networks. Each letter has a stem and two strokes, and the red of the upper stroke tells which letter it
 * is, so it can't be read upside down. Green is the ink, and blue the middle of the line, also between the words.
 */
const [WIDE, HIGH] = [14, 24];
function printed(width: number, height: number, lines: [text: string, x: number, y: number][]): Dots {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [text, x, y] of lines) {
    for (let at = 0; at < text.length * WIDE * HIGH; at++) {
      const [right, down] = [at % (text.length * WIDE), Math.floor(at / (text.length * WIDE))];
      const letter = text[Math.floor(right / WIDE)]!;
      const [upper, lower, stem] = [down > 3 && down < 9, down > 15 && down < 21, right % WIDE === 6 && down > 3 && down < 21];
      const color = letter === ' ' ? [255, 255] : [upper ? 4 * LETTERS.indexOf(letter) : 255, upper || lower || stem ? 0 : 255];
      data.set([...color, Math.abs(down - HIGH / 2) < 5 ? 0 : 255], ((y + down) * width + x + right) * 4);
    }
  }
  return { data, width, height };
}

/** Knows the letters that `known` allows, and takes all others for a question mark, but isn't sure. */
const reading = (known: RegExp) => async (input: Float32Array, width: number) => {
  const seen = (color: number, row: number, column: number) => Math.round((input[(color * TALL + row) * width + column]! + 1) * 127.5);
  return said(
    Array.from({ length: width / STEP }, (_, step): Record<string, number> => {
      const [before, middle, after] = [1, 4, 7].map((dot) => seen(2, 12, step * STEP + dot));
      // Behind the end of a line it is gray.
      if (seen(1, 12, step * STEP + 4) > 64) return { ' ': 1 };
      if (seen(2, 36, step * STEP + 4) < 255) return { '?': 0.1 };
      if (before !== middle || after !== middle) return { '': 1 };
      const letter = LETTERS[middle! / 4]!;
      return known.test(letter) ? { [letter]: 0.999 } : { '?': 0.8 };
    }),
  );
};
const finding = async (input: Float32Array, width: number, height: number) => input.slice(0, width * height).map((blue) => (blue < 0 ? 1 : 0));
const networks: Networks = { find: finding, glance: finding, read: reading(/[A-Z0-9]/), readAgain: reading(/./) };

/** The same picture from a camera that was turned to the left by a quarter. */
function turned({ data, width, height }: Dots): Dots {
  const dots = new Uint32Array(data.buffer);
  const other = Uint32Array.from(dots, (_, at) => dots[(height - 1 - (at % height)) * width + Math.floor(at / height)]!);
  return { data: new Uint8ClampedArray(other.buffer), width: height, height: width };
}

test('a page reads the same whichever way it lies in the picture', async () => {
  let picture = printed(640, 400, [['PARTS BARN', 200, 40], ['OIL FILTER 5W30', 40, 120], ['8', 560, 120], ['TOTAL        42', 40, 200], ['THANK YOU', 60, 300]]);
  for (const turn of [0, 270, 180, 90]) {
    const { pieces, turned: found } = await readPage(picture, 3, networks);
    assert.equal(found, turn);
    assert.deepEqual(pieces.map(({ text }) => text).sort(), ['42', '8', 'OIL FILTER 5W30', 'PARTS BARN', 'THANK YOU', 'TOTAL']);
    const total = pieces.find(({ text }) => text === 'TOTAL')!;
    assert.equal(total.page, 3);
    for (const [is, wanted] of [[total.x, 40 / 640], [total.y, 200 / 400], [total.width, 70 / 640], [total.height, 24 / 400]] as const) assert.ok(Math.abs(is - wanted) < 0.01, `${turn}: ${JSON.stringify(total)}`);
    picture = turned(picture);
  }
});

test('digits below each other in a narrow column are read one by one', async () => {
  const picture = printed(640, 300, [['QTY PART', 40, 40], ['4', 40, 80], ['OIL FILTER', 200, 80], ['1', 40, 108], ['WASHER', 200, 108], ['2', 40, 136], ['DRAIN PLUG', 200, 136]]);
  // The network finds no paper between them.
  for (let y = 88; y < 152; y++) for (let x = 44; x < 50; x++) picture.data[(y * 640 + x) * 4 + 2] = 0;
  const { pieces } = await readPage(picture, 0, networks);
  assert.deepEqual(pieces.filter(({ x }) => x < 0.1).map(({ text }) => text), ['QTY PART', '4', '1', '2']);
});

test('an empty page has no pieces', async () => {
  assert.deepEqual(await readPage(printed(300, 200, []), 0, networks), { pieces: [], turned: 0 });
});

/** Reads, and counts how many dots each of the two networks got for it. */
async function counted(picture: Dots, readAgain = networks.readAgain) {
  const got = { first: 0, again: 0 };
  const { pieces } = await readPage(picture, 0, {
    ...networks,
    read: (input, width) => ((got.first += width), networks.read(input, width)),
    readAgain: (input, width) => ((got.again += width), readAgain(input, width)),
  });
  return { ...got, pieces: pieces.map(({ text, sure }) => [text, sure! > 0.9]) };
}

test('only the words that are hard to read get a second look', async () => {
  const clear = await counted(printed(640, 200, [['OIL FILTER CHANGED', 40, 80]]));
  assert.deepEqual([clear.pieces, clear.again], [[['OIL FILTER CHANGED', true]], 0]);
  const smudged = await counted(printed(640, 200, [['OIL filter CHANGED', 40, 80]]));
  assert.deepEqual(smudged.pieces, [['OIL filter CHANGED', true]]);
  assert.ok(smudged.again < smudged.first / 2, `${smudged.again} of ${smudged.first}`);
});

test('the first reading stays where the second one makes no sense', async () => {
  const { pieces } = await counted(printed(640, 200, [['OIL f CHANGED', 40, 80]]), async (_, width) => said(Array.from({ length: width / STEP }, () => ({ X: 0.1 }))));
  assert.deepEqual(pieces, [['OIL ? CHANGED', false]]);
});

test('a page that is hard to read takes no longer than a full one', async () => {
  const lines = Array.from({ length: 50 }, (_, index): [string, number, number] => ['smudged in the rain at noon', 40, 30 + index * 40]);
  const { first, again, pieces } = await counted(printed(460, 2060, lines));
  assert.equal(pieces.length, 50);
  assert.ok(again > 0 && first + 5 * again < 100_000, `${first} and ${again}`);
});

test('each network is the file that its name promises, because phones keep it by its name', async () => {
  const folder = join(import.meta.dirname, '../public/scan/ocr');
  for (const file of await readdir(folder)) {
    const hash = createHash('sha256').update(await readFile(join(folder, file))).digest('hex');
    assert.ok(file.endsWith(`-${hash.slice(0, 8)}.onnx`), file);
  }
});
