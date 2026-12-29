import { fromKm, fromLiters, type Units } from '../../core/format.ts';
import type { Leg } from '../../core/fuel.ts';
import { daysBetween } from '../../core/days.ts';

/** Where everything stands in the small chart of the fuel economy. All places are in percent, from the left and from the top. */

export interface Plot {
  /** One for each leg, oldest first. */
  points: { x: number; y: number }[];
  /** Round numbers to read the height by. */
  lines: { y: number; value: number }[];
  average: number;
}

const STEPS = [0.2, 0.5, 1, 2, 5, 10, 20];
/** Smaller changes than this share are traffic and weather, and must not look like mountains. */
const CALM = 0.15;
/** Room above and below, so no point lies on the edge. */
const ROOM = 0.12;

/** `fromKm` gives whole miles, so it takes many of them to be exact. */
const FAR = 1_000_000;
/** The number that `formatEconomy` shows: miles per gallon, where more is better, or liters per 100 km, where less is. */
export const economyIn = (use: number, units: Units): number => (units === 'us' ? fromKm(FAR, 'us') / fromLiters(use * FAR, 'us') : fromLiters(use * 100, units));

/** `usual` is the average of all legs, also of those that are too old for the chart. */
export function plotOf(legs: readonly Leg[], usual: number, units: Units): Plot {
  const values = legs.map(({ use }) => economyIn(use, units));
  const average = economyIn(usual, units);
  const [low, high] = [Math.min(...values, average), Math.max(...values, average)];
  const height = Math.max(high - low, average * CALM) * (1 + 2 * ROOM);
  const bottom = (low + high - height) / 2;
  const yOf = (value: number) => 100 - ((value - bottom) / height) * 100;

  const linesBy = (step: number) => {
    const first = Math.ceil(bottom / step);
    return Array.from({ length: Math.floor((bottom + height) / step) - first + 1 }, (_, index) => (first + index) * step);
  };
  // One line alone doesn't tell how much is between two points, and more than three are crowded.
  const wide = STEPS.map(linesBy).findLast((some) => some.length > 1) ?? [];
  const lines = wide.length > 3 ? wide.filter((_, index) => index % 2 === 0) : wide;

  const start = legs[0]?.on ?? '';
  const days = daysBetween(start, legs.at(-1)?.on ?? start);
  return {
    points: legs.map(({ on }, index) => ({ x: days > 0 ? (daysBetween(start, on) / days) * 100 : 100, y: yOf(values[index]!) })),
    lines: lines.map((value) => ({ value: Math.round(value * 10) / 10, y: yOf(value) })),
    average: yOf(average),
  };
}

/** The point a pointer means. Of two on one day it is the later one. */
export function nearest(points: Plot['points'], x: number): number {
  return points.reduce((best, point, index) => (Math.abs(point.x - x) <= Math.abs(points[best]!.x - x) ? index : best), 0);
}
