import { core } from '../core.ts';
import type { Care } from '../care.ts';
import type { Units } from '../format.ts';
import type { Fact } from '../models/index.ts';
import type { SharedCar } from './numbers.ts';
import type { Supply } from './supplies.ts';

/** What fits a car, as far as its manual or a maker's catalog says so. Nothing here is a guess from a similar car. */
export interface Fit {
  /** 'ACDelco PF47' */
  value: string;
  /** As in the facts of the manual. Missing for what the store has to be asked for. */
  tells?: Fact['tells'];
  /** What it is for, where the name of the part doesn't say it: 'Driver', 'Amount with a new filter'. */
  name?: string;
  /** What the car has to have for it, as long as nobody knows whether it does: 'the 3.4-liter V6', 'all-wheel drive'. */
  only?: string[];
  /** How many to buy, if the catalog says that the car takes several at once: '2' */
  amount?: string;
  note?: string;
  /** What fits just as well: its new number, or what another brand has for it. */
  or?: Fit[];
  /** Every car that takes this very number. */
  sharedWith?: SharedCar[];
  source: Source;
}
export interface Source {
  is: 'manual' | 'catalog';
  name: string;
  url: string;
}
export type Known = Pick<Care, 'model' | 'plan'>;
/** What is known about a part for this car, what to ask for first. With a job, only what the manual says there counts. */
export const fitsOf: (supply: Supply, { model, plan }: Known, job?: string) => Fit[] = core.of('finder/fits', 'fitsOf');
/** 'With the 3.4-liter V6 and all-wheel drive' */
export const onlyText: ({ only }: {
  only?: string[] | undefined;
}) => string | null = core.of('finder/fits', 'onlyText');
/** 'Inner, with the 3.4-liter V6'. `null` if there is only the one. */
export const labelOf: ({ name, only }: Pick<Fit, 'name' | 'only'>) => string | null = core.of('finder/fits', 'labelOf');
/**
 * What to ask the store for, if nothing about it is open: 'ACDelco PF47', '24 in (driver) and 19 in (passenger)'.
 * `null` if nobody knows, or if any of it depends on the engine or on which of several lights it is.
 */
export const clearFit: ({ jobs }: Supply, fits: readonly Fit[]) => string | null = core.of('finder/fits', 'clearFit');
/** What the store can give instead, if it is clear what fits: 'PF47E or WIX 51040' */
export const othersText: (supply: Supply, fits: readonly Fit[]) => string | null = core.of('finder/fits', 'othersText');
/** How much of it to buy, if nothing about that is open: '4.0 qt (3.8 L)', '6' */
export const amountOf: (fits: readonly Fit[]) => string | null = core.of('finder/fits', 'amountOf');
/** What to say for one part in one line: '4.0 qt of SAE 5W-30 that meets GM6094M'. `null` if nobody has written anything down. */
export const fitText: (supply: Supply, fits: readonly Fit[], units: Units) => string | null = core.of('finder/fits', 'fitText');
/** One thing to ask for, in two sizes. */
export interface Said {
  /** What to read out: 'ACDelco PF47', '4.0 qt of SAE 5W-30'. Empty if all of it reads as a sentence. */
  large: string;
  /** What belongs to it: 'that meets GM6094M', 'Driver', 'With the 3.4-liter V6'. */
  small: string;
}
/** The same as in `fitText`, for the eye. Nothing if nobody has written anything down. */
export const saidOf: (supply: Supply, fits: readonly Fit[], units: Units) => Said[] = core.of('finder/fits', 'saidOf');
/** It has none, or nobody can change it alone, whatever engine it is. */
export const isNone: (fits: readonly Fit[]) => boolean = core.of('finder/fits', 'isNone');
/** Whether the engine has to be known to say what fits. */
export const needsEngine: (fits: readonly Fit[], { model }: Known) => boolean = core.of('finder/fits', 'needsEngine');
/** The cars that take the very same number. Where several places have different lists, `labels` says which one is for what. */
export const sharedCars: (fits: readonly Fit[]) => {
  labels: string[];
  cars: SharedCar[];
}[] = core.of('finder/fits', 'sharedCars');
/** '2005–2009 Chevrolet Equinox with the 3.4-liter V6' */
export const carText: ({ make, model, from, to, engine }: SharedCar) => string = core.of('finder/fits', 'carText');
/** Everyone who says so, once. */
export const sourcesOf: (fits: readonly Fit[]) => Source[] = core.of('finder/fits', 'sourcesOf');
/** Everything known for the cars of this model, whatever engine they have. For the search and for reading receipts. */
export const valuesOf: (supply: Supply, { model }: Pick<Care, 'model'>) => string[] = core.of('finder/fits', 'valuesOf');
