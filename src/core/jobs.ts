import { rank, saysNothing } from './find.ts';
import { JOBS } from './job-list.ts';
import { adviceFor, driveOf, type Body, type Drive, type Kind } from './looks.ts';
import { placesOf, type PlaceId } from './places.ts';
import type { Every } from './records.ts';

/** The work a car needs in its life, in words for owners who aren't mechanics. */

export type JobGroup = 'fluids' | 'filters' | 'engine' | 'wheels' | 'brakes' | 'electrical' | 'body' | 'checks' | 'papers';

export const JOB_GROUPS: readonly [id: JobGroup, name: string][] = [
  ['checks', 'Checks'],
  ['fluids', 'Oil and fluids'],
  ['filters', 'Filters'],
  ['engine', 'Engine'],
  ['wheels', 'Wheels and tires'],
  ['brakes', 'Brakes'],
  ['electrical', 'Battery and lights'],
  ['body', 'Body and comfort'],
  ['papers', 'Paperwork'],
];

/** Who can do it: anyone, someone with a few tools, someone with experience, or a shop. */
export type Effort = 'easy' | 'some' | 'hard' | 'shop';

export interface Step {
  text: string;
  /** Lights up in the car while the owner is on this step. */
  place?: PlaceId;
}

export interface About {
  group: JobGroup;
  /** What there is to do: 'Change the oil and filter'. */
  name: string;
  /** How it reads once it is done: 'Oil and filter changed'. */
  done: string;
  /** For a list or a label in the picture: 'Oil change'. */
  short: string;
  /** What else owners, shops and receipts call it. Only for the search. */
  words: string[];
  /** Why it matters, in one or two sentences. */
  why: string;
  effort: Effort;
  /** Parts and tools. Empty if a shop does it. */
  needs: string[];
  /** Empty if it isn't a job for home. */
  steps: Step[];
  /** What could hurt the owner or the car. If a shop does it, also what to ask for there. */
  careful: string[];
  /** How to notice that it is time, whatever the plan says. */
  signs: string[];
  /** Where it is. Empty for paperwork and for what the drawn car doesn't show. */
  places: PlaceId[];
  /**
   * A rule of thumb for cars without a schedule in src/core/models. Every car like that gets
   * it in its plan, so it is missing if makers differ too much or only some cars have the part.
   */
  every?: Every;
  /** Only these cars have it. */
  drives?: readonly Drive[];
  bodies?: readonly Body[];
}

/** For every hands-on job under the hood of such a car. */
export const HYBRID_CAREFUL =
  'A silent hybrid can start its engine by itself. Switch the car off until READY goes out, and keep the key 20 feet (6 m) away. Don’t touch the orange cables, because they carry high voltage.';
export const ELECTRIC_CAREFUL =
  'An electric car makes no sound, even when it is ready to drive. Switch it off, and keep the key 20 feet (6 m) away. Don’t touch the orange cables, because they carry high voltage.';

export type JobId = keyof typeof JOBS;
export interface Job extends About {
  id: JobId;
}

const ALL = Object.entries<About>(JOBS).map(([id, job]): Job => ({ id: id as JobId, ...job }));

/** New tires don't have to be rotated or balanced for a while, whenever that was last done. */
const STARTED_OVER: Partial<Record<string, JobId>> = { 'tire-rotation': 'new-tires', 'wheel-balance': 'new-tires', 'battery-check': 'battery', 'belt-check': 'drive-belt' };

/** Whether this work means that the job is done for now. */
export const isDoneWith = (job: string, { jobs }: { jobs: readonly string[] }): boolean => jobs.some((one) => one === job || one === STARTED_OVER[job]);

/** `null` for a job a newer version added. */
export const jobOf = (id: string): Job | null => ALL.find((job) => job.id === id) ?? null;

/** Every job that a car like this can need. */
export const jobsFor = (car: Kind): Job[] =>
  ALL.filter(({ drives, bodies }) => (drives?.includes(driveOf(car)) ?? true) && (bodies?.includes(car.body) ?? true)).flatMap((job) =>
    car.electric
      ? withoutEngine(job, car)
      : {
          ...job,
          ...drawnIn(job, car),
          careful: job.careful.flatMap((text) => adviceFor(text, car) || []),
        },
  );

/** A job as this car needs it, or as others do if it needs none of it. */
export const jobFor = (id: string, car: Kind): Job | null => jobsFor(car).find((job) => job.id === id) ?? jobOf(id);

/** Its places and steps, without pointing to what the picture of this car doesn't have. */
function drawnIn({ places, steps }: Job, car: Kind): Pick<Job, 'places' | 'steps'> {
  const has = new Set(placesOf(car).map(({ id }) => id));
  return {
    places: places.filter((place) => has.has(place)),
    steps: steps.map(({ place, text }) => ({ text: adviceFor(text, car), ...(place && has.has(place) && { place }) })),
  };
}

/** What is left of a job for a car without an engine, if anything is. */
function withoutEngine(job: Job, car: Kind): Job | [] {
  const has = new Set(placesOf(car).map(({ id }) => id));
  const places = job.places.filter((place) => has.has(place));
  if (job.places.length > 0 && places.length === 0) return [];
  return { ...job, places, steps: job.steps.filter(({ place }) => !place || has.has(place)), signs: job.signs.filter((sign) => !/\bengine\b/i.test(sign)) };
}

/** Where a hybrid's engine or its high voltage is close to the hands. */
const ENGINE_OR_VOLTAGE: readonly PlaceId[] = [
  'engine', 'coils', 'crank-sensor', 'cam-sensor', 'valve-timing', 'knock-sensor', 'oil-sensor', 'oil', 'oil-filter', 'drive-belt',
  'air-filter', 'air-flow-sensor', 'intake-hose', 'throttle', 'intake-manifold', 'pressure-sensor', 'fuel-line', 'injectors', 'purge-valve',
  'vapor-lines', 'exhaust-manifold', 'front-oxygen', 'catalyst', 'rear-oxygen', 'exhaust-pipe', 'recirculation', 'air-pump', 'radiator', 'fan', 'coolant-hoses', 'coolant-tank', 'thermostat', 'coolant-sensor',
  'battery', 'alternator', 'starter', 'fuses', 'ground', 'wiring', 'engine-computer', 'transmission', 'speed-sensor', 'motor', 'inverter', 'hybrid-battery',
  'high-voltage-cables', 'brake-fluid', 'washer-fluid', 'air-conditioning',
];

/** What to know before anybody touches these places in a car like this. */
export function carefulAt(places: readonly PlaceId[], car: Pick<Kind, 'engine' | 'electric' | 'power'>): string | null {
  const drive = driveOf(car);
  const text = drive === 'electric' ? ELECTRIC_CAREFUL : drive === 'hybrid' ? HYBRID_CAREFUL : null;
  return places.some((place) => ENGINE_OR_VOLTAGE.includes(place)) ? text : null;
}

/** What to know before the job is done on a car like this. */
export function carefulOf({ effort, places, steps, careful }: Job, car: Pick<Kind, 'engine' | 'electric' | 'power'>): string[] {
  const first = effort === 'shop' ? null : carefulAt([...places, ...steps.flatMap(({ place }) => place ?? [])], car);
  return first ? [first, ...careful] : careful;
}

/** They say that something was done, but not what. "New" also goes with a noise, so it says less. */
export const DOING = 'put replace replaced replacing change changed changing install installed fixed repaired did done added swapped';
export const NEW = 'new old';
const DOING_WORDS = new RegExp(`\\b(?:${`${DOING} ${NEW}`.replaceAll(' ', '|')})\\b`, 'gi');

/** What it is about: 'wipers' for 'put on new wipers'. */
export function thingIn(text: string): string {
  const thing = text.replace(DOING_WORDS, ' ');
  return saysNothing(thing) ? text : thing;
}

const GROUP_NAMES = new Map(JOB_GROUPS);
const textsOf = ({ group, name, done, short, words }: Job): [string, number][] => [
  [name, 4],
  [short, 4],
  [done, 3],
  [words.join(' '), 3],
  [GROUP_NAMES.get(group) ?? '', 1],
];

/** Whichever of these an owner takes for putting in a new one, the job may be called by another. */
const RENEWED = /\b(?:put|replac\w+|chang\w+|install\w*|swap\w*|new)\b/i;

/** What an owner may mean by 'new wipers', best first. All of them for an empty text. */
export const findJobs = (text: string, car: Kind): Job[] =>
  // Otherwise the word "new" alone would bring up the new tires as well.
  rank(RENEWED.test(text) ? `${text} new replaced changed` : text, rank(thingIn(text), jobsFor(car), textsOf), textsOf);
