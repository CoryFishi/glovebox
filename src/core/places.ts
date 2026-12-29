import { core } from './core.ts';
import type { CodeNow } from './compare.ts';
import type { Units } from './format.ts';
import type { Kind, Looks } from './looks.ts';
import type { Part } from './parts.ts';
import type { JobId } from './jobs.ts';
import type { CheckUp } from './records.ts';

/** Where in the car a code or a reading points to, in words for owners who aren't mechanics. */
export type SystemId = 'engine' | 'air' | 'fuel' | 'exhaust' | 'cooling' | 'electrical' | 'transmission' | 'hybrid' | 'wheels' | 'body';
/** Something an owner could point at under the hood. */
export interface Place {
  id: PlaceId;
  system: SystemId;
  /** 'Catalytic converter' */
  name: string;
  /** One sentence: what it does. */
  what: string;
  /** What lights up in the 3D car. Never empty. */
  parts: Part[];
  /** Ids of the readings that say something about it. See SHOWN in readings.ts. */
  readings: string[];
  /** The engine's computer doesn't watch it, so no check-up can say how it is. */
  blind?: boolean;
}
/** A common cause, never a verdict. */
export interface Suspect {
  /** 'Cracked hose after the air flow sensor' */
  text: string;
  /** `null` if the 3D car has no such part. */
  place: Place | null;
  /** How the owner can tell without special tools. Missing if that takes a shop. */
  check?: string;
  /** What usually fixes it, if jobs.ts has it. */
  job?: JobId;
}
/** One thing that needs a look. Codes that tell the same story, such as P0171 and P0174, are one problem. */
export interface Problem {
  /** The first code, or a fixed name such as 'overheating'. */
  id: string;
  /** Empty if a reading gave it away and not a code. */
  codes: CodeNow[];
  /** A few everyday words: 'Engine runs lean'. */
  title: string;
  /** What that means, in one or two sentences. */
  means: string;
  /** Ids of the readings that belong to the story, the most telling one first. See SHOWN in readings.ts. */
  readings: string[];
  /** Where the car itself points. `null` if the 3D car has no such part. */
  main: Place | null;
  /** The usual suspects that are left, the easiest and cheapest to check first. */
  suspects: Suspect[];
  /** Those the owner has checked and found fine, see `carNow`. */
  ruledOut: string[];
  /** Only where it is well established. */
  driving: {
    advice: 'stop' | 'soon';
    text: string;
  } | null;
  /** What the picture can't know, such as which side is bank 1. */
  note: string | null;
}
export interface SystemNow {
  id: SystemId;
  name: string;
  /** `no-answer`: the car didn't say. That is not good news. */
  state: 'look' | 'quiet' | 'no-answer';
  /** The state in a few words. */
  text: string;
  places: Place[];
}
/** Every place, with every part of the 3D cars in exactly one of them. */
export type PlaceId =
 | 'engine' | 'coils' | 'crank-sensor' | 'cam-sensor' | 'valve-timing' | 'knock-sensor' | 'oil-sensor' | 'oil' | 'oil-filter' | 'drive-belt'
 | 'air-filter' | 'air-flow-sensor' | 'intake-hose' | 'throttle' | 'intake-manifold' | 'pressure-sensor' | 'fuel-tank' | 'fuel-cap' | 'fuel-pump'
 | 'fuel-line' | 'injectors' | 'vapor-canister' | 'vapor-lines' | 'purge-valve' | 'exhaust-manifold' | 'front-oxygen' | 'catalyst' | 'rear-oxygen'
 | 'exhaust-pipe' | 'recirculation' | 'air-pump' | 'radiator' | 'fan' | 'coolant-hoses' | 'coolant-tank' | 'thermostat' | 'coolant-sensor' | 'battery'
 | 'alternator' | 'starter' | 'fuses' | 'ground' | 'wiring' | 'engine-computer' | 'diagnostic-plug' | 'transmission' | 'speed-sensor' | 'drive-shafts'
 | 'motor' | 'inverter' | 'hybrid-battery' | 'high-voltage-cables' | 'tires' | 'front-brakes' | 'rear-brakes' | 'brake-fluid' | 'front-suspension'
 | 'rear-suspension' | 'steering' | 'headlights' | 'taillights' | 'wipers' | 'washer-fluid' | 'cabin-filter' | 'air-conditioning';
export const systemName: (id: SystemId, { electric }: Pick<Kind, 'electric'>) => string = core.of('places', 'systemName');
/** Every place this car's model has. */
export const placesOf: (car: Kind) => Place[] = core.of('places', 'placesOf');
/** The place a clicked part belongs to. */
export const placeAt: (part: Part, looks: Looks) => Place | null = core.of('places', 'placeAt');
/** What needs a look, most serious first. `earlier` is newest first. */
export const problemsOf: (checkUp: CheckUp, earlier: CheckUp[], units: Units, looks: Looks) => Problem[] = core.of('places', 'problemsOf');
/** The self-tests that would find a fault. Until they have run, no code means nothing. The names are those in readings.ts. */
export const TESTS: Partial<Record<SystemId, string[]>> = core.constant('places', 'TESTS');
/** All systems a check-up can say something about, in a fixed order. */
export const systemsNow: (checkUp: CheckUp, earlier: CheckUp[], units: Units, looks: Looks) => SystemNow[] = core.of('places', 'systemsNow');
