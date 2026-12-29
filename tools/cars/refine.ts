import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import type { Mesh } from '../../src/web/stage/model.ts';
import type { Joined } from './mesh.ts';

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);

/** Makes one vertex of all that are the same in the file. */
export function weld(from: Joined, grid = 0.0001, bend = 64): Joined {
  const { position, normal, finish, parts, index } = from;
  const place = new Map<string, number>();
  const kept: number[] = [];
  const target = new Uint32Array(finish.length);
  for (let i = 0; i < finish.length; i++) {
    const at = [0, 1, 2].map((axis) => Math.round(position[3 * i + axis]! / grid));
    const up = [0, 1, 2].map((axis) => Math.round(normal[3 * i + axis]! * bend));
    const key = `${at} ${up} ${finish[i]} ${parts[i]}`;
    const known = place.get(key);
    if (known === undefined) place.set(key, (target[i] = kept.push(i) - 1));
    else target[i] = known;
  }
  const corners: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [target[index[i]!]!, target[index[i + 1]!]!, target[index[i + 2]!]!];
    if (a !== b && b !== c && c !== a) corners.push(a, b, c);
  }
  return pick(from, kept, Uint32Array.from(corners));
}

function pick({ position, normal, finish, parts }: Joined, kept: ArrayLike<number>, index: Uint32Array): Joined {
  const triple = (values: Float32Array) => {
    const out = new Float32Array(kept.length * 3);
    for (let i = 0; i < kept.length; i++) for (let axis = 0; axis < 3; axis++) out[3 * i + axis] = values[3 * kept[i]! + axis]!;
    return out;
  };
  const single = (values: Uint8Array) => Uint8Array.from({ length: kept.length }, (_, i) => values[kept[i]!]!);
  return { position: triple(position), normal: triple(normal), finish: single(finish), parts: single(parts), index };
}

/** Takes away triangles as long as neither the outline nor the light on it changes visibly. `error` is in metres. */
export function simplify(from: Joined, triangles: number, error: number, { bend = 0.012, sharp = 20, prune = true, border = false } = {}): Joined {
  const count = from.finish.length;
  const flags = ['Permissive', 'ErrorAbsolute', ...(prune ? ['Prune' as const] : []), ...(border ? ['LockBorder' as const] : [])] as const;
  // Keeps the seam between two surfaces, and every edge sharper than `sharp` degrees, where it is.
  const flat = Math.cos((sharp * Math.PI) / 180);
  const lock = new Uint8Array(count);
  const first = MeshoptSimplifier.generatePositionRemap(from.position, 3);
  for (let i = 0; i < count; i++) {
    const other = first[i]!;
    if (other !== i && (from.finish[i] !== from.finish[other] || from.parts[i] !== from.parts[other] || turn(from.normal, i, other) < flat)) lock[i] = lock[other] = 2;
  }
  const [index] = MeshoptSimplifier.simplifyWithAttributes(from.index, from.position, 3, from.normal, 3, [bend, bend, bend], lock, triangles * 3, error, [...flags]);
  return order({ ...from, index });
}

const turn = (normal: Float32Array, a: number, b: number) => normal[3 * a]! * normal[3 * b]! + normal[3 * a + 1]! * normal[3 * b + 1]! + normal[3 * a + 2]! * normal[3 * b + 2]!;

/** Sorts triangles and vertices so neighbors stand together. The file gets smaller, and drawing it gets faster. */
export function order(from: Joined): Joined {
  const index = Uint32Array.from(from.index);
  const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
  const kept = new Uint32Array(unique);
  remap.forEach((place, vertex) => {
    if (place !== 0xffffffff) kept[place] = vertex;
  });
  return pick(from, kept, index);
}

export const finished = ({ position, normal, finish, parts, index }: Joined, shade: Uint8Array): Mesh => ({
  position, normal, finish, shade, part: parts.some((part) => part < 255) ? parts : null, index,
});
