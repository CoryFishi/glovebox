import { mkdirSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { ENGINES } from '../../src/core/looks.ts';
import { PARTS, partsOf } from '../../src/core/parts.ts';
import { insideOf, ON_BODY, shapeOf } from './assemble.ts';
import type { BodyId, EngineId } from './cars.ts';
import { cut, join, placed, type Joined, type Piece } from './mesh.ts';
import { pack, type Packable } from './pack.ts';
import { floorLight, Rays, shadeOf } from './rays.ts';
import { finished, order, simplify, weld } from './refine.ts';

/** Makes one file. `name` is 'body-suv' or 'inside-suv-six'. Tells what became of it. */
export function make(name: string, folder: string): string {
  const [kind, body, engine] = name.split('-') as ['body' | 'inside', BodyId, EngineId?];
  const start = performance.now();
  const { content, note } = kind === 'body' ? shape(body) : inside(body, engine!);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path(folder, `${name}.bin`), content);
  return `${name}: ${(content.length / 1024).toFixed(0)} KB, ${note}, ${((performance.now() - start) / 1000).toFixed(1)} s`;
}

// Caruspex builds with the driver at +z. In Three.js that is the passenger's side, so everything is mirrored once.
const turned = (pieces: Piece[]) => pieces.map((piece) => placed(piece, [0, 0, 0], -1));

const triangles = (meshes: Record<string, Packable>) => Object.entries(meshes).map(([name, { index }]) => `${name} ${(index.length / 3000).toFixed(1)}k`).join(', ');

/** Metres between two points where the body is measured. Bigger ones leave notches along the edges of the panels. */
const CELL = 0.007;

/** How far a mesh may move while it gets smaller. The room is mirrored in paint and glass, so their curves may hardly change. */
const SLIM: Record<string, [error: number, options?: Parameters<typeof simplify>[3]]> = {
  shell: [0.0012, { bend: 3 }],
  glass: [0.0004, { bend: 1.2, border: true }],
  skin: [0.006],
  cabin: [0.0015],
  chassis: [0.0012, { sharp: 40, bend: 0.008 }],
  wheel: [0.0008, { sharp: 30 }],
};
const GLOSSY = new Set(['shell', 'glass']);

/** `shell+` belongs to `shell`: what isn't the same on both sides comes on its own. */
const kindOf = (name: string) => name.replace('+', '');

/** What throws a shade: the wipers don't, the glass under them has too few points for lines that thin. */
const without = ({ position, index, parts }: Joined, part: number) => ({ position, index: index.filter((_, i) => parts[index[i - (i % 3)]!] !== part) });

const listed = (pieces: Piece[]) => {
  const present = new Set(pieces.map(({ part }) => part));
  return PARTS.filter((part) => present.has(part));
};

function shape(id: BodyId) {
  const { half, whole, wheel, wheels, plate, size, layout } = shapeOf(id, CELL, 1);
  const pieces: Record<string, Piece[]> = { ...half, 'shell+': turned(whole.shell), 'skin+': turned(whole.skin), 'chassis+': turned(whole.chassis), cabin: turned(whole.cabin), wheel };
  for (const [name, all] of Object.entries(pieces)) if (all.length === 0) delete pieces[name];
  const list = listed(Object.values(pieces).flat());
  const { bed } = layout.hull.profile;
  const headboard = layout.parts.find((part) => part.id === 'bed-side-1');
  const parts = Object.fromEntries(Object.entries(pieces).map(([name, all]) => {
    const [error, options] = SLIM[kindOf(name)]!;
    const made = simplify(weld(join(all, list)), 0, error, options);
    if (name !== 'shell' || !bed || !headboard) return [name, order(made)];
    // The back of a pickup's cab goes far down behind the bed, where it's dark. Its shade changes between these two heights, so what stands out above the bed stays even.
    const near = headboard.center[0] + headboard.size[0] / 2 + 0.1;
    return [name, order([bed.rim - 0.012, bed.rim + 0.014].reduce((cab, height) => cut(cab, height, (i) => cab.position[3 * i]! < near), made))];
  }));

  const standing = wheels.map((w) => ({ ...w, at: [w.at[0], w.at[1], -w.at[2]] as [number, number, number], mirrored: w.at[2] > 0 }));
  const rays = new Rays(Object.entries(parts).flatMap(([name, mesh]) => {
    // Floor and wall are gone in the glass car, so they don't throw a shade on what stands beside them.
    if (name === 'glass' || name === 'skin+') return [];
    if (name === 'wheel') return standing.map((w) => placed(mesh, w.at, w.mirrored ? -1 : 1));
    return name in half ? [mesh, ...turned([mesh])] : [without(mesh, list.indexOf('wipers'))];
  }));
  const first = standing.find((w) => w.front && !w.mirrored)!;
  const meshes: Record<string, Packable> = {};
  for (const [name, mesh] of Object.entries(parts)) {
    const glossy = GLOSSY.has(kindOf(name));
    const shade = kindOf(name) === 'skin' ? new Uint8Array(mesh.finish.length).fill(255) : shadeOf(name === 'wheel' ? placed(mesh, first.at) : mesh, rays, glossy ? { reach: 0.4, off: 0.004 } : {});
    // Half a millimeter folds the slivers of a pane over, and what is drawn three times shows as a bright dash on it.
    meshes[name] = { ...finished(mesh, shade), half: name in half, bits: glossy ? 12 : 8, ...(name === 'glass' && { step: 0.0001 }) };
  }
  const { hull } = layout;
  const shadow = { columns: 128, rows: 64, x: [hull.rear - 0.7, hull.front + 0.7], z: [-hull.width / 2 - 0.7, hull.width / 2 + 0.7] };
  return { content: pack(meshes, { list, size, wheels: standing, plate, shadow }, floorLight(rays, shadow)), note: triangles(meshes) };
}

function inside(id: BodyId, engine: EngineId) {
  const pieces = turned(insideOf(id, engine, 1));
  const list = listed(pieces);
  const known = new Set([...list, ...ON_BODY]);
  const missing = [...partsOf({ body: id, engine })].filter((part) => !known.has(part));
  // Every part on its own, so none is melted into its neighbor and small ones keep their form.
  const slim = [...list, undefined].flatMap((part) => {
    const own = pieces.filter((piece) => piece.part === part);
    return own.length === 0 ? [] : [simplify(weld(join(own, list)), 0, 0.0012)];
  });
  const all = order(joinAgain(slim));
  const meshes = { parts: finished(all, shadeOf(all, new Rays([all]), { reach: 0.5, floor: 0.8 })) };
  return { content: pack(meshes, { list }), note: `${triangles(meshes)}${missing.length ? `, missing ${missing.join(' ')}` : ''}` };
}

function joinAgain(meshes: Joined[]): Joined {
  const all = join(meshes);
  let vertex = 0;
  for (const { parts } of meshes) {
    all.parts.set(parts, vertex);
    vertex += parts.length;
  }
  return all;
}

/** The names of all files. */
export const all = () => (Object.keys(ENGINES) as BodyId[]).flatMap((body) => [`body-${body}`, ...ENGINES[body].map((engine) => `inside-${body}-${engine}`)]);
