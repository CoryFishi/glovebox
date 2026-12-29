import type { Strip } from './recognize-strips.ts';

/** The height the networks read lines in. */
export const TALL = 48;

/** A picture as a canvas gives it: red, green, blue and alpha of each dot, row by row. */
export interface Dots {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** The same at half of its size. What becomes small comes from there, because each dot of it is already the average of four. */
  half?: Dots;
}

/** Adds the smaller sizes of a picture. */
export function withHalf({ data, width, height }: Dots): Dots {
  const [across, down] = [width >> 1, height >> 1];
  if (Math.min(across, down) < TALL) return { data, width, height };
  const half = new Uint8ClampedArray(across * down * 4);
  for (let row = 0; row < down; row++) {
    for (let at = row * across * 4, from = row * width * 8; at < (row + 1) * across * 4; at += 4, from += 8) {
      for (let color = at, one = from; color < at + 4; color++, one++) half[color] = (data[one]! + data[one + 4]! + data[one + width * 4]! + data[one + width * 4 + 4]! + 2) >> 2;
    }
  }
  return { data, width, height, half: withHalf({ data: half, width: across, height: down }) };
}

/** Cuts a strip out of the picture and lays it level, `tall` dots high. Blue, green and red come one after the other, from -1 to 1. */
export function cutOut(picture: Dots, strip: Strip, long: number, tall = TALL): Float32Array {
  const scale = strip.height / tall;
  if (scale >= 1.5 && picture.half) return cutOut(picture.half, halfOf(strip), long, tall);
  const { data, width, height } = picture;
  const size = tall * long;
  const cut = new Float32Array(3 * size);
  const [cos, sin] = [Math.cos(strip.tilt), Math.sin(strip.tilt)];
  const [right, below] = [width - 1.001, height - 1.001];
  const used = Math.min(long, Math.ceil(strip.width / scale));
  for (let column = 0; column < used; column++) {
    const along = (column + 0.5) * scale;
    const top = bendAt(strip, along / strip.width) + 0.5 * scale - strip.height / 2;
    let x = strip.x + (along - strip.width / 2) * cos - top * sin - 0.5;
    let y = strip.y + (along - strip.width / 2) * sin + top * cos - 0.5;
    for (let to = column; to < size; to += long, x -= scale * sin, y += scale * cos) {
      // Between four dots of the picture. Beyond its edge it goes on as it ends.
      const inX = x < 0 ? 0 : x > right ? right : x;
      const inY = y < 0 ? 0 : y > below ? below : y;
      const left = Math.floor(inX);
      const up = Math.floor(inY);
      const at = (up * width + left) * 4;
      const under = at + width * 4;
      const d = (inX - left) * (inY - up);
      const c = inY - up - d;
      const b = inX - left - d;
      const a = 1 - b - c - d;
      cut[to] = (a * data[at + 2]! + b * data[at + 6]! + c * data[under + 2]! + d * data[under + 6]!) / 127.5 - 1;
      cut[to + size] = (a * data[at + 1]! + b * data[at + 5]! + c * data[under + 1]! + d * data[under + 5]!) / 127.5 - 1;
      cut[to + 2 * size] = (a * data[at]! + b * data[at + 4]! + c * data[under]! + d * data[under + 4]!) / 127.5 - 1;
    }
  }
  return cut;
}

const halfOf = ({ x, y, width, height, tilt, bends }: Strip): Strip => ({ x: x / 2, y: y / 2, width: width / 2, height: height / 2, tilt, bends: bends.map((bend) => bend / 2) });

/** How far a strip lies below the straight line, at a share of its width. */
export function bendAt({ bends }: Strip, share: number): number {
  const at = Math.max(0, Math.min(bends.length - 1, share * bends.length - 0.5));
  const before = Math.floor(at);
  const [one, next] = [bends[before] ?? 0, bends[before + 1] ?? bends[before] ?? 0];
  return one + (next - one) * (at - before);
}
