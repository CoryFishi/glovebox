import type { Units } from '../core/format.ts';
import { verdictOf, type CarNow, type Verdict } from '../core/now.ts';
import { systemsNow, type Problem, type SystemNow } from '../core/places.ts';
import type { CheckUp } from '../core/records.ts';

/** The check-up a page is about, and what it says about the car. */
export interface Shown {
  checkUp: CheckUp;
  /** Newest first. */
  earlier: CheckUp[];
  /** The most serious first. */
  problems: Problem[];
  systems: SystemNow[];
  verdict: Verdict;
  /** 0 is the newest one. */
  index: number;
}

export function shownOf({ looks, checkUps, problems, verdict }: CarNow, index: number, units: Units): Shown | undefined {
  const [checkUp, ...earlier] = checkUps.slice(index);
  if (!checkUp) return undefined;
  const { problems: found, ...told } = index === 0 ? { problems, ...verdict } : verdictOf(looks, checkUps.slice(index), units);
  return { checkUp, earlier, problems: found, systems: systemsNow(checkUp, earlier, units, looks), verdict: told, index };
}
