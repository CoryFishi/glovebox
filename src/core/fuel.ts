import { entriesOf, only, type Entry, type Fuel } from './records.ts';

/** From one full tank to the next. */
export interface Leg {
  /** The day of the fill-up that ended it. */
  on: string;
  km: number;
  liters: number;
  /** Liters per kilometer. */
  use: number;
}

/** Shorter legs say more about how full the tank got than about the car. */
const SHORTEST = 80;
/** Beyond this, a fill-up is missing from the log. */
const PLAUSIBLE = { least: 0.02, most: 0.5 };

/** Oldest first. `entries` are one car's, newest first. */
export function legsOf(entries: readonly Entry[]): Leg[] {
  const legs: Leg[] = [];
  let start: Fuel | null = null;
  let liters = 0;
  for (const fill of only(entries, 'fuel').reverse()) {
    if (start) liters += fill.liters;
    if (!fill.full || fill.odometer === undefined) continue;
    const km = start?.odometer === undefined ? 0 : fill.odometer - start.odometer;
    if (start && km > 0 && km < SHORTEST) continue;
    const use = liters / km;
    if (km > 0 && use >= PLAUSIBLE.least && use <= PLAUSIBLE.most) legs.push({ on: fill.on, km, liters, use });
    start = fill;
    liters = 0;
  }
  return legs;
}

/** Liters per kilometer over several legs, or `null` without any. */
export function averageUse(legs: readonly Leg[]): number | null {
  const km = legs.reduce((sum, leg) => sum + leg.km, 0);
  return km > 0 ? legs.reduce((sum, leg) => sum + leg.liters, 0) / km : null;
}

const NEWEST = 3;
const ENOUGH = 4;

/** How much more the last tanks took than the ones before: 0.18 is 18% more. `null` as long as there are too few. */
export function trendOf(legs: readonly Leg[]): number | null {
  if (legs.length < NEWEST + ENOUGH) return null;
  const before = averageUse(legs.slice(0, -NEWEST));
  const now = averageUse(legs.slice(-NEWEST));
  return before && now ? now / before - 1 : null;
}

/** What a fill-up says about the fuel economy, before it is saved. */
export type Economy =
  /** `before` is the average of the tanks until then, if there were any. `isFar` if it is so far from it that a number may be wrong. */
  | { is: 'told'; leg: Leg; before: number | null; isFar: boolean }
  /** Not filled to the top, so nobody knows how much is missing. */
  | { is: 'not-full' }
  /** No full tank before it to count from. */
  | { is: 'first' }
  /** So soon after the last full tank that it says more about the pump than about the car. */
  | { is: 'short'; km: number }
  /** No car does that, so another fill-up must be missing, or a number is wrong. */
  | { is: 'odd'; use: number }
  /** The mileage is lower than at the last full tank. */
  | { is: 'backwards' };

/** Towing, frost and short trips together can make this much of a difference. */
const FAR = 1.6;

/** The leg that the first of these fill-ups ended. They are one car's until then, newest first. Its day alone doesn't tell, because there can be two on one. */
export function legOf(fills: readonly Fuel[]): Leg | null {
  const legs = legsOf(fills);
  return legs.length > legsOf(fills.slice(1)).length ? legs.at(-1)! : null;
}

/** `entries` are the car's without this fill-up, newest first. It needs a mileage. */
export function economyOf(entries: readonly Entry[], fill: Fuel & { odometer: number }): Economy {
  if (!fill.full) return { is: 'not-full' };
  const all = entriesOf([...entries, fill], fill.car);
  const earlier = only(all.slice(all.indexOf(fill) + 1), 'fuel');
  const start = earlier.findIndex(({ full, odometer }) => full && odometer !== undefined);
  const last = earlier[start];
  if (last?.odometer === undefined) return { is: 'first' };

  const leg = legOf([fill, ...earlier]);
  if (leg) {
    const before = averageUse(legsOf(earlier));
    return { is: 'told', leg, before, isFar: before !== null && Math.max(leg.use / before, before / leg.use) > FAR };
  }
  const km = fill.odometer - last.odometer;
  if (km <= 0) return { is: 'backwards' };
  const liters = [fill, ...earlier.slice(0, start)].reduce((sum, one) => sum + one.liters, 0);
  return km < SHORTEST ? { is: 'short', km } : { is: 'odd', use: liters / km };
}
