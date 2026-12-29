import { bodyInput } from '@caruspex/xray/body/input';
import { crossways, type CarLayout, type Vec3 } from '@caruspex/xray/layout';
import { Kit } from '@caruspex/xray/parts/kit';
import * as THREE from 'three';
import type { Part } from '../../src/core/parts.ts';
import { carSurface } from './body/surface.ts';
import type { EngineId } from './cars.ts';
import { boxOf, piece, type Piece } from './mesh.ts';
import { Rays } from './rays.ts';

export const NONE: Vec3 = [0, 0, 0];
export const UP: Vec3 = [0, 1, 0];
const UPWARDS = new THREE.Vector3(...UP);

/** Caruspex's own ones only show where the better ones in upkeep.ts go. */
export const REPLACED: ReadonlySet<Part | undefined> = new Set<Part>(['belt', 'oil-cap']);

/** The turn that lets +y point along `out`. */
export function facing(out: Vec3, about = 0): Vec3 {
  const turn = new THREE.Quaternion().setFromUnitVectors(UPWARDS, new THREE.Vector3(...out).normalize());
  const { x, y, z } = new THREE.Euler().setFromQuaternion(turn.multiply(new THREE.Quaternion().setFromAxisAngle(UPWARDS, about)));
  return [x, y, z];
}

export const plus = (a: Vec3, b: Vec3, by = 1): Vec3 => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
export const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};
export const between = (a: number, b: number, share: number) => a + (b - a) * share;

/** The one of these places that is good and closest to where it should be. */
export function nearest<T>(places: T[], far: (place: T) => number, good: (place: T) => boolean): T {
  const found = places.map((place) => ({ place, far: far(place) })).sort((a, b) => a.far - b.far).find(({ place }) => good(place));
  if (!found) throw new Error('No room for a part in this car');
  return found.place;
}

/** A car in the making: where things are in it, and how to add more. +z is the driver's side here. */
export type Site = ReturnType<typeof siteOf>;

/** `pieces` are those one can add to, `frame` is only in the way. */
export function siteOf(layout: CarLayout, engine: EngineId, pieces: Piece[], frame: Piece[], lower: (point: Vec3) => Vec3, quality: number) {
  const made: Piece[] = [];
  const add = (part: Part | undefined, build: (k: Kit) => void) => {
    const k = new Kit(quality);
    build(k);
    const one = piece(k.build(), (own) => own, part);
    made.push(one);
    return one;
  };
  /** For what stands on +y with its foot at the origin. */
  const put = (part: Part | undefined, build: (k: Kit) => void, at: Vec3, out = UP, about = 0) => add(part, (k) => k.with(at, () => build(k), facing(out, about)));

  const of = (part: Part) => pieces.filter((piece) => piece.part === part);
  const boxes = (part: Part) => boxOf({ position: Float32Array.from(of(part).flatMap(({ position }) => Array.from(position))) });
  const known = new Map<Part, Rays>();
  /** How far it is to a part, Infinity if it isn't on the way. */
  const away = (part: Part, from: Vec3, way: Vec3, far: number): number => {
    const rays = known.get(part) ?? new Rays(of(part));
    known.set(part, rays);
    const found = rays.distance(...from, ...way, far);
    return found < far ? found : Infinity;
  };
  /** The first point of a part that one meets when coming from `out` towards `at` and beyond. */
  const met = (part: Part, at: Vec3, out: Vec3): Vec3 | null => {
    const way = unit(out);
    const from = plus(at, way, 0.7);
    const found = away(part, from, plus([0, 0, 0], way, -1), 1.4);
    return found < Infinity ? plus(from, way, -found) : null;
  };
  const on = (part: Part, at: Vec3, out: Vec3): Vec3 => met(part, at, out) ?? at;
  const others = new Map<string, Rays>();
  /** Whether a round thing that starts at `at` and is as long as `way` touches nothing that is there by now, but for these parts. */
  const free = (at: Vec3, way: Vec3, r: number, but: Part[] = []): boolean => {
    const key = [made.length, ...but].join();
    const rays = others.get(key) ?? new Rays([...pieces, ...frame, ...made].filter(({ part }) => !part || !(REPLACED.has(part) || but.includes(part))));
    others.set(key, rays);
    const long = Math.hypot(...way);
    const ahead = unit(way);
    const turn = new THREE.Quaternion().setFromUnitVectors(UPWARDS, new THREE.Vector3(...ahead));
    const spokes = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 12), 0, Math.sin((i * Math.PI) / 12)).applyQuaternion(turn).toArray() as Vec3);
    const steps = Math.ceil(long / 0.01);
    const rings = Array.from({ length: steps + 1 }, (_, i) => plus(at, ahead, (long * i) / steps));
    return spokes.every((spoke) => !rays.first(plus(at, spoke, r), ahead, long)) && rings.every((ring) => spokes.every((spoke) => !rays.first(ring, spoke, r)));
  };
  /** Everything that is there by now. */
  const there = () => [...pieces.filter(({ part }) => !REPLACED.has(part)), ...frame, ...made];
  const tube = (id: string) => {
    const { points, radius } = layout.tubes.find((candidate) => candidate.id === id)!;
    return { points: points.map(lower), radius };
  };
  const middle = (id: string) => layout.parts.find((candidate) => candidate.id === id)!;

  const across = crossways(middle('engine'));
  const block = boxes('engine');
  // The belts are on the passenger's side of an engine that lies across, and at the front of one that lies along.
  const inBlock = (toBelts: number, height: number, out: number): Vec3 =>
    across
      ? [between(block.min[0], block.max[0], out), between(block.min[1], block.max[1], height), between(block.max[2], block.min[2], toBelts)]
      : [between(block.min[0], block.max[0], toBelts), between(block.min[1], block.max[1], height), between(block.min[2], block.max[2], out)];
  const belts: Vec3 = across ? [0, 0, -1] : [1, 0, 0];
  const open: Vec3 = across ? [1, 0, 0] : [0, 0, 1];

  const { f, cowl, arch } = carSurface(bodyInput(layout));
  /** How high the hood is above a place. */
  const hood = (x: number, z: number) => {
    let y = layout.hull.height + 0.1;
    for (let i = 0; i < 40; i++) y -= Math.max(0.0005, f(x, y, Math.abs(z)) * 0.8);
    return y;
  };
  return { layout, engine, made, lower, add, put, of, boxes, away, met, on, free, there, skin: f, tube, middle, across, block, inBlock, belts, open, cowl, arch, hood };
}
