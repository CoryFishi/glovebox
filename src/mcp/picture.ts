import { grayOfJpeg, grayOfPng, pngOf, smaller, turnedBy, type Gray } from './gray.ts';

/** What Claude gets to see of a paper. */

export interface Picture {
  image: { type: 'image'; /** In Base64. */ data: string; mimeType: string };
  /** Whether it was drawn again for this, in shades of gray. */
  isGray: boolean;
}

/** Bytes. Claude Desktop once took no answer over a megabyte, and Base64 makes this a third larger. */
const LARGEST = 750_000;
/** The longest side that Claude takes in pixels, and what is left of that once a conversation has more than 20 pictures. After a longer one, nothing more could be said in there. */
export const LONGEST = 8000;
export const LONGEST_OF_MANY = 2000;
/** More than a phone has would take too much memory. */
const MOST_PIXELS = 60_000_000;

/** From the best to the smallest. Small print suffers more from fewer pixels than from fewer shades. */
const TRIES: readonly [longest: number, shades: number][] = [[2000, 16], [2000, 8], [1568, 8], [1200, 8]];

/** The picture upright and not longer than `most`, or `null` if that can't be done here. `turned` is how far it has to be turned clockwise, apart from what the photo itself says about that. */
export function pictureOf(content: Uint8Array, type: string, most: number, turned = 0): Picture | null {
  const file = Buffer.from(content.buffer, content.byteOffset, content.length);
  const head = headOf(file, type);
  if (!head) return null;
  const longest = Math.max(head.width, head.height);
  const by = (turned + head.turned) % 360;
  // Nothing here can redraw a WebP, and one that is a bit long or lies on its side is better than none.
  const isFine = type === 'image/webp' ? longest <= LONGEST : longest <= most && by === 0;
  if (head.isWhole && isFine && file.length <= LARGEST) return { image: { type: 'image', data: file.toString('base64'), mimeType: type }, isGray: false };
  const whole = type !== 'image/webp' && head.width * head.height <= MOST_PIXELS ? grayOf(content, type) : null;
  if (!whole) return null;
  for (const [length, shades] of TRIES) {
    const png = pngOf(turnedBy(smaller(whole, length), by), shades);
    if (png.length <= LARGEST) return { image: { type: 'image', data: png.toString('base64'), mimeType: 'image/png' }, isGray: true };
  }
  return null;
}

/** `null` if it is damaged as well. */
function grayOf(content: Uint8Array, type: string): Gray | null {
  try {
    return type === 'image/jpeg' ? grayOfJpeg(content) : grayOfPng(content);
  } catch {
    return null;
  }
}

/** Anything narrower is a logo or a part of a page. */
const PAGE = 800;

/** The pages of a scanned PDF, in the order in which it has them. Most scanners and phones put one JPEG on each page. */
export function scansIn(pdf: Uint8Array): Uint8Array[] {
  const file = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.length);
  const scans: Uint8Array[] = [];
  for (let at = file.indexOf('stream'); at >= 0; at = file.indexOf('stream', at + 6)) {
    const start = at + (file[at + 6] === 0x0d ? 8 : 7);
    if (file[start] !== 0xff || file[start + 1] !== 0xd8) continue;
    const end = file.indexOf('endstream', start);
    const scan = file.subarray(start, end < 0 ? file.length : end);
    const head = headOfJpeg(scan);
    if (head && Math.min(head.width, head.height) >= PAGE) scans.push(scan);
  }
  return scans;
}

/** What a picture says about itself before it begins. */
interface Head {
  width: number;
  height: number;
  turned: number;
  /** Whether the file goes on to its end. A conversation with half a picture in it can come to a stop. */
  isWhole: boolean;
}

/** `null` if it is damaged, or of a kind that Claude can't see. One of those in a conversation can stop all of it. */
function headOf(file: Buffer, type: string): Head | null {
  try {
    if (type === 'image/png') return { width: file.readUInt32BE(16), height: file.readUInt32BE(20), turned: 0, isWhole: file.includes('IEND') };
    return type === 'image/jpeg' ? headOfJpeg(file) : type === 'image/webp' ? headOfWebp(file) : null;
  } catch {
    // It is shorter than that.
    return null;
  }
}

/** There are three kinds, and each has its size in another place. */
function headOfWebp(file: Buffer): Head | null {
  const kind = file.toString('latin1', 8, 16);
  const rest = { turned: 0, isWhole: file.length >= file.readUInt32LE(4) + 8 };
  if (kind === 'WEBPVP8 ') return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff, ...rest };
  if (kind === 'WEBPVP8X') return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1, ...rest };
  if (kind !== 'WEBPVP8L') return null;
  const both = file.readUInt32LE(21);
  return { width: (both & 0x3fff) + 1, height: ((both >> 14) & 0x3fff) + 1, ...rest };
}

const END_OF_JPEG = Buffer.from([0xff, 0xd9]);

function headOfJpeg(file: Buffer): Head | null {
  let turned = 0;
  for (let at = 2; at + 9 < file.length && file[at] === 0xff; at += 2 + file.readUInt16BE(at + 2)) {
    const marker = file[at + 1]!;
    if (marker === 0xe1) turned ||= turnedIn(file.subarray(at + 4, at + 2 + file.readUInt16BE(at + 2)));
    // All that begin a picture. The three others in between are tables.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      // Nobody says whether Claude can see the four colors of a printing press.
      const isUsual = file[at + 9]! <= 3;
      return isUsual ? { height: file.readUInt16BE(at + 5), width: file.readUInt16BE(at + 7), turned, isWhole: file.includes(END_OF_JPEG, at) } : null;
    }
  }
  return null;
}

/** How far a photo has to be turned, because of how the phone was held. */
function turnedIn(exif: Buffer): number {
  const table = exif.subarray(6);
  const isLittle = table.toString('latin1', 0, 2) === 'II';
  const two = (at: number) => (at + 2 > table.length ? 0 : isLittle ? table.readUInt16LE(at) : table.readUInt16BE(at));
  if (exif.toString('latin1', 0, 4) !== 'Exif' || table.length < 14) return 0;
  const first = isLittle ? table.readUInt32LE(4) : table.readUInt32BE(4);
  for (let index = 0; index < two(first); index += 1) {
    const at = first + 2 + index * 12;
    if (two(at) === 0x0112) return { 3: 180, 6: 90, 8: 270 }[two(at + 8)] ?? 0;
  }
  return 0;
}
