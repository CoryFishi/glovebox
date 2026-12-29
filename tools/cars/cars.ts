// The generic cars Glovebox shows: nine bodies and the engines they come
// with. The numbers are proportions typical of the class, made up for this
// project. None of them copies a real model.
import { BodyType, DrivenAxles, EngineLayout, TractionBattery, type VehicleAnatomy } from '@caruspex/api/types';
import { buildLayout, crossways, type CarLayout, type Vec3 } from '@caruspex/xray/layout';
import type { ShapeOverride } from '@caruspex/xray/shape';

export type BodyId = 'suv' | 'sedan' | 'coupe' | 'convertible' | 'hatchback' | 'wagon' | 'pickup' | 'minivan' | 'van';
export type EngineId = 'four' | 'six' | 'eight' | 'hybrid';

// What Glovebox's own body code (body/) reads besides Caruspex's numbers.
export interface Extras {
  // Between tyre and body in metres.
  archGap: number;
  // How much narrower the doors are than the body over the wheels.
  waist: number;
  // 0 flat doors, 1 and more a deeper hollow low in them.
  hollow: number;
  // Height of the black plastic over the sill, 0 for none.
  cladding: number;
  // Height of the black foot of the rear bumper.
  valance: number;
  rails: boolean;
  fin: boolean;
  // A roof of cloth, from the windshield back to the trunk.
  softTop: boolean;
  // Rear doors that slide back in a rail.
  sliding: boolean;
  // Where the rear plate hangs: 0 at the sill, 1 under the rear window.
  plate: number;
}

interface Body {
  type: BodyType;
  // Millimetres: length, width, height, wheelbase, track, wheel.
  size: [number, number, number, number, number, number];
  shape: ShapeOverride & Partial<Extras>;
  engines: EngineId[];
  along?: boolean;
}

export const BODIES: Record<BodyId, Body> = {
  suv: {
    type: BodyType.Suv,
    size: [4690, 1870, 1750, 2740, 1610, 740],
    engines: ['four', 'six', 'hybrid'],
    shape: {
      wheel: 0.74, frontShare: 0.47, cowl: 0.44, windscreen: 37, rearWindow: 66, roofCrown: 0.03, roofPeak: 0.62, roofDrop: 0.045, belt: 0.665, beltRise: 0.07, rideHeight: 0.225,
      nose: 0.61, tail: 0.67, tumblehome: 0.165, noseRound: 5.6, tailRound: 8, lastPillar: 0.4, quarterWindow: true, section: 5.9,
      headlight: { width: 0.42, wrap: 0.17, drop: 0.035, height: 0.082, round: 7, rise: 0.03 },
      taillight: { width: 0.4, wrap: 0.22, drop: 0.035, height: 0.1, round: 7, rise: 0.02, bar: true },
      grille: { width: 0.44, height: 0.2, drop: 0.065, round: 7, openings: 1, intakeWidth: 0.52, intakeHeight: 0.16 },
      archGap: 0.045, waist: 0.014, hollow: 1.25, cladding: 0.135, valance: 0.24, rails: true, fin: true, plate: 0.72,
    },
  },
  sedan: {
    type: BodyType.Sedan,
    size: [4680, 1810, 1425, 2735, 1575, 665],
    engines: ['four', 'six', 'hybrid'],
    shape: {
      wheel: 0.665, frontShare: 0.455, cowl: 0.56, windscreen: 26, rearWindow: 21, roofCrown: 0.04, roofPeak: 0.6, roofDrop: 0.01, deck: 0.34, belt: 0.672, beltRise: 0.05, rideHeight: 0.145,
      nose: 0.545, tail: 0.725, tumblehome: 0.19, noseRound: 5, tailRound: 7, lastPillar: 0.18, quarterWindow: true, section: 5.4,
      headlight: { width: 0.46, wrap: 0.17, drop: 0.025, height: 0.072, round: 8, rise: 0.03 },
      taillight: { width: 0.46, wrap: 0.2, drop: 0.03, height: 0.082, round: 8, rise: 0.015, bar: false },
      grille: { width: 0.46, height: 0.062, drop: 0.052, round: 7, openings: 1, intakeWidth: 0.56, intakeHeight: 0.15 },
      archGap: 0.034, waist: 0.012, hollow: 1.2, cladding: 0, valance: 0.15, rails: false, fin: true, plate: 0.72,
    },
  },
  coupe: {
    type: BodyType.Coupe,
    size: [4620, 1850, 1370, 2720, 1590, 680],
    engines: ['four', 'six', 'hybrid'],
    shape: {
      wheel: 0.68, frontShare: 0.455, cowl: 0.57, windscreen: 26, rearWindow: 19, roofCrown: 0.04, roofPeak: 0.62, roofDrop: 0.01, deck: 0.3, belt: 0.677, beltRise: 0.055, rideHeight: 0.135,
      nose: 0.57, tail: 0.745, tumblehome: 0.2, noseRound: 4.8, tailRound: 6.5, lastPillar: 0.2, quarterWindow: true, section: 5.2,
      headlight: { width: 0.44, wrap: 0.17, drop: 0.025, height: 0.072, round: 8, rise: 0.035 },
      taillight: { width: 0.5, wrap: 0.2, drop: 0.03, height: 0.07, round: 8, rise: 0.015, bar: false },
      grille: { width: 0.44, height: 0.07, drop: 0.055, round: 7, openings: 1, intakeWidth: 0.58, intakeHeight: 0.15 },
      archGap: 0.032, waist: 0.014, hollow: 1.25, cladding: 0, valance: 0.16, rails: false, fin: true, plate: 0.5,
    },
  },
  convertible: {
    type: BodyType.Convertible,
    size: [4520, 1830, 1370, 2680, 1580, 670],
    engines: ['four', 'six', 'hybrid'],
    shape: {
      wheel: 0.67, frontShare: 0.465, cowl: 0.57, windscreen: 28, rearWindow: 32, roofCrown: 0.03, roofPeak: 0.55, roofDrop: 0.01, deck: 0.55, belt: 0.68, beltRise: 0.03, rideHeight: 0.135,
      nose: 0.572, tail: 0.74, tumblehome: 0.19, noseRound: 4.8, tailRound: 6.5, lastPillar: 0.3, quarterWindow: true, section: 5.2,
      headlight: { width: 0.44, wrap: 0.17, drop: 0.025, height: 0.072, round: 8, rise: 0.035 },
      taillight: { width: 0.42, wrap: 0.18, drop: 0.03, height: 0.08, round: 6, rise: 0.01, bar: false },
      grille: { width: 0.42, height: 0.07, drop: 0.055, round: 6, openings: 1, intakeWidth: 0.55, intakeHeight: 0.14 },
      archGap: 0.032, waist: 0.012, hollow: 1.2, cladding: 0, valance: 0.16, rails: false, softTop: true, fin: false, plate: 0.5,
    },
  },
  hatchback: {
    type: BodyType.Hatchback,
    size: [4300, 1800, 1455, 2650, 1560, 655],
    engines: ['four', 'hybrid'],
    shape: {
      wheel: 0.655, frontShare: 0.52, cowl: 0.5, windscreen: 28, rearWindow: 40, roofCrown: 0.035, roofPeak: 0.55, roofDrop: 0.06, belt: 0.665, beltRise: 0.07, rideHeight: 0.145,
      nose: 0.55, tail: 0.7, tumblehome: 0.18, noseRound: 4.8, tailRound: 6.5, lastPillar: 0.36, quarterWindow: true, section: 5.4,
      headlight: { width: 0.44, wrap: 0.17, drop: 0.025, height: 0.075, round: 8, rise: 0.035 },
      taillight: { width: 0.38, wrap: 0.2, drop: 0.03, height: 0.095, round: 7, rise: 0.02, bar: false },
      grille: { width: 0.44, height: 0.06, drop: 0.055, round: 7, openings: 1, intakeWidth: 0.55, intakeHeight: 0.15 },
      archGap: 0.034, waist: 0.012, hollow: 1.2, cladding: 0, valance: 0.17, rails: false, fin: true, plate: 0.7,
    },
  },
  wagon: {
    type: BodyType.Estate,
    size: [4760, 1840, 1485, 2790, 1585, 670],
    engines: ['four', 'six', 'hybrid'],
    shape: {
      wheel: 0.67, frontShare: 0.46, cowl: 0.54, windscreen: 28, rearWindow: 58, roofCrown: 0.03, roofPeak: 0.6, roofDrop: 0.03, belt: 0.655, beltRise: 0.05, rideHeight: 0.15,
      nose: 0.54, tail: 0.68, tumblehome: 0.17, noseRound: 5, tailRound: 7.5, lastPillar: 0.24, quarterWindow: true, section: 5.5,
      headlight: { width: 0.45, wrap: 0.17, drop: 0.025, height: 0.075, round: 8, rise: 0.03 },
      taillight: { width: 0.38, wrap: 0.21, drop: 0.03, height: 0.1, round: 7, rise: 0.02, bar: false },
      grille: { width: 0.45, height: 0.075, drop: 0.055, round: 7, openings: 1, intakeWidth: 0.56, intakeHeight: 0.15 },
      archGap: 0.034, waist: 0.012, hollow: 1.2, cladding: 0, valance: 0.17, rails: true, fin: true, plate: 0.7,
    },
  },
  pickup: {
    type: BodyType.Pickup,
    size: [5820, 2020, 1930, 3680, 1720, 815],
    engines: ['eight', 'six'],
    along: true,
    shape: {
      wheel: 0.815, frontShare: 0.43, cowl: 0.62, windscreen: 36, rearWindow: 84, roofCrown: 0.025, roofPeak: 0.55, roofDrop: 0, belt: 0.655, beltRise: 0.02, rideHeight: 0.27,
      nose: 0.63, tail: 0.64, tumblehome: 0.12, noseRound: 7, tailRound: 12, lastPillar: 0.14, quarterWindow: false, cab: 'double', section: 6.4,
      headlight: { width: 0.36, wrap: 0.1, drop: 0.05, height: 0.15, round: 8, rise: 0.0 },
      grille: { width: 0.58, height: 0.27, drop: 0.06, round: 8, openings: 1, intakeWidth: 0.46, intakeHeight: 0.08 },
      archGap: 0.036, waist: 0, hollow: 1, cladding: 0, valance: 0, rails: false, fin: false, plate: 0.5,
    },
  },
  minivan: {
    type: BodyType.Mpv,
    size: [5150, 1990, 1750, 3030, 1710, 705],
    engines: ['six', 'hybrid'],
    shape: {
      wheel: 0.705, frontShare: 0.46, cowl: 0.3, windscreen: 28, rearWindow: 68, roofCrown: 0.03, roofPeak: 0.58, roofDrop: 0.04, belt: 0.61, beltRise: 0.05, rideHeight: 0.165,
      nose: 0.55, tail: 0.6, tumblehome: 0.14, noseRound: 4.9, tailRound: 8, lastPillar: 0.22, quarterWindow: true, section: 5.8,
      headlight: { width: 0.44, wrap: 0.18, drop: 0.03, height: 0.085, round: 7, rise: 0.035 },
      taillight: { width: 0.4, wrap: 0.2, drop: 0.03, height: 0.1, round: 7, rise: 0.015, bar: true },
      grille: { width: 0.44, height: 0.11, drop: 0.06, round: 7, openings: 1, intakeWidth: 0.58, intakeHeight: 0.13 },
      archGap: 0.038, waist: 0.01, hollow: 1.1, cladding: 0, valance: 0.15, rails: true, fin: true, sliding: true, plate: 0.7,
    },
  },
  van: {
    type: BodyType.Van,
    size: [5530, 2030, 2080, 3300, 1730, 710],
    engines: ['six', 'hybrid'],
    shape: {
      wheel: 0.71, frontShare: 0.46, cowl: 0.3, windscreen: 38, rearWindow: 84, roofCrown: 0.02, roofPeak: 0.55, roofDrop: 0, belt: 0.55, beltRise: 0.01, rideHeight: 0.19,
      nose: 0.5, tail: 0.56, tumblehome: 0.09, noseRound: 5.4, tailRound: 10, lastPillar: 0.16, quarterWindow: true, highRoof: false, section: 6.4,
      headlight: { width: 0.38, wrap: 0.16, drop: 0.035, height: 0.13, round: 7, rise: 0.03 },
      taillight: { width: 0.34, wrap: 0.2, drop: 0.03, height: 0.13, round: 7, rise: 0.01, bar: false },
      grille: { width: 0.46, height: 0.15, drop: 0.06, round: 7, openings: 1, intakeWidth: 0.54, intakeHeight: 0.13 },
      archGap: 0.04, waist: 0.006, hollow: 1, cladding: 0, valance: 0.2, rails: false, fin: false, sliding: true, plate: 0.5,
    },
  },
};

// Caruspex picks the form of an engine by the name of a car. These stand for
// 'four in a row', 'V6 across', 'V6 along' and 'V8 along', nothing more.
const FORM: Record<string, [string, string, string?]> = { four: ['', ''], six: ['Honda', 'Pilot'], 'six along': ['Toyota', 'Tacoma', 'N300'], eight: ['Chevrolet', 'Silverado'], hybrid: ['', ''] };

const flatten = (shape: object): Record<string, number | string> => {
  const out: Record<string, number | string> = {};
  const word = (v: unknown) => (typeof v === 'boolean' ? (v ? 'yes' : 'no') : (v as number | string));
  for (const [name, value] of Object.entries(shape)) {
    if (value && typeof value === 'object') for (const [field, v] of Object.entries(value)) out[`${name}.${field}`] = word(v);
    else out[name] = word(value);
  }
  return out;
};

const partOf = (layout: CarLayout, id: string) => layout.parts.find((part) => part.id === id)!;

/** Caruspex leads the wires to the far tail light straight through the trunk. Here they follow the rear panel. */
function alongTheBack(layout: CarLayout): CarLayout {
  const strand = layout.tubes.find((tube) => tube.id === 'harness-rear');
  const far = strand?.branches?.[0];
  if (!strand || !far || layout.hull.profile.bed) return layout;
  const [start, lamp] = [far[0]!, far.at(-1)!];
  const [x, low] = [lamp[0], start[1] - 0.16];
  strand.branches = [[start, [x + 0.02, low, start[2] * 0.7], [x, low, lamp[2] * 0.62], [x, low + 0.1, lamp[2] * 0.95], [x, (low + lamp[1]) / 2 + 0.06, lamp[2]], lamp]];
  return layout;
}

/** The lower hose of a V6 that lies across leaves the block right where the belt has to get to the compressor (upkeep.ts). Here it keeps beside it. */
function besideTheBelt(layout: CarLayout): CarLayout {
  const hose = layout.tubes.find((tube) => tube.id === 'hose-lower');
  const engine = partOf(layout, 'engine');
  if (!hose || !crossways(engine)) return layout;
  const inner = engine.center[2] - engine.size[2] / 2 + 0.054;
  if (hose.points[1]![2] < inner) hose.points = hose.points.map(([x, y, z], i) => [x, y, i ? inner : z]);
  return layout;
}

/** In a pickup the battery stands in the end of the radiator. Here it stands beside it, with all that is fixed to it. */
function besideTheRadiator(layout: CarLayout): CarLayout {
  const [battery, radiator] = [partOf(layout, 'battery12'), partOf(layout, 'radiator')];
  const [x, , z] = battery.center;
  if (x + battery.size[0] / 2 < radiator.center[0] - radiator.size[0] / 2) return layout;
  const move = (p: Vec3): Vec3 => (Math.abs(p[0] - x) < 0.15 && Math.abs(p[2] - z) < 0.13 ? [p[0] + 0.1, p[1], p[2] + 0.16] : p);
  for (const part of [battery, partOf(layout, 'main-fuses')]) part.center = move(part.center);
  // The thick cable to the starter would run into the compressor now. It finds a way of its own in upkeep.ts.
  layout.tubes = layout.tubes.filter(({ id }) => id !== 'starter-cable');
  for (const tube of layout.tubes.filter(({ layer }) => layer === 'electrics')) {
    tube.points = tube.points.map(move);
    if (tube.branches) tube.branches = tube.branches.map((branch) => branch.map(move));
  }
  // Over the end of the radiator, not through it.
  layout.tubes.find((tube) => tube.id === 'harness')!.points[1] = [radiator.center[0] - 0.1, radiator.center[1] + radiator.size[1] / 2 + 0.08, z - 0.06];
  return layout;
}

export function layoutOf(id: BodyId, engine: EngineId): CarLayout {
  const body = BODIES[id];
  const [lengthMm, widthMm, heightMm, wheelbaseMm, trackMm, wheelMm] = body.size;
  const [brand, model, generation = ''] = FORM[engine === 'six' && body.along ? 'six along' : engine]!;
  const hybrid = engine === 'hybrid';
  const anatomy: Partial<VehicleAnatomy> = {
    brand, model, generation, year: 2021, lengthMm, widthMm, heightMm, wheelbaseMm, trackMm, wheelMm,
    measured: true, dimensionSource: 'manufacturer', measuredFields: 31,
    engine: body.along ? EngineLayout.FrontLongitudinal : EngineLayout.FrontTransverse,
    driven: body.along ? DrivenAxles.Rear : DrivenAxles.Front,
    frontMotor: hybrid, rearMotor: false, battery: hybrid ? TractionBattery.Hybrid : TractionBattery.None, fuelTank: true,
    socketLocation: 0, socketSpot: 0, shapes: [{ body: body.type, values: flatten(body.shape) }],
  };
  return besideTheRadiator(besideTheBelt(alongTheBack(buildLayout({ anatomy: anatomy as VehicleAnatomy, body: body.type, ecus: [], kline: false, turbo: false } as Parameters<typeof buildLayout>[0]))));
}
