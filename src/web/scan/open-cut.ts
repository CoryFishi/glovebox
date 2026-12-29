import type { Point } from './open-sheet-edges.ts';

/** The corners of a sheet in pixels, clockwise from its top left one. */
export type Corners = readonly [Point, Point, Point, Point];

export interface Size {
  width: number;
  height: number;
}

/** How far a phone's lens is from its picture, compared with the longer side. */
const LENS = 0.75;

/** How large a sheet is once it lies flat, in pixels of its photo. None of its print gets smaller. */
export function flatSize(corners: Corners, photo: Size): Size {
  const [topLeft, topRight, lowRight, lowLeft] = corners.map(({ x, y }) => ({ x: x - photo.width / 2, y: y - photo.height / 2 })) as [Point, Point, Point, Point];
  const width = Math.max(length(topLeft, topRight), length(lowLeft, lowRight));
  const height = Math.max(length(topLeft, lowLeft), length(topRight, lowRight));
  // Seen at an angle a sheet looks too short in one direction. Its corners say how much (Zhang and He, “Whiteboard scanning and image enhancement”).
  const lens = LENS * Math.max(photo.width, photo.height);
  const real = (corner: Point, times: number) => Math.hypot((times * corner.x - topLeft.x) / lens, (times * corner.y - topLeft.y) / lens, times - 1);
  const across = real(topRight, area(topLeft, lowRight, lowLeft) / area(topRight, lowRight, lowLeft));
  const down = real(lowLeft, area(topLeft, lowRight, topRight) / area(lowLeft, lowRight, topRight));
  const wider = Math.min(1.5, Math.max(1 / 1.5, ((across / down) * height) / width));
  return { width: width * Math.max(1, wider), height: height * Math.max(1, 1 / wider) };
}

const length = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y);
const area = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Red and blue are the halves of this, and so are green and alpha one byte further. */
const HALVES = 0xff00ff;

/** The sheet between four corners of a photo, as if it had been photographed from right above. */
export function laidFlat(photo: ImageData, corners: Corners, { width, height }: Size): ImageData {
  const flat = new ImageData(width, height);
  const [from, to, wide] = [new Int32Array(photo.data.buffer), new Int32Array(flat.data.buffer), photo.width];
  const { x: across, y: down, far } = placesBetween(corners);
  // What is outside of the photo looks like its rim.
  const [right, low] = [photo.width - 1.001, photo.height - 1.001];
  let at = 0;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const near = 1 / (far.across * u + far.down * v + far.start);
      const left = Math.min(right, Math.max(0, (across.across * u + across.down * v + across.start) * near - 0.5));
      const top = Math.min(low, Math.max(0, (down.across * u + down.down * v + down.start) * near - 0.5));
      const here = (top | 0) * wide + (left | 0);
      // Four neighbors are mixed, and two of their colors at once, because there are millions of them.
      const [toRight, toLow] = [Math.round((left % 1) * 16), Math.round((top % 1) * 16)];
      const both = toRight * toLow;
      const [a, b, c, d] = [256 - 16 * (toRight + toLow) + both, 16 * toRight - both, 16 * toLow - both, both];
      const [one, two, three, four] = [from[here]!, from[here + 1]!, from[here + wide]!, from[here + wide + 1]!];
      const redBlue = Math.imul(one & HALVES, a) + Math.imul(two & HALVES, b) + Math.imul(three & HALVES, c) + Math.imul(four & HALVES, d);
      const greenAlpha = Math.imul((one >>> 8) & HALVES, a) + Math.imul((two >>> 8) & HALVES, b) + Math.imul((three >>> 8) & HALVES, c) + Math.imul((four >>> 8) & HALVES, d);
      to[at++] = ((redBlue >>> 8) & HALVES) | (greenAlpha & ~HALVES);
    }
  }
  return flat;
}

/** Where in the photo a place on the flat sheet is: add up each of these for it, then divide x and y by how far away it is. */
function placesBetween([a, b, c, d]: Corners): Record<'x' | 'y' | 'far', { across: number; down: number; start: number }> {
  const all = (b.x - c.x) * (d.y - c.y) - (d.x - c.x) * (b.y - c.y);
  const [x, y] = [a.x - b.x + c.x - d.x, a.y - b.y + c.y - d.y];
  const across = (x * (d.y - c.y) - (d.x - c.x) * y) / all;
  const down = ((b.x - c.x) * y - x * (b.y - c.y)) / all;
  return {
    x: { across: b.x - a.x + across * b.x, down: d.x - a.x + down * d.x, start: a.x },
    y: { across: b.y - a.y + across * b.y, down: d.y - a.y + down * d.y, start: a.y },
    far: { across, down, start: 1 },
  };
}
