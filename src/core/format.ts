import { core } from './core.ts';
import type { Unit } from './readings.ts';
import type { Money } from './records.ts';

export type Units = 'us' | 'metric';
/** The units people are used to where a language setting such as 'en-US' comes from. */
export const unitsFor: (locale: string) => Units = core.of('format', 'unitsFor');
export const formatReading: (id: string, value: number, unit: Unit, units: Units) => string = core.of('format', 'formatReading');
/** A sensor's lowest and highest, with the unit only once: "0.1 to 0.8 V". */
export const formatRange: (id: string, low: number, high: number, unit: Unit, units: Units) => string = core.of('format', 'formatRange');
/** The difference between the rounded values, so it adds up for whoever sees both. */
export const formatChange: (id: string, before: number, now: number, unit: Unit, units: Units) => string = core.of('format', 'formatChange');
export const formatDay: (at: string) => string = core.of('format', 'formatDay');
export const formatMoment: (at: string) => string = core.of('format', 'formatMoment');
export const distanceUnit: (units: Units) => string = core.of('format', 'distanceUnit');
export const volumeUnit: (units: Units) => string = core.of('format', 'volumeUnit');
/**
 * What somebody typed: '118,900', '10.612', '48,20' or '$48.20'. `null` if it isn't a number. With three digits
 * behind it, a comma parts thousands, and a point does only in a `whole` number such as the mileage, because
 * pumps show gallons with three decimals.
 */
export const parseNumber: (typed: string, whole?: boolean) => number | null = core.of('format', 'parseNumber');
export const NOT_A_MILEAGE = "Type the mileage as a number, such as 118,900.";
/** What the owner typed, in kilometers. A tenth is exact enough to get the same miles back. */
export const toKm: (distance: number, units: Units) => number = core.of('format', 'toKm');
/** In whole miles or kilometers, as they stand on the dashboard. */
export const fromKm: (km: number, units: Units) => number = core.of('format', 'fromKm');
export const toLiters: (volume: number, units: Units) => number = core.of('format', 'toLiters');
export const fromLiters: (liters: number, units: Units) => number = core.of('format', 'fromLiters');
/** '112,480 mi' */
export const formatDistance: (km: number, units: Units) => string = core.of('format', 'formatDistance');
/** For what is only an estimate: '112,000 mi', '1,300 mi' or '40 mi'. */
export const formatAbout: (km: number, units: Units) => string = core.of('format', 'formatAbout');
/** For the mileage of today, worked out from the last ones: '116,800 mi' */
export const formatGuess: (km: number, units: Units) => string = core.of('format', 'formatGuess');
/** '10.6 gal' */
export const formatVolume: (liters: number, units: Units) => string = core.of('format', 'formatVolume');
/** '27.4 mpg', where more is better, or '8.6 L/100 km', where less is. */
export const formatEconomy: (litersPerKm: number, units: Units) => string = core.of('format', 'formatEconomy');
/** '$48.20', and '$48' if there are no cents. */
export const formatMoney: ({ amount, currency }: Money) => string = core.of('format', 'formatMoney');
/** What people pay with where a language setting such as 'en-US' comes from. */
export const currencyFor: (locale: string) => string = core.of('format', 'currencyFor');
