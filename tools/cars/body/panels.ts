// Adapted from Caruspex (app/src/xray/body/panels.ts), MIT License,
// Copyright (c) 2026 SenseiIssei. Glovebox adds the plastic along the sills,
// the dark inner skin and a clean light line, and leaves out the open cars.
//
// The body of a car cut into its panels: doors, bonnet, tailgate, bumpers,
// panes and lamps, along curves drawn from the numbers of shape.ts. Pure
// geometry without three.js; the scene turns the panels into meshes.
import type { Hull } from "@caruspex/xray/layout";
import { distanceTo, outline, smax, step01, stroke, type Curve } from "@caruspex/xray/body/curves";
import { cut, meshField, panel, type Field, type Panel, type Skin } from "@caruspex/xray/body/mesh";
import { faceOf } from "@caruspex/xray/body/face";
import { hullOf, type BodyInput } from "@caruspex/xray/body/input";
import type { Extras } from "../cars";
import { carSurface, type CarSurface } from "./surface";

export const P = {
  Body: 0,
  Bonnet: 1,
  DoorFront: 2,
  DoorRear: 3,
  Gate: 4,
  Screen: 5,
  ScreenEdge: 6,
  RearGlass: 7,
  RearEdge: 8,
  SideGlass: 9,
  Trim: 10,
  TrimRear: 11,
  HeadLamp: 12,
  TailLamp: 13,
  TailLampInner: 14,
  Grille: 15,
  Intake: 16,
  BumperFront: 17,
  BumperRear: 18,
  Roof: 19,
  Plate: 20,
  Sill: 21,
  Plastic: 22,
  TrimLast: 23,
  Rail: 24,
  Hole: 99,
} as const;

// What a panel is made of, for the way it is drawn.
export type Finish = "paint" | "glass" | "trim" | "lamp" | "taillamp" | "opening" | "plastic" | "fabric";
export const FINISHES: Finish[] = ["paint", "glass", "trim", "lamp", "taillamp", "opening", "plastic", "fabric"];

export interface BodyPanel extends Panel {
  finish: Finish;
}

export interface BodyModel {
  // The left half; the scene draws it mirrored a second time.
  panels: BodyPanel[];
  // A second, coarse skin a little inside it. Drawn black while the body is
  // painted, so no light falls through the joints and the wheel openings.
  inner: Panel;
  // Black as well: a floor under the seats and a wall before the dashboard.
  // Without them one sees the ground and the springs through the windows. The
  // floor lies like a cloth over what is under it, `top` is how high that
  // comes at a place.
  partitions: (top: (x: number, z: number) => number) => Pick<Panel, "position" | "normal" | "index">;
  surface: CarSurface;
}

type C = [number, number] | [number, number, number];

// The closed skin of the left half, before anything is cut out of it.
export function bodySkin(hull: Hull, s: CarSurface, cell: number): Skin {
  return meshField(s.f, { min: [hull.rear - 0.08, 0.06, 0], max: [hull.front + 0.08, hull.height + 0.08, hull.width / 2 + 0.08] }, cell);
}

export function buildBody(layout: BodyInput, cell = 0.014): BodyModel {
  const { frontAxle, rearAxle } = layout;
  const hull = hullOf(layout);
  const s = carSurface(layout);
  const { at, belt, roof, cowl, arch, sill } = s;
  const p = hull.profile;
  const R = layout.wheel;
  const skin = bodySkin(hull, s, cell);
  const J = 0.003;
  const own = layout.shape as Partial<Extras>;
  // Everything one can look through, for the inner skin.
  const through: Field[] = [];

  // The light line along the side, pressed into the sheet.
  cut(skin, { g: (x, y, z) => Math.max(y - s.light(x), hull.width / 2 - 0.3 - z), from: [P.Body], to: 50, crease: true });

  // --- Openings ---------------------------------------------------------------
  cut(skin, { g: (_x, y) => y - (sill + 0.004), from: [P.Body], to: P.Hole });
  for (const wx of [...layout.arches.front, ...layout.arches.rear]) {
    const inner = s.wellFrom(wx);
    const well: Field = (x, y, z) => Math.max(y > R ? Math.hypot(x - wx, y - R) - arch : Math.abs(x - wx) - arch, inner - z);
    cut(skin, { g: well, from: [P.Body], to: P.Hole });
    through.push(well);
  }

  // --- Side windows and doors ------------------------------------------------------
  // The top edge of the glass follows the roof.
  const glassTop = (x: number) => Math.min(roof(x) - 0.118, p.glassTop);
  const [foot, d1, back2, back3] = p.dlo.map((u) => hull.xAt(u)) as [number, number, number, number];
  const d0 = Math.min(foot, cowl - 0.16);
  // A hatchback's broad last pillar leans forward, its window ends above the
  // rear wheel.
  const broad = layout.shape.style === "hatchback" && layout.shape.lastPillar > 0.4;
  const tall = layout.shape.taillight.height > layout.shape.taillight.width;
  const last = tall ? at.rear + 0.3 : -99;
  const d2 = broad ? rearAxle - 0.05 : Math.max(last, back2);
  const d3 = broad ? rearAxle + 0.09 : Math.max(last, back3);
  // How far a point lies behind the plane of the windscreen.
  const lean = Math.hypot(1, s.screen(0) - s.screen(1));
  const behind = (x: number, y: number, z: number) => (s.screen(x + s.screenSweep(z)) - y) / lean;
  const sideView = (points: C[], radius: number) => {
    const d = distanceTo(outline(points, radius));
    // Only the side itself, not the windscreen sweeping back beside it.
    return (x: number, y: number, z: number) => smax(Math.max(d(x, y), 0.3 - z, s.side(x, y) - 0.085 - z), 0.034 - behind(x, y, z), 0.02);
  };
  const along = (from: number, to: number, f: (x: number) => number, n: number): C[] => Array.from({ length: n + 1 }, (_, i): C => {
    const x = from + ((to - from) * i) / n;
    return [x, f(x), 0.02];
  });
  // The rear edge of the glass bends forward at its foot (BMW).
  const kink = p.kink * hull.length;
  const windows = (inset: number, from = d2, to = d0, fromTop = d3, toTop = d1): C[] => [
    ...along(from + kink + inset, to - inset * 2.4, (x) => belt(x) + 0.004 + inset, 8).map((q, i, l): C => (i === 0 || i === l.length - 1 ? [q[0], q[1], i ? 0.012 : 0.05] : q)),
    ...along(toTop - inset * 1.5, fromTop + inset, (x) => glassTop(x) - inset, 8).map((q, i, l): C => (i === 0 ? [q[0], q[1], 0.09] : i === l.length - 1 ? [q[0], q[1], 0.06] : q)),
    ...(kink > 0 ? [[from + (fromTop - from) * 0.3 + inset, belt(from) + (glassTop(fromTop) - belt(from)) * 0.3, 0.05] as C] : []),
  ];
  cut(skin, { g: sideView(windows(-0.013), 0.03), from: [P.Body], to: P.Trim });

  const seams = p.seams;
  const doorTop = (x: number) => glassTop(x) + 0.05;
  const doorFoot = sill + 0.075;
  if (seams.length >= 2) {
    const [a, b, c] = seams.map((q) => q.x);
    // The front edge of the front door leans with the screen above the
    // window line; the seam between the doors stands almost upright.
    const front: C[] = [
      [b!, doorFoot, 0.035], [a! - 0.03, doorFoot, 0.07], [a!, doorFoot + 0.2, 0.2], [a! + 0.005, belt(a!) - 0.12, 0.1], [d0 + 0.035, belt(d0) + 0.0, 0.05],
      ...along(d1 + 0.03, b! - 0.0, doorTop, 6).map((q, i): C => (i === 0 ? [q[0], q[1], 0.12] : i === 6 ? [q[0], q[1], 0.02] : q)),
      [b!, belt(b!), 0.3], [b! + 0.012, 0.6, 0.4],
    ];
    cut(skin, { g: sideView(front, 0.04), from: [P.Body], to: P.DoorFront, gap: J });
    cut(skin, { g: (x) => x - b!, from: [P.Trim], to: P.TrimRear, gap: J });
    if (c !== undefined) {
      // The rear door goes round the wheel opening. One that slides, and that
      // of a pickup, end straight.
      const hug = arch + 0.075;
      const round: C[] = [];
      for (let i = 0; i <= 8; i++) {
        const q = 0.12 + (i / 8) * 0.86;
        const x = rearAxle + Math.cos(q) * hug;
        const y = R + Math.sin(q) * hug;
        if (y > doorFoot + 0.05) round.push([x, y, 0.03]);
      }
      const end = own.sliding ? c : d3 + 0.01;
      const corner: C = [d2 - 0.035, belt(d2), 0.08];
      const edge: C[] = own.sliding
        ? [[c - 0.012, 0.6, 0.4], [c, doorFoot, 0.05]]
        : s.cab
          ? [corner, [d2 - 0.04, doorFoot, 0.05]]
          : [corner, [Math.min(c, d2 + 0.12), belt(c) - 0.16, 0.12], ...round.reverse(), [rearAxle + hug * 1.0, doorFoot, 0.05]];
      const rear: C[] = [
        [b!, doorFoot, 0.035], [b! + 0.012, 0.6, 0.4], [b!, belt(b!), 0.3],
        ...along(b!, end, doorTop, 6).map((q, i): C => (i === 0 ? [q[0], q[1], 0.02] : i === 6 ? [q[0], q[1], 0.09] : q)),
        ...edge,
      ];
      cut(skin, { g: sideView(rear.reverse(), 0.04), from: [P.Body], to: P.DoorRear, gap: J });
      if (own.sliding) {
        // The rail the door slides back in, right under the light line. It ends before the tail lamp: between the two there would be only a thread of paint.
        cut(skin, { g: (x) => x - c, from: [P.TrimRear], to: P.TrimLast, gap: J });
        const rail = (x: number) => s.light(x) - 0.012;
        cut(skin, { g: (x, y, z) => Math.max(Math.abs(y - rail(x)) - 0.007, x - c + 0.012, at.rear + 0.39 - x, hull.width / 2 - 0.3 - z), from: [P.Body], to: P.Rail });
      }
    }
  }
  // The panes, split by the pillars between the doors.
  const panes = distanceTo(outline(windows(0.009, d2, d0 - 0.1), 0.03));
  const pillars = p.pillars.map((u, i) => [hull.xAt(u), Math.max(0.028, ((p.pillarWidths[i] ?? 0.02) * hull.length) / 2)] as const);
  const pane: Field = (x, y, z) => {
    let d = smax(Math.max(panes(x, y), 0.3 - z, s.side(x, y) - 0.085 - z), 0.056 - behind(x, y, z), 0.03);
    for (const [px, w] of pillars) d = smax(d, w - Math.abs(x - px), 0.02);
    return d;
  };
  cut(skin, { g: pane, from: [P.Trim, P.TrimRear, P.TrimLast], to: P.SideGlass });
  through.push(pane);

  // --- Windscreen, bonnet, roof ------------------------------------------------------
  // The glass ends a pillar's width before the side.
  const half = hull.width / 2;
  const pillarA = (() => {
    const inset = (x: number, y: number, w: number) => s.side(x, y) - w;
    const up = at.roofFrontY - 0.1;
    const low = belt(cowl - 0.1) + 0.03;
    const z0 = inset(at.roofFront - 0.02, up, 0.066);
    const z1 = inset(cowl - 0.12, low, 0.115);
    return stroke([[at.roofFront - 0.1, z0 - 0.006], [at.roofFront, z0], [cowl, z1], [cowl + 0.1, z1 + 0.01]], 0.3);
  })();
  const run = cowl - at.roofFront;
  const rise = at.roofFrontY - s.screen(cowl);
  const slope = Math.hypot(run, rise);
  const screen = (inset: number) => (x: number, y: number, z: number) => {
    const sx = x + s.screenSweep(z);
    // Measured up the glass, so an upright windscreen gets the same edges.
    const t = ((cowl - sx) * run + (y - s.screen(cowl)) * rise) / slope;
    const a = (0.014 - t) * 0.45 + inset * 1.2;
    const b = (t - slope + 0.063) * 0.8 + inset;
    return Math.max(smax(smax(a, b, 0.05), z - pillarA(x) + inset, 0.1), hull.belt - 0.06 - y);
  };
  cut(skin, { g: screen(0), from: [P.Body], to: P.ScreenEdge, gap: J * 0.7 });
  cut(skin, { g: screen(0.028), from: [P.ScreenEdge], to: P.Screen });
  through.push(screen(0.03));
  const noseLine = (z: number) => at.front - 0.105 - s.noseSweep(z) * 1.15;
  const bonnetSide = stroke([[cowl - 0.2, half - 0.165], [cowl, half - 0.165], [Math.min(frontAxle, at.front - 0.5), half - 0.155], [at.front - 0.35, half - 0.2], [at.front, half - 0.4]], 0.4);
  cut(skin, {
    g: (x, y, z) => {
      const back = x + s.screenSweep(z) * 0.95 - (cowl + 0.035);
      return Math.max(smax(smax(-back, x - noseLine(z), 0.03), z - bonnetSide(x), 0.07), at.noseTop - 0.12 - y);
    },
    from: [P.Body], to: P.Bonnet, gap: J,
  });

  // --- Rear ----------------------------------------------------------------------------
  const { tailTop, roofRearY, noseTop } = at;
  const gateFoot = sill + (tailTop - sill) * 0.575;
  const rearView = (points: C[], radius: number) => {
    // Points as (z, y), mirrored so the outline closes over the middle.
    const left = points.map(([z, y, r]): C => (r === undefined ? [-z, y] : [-z, y, r])).reverse();
    const d = distanceTo(outline([...points, ...left], radius));
    return (y: number, z: number) => d(z, y);
  };
  // Half the width of the body near its rear end at a height.
  const wide = (y: number) => Math.min(s.side(at.rear + 0.4, y), half - 0.02);
  const back = (inset: number, low: number, high: number) => rearView([[wide(low + 0.05) - 0.17 - inset, low + inset, 0.07], [wide(high) - 0.13 - inset, high - inset * 0.6, 0.06]], 0.05);
  if (s.gate) {
    const mid = tailTop - 0.1;
    const boxy = layout.shape.style === "van" || layout.shape.style === "suv" ? 0.05 : 0;
    const gate = rearView([
      [half - 0.36 + boxy, gateFoot, 0.06], [half - 0.325 + boxy, gateFoot + 0.13, 0.1], [wide(mid) - 0.17 + boxy, mid, 0.12],
      [wide(tailTop + 0.06) - 0.12, tailTop + 0.03, 0.2], [wide(roofRearY - 0.08) - 0.055, roofRearY - 0.05, 0.1], [wide(roofRearY - 0.08) - 0.06, roofRearY + 0.2, 0.02],
    ], 0.05);
    const gateHead = at.roofRear + 0.045;
    cut(skin, { g: (x, y, z) => smax(gate(y, z), x - gateHead + 0.2 * z * z, 0.05), from: [P.Body], to: P.Gate, gap: J });
    const b0 = back(0, tailTop + 0.012, roofRearY - 0.078);
    const b1 = back(0.024, tailTop + 0.012, roofRearY - 0.078);
    cut(skin, { g: (x, y, z) => Math.max(b0(y, z), x - rearAxle), from: [P.Gate], to: P.RearEdge, gap: J * 0.6 });
    const pane: Field = (x, y, z) => Math.max(b1(y, z), x - rearAxle);
    cut(skin, { g: pane, from: [P.RearEdge], to: P.RearGlass });
    through.push(pane);
  } else if (s.cab) {
    const b0 = back(0, belt(at.rear) + 0.05, roofRearY - 0.09);
    const b1 = back(0.024, belt(at.rear) + 0.05, roofRearY - 0.09);
    cut(skin, { g: (x, y, z) => Math.max(b0(y, z), x - at.rear - 0.25), from: [P.Body], to: P.RearEdge, gap: J * 0.6 });
    const pane: Field = (x, y, z) => Math.max(b1(y, z), x - at.rear - 0.25);
    cut(skin, { g: pane, from: [P.RearEdge], to: P.RearGlass });
    through.push(pane);
  } else {
    // The boot lid: down the rear face and forward to the rear window.
    const lid = rearView([[half - 0.36, gateFoot, 0.06], [half - 0.33, gateFoot + 0.13, 0.1], [half - 0.225, tailTop - 0.02, 0.06], [half - 0.225, tailTop + 0.5, 0.02]], 0.05);
    const lidEnd = s.paneFoot - 0.012;
    cut(skin, { g: (x, y, z) => smax(lid(y, z), x - lidEnd - 0.1 * z * z, 0.05), from: [P.Body], to: P.Gate, gap: J });
    const glass = (inset: number): Field => (x, y, z) => smax(smax(s.paneFoot + 0.035 + inset - x, x - at.roofRear + 0.035 + inset, 0.05), Math.max(z - (s.side(x, y) - 0.1 - inset), tailTop - y), 0.08);
    cut(skin, { g: glass(0), from: [P.Body], to: P.RearEdge, gap: J * 0.6 });
    cut(skin, { g: glass(0.024), from: [P.RearEdge], to: P.RearGlass });
    through.push(glass(0.026));
  }
  // A top of cloth reaches down to the side windows and the trunk. Only the frame of the windshield is metal.
  if (own.softTop) {
    const top: Field = (x, y, z) => smax(smax(x - at.roofFront + 0.03 + s.screenSweep(z), belt(x) + 0.02 - y, 0.03), s.paneFoot + 0.004 - x, 0.03);
    cut(skin, { g: top, from: [P.Body, P.DoorFront, P.DoorRear], to: P.Roof, gap: 0.0016 });
  }
  // The roof between its two seams.
  const roofY = (x: number) => roof(x) - 0.12;
  if (!own.softTop) cut(skin, { g: (x, y, z) => Math.max(z - (s.side(x, roofY(x)) - 0.07), hull.belt + 0.15 - y), from: [P.Body], to: P.Roof, gap: 0.0016 });

  // --- Lamps and openings ------------------------------------------------------------------
  const face = faceOf(layout, s, "front");
  const stern = faceOf(layout, s, "rear");
  if (face.lamp) {
    cut(skin, { g: face.lamp.g, from: [P.Body, P.Bonnet], to: P.HeadLamp, gap: J });
  }
  for (const o of face.grille) cut(skin, { g: o.g, from: [P.Body, P.Bonnet], to: P.Grille, gap: J });
  for (const o of face.intake) cut(skin, { g: o.g, from: [P.Body], to: P.Intake, gap: J * 0.6 });
  // Tail lamps, cut by the seam of the tailgate.
  if (stern.lamp) {
    cut(skin, { g: stern.lamp.g, from: [P.Body], to: P.TailLamp, gap: J * 0.7 });
    cut(skin, { g: stern.lamp.g, from: [P.Gate], to: P.TailLampInner, gap: J * 0.7 });
  }

  // Bumpers: from the wheel openings to the lamps.
  const under = face.lamp ? face.lamp.top - face.lamp.height * 0.85 : noseTop - 0.1;
  const seamF = stroke([[frontAxle, R + arch * 0.86], [frontAxle + arch * 0.9, R + arch * 0.72], [Math.max(at.front - 0.3, frontAxle + arch), Math.max(under, R + arch * 0.72)], [Math.max(at.front, frontAxle + arch + 0.1), under - 0.012]], 0.1);
  // A nose over a single wheel is one piece down to the sill.
  if (layout.arches.front.length) cut(skin, { g: (x, y) => Math.max(y - seamF(x), frontAxle + 0.1 - x), from: [P.Body], to: P.BumperFront, gap: J });
  if (!s.cab) cut(skin, { g: (x, y) => Math.max(y - (gateFoot + 0.055 * step01(at.rear + 0.1, at.rear + 0.4, x)), x - rearAxle + 0.1), from: [P.Body], to: P.BumperRear, gap: J });
  // Plastic: the black foot of the bumpers and sills, the rear one higher,
  // and on a tall car the band along the side and round the wheels.
  const valance = own.valance ?? 0;
  const painted = [P.Body, P.DoorFront, P.DoorRear, P.BumperFront, P.BumperRear];
  const { cladding } = s;
  if (cladding) cut(skin, { g: (x, y) => cladding(x, y), from: painted, to: P.Plastic });
  if (valance > 0) {
    const foot = stroke([[0, sill + valance], [half - 0.42, sill + valance], [half - 0.3, sill + valance - 0.03], [half - 0.16, sill + 0.05], [half + 0.2, sill + 0.03]], 0.06);
    cut(skin, { g: (x, y, z) => Math.max(y - foot(z), x - at.rear - 0.36), from: [P.Body, P.BumperRear], to: P.Plastic });
  }
  cut(skin, { g: (x, y) => y - (sill + 0.034 + (s.cab ? 0 : 0.05) * step01(at.rear + 0.4, at.rear + 0.1, x)), from: [P.Body, P.BumperFront, P.BumperRear], to: P.Sill });

  besideLine(skin, s.light, hull.width / 2 - 0.3);

  // The plastic lies on the paint, not in it: a step in the field itself
  // would be thinner than a cell and leave a ragged edge.
  raise(skin, P.Plastic, 0.007);

  // The inner skin goes round the headlight as well, or one would look past
  // the reflectors at the suspension.
  const inside: Field = (x, y, z) => {
    const f = s.f(x, y, z);
    const lamp = face.lamp ? Math.max(face.lamp.g(x, y, z) - 0.02, -0.13 - f) : 1;
    return Math.max(f + 0.02, -lamp);
  };
  const deep = meshField(inside, { min: [hull.rear - 0.08, 0.06, 0], max: [hull.front + 0.08, hull.height + 0.08, hull.width / 2 + 0.08] }, 0.03);
  for (const g of [(_x: number, y: number) => y - (sill + 0.03), ...through]) cut(deep, { g, from: [P.Body], to: P.Hole });
  return { panels: collect(skin, own.softTop ?? false), inner: panel(deep, [P.Body], 0)!, partitions: (top) => partitions(layout, s, top), surface: s };
}

function partitions({ arches, wheel }: BodyInput, s: CarSurface, top: (x: number, z: number) => number): ReturnType<BodyModel["partitions"]> {
  const [position, normal, index]: [number[], number[], number[]] = [[], [], []];
  const step = 0.03;
  const [floor, wall] = [s.sill + 0.105, s.cowl + 0.015];
  const near = [-3, -2, -1, 0, 1, 2, 3].map((i) => (i * step) / 3);
  const over = (x: number, z: number) => Math.max(floor, ...near.flatMap((dx) => near.map((dz) => top(x + dx, z + dz) + 0.012)));
  // In a short car the wall stands between the front wheels. There it goes a little into the lining of their openings.
  const opening = (x: number, y: number, z: number) =>
    arches.front.some((wx) => z > Math.max(s.wellFrom(wx), 0.42) + 0.02 && (y > wheel ? Math.hypot(x - wx, y - wheel) : Math.abs(x - wx)) < s.arch - 0.02);
  // Row by row from the middle of the car to where the room ends.
  const sheet = (rows: ((z: number) => [number, number, number])[], across: number, [nx, ny]: [number, number], free = (..._: [number, number, number]) => true) => {
    const first = position.length / 3;
    rows.forEach((at, row) => {
      let end = 0;
      for (let next = at(0.005); s.f(...next) < -0.008 && free(...next); next = at(end + 0.005)) end += 0.005;
      for (let i = 0; i <= across; i++) {
        position.push(...at((end * i) / across));
        normal.push(nx, ny, 0);
        const corner = first + row * (across + 1) + i;
        if (row > 0 && i > 0) index.push(corner - 1, corner - across - 1, corner, corner - 1, corner - across - 2, corner - across - 1);
      }
    });
  };
  const upTo = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) + 1 }, (_, i) => Math.min(from + i * step, to));
  sheet(upTo(s.at.rear + 0.02, wall, step).map((x) => (z) => [x, over(x, z), z]), 32, [0, 1]);
  sheet(upTo(floor, s.hood(wall) - 0.01, 0.012).map((y) => (z) => [wall - s.screenSweep(z), y, z]), 12, [-1, 0], (...at) => !opening(...at));
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint32Array.from(index) };
}

// A normal is measured over 2 mm to each side. Right beside the light line
// that would reach across it and leave nicks in what the paint mirrors, so
// there it is measured a little further away.
function besideLine(skin: Skin, line: Curve, from: number): void {
  const { pos, root } = skin;
  const reach = 0.004;
  for (let v = 0; v < skin.vertices; v++) {
    const off = pos[3 * v + 1]! - line(pos[3 * v]!);
    // On the line each side already has its own.
    if (Math.abs(off) >= reach || pos[3 * v + 2]! < from || root.has(v)) continue;
    skin.normalAt(v, 0, Math.sign(off) * (reach - Math.abs(off)));
  }
}

// Moves the vertices of one label outwards, except those it shares.
function raise({ pos, nor, tri, label }: Skin, own: number, by: number): void {
  const mine = new Set<number>();
  for (let t = 0; t < label.length; t++) if (label[t] === own) for (let e = 0; e < 3; e++) mine.add(tri[3 * t + e]!);
  for (let t = 0; t < label.length; t++) if (label[t] !== own) for (let e = 0; e < 3; e++) mine.delete(tri[3 * t + e]!);
  for (const v of mine) for (let axis = 0; axis < 3; axis++) pos[3 * v + axis]! += nor[3 * v + axis]! * by;
}

function collect(skin: Skin, softTop: boolean): BodyPanel[] {
  const out: BodyPanel[] = [];
  const add = (labels: number[], finish: Finish, flange: number) => {
    const q = panel(skin, labels, flange);
    if (q) out.push({ ...q, finish });
  };
  add([P.Body], "paint", 0.012);
  for (const l of [P.Bonnet, P.DoorFront, P.DoorRear, P.Gate, P.BumperFront, P.BumperRear]) add([l], "paint", 0.012);
  add([P.Roof], softTop ? "fabric" : "paint", 0.012);
  for (const l of [P.Screen, P.RearGlass, P.SideGlass]) add([l], "glass", 0);
  for (const l of [P.ScreenEdge, P.RearEdge, P.Trim, P.TrimRear, P.TrimLast, P.Rail]) add([l], "trim", 0.008);
  for (const l of [P.Plastic, P.Sill]) add([l], "plastic", 0.012);
  add([P.HeadLamp], "lamp", 0.01);
  for (const l of [P.TailLamp, P.TailLampInner]) add([l], "taillamp", 0.01);
  for (const l of [P.Grille, P.Intake]) add([l], "opening", 0.0);
  return out;
}
