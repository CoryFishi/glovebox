import type { Vec3 } from './model.ts';

/** Where the camera stands. Plain numbers, so it can be tested without a screen. */

/** The part of the canvas nothing else covers, in CSS pixels. */
export interface Free {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Around the car and up from the floor in radians. 0 looks at the nose, a quarter turn at the passenger's side. */
export interface Angle {
  turn: number;
  rise: number;
}

export interface Eye {
  /** What it looks at. Lands in the middle of the free area. */
  at: Vec3;
  /** From there to the camera, in metres. */
  far: number;
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

/** The box around some others. */
export const bounds = (boxes: readonly Box[]): Box => {
  const reach = (axis: number, end: 'min' | 'max') => Math[end](...boxes.map((box) => box[end][axis]!));
  return { min: [reach(0, 'min'), reach(1, 'min'), reach(2, 'min')], max: [reach(0, 'max'), reach(1, 'max'), reach(2, 'max')] };
};
export const middleOf = ({ min, max }: Box): Vec3 => [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];

export const add = (a: Vec3, b: Vec3, times = 1): Vec3 => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** What the insets leave over, minus some air. Never smaller than a stamp, even while a window opens. */
export function freeArea(width: number, height: number, inset: { left: number; right: number; top: number; bottom: number }, air: { side: number; top: number; bottom: number }): Free {
  const across = Math.max(120, width - inset.left - inset.right);
  const down = Math.max(120, height - inset.top - inset.bottom);
  return {
    left: inset.left + across * air.side,
    top: inset.top + down * air.top,
    width: across * (1 - 2 * air.side),
    height: down * (1 - air.top - air.bottom),
  };
}

/** The directions of a camera: to its right, up, and back from what it looks at. */
export function axes({ turn, rise }: Angle): { right: Vec3; up: Vec3; back: Vec3 } {
  const [ct, st, cr, sr] = [Math.cos(turn), Math.sin(turn), Math.cos(rise), Math.sin(rise)];
  return { right: [st, 0, -ct], up: [-ct * sr, cr, -st * sr], back: [ct * cr, sr, st * cr] };
}

/** Pixels per metre at a distance of one metre. A long lens, because a short one bends the car. */
export const lensFor = ({ width, height }: Free): number => Math.max(width, height * 1.15, 240) * 2.15;

/**
 * The closest camera from which every point is inside the free area. The
 * camera looks at the middle of `area`, and the free area is a part of it.
 */
export function frame(points: readonly Vec3[], angle: Angle, free: Free, area = free, lens = lensFor(area)): Eye {
  const { right, up, back } = axes(angle);
  const [x, y] = [area.left + area.width / 2, area.top + area.height / 2];
  // How far the free area reaches from the middle of the picture, one metre away from the camera.
  const [toLeft, toRight] = [(x - free.left) / lens, (free.left + free.width - x) / lens];
  const [toTop, toBottom] = [(y - free.top) / lens, (free.top + free.height - y) / lens];
  let [l, r, u, d, near, far] = [-Infinity, -Infinity, -Infinity, -Infinity, -Infinity, Infinity];
  for (const point of points) {
    const [across, high, deep] = [dot(point, right), dot(point, up), dot(point, back)];
    r = Math.max(r, across + toRight * deep);
    l = Math.max(l, toLeft * deep - across);
    u = Math.max(u, high + toTop * deep);
    d = Math.max(d, toBottom * deep - high);
    near = Math.max(near, deep);
    far = Math.min(far, deep);
  }
  const away = Math.max((r + l) / (toLeft + toRight), (u + d) / (toTop + toBottom));
  const across = (r - toRight * away + toLeft * away - l) / 2;
  const high = (u - toTop * away + toBottom * away - d) / 2;
  const deep = (near + far) / 2;
  return { at: add(add(add([0, 0, 0], right, across), up, high), back, deep), far: away - deep };
}

/** Where a point lands on the canvas, in CSS pixels, and how far it is from the camera. */
export function project(point: Vec3, angle: Angle, { at, far }: Eye, free: Free, lens = lensFor(free)): [x: number, y: number, far: number] {
  const { right, up, back } = axes(angle);
  const from = add(point, at, -1);
  const away = far - dot(from, back);
  const scale = lens / Math.max(away, 0.01);
  return [free.left + free.width / 2 + dot(from, right) * scale, free.top + free.height / 2 - dot(from, up) * scale, away];
}

/** The ray from the camera through a place on the canvas. */
export function rayAt(x: number, y: number, angle: Angle, { at, far }: Eye, free: Free, lens = lensFor(free)): { from: Vec3; to: Vec3 } {
  const { right, up, back } = axes(angle);
  const across = (x - free.left - free.width / 2) / lens;
  const down = (y - free.top - free.height / 2) / lens;
  const to = add(add(add([0, 0, 0], back, -1), right, across), up, -down);
  const length = Math.hypot(...to);
  return { from: add(at, back, far), to: [to[0] / length, to[1] / length, to[2] / length] };
}

/** How far along a ray a box begins, or `Infinity` if the ray misses it. */
export function hitBox({ from, to }: { from: Vec3; to: Vec3 }, min: Vec3, max: Vec3): number {
  let [near, far] = [0, Infinity];
  for (let axis = 0; axis < 3; axis++) {
    const [a, b] = [(min[axis]! - from[axis]!) / to[axis]!, (max[axis]! - from[axis]!) / to[axis]!];
    // Along a face both are infinite or not a number, and then the box is hit only from between its faces.
    if (to[axis] === 0) {
      if (from[axis]! < min[axis]! || from[axis]! > max[axis]!) return Infinity;
      continue;
    }
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

/**
 * The side of the car a place is closest to, as a turn. That's where one would
 * stand to reach it: in front for the engine, at the driver's door for what is
 * under the dashboard.
 */
export function wayOut([x, , z]: Vec3, length: number, width: number): number {
  const pull = (distance: number) => 1 / (0.25 + Math.max(0, distance)) ** 2;
  return Math.atan2(pull(width / 2 - z) - pull(width / 2 + z), pull(length / 2 - x) - pull(length / 2 + x));
}

/** How far above a place the closed hood is, or 0 where the roof, the windshield or nothing is over it. */
export function toHood({ position, index }: { position: ArrayLike<number>; index: ArrayLike<number> }, [x, y, z]: Vec3, height: number): number {
  if (x < 0) return 0;
  let paint = y;
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i]!, b = 3 * index[i + 1]!, c = 3 * index[i + 2]!;
    const ax = position[a]! - x, bx = position[b]! - x, cx = position[c]! - x;
    const az = position[a + 2]! - z, bz = position[b + 2]! - z, cz = position[c + 2]! - z;
    // Seen from above: how much each corner counts for this place. All have the same sign if it is inside of the triangle.
    const forA = bx * cz - cx * bz, forB = cx * az - ax * cz, forC = ax * bz - bx * az;
    const whole = forA + forB + forC;
    if (whole === 0 || forA * whole < 0 || forB * whole < 0 || forC * whole < 0) continue;
    paint = Math.max(paint, (forA * position[a + 1]! + forB * position[b + 1]! + forC * position[c + 1]!) / whole);
  }
  // No hood reaches higher than about two thirds of its car.
  return paint < 0.75 * height ? paint - y : 0;
}

/**
 * How the light of a part comes to lie flat on the hood `above` it, `up` of the
 * way there: every y becomes `y * scale + shift`. A small part keeps its height,
 * or there would be nothing left to see. What has no hood above it stays as it is.
 */
export function ontoHood(above: number, up: number, { min, max, at }: Box & { at: Vec3 }): { scale: number; shift: number } {
  if (above === 0) return { scale: 1, shift: 0 };
  const flat = Math.min(1, 0.1 / (max[1] - min[1]));
  const scale = 1 - (1 - flat) * up;
  return { scale, shift: above * up + at[1] * (1 - scale) };
}

/**
 * From where one sees best what shines through the paint: from the side it is
 * closest to. On the hood that is from above but never over the roof, and in
 * its middle from the side the car is seen from most of the time.
 */
export function beside(at: Vec3, length: number, width: number, onHood: boolean): Angle {
  const turn = wayOut(at, length, width);
  return onHood ? { turn: Math.max(-0.9, Math.min(0.9, turn - 0.35)), rise: 0.45 } : { turn, rise: 0.15 };
}

/** How good an angle is to look at something of which `seen` pixels show and `alone` would show without the rest of the car. */
export function worthOf({ turn, rise }: Angle, seen: number, alone: number, outward: number): number {
  if (seen === 0) return 0;
  // Better a smaller side in the open than a large one behind the engine.
  const open = Math.sqrt(seen) * (seen / Math.max(seen, alone));
  // If all is the same, from where the car is seen most of the time.
  return open * (1 + 0.6 * Math.cos(turn - outward)) * (1 + 0.12 * Math.cos(turn + 0.7)) * (rise > 0.4 ? 0.9 : 1);
}

/** How far it is from a place in the car to its outside, towards someone who stands at `turn`. */
export function toOutside([x, , z]: Vec3, turn: number, length: number, width: number): number {
  const [along, across] = [Math.cos(turn), Math.sin(turn)];
  return Math.min((length / 2 - Math.sign(along) * x) / Math.abs(along), (width / 2 - Math.sign(across) * z) / Math.abs(across));
}

/**
 * How good an angle is to look at light that comes through the paint. Nothing
 * hides it, so it should be large, and the paint close to where it comes from:
 * the front axle doesn't belong on the trunk lid.
 */
export function worthOfLight({ turn, rise }: Angle, area: number, outside: number): number {
  return (Math.sqrt(area) / (0.5 + outside)) * (1 + 0.12 * Math.cos(turn + 0.7)) * (rise > 0.4 ? 0.75 : 1);
}

/** The same angle, written so that the way there from `from` is the short one. */
export const shortWay = (to: number, from: number): number => to - 2 * Math.PI * Math.round((to - from) / (2 * Math.PI));

export const corners = (min: Vec3, max: Vec3): Vec3[] =>
  Array.from({ length: 8 }, (_, i) => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]);

/** A few of the outermost points of a shape: what frames them frames all of it. */
export function outermost(position: ArrayLike<number>): Vec3[] {
  const found = new Set<number>();
  const directions = 96;
  const stride = 3 * Math.max(1, Math.round(position.length / 3 / 12000));
  for (let i = 0; i < directions; i++) {
    // Evenly over a ball, along a spiral.
    const y = 1 - (2 * (i + 0.5)) / directions;
    const around = i * 2.399963;
    const ring = Math.sqrt(1 - y * y);
    const [x, z] = [Math.cos(around) * ring, Math.sin(around) * ring];
    let best = -Infinity;
    let which = 0;
    for (let p = 0; p < position.length; p += stride) {
      const reach = position[p]! * x + position[p + 1]! * y + position[p + 2]! * z;
      if (reach > best) [best, which] = [reach, p];
    }
    found.add(which);
  }
  return [...found].map((p) => [position[p]!, position[p + 1]!, position[p + 2]!]);
}

/** Points spread over a shape, enough to know its outline on the screen. */
export function outline(position: ArrayLike<number>, about = 700): Vec3[] {
  const stride = 3 * Math.max(1, Math.floor(position.length / 3 / about));
  const points: Vec3[] = [];
  for (let p = 0; p + 2 < position.length; p += stride) points.push([position[p]!, position[p + 1]!, position[p + 2]!]);
  return points;
}
