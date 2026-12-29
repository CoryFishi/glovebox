import { rank } from './find.ts';
import type { JobId } from './jobs.ts';
import { adviceFor, driveOf, type Drive, type Kind } from './looks.ts';
import { placesOf, systemOf, type PlaceId } from './places.ts';
import { SYMPTOMS } from './symptom-list.ts';

/** What owners hear, feel, smell and see, and what is usually behind it. A common cause, never a verdict. */

export type SymptomGroup = 'noise' | 'feel' | 'start' | 'light' | 'leak' | 'smell' | 'climate' | 'electric';

export const SYMPTOM_GROUPS: readonly [id: SymptomGroup, name: string][] = [
  ['noise', 'A noise'],
  ['feel', 'It drives differently'],
  ['start', 'It won’t start or stalls'],
  ['light', 'A warning light'],
  ['leak', 'A leak or smoke'],
  ['smell', 'A smell'],
  ['climate', 'Heat or air conditioning'],
  ['electric', 'Lights, windows, electronics'],
];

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
  driving: { advice: 'stop' | 'soon'; text: string } | null;
  /** Whether the car's computer can know about it, so a check-up is worth the walk. */
  checkUp: 'helps' | 'blind';
  /** Only these cars can have it. */
  drives?: readonly Drive[];
}

export type SymptomId = keyof typeof SYMPTOMS;
export interface Symptom extends About {
  id: SymptomId;
}

const ALL = Object.entries<About>(SYMPTOMS).map(([id, symptom]): Symptom => ({ id: id as SymptomId, ...symptom }));

/** `null` for a symptom a newer version added. */
export const symptomOf = (id: string): Symptom | null => ALL.find((symptom) => symptom.id === id) ?? null;

/** With one suspect left, a symptom is about something that an electric car doesn't have. */
export const symptomsFor = (car: Kind): Symptom[] =>
  ALL.filter((symptom) => (symptom.drives?.includes(driveOf(car)) ?? true) && (!car.electric || causesFor(symptom, car).length > 1));

/** What can be behind it in this car. */
export function causesFor({ causes }: Symptom, car: Kind): Cause[] {
  const places = new Set(placesOf(car).map(({ id }) => id));
  const drive = driveOf(car);
  // A hybrid pickup has a hybrid battery, but there is no picture of it.
  const isUndrawn = (place: PlaceId) => drive === 'hybrid' && !places.has(place) && systemOf(place) === 'hybrid';
  return causes
    .filter(({ place, drives }) => (!place || places.has(place) || isUndrawn(place)) && (drives?.includes(drive) ?? true))
    .map(({ check, place, drives: _, ...cause }) => ({ ...cause, place: place && isUndrawn(place) ? null : place, ...(check && { check: adviceFor(check, car) }) }));
}

/** Their advice is to turn the car off and leave it off, and a check-up would tempt somebody to start it again. */
const CAR_OFF: SymptomId[] = ['oil-light', 'temperature-light', 'smoke-white', 'steam', 'smell-fuel'];

/**
 * Whether a check-up can tell more about it now. `standing`: with the ignition on and the engine off. The car has
 * stored why the light flashes, and every minute it runs like that does damage.
 */
export function checkUpFor({ id, checkUp }: Pick<Symptom, 'id' | 'checkUp'>): 'yes' | 'standing' | 'later' | 'blind' {
  if (checkUp === 'blind') return 'blind';
  if (CAR_OFF.includes(id)) return 'later';
  return id === 'check-engine-flashing' ? 'standing' : 'yes';
}

const GROUP_NAMES = new Map(SYMPTOM_GROUPS);

/** What an owner may mean by 'squeeking brakes', best first. All of them for an empty text. */
export const findSymptoms = (text: string, car: Kind): Symptom[] =>
  rank(text, symptomsFor(car), ({ group, name, words, causes }) => [
    [name, 4],
    [words.join(' '), 3],
    [GROUP_NAMES.get(group) ?? '', 1],
    [causes.map((cause) => cause.text).join(' '), 1],
  ]);
