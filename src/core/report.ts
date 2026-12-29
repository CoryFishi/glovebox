import { core } from './core.ts';
import type { Units } from './format.ts';
import type { CarNow } from './now.ts';
import type { CheckUp } from './records.ts';

interface Options {
  /** Puts the owner's request on top, for pasting into a chat. */
  ask?: boolean;
  /** What the owner wants to know, instead of what is asked by default. */
  question?: string;
  /** What belongs to this question. */
  about?: string | undefined;
}
/** Everything that is known about a car as text, the most important first. */
export const carReport: (now: CarNow, units: Units, { ask, question, about }?: Options) => string = core.of('report', 'carReport');
/** One of the car's check-ups, judged by those before it. The readings are left out where a table shows them anyway. */
export const checkUpText: (checkUp: CheckUp, now: CarNow, units: Units, withReadings?: boolean) => string = core.of('report', 'checkUpText');
export const engineText: ({ engine, warm }: CheckUp) => string = core.of('report', 'engineText');
/** What is different between two check-ups, and what was done to the car in between. */
export const comparisonText: (newer: CheckUp, older: CheckUp, now: CarNow, units: Units) => string = core.of('report', 'comparisonText');
