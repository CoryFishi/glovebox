import { core } from './core.ts';
import type { JobId } from './jobs.ts';
import type { Drive, Kind } from './looks.ts';
import type { PlaceId } from './places.ts';

/** What owners hear, feel, smell and see, and what is usually behind it. A common cause, never a verdict. */
export type SymptomGroup = 'noise' | 'feel' | 'start' | 'light' | 'leak' | 'smell' | 'climate' | 'electric';
export const SYMPTOM_GROUPS: readonly [id: SymptomGroup, name: string][] = core.constant('symptoms', 'SYMPTOM_GROUPS');
export interface Cause {
  /** 'Worn brake pads' */
  text: string;
  /** `null` if the 3D car has no such part. */
  place: PlaceId | null;
  /** How the owner can tell without special tools. Missing if that takes a shop. */
  check?: string;
  /** What usually fixes it, if jobs.ts has it. */
  job?: JobId;
  /** Missing if every car that has the place can have it. */
  drives?: readonly Drive[];
}
export interface About {
  group: SymptomGroup;
  /** In the owner's words: 'Squeals when braking'. */
  name: string;
  /** Other words for the same thing. Only for the search. */
  words: string[];
  /** What it usually means, in one or two sentences. */
  means: string;
  /**
  * The easiest and cheapest to check first. A car without the place of a cause
  * can't have it, but the first one has to fit every car with this symptom.
  */
  causes: Cause[];
  /** Only where it is well established. */
  driving: {
    advice: 'stop' | 'soon';
    text: string;
  } | null;
  /** Whether the car's computer can know about it, so a check-up is worth the walk. */
  checkUp: 'helps' | 'blind';
  /** Only these cars can have it. */
  drives?: readonly Drive[];
}
export type SymptomId =
 | 'brake-squeal' | 'brake-grind' | 'bump-clunk' | 'belt-squeal' | 'wheel-hum' | 'wind-noise' | 'engine-tick' | 'under-rattle' | 'turn-click'
 | 'loud-exhaust' | 'engine-knock' | 'hood-hiss' | 'steering-whine' | 'speed-shake' | 'brake-shake' | 'rough-idle' | 'pulls-aside' | 'hesitates'
 | 'no-power' | 'more-fuel' | 'rough-shifts' | 'soft-pedal' | 'heavy-steering' | 'hard-pedal' | 'gas-pedal-sticks' | 'no-start-click'
 | 'no-start-silent' | 'no-start-cranks' | 'hard-start' | 'stalls-stopped' | 'stalls-driving' | 'check-engine' | 'check-engine-flashing'
 | 'tire-light' | 'battery-light' | 'oil-light' | 'brake-light' | 'abs-light' | 'temperature-light' | 'airbag-light' | 'hybrid-warning' | 'leak-water'
 | 'leak-oil' | 'uses-oil' | 'leak-coolant' | 'loses-coolant' | 'leak-red' | 'leak-fuel' | 'leak-brake' | 'smoke-white' | 'smoke-blue' | 'smoke-black'
 | 'steam' | 'smell-musty' | 'smell-fuel' | 'smell-burning' | 'smell-burning-oil' | 'smell-eggs' | 'smell-sweet' | 'smell-exhaust' | 'ac-warm'
 | 'heat-cold' | 'windows-fog' | 'vents-weak' | 'battery-dead' | 'light-out' | 'wipers-bad' | 'window-stuck' | 'key-dead' | 'lights-dim';
export interface Symptom extends About {
  id: SymptomId;
}
const known = new Map<string, Symptom>();
/** There is one object for each symptom, however often it is asked for. */
function same(symptom: Symptom): Symptom {
  if (!known.has(symptom.id)) known.set(symptom.id, symptom);
  return known.get(symptom.id)!;
}
const oneOf: (id: string) => Symptom | null = core.of('symptoms', 'symptomOf');
const allFor: (car: Kind) => Symptom[] = core.of('symptoms', 'symptomsFor');
const allFound: (text: string, car: Kind) => Symptom[] = core.of('symptoms', 'findSymptoms');
/** `null` for a symptom a newer version added. */
export function symptomOf(id: string): Symptom | null {
  const symptom = known.get(id) ?? oneOf(id);
  return symptom && same(symptom);
}
/** With one suspect left, a symptom is about something that an electric car doesn't have. */
export const symptomsFor = (car: Kind): Symptom[] => allFor(car).map(same);
/** What can be behind it in this car. */
export const causesFor: ({ causes }: Symptom, car: Kind) => Cause[] = core.of('symptoms', 'causesFor');
/**
 * Whether a check-up can tell more about it now. `standing`: with the ignition on and the engine off. The car has
 * stored why the light flashes, and every minute it runs like that does damage.
 */
export const checkUpFor: ({ id, checkUp }: Pick<Symptom, 'id' | 'checkUp'>) => 'yes' | 'standing' | 'later' | 'blind' = core.of('symptoms', 'checkUpFor');
/** What an owner may mean by 'squeeking brakes', best first. All of them for an empty text. */
export const findSymptoms = (text: string, car: Kind): Symptom[] => allFound(text, car).map(same);
