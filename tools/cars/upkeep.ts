import type { Vec3 } from '@caruspex/xray/layout';
import { F, type Kit, type P2 } from '@caruspex/xray/parts/kit';
import type { Part } from '../../src/core/parts.ts';
import { FINISH } from '../../src/web/stage/model.ts';
import { plug } from './extras.ts';
import { lines, type End } from './lines.ts';
import { boxOf } from './mesh.ts';
import { nearest, NONE, plus, unit, UP, type Site } from './site.ts';

/**
 * What people look after at home and Caruspex leaves out: where oil, brake and
 * washer fluid go in, the filter for the air in the cabin and the compressor
 * of the air conditioning. Every one stands on +y with its foot at the origin.
 */

const BLUE = FINISH.blue as never;

/** A cap to turn by hand. */
function knob(k: Kit, r: number, high: number) {
  k.finish(F.Black).turn([[0, 0], [0, r], [high * 0.8, r], [high, r * 0.88], [high, 0]], 'y');
  k.round(16, 'y', () => k.with([r, high * 0.42, 0], () => k.box(0.004, high * 0.7, r * 0.17, 0.001)));
  k.with([0, high, 0], () => k.box(r * 1.5, 0.014, r * 0.36, 0.004));
}

/** Lines on top of a cap that say what goes in. -x is up for someone in front of the car. */
function drawn(k: Kit, high: number, lines: P2[][]) {
  k.finish(F.Light);
  for (const points of lines) k.tube(points.map(([x, z]): Vec3 => [x, high, z]), 0.0013, 0.003);
}

/** Where the oil goes in: a collar that goes `deep` into the cover of the valves and a cap with an oil can on it. */
const filler = (deep: number) => (k: Kit) => {
  k.finish(F.Alu).turn([[-deep, 0], [-deep, 0.036], [-0.004, 0.0335], [0.006, 0.0335], [0.008, 0.032], [0.008, 0]], 'y');
  k.finish(F.Black).turn([[0.007, 0], [0.007, 0.0355], [0.011, 0.037], [0.014, 0.0365], [0.015, 0.0315], [0.027, 0.0305], [0.031, 0.0275], [0.031, 0.024], [0.0295, 0.023], [0.0295, 0]], 'y');
  k.round(14, 'y', () => k.with([0.0312, 0.0205, 0], () => k.cyl(0.0032, 0.0115, 'y')));
  drawn(k, 0.0297, [
    [[0.008, -0.009], [0.008, 0.005], [-0.002, 0.008], [-0.002, -0.009], [0.008, -0.009]],
    [[0.003, 0.0065], [-0.007, 0.0155], [-0.0045, 0.0175]],
    [[-0.002, -0.001], [-0.007, -0.001], [-0.007, -0.0145], [0.003, -0.0145], [0.003, -0.009]],
  ]);
};

/** What one pulls the dipstick out by. Red, because amber says that something needs a look. */
function loop(k: Kit) {
  k.finish(F.Red).turn([[-0.006, 0], [-0.006, 0.0085], [0.004, 0.0085], [0.006, 0.0066], [0.024, 0.0058], [0.024, 0]], 'y');
  k.with([0, 0.038, 0], () => k.torus(0.0165, 0.0048, 'z'));
}

/** Makes the push of a foot stronger: two shells of steel on the bulkhead, the engine in front of them. */
function booster(k: Kit) {
  k.finish(F.Black).turn([[0, 0], [0, 0.05], [0.008, 0.056], [0.02, 0.09], [0.034, 0.1], [0.044, 0.101], [0.044, 0.107], [0.053, 0.107], [0.053, 0.099], [0.066, 0.092], [0.08, 0.063], [0.086, 0.042], [0.094, 0.04], [0.094, 0]], 'y');
  k.with([-0.045, 0.074, 0.045], () => k.cyl(0.011, 0.03, 'y'));
}

/** The cylinder before it, and the tank on top. Here +z is up. */
function brakes(k: Kit) {
  k.finish(F.Alu).with([0, 0.099, 0], () => k.box(0.078, 0.011, 0.044, 0.004));
  for (const x of [-0.028, 0.028]) k.finish(F.Steel).with([x, 0.104, 0], () => k.bolt(0.0085));
  k.finish(F.Alu).turn([[0.094, 0], [0.094, 0.0195], [0.198, 0.0195], [0.203, 0.017], [0.226, 0.017], [0.23, 0.013], [0.23, 0]], 'y');
  for (const y of [0.132, 0.19]) {
    k.finish(F.Black).with([0, y, 0.023], () => k.cyl(0.0125, 0.018, 'z'));
    k.finish(F.Brass).with([0.022, y, -0.002], () => k.cyl(0.0075, 0.018));
  }
  k.finish(F.Light).with([0, 0.161, 0.056], () => k.box(0.066, 0.13, 0.05, 0.013));
  k.with([0, 0.161, 0.057], () => k.box(0.073, 0.137, 0.006, 0.0025));
  // How full it may be and has to be.
  k.finish(F.Black);
  for (const z of [0.043, 0.07]) k.with([0.033, 0.13, z], () => k.box(0.0016, 0.026, 0.0024, 0));
  k.finish(F.Light).with([0, 0.183, 0.083], () => k.cyl(0.022, 0.012, 'z'));
  k.with([0, 0.183, 0.087], () => knob(k, 0.028, 0.017), [Math.PI / 2, 0, 0]);
  k.with([-0.03, 0.135, 0.052], () => plug(k, 0.9), [0, Math.PI, 0.2]);
}

/** The tank low in the corner of the car, its neck up to where one can reach it, and the cap with a windshield on it. */
const washer = (spout: Vec3) => (k: Kit) => {
  // The fluid shows through the lower half.
  k.finish(F.Own).with([0, 0.075, 0], () => k.box(0.17, 0.15, 0.15, 0.028));
  k.finish(F.Light).with([0, 0.195, 0], () => k.box(0.17, 0.13, 0.15, 0.028));
  k.with([0, 0.142, 0], () => k.box(0.178, 0.02, 0.158, 0.008));
  k.with([-0.02, 0.255, -0.02], () => k.turn([[0, 0.05], [0.012, 0.045], [0.026, 0.028], [0.034, 0.0255]], 'y'));
  k.finish(F.Black).tube([[-0.02, 0.275, -0.02], [-0.02, 0.32, -0.02], plus(spout, [0, -0.09, 0]), plus(spout, [0, -0.008, 0])], 0.0185, 0.07);
  k.with([-0.02, 0.289, -0.02], () => k.cyl(0.0225, 0.012, 'y'));
  k.with([0.05, 0.035, 0.078], () => k.cyl(0.018, 0.06, 'y'));
  k.with([0.044, 0.066, 0.08], () => plug(k, 1), [0, Math.PI, 0.35]);
  k.with(spout, () => {
    k.finish(BLUE).turn([[-0.012, 0.02], [-0.012, 0.029], [0.006, 0.031], [0.011, 0.028], [0.011, 0]], 'y');
    k.with([0.034, 0.002, 0], () => k.box(0.018, 0.007, 0.02, 0.002));
    drawn(k, 0.0112, [
      [[0.009, -0.016], [0.009, 0.016], [-0.01, 0.0115], [-0.0125, 0], [-0.01, -0.0115], [0.009, -0.016]],
      [[0.014, 0], [-0.002, 0]],
      ...[-1, 1].map((s): P2[] => [[-0.001, 0], [-0.006, s * 0.003], [-0.004, s * 0.008], [0.002, s * 0.009]]),
    ]);
  }, [0, 0, 0.12]);
};

/** The filter lies on the housing of the fan, right behind the glove box. */
function cabin(k: Kit) {
  k.finish(F.Black).with([0, 0.035, 0], () => k.box(0.215, 0.07, 0.25, 0.012));
  k.with([0, -0.045, 0], () => k.cyl(0.092, 0.1, 'y'));
  k.with([0, -0.045, 0.1], () => k.box(0.12, 0.085, 0.16, 0.012));
  k.with([0, -0.108, 0], () => k.cyl(0.05, 0.03, 'y', 0.056));
  // Its frame, a little out of the housing so one finds it.
  for (const x of [-0.105, 0.105]) k.with([x, 0.078, 0], () => k.box(0.012, 0.03, 0.236, 0.003));
  for (const z of [-0.112, 0.112]) k.with([0, 0.078, z], () => k.box(0.2, 0.03, 0.012, 0.003));
  const [wide, long, low, high, n] = [0.216, 0.2, 0.066, 0.091, 10];
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < 2 * n; i++) {
    const [from, to] = [i, i + 1].map((j) => (long * j) / (2 * n) - long / 2) as [number, number];
    const [y0, y1] = i % 2 ? [high, low] : [low, high];
    const at = position.length / 3;
    position.push(from, y0, -wide / 2, from, y0, wide / 2, to, y1, -wide / 2, to, y1, wide / 2);
    index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  }
  k.finish(F.Light).mesh(position, [], index);
}

/** How far the wheel of the compressor reaches. */
const WHEEL = 0.054;

/** What it hangs on the block by: how far along it, turned up by how much, and how long. */
type Arm = { along: number; turn: number; long: number };

/** Its wheel in the middle of the belt and the rest behind it. Here +z is up and the engine is at -x. */
const compressor = (held: Arm[]) => (k: Kit) => {
  const grooves = Array.from({ length: 5 }, (_, i): P2[] => [[-0.0095 + i * 0.0038, WHEEL], [-0.0076 + i * 0.0038, WHEEL - 0.0025]]).flat();
  k.finish(F.Iron).turn([[-0.0125, 0.03], [-0.0125, WHEEL + 0.001], [-0.0105, WHEEL + 0.001], ...grooves, [0.0095, WHEEL], [0.0105, WHEEL + 0.001], [0.0125, WHEEL + 0.001], [0.0125, 0.046], [0.006, 0.044], [0.006, 0.03]], 'y');
  // The clutch that lets go when nobody wants cold air.
  k.finish(F.Steel).turn([[0.002, 0], [0.002, 0.0425], [0.0115, 0.0425], [0.0135, 0.04], [0.0135, 0.018], [0.019, 0.016], [0.019, 0]], 'y');
  k.round(3, 'y', () => k.with([0.03, 0.0135, 0], () => {
    k.box(0.022, 0.004, 0.013, 0.0015);
    k.finish(F.Black).with([0.004, 0.002, 0], () => k.cyl(0.0035, 0.003, 'y'));
    k.finish(F.Steel);
  }));
  k.with([0, 0.019, 0], () => k.bolt(0.008));
  k.finish(F.Alu).turn([[-0.176, 0], [-0.176, 0.042], [-0.171, 0.049], [-0.138, 0.051], [-0.138, 0.0555], [-0.13, 0.0555], [-0.13, 0.052], [-0.058, 0.052], [-0.058, 0.0555], [-0.05, 0.0555], [-0.05, 0.051], [-0.033, 0.047], [-0.022, 0.034], [-0.013, 0.033], [-0.013, 0]], 'y');
  k.round(6, 'y', () => k.with([0.0525, -0.094, 0], () => k.cyl(0.0048, 0.074, 'y')), 0.5);
  arms(k, held);
  ports(k);
  k.finish(F.Black).with([0.012, -0.046, 0.05], () => k.box(0.026, 0.034, 0.014, 0.003));
  k.with([0.012, -0.036, 0.0625], () => plug(k, 0.9), [0, 0, -Math.PI / 2]);
};

function arms(k: Kit, held: Arm[]) {
  for (const { along, turn, long } of held) k.with([0, along, 0], () => {
    k.finish(F.Alu).with([-long / 2, 0, 0], () => k.box(long, 0.02, 0.042, 0.005));
    for (const z of [-0.0175, 0.0175]) k.with([-0.03 - long / 2, 0, z], () => k.box(long - 0.06, 0.028, 0.007, 0.002));
    k.finish(F.Steel).with([-0.063, 0.01, 0], () => k.bolt(0.0085));
  }, [0, turn, 0]);
}

/** Where both hoses start. */
const PORTS: [Vec3, Vec3] = [[0.013, -0.15, 0.09], [-0.013, -0.15, 0.09]];
function ports(k: Kit) {
  k.finish(F.Alu).with([0, -0.15, 0.056], () => k.box(0.056, 0.034, 0.026, 0.005));
  for (const [x, y] of PORTS) k.with([x, y, 0.078], () => k.cyl(0.0105, 0.026, 'z'));
}

/** Where the electric one gets its power. */
const SOCKET: Vec3 = [-0.02, 0.026, 0.066];

/** The one of a hybrid has a motor of its own, so it runs while the engine rests. */
const electric = (held: Arm[]) => (k: Kit) => {
  k.finish(F.Alu).turn([[-0.18, 0], [-0.18, 0.044], [-0.174, 0.05], [-0.13, 0.052], [-0.13, 0.057], [-0.122, 0.057], [-0.122, 0.053], [-0.02, 0.053], [-0.02, 0.057], [-0.012, 0.057], [-0.012, 0.053], [0.016, 0.05], [0.022, 0.043], [0.022, 0]], 'y');
  for (let i = 0; i < 6; i++) k.with([0, -0.106 + i * 0.015, 0], () => k.ring(0.0565, 0.05, 0.004, 'y'));
  arms(k, held);
  k.finish(F.Alu);
  k.with([0, -0.062, 0.064], () => k.box(0.094, 0.13, 0.036, 0.006));
  k.with([0, -0.062, 0.084], () => k.box(0.086, 0.122, 0.006, 0.002));
  for (const x of [-0.037, 0.037]) for (const y of [-0.115, -0.009]) k.finish(F.Steel).with([x, y, 0.0865], () => k.bolt(0.0045), [Math.PI / 2, 0, 0]);
  k.finish(F.Orange).with(plus(SOCKET, [0, -0.014, 0]), () => k.box(0.036, 0.03, 0.024, 0.004));
  k.with([0.025, 0.002, 0.064], () => plug(k, 0.9), [0, 0, Math.PI / 2]);
  ports(k);
};

/** How a belt lies around all of these points. */
function around(points: P2[]): P2[] {
  const half = (sorted: P2[]) => {
    const out: P2[] = [];
    for (const p of sorted) {
      for (; out.length > 1; out.pop()) {
        const [a, b] = [out.at(-2)!, out.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The same loop, a little smaller. */
const within = (loop: P2[], by: number): P2[] => loop.map((p, i) => {
  const [a, b] = [loop.at(i - 1)!, loop[(i + 1) % loop.length]!];
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(x, y);
  return [p[0] - (y / length) * by, p[1] + (x / length) * by];
});

const THICK = 0.0045;

const along = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const across = ([a, b, c]: Vec3, [x, y, z]: Vec3): Vec3 => [b * z - c * y, c * x - a * z, a * y - b * x];
const middleOf = ({ min, max }: { min: Vec3; max: Vec3 }) => min.map((low, axis) => (low + max[axis]!) / 2) as Vec3;

export function upkeep(site: Site): void {
  oil(site);
  fluids(site);
  air(site);
}

/** Where oil goes in and where one looks how much there is. */
function oil({ engine, add, put, of, met, on, free, lower, middle, belts, open, block, inBlock, across: lying }: Site) {
  const old = (red: boolean) => of('oil-cap').flatMap(({ position, normal, finish }) =>
    [...finish].flatMap((own, i) => ((own === FINISH.red) === red ? [{ at: [...position.subarray(3 * i, 3 * i + 3)] as Vec3, out: [...normal.subarray(3 * i, 3 * i + 3)] as Vec3 }] : [])));
  const box = (points: { at: Vec3 }[]) => boxOf({ position: Float32Array.from(points.flatMap(({ at }) => at)) });

  // Caruspex puts the cap between the coils and the cables. Beyond the coils the cover is flat again and one gets to it from above.
  const cap = old(false);
  const lid = middleOf(box(cap));
  const { center, size } = middle('engine');
  const crank = lower(plus(center, [0, -size[1] * 0.25, 0]));
  const rough = engine === 'four' || engine === 'hybrid' ? UP : unit(lying ? [lid[0] - crank[0], lid[1] - crank[1], 0] : [0, lid[1] - crank[1], lid[2] - crank[2]]);
  const lean = unit(cap.filter(({ out }) => along(out, rough) > 0.9).reduce<Vec3>((sum, { out }) => plus(sum, out), [0, 0, 0]));
  const away = unit(across(belts, lean));
  const places = Array.from({ length: 7 * 27 }, (_, i) => {
    const [aside, off] = [(i % 7) * 0.01 - 0.03, 0.075 + Math.floor(i / 7) * 0.005];
    const top = met('engine', plus(plus(lid, belts, aside - 0.05), away, off), lean);
    return top ? [{ top, aside, off, high: along(plus(top, lid, -1), lean) }] : [];
  }).flat();
  const highest = Math.max(...places.map(({ high }) => high));
  const flat = places.filter(({ high }) => high > highest - 0.0035);
  const half = (Math.min(...flat.map(({ off }) => off)) + Math.max(...flat.map(({ off }) => off))) / 2;
  const { top } = nearest(flat, ({ aside, off }) => Math.hypot(aside, off - half), ({ top }) => free(plus(top, lean, 0.012), plus(NONE, lean, 0.14), 0.039));
  // The cover falls away under it. The collar ends just below, because what is lit shows through everything else.
  const edge = Array.from({ length: 12 }, (_, i) => plus(plus(top, belts, 0.036 * Math.cos((i * Math.PI) / 6)), away, 0.036 * Math.sin((i * Math.PI) / 6)));
  const falls = Math.max(...edge.map((at) => along(plus(top, met('engine', at, lean) ?? at, -1), lean)));
  put('oil-cap', filler(Math.min(falls, 0.023) + 0.007), plus(top, lean, 0.004), lean);

  const stick = old(true);
  if (stick.length > 0) {
    const { min, max } = box(stick);
    put('oil-cap', loop, [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2], UP, lying ? 0 : Math.PI / 2);
  } else {
    // Between the pipes of the exhaust, its end a little higher than the engine.
    const ways = Array.from({ length: 21 * 4 * 4 * 5 }, (_, i) => {
      const [share, tilt, high, deep] = [0.02 + (i % 21) * 0.04, 0.02 + (Math.floor(i / 21) % 4) * 0.02, (Math.floor(i / 84) % 4) * 0.03 - 0.04, 0.3 + Math.floor(i / 336) * 0.08];
      const foot = on('engine', inBlock(share, deep, 0.5), open);
      const [x, , z] = plus(foot, open, tilt);
      return { off: Math.abs(share - 0.4) + tilt + Math.abs(high - 0.02) + Math.abs(deep - 0.46), foot, bow: plus(foot, open, 0.02), end: [x, block.max[1] + high, z] as Vec3 };
    });
    const { foot, bow, end } = nearest(ways, ({ off }) => off, ({ bow, end }) => free(bow, plus(end, bow, -1), 0.007) && free(end, [0, 0.06, 0], 0.02));
    add('oil-cap', (k) => k.finish(F.Steel).tube([foot, bow, end], 0.005, 0.04));
    put('oil-cap', loop, end, UP, lying ? 0 : Math.PI / 2);
  }
}

/** Brake fluid at the bulkhead, washer fluid in the front corner, both on the driver's side. */
function fluids({ layout, put, boxes, free, cowl, arch, hood }: Site) {
  // Over the battery, so it is in sight and everything has room under it.
  const pedals = Array.from({ length: 5 * 9 }, (_, i): Vec3 => [cowl + 0.004, boxes('battery').max[1] + 0.045 + (i % 5) * 0.015, 0.42 + (Math.floor(i / 5) - 4) * 0.015]);
  const pedal = nearest(pedals, (at) => Math.hypot(...plus(at, pedals[4 * 5]!, -1)), (at) => free(plus(at, [0.02, 0, 0]), [0.07, 0, 0], 0.112) && free(plus(at, [0.1, 0.045, 0]), [0.15, 0, 0], 0.07));
  for (const [part, build] of [[undefined, booster], ['brake-fluid', brakes]] as const) put(part, build, pedal, [1, 0, 0], -Math.PI / 2);

  const corner: Vec3 = [layout.frontAxle + arch + 0.11, layout.hull.profile.clearance + 0.17, 0.6];
  const spout: Vec3 = [corner[0] - 0.08, hood(corner[0] - 0.08, 0.54) - 0.06, 0.54];
  put('washer-tank', washer(plus(spout, corner, -1)), corner);
}

/** Cold air: the filter behind the glove box, the compressor at the engine and the belt that turns it. */
function air(site: Site) {
  const { engine, add, put, of, boxes, away, free, lower, middle, belts, open, across: lying } = site;
  const { center: dash } = middle('dashboard');
  put('cabin-filter', cabin, [dash[0] + 0.1, dash[1] + 0.02, -0.36]);

  const { center, size } = middle('engine');
  const crank = lower(plus(center, [0, -size[1] * 0.25, 0]));
  const band = engine === 'hybrid' ? null : boxes('belt');
  const plane = band ? (lying ? band.min[2] + band.max[2] : band.min[0] + band.max[0]) / 2 : crank[2] - 0.23;
  const start = plus(lying ? [crank[0], crank[1], plane] : [plane, crank[1], crank[2]], open, 0.25);
  // The shortest way to the block that is free.
  const hold = (at: Vec3, along: number): Arm | null => {
    const from = plus(at, belts, along);
    const arms = Array.from({ length: 17 }, (_, i): Arm & { way: Vec3 } => {
      const turn = ((i - 8) * Math.PI) / 18;
      const way = plus(plus(NONE, open, -Math.cos(turn)), UP, Math.sin(turn));
      return { along, turn, way, long: away('engine', from, way, 0.2) + 0.006 };
    }).filter(({ long }) => long < 0.2).sort((a, b) => a.long - b.long);
    // It may touch the block a little before its end, where that is slanted, but nothing else on the way.
    return arms.find(({ way, long }) => {
      const foot = plus(from, way, 0.062);
      return (long < 0.1 || free(foot, plus(NONE, way, long - 0.095), 0.026)) && free(foot, plus(NONE, way, Math.max(0.01, long - 0.062)), 0.026, ['engine']);
    }) ?? null;
  };
  const flat = lying ? 0 : 2;
  const points = of('belt').flatMap(({ position }) => Array.from({ length: position.length / 3 }, (_, i): P2 => [position[3 * i + flat]!, position[3 * i + 1]!]));
  /** The belt with one more wheel to turn. */
  const loopOf = (at: Vec3) => around([...points, ...Array.from({ length: 48 }, (_, i): P2 => [at[flat] + Math.cos((i * Math.PI) / 24) * (WHEEL + THICK), at[1] + Math.sin((i * Math.PI) / 24) * (WHEEL + THICK)])]);
  const inPlane = ([a, y]: P2): Vec3 => (lying ? [a, y, plane] : [plane, y, a]);
  /** Whether it gets from that wheel to its neighbors. */
  const runs = (at: Vec3) => loopOf(at).every((p, i, belt) => {
    const q = belt[(i + 1) % belt.length]!;
    const way = plus(inPlane(q), inPlane(p), -1);
    const here = [p, q].some(([a, y]) => Math.hypot(a - at[flat], y - at[1]) < WHEEL + THICK + 0.001);
    return !here || Math.hypot(...way) < 0.03 || free(inPlane(p), way, 0.012, ['engine', 'alternator']);
  });
  // In front of the block and near the crankshaft, wherever the hoses leave room for it.
  const places = Array.from({ length: 27 * 20 }, (_, i) => {
    const [up, out] = [((i % 27) - 12) * 0.008, Math.floor(i / 27) * 0.008];
    return { far: Math.hypot(up, out), at: plus(plus(start, UP, up), open, out) };
  });
  const holds = band ? [-0.06, -0.12] : [-0.032, -0.15];
  const { at: place } = nearest(places, ({ far }) => far, ({ at }) => {
    /** From there along it, up and out, as far as `way` goes. */
    const clear = (along: number, up: number, out: number, way: Vec3, r: number) => free(plus(plus(plus(at, belts, along), UP, up), open, out), way, r);
    return clear(0.024, 0, 0, plus(NONE, belts, -0.204), 0.061)
      && clear(-0.15, 0.05, 0, [0, 0.1, 0], 0.03)
      && (band ? clear(-0.035, 0.066, 0, plus(NONE, belts, -0.08), 0.02) : [-0.028, 0.028].every((out) => clear(0.085, 0.062, out, plus(NONE, belts, -0.215), 0.033)))
      && holds.every((along) => hold(at, along))
      && (!band || runs(at));
  });
  const held = holds.map((along) => hold(place, along)!);
  put('ac-compressor', (band ? compressor : electric)(held), place, belts, lying ? 0 : -Math.PI / 2);
  if (band) {
    const belt = loopOf(place);
    add('belt', (k) => k.finish(F.Rubber).with(lying ? [0, 0, plane] : [plane, 0, 0], () => k.plate(belt, 0.019, lying ? 'z' : 'x', 0.0006, [within(belt, THICK)])));
  }
  /** A point of the compressor in the car. */
  const at = ([x, y, z]: Vec3) => plus(plus(plus(place, open, x), belts, y), UP, z);
  const [hot, cold] = PORTS.map((port) => ({ at: at(port), out: UP })) as [End, End];
  lines(site, hot, cold, { at: at(SOCKET), out: belts }, [dash[0] + 0.1, dash[1] - 0.03, -0.36]);
}
