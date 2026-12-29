import { core } from './core.ts';
import type { Body, Drive, Kind } from './looks.ts';
import type { PlaceId } from './places.ts';
import type { Every } from './records.ts';

/** The work a car needs in its life, in words for owners who aren't mechanics. */
export type JobGroup = 'fluids' | 'filters' | 'engine' | 'wheels' | 'brakes' | 'electrical' | 'body' | 'checks' | 'papers';
export const JOB_GROUPS: readonly [id: JobGroup, name: string][] = core.constant('jobs', 'JOB_GROUPS');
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
export const HYBRID_CAREFUL = "A silent hybrid can start its engine by itself. Switch the car off until READY goes out, and keep the key 20 feet (6 m) away. Don\u2019t touch the orange cables, because they carry high voltage.";
export const ELECTRIC_CAREFUL = "An electric car makes no sound, even when it is ready to drive. Switch it off, and keep the key 20 feet (6 m) away. Don\u2019t touch the orange cables, because they carry high voltage.";
export type JobId =
 | 'look-over' | 'brake-check' | 'chassis-check' | 'cooling-check' | 'exhaust-check' | 'belt-check' | 'battery-check' | 'seat-belts' | 'oil'
 | 'oil-top-up' | 'coolant' | 'coolant-top-up' | 'brake-fluid' | 'transmission-fluid' | 'steering-fluid' | 'axle-fluid' | 'hybrid-coolant'
 | 'washer-fluid' | 'air-filter' | 'cabin-filter' | 'fuel-filter' | 'spark-plugs' | 'drive-belt' | 'timing-belt' | 'throttle-cleaning'
 | 'tire-pressure' | 'tire-rotation' | 'tire-swap' | 'new-tires' | 'alignment' | 'wheel-balance' | 'front-pads' | 'rear-pads' | 'battery' | 'bulb'
 | 'key-battery' | 'software' | 'wipers' | 'hinges' | 'underbody' | 'air-conditioning' | 'registration' | 'inspection' | 'insurance' | 'recall';
export interface Job extends About {
  id: JobId;
}
/** `null` for a job a newer version added. */
export const jobOf: (id: string) => Job | null = core.of('jobs', 'jobOf');
/** Every job that a car like this can need. */
export const jobsFor: (car: Kind) => Job[] = core.of('jobs', 'jobsFor');
/** A job as this car needs it, or as others do if it needs none of it. */
export const jobFor: (id: string, car: Kind) => Job | null = core.of('jobs', 'jobFor');
/** What to know before anybody touches these places in a car like this. */
export const carefulAt: (places: readonly PlaceId[], car: Pick<Kind, 'engine' | 'electric' | 'power'>) => string | null = core.of('jobs', 'carefulAt');
/** What to know before the job is done on a car like this. */
export const carefulOf: ({ effort, places, steps, careful }: Job, car: Pick<Kind, 'engine' | 'electric' | 'power'>) => string[] = core.of('jobs', 'carefulOf');
/** They say that something was done, but not what. "New" also goes with a noise, so it says less. */
export const DOING = "put replace replaced replacing change changed changing install installed fixed repaired did done added swapped";
export const NEW = "new old";
/** What it is about: 'wipers' for 'put on new wipers'. */
export const thingIn: (text: string) => string = core.of('jobs', 'thingIn');
/** What an owner may mean by 'new wipers', best first. All of them for an empty text. */
export const findJobs: (text: string, car: Kind) => Job[] = core.of('jobs', 'findJobs');
