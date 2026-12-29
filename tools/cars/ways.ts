import type { Vec3 } from '@caruspex/xray/layout';
import type { Piece } from './mesh.ts';

/** Room is measured in cells of this size. */
const CELL = 0.012;
/** A line keeps at least this much away from everything, and more where there is more room. */
const GAP = 0.005;
const WISH = 0.035;

/** The cells around one, the first half of them comes before it in memory. */
const AROUND = Array.from({ length: 27 }, (_, i) => [(i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1] as Vec3)
  .filter((step) => step.some(Boolean))
  .map((step) => ({ step, long: Math.hypot(...step) }));

/**
 * Finds ways for hoses and cables past everything that is there. `skin` says how far a point is out of the body, below 0 inside.
 * What is in `shunned` is free, but no mechanic lays a line there without need.
 */
export function waysIn(min: Vec3, max: Vec3, skin: (x: number, y: number, z: number) => number, shunned: { min: Vec3; max: Vec3 }[]) {
  const [nx, ny, nz] = min.map((low, axis) => Math.ceil((max[axis]! - low) / CELL) + 1) as Vec3;
  const cells = nx * ny * nz;
  const at = ([x, y, z]: Vec3) => Math.floor((x - min[0]) / CELL) + nx * (Math.floor((y - min[1]) / CELL) + ny * Math.floor((z - min[2]) / CELL));
  const middle = (cell: number): Vec3 => [min[0] + ((cell % nx) + 0.5) * CELL, min[1] + ((Math.floor(cell / nx) % ny) + 0.5) * CELL, min[2] + (Math.floor(cell / nx / ny) + 0.5) * CELL];

  /** Cells a surface runs through. Nothing gets beyond the edge either. */
  const full = new Uint8Array(cells);
  for (let cell = 0; cell < cells; cell++) {
    const [x, y, z] = [cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / nx / ny)];
    if (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) full[cell] = 2;
  }
  const fill = (pieces: readonly Piece[]) => {
    for (const { position, index } of pieces) {
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((axis) => (position[3 * index[i + k]! + axis]! - min[axis]!) / CELL)) as [Vec3, Vec3, Vec3];
        if ([nx, ny, nz].some((most, axis) => Math.max(a[axis]!, b[axis]!, c[axis]!) < 0 || Math.min(a[axis]!, b[axis]!, c[axis]!) >= most)) continue;
        const steps = Math.ceil(Math.max(...[[a, b], [a, c], [b, c]].map(([p, q]) => Math.hypot(p![0] - q![0], p![1] - q![1], p![2] - q![2]))) / 0.7);
        for (let u = 0; u <= steps; u++) {
          for (let v = 0; v <= steps - u; v++) {
            const [x, y, z] = [0, 1, 2].map((axis) => Math.floor(steps ? (a[axis]! * u + b[axis]! * v + c[axis]! * (steps - u - v)) / steps : a[axis]!)) as Vec3;
            if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) full[x + nx * (y + ny * z)] ||= 1;
          }
        }
      }
    }
  };

  const ways = AROUND.map(({ step: [x, y, z], long }) => ({ step: x + nx * (y + ny * z), long: long * CELL }));
  const far = new Float32Array(cells);
  const known = new Float32Array(cells);
  /** How far it is from every cell to the closest surface. */
  const measure = () => {
    for (let cell = 0; cell < cells; cell++) far[cell] = full[cell] ? 0 : 9;
    for (const back of [false, true]) {
      const half = back ? ways.slice(13) : ways.slice(0, 13);
      for (let i = 0; i < cells; i++) {
        const cell = back ? cells - 1 - i : i;
        if (full[cell]) continue;
        for (const { step, long } of half) far[cell] = Math.min(far[cell]!, far[cell + step]! + long);
      }
    }
    known.fill(9);
  };
  /** The radius of the largest ball that fits in there. */
  const room = (cell: number): number => {
    if (known[cell] === 9) known[cell] = full[cell] ? -1 : Math.min(far[cell]! - CELL / 2, -skin(...middle(cell)) - 0.02);
    return known[cell]!;
  };

  /** The shortest way for a line with this radius. Null if there is none. */
  const way = (from: Vec3, to: Vec3, r: number): Vec3[] | null => {
    measure();
    const ends = [from, to];
    /** What a metre costs there: more in narrow places, Infinity where it doesn't fit. Both ends are close to what they belong to. */
    const price = (cell: number): number => {
      const free = room(cell);
      if (free < r + GAP && !(free > 0 && ends.some((end) => Math.hypot(...middle(cell).map((value, axis) => value - end[axis]!)) < 0.035))) return Infinity;
      const at = middle(cell);
      return 1 + 2.5 * Math.max(0, 1 - (free - r) / WISH) + (shunned.some(({ min, max }) => at.every((value, axis) => value > min[axis]! && value < max[axis]!)) ? 4 : 0);
    };
    const [start, goal] = [at(from), at(to)];
    const spent = new Float32Array(cells).fill(Infinity);
    const before = new Int32Array(cells).fill(-1);
    const left = (cell: number) => Math.hypot(...middle(cell).map((value, axis) => value - to[axis]!));
    // The most promising cell is always first: a heap of cells and one of what they promise.
    const [queue, hopes]: [number[], number[]] = [[start], [left(start)]];
    spent[start] = 0;
    const push = (cell: number, hope: number) => {
      let i = queue.length;
      for (let up = (i - 1) >> 1; i > 0 && hopes[up]! > hope; i = up, up = (i - 1) >> 1) [queue[i], hopes[i]] = [queue[up]!, hopes[up]!];
      [queue[i], hopes[i]] = [cell, hope];
    };
    const pop = (): [cell: number, hope: number] => {
      const first: [number, number] = [queue[0]!, hopes[0]!];
      const [cell, hope] = [queue.pop()!, hopes.pop()!];
      let i = 0;
      for (let low = 1; low < queue.length; low = 2 * i + 1) {
        if (low + 1 < queue.length && hopes[low + 1]! < hopes[low]!) low++;
        if (hopes[low]! >= hope) break;
        [queue[i], hopes[i]] = [queue[low]!, hopes[low]!];
        i = low;
      }
      if (queue.length > 0) [queue[i], hopes[i]] = [cell, hope];
      return first;
    };
    while (queue.length > 0) {
      const [cell, hope] = pop();
      if (cell === goal) break;
      // It has been reached on a shorter way in the meantime.
      if (hope > spent[cell]! + left(cell) + 1e-5) continue;
      for (const { step, long } of ways) {
        const next = cell + step;
        const sum = spent[cell]! + long * price(next);
        if (!(sum < spent[next]! - 1e-6)) continue;
        spent[next] = sum;
        before[next] = cell;
        push(next, sum + left(next));
      }
    }
    if (before[goal] === -1) return null;
    const path = [goal];
    while (path[0] !== start) path.unshift(before[path[0]!]!);
    const points = path.map(middle);
    [points[0], points[points.length - 1]] = [from, to];
    /** What the straight way costs. */
    const straight = (a: Vec3, b: Vec3) => {
      const long = Math.hypot(...a.map((value, axis) => value - b[axis]!));
      const steps = Math.max(1, Math.ceil(long / (CELL * 0.5)));
      let sum = 0;
      for (let i = 0; i <= steps; i++) sum += price(at(a.map((value, axis) => value + ((b[axis]! - value) * i) / steps) as Vec3));
      return (sum / (steps + 1)) * long;
    };
    // Every corner that isn't needed goes.
    const line = [from];
    for (let i = 0; i < points.length - 1;) {
      let next = points.length - 1;
      while (next > i + 1 && straight(points[i]!, points[next]!) > 1.04 * (spent[path[next]!]! - spent[path[i]!]!) + 0.002) next--;
      line.push(points[next]!);
      i = next;
    }
    return line;
  };
  return { fill, way };
}
