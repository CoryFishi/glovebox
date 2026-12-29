// Adapted from Caruspex (app/src/xray/body/details.ts), MIT License,
// Copyright (c) 2026 SenseiIssei. Glovebox adds roof rails, an antenna, the
// insides of the wheel openings and a plate in the US size.
//
// What is fixed to the body: mirrors, door handles, wipers, the number
// plate, the inside of the lamps and the slats of the grille. Placed on the
// surface of the body (surface.ts), so they sit right on every shape. Own
// work; the grille carries no emblem.
import * as THREE from "three";
import type { CarLayout, Vec3 } from "@caruspex/xray/layout";
import { F, Kit, type P2 } from "@caruspex/xray/parts/kit";
import { faceOf } from "@caruspex/xray/body/face";
import { bodyInput } from "@caruspex/xray/body/input";
import type { Extras } from "../cars";
import { FINISHES } from "./panels";
import { carSurface } from "./surface";

// The finishes of the body (panels.ts) as the kit's surface numbers.
const paint = FINISHES.indexOf("paint") as never;
const glass = FINISHES.indexOf("glass") as never;
const trim = FINISHES.indexOf("trim") as never;
const plastic = FINISHES.indexOf("plastic") as never;

export interface BodyDetails {
  // Drawn like the body, as clear lacquer (left half, mirrored).
  clear: THREE.BufferGeometry;
  // Drawn like the parts inside (left half, mirrored).
  solid: THREE.BufferGeometry;
  // Bowls and bezels of the headlights (left half, mirrored).
  lamps: THREE.BufferGeometry;
  // Lit surfaces of the head and tail lamps (left half, mirrored).
  head: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  // The third brake light and the light strip across the tailgate (left half, mirrored).
  brake: THREE.BufferGeometry;
  // Both of them, they aren't the same on both sides.
  wipers: THREE.BufferGeometry;
  // The dark insides of the wheel openings (left half, mirrored).
  wells: THREE.BufferGeometry;
  // The middle of the rear plate, how far it leans and its size.
  plate: { at: Vec3; lean: number; width: number; height: number };
}

/** `bed` tells where a ray meets the side of a pickup's bed. */
export function bodyDetails(layout: CarLayout, quality: number, bed: (from: Vec3, way: Vec3) => Vec3 | null): BodyDetails {
  const input = bodyInput(layout);
  const s = carSurface(input);
  const nose = faceOf(input, s, "front");
  const stern = faceOf(input, s, "rear");
  const { hull } = layout;
  const p = hull.profile;
  const { at, belt, cowl, sill } = s;
  const half = hull.width / 2;
  const clear = new Kit(quality);
  const solid = new Kit(quality);
  const lamps = new Kit(quality);
  const head = new Kit(quality);
  const tail = new Kit(quality);
  const brake = new Kit(quality);
  const wipers = new Kit(quality);
  const wells = new Kit(quality);
  const own = layout.shape as Partial<Extras>;

  // --- Mirror ---------------------------------------------------------------------
  const mx = Math.min(hull.xAt(p.dlo[0]), cowl - 0.16) - 0.13;
  const my = belt(mx) + 0.05;
  const mz = s.side(mx, belt(mx) - 0.01);
  clear.finish(plastic).with([mx + 0.015, my - 0.022, mz + 0.035], () => clear.box(0.07, 0.034, 0.12, 0.015), [-0.4, 0.15, 0]);
  clear.with([mx, my + 0.035, mz + 0.145], () => {
    // The housing: a rounded shell, full in front, flat behind.
    clear.finish(paint).geometry(shell(0.088, 0.064, 0.112, quality));
    clear.finish(trim).with([-0.052, 0, 0], () => clear.plate(rounded(0.094, 0.056, 0.03), 0.008, "x"));
    clear.finish(glass).with([-0.058, 0, 0], () => clear.plate(rounded(0.084, 0.047, 0.026), 0.004, "x"));
  }, [0, 0.12, 0]);

  // --- Door handles -----------------------------------------------------------------
  const seams = p.seams.map((q) => q.x);
  const handles = seams.length >= 3 ? [seams[1]! + 0.13, seams[2]! + 0.3] : seams.length === 2 ? [seams[1]! + 0.14] : [];
  handles.forEach((hx) => {
    const hy = s.light(hx) + 0.036;
    const hz = s.side(hx, hy);
    const lean = Math.atan2(s.side(hx, hy + 0.02) - s.side(hx, hy - 0.02), 0.04);
    clear.with([hx, hy, hz], () => {
      clear.finish(trim).with([0, -0.003, -0.001], () => clear.box(0.15, 0.045, 0.006, 0.0029));
      clear.finish(paint).with([0, 0.004, 0.02], () => clear.geometry(shell(0.107, 0.0125, 0.0115, quality, 3.4)));
      for (const e of [-0.084, 0.084]) clear.with([e, 0.004, 0.009], () => clear.box(0.024, 0.02, 0.02, 0.006));
    }, [lean, 0, 0]);
  });

  // --- Wipers -----------------------------------------------------------------------
  const onScreen = (x: number, z: number): Vec3 => {
    let y = hull.height + 0.1;
    // Down on to the surface.
    for (let i = 0; i < 24; i++) y -= Math.max(0.0008, s.f(x, y, z) * 0.8);
    return [x, y, z];
  };
  const flat = 1 / Math.hypot(1, s.screen(0) - s.screen(1));
  // A place on the glass, `up` from where the bonnet ends.
  const onGlass = (z: number, up: number): Vec3 => onScreen(cowl - s.screenSweep(Math.abs(z)) - up * flat, z);
  const outward = ([x, y, z]: Vec3): Vec3 => {
    const e = 0.004;
    const g = new THREE.Vector3(s.f(x + e, y, z) - s.f(x - e, y, z), s.f(x, y + e, z) - s.f(x, y - e, z), s.f(x, y, z + e) - s.f(x, y, z - e));
    return g.normalize().toArray();
  };
  // Both rest at the foot of the glass, turn at their end on the driver's
  // side and point to the passenger. `foot` is where one turns, the blade
  // goes from `from` to `to`, all as [z, up].
  const wiper = (foot: P2, from: P2, to: P2) => {
    const straight = (a: Vec3, b: Vec3, n: number) => {
      const across = outward(onScreen((a[0] + b[0]) / 2, (a[2] + b[2]) / 2));
      return Array.from({ length: n + 1 }, (_, i): Vec3 => {
        let q = a.map((v, axis) => v + ((b[axis]! - v) * i) / n) as Vec3;
        for (let step = 0; step < 12; step++) q = q.map((v, axis) => v - across[axis]! * s.f(...q) * 0.9) as Vec3;
        return q;
      });
    };
    const [a, b] = [onGlass(...from), onGlass(...to)];
    const blade = straight(a, b, 14);
    const ends = (t: number) => Math.min(1, 0.45 + Math.min(t, 1 - t) * 9);
    ribbon(wipers.finish(F.Black), blade, outward, (t) => {
      const h = ends(t);
      return [[-0.0012, -0.001], [0.0012, -0.001], [0.0012, 0.0055], [0.0065, 0.0065], [0.0065, 0.009], [0.0024, 0.0095 + 0.008 * h], [-0.0002, 0.0095 + 0.008 * h], [-0.0065, 0.009], [-0.0065, 0.0065], [-0.0012, 0.0055]];
    });
    const hold = blade[7]!;
    const arm = straight(onGlass(...foot), hold, 12);
    // A flat head over the axle, then a slim rod that comes down on the blade.
    const smooth = (t: number) => t * t * (3 - 2 * t);
    ribbon(wipers.finish(F.Black), arm, outward, (t) => {
      const slim = smooth(Math.min(1, Math.max(0, (t - 0.1) / 0.24)));
      const [w, h] = [0.0145 - 0.0095 * slim, 0.013 - 0.0075 * slim];
      const low = 0.013 + 0.009 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.0035 * t;
      return [[-w, low], [w, low], [w, low + h * 0.6], [w * 0.7, low + h], [-w * 0.7, low + h], [-w, low + h * 0.6]];
    });
    const stand = (at: Vec3, along: Vec3, build: () => void) => {
      const up = new THREE.Vector3(...outward(at));
      const x = new THREE.Vector3(...along).addScaledVector(up, -up.dot(new THREE.Vector3(...along))).normalize();
      const { x: rx, y: ry, z: rz } = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, new THREE.Vector3().crossVectors(x, up)));
      wipers.with(at, build, [rx, ry, rz]);
    };
    const way = hold.map((v, axis) => v - arm[0]![axis]!) as Vec3;
    stand(arm[0]!, way, () => {
      wipers.finish(F.Rubber).turn([[-0.004, 0], [-0.004, 0.021], [0.003, 0.0195], [0.007, 0.014], [0.007, 0]], "y");
      wipers.finish(F.Black).turn([[0.005, 0], [0.005, 0.0105], [0.013, 0.0105], [0.013, 0.0165], [0.026, 0.0165], [0.0295, 0.0135], [0.0305, 0]], "y");
    });
    stand(hold, b.map((v, axis) => v - a[axis]!) as Vec3, () => {
      wipers.finish(F.Black).with([0, 0.0165, 0], () => wipers.box(0.056, 0.011, 0.0175, 0.003));
      wipers.with([-0.004, 0.024, 0], () => wipers.box(0.03, 0.007, 0.0135, 0.002));
    });
  };
  // Half as wide as the glass at its foot.
  const wide = s.side(cowl - 0.12, belt(cowl - 0.1) + 0.03) - 0.115;
  wiper([wide - 0.15, 0.036], [wide - 0.24, 0.066], [wide - 0.24 - wide * 0.86, 0.082]);
  wiper([wide - 0.15 - wide * 0.75, 0.034], [wide - 0.25 - wide * 0.75, 0.05], [0.17 - wide, 0.058]);

  // --- Number plate -----------------------------------------------------------------
  // Where the front (dir 1) or the rear (-1) of the body is at a height.
  const face = (dir: 1 | -1, y: number, z: number): number => {
    let x = dir > 0 ? at.front + 0.05 : at.rear - 0.05;
    for (let i = 0; i < 40; i++) {
      const d = s.f(x, y, z);
      if (d < 0.0004) break;
      x -= dir * d * 0.7;
    }
    return x;
  };
  // The plate hangs flat on the rear face, 12 by 6 inches, or smaller in the
  // dip a pickup's bumper has for it. Only its dark frame is built here, the
  // picture on it comes later.
  const bumper = p.bed ? Math.max(sill + 0.24, p.bed.floor - 0.2) : 0;
  const width = s.cab ? 0.24 : 0.305;
  const height = width / 2;
  const py = s.cab ? bumper - 0.024 : sill + (at.tailTop - sill) * (own.plate ?? 0.72);
  const low = s.cab ? hull.rear - 0.037 : face(-1, py - 0.06, 0);
  const high = s.cab ? hull.rear - 0.037 : face(-1, py + 0.06, 0);
  const lean = Math.atan2(high - low, 0.12);
  const plate = { at: [Math.min(low, high, (low + high) / 2) - 0.012, py, 0] as Vec3, lean, width, height };
  solid.finish(F.Black).with(plate.at, () => solid.with([0.006, 0, width / 4], () => solid.box(0.012, height + 0.016, width / 2 + 0.008, 0.004)), [0, 0, -lean]);

  // --- Roof ---------------------------------------------------------------------------
  if (own.rails) {
    const from = at.roofRear + 0.1;
    const to = at.roofFront - 0.06;
    const pts: Vec3[] = [];
    for (let i = 0; i <= 24; i++) {
      const x = from + ((to - from) * i) / 24;
      const z = s.side(x, s.roof(x) - 0.12) - 0.085;
      const y = onScreen(x, z)[1];
      const lift = 0.036 * Math.min(1, Math.min(i, 24 - i) / 2.2);
      pts.push([x, y + lift - 0.004, z]);
    }
    clear.finish(trim).tube(pts, 0.0115, 0.03);
  }
  if (own.fin) {
    const x = at.roofRear + 0.2;
    const slope = Math.atan2(onScreen(x + 0.08, 0)[1] - onScreen(x - 0.08, 0)[1], 0.16);
    const profile: P2[] = [[0.085, -0.006], [0.06, 0.004], [0.02, 0.02], [-0.02, 0.042], [-0.045, 0.056], [-0.06, 0.056], [-0.072, 0.03], [-0.085, -0.006]];
    clear.finish(paint).with([x, onScreen(x, 0)[1], 0], () => clear.plate(profile, 0.024, "z"), [0, 0, slope]);
  }

  // --- Wheel openings -----------------------------------------------------------------
  // A barrel over each wheel and the wall behind it.
  const R = input.wheel;
  // It ends just under the panel. Plastic stands a little higher than paint.
  const under = s.cladding ? 0.005 : 0.012;
  const beside = (x: number, y: number) => bed([x, y, half - 0.15], [0, 0, 1])?.[2];
  const panel = (x: number, y: number) => beside(x, y) ?? beside(x, y + 0.04) ?? s.side(x, y);
  for (const wx of [...input.arches.front, ...input.arches.rear]) {
    const r = s.arch + 0.004;
    // In front the wall hides the joint where the steering shaft meets the rack.
    const z0 = Math.max(s.wellFrom(wx), input.arches.front.includes(wx) ? 0.42 : 0.35) + 0.01;
    const position: number[] = [];
    const normal: number[] = [];
    const index: number[] = [];
    // Behind the rear wheel the side of a pickup's bed ends higher.
    const foot = s.cab && wx === input.rearAxle ? bumper - 0.09 : sill + 0.01;
    const leg = (x: number, low: number) => [0, 0.25, 0.5, 0.75].map((t): P2 => [x, low + (R - low) * t]);
    const arc = Array.from({ length: 27 }, (_, i): P2 => [wx + Math.cos((i / 26) * Math.PI) * r, R + Math.sin((i / 26) * Math.PI) * r]);
    const rim = [...leg(wx + r, sill + 0.01), ...arc, ...leg(wx - r, foot).reverse()];
    const n = rim.length - 1;
    rim.forEach(([x, y], i) => {
      const l = Math.hypot(wx - x, R - y) || 1;
      for (const z of [z0, Math.max(z0 + 0.05, panel(x, y) - under)]) {
        position.push(x, y, z);
        normal.push((wx - x) / l, (R - y) / l, 0);
      }
      if (i < n) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    });
    const middle = position.length / 3;
    position.push(wx, R, z0);
    normal.push(0, 0, 1);
    rim.forEach(([x, y], i) => {
      position.push(x, y, z0);
      normal.push(0, 0, 1);
      if (i < n) index.push(middle, middle + 1 + i, middle + 2 + i);
    });
    wells.mesh(position, normal, index);
  }

  // --- Lamps -------------------------------------------------------------------------
  // The place on the skin at a distance along the nose or the stern, or `deep`
  // under it. The search in face.ts cuts across a wide round corner, up to
  // 10 cm below the skin.
  const onSkin = (face: typeof nose, d: number, y: number, deep = 0): Vec3 => {
    let [x, , z] = face.point(d, y);
    const e = 0.002;
    const slope = (f: typeof s.f) => [(f(x + e, y, z) - f(x - e, y, z)) / (2 * e), (f(x, y, z + e) - f(x, y, z - e)) / (2 * e)] as const;
    for (let i = 0; i < 12; i++) {
      const [off, far] = [s.f(x, y, z), face.along(x, y, z) - d];
      const [[fx, fz], [ax, az]] = [slope(s.f), slope(face.along)];
      const both = fx * az - fz * ax;
      x += (far * fz - off * az) / both;
      z += (off * ax - far * fx) / both;
    }
    const [fx, fz] = slope(s.f);
    const l = Math.hypot(fx, fz);
    return [x - (deep * fx) / l, y, z - (deep * fz) / l];
  };
  const unit = (d: number, y: number, r: number, depth: number) => {
    const [x, , z] = nose.point(d, y);
    lamps.with([x - depth, y, z], () => {
      // Reflector bowl, bezel and the lens of a projector.
      lamps.finish(F.Chrome).turn([[-r * 0.9, r * 0.25], [-r * 0.6, r * 0.62], [-r * 0.2, r * 0.88], [0.006, r], [0.012, r * 1.05], [0.004, r * 1.1], [-r * 0.9, r * 0.42], [-r * 0.9, r * 0.25]], "x");
      lamps.finish(F.Black).ring(r * 0.78, r * 0.62, 0.012);
    });
    head.with([x - depth - r * 0.12, y, z], () => head.turn([[-0.01, r * 0.6], [0, r * 0.58], [r * 0.22, r * 0.46], [r * 0.34, r * 0.24], [r * 0.38, 0]], "x"));
  };
  const L = nose.lamp;
  if (L) {
    const w = L.s1 - L.s0;
    const mid = L.top - L.height / 2;
    if (L.kind === "round") {
      const r = Math.min(L.height, L.twin ? w / 2 : w) * 0.4;
      if (L.twin) for (const t of [0.25, 0.75]) unit(L.s0 + w * t, mid, r, r * 0.5);
      else unit(w / L.height < 1.35 ? L.s1 - Math.min(w, L.height) / 2 : (L.s0 + L.s1) / 2, mid, r, r * 0.55);
    } else {
      const r = Math.min(0.043, L.height * 0.36, w * 0.13);
      const tilt = (t: number) => mid + L.rise * (t - 0.5) - (L.kind === "swept" ? L.height * 0.12 * (1 - t) : 0);
      unit(L.s0 + w * 0.17, tilt(0.17), r * 0.92, 0.055);
      unit(L.s0 + w * 0.36, tilt(0.36), r, 0.065);
      if (L.kind === "swept") {
        // Daytime light: a slim strip along the lower edge, bending up outside.
        const strip: Vec3[] = [];
        for (let i = 0; i <= 26; i++) {
          const t = i / 26;
          const u = 0.05 + 0.84 * t;
          const y = L.top - L.height * (0.86 - 0.5 * Math.max(0, (t - 0.72) / 0.28) ** 2) + L.rise * (u - 0.5);
          const q = onSkin(nose, L.s0 + w * u, y);
          strip.push([q[0] - 0.012, y, Math.max(0, q[2] - 0.008 * t)]);
        }
        head.tube(strip, Math.min(0.006, L.height * 0.06), 0);
      }
    }
    if (L.bar) head.tube(across(nose, L.s0, mid - L.rise / 2, 0.004), 0.004, 0);
  }
  const T = stern.lamp;
  if (T) {
    const w = T.s1 - T.s0;
    if (T.kind === "round") {
      const r = Math.min(T.height, T.twin ? w / 2 : w) * 0.36;
      for (const t of T.twin ? [0.25, 0.75] : [0.5]) {
        const [x, y, z] = stern.point(T.s0 + w * t, T.top - T.height / 2);
        tail.with([x + 0.02, y, z], () => tail.ring(r, r * 0.72, 0.008));
      }
    } else if (T.kind === "tall") {
      // Stacked chambers.
      for (const t of [0.2, 0.5, 0.8]) {
        const y = T.top - T.height * t;
        const a = stern.point(T.s0 - T.lean(y) + w * 0.2, y);
        const b = stern.point(T.s0 - T.lean(y) + w * 0.62, y);
        tail.tube([[a[0] + 0.02, y, a[2]], [b[0] + 0.02, y, b[2]]], Math.min(0.012, w * 0.08), 0);
      }
    } else {
      // Two light guides following its outline. The inner skin runs 2 cm under
      // the lens, and through it they would show as red specks in the cabin.
      for (const v of [0.24, 0.8]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 22; i++) {
          const t = 0.07 + 0.8 * (i / 22);
          const y = T.top - T.height * v + T.rise * (t - 0.5);
          pts.push(onSkin(stern, T.s0 + w * t, y, 0.008));
        }
        tail.tube(pts, Math.min(0.0045, T.height * 0.045), 0);
      }
    }
    // The strip goes with the third brake light: in the glass car it would stand alone as a red line.
    if (T.bar) brake.tube(across(stern, T.s0, T.top - T.height * 0.5 - T.rise / 2, -0.004), 0.006, 0);
  } else if (s.cab) {
    // A pickup's lamps go round the rear corners of its bed. Two light guides follow the lens.
    const middle = p.bed ? (p.bed.rim + p.bed.floor) / 2 + 0.05 : 0.85;
    for (const y of [middle + 0.01, middle + 0.115]) {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 18; i++) {
        const turn = -0.55 + (0.55 + Math.PI / 2) * (i / 18);
        const [back, out] = [-Math.cos(turn), Math.sin(turn)];
        const [x, z] = [hull.rear + 0.075, half - 0.11];
        const q = bed([x + back * 0.18, y, z + out * 0.18], [-back, 0, -out]);
        if (q) pts.push([q[0] - back * 0.014, y, q[2] - out * 0.014]);
      }
      if (pts.length > 1) tail.tube(pts, 0.006, 0);
    }
  }

  // --- Rear end ----------------------------------------------------------------------
  // Third brake light, reflectors in the bumper and the ends of the exhaust.
  if (!s.cab) {
    const y = s.gate ? at.roofRearY - 0.026 : at.tailTop + 0.03;
    const x = face(-1, y, 0);
    if (s.gate) brake.with([x + 0.001, y, 0.07], () => brake.box(0.008, 0.013, 0.14, 0.003));
    const ry = sill + (at.tailTop - sill) * 0.4;
    const q = stern.point(half - 0.17, ry);
    const r = stern.point(half - 0.27, ry);
    clear.finish(FINISHES.indexOf("taillamp") as never).with([(q[0] + r[0]) / 2 + 0.001, ry, (q[2] + r[2]) / 2], () => clear.box(0.01, 0.02, 0.1, 0.003), [0, Math.atan2(q[0] - r[0], q[2] - r[2]), 0]);
  }

  // --- Grille and intake ------------------------------------------------------------
  const kidney = nose.grille[0] && nose.grille[0].from > 0;
  for (const o of [...nose.grille, ...nose.intake]) {
    const h = o.high - o.low;
    const z1 = o.half > 0 ? o.half - 0.012 : 0;
    if (z1 <= 0) continue;
    const n = Math.max(2, Math.min(7, Math.round(h / 0.026)));
    for (let i = 0; i < n; i++) {
      const y = o.low + (h * (i + 0.5)) / n;
      solid.finish(F.Iron).tube(across(nose, z1, y, -0.012), Math.min(0.0055, (h / n) * 0.24), 0);
    }
  }
  if (kidney) {
    // Two openings side by side: upright bars, a bright frame round each.
    const o = nose.grille[0]!;
    const w = o.half > 0 ? o.half : Math.max(0.1, p.grille.width);
    const n = Math.max(4, Math.round((w - 0.03) / 0.026));
    for (let i = 1; i < n; i++) {
      const z = 0.02 + ((w - 0.03) * i) / n;
      const pts: Vec3[] = [0.08, 0.5, 0.92].map((t): Vec3 => {
        const y = o.low + (o.high - o.low) * t;
        return [face(1, y, z) - 0.012, y, z];
      });
      solid.finish(F.Chrome).tube(pts, 0.0032, 0);
    }
  }

  return { clear: clear.build(), solid: solid.build(), lamps: lamps.build(), head: head.build(), tail: tail.build(), brake: brake.build(), wipers: wipers.build(), wells: wells.build(), plate };
}

// A bar along a line on a surface. Its outline is [aside, up from the
// surface] and may change on the way, the edges stay sharp.
function ribbon(k: Kit, line: Vec3[], outward: (at: Vec3) => Vec3, outline: (t: number) => P2[]) {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const rows = line.map((at, i) => {
    const up = new THREE.Vector3(...outward(at));
    const ahead = new THREE.Vector3(...line[Math.min(i + 1, line.length - 1)]!).sub(new THREE.Vector3(...line[Math.max(i - 1, 0)]!)).normalize();
    const side = new THREE.Vector3().crossVectors(up, ahead).normalize();
    return { ahead, points: outline(i / (line.length - 1)).map(([a, h]) => new THREE.Vector3(...at).addScaledVector(side, a).addScaledVector(up, h)) };
  });
  const put = (p: THREE.Vector3, n: THREE.Vector3) => {
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    return position.length / 3 - 1;
  };
  const count = rows[0]!.points.length;
  for (let j = 0; j < count; j++) {
    const pairs = rows.map(({ ahead, points }) => {
      const [p, q] = [points[j]!, points[(j + 1) % count]!];
      const n = new THREE.Vector3().subVectors(q, p).cross(ahead).normalize();
      return [put(p, n), put(q, n)] as const;
    });
    for (let i = 1; i < pairs.length; i++) {
      const [[a, b], [c, d]] = [pairs[i - 1]!, pairs[i]!];
      index.push(a, b, c, b, d, c);
    }
  }
  for (const [row, back] of [[rows[0]!, -1], [rows.at(-1)!, 1]] as const) {
    const n = row.ahead.clone().multiplyScalar(back);
    const flat = row.points.map((p) => put(p, n));
    const faces = THREE.ShapeUtils.triangulateShape(outline(back > 0 ? 1 : 0).map(([x, y]) => new THREE.Vector2(x, y)), []);
    for (const [a, b, c] of faces) index.push(...(back > 0 ? [flat[a!]!, flat[b!]!, flat[c!]!] : [flat[a!]!, flat[c!]!, flat[b!]!]));
  }
  k.mesh(position, normal, index);
}

// A line across the face from the middle to a distance, a little off it.
function across(face: ReturnType<typeof faceOf>, to: number, y: number, off: number): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= 10; i++) {
    const q = face.point((to * i) / 10, y);
    pts.push([q[0] + off, y, i === 0 ? 0 : q[2]]);
  }
  return pts;
}

// A rounded shell (superellipsoid): half extents and how boxy it is.
export function shell(a: number, b: number, c: number, quality: number, power = 2.7): THREE.BufferGeometry {
  const n = Math.round(28 * quality);
  const geo = new THREE.SphereGeometry(1, n, Math.round(n * 0.7));
  const p = geo.getAttribute("position");
  const m = geo.getAttribute("normal");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const l = (Math.abs(v.x) ** power + Math.abs(v.y) ** power + Math.abs(v.z) ** power) ** (1 / power);
    v.divideScalar(l);
    // The back of a mirror housing is cut flat.
    p.setXYZ(i, v.x * a, v.y * b, v.z * c);
    const g = (q: number, w: number) => (Math.sign(q) * Math.abs(q) ** (power - 1)) / w;
    v.set(g(v.x, a), g(v.y, b), g(v.z, c)).normalize();
    m.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

export function rounded(a: number, b: number, r: number): P2[] {
  const out: P2[] = [];
  for (const [cx, cy, q] of [[a - r, b - r, 0], [r - a, b - r, 1], [r - a, r - b, 2], [a - r, r - b, 3]] as const) {
    for (let i = 0; i <= 5; i++) {
      const t = ((q + i / 5) * Math.PI) / 2;
      out.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
    }
  }
  return out;
}
