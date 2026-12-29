import type { Vec3 } from '@caruspex/xray/layout';
import { F, type Kit } from '@caruspex/xray/parts/kit';
import type { Part } from '../../src/core/parts.ts';
import { facing, nearest, NONE, plus, unit, UP, type Site } from './site.ts';
import { waysIn } from './ways.ts';

/** Where a line begins, and which way it leaves. */
export interface End {
  at: Vec3;
  out: Vec3;
}

/** How far a line goes straight before it may turn. */
const STRAIGHT = 0.045;

/**
 * What the compressor of the air conditioning is connected to: `hot` leads to the condenser before the radiator,
 * from there it goes through the bulkhead to the housing at `filter`, and back to `cold`. An electric one gets its `power` from the inverter.
 */
export function lines({ engine, layout, add, put, boxes, free, there, skin, lower, middle, cowl }: Site, hot: End, cold: End, power: End, filter: Vec3): void {
  const { center, size: [thick, tall, wide] } = middle('radiator');
  const block = boxes('engine');
  const { front: nose, width, height } = layout.hull;
  // Nobody lays them over the engine or before the radiator.
  const ways = waysIn([cowl - 0.03, 0.2, -width / 2], [nose, height, width / 2], (x, y, z) => skin(x, y, Math.abs(z)), [
    { min: [block.min[0], (block.min[1] + block.max[1]) / 2, block.min[2]], max: [block.max[0], height, block.max[2]] },
    { min: [center[0], 0, -wide / 2], max: [nose, height, wide / 2] },
  ]);
  const walls = Array.from({ length: 11 * 13 }, (_, i): Vec3 => [cowl + 0.016, filter[1] + ((i % 11) - 6) * 0.016, filter[2] + (Math.floor(i / 11) - 6) * 0.016]);
  const wall = nearest(walls, (at) => Math.hypot(at[1] - filter[1], at[2] - filter[2]), (at) => free(plus(at, [0.008, 0, 0]), [0.1, 0, 0], 0.05));
  add(undefined, (k) => k.with(wall, () => fitting(k)));
  ways.fill(there());

  const line = (part: Part | undefined, a: End, b: End, r: number, hose: boolean, finish = F.Rubber) => {
    const way = ways.way(plus(a.at, a.out, STRAIGHT), plus(b.at, b.out, STRAIGHT), r);
    if (!way) throw new Error('No way for a line in this car');
    ways.fill([add(part, (k) => {
      k.finish(finish).tube([a.at, ...way, b.at], r, 0.05);
      if (hose) for (const { at, out } of [a, b]) k.finish(F.Alu).with(plus(at, out, 0.02), () => k.cyl(r + 0.0028, 0.026, 'y', undefined, 0.0015), facing(out));
    })]);
  };

  // The gas goes into the condenser on the side of the compressor. The fluid leaves through the drier, which is always on the passenger's side.
  const [across, up] = [(wide - 2 * Math.min(0.055, Math.max(0.018, wide * 0.055))) * 0.985, (tall - 0.012) * 0.94];
  const front = (high: number, side: number): Vec3 => lower([center[0] + thick * 0.41 - 0.002, center[1] + up * high, center[2] + side]);
  const into: End = hot.at[2] < 0 ? { at: front(-0.33, -across / 2 - 0.033), out: [0, 0, -1] } : { at: front(0.4, across / 2 + 0.018), out: unit([1, 0, 1]) };
  line(undefined, { at: front(0.28, -across / 2 - 0.023), out: UP }, { at: plus(wall, [0.016, THIN, 0]), out: [1, 0, 0] }, 0.0056, false, F.Alu);
  line(undefined, hot, into, 0.0088, true);
  line(undefined, { at: plus(wall, [0.016, THICK, 0]), out: [1, 0, 0] }, cold, 0.0112, true);

  // Where the battery has moved (cars.ts), its thickest cable has to find a way as well.
  if (!layout.tubes.some(({ id }) => id === 'starter-cable')) {
    const [fuses, starter] = [middle('main-fuses'), middle('starter')];
    line('wiring', { at: plus(fuses.center, [-0.05, 0, 0]), out: [-1, 0, 0] }, { at: plus(starter.center, [-0.02, -0.01, -starter.size[1] * 0.45]), out: [0, 0, -1] }, 0.0105, true);
  }

  if (engine !== 'hybrid') return;
  const { center: [x, y, z], size: [long, high, broad] } = middle('inverter-0');
  const socket = (at: Vec3, out: Vec3): End => ({ at: lower(at), out });
  const sockets = Array.from({ length: 13 }, (_, i) => (i - 6) / 6).flatMap((side) => [
    socket([x + long / 2 - 0.012, y - high * 0.16, z + side * (broad / 2 - 0.03)], [1, 0, 0]),
    socket([x + side * (long / 2 - 0.03), y - high * 0.16, z + broad / 2 - 0.012], [0, 0, 1]),
  ]);
  const { at, out } = nearest(sockets, ({ at }) => Math.hypot(...plus(at, power.at, -1)), ({ at, out }) => free(plus(at, out, 0.016), plus(NONE, out, 0.08), 0.021));
  put('hybrid-cable', outlet, at, out);
  line('hybrid-cable', power, { at: plus(at, out, 0.042), out }, 0.0062, false, F.Orange);
}

/** Where both lines leave the fitting, the thin one for the fluid and the thick one for the gas. */
const [THIN, THICK] = [-0.021, 0.02];

/** Through the bulkhead into the housing behind it. */
function fitting(k: Kit) {
  k.finish(F.Alu).with([-0.018, 0, 0], () => k.box(0.05, 0.082, 0.044, 0.005));
  k.finish(F.Black).with([-0.012, 0, 0], () => k.box(0.008, 0.106, 0.068, 0.0035));
  k.finish(F.Steel).with([0.007, 0, 0], () => k.bolt(0.005, 'x'));
  k.finish(F.Alu).with([0.012, THICK, 0], () => k.cyl(0.0125, 0.014, 'x')).with([0.012, THIN, 0], () => k.cyl(0.0095, 0.014, 'x'));
}

/** Where a cable with high voltage starts. */
function outlet(k: Kit) {
  k.finish(F.Alu).with([0, 0.004, 0], () => k.box(0.036, 0.012, 0.036, 0.003));
  for (const s of [-1, 1]) k.finish(F.Steel).with([s * 0.0135, 0.01, s * 0.0135], () => k.bolt(0.003));
  k.finish(F.Orange).turn([[0.006, 0], [0.006, 0.0135], [0.017, 0.0135], [0.019, 0.0155], [0.03, 0.0155], [0.034, 0.013], [0.044, 0.011], [0.044, 0]], 'y');
}
