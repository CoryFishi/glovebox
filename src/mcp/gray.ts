import { deflateSync, inflateSync } from 'node:zlib';
// The other build of pdf.js needs a newer Node than Claude may have.
import { JpegImage } from 'pdfjs-dist/legacy/image_decoders/pdf.image_decoders.mjs';

/** Pictures in shades of gray, which is enough to read a paper and takes far less room than a photo. */

export interface Gray {
  width: number;
  height: number;
  /** How bright each pixel is. */
  pixels: Uint8Array;
  /** How many bytes it is from one pixel to the next. */
  step: number;
}

/** One with three colors at most. */
export function grayOfJpeg(bytes: Uint8Array): Gray {
  // Without a color transform, the first of the three numbers of a pixel is its brightness.
  const jpeg = new JpegImage({ colorTransform: 0 });
  jpeg.parse(bytes);
  const { width, height, numComponents: step } = jpeg;
  return { width, height, step, pixels: jpeg.getData({ width, height }) };
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** `null` for the few that come in several passes, which only makes sense on the web. */
export function grayOfPng(bytes: Uint8Array): Gray | null {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  const parts = new Map<string, Buffer[]>();
  for (let at = 8; at + 12 <= file.length; at += 12 + file.readUInt32BE(at)) {
    const name = file.toString('latin1', at + 4, at + 8);
    parts.set(name, [...(parts.get(name) ?? []), file.subarray(at + 8, at + 8 + file.readUInt32BE(at))]);
  }
  const [head] = parts.get('IHDR') ?? [];
  if (!head) return null;
  const [width, height, depth, color, isInterlaced] = [head.readUInt32BE(0), head.readUInt32BE(4), head[8]!, head[9]!, head[12]];
  const channels = CHANNELS[color];
  if (!channels || isInterlaced) return null;
  const row = Math.ceil((width * channels * depth) / 8);
  const lines = inflateSync(Buffer.concat(parts.get('IDAT') ?? []), { maxOutputLength: (row + 1) * height });
  unfilter(lines, row, height, Math.max(1, (channels * depth) / 8));
  const values = valuesIn(lines, row, width * channels, height, depth, color === 3);
  const [palette] = parts.get('PLTE') ?? [];
  const pixels = new Uint8Array(width * height);
  for (let at = 0; at < pixels.length; at += 1) pixels[at] = brightness(values, at * channels, color, palette);
  return { width, height, step: 1, pixels };
}

/** One byte for each value, whatever the depth. A scanner makes black and white pages with a single bit for each pixel. */
function valuesIn(lines: Buffer, row: number, across: number, height: number, depth: number, isPalette: boolean): Buffer {
  const values = Buffer.alloc(across * height);
  const most = 2 ** Math.min(depth, 8) - 1;
  const scale = isPalette ? 1 : 255 / most;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < across; x += 1) {
      const bit = x * depth;
      values[y * across + x] = ((lines[y * (row + 1) + 1 + (bit >> 3)]! >> Math.max(0, 8 - depth - (bit % 8))) & most) * scale;
    }
  }
  return values;
}

/** Every line of a PNG only says what is different from its neighbors. `channels` is how many bytes it is to the pixel before. */
function unfilter(lines: Buffer, row: number, height: number, channels: number): void {
  for (let y = 0; y < height; y += 1) {
    const start = y * (row + 1) + 1;
    const filter = lines[start - 1];
    for (let at = start; at < start + row; at += 1) {
      const left = at - channels >= start ? lines[at - channels]! : 0;
      const up = y > 0 ? lines[at - row - 1]! : 0;
      const corner = y > 0 && at - channels >= start ? lines[at - row - 1 - channels]! : 0;
      const guess = filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : filter === 4 ? nearest(left, up, corner) : 0;
      lines[at] = lines[at]! + guess;
    }
  }
}

function nearest(left: number, up: number, corner: number): number {
  const [toLeft, toUp, toCorner] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
  return toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
}

function brightness(from: Buffer, at: number, color: number, palette: Buffer | undefined): number {
  if (color === 0) return from[at]!;
  if (color === 4) return onWhite(from[at]!, from[at + 1]!);
  const [colors, first] = color === 3 && palette ? [palette, from[at]! * 3] : [from, at];
  const gray = 0.299 * colors[first]! + 0.587 * colors[first + 1]! + 0.114 * colors[first + 2]!;
  return color === 6 ? onWhite(gray, from[at + 3]!) : gray;
}

const onWhite = (gray: number, alpha: number) => 255 - ((255 - gray) * alpha) / 255;

/** At most this long. Each pixel is the average of those it stands for, so thin strokes stay. */
export function smaller({ width, height, pixels, step }: Gray, longest: number): Gray {
  const scale = Math.min(1, longest / Math.max(width, height));
  const [across, down] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  const small = new Uint8Array(across * down);
  for (let y = 0; y < down; y += 1) {
    const top = Math.floor((y * height) / down);
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * height) / down));
    for (let x = 0; x < across; x += 1) {
      const left = Math.floor((x * width) / across);
      const right = Math.max(left + 1, Math.floor(((x + 1) * width) / across));
      let sum = 0;
      for (let row = top; row < bottom; row += 1) for (let column = left; column < right; column += 1) sum += pixels[(row * width + column) * step]!;
      small[y * across + x] = sum / ((bottom - top) * (right - left));
    }
  }
  return { width: across, height: down, pixels: small, step: 1 };
}

/** Turned clockwise by 0, 90, 180 or 270 degrees. */
export function turnedBy(picture: Gray, degrees: number): Gray {
  const { width, height, pixels, step } = picture;
  if (degrees % 360 === 0) return picture;
  const [across, down] = degrees % 180 ? [height, width] : [width, height];
  const turned = new Uint8Array(across * down);
  for (let y = 0; y < down; y += 1) {
    for (let x = 0; x < across; x += 1) {
      const [column, row] = degrees === 90 ? [y, height - 1 - x] : degrees === 180 ? [width - 1 - x, height - 1 - y] : [width - 1 - y, x];
      turned[y * across + x] = pixels[(row * width + column) * step]!;
    }
  }
  return { width: across, height: down, pixels: turned, step: 1 };
}

/** A PNG with this many shades, at most 16. The darkest becomes black and the brightest white, so that a dark photo can be read as well. */
export function pngOf({ width, height, pixels }: Gray, shades: number): Buffer {
  const [black, white] = rangeOf(pixels);
  const row = Math.ceil(width / 2) + 1;
  const lines = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const bright = Math.min(1, Math.max(0, (pixels[y * width + x]! - black) / (white - black)));
      const shade = Math.round((Math.round(bright * (shades - 1)) * 15) / (shades - 1));
      lines[y * row + 1 + (x >> 1)]! |= x % 2 ? shade : shade << 4;
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  // Four bits for each pixel.
  head[8] = 4;
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(lines, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Between which shades all but a hundredth of the pixels are. */
function rangeOf(pixels: Uint8Array): [black: number, white: number] {
  const counts = new Uint32Array(256);
  for (const pixel of pixels) counts[pixel]! += 1;
  const reach = (shades: Iterable<number>) => {
    let sum = 0;
    for (const shade of shades) if ((sum += counts[shade]!) > pixels.length / 100) return shade;
    return 0;
  };
  const [black, white] = [reach(counts.keys()), reach([...counts.keys()].reverse())];
  return white - black > 20 ? [black, white] : [0, 255];
}

/** Only newer versions of Node have this. */
function crc32(bytes: Buffer): number {
  let sum = -1;
  for (const byte of bytes) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit += 1) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
  }
  return ~sum >>> 0;
}

function chunk(name: string, body: Buffer): Buffer {
  const part = Buffer.alloc(body.length + 12);
  part.writeUInt32BE(body.length, 0);
  part.write(name, 4, 'latin1');
  body.copy(part, 8);
  part.writeUInt32BE(crc32(part.subarray(4, body.length + 8)), body.length + 8);
  return part;
}
