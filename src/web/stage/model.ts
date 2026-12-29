import type { Body, Engine } from '../../core/looks.ts';
import { PARTS, type Part } from '../../core/parts.ts';

/**
 * The 3D cars in public/cars, written by tools/cars. In metres: x points to
 * the front of the car, y up from the floor, z to the passenger's side.
 */

/** What a surface is made of. The numbers are in the files. */
export const FINISH = {
  plain: 0, aluminum: 1, cast: 2, steel: 3, iron: 4, black: 5, rubber: 6, copper: 7, brass: 8, chrome: 9, heat: 10,
  orange: 11, light: 12, red: 13, fabric: 14, leather: 15,
  paint: 16, glass: 17, trim: 18, lamp: 19, taillamp: 20, opening: 21, plastic: 22, headlight: 23, taillight: 24, dark: 25, blue: 26,
} as const;

export type Vec3 = [x: number, y: number, z: number];

export interface Mesh {
  position: Float32Array;
  normal: Float32Array;
  /** One of FINISH for every vertex. */
  finish: Uint8Array;
  /** How much of its surroundings a vertex sees: 255 is out in the open, 0 is walled in. */
  shade: Uint8Array;
  /** For every vertex the place of its part in PARTS, 255 for none. */
  part: Uint8Array | null;
  index: Uint32Array;
}

/** The car from outside, the same with every engine. */
export interface Shape {
  size: { length: number; width: number; height: number };
  /** Painted panels, trim, bumpers, lamps and wipers. */
  shell: Mesh;
  /** Windows and clear lamp covers. */
  glass: Mesh;
  /** The dark inside of the body, so nobody sees the backs of the panels. */
  skin: Mesh;
  /** Seats, dashboard, steering wheel. */
  cabin: Mesh;
  /** Springs, brakes, axle arms and what steers. */
  chassis: Mesh;
  /** All four wheels in their places. */
  wheel: Mesh;
  /** In a file `wheel` is a single one around its own center, with its outer side to +z. */
  wheels: { at: Vec3; radius: number; front: boolean; mirrored: boolean }[];
  /** The rear license plate: its center, and by how many radians it leans forward at the top. */
  plate: { at: Vec3; lean: number; width: number; height: number };
  /** How much light reaches the floor under the car. Rows run along z, columns along x. */
  shadow: { columns: number; rows: number; x: [number, number]; z: [number, number]; light: Uint8Array };
}

interface Header {
  meshes: Record<string, { vertices: number; indices: number; bytes: number; origin: Vec3; step: number; half: boolean; parts: boolean }>;
  /** The numbers in PARTS change when there are more of them, so every file counts in a list of its own. */
  list: Part[];
  [name: string]: unknown;
}

const file = (name: string) => new URL(`cars/${name}.bin`, document.baseURI).href;

export async function loadShape(body: Body): Promise<Shape> {
  const { header, meshes, rest } = await load(file(`body-${body}`));
  const { shadow, wheels, ...about } = header as unknown as Shape;
  return { ...about, ...(meshes as unknown as Shape), wheel: standing(meshes.wheel!, wheels), wheels, shadow: { ...shadow, light: rest } };
}

/** Everything under the hood and the floor. */
export async function loadInside(body: Body, engine: Engine): Promise<Mesh> {
  return (await load(file(`inside-${body}-${engine}`))).meshes.parts!;
}

async function load(address: string) {
  const response = await fetch(address);
  if (!response.ok || !response.body) throw new Error(`${address}: ${response.status}`);
  return unpack(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** The other half of `pack` in tools/cars/pack.ts. */
export function unpack(content: ArrayBuffer) {
  const start = 4 + new DataView(content).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(content, 4, start - 4))) as Header;
  const known = Uint8Array.from({ length: 256 }, (_, i) => PARTS.indexOf(header.list[i]!));
  const meshes: Record<string, Mesh> = {};
  let at = start;
  for (const [name, { vertices, indices, bytes, origin, step, half, parts }] of Object.entries(header.meshes)) {
    const data = new Uint8Array(content, at, bytes);
    at += bytes;
    let next = 0;
    const plane = () => data.subarray(next, (next += vertices));
    /** Whole numbers below 65536, each as its distance to the one before, low and high bytes apart. */
    const numbers = () => {
      const low = plane();
      const high = plane();
      const values = new Uint16Array(vertices);
      for (let i = 0, last = 0; i < vertices; i++) {
        const step = low[i]! | (high[i]! << 8);
        values[i] = last += step & 1 ? ~(step >> 1) : step >> 1;
        last = values[i]!;
      }
      return values;
    };

    const position = new Float32Array(vertices * 3);
    origin.forEach((from, axis) => {
      const values = numbers();
      for (let i = 0; i < vertices; i++) position[3 * i + axis] = from + values[i]! * step;
    });
    const [across, along] = [numbers(), numbers()];
    const normal = new Float32Array(vertices * 3);
    for (let i = 0; i < vertices; i++) {
      // An octahedron laid out flat: the corners of the square are its lower half.
      let x = across[i]! / 32767 - 1;
      let y = along[i]! / 32767 - 1;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      const length = Math.hypot(x, y, z) || 1;
      normal.set([x / length, y / length, z / length], 3 * i);
    }
    const [finish, shade, part] = [plane(), plane(), parts ? plane().map((place) => known[place]!) : null];
    const index = new Uint32Array(indices);
    for (let i = 0, highest = 0; i < indices; i++) {
      let back = 0;
      for (let shift = 0, byte = 128; byte & 128; shift += 7) back |= ((byte = data[next++]!) & 127) << shift;
      index[i] = highest - back;
      if (back === 0) highest += 1;
    }
    const mesh = { position, normal, finish, shade, part, index };
    // What isn't the same on both sides comes on its own: `shell+` belongs to `shell`.
    const whole = name.replace('+', '');
    meshes[whole] = join([...(meshes[whole] ? [meshes[whole]] : []), mesh, ...(half ? [mirrored(mesh)] : [])]);
  }
  return { header, meshes, rest: new Uint8Array(content, at) };
}

/** Puts a wheel in all its places. */
export const standing = (wheel: Mesh, wheels: Shape['wheels']): Mesh => join(wheels.map(({ at, mirrored: turned }) => {
  const own = turned ? mirrored(wheel) : wheel;
  return { ...own, position: own.position.map((value, i) => value + at[i % 3]!) };
}));

/** The other side of a car that is the same on both. */
function mirrored({ position, normal, index, ...same }: Mesh): Mesh {
  const flipped = (from: Float32Array) => from.map((value, i) => (i % 3 === 2 ? -value : value));
  // Mirroring turns every triangle inside out, so its corners go round the other way.
  return { ...same, position: flipped(position), normal: flipped(normal), index: index.map((_, i) => index[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]!) };
}

function join(meshes: Mesh[]): Mesh {
  if (meshes.length === 1) return meshes[0]!;
  const all = <T extends Float32Array | Uint8Array | Uint32Array>(kind: new (length: number) => T, each: T[]): T => {
    const made = new kind(each.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const one of each) {
      made.set(one, at);
      at += one.length;
    }
    return made;
  };
  let vertices = 0;
  const index = meshes.map((mesh) => {
    const before = vertices;
    vertices += mesh.finish.length;
    return mesh.index.map((vertex) => before + vertex);
  });
  return {
    position: all(Float32Array, meshes.map(({ position }) => position)),
    normal: all(Float32Array, meshes.map(({ normal }) => normal)),
    finish: all(Uint8Array, meshes.map(({ finish }) => finish)),
    shade: all(Uint8Array, meshes.map(({ shade }) => shade)),
    part: meshes.some(({ part }) => part) ? all(Uint8Array, meshes.map(({ part, finish }) => part ?? new Uint8Array(finish.length).fill(NONE))) : null,
    index: all(Uint32Array, index),
  };
}

/** The part of whatever is none. */
export const NONE = 255;

/** Without the parts a car doesn't have. An electric one comes from the file of another, which has an engine. */
export function only(mesh: Mesh, parts: ReadonlySet<Part>): Mesh {
  const { part, index } = mesh;
  const missing = PARTS.map((name) => !parts.has(name));
  return { ...mesh, index: index.filter((_, i) => !missing[part?.[index[i - (i % 3)]!] ?? NONE]) };
}

/** A mesh whose triangles are sorted by part, so that one can be drawn on its own. What is no part comes last. */
export interface Sorted extends Mesh {
  /** Where the triangles of a part begin in `index`. They end where those of the next one begin. */
  first: Uint32Array;
}

export function sorted(mesh: Mesh): Sorted {
  const { part, index } = mesh;
  const of = (corner: number) => part?.[index[corner]!] ?? NONE;
  const first = new Uint32Array(NONE + 2);
  for (let i = 0; i < index.length; i += 3) first[of(i) + 1]! += 3;
  for (let i = 0; i <= NONE; i++) first[i + 1]! += first[i]!;
  const next = first.slice();
  const made = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i += 3) {
    made.set(index.subarray(i, i + 3), next[of(i)]!);
    next[of(i)]! += 3;
  }
  return { ...mesh, index: made, first };
}

/** Where a part is: the box around it, a point on its surface for a label, and how much surface it has. */
export interface Copy {
  min: Vec3;
  max: Vec3;
  at: Vec3;
  area: number;
}

/** There is one on every wheel or on both sides of the car. The camera and a label go to one of them. */
const SEVERAL = /^(tires|brakes-.+|suspension-.+|headlights|taillights)$/;

/** Every copy of a part, whatever meshes it is spread over. None if the car doesn't have it. */
export function copiesOf(part: Part, meshes: readonly Sorted[]): Copy[] {
  const own = PARTS.indexOf(part);
  const several = SEVERAL.test(part);
  const found: (Copy & { heart: Vec3; off: number })[] = [];
  const each = (visit: (copy: (typeof found)[number], corners: [Vec3, Vec3, Vec3], shades: [number, number, number]) => void) => {
    for (const { position, shade, index, first } of meshes) {
      for (let i = first[own]!; i < first[own + 1]!; i += 3) {
        const three = [index[i]!, index[i + 1]!, index[i + 2]!] as const;
        const corners = three.map((v) => [position[3 * v]!, position[3 * v + 1]!, position[3 * v + 2]!]) as [Vec3, Vec3, Vec3];
        const [[x, , z]] = corners;
        const copy = (found[several ? 2 * Number(x < 0) + Number(z < 0) : 0] ??= { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], at: [0, 0, 0], area: 0, heart: [0, 0, 0], off: Infinity });
        visit(copy, corners, three.map((v) => shade[v]!) as [number, number, number]);
      }
    }
  };
  each((copy, corners) => {
    const [a, b, c] = corners;
    const area = 0.5 * Math.hypot(
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    );
    copy.area += area;
    for (let axis = 0; axis < 3; axis++) {
      copy.min[axis] = Math.min(copy.min[axis]!, a[axis]!, b[axis]!, c[axis]!);
      copy.max[axis] = Math.max(copy.max[axis]!, a[axis]!, b[axis]!, c[axis]!);
      copy.heart[axis]! += (area * (a[axis]! + b[axis]! + c[axis]!)) / 3;
    }
  });
  // A bar from one side to the other belongs to both, to each as far as the middle.
  if (several) found.forEach(({ min, max }, i) => (i % 2 ? (max[2] = Math.min(max[2], 0)) : (min[2] = Math.max(min[2], 0))));
  each((copy, corners, shades) => {
    const { min, max, heart, area } = copy;
    // Close to the middle of its box. A brake also has its caliper and a suspension a bar to the other side, so those with several go by where most of it is.
    // They have a side nobody sees, and on a tire every place is as far from the middle: an open spot counts as closer, and so does a high one, because labels come from above.
    // Of two places that are as close, the one further ahead counts. Otherwise rounding decides, and the hood ends between them.
    const [x, y, z] = several ? heart.map((sum) => sum / area) as Vec3 : (min.map((low, axis) => (low + max[axis]!) / 2) as Vec3);
    corners.forEach((at, i) => {
      const off = Math.hypot(at[0] - x, at[1] - y, at[2] - z) + (several ? 0.3 * (1 - shades[i]! / 255) - 0.4 * (at[1] - y) : -0.02 * (at[0] - x));
      if (off < copy.off) [copy.off, copy.at] = [off, at];
    });
  });
  return found.filter(Boolean).map(({ min, max, at, area }) => ({ min, max, at, area }));
}
