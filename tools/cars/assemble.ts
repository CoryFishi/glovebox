import { bodyInput } from '@caruspex/xray/body/input';
import { buildDetails, type PackedPart } from '@caruspex/xray/parts';
import { partsInput, wheelKey } from '@caruspex/xray/parts/input';
import type { Part } from '../../src/core/parts.ts';
import { FINISH, type Vec3 } from '../../src/web/stage/model.ts';
import { bodyDetails } from './body/details.ts';
import { buildBody, FINISHES } from './body/panels.ts';
import { BODIES, layoutOf, type BodyId, type EngineId } from './cars.ts';
import { extras } from './extras.ts';
import { fitOf } from './fit.ts';
import { boxOf, compact, cut, filtered, named, placed, piece, type Island, type Piece } from './mesh.ts';
import { Rays } from './rays.ts';
import { REPLACED, siteOf } from './site.ts';
import { steeringShaft } from './steering.ts';
import { upkeep } from './upkeep.ts';

/** Puts a car together from Caruspex's parts and the body in body/. Here +z is still the driver's side. */

const ofBody = (finish: number) => FINISH[FINISHES[finish]!];

/** Names in Caruspex and here. What isn't listed belongs to the body or isn't shown. */
const NAMES: [RegExp, Part][] = [
  [/^(engine|cylinder-head.*)$/, 'engine'],
  [/^airbox$/, 'airbox'],
  [/^intake-pipe$/, 'intake-pipe'],
  [/^throttle/, 'throttle'],
  [/^intake-manifold/, 'intake-manifold'],
  [/^fuel-rail/, 'fuel-rail'],
  [/^fuel-line$/, 'fuel-line'],
  [/^fuel-tank$/, 'fuel-tank'],
  [/^filler-neck$/, 'fuel-cap'],
  [/^gearbox$/, 'gearbox'],
  [/^catalyst$/, 'catalyst'],
  [/-silencer$/, 'silencer'],
  [/^exhaust$/, 'exhaust-pipe'],
  [/^radiator$/, 'radiator'],
  [/^fan$/, 'fan'],
  [/^hose-(upper|lower)$/, 'coolant-hoses'],
  [/^expansion-tank$/, 'expansion-tank'],
  [/^battery12$/, 'battery'],
  [/^main-fuses$/, 'main-fuses'],
  [/^fuse-box$/, 'fuse-box'],
  [/^ground/, 'ground'],
  [/^alternator$/, 'alternator'],
  [/^starter$/, 'starter'],
  [/^(engine-harness|harness.*|obd-feed|starter-cable)$/, 'wiring'],
  [/^shaft-front-/, 'axle-shafts'],
  [/^prop-shaft$/, 'prop-shaft'],
  [/^(rear-diff|shaft-rear-.*)$/, 'rear-axle'],
  [/^motor-/, 'motor'],
  [/^inverter-/, 'inverter'],
  [/^hv-battery$/, 'hybrid-battery'],
  [/^hv-cable-/, 'hybrid-cable'],
];

function nameOf(id: string, hybrid: boolean): Part | null {
  const coil = /^coil-(\d)$/.exec(id);
  if (coil) return `coil-${Number(coil[1]) + 1}` as Part;
  const found = NAMES.find(([known]) => known.test(id))?.[1] ?? null;
  // A hybrid has neither: the motor starts the engine and charges the battery.
  return hybrid && (found === 'alternator' || found === 'starter' || id === 'starter-cable') ? null : found;
}

const { black, cast, plain, red, rubber } = FINISH;
const only = ({ finish }: Island, one: number) => finish.size === 1 && finish.has(one);
const long = ({ min, max }: Island) => Math.max(...max.map((high, axis) => high - min[axis]!));
/** Something in the box around another one, with a little room. */
const around = (by: Island | undefined, room: number) => ({ middle }: Island) => by !== undefined && middle.every((at, axis) => at > by.min[axis]! - room && at < by.max[axis]! + room);

/** What hangs on an engine and is looked after on its own. */
const onEngine = (islands: Island[]) => {
  const filter = around(islands.find(({ finish }) => finish.size === 2 && finish.has(cast) && finish.has(black)), 0.006);
  return (island: Island): Part | null => {
    if (filter(island)) return 'oil-filter';
    // The end of the dipstick.
    if (only(island, red)) return 'oil-cap';
    // The ring in the pulley is rubber too, but a lot smaller.
    return only(island, rubber) && long(island) > 0.15 ? 'belt' : 'engine';
  };
};

/** Every cover has a cap in Caruspex. An engine has one, on the bank that is easier to reach. */
const onHead = (cap: Part | null) => (islands: Island[]) => {
  const near = around(islands.find((island) => only(island, plain)), 0.03);
  return (island: Island): Part | null => (near(island) ? cap : 'engine');
};

/** In a front corner the rack, the rod and its boots steer. Everything else there carries the wheel. */
const onCorner = (front: boolean, radius: number) => () => {
  const size = Math.min(1.25, Math.max(0.85, radius / 0.315));
  return ({ middle: [x, y, z] }: Island): Part =>
    !front ? 'suspension-rear' : Math.abs(x / size + 0.116) < 0.02 && y / size > -0.115 && y / size < -0.03 && z / size < -0.08 ? 'steering' : 'suspension-front';
};

function fromPacked({ position, look, index }: PackedPart, body = false): Piece {
  const n = position.length / 3;
  const most = look instanceof Int8Array ? 127 : 32767;
  const [normal, finish] = [new Float32Array(n * 3), new Uint8Array(n)];
  for (let i = 0; i < n; i++) {
    for (let axis = 0; axis < 3; axis++) normal[3 * i + axis] = look[4 * i + axis]! / most;
    finish[i] = body ? ofBody(look[4 * i + 3]!) : look[4 * i + 3]!;
  }
  return { position, normal, finish, index: Uint32Array.from(index) };
}

const middle = (layout: { parts: { id: string; center: readonly number[] }[] }, id: string) => layout.parts.find((part) => part.id === id)?.center ?? [0, 0, 0];

/** Where a ray meets the side of a pickup's bed, which stands wider than the cab. */
function bedOf(packed: PackedPart[], layout: ReturnType<typeof layoutOf>) {
  const side = packed.find(({ key }) => key === 'part:bed-side-1:clear');
  const rays = side && new Rays([placed(fromPacked(side, true), middle(layout, 'bed-side-1'))]);
  return (from: Vec3, way: Vec3) => rays?.first(from, way, 0.2) ?? null;
}

/**
 * The side of a pickup's bed with its taillight. In Caruspex the lens is clear
 * over a few boxes. Here it is dark red like on every other car, so the
 * reversing light is a band across it, between two black lines.
 */
function withLamp(made: Piece): Piece[] {
  const red = (i: number) => made.finish[i] === FINISH.taillamp;
  const lens = filtered(made, red);
  if (!lens) return [made];
  const { min: [, low], max: [, high] } = boxOf(lens);
  const lines = [0.24, 0.252, 0.408, 0.42].map((t) => low + (high - low) * t);
  const bands = lines.reduce((made, line) => cut(made, line), lens);
  const looks = [FINISH.taillamp, FINISH.black, FINISH.light, FINISH.black, FINISH.taillamp];
  const band = (...corners: number[]) => lines.filter((line) => corners.reduce((sum, i) => sum + bands.position[3 * i + 1]!, 0) / 3 > line).length;
  return [
    filtered(made, (i) => !red(i))!,
    ...looks.map((look, at): Piece => {
      const own = filtered(bands, (...corners) => band(...corners) === at)!;
      return { ...own, finish: own.finish.fill(look), part: 'taillights' };
    }),
  ];
}

/** The parts that come with the body, because every engine has the same. */
export const ON_BODY: readonly Part[] = ['tires', 'brakes-front', 'brakes-rear', 'suspension-front', 'suspension-rear', 'steering', 'headlights', 'taillights', 'wipers'];

/** A body and its wheels. `half` is the driver's side of what is the same on both, `whole` is the rest. */
export function shapeOf(id: BodyId, cell: number, quality: number) {
  const layout = layoutOf(id, BODIES[id].engines[0]!);
  const { panels, inner, partitions } = buildBody(bodyInput(layout), cell);
  const packed = buildDetails(partsInput(layout), quality);
  const details = bodyDetails(layout, quality, bedOf(packed, layout));
  const { hull } = layout;
  const half: Record<'shell' | 'glass' | 'skin' | 'chassis', Piece[]> = { shell: [], glass: [], skin: [], chassis: [] };
  for (const { position, normal, index, finish } of panels) {
    const panel: Piece = { position, normal, index: Uint32Array.from(index), finish: new Uint8Array(position.length / 3).fill(FINISH[finish]) };
    if (finish === 'glass') half.glass.push(panel);
    else if (finish === 'lamp') half.glass.push({ ...panel, part: 'headlights' });
    else half.shell.push(finish === 'taillamp' ? { ...panel, part: 'taillights' } : panel);
  }
  // Mirrors, handles, rails and the reflectors in the bumper, which are red but no lights.
  const fixed = piece(details.clear, ofBody);
  const mirror = (i: number) => fixed.finish[i] === FINISH.glass;
  half.glass.push(filtered(fixed, mirror)!);
  half.shell.push(filtered(fixed, (i) => !mirror(i))!);
  half.shell.push(piece(details.solid, (own) => own), piece(details.brake, FINISH.taillight));
  half.shell.push(piece(details.lamps, (own) => own, 'headlights'), piece(details.head, FINISH.headlight, 'headlights'), piece(details.tail, FINISH.taillight, 'taillights'));
  const dark = ({ position, normal, index }: ReturnType<typeof partitions>): Piece => ({ position, normal, index: Uint32Array.from(index), finish: new Uint8Array(position.length / 3).fill(FINISH.dark) });
  const lining = piece(details.wells, FINISH.dark);
  half.skin.push(dark(inner), lining);

  const whole: Record<'shell' | 'skin' | 'chassis' | 'cabin', Piece[]> = {
    shell: [piece(details.wipers, (own) => own, 'wipers')], skin: [], chassis: [], cabin: [],
  };
  const wheel: Piece[] = [];
  const wheels = layout.wheels.map(({ center, radius, front }) => ({ at: [center[0], center[1], center[2]] as Vec3, radius, front, mirrored: false }));
  for (const part of packed) {
    const [kind, name, what] = part.key.split(':') as [string, string, string?];
    if (what === 'joints' || what === 'pressed') continue;
    if (kind === 'wheel') {
      const at = layout.wheels.find((candidate) => wheelKey(candidate) === name && candidate.center[2] > 0);
      if (!at) continue;
      const made = fromPacked(part);
      if (what === 'wheel') {
        if (wheel.length === 0) wheel.push(...named(made, () => (island) => (only(island, rubber) ? 'tires' : undefined)));
      } else {
        const own = what === 'brake' ? [{ ...made, part: at.front ? 'brakes-front' as const : 'brakes-rear' as const }] : named(made, onCorner(at.front, at.radius));
        half.chassis.push(...own.map((one) => placed(one, at.center)));
      }
      continue;
    }
    const made = placed(fromPacked(part, what === 'clear'), middle(layout, name));
    if (what === 'clear') whole.shell.push(...withLamp(made));
    else if (name === 'steering-wheel') {
      whole.cabin.push({ ...made, part: 'steering' });
      whole.chassis.push(steeringShaft(made, layout, quality));
    }
    else if (/^(dashboard|seat|back)/.test(name)) whole.cabin.push(made);
    // Without the blank plate in the bumper: ours goes there.
    else if (name === 'bed-bumper') whole.shell.push(filtered(made, (i) => made.finish[i] !== FINISH.light)!);
    // Without the boxes behind the taillight, see above.
    else if (/^bed-side/.test(name)) whole.shell.push(...named(made, () => ({ middle: [x, , z] }) => (x < hull.rear + 0.06 && Math.abs(Math.abs(z) - hull.width / 2 + 0.115) < 0.004 ? null : undefined)));
    else if (/^(bed|tailgate)/.test(name)) whole.shell.push(made);
    else if (/^frame/.test(name)) whole.chassis.push(made);
  }
  // The shaft of the steering goes through the wall, so the floor doesn't lie over it.
  const under = new Rays([lining, ...half.chassis, ...whole.chassis].filter(({ part }) => part !== 'steering'));
  const cloth = dark(partitions((x, z) => under.first([x, 1.2, z], [0, -1, 0], 1.2)?.[1] ?? 0));
  whole.skin.push(cloth, placed(cloth, [0, 0, 0], -1));
  return {
    half, whole, wheel, wheels, plate: details.plate,
    size: { length: hull.front - hull.rear, width: hull.width, height: hull.height },
    layout,
  };
}

export function insideOf(id: BodyId, engine: EngineId, quality: number): Piece[] {
  const layout = layoutOf(id, engine);
  const [pieces, frame]: [Piece[], Piece[]] = [[], []];
  for (const packed of buildDetails(partsInput(layout), quality)) {
    const [kind, name, what] = packed.key.split(':') as [string, string, string?];
    if (kind === 'wheel') {
      const at = layout.wheels.find((candidate) => wheelKey(candidate) === name);
      if (at?.front && what !== 'joints' && what !== 'pressed') frame.push(placed(fromPacked(packed), at.center));
    }
    if (what || kind === 'wheel') continue;
    const part = nameOf(name, engine === 'hybrid');
    const made = placed(fromPacked(packed), kind === 'part' ? middle(layout, name) : [0, 0, 0]);
    if (/^frame/.test(name)) frame.push(made);
    if (name === 'steering-wheel') frame.push(steeringShaft(made, layout, quality));
    if (!part) continue;
    if (name === 'engine') pieces.push(...named(made, onEngine));
    else if (part === 'engine') pieces.push(...named(made, onHead(name === 'cylinder-head--1' ? null : 'oil-cap')));
    else if (part === 'exhaust-pipe') {
      // One tube in Caruspex: brown metal at the engine, then the pipe.
      const near = (i: number) => made.finish[i] === FINISH.heat;
      const [manifold, pipe] = [filtered(made, near), filtered(made, (i) => !near(i))];
      if (manifold) pieces.push({ ...manifold, part: 'exhaust-manifold' });
      if (pipe) pieces.push({ ...pipe, part });
    } else pieces.push({ ...made, part });
  }
  const fit = fitOf(layout, pieces);
  const lowered = pieces.map((made) => compact(fit.lowered(made)));
  const site = siteOf(layout, engine, lowered, frame, fit.lower, quality);
  extras(site);
  upkeep(site);
  // The fuel cap sits in the skin, everything else stays under it.
  return [...lowered.filter(({ part }) => !REPLACED.has(part)), ...site.made].map((made) => (made.part === 'fuel-cap' ? made : fit.inside(made)));
}
