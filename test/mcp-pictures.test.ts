import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import type { Paper } from '../src/core/records.ts';
import { torrent } from './log.ts';
import { connectTo, keyOf, newFolder, paperOf, removeFolder, save, savePaper, type Answer, type Connector } from './mcp-client.ts';

/** What Claude gets to see of a paper. A picture that is too large or too long can bring a whole conversation to a stop. */

let root = '';
/** Claude Code makes pictures smaller by itself. For every other program, the server does it. */
let [other, code] = [] as unknown as [Connector, Connector];
const photos: Buffer[] = [];

before(async () => {
  root = await newFolder();
  await save(root, [torrent]);
  [other, code] = await Promise.all([connectTo(root), connectTo(root, 'claude-code')]);
  photos.push(...(await Promise.all(['quick-lube-torrent', 'parts-store'].map((name) => readFile(`test/papers/${name}.jpg`)))));
});

after(async () => {
  await Promise.all([other, code].map(({ client }) => client.close()));
  await removeFolder(root);
});

const ENDINGS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf' };

async function shown(content: Uint8Array, type: string, filled: Partial<Paper> = {}, { call } = other, page?: number): Promise<Answer> {
  const paper = paperOf(torrent.id, { type, ...filled });
  await savePaper(root, paper, content, ENDINGS[type]);
  return call('get_papers', { paper: keyOf(paper), page });
}

const LARGEST = 750_000;

function chunk(name: string, body: Buffer): Buffer {
  const [size, sum, named] = [Buffer.alloc(4), Buffer.alloc(4), Buffer.concat([Buffer.from(name, 'latin1'), body])];
  size.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(named));
  return Buffer.concat([size, named, sum]);
}

/** The byte that each filter of a PNG expects, from those to the left, above, and above to the left. */
const guess = (filter: number, a: number, b: number, c: number): number => {
  const nearest = [a, b, c].map((value) => Math.abs(a + b - c - value));
  return [0, a, b, (a + b) >> 1, [a, b, c][nearest.indexOf(Math.min(...nearest))]!][filter]!;
};

/** A PNG with four quarters, each brighter than the one before, and with so much noise that it can't be packed well. */
function quarters(color: number, depth: number, filter: number, width: number, height: number): Buffer {
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color]!;
  const [row, step] = [Math.ceil((width * channels * depth) / 8), Math.max(1, (channels * depth) / 8)];
  const raw = Buffer.alloc(row * height);
  let seed = 1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const base = [40, 100, 160, 220][(y < height / 2 ? 0 : 2) + (x < width / 2 ? 0 : 1)]!;
      for (let channel = 0; channel < channels; channel += 1) {
        seed = (seed * 48_271) % 2_147_483_647;
        const [chance, isAlpha] = [seed / 2_147_483_647, color > 3 && channel === channels - 1];
        const at = y * row + Math.floor(((x * channels + channel) * depth) / 8);
        if (depth === 1) raw[at]! |= (chance < base / 255 ? 1 : 0) << (7 - (x % 8));
        else raw[at] = isAlpha ? 255 : base + chance * 60 - 30;
      }
    }
  }
  const lines = Buffer.alloc((row + 1) * height, filter);
  for (let at = 0; at < raw.length; at += 1) {
    const [x, y] = [at % row, Math.floor(at / row)];
    const [left, up] = [x >= step, y > 0];
    lines[y * (row + 1) + 1 + x] = raw[at]! - guess(filter, left ? raw[at - step]! : 0, up ? raw[at - row]! : 0, left && up ? raw[at - row - step]! : 0);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = depth;
  head[9] = color;
  const palette = color === 3 ? [chunk('PLTE', Buffer.from(Array.from({ length: 768 }, (_, index) => Math.floor(index / 3))))] : [];
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), ...palette, chunk('IDAT', deflateSync(lines, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

/** A picture that the server has drawn: 16 shades of gray, two pixels in a byte. */
interface Drawn {
  width: number;
  height: number;
  at: (x: number, y: number) => number;
}

function drawn({ pictures, text }: Answer): Drawn {
  const [picture] = pictures;
  assert.equal(picture?.mimeType, 'image/png', text);
  assert.match(text, /The picture is shown without its colors\./);
  const file = Buffer.from(picture.data, 'base64');
  assert.ok(file.length <= LARGEST, `${file.length} bytes`);
  const [width, height, start] = [file.readUInt32BE(16), file.readUInt32BE(20), file.indexOf('IDAT')];
  assert.ok(Math.max(width, height) <= 2000, `${width} × ${height}`);
  const lines = inflateSync(file.subarray(start + 4, start + 4 + file.readUInt32BE(start - 4)));
  const row = Math.ceil(width / 2) + 1;
  return { width, height, at: (x, y) => (lines[y * row + 1 + (x >> 1)]! >> (x % 2 ? 0 : 4)) & 15 };
}

/** The quarters from the upper left one on, 'a' for the darkest: 'abcd' stands upright. */
function orderIn({ width, height, at }: Drawn): string {
  const sums = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([right, down]) => {
    let sum = 0;
    for (let y = 0; y < 100; y += 1) for (let x = 0; x < 100; x += 1) sum += at(Math.floor(width * (0.2 + right! / 2)) + x, Math.floor(height * (0.2 + down! / 2)) + y);
    return sum;
  });
  return sums.map((sum) => 'abcd'[sums.filter((one) => one < sum).length]).join('');
}

/** A photo that says how the phone was held, in the order of bytes of an iPhone (MM) or of most other phones (II). */
function held(photo: Buffer, how: number, order: 'MM' | 'II'): Buffer {
  const table = Buffer.alloc(26);
  const [two, four] = order === 'MM' ? [table.writeUInt16BE.bind(table), table.writeUInt32BE.bind(table)] : [table.writeUInt16LE.bind(table), table.writeUInt32LE.bind(table)];
  table.write(order, 0, 'latin1');
  for (const [value, at] of [[42, 2], [1, 8], [0x0112, 10], [3, 12], [how, 18]] as const) two(value, at);
  for (const [value, at] of [[8, 4], [1, 14]] as const) four(value, at);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), table]);
  return Buffer.concat([photo.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, body.length + 2]), body, photo.subarray(2)]);
}

/** As much of a PDF as a scanner needs: one photo for each page. */
const scanned = (...pages: Buffer[]): Buffer =>
  Buffer.concat([Buffer.from('%PDF-1.4\n'), ...pages.flatMap((page, index) => [Buffer.from(`${index + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Filter /DCTDecode /Length ${page.length} >>\nstream\r\n`), page, Buffer.from('\nendstream\nendobj\n')]), Buffer.from('%%EOF\n')]);

/** The start of a WebP, which is all that the server looks at. */
function webp(width: number, height: number): Buffer {
  const file = Buffer.alloc(64);
  file.write('RIFF', 0, 'latin1');
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WEBPVP8X', 8, 'latin1');
  file.writeUIntLE(width - 1, 24, 3);
  file.writeUIntLE(height - 1, 27, 3);
  return file;
}

/** The same of a JPEG. Three colors are usual. */
const jpeg = (colors: number): Buffer => Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 8 + colors * 3, 8, 3, 0x20, 2, 0x58, colors, ...Array<number>(colors * 3).fill(0x11), 0xff, 0xd9]);

describe('what Claude sees of a paper', { concurrency: true }, () => {
  test('a large screenshot or scan is drawn smaller, whatever kind of PNG it is', async () => {
    for (const [color, depth, filter, width, height] of [[0, 8, 1, 1500, 1000], [2, 8, 4, 900, 600], [3, 8, 0, 1500, 1000], [4, 8, 2, 1200, 900], [6, 8, 3, 900, 600], [2, 16, 1, 600, 400]] as const) {
      const file = quarters(color, depth, filter, width, height);
      assert.ok(file.length > LARGEST, `${color}: ${file.length} bytes`);
      const picture = drawn(await shown(file, 'image/png'));
      assert.deepEqual([picture.width, picture.height, orderIn(picture)], [width, height, 'abcd'], `color ${color}, depth ${depth}, filter ${filter}`);
    }
    assert.equal(orderIn(drawn(await shown(quarters(0, 1, 0, 2550, 3300), 'image/png'))), 'abcd', 'a page in black and white');
  });

  test('a page that lies on its side is turned upright', async () => {
    const file = quarters(0, 8, 0, 1500, 1000);
    for (const [turned, sides, order] of [[90, [1000, 1500], 'cadb'], [180, [1500, 1000], 'dcba'], [270, [1000, 1500], 'bdac']] as const) {
      const picture = drawn(await shown(file, 'image/png', { turned: [turned] }));
      assert.deepEqual([picture.width, picture.height, orderIn(picture)], [...sides, order], `turned by ${turned}`);
    }
  });

  test('a photo stands upright however the phone was held', async () => {
    const upright = drawn(await shown(photos[0]!, 'image/jpeg'));
    assert.deepEqual([upright.width, upright.height], [1500, 2000]);
    const [right, bottom] = [upright.width - 1, upright.height - 1];
    // Where a pixel comes from: 6 is a quarter turn clockwise, 8 the other way around, and 3 is upside down.
    const from: [how: number, order: 'MM' | 'II', at: (x: number, y: number) => [number, number]][] = [[6, 'MM', (x, y) => [y, bottom - x]], [8, 'II', (x, y) => [right - y, x]], [3, 'MM', (x, y) => [right - x, bottom - y]]];
    for (const [how, order, at] of from) {
      const picture = drawn(await shown(held(photos[0]!, how, order), 'image/jpeg', {}, code));
      let wrong = 0;
      for (let y = 0; y < picture.height; y += 7) for (let x = 0; x < picture.width; x += 7) if (picture.at(x, y) !== upright.at(...at(x, y))) wrong += 1;
      assert.equal(wrong, 0, `held in the way ${how}`);
    }
  });

  test('Claude Code gets a photo in color, because it makes it smaller by itself', async () => {
    const { pictures, text } = await shown(photos[1]!, 'image/jpeg', {}, code);
    assert.deepEqual(pictures, [{ data: photos[1]!.toString('base64'), mimeType: 'image/jpeg' }]);
    assert.doesNotMatch(text, /without its colors/);
  });

  test('of a scanned PDF, the page is shown that is meant', async () => {
    const file = scanned(photos[0]!, photos[1]!);
    for (const [page, photo] of photos.entries()) {
      const { pictures, text } = await shown(file, 'application/pdf', { pages: 2 }, code, page + 1);
      assert.deepEqual(Buffer.from(pictures[0]!.data, 'base64').subarray(0, photo.length), photo);
      assert.match(text, new RegExp(`The picture shows page ${page + 1} of 2\\.`));
    }
    // With a page that isn't a photo, nobody knows which photo belongs to which page.
    const mixed = await shown(file, 'application/pdf', { pages: 3 }, code, 2);
    assert.deepEqual(mixed.pictures, []);
    assert.match(mixed.text, /^File: .*\.pdf$/m);
    assert.match(mixed.text, /It can’t be shown as a picture here\. Open the file yourself if you can\./);
  });

  test('a photo that was cut off is shown as far as it goes', async () => {
    const half = drawn(await shown(photos[0]!.subarray(0, photos[0]!.length / 2), 'image/jpeg', {}, code));
    assert.deepEqual([half.width, half.height], [1500, 2000]);
  });

  test('what Claude can’t take is never sent, and it hears where the file is', async () => {
    const long = await shown(webp(8000, 700), 'image/webp');
    assert.deepEqual(long.pictures.map(({ mimeType }) => mimeType), ['image/webp']);
    assert.equal((await shown(jpeg(3), 'image/jpeg')).pictures.length, 1);
    const files: [what: string, content: Uint8Array, type: string][] = [
      ['too long', webp(8001, 700), 'image/webp'],
      ['cut off', webp(800, 700).subarray(0, 40), 'image/webp'],
      ['cut off', quarters(0, 8, 0, 600, 400).subarray(0, 100_000), 'image/png'],
      ['empty', Buffer.alloc(0), 'image/jpeg'],
      ['empty', Buffer.alloc(0), 'image/png'],
      ['something else', Buffer.from('<html>Not found</html>'), 'image/jpeg'],
      ['the four colors of a printing press', jpeg(4), 'image/jpeg'],
    ];
    for (const [what, content, type] of files) {
      const { pictures, text } = await shown(content, type);
      assert.deepEqual(pictures, [], `${what}: ${type}`);
      assert.match(text, /^File: .*-paper\.(webp|png|jpg)$/m);
      assert.match(text, /It can’t be shown as a picture here\./);
    }
  });
});
