import { core } from './core.ts';
import type { Care } from './care.ts';
import type { Units } from './format.ts';
import type { Looks } from './looks.ts';
import type { Problem } from './places.ts';
import type { CarRecord, CheckUp, Entry, GloveboxRecord, Paper } from './records.ts';
import type { Suggestion } from './suggestions.ts';

/** How a car is today. The page, the picture, the report and the connector all take it from here. */
export interface CarNow {
  car: CarRecord;
  looks: Looks;
  /** Everything about it, newest first. */
  entries: Entry[];
  /** Newest first. */
  checkUps: CheckUp[];
  /** Receipts, invoices and other files about it, the last one that came in first. */
  papers: Paper[];
  /** Those of them that nobody has made an entry from yet, or not from all of it, although the owner didn't say to just keep them. */
  waiting: Paper[];
  /** Whether it makes sense to offer a check-up. */
  takesAdapter: boolean;
  /** What the newest check-up found, the most serious first. */
  problems: Problem[];
  care: Care;
  /** What to do next, the most important first. */
  suggestions: Suggestion[];
  /** What the owner put off. */
  later: Suggestion[];
  verdict: Verdict;
}
/** Why a check-up isn't offered, where `takesAdapter` is false. */
export const whyNoCheckUp: ({ electric }: Looks) => string = core.of('now', 'whyNoCheckUp');
export interface Verdict {
  /** A few words. */
  text: string;
  /** Something may be wrong. */
  look: boolean;
}
export const carNow: (car: CarRecord, records: GloveboxRecord[], units: Units, today?: string) => CarNow = core.of('now', 'carNow');
/** How many receipts on papers that wait still need an answer. A paper that is about a single one doesn't say. */
export const asksOn: (waiting: readonly Paper[]) => number = core.of('now', 'asksOn');
/** The verdict of the first of these check-ups alone, whatever else is in the log. */
export const verdictOf: (looks: Looks, [checkUp, ...earlier]: readonly CheckUp[], units: Units) => Verdict & {
  problems: Problem[];
} = core.of('now', 'verdictOf');
