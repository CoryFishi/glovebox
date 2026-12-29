import type { Vec3 } from '@caruspex/xray/layout';
import { F, type Kit, type P2 } from '@caruspex/xray/parts/kit';
import { between, plus, unit, type Site } from './site.ts';

/**
 * The small parts a fault code can point to: sensors, valves, the plug for the
 * adapter. All a little larger than real ones, or nobody would see them light
 * up. Every one stands on +y with its foot at the origin.
 */

/** A plug with the first bit of its cable, lying along +x. */
export function plug(k: Kit, size = 1) {
  k.with([0, 0, 0], () => {
    k.finish(F.Black).with([0.016, 0, 0], () => k.box(0.032, 0.02, 0.024, 0.003));
    k.finish(F.Light).with([0.022, 0.011, 0], () => k.box(0.014, 0.004, 0.01, 0.001));
    k.finish(F.Black).tube([[0.03, 0, 0], [0.055, 0.002, 0], [0.075, -0.012, 0.006], [0.085, -0.04, 0.01]], 0.0042, 0.02);
  }, [0, 0, 0], size);
}

/** Screwed in: temperature and oil pressure. */
function screwed(k: Kit) {
  k.finish(F.Brass).turn([[0, 0], [0, 0.0165], [0.013, 0.0165], [0.015, 0.0145], [0.015, 0]], 'y', 6);
  k.finish(F.Black).turn([[0.014, 0], [0.014, 0.0125], [0.036, 0.0125], [0.039, 0.0095], [0.039, 0]], 'y');
  k.with([0, 0.046, 0], () => plug(k), [0, 0, Math.PI / 2 - 0.25]);
}

/** Pushed into a hole and held by one bolt: crankshaft, camshaft, speed. */
function pushed(k: Kit) {
  k.finish(F.Steel).with([0, 0.004, 0], () => k.box(0.062, 0.008, 0.03, 0.003));
  k.with([0.021, 0.008, 0], () => k.bolt(0.0075));
  k.finish(F.Black).with([-0.008, 0.024, 0], () => k.cyl(0.0155, 0.034, 'y'));
  k.with([-0.012, 0.036, 0], () => plug(k, 1.05), [0, Math.PI, -0.5]);
}

/** A disc under one bolt, pressed flat on the block to hear it knock. */
function disc(k: Kit) {
  k.finish(F.Steel).with([0, 0.003, 0], () => k.cyl(0.02, 0.006, 'y'));
  k.finish(F.Black).with([0, 0.014, 0], () => k.cyl(0.0215, 0.018, 'y'));
  k.finish(F.Steel).with([0, 0.023, 0], () => k.bolt(0.011));
  k.with([0.018, 0.014, 0], () => plug(k));
}

/** An oxygen sensor with its long pigtail. */
function probe(k: Kit) {
  k.finish(F.Steel).turn([[-0.006, 0], [-0.006, 0.019], [0.004, 0.019], [0.004, 0.0165], [0.018, 0.0165], [0.019, 0]], 'y', 6);
  k.finish(F.Chrome).turn([[0.018, 0], [0.018, 0.0125], [0.052, 0.0125], [0.056, 0.0105], [0.07, 0.0105], [0.072, 0]], 'y');
  k.finish(F.Black).tube([[0, 0.07, 0], [0.002, 0.1, 0], [0.03, 0.135, 0.01], [0.09, 0.14, 0.02]], 0.0052, 0.03);
  k.with([0.086, 0.14, 0.019], () => plug(k, 1.1), [0, -0.2, 0]);
}

/** A small box on the manifold that feels its pressure. */
function pressure(k: Kit) {
  k.finish(F.Black).with([0, 0.012, 0], () => k.box(0.062, 0.024, 0.036, 0.005));
  for (const x of [-0.022, 0.022]) k.finish(F.Steel).with([x, 0.023, 0], () => k.bolt(0.0055));
  k.with([0, 0.016, 0.016], () => plug(k, 0.95), [0, -Math.PI / 2, 0]);
}

/** Oil valve that turns the camshaft. */
function solenoid(k: Kit) {
  k.finish(F.Steel).with([0, 0.004, 0], () => k.box(0.066, 0.008, 0.04, 0.003));
  k.with([0.024, 0.008, 0], () => k.bolt(0.0065));
  k.finish(F.Steel).with([-0.004, 0.034, 0], () => k.cyl(0.021, 0.054, 'y'));
  k.finish(F.Black).with([-0.004, 0.062, 0], () => k.cyl(0.019, 0.012, 'y'));
  k.with([-0.006, 0.062, 0], () => plug(k, 1.05), [0, Math.PI, 0]);
}

/** Lets fuel vapor into the engine: a valve with a nipple at both ends, lying along x. */
function purge(k: Kit) {
  k.finish(F.Steel).with([0, 0.006, 0], () => k.box(0.03, 0.012, 0.03, 0.002));
  k.with([0, 0.036, 0], () => {
    k.finish(F.Black).cyl(0.0245, 0.06);
    k.finish(F.Steel).ring(0.0262, 0.024, 0.012);
    for (const s of [-1, 1]) k.finish(F.Black).with([s * 0.048, 0, 0], () => k.cyl(0.0085, 0.042));
    k.with([0, 0.022, 0], () => plug(k, 0.95), [0, 0.5, 0.6]);
  });
}

/** Leads exhaust back into the intake. */
function recirculation(k: Kit) {
  k.finish(F.Cast).with([0, 0.006, 0], () => k.box(0.1, 0.012, 0.07, 0.004));
  for (const x of [-0.039, 0.039]) k.finish(F.Steel).with([x, 0.012, 0], () => k.bolt(0.0075));
  k.finish(F.Cast).with([0, 0.036, 0], () => k.box(0.062, 0.052, 0.056, 0.012));
  k.finish(F.Cast).with([0, 0.034, 0.036], () => k.cyl(0.021, 0.026, 'z'));
  k.finish(F.Steel).with([0, 0.066, 0], () => k.cyl(0.031, 0.012, 'y'));
  k.finish(F.Black).turn([[0.07, 0], [0.07, 0.034], [0.108, 0.034], [0.118, 0.026], [0.12, 0]], 'y');
  k.with([0.03, 0.092, 0], () => plug(k, 1.15));
}

/** Blows fresh air into the exhaust after a cold start. */
function pump(k: Kit) {
  k.finish(F.Black).with([0, 0.055, 0], () => {
    k.cyl(0.074, 0.062, 'y');
    k.with([0, 0.036, 0], () => k.cyl(0.066, 0.014, 'y'));
    k.with([0.07, 0.004, 0.03], () => k.cyl(0.017, 0.07));
    k.with([-0.05, 0.05, 0], () => k.cyl(0.015, 0.05, 'y'));
  });
  k.finish(F.Steel).with([0, 0.128, 0], () => k.cyl(0.044, 0.09, 'y'));
  k.finish(F.Black).with([0, 0.176, 0], () => k.cyl(0.038, 0.012, 'y'));
  k.round(3, 'y', () => k.finish(F.Steel).with([0.078, 0.02, 0], () => k.box(0.034, 0.008, 0.024, 0.002)));
  k.round(3, 'y', () => k.finish(F.Rubber).with([0.088, 0.01, 0], () => k.cyl(0.012, 0.02, 'y')));
  k.with([0.03, 0.168, 0], () => plug(k, 1.1));
}

/** The housing where the hose leaves the engine. */
function thermostat(k: Kit) {
  k.finish(F.Cast).turn([[0, 0], [0, 0.046], [0.012, 0.046], [0.018, 0.04], [0.032, 0.03], [0.05, 0.027], [0.072, 0.027], [0.076, 0.029], [0.08, 0.027], [0.08, 0]], 'y');
  k.round(2, 'y', () => k.with([0.05, 0, 0], () => {
    k.finish(F.Cast).with([0, 0.006, 0], () => k.cyl(0.013, 0.012, 'y'));
    k.finish(F.Steel).with([0, 0.012, 0], () => k.bolt(0.008));
  }), 0.6);
}

/** Lid of the pump module on top of the tank, with the fuel lines. */
function fuelPump(k: Kit) {
  k.finish(F.Steel).with([0, 0.008, 0], () => k.ring(0.088, 0.068, 0.016, 'y'));
  k.round(8, 'y', () => k.finish(F.Steel).with([0.083, 0.019, 0], () => k.box(0.014, 0.008, 0.02, 0.002)));
  k.finish(F.Black).turn([[0, 0], [0, 0.069], [0.018, 0.069], [0.024, 0.06], [0.026, 0.03], [0.05, 0.026], [0.054, 0.02], [0.054, 0]], 'y');
  k.finish(F.Light).with([0.034, 0.034, 0.024], () => k.cyl(0.0075, 0.06));
  k.finish(F.Black).with([0.03, 0.034, -0.022], () => k.cyl(0.0075, 0.06));
  k.with([-0.016, 0.044, 0], () => plug(k, 1.25), [0, Math.PI, 0]);
}

function cap(k: Kit) {
  k.finish(F.Black).turn([[-0.02, 0], [-0.02, 0.036], [0.0, 0.037], [0.004, 0.046], [0.02, 0.046], [0.025, 0.041], [0.025, 0]], 'y');
  k.finish(F.Black).with([0, 0.032, 0], () => k.box(0.078, 0.018, 0.018, 0.006));
  k.round(20, 'y', () => k.with([0.0455, 0.012, 0], () => k.box(0.004, 0.014, 0.006, 0.001)));
}

/** Keeps the vapor from the tank until the engine can burn it. */
function canister(k: Kit) {
  k.finish(F.Black).with([0, 0.07, 0], () => {
    k.box(0.27, 0.13, 0.15, 0.024);
    for (const x of [-0.09, -0.03, 0.03, 0.09]) k.with([x, 0, 0], () => k.box(0.012, 0.138, 0.158, 0.022));
  });
  k.finish(F.Steel).with([0, 0.07, 0], () => k.box(0.03, 0.146, 0.166, 0.008));
  for (const [z, r] of [[-0.045, 0.012], [0, 0.009], [0.045, 0.012]] as const) k.finish(F.Black).with([0.152, 0.09, z], () => k.cyl(r, 0.045));
}

/** The engine computer, lying flat. */
function computer(k: Kit) {
  k.finish(F.Cast).with([0, 0.012, 0], () => k.box(0.24, 0.008, 0.19, 0.003));
  k.finish(F.Alu).with([0, 0.029, 0], () => k.box(0.21, 0.03, 0.165, 0.006));
  for (let i = 0; i < 10; i++) k.finish(F.Alu).with([-0.081 + i * 0.018, 0.047, 0.012], () => k.box(0.006, 0.012, 0.118, 0.0015));
  for (const x of [-0.09, 0.09]) for (const z of [-0.08, 0.08]) k.finish(F.Steel).with([x * 1.16, 0.016, z], () => k.bolt(0.006));
  for (const x of [-0.052, 0.052]) {
    k.finish(F.Black).with([x, 0.029, -0.094], () => k.box(0.086, 0.028, 0.036, 0.004));
    k.finish(F.Black).tube([[x, 0.029, -0.108], [x, 0.029, -0.135], [x * 0.7, 0.01, -0.17], [x * 0.5, -0.05, -0.18]], 0.012, 0.03);
  }
}

/** The plug under the dashboard, its opening on +y. */
function diagnostic(k: Kit) {
  const shape = (grow: number): P2[] => [[-0.034 - grow, 0.0125 + grow], [0.034 + grow, 0.0125 + grow], [0.028 + grow, -0.0125 - grow], [-0.028 - grow, -0.0125 - grow]];
  k.finish(F.Black).with([0, 0.018, 0], () => k.plate(shape(0.003), 0.036, 'y', 0.001, [shape(-0.001)]));
  k.finish(F.Light).with([0, 0.012, 0], () => k.plate(shape(-0.0015), 0.024, 'y', 0.001));
  for (const row of [-0.0055, 0.0055]) for (let i = 0; i < 8; i++) k.finish(F.Brass).with([-0.0235 + i * 0.0067, 0.027, row], () => k.box(0.0026, 0.008, 0.0026, 0));
  k.finish(F.Black).with([0, 0.004, 0], () => k.box(0.1, 0.008, 0.02, 0.002));
  k.finish(F.Black).tube([[0, 0, 0], [0, -0.03, 0], [0.01, -0.07, 0.01]], 0.0085, 0.02);
}

/** Counts the air: a ring in the intake pipe with its electronics on top, the pipe along y. */
const airflow = (radius: number) => (k: Kit) => {
  k.finish(F.Black).ring(radius + 0.011, radius - 0.002, 0.07, 'y');
  for (const y of [-0.029, 0.029]) k.finish(F.Steel).with([0, y, 0], () => k.ring(radius + 0.0125, radius, 0.009, 'y'));
  k.finish(F.Black).with([radius + 0.018, 0, 0], () => k.box(0.024, 0.052, 0.034, 0.004));
  k.with([radius + 0.026, 0, 0], () => plug(k, 1.1));
};

/** Builds the small parts Caruspex leaves out, on those that are already there. */
export function extras({ layout, engine, add, put, of, boxes, on, tube, middle, across, block, inBlock, belts, open }: Site): void {
  const up: Vec3 = [0, 1, 0];
  const banks = engine === 'six' && across ? 0.8 : engine === 'eight' ? 0.83 : 0.5;

  put('sensor-crank', pushed, on('engine', inBlock(0.14, 0.24, 0.5), open), open, across ? 0 : Math.PI / 2);
  put('sensor-knock', disc, on('engine', inBlock(0.34, 0.44, 0.5), open), open, Math.PI / 2);
  put('sensor-oil', screwed, on('engine', inBlock(0.27, 0.32, 0.5), open), open);
  put('sensor-cam', pushed, on('engine', inBlock(0.12, 1, banks), up), up, across ? Math.PI / 2 : 0);
  put('valve-timing', solenoid, on('engine', inBlock(0.86, 1, banks), up), up, across ? -Math.PI / 2 : Math.PI);

  const upper = tube('hose-upper').points;
  const [last, before] = [upper.at(-1)!, upper.at(-2)!];
  const hose = unit(plus(before, last, -1));
  const housing = on('engine', last, hose);
  put('thermostat', thermostat, plus(housing, hose, -0.004), hose);
  put('sensor-coolant', screwed, on('engine', plus(last, belts, across ? 0.1 : -0.12), hose), hose);

  const manifold = boxes('intake-manifold');
  const onManifold = (share: number): Vec3 =>
    on('intake-manifold', across
      ? [(manifold.min[0] + manifold.max[0]) / 2, manifold.max[1], between(manifold.max[2], manifold.min[2], share)]
      : [between(manifold.max[0], manifold.min[0], share), manifold.max[1], (manifold.min[2] + manifold.max[2]) / 2], up);
  put('sensor-pressure', pressure, onManifold(0.38), up, across ? 0 : Math.PI / 2);
  const valve = onManifold(0.78);
  put('valve-purge', purge, valve, up, across ? Math.PI / 2 : 0);
  if (across) put('valve-recirculation', recirculation, on('engine', inBlock(0, 0.74, 0.42), [0, 0, 1]), [0, 0, 1], Math.PI / 2);
  else put('valve-recirculation', recirculation, on('engine', inBlock(0.04, 1, 1 - banks), up), up);

  const gears = boxes('gearbox');
  put('sensor-speed', pushed, on('gearbox', across
    ? [between(gears.min[0], gears.max[0], 0.4), gears.max[1], between(gears.min[2], gears.max[2], 0.72)]
    : [between(gears.min[0], gears.max[0], 0.12), gears.max[1], (gears.min[2] + gears.max[2]) / 2], up), up, across ? 0 : Math.PI / 2);

  const pipe = tube('intake-pipe');
  const into = unit(plus(pipe.points[1]!, pipe.points[0]!, -1));
  put('sensor-airflow', airflow(pipe.radius), plus(on('airbox', pipe.points[0]!, into), into, 0.045), into, Math.PI / 2);

  // Over the flat lid Caruspex draws there.
  const { center: tank, size: extent } = middle('fuel-tank');
  const wide = extent[2] > extent[0];
  const lid = extent[wide ? 2 : 0] * (wide ? 0.2 : 0.12);
  put('fuel-pump', fuelPump, plus(on('fuel-tank', [tank[0] + (wide ? 0.03 : lid + 0.03), tank[1], tank[2] + (wide ? lid + 0.03 : 0.03)], up), [-0.03, -0.006, -0.03]), up);
  const neck = tube('filler-neck').points;
  const outwards = unit(plus(neck.at(-1)!, neck.at(-2)!, -1));
  put('fuel-cap', cap, neck.at(-1)!, outwards, 0.5);

  // Behind the rear axle on the driver's side; under a pickup beside the frame.
  const store: Vec3 = across ? [layout.rearAxle - Math.min(0.46, (layout.rearAxle - layout.hull.rear) / 2), gears.min[1] + 0.08, 0.47] : [layout.rearAxle + 1.2, 0.42, 0.68];
  put('vapor-canister', canister, store);
  const fuel = tube('fuel-line').points;
  const beside = fuel.slice(0, -1).map((point): Vec3 => plus(point, [0, 0.004, 0.034]));
  const end = plus(valve, across ? [0, 0.036, 0.07] : [-0.07, 0.036, 0]);
  add('vapor-line', (k) =>
    k.finish(F.Black).tube([plus(store, [0.165, 0.09, 0]), plus(store, [0.26, 0.1, -0.02]), [beside[0]![0] - 0.2, beside[0]![1] + 0.06, beside[0]![2] + 0.05], ...beside, [end[0], end[1] - 0.05, end[2] + (across ? 0.05 : 0)], end], 0.0075, 0.05));

  // One in the pipe under every manifold, one behind the catalyst for each of them.
  const heart = middle('engine').center;
  const side = across ? 0 : 2;
  const ends = ([1, -1] as const).flatMap((way) => {
    const points: Vec3[] = [];
    for (const { position } of of('exhaust-manifold')) {
      for (let i = 0; i < position.length; i += 3) if ((position[i + side]! - heart[side]!) * way > 0) points.push([position[i]!, position[i + 1]!, position[i + 2]!]);
    }
    if (points.length === 0) return [];
    const foot = Math.min(...points.map(([, y]) => y));
    const low = points.filter(([, y]) => y < foot + 0.02);
    return [{ way, at: [0, 1, 2].map((axis) => low.reduce((sum, point) => sum + point[axis]!, 0) / low.length) as Vec3 }];
  });
  // Bank 1 of a V6 lying across is the one at the bulkhead, of a V8 the one on the driver's side.
  if (across) ends.reverse();
  const { center: cat, size } = middle('catalyst');
  ends.forEach(({ way, at }, i) => {
    const out = unit(across ? [way, 0.4, 0.45] : [-0.3, 0.4, way]);
    put(`o2-front-${(i + 1) as 1 | 2}`, probe, on('exhaust-pipe', [at[0], at[1] - 0.075, at[2]], out), out, across ? -way * 0.6 : 0.6);
    const back = unit([0, 1, i === 0 ? 0.75 : -0.75]);
    put(`o2-rear-${(i + 1) as 1 | 2}`, probe, on('exhaust-pipe', [cat[0] - size[0] / 2 - 0.07, cat[1], cat[2]], back), back, Math.PI);
  });

  put('air-pump', pump, across ? [layout.frontAxle + 0.44, 0.36, -0.5] : [layout.frontAxle + 0.34, 0.56, -0.66], up, 2.4);
  put('engine-computer', computer, across ? [layout.frontAxle + 0.22, block.max[1] - 0.13, -0.58] : [layout.hull.xAt(layout.hull.profile.cowl) + 0.24, block.max[1] - 0.06, 0.6], up, across ? Math.PI / 2 : -Math.PI / 2);
  const socket = layout.obd;
  put('diagnostic-plug', diagnostic, plus(socket, [0, -0.015, -0.1]), unit([-0.75, -0.65, 0]), Math.PI / 2);
}
