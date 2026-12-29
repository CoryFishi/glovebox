import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { unzip, zip } from '../src/core/zip.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const texts = async (file: Uint8Array, most?: number) =>
  Array.from(await unzip(file, most), ([path, content]) => [path, new TextDecoder().decode(content)]);

interface Odd {
  isPacked?: boolean;
  /** 1 for a file with a password. */
  flags?: number;
  /** What it claims to unpack to. */
  size?: number;
  sum?: number;
  method?: number;
}

/** A ZIP file as other programs write them, or as they shouldn't. */
function archive(files: readonly [path: string, text: string, odd?: Odd][], { before = '', comment = '' } = {}): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let at = 0;
  for (const [path, text, { isPacked = true, flags = 0, size = bytes(text).length, sum = crc32(text), method = isPacked ? 8 : 0 } = {}] of files) {
    const inside = isPacked ? deflateRawSync(text) : Buffer.from(text);
    const both = Buffer.alloc(26);
    [20, flags, method, 0, 0].forEach((value, index) => both.writeUInt16LE(value, index * 2));
    [sum, inside.length, size].forEach((value, index) => both.writeUInt32LE(value, 10 + index * 4));
    both.writeUInt16LE(Buffer.byteLength(path), 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    locals.push(Buffer.from('PK\x03\x04'), both, Buffer.from(path), inside);
    centrals.push(Buffer.from('PK\x01\x02'), both.subarray(0, 2), both, place, Buffer.from(path));
    at += 30 + Buffer.byteLength(path) + inside.length;
  }
  const end = Buffer.alloc(18);
  [0, 0, files.length, files.length].forEach((value, index) => end.writeUInt16LE(value, index * 2));
  end.writeUInt32LE(Buffer.concat(centrals).length, 8);
  end.writeUInt32LE(at, 12);
  end.writeUInt16LE(comment.length, 16);
  return new Uint8Array(Buffer.concat([Buffer.from(before), ...locals, ...centrals, Buffer.from('PK\x05\x06'), end, Buffer.from(comment)]));
}

test('what was put into a ZIP file comes out the same', async () => {
  const photo = Uint8Array.from({ length: 70_000 }, (_, index) => (index * 7) % 251);
  const files = new Map([['log.json', bytes('{"cars":[]}')], ['papers/Rechnung für Müller 日本.jpg', photo], ['empty.txt', new Uint8Array()]]);
  assert.deepEqual(new Map(Array.from(await unzip(zip(files)), ([path, content]) => [path, new Uint8Array(content)])), files);
  assert.deepEqual(await texts(zip([])), []);
});

test('files get the time of the owner’s clock', () => {
  const before = new Date();
  const view = new DataView(zip([['a', bytes('a')]]).buffer);
  const [time, day] = [view.getUint16(10, true), view.getUint16(12, true)];
  const at = new Date((day >> 9) + 1980, ((day >> 5) & 15) - 1, day & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
  assert.ok(Math.abs(at.getTime() - before.getTime()) <= 4000, String(at));
});

test('ZIP files of other programs open', async () => {
  const long = 'Oil changed. '.repeat(3000);
  assert.deepEqual(await texts(archive([['a.txt', long], ['b.txt', 'stored', { isPacked: false }]])), [['a.txt', long], ['b.txt', 'stored']]);
  assert.deepEqual(await texts(archive([['a.txt', 'hi']], { comment: 'Made with PK\x05\x06 something' })), [['a.txt', 'hi']]);
  assert.deepEqual(await texts(archive([['a.txt', 'hi']], { before: '#!/bin/sh and more' })), [['a.txt', 'hi']], 'one that unpacks itself');
});

test('nothing leaves the folder of a ZIP file', async () => {
  const paths = ['../a', 'x/../../b', 'C:\\Windows\\c', '/etc/d', '.\\papers\\e', 'folder/', 'f..txt'];
  assert.deepEqual((await texts(archive(paths.map((path) => [path, 'x'])))).map(([path]) => path), ['etc/d', 'papers/e', 'f..txt']);
});

test('a ZIP file that is locked, damaged or a trap isn’t opened', async () => {
  const reasons: [file: Uint8Array, why: RegExp][] = [
    [bytes('This is no ZIP file, but long enough'), /Not a ZIP/],
    [new Uint8Array(), /Not a ZIP/],
    [archive([['a', 'x', { flags: 1 }]]), /locked/],
    [archive([['a', 'x', { method: 12 }]]), /unusual way/],
    [archive([['a', 'x', { size: 0xffffffff }]]), /ZIP64/],
    [archive([['a', 'x', { sum: 1 }]]), /Damaged/],
    [archive([['a', 'x'.repeat(100_000), { size: 10 }]]), /Damaged/],
    [archive([['a', 'x', { size: 10 }]]), /Damaged/],
    [archive([['a', 'x']]).subarray(5), /Damaged|outside the bounds/],
  ];
  for (const [file, why] of reasons) await assert.rejects(unzip(file), why);
  const large = archive([['a', 'x'.repeat(600)], ['b', 'x'.repeat(600)]]);
  await assert.rejects(unzip(large, 1000), /more than 1000 bytes/);
  assert.equal((await unzip(large, 1200)).size, 2);
});
