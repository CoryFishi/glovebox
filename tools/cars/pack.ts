import { gzipSync } from 'node:zlib';
import type { Mesh, Vec3 } from '../../src/web/stage/model.ts';
import { boxOf } from './mesh.ts';

/** What `unpack` in src/web/stage/model.ts reads. Vertices have to come in the order the triangles first use them. */
export interface Packable extends Mesh {
  /** The other side of the car looks the same and is left out. */
  half?: boolean;
  /** Metres between two numbers in the file. */
  step?: number;
  /** Bits for each of the two numbers of a normal. Painted panels mirror the room and need more. */
  bits?: number;
}

export function pack(meshes: Record<string, Packable>, rest: object, tail = new Uint8Array(0)): Uint8Array {
  const about: Record<string, object> = {};
  const bodies: Uint8Array[] = [];
  for (const [name, mesh] of Object.entries(meshes)) {
    const { position, normal, finish, shade, part, index, half = false, step = 0.0005, bits = 8 } = mesh;
    const vertices = finish.length;
    const origin = boxOf(mesh).min.map((value) => Math.round(value * 1e5) / 1e5 - 1e-5) as Vec3;
    const planes: Uint8Array[] = [];
    const numbers = (value: (vertex: number) => number) => {
      const [low, high] = [new Uint8Array(vertices), new Uint8Array(vertices)];
      for (let i = 0, last = 0; i < vertices; i++) {
        const now = value(i);
        const change = ((now - last) << 16) >> 16;
        const folded = change < 0 ? (~change << 1) | 1 : change << 1;
        low[i] = folded & 255;
        high[i] = (folded >> 8) & 255;
        last = now;
      }
      planes.push(low, high);
    };
    for (const axis of [0, 1, 2]) numbers((i) => Math.max(0, Math.round((position[3 * i + axis]! - origin[axis]!) / step)));
    // An octahedron laid out flat, see the loader.
    const grain = 2 ** (16 - bits);
    const reach = Math.floor(32767 / grain);
    const flat = Array.from({ length: vertices }, (_, i) => {
      let [x, y] = [normal[3 * i]!, normal[3 * i + 1]!];
      const z = normal[3 * i + 2]!;
      const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
      [x, y] = [x / sum, y / sum];
      if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      return [x, y].map((value) => 32767 + Math.max(-reach, Math.min(reach, Math.round((value * 32767) / grain))) * grain) as [number, number];
    });
    numbers((i) => flat[i]![0]);
    numbers((i) => flat[i]![1]);
    planes.push(finish, shade);
    if (part) planes.push(part);
    const corners: number[] = [];
    let highest = 0;
    for (const vertex of index) {
      let back = highest - vertex;
      if (back < 0) throw new Error(`${name}: the vertices are out of order.`);
      if (back === 0) highest += 1;
      while (back > 127) {
        corners.push((back & 127) | 128);
        back >>= 7;
      }
      corners.push(back);
    }
    planes.push(Uint8Array.from(corners));
    const body = Buffer.concat(planes);
    bodies.push(body);
    about[name] = { vertices, indices: index.length, bytes: body.length, origin, step, half, parts: part !== null };
  }
  const header = new TextEncoder().encode(JSON.stringify({ meshes: about, ...rest }));
  const start = new Uint8Array(4);
  new DataView(start.buffer).setUint32(0, header.length, true);
  return gzipSync(Buffer.concat([start, header, ...bodies, tail]), { level: 9 });
}
