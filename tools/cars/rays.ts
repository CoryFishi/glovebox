import type { Vec3 } from '../../src/web/stage/model.ts';
import type { Piece } from './mesh.ts';

const LEAF = 4;
const BINS = 12;

/** Finds where rays meet a set of pieces: a tree of boxes with the triangles at its ends. */
export class Rays {
  /** Six numbers per box: its lowest and its highest corner. */
  private readonly boxes: Float32Array;
  /** Per box: the first of its two children, or the first of its triangles and how many (0 for a box with children). */
  private readonly start: Int32Array;
  private readonly count: Int32Array;
  /** Per triangle: a corner and the two edges from it. */
  private readonly corners: Float32Array;

  constructor(pieces: Pick<Piece, 'position' | 'index'>[]) {
    const total = pieces.reduce((sum, piece) => sum + piece.index.length / 3, 0);
    const [low, high, center] = [new Float32Array(total * 3), new Float32Array(total * 3), new Float32Array(total * 3)];
    const loose = new Float32Array(total * 9);
    let next = 0;
    for (const { position, index } of pieces) {
      for (let i = 0; i < index.length; i += 3, next++) {
        for (let axis = 0; axis < 3; axis++) {
          const [a, b, c] = [position[3 * index[i]! + axis]!, position[3 * index[i + 1]! + axis]!, position[3 * index[i + 2]! + axis]!];
          loose[9 * next + axis] = a;
          loose[9 * next + 3 + axis] = b - a;
          loose[9 * next + 6 + axis] = c - a;
          low[3 * next + axis] = Math.min(a, b, c);
          high[3 * next + axis] = Math.max(a, b, c);
          center[3 * next + axis] = (low[3 * next + axis]! + high[3 * next + axis]!) / 2;
        }
      }
    }
    const list = Uint32Array.from({ length: total }, (_, i) => i);
    this.boxes = new Float32Array(total * 12);
    this.start = new Int32Array(total * 2);
    this.count = new Int32Array(total * 2);
    let used = 1;
    const todo: [node: number, from: number, to: number][] = [[0, 0, total]];
    while (todo.length > 0) {
      const [node, from, to] = todo.pop()!;
      const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      const [least, most] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      for (let i = from; i < to; i++) {
        for (let axis = 0; axis < 3; axis++) {
          const at = 3 * list[i]! + axis;
          if (low[at]! < min[axis]!) min[axis] = low[at]!;
          if (high[at]! > max[axis]!) max[axis] = high[at]!;
          if (center[at]! < least[axis]!) least[axis] = center[at]!;
          if (center[at]! > most[axis]!) most[axis] = center[at]!;
        }
      }
      this.boxes.set([...min, ...max], node * 6);
      const middle = to - from > LEAF ? split(list, from, to, low, high, center, least, most) : from;
      if (middle === from) {
        this.start[node] = from;
        this.count[node] = to - from;
        continue;
      }
      this.start[node] = used;
      todo.push([used, from, middle], [used + 1, middle, to]);
      used += 2;
    }
    this.corners = new Float32Array(total * 9);
    list.forEach((triangle, i) => this.corners.set(loose.subarray(9 * triangle, 9 * triangle + 9), 9 * i));
  }

  private readonly stack = new Int32Array(96);
  private readonly entry = new Float64Array(96);

  /**
   * How far away the nearest hit is, at most `far`. The way has length 1.
   * Runs ten million times for one car, so it keeps to single numbers: taking
   * arrays apart in here makes it four times slower.
   */
  distance(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): number {
    const { start, count, corners, stack, entry } = this;
    const ix = 1 / dx;
    const iy = 1 / dy;
    const iz = 1 / dz;
    let best = far;
    let depth = 0;
    let node = this.enter(0, ox, oy, oz, ix, iy, iz, best) === Infinity ? -1 : 0;
    while (node >= 0) {
      const n = count[node]!;
      if (n === 0) {
        const left = start[node]!;
        const a = this.enter(left, ox, oy, oz, ix, iy, iz, best);
        const b = this.enter(left + 1, ox, oy, oz, ix, iy, iz, best);
        if (a < Infinity || b < Infinity) {
          node = a <= b ? left : left + 1;
          if (a < Infinity && b < Infinity) {
            stack[depth] = a <= b ? left + 1 : left;
            entry[depth++] = a <= b ? b : a;
          }
          continue;
        }
      }
      for (let i = 9 * start[node]!, end = i + 9 * n; i < end; i += 9) {
        const ax = corners[i + 3]!;
        const ay = corners[i + 4]!;
        const az = corners[i + 5]!;
        const bx = corners[i + 6]!;
        const by = corners[i + 7]!;
        const bz = corners[i + 8]!;
        const px = dy * bz - dz * by;
        const py = dz * bx - dx * bz;
        const pz = dx * by - dy * bx;
        const size = ax * px + ay * py + az * pz;
        if (size > -1e-12 && size < 1e-12) continue;
        const tx = ox - corners[i]!;
        const ty = oy - corners[i + 1]!;
        const tz = oz - corners[i + 2]!;
        const u = (tx * px + ty * py + tz * pz) / size;
        if (u < 0 || u > 1) continue;
        const qx = ty * az - tz * ay;
        const qy = tz * ax - tx * az;
        const qz = tx * ay - ty * ax;
        const v = (dx * qx + dy * qy + dz * qz) / size;
        if (v < 0 || u + v > 1) continue;
        const t = (bx * qx + by * qy + bz * qz) / size;
        if (t > 0 && t < best) best = t;
      }
      // Boxes that begin behind the best hit so far can't hold a better one.
      do node = depth > 0 ? stack[--depth]! : -1;
      while (node >= 0 && entry[depth]! >= best);
    }
    return best;
  }

  /** How far away the box begins, Infinity if the ray misses it. */
  private enter(node: number, ox: number, oy: number, oz: number, ix: number, iy: number, iz: number, best: number): number {
    const { boxes } = this;
    const b = node * 6;
    const x0 = (boxes[b]! - ox) * ix;
    const x1 = (boxes[b + 3]! - ox) * ix;
    const y0 = (boxes[b + 1]! - oy) * iy;
    const y1 = (boxes[b + 4]! - oy) * iy;
    const z0 = (boxes[b + 2]! - oz) * iz;
    const z1 = (boxes[b + 5]! - oz) * iz;
    let near = x0 < x1 ? x0 : x1;
    let end = x0 < x1 ? x1 : x0;
    if (y0 < y1) {
      if (y0 > near) near = y0;
      if (y1 < end) end = y1;
    } else {
      if (y1 > near) near = y1;
      if (y0 < end) end = y0;
    }
    if (z0 < z1) {
      if (z0 > near) near = z0;
      if (z1 < end) end = z1;
    } else {
      if (z1 > near) near = z1;
      if (z0 < end) end = z0;
    }
    if (near < 0) near = 0;
    if (best < end) end = best;
    return near <= end ? near : Infinity;
  }

  /** Where the first hit within `far` metres is. */
  first([x, y, z]: Vec3, [dx, dy, dz]: Vec3, far: number): Vec3 | null {
    const t = this.distance(x, y, z, dx, dy, dz, far);
    return t < far ? [x + dx * t, y + dy * t, z + dz * t] : null;
  }
}

/** Sorts triangles into the two halves a ray has the least work with. Gives back where the second starts, `from` for none. */
function split(list: Uint32Array, from: number, to: number, low: Float32Array, high: Float32Array, center: Float32Array, least: number[], most: number[]): number {
  let best = { cost: Infinity, axis: -1, at: 0 };
  for (let axis = 0; axis < 3; axis++) {
    const extent = most[axis]! - least[axis]!;
    if (extent < 1e-7) continue;
    const bins = Array.from({ length: BINS }, () => ({ n: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
    for (let i = from; i < to; i++) {
      const triangle = list[i]!;
      const bin = bins[Math.min(BINS - 1, Math.floor(((center[3 * triangle + axis]! - least[axis]!) / extent) * BINS))]!;
      bin.n++;
      for (let a = 0; a < 3; a++) {
        bin.min[a] = Math.min(bin.min[a]!, low[3 * triangle + a]!);
        bin.max[a] = Math.max(bin.max[a]!, high[3 * triangle + a]!);
      }
    }
    const costs = (order: typeof bins) => {
      const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      let n = 0;
      return order.map((bin) => {
        n += bin.n;
        for (let a = 0; a < 3; a++) {
          min[a] = Math.min(min[a]!, bin.min[a]!);
          max[a] = Math.max(max[a]!, bin.max[a]!);
        }
        const [x, y, z] = [0, 1, 2].map((a) => max[a]! - min[a]!) as [number, number, number];
        return { n, cost: n === 0 ? 0 : n * (x * y + y * z + z * x) };
      });
    };
    const [front, back] = [costs(bins), costs(bins.toReversed()).reverse()];
    for (let i = 1; i < BINS; i++) {
      const cost = front[i - 1]!.cost + back[i]!.cost;
      if (front[i - 1]!.n > 0 && back[i]!.n > 0 && cost < best.cost) best = { cost, axis, at: least[axis]! + (extent * i) / BINS };
    }
  }
  if (best.axis < 0) return from;
  let middle = from;
  for (let i = from; i < to; i++) {
    if (center[3 * list[i]! + best.axis]! < best.at) {
      [list[i], list[middle]] = [list[middle]!, list[i]!];
      middle++;
    }
  }
  return middle === to ? from : middle;
}

/** Directions over a half sphere around y, more of them near its top, evenly spread. */
function halfSphere(count: number): Vec3[] {
  return Array.from({ length: count }, (_, i) => {
    const out = Math.sqrt((i + 0.5) / count);
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    return [out * Math.cos(angle), Math.sqrt(1 - out * out), out * Math.sin(angle)];
  });
}

/**
 * How much light from all around reaches every vertex, 0 to 255. Something
 * close takes all light away, something at the end of `reach` none. The floor
 * gives back some. It looks from a place in each triangle around the vertex,
 * not from the vertex: long triangles would carry the dark of a corner far
 * across a flat panel.
 */
export function shadeOf({ position, normal, index }: Pick<Piece, 'position' | 'normal' | 'index'>, rays: Rays, { count = 16, reach = 0.6, floor = 0.5, off = 0.0015 } = {}): Uint8Array {
  const ways = halfSphere(count);
  const total = position.length / 3;
  const [sum, weight] = [new Float64Array(total), new Float64Array(total)];
  const look = (x: number, y: number, z: number, nx: number, ny: number, nz: number, spin: number) => {
    // Two directions across the normal, turned a little further for every place.
    const flat = Math.abs(nx) > 0.7;
    const sx = flat ? -nz : 0;
    const sy = flat ? 0 : nz;
    const sz = flat ? nx : -ny;
    const long = Math.hypot(sx, sy, sz);
    const tx = ny * sz - nz * sy;
    const ty = nz * sx - nx * sz;
    const tz = nx * sy - ny * sx;
    const c = Math.cos(spin) / long;
    const s = Math.sin(spin) / long;
    const ax = sx * c + tx * s;
    const ay = sy * c + ty * s;
    const az = sz * c + tz * s;
    const bx = tx * c - sx * s;
    const by = ty * c - sy * s;
    const bz = tz * c - sz * s;
    let light = 0;
    for (let i = 0; i < count; i++) {
      const way = ways[i]!;
      const a = way[0];
      const up = way[1];
      const b = way[2];
      const dx = a * ax + up * nx + b * bx;
      const dy = a * ay + up * ny + b * by;
      const dz = a * az + up * nz + b * bz;
      const down = dy < -0.02 ? Math.max(0, -y / dy) : Infinity;
      const far = Math.min(reach, down);
      const hit = rays.distance(x, y, z, dx, dy, dz, far);
      if (hit < far) light += (hit / reach) ** 0.8;
      else light += down < 4 ? floor + (1 - floor) * (down / 4) : 1;
    }
    return light / count;
  };
  for (let i = 0; i < index.length; i += 3) {
    const corners = [3 * index[i]!, 3 * index[i + 1]!, 3 * index[i + 2]!];
    const [a, b, c] = corners as Vec3;
    const [ux, uy, uz] = [position[b]! - position[a]!, position[b + 1]! - position[a + 1]!, position[b + 2]! - position[a + 2]!];
    const [vx, vy, vz] = [position[c]! - position[a]!, position[c + 1]! - position[a + 1]!, position[c + 2]! - position[a + 2]!];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (area === 0) continue;
    for (let k = 0; k < 3; k++) {
      const own = corners[k]!;
      const mix = (from: Float32Array, axis: number) => (4 * from[own + axis]! + from[corners[(k + 1) % 3]! + axis]! + from[corners[(k + 2) % 3]! + axis]!) / 6;
      const [mx, my, mz] = [mix(normal, 0), mix(normal, 1), mix(normal, 2)];
      const long = Math.hypot(mx, my, mz) || 1;
      const [nx, ny, nz] = [mx / long, my / long, mz / long];
      sum[own / 3]! += area * look(mix(position, 0) + nx * off, mix(position, 1) + ny * off, mix(position, 2) + nz * off, nx, ny, nz, (i + k) * 2.4);
      weight[own / 3]! += area;
    }
  }
  return Uint8Array.from(sum, (light, v) => (weight[v]! > 0 ? Math.round((255 * light) / weight[v]!) : 255));
}

/** How much of the sky every point of a grid on the floor sees, 0 to 255. */
export function floorLight(rays: Rays, { columns, rows, x, z }: { columns: number; rows: number; x: number[]; z: number[] }, count = 160): Uint8Array {
  const ways = halfSphere(count);
  const cell = (range: number[], i: number, n: number) => range[0]! + ((i + 0.5) / n) * (range[1]! - range[0]!);
  return Uint8Array.from({ length: columns * rows }, (_, i) => {
    const [px, pz] = [cell(x, i % columns, columns), cell(z, (i / columns) | 0, rows)];
    return Math.round((255 * ways.filter(([dx, dy, dz]) => rays.distance(px, 0.001, pz, dx, dy, dz, 6) === 6).length) / count);
  });
}
