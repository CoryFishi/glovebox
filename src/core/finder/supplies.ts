import { core } from '../core.ts';
import type { JobId } from '../jobs.ts';
import type { Body, Kind } from '../looks.ts';
import type { PlaceId } from '../places.ts';

export interface About {
  /** 'Oil filter' */
  name: string;
  /** What owners and stores call it as well. Only for the search. */
  words?: string[];
  /** What it does, in one sentence. Missing if its place already says so. */
  what?: string;
  /** How to find out which one it is, if nobody has written that down. Missing where only the store can say it. */
  tell?: string;
  /** What to compare or to know before paying for it, in short sentences. */
  check: string[];
  /** The jobs that take a new one every time. Empty for what only gets changed when it is broken. */
  jobs: JobId[];
  /** The jobs that only take one sometimes, with when that is: 'If the old ones are worn'. */
  maybe?: Partial<Record<JobId, string>>;
  /** Where it goes. Empty if the drawn car doesn't show it. */
  places: PlaceId[];
  /** Only these cars have it. */
  bodies?: readonly Body[];
}
export type SupplyId =
 | 'engine-oil' | 'oil-filter' | 'drain-washer' | 'coolant' | 'brake-fluid' | 'transmission-fluid' | 'steering-fluid' | 'axle-fluid'
 | 'transfer-fluid' | 'washer-fluid' | 'throttle-cleaner' | 'grease' | 'air-filter' | 'cabin-filter' | 'fuel-filter' | 'spark-plugs' | 'ignition-coil'
 | 'drive-belt' | 'belt-tensioner' | 'timing-belt' | 'crank-sensor' | 'cam-sensor' | 'valve-timing-solenoid' | 'knock-sensor' | 'oil-sensor'
 | 'air-flow-sensor' | 'intake-hose' | 'throttle-body' | 'intake-gasket' | 'pressure-sensor' | 'gas-cap' | 'fuel-pump' | 'fuel-injector'
 | 'purge-valve' | 'vapor-canister' | 'front-oxygen-sensor' | 'rear-oxygen-sensor' | 'catalytic-converter' | 'muffler' | 'recirculation-valve'
 | 'thermostat' | 'coolant-sensor' | 'water-pump' | 'radiator' | 'radiator-hose' | 'coolant-tank' | 'cooling-fan' | 'battery' | 'battery-terminals'
 | 'alternator' | 'starter' | 'fuses' | 'key-battery' | 'headlight-bulb' | 'front-signal-bulb' | 'taillight-bulb' | 'side-marker-bulb' | 'plate-bulb'
 | 'front-pads' | 'front-rotors' | 'rear-pads' | 'rear-rotors' | 'brake-caliper' | 'tires' | 'tire-sensor' | 'wheel-nuts' | 'wheel-speed-sensor'
 | 'wheel-bearing' | 'front-struts' | 'rear-shocks' | 'stabilizer-links' | 'control-arm' | 'tie-rod-end' | 'cv-axle' | 'wiper-blades' | 'rear-wiper'
 | 'washer-pump';
/** Something to buy for a car: a part or a fluid. */
export interface Supply extends About {
  id: SupplyId;
}
export const ALL_SUPPLIES: readonly Supply[] = core.constant('finder/supplies', 'ALL_SUPPLIES');
/** `null` for one that a newer version added, and for words that an owner typed. */
export const supplyOf: (id: string) => Supply | null = core.of('finder/supplies', 'supplyOf');
export const tellOf: ({ tell }: Supply) => string = core.of('finder/supplies', 'tellOf');
/** Every job that takes it, always or sometimes. */
export const jobsTaking: ({ jobs, maybe }: Supply) => JobId[] = core.of('finder/supplies', 'jobsTaking');
/** What a car like this can need. A hybrid has no drive belt, and a sedan no rear wiper. */
export const suppliesFor: (car: Kind) => readonly Supply[] = core.of('finder/supplies', 'suppliesFor');

const suppliesNamed: (text: string, car: Kind, numbers: string[][]) => Supply[] = core.of('finder/supplies', 'suppliesNamed');
/** What an owner may mean by 'new wipers' or 'PF47', best first. `numbers` are the ones that fit this car. */
export const findSupplies = (text: string, car: Kind, numbers: (supply: Supply) => string[]): Supply[] => suppliesNamed(text, car, suppliesFor(car).map(numbers));
