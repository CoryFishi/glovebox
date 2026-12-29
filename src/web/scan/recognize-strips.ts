/** Finds the lines of print in what the network says about each dot of a picture. */

/** A line of print or a part of one, as it lies in the picture. */
export interface Strip {
  /** Its middle. */
  x: number;
  y: number;
  /** Along the print. */
  width: number;
  /** Across it. */
  height: number;
  /** How far it falls to the right, in radians. */
  tilt: number;
  /** Paper bends. This is how far the line lies below the straight one, at equal distances from its left end to its right end. */
  bends: readonly number[];
}

/** What has fewer dots is dust. */
const FEWEST = 5;
/** The network marks only the middle of the letters. This is how much of that height it leaves out on each side. */
const MORE = 0.9;

/** Where a point is, that was measured from the middle of something tilted. */
export const placed = (point: { x: number; y: number }, { x, y, tilt }: { x: number; y: number; tilt: number }) => ({
  x: x + point.x * Math.cos(tilt) - point.y * Math.sin(tilt),
  y: y + point.x * Math.sin(tilt) + point.y * Math.cos(tilt),
});

/** Dots that hang together. */
interface Patch {
  dots: Int32Array;
  /** Its middle. */
  x: number;
  y: number;
  /** Along its longest direction and across it. */
  width: number;
  height: number;
  tilt: number;
}

/** `map` has how likely each dot is print, row by row. From `print` on it counts, and all dots of a strip together have to be as likely as `sure`. */
export function stripsIn(map: Float32Array, width: number, height: number, print: number, sure: number): Strip[] {
  const seen = new Uint8Array(map.length);
  const stack = new Int32Array(map.length);
  const patches: Patch[] = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start]! < print) continue;
    const dots = stack.slice(0, patchFrom(start, map, width, height, seen, stack, print));
    if (dots.length < FEWEST || dots.reduce((sum, dot) => sum + map[dot]!, 0) / dots.length < sure) continue;
    patches.push(patchOf(dots, width));
  }
  const tilt = tiltOf(patches);
  const lines = patches.filter((patch) => patch.width > 2 * patch.height && Math.cos(2 * (patch.tilt - tilt)) > 0);
  // A single digit is higher than it is wide. Only the lines around it tell which way it lies.
  return patches.map((patch) => stripOf(patch, lines.includes(patch) ? patch.tilt : tiltAt(patch, lines), width));
}

/** The direction of most of the print. */
export function tiltOf(lines: readonly Pick<Strip, 'width' | 'height' | 'tilt'>[]): number {
  // Twice the angle, because lines that run straight up and straight down have the same direction.
  let [across, down] = [0, 0];
  const long = lines.filter(({ width, height }) => width > 3 * height);
  const first = long[0]?.tilt ?? 0;
  for (const { width, tilt } of long) {
    across += width * Math.cos(2 * (tilt - first));
    down += width * Math.sin(2 * (tilt - first));
  }
  return first + Math.atan2(down, across) / 2;
}

/** Collects all dots that hang together with the first one at the start of `stack`, and tells how many there are. */
function patchFrom(start: number, map: Float32Array, width: number, height: number, seen: Uint8Array, stack: Int32Array, print: number): number {
  let count = 1;
  stack[0] = start;
  seen[start] = 1;
  for (let next = 0; next < count; next++) {
    const at = stack[next]!;
    const x = at % width;
    const y = (at - x) / width;
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let column = Math.max(0, x - 1); column <= Math.min(width - 1, x + 1); column++) {
        const other = row * width + column;
        if (seen[other] || map[other]! < print) continue;
        seen[other] = 1;
        stack[count++] = other;
      }
    }
  }
  return count;
}

function patchOf(dots: Int32Array, width: number): Patch {
  let [x, y] = [0, 0];
  for (const dot of dots) {
    x += (dot % width) / dots.length;
    y += Math.floor(dot / width) / dots.length;
  }
  let [across, down, both] = [0, 0, 0];
  for (const dot of dots) {
    const [right, below] = [(dot % width) - x, Math.floor(dot / width) - y];
    across += right * right;
    down += below * below;
    both += right * below;
  }
  const tilt = Math.atan2(2 * both, across - down) / 2;
  const [left, right] = endsOf(dots, x, y, tilt, width);
  return { dots, x, y, width: right - left + 1, height: dots.length / (right - left + 1), tilt };
}

/** The direction of the lines around a patch, the near and long ones above all. */
function tiltAt({ x, y }: Patch, lines: readonly Patch[]): number {
  let [sum, all] = [0, 0];
  for (const other of lines) {
    const weight = other.width / ((other.x - x) ** 2 + (other.y - y) ** 2 + 1000);
    sum += weight * other.tilt;
    all += weight;
  }
  return all > 0 ? sum / all : 0;
}

/** How far the dots reach along a direction, from their middle. */
function endsOf(dots: Int32Array, x: number, y: number, tilt: number, width: number): [left: number, right: number] {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  let [left, right] = [Infinity, -Infinity];
  for (const dot of dots) {
    const along = ((dot % width) - x) * cos + (Math.floor(dot / width) - y) * sin;
    left = Math.min(left, along);
    right = Math.max(right, along);
  }
  return [left, right];
}

function stripOf({ dots, x, y }: Patch, tilt: number, width: number): Strip {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const [left, right] = endsOf(dots, x, y, tilt, width);
  const [top, bottom] = endsOf(dots, x, y, tilt + Math.PI / 2, width);
  const long = right - left + 1;
  // A speck doesn't make a line higher. But digits below each other can be a single patch, and one of them can be wider than the others.
  const isColumn = bottom - top > 2 * (right - left);
  const high = isColumn ? bottom - top + 1 : dots.length / long;

  const parts = Math.max(1, Math.round(long / (6 * high)));
  const sums = new Float64Array(parts);
  const counts = new Float64Array(parts);
  for (const dot of dots) {
    const [across, down] = [(dot % width) - x, Math.floor(dot / width) - y];
    const part = Math.min(parts - 1, Math.floor(((across * cos + down * sin - left) / long) * parts));
    sums[part]! += down * cos - across * sin;
    counts[part]!++;
  }
  const bends = Array.from({ length: parts }, (_, part) => {
    const near = [part - 1, part, part, part + 1].filter((one) => one >= 0 && one < parts);
    return near.reduce((sum, one) => sum + sums[one]!, 0) / Math.max(1, near.reduce((sum, one) => sum + counts[one]!, 0));
  });

  const more = (MORE * long * high) / (long + high);
  const along = (left + right) / 2;
  return { x: x + along * cos + 0.5, y: y + along * sin + 0.5, width: long + 2 * more, height: high + 2 * more, tilt, bends: isColumn ? [(top + bottom) / 2] : bends };
}
