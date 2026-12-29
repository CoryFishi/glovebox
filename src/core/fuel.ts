import { core } from './core.ts';
import type { Entry, Fuel } from './records.ts';

/** From one full tank to the next. */
export interface Leg {
  /** The day of the fill-up that ended it. */
  on: string;
  km: number;
  liters: number;
  /** Liters per kilometer. */
  use: number;
}
/** Oldest first. `entries` are one car's, newest first. */
export const legsOf: (entries: readonly Entry[]) => Leg[] = core.of('fuel', 'legsOf');
/** Liters per kilometer over several legs, or `null` without any. */
export const averageUse: (legs: readonly Leg[]) => number | null = core.of('fuel', 'averageUse');
/** How much more the last tanks took than the ones before: 0.18 is 18% more. `null` as long as there are too few. */
export const trendOf: (legs: readonly Leg[]) => number | null = core.of('fuel', 'trendOf');
/** What a fill-up says about the fuel economy, before it is saved. */
export type Economy = 
/** `before` is the average of the tanks until then, if there were any. `isFar` if it is so far from it that a number may be wrong. */
{
  is: 'told';
  leg: Leg;
  before: number | null;
  isFar: boolean;
}
/** Not filled to the top, so nobody knows how much is missing. */
| {
  is: 'not-full';
}
/** No full tank before it to count from. */
| {
  is: 'first';
}
/** So soon after the last full tank that it says more about the pump than about the car. */
| {
  is: 'short';
  km: number;
}
/** No car does that, so another fill-up must be missing, or a number is wrong. */
| {
  is: 'odd';
  use: number;
}
/** The mileage is lower than at the last full tank. */
| {
  is: 'backwards';
};
/** The leg that the first of these fill-ups ended. They are one car's until then, newest first. Its day alone doesn't tell, because there can be two on one. */
export const legOf: (fills: readonly Fuel[]) => Leg | null = core.of('fuel', 'legOf');
/** `entries` are the car's without this fill-up, newest first. It needs a mileage. */
export const economyOf: (entries: readonly Entry[], fill: Fuel & {
  odometer: number;
}) => Economy = core.of('fuel', 'economyOf');
