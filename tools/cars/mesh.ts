import type * as THREE from 'three';
import type { Part } from '../../src/core/parts.ts';
import type { Vec3 } from '../../src/web/stage/model.ts';

/** A piece of a car on its way into a file, in metres. */
export interface Piece {
  position: Float32Array;
  normal: Float32Array;
  /** FINISH in src/web/stage/model.ts, for every vertex. */
  finish: Uint8Array;
  index: Uint32Array;
  part?: Part | undefined;
}

export type Move = (x: number, y: number, z: number) => [number, number, number];

/** Takes a geometry over, with one surface for all of it or one per vertex. */
export function piece(geo: THREE.BufferGeometry, finish: number | ((own: number) => number), part?: Part): Piece {
  const [at, up] = [geo.getAttribute('position'), geo.getAttribute('normal')];
  const own = geo.getAttribute('aFinish');
  const n = at.count;
  const made: Piece = {
    position: new Float32Array(n * 3),
    normal: new Float32Array(n * 3),
    finish: new Uint8Array(n),
    index: geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: n }, (_, i) => i),
    ...(part && { part }),
  };
  for (let i = 0; i < n; i++) {
    made.position.set([at.getX(i), at.getY(i), at.getZ(i)], 3 * i);
    made.normal.set([up.getX(i), up.getY(i), up.getZ(i)], 3 * i);
    made.finish[i] = typeof finish === 'number' ? finish : finish(Math.round(own?.getX(i) ?? 0));
  }
  return made;
}

/** The same piece somewhere else. `side` -1 mirrors it at the middle of the car. */
export function placed(from: Piece, [dx, dy, dz]: readonly number[] = [0, 0, 0], side: 1 | -1 = 1): Piece {
  const { position, normal, index } = from;
  const made = { ...from, position: new Float32Array(position.length), normal: new Float32Array(normal.length), index: new Uint32Array(index) };
  for (let i = 0; i < position.length; i += 3) {
    made.position.set([position[i]! + dx!, position[i + 1]! + dy!, position[i + 2]! * side + dz!], i);
    made.normal.set([normal[i]!, normal[i + 1]!, normal[i + 2]! * side], i);
  }
  // Mirroring turns every triangle inside out, so its corners go round the other way.
  if (side === -1) for (let i = 0; i < index.length; i += 3) made.index.set([index[i]!, index[i + 2]!, index[i + 1]!], i);
  return made;
}

/** Only the triangles that pass. For most the first corner tells enough. */
export function filtered(from: Piece, passes: (...corners: [number, number, number]) => boolean): Piece | null {
  const index: number[] = [];
  for (let i = 0; i < from.index.length; i += 3) {
    const corners: [number, number, number] = [from.index[i]!, from.index[i + 1]!, from.index[i + 2]!];
    if (passes(...corners)) index.push(...corners);
  }
  return index.length === 0 ? null : compact({ ...from, index: Uint32Array.from(index) });
}

/** Cuts a surface where it goes through a height. The points there come twice, so finish and shade can end at the cut. Only edges with both ends `within` are cut. */
export function cut<T extends Piece & { parts?: Uint8Array }>(from: T, height: number, within: (vertex: number) => boolean = () => true): T {
  const { position, normal, finish, parts, index } = from;
  const over = (vertex: number) => position[3 * vertex + 1]! - height;
  const [at, up, ends]: [number[], number[], number[]] = [[], [], []];
  const known = new Map<string, number>();
  // For what is on the side of `a`.
  const between = (a: number, b: number) => {
    const key = `${a} ${b}`;
    let made = known.get(key);
    if (made === undefined) {
      const t = over(a) / (over(a) - over(b));
      for (let axis = 0; axis < 3; axis++) {
        at.push(position[3 * a + axis]! * (1 - t) + position[3 * b + axis]! * t);
        up.push(normal[3 * a + axis]! * (1 - t) + normal[3 * b + axis]! * t);
      }
      known.set(key, (made = finish.length + ends.push(a) - 1));
    }
    return made;
  };
  const corners: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const own = [index[i]!, index[i + 1]!, index[i + 2]!];
    const crossed = own.map((a, at) => {
      const b = own[(at + 1) % 3]!;
      return over(a) > 0 !== over(b) > 0 && within(a) && within(b);
    });
    const both = crossed.filter(Boolean).length === 2;
    // Turned so that the cut goes through the edge from a to b, and through the one from c to a where there are two.
    const turn = crossed.findIndex((through, at) => through && (!both || crossed[(at + 2) % 3]));
    if (turn < 0) corners.push(...own);
    else {
      const [a, b, c] = [0, 1, 2].map((next) => own[(turn + next) % 3]!) as [number, number, number];
      if (both) corners.push(a, between(a, b), between(a, c), between(b, a), b, c, between(b, a), c, between(c, a));
      else corners.push(a, between(a, b), c, between(b, a), b, c);
    }
  }
  return {
    ...from,
    position: Float32Array.from([...position, ...at]),
    normal: Float32Array.from([...normal, ...up]),
    finish: Uint8Array.from([...finish, ...ends.map((vertex) => finish[vertex]!)]),
    ...(parts && { parts: Uint8Array.from([...parts, ...ends.map((vertex) => parts[vertex]!)]) }),
    index: Uint32Array.from(corners),
  };
}

/** Something that hangs together, like one bolt or one pulley. */
export interface Island {
  min: Vec3;
  max: Vec3;
  middle: Vec3;
  finish: ReadonlySet<number>;
}

/**
 * Gives each island of a piece its part. Caruspex builds an engine from a few
 * hundred shapes that only touch, so what it melts together comes apart again.
 * `null` leaves an island out.
 */
export function named(from: Piece, nameOf: (islands: Island[]) => (island: Island) => Part | undefined | null): Piece[] {
  const { position, finish, index } = from;
  const up = Uint32Array.from(finish, (_, i) => i);
  const root = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const known = new Map<string, number>();
  for (let i = 0; i < finish.length; i++) {
    const at = [0, 1, 2].map((axis) => Math.round(position[3 * i + axis]! * 1e5)).join();
    const same = known.get(at);
    if (same === undefined) known.set(at, i);
    else up[root(i)] = root(same);
  }
  for (let i = 0; i < index.length; i += 3) for (const next of [1, 2]) up[root(index[i]!)] = root(index[i + next]!);
  const islands = new Map<number, Island & { finish: Set<number> }>();
  for (const vertex of index) {
    let island = islands.get(root(vertex));
    if (!island) islands.set(root(vertex), (island = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], middle: [0, 0, 0], finish: new Set() }));
    island.finish.add(finish[vertex]!);
    for (let axis = 0; axis < 3; axis++) {
      island.min[axis] = Math.min(island.min[axis]!, position[3 * vertex + axis]!);
      island.max[axis] = Math.max(island.max[axis]!, position[3 * vertex + axis]!);
    }
  }
  for (const { min, max, middle } of islands.values()) for (let axis = 0; axis < 3; axis++) middle[axis] = (min[axis]! + max[axis]!) / 2;
  const name = nameOf([...islands.values()]);
  const names = new Map([...islands].map(([at, island]) => [at, name(island)]));
  return [...new Set(names.values())].flatMap((part) => {
    if (part === null) return [];
    const own = filtered(from, (vertex) => names.get(root(vertex)) === part);
    return own ? [{ ...own, part }] : [];
  });
}

/** Leaves out vertices no triangle uses. */
export function compact(from: Piece): Piece {
  const place = new Int32Array(from.finish.length).fill(-1);
  const kept: number[] = [];
  const index = from.index.map((vertex) => (place[vertex]! < 0 ? (place[vertex] = kept.push(vertex) - 1) : place[vertex]!));
  const pick = (values: Float32Array) => Float32Array.from({ length: kept.length * 3 }, (_, i) => values[3 * kept[(i / 3) | 0]! + (i % 3)]!);
  return { ...from, position: pick(from.position), normal: pick(from.normal), finish: Uint8Array.from(kept, (vertex) => from.finish[vertex]!), index };
}

export interface Joined extends Piece {
  /** For every vertex its place in the list of parts. */
  parts: Uint8Array;
}

export function join(pieces: Piece[], list: Part[] = []): Joined {
  const vertices = pieces.reduce((sum, { finish }) => sum + finish.length, 0);
  const indices = pieces.reduce((sum, { index }) => sum + index.length, 0);
  const all: Joined = { position: new Float32Array(vertices * 3), normal: new Float32Array(vertices * 3), finish: new Uint8Array(vertices), index: new Uint32Array(indices), parts: new Uint8Array(vertices) };
  let [vertex, corner] = [0, 0];
  for (const { position, normal, finish, index, part } of pieces) {
    all.position.set(position, vertex * 3);
    all.normal.set(normal, vertex * 3);
    all.finish.set(finish, vertex);
    all.parts.fill(part ? list.indexOf(part) : 255, vertex, vertex + finish.length);
    all.index.set(index.map((i) => i + vertex), corner);
    vertex += finish.length;
    corner += index.length;
  }
  return all;
}

export function boxOf({ position }: Pick<Piece, 'position'>) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    min[i % 3] = Math.min(min[i % 3]!, position[i]!);
    max[i % 3] = Math.max(max[i % 3]!, position[i]!);
  }
  return { min, max };
}
