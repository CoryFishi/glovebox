import { core } from './core.ts';
import type { Units } from './format.ts';
import type { CheckUp, CodeList } from './records.ts';

export interface CodeNow {
  code: string;
  meaning: string;
  /** The most serious list it is on. */
  state: CodeList;
  /** When it was first seen, going back through check-ups that all had it. */
  since: string;
}
export interface Finding {
  text: string;
  /** Needs attention, as opposed to being good to know. */
  look: boolean;
}
/** What a rule of thumb can notice. stories.ts has a story for each, so the names stay as they are. */
export type Rule = 'lean' | 'rich' | 'overheating' | 'overcharging' | 'not-charging' | 'low-battery' | 'lost-codes';
export interface Noticed {
  rule: Rule;
  text: string;
  /** What gave it away, such as '244 °F'. */
  value: string;
  /** The side of the engine, if it is about one. */
  bank: number | null;
}
export interface Change {
  id: string;
  before: number;
  now: number;
  /** The check-up the change is measured from. */
  from: CheckUp;
  /** How many check-ups in a row it has moved the same way, this one included. */
  steps: number;
}
export const codesOf: (checkUp: CheckUp) => Map<string, CodeList> = core.of('compare', 'codesOf');
/** The kinds of codes the car should have told about but didn't. There may be some. */
export const untold: ({ car, codes }: CheckUp) => CodeList[] = core.of('compare', 'untold');
/** `earlier` is newest first, here and everywhere below. */
export const codesNow: (checkUp: CheckUp, earlier: CheckUp[]) => CodeNow[] = core.of('compare', 'codesNow');
/**
 * Readings only compare if the engine was doing the same thing. A cold engine
 * or a driving one gives different numbers without anything being wrong.
 */
export const alike: (a: CheckUp, b: CheckUp) => boolean = core.of('compare', 'alike');
/**
 * The readings that moved enough to mention. A slow creep counts as one change
 * from where it began, so it can't hide by staying small each time.
 */
export const changesOf: (checkUp: CheckUp, earlier: CheckUp[]) => Change[] = core.of('compare', 'changesOf');
/** Everything that stands out besides the codes: first what needs attention, then what changed. */
export const findingsOf: (checkUp: CheckUp, earlier: CheckUp[], units: Units) => Finding[] = core.of('compare', 'findingsOf');
/** Where the rules of thumb begin, in %, °C and V. The page draws the usual ranges from the same numbers. */
export const LIMITS: {
  trim: number;
  coolant: number;
  charging: number;
  overcharging: number;
  resting: number;
} = core.constant('compare', 'LIMITS');
export const rulesOfThumb: (checkUp: CheckUp, units: Units) => Noticed[] = core.of('compare', 'rulesOfThumb');
export const headlineOf: (checkUp: CheckUp, earlier: CheckUp[], units: Units) => Finding = core.of('compare', 'headlineOf');
