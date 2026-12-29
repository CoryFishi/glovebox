import type { Care } from '../care.ts';
import { rank } from '../find.ts';
import type { Units } from '../format.ts';
import type { JobId } from '../jobs.ts';
import type { Fact, Model } from '../models/index.ts';
import { factParts } from '../models/value.ts';
import { listed, lower } from '../words.ts';
import { NUMBERS, type PartNumber, type SharedCar } from './numbers.ts';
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

const DRIVES = { 'two-wheel': 'two-wheel drive', 'four-wheel': 'all-wheel drive' } as const;

/** What is known about a part for this car, what to ask for first. With a job, only what the manual says there counts. */
export function fitsOf(supply: Supply, { model, plan }: Known, job?: string): Fit[] {
  if (!model) return [];
  const known = model.engines.some(({ id }) => id === plan?.engine);
  const goes = ({ engine }: { engine?: string }) => !engine || !known || engine === plan?.engine;
  const onlyWith = ({ engine, drive }: { engine?: string; drive?: keyof typeof DRIVES }) => {
    const which = known ? undefined : model.engines.find(({ id }) => id === engine)?.name;
    // Nobody can tell Glovebox yet which wheels are driven.
    const only = [...(which ? [`the ${which}`] : []), ...(drive ? [DRIVES[drive]] : [])];
    return only.length > 0 ? { only } : {};
  };

  const manual: Source = { is: 'manual', name: `the owner’s manual of the ${model.name}`, url: model.manual.url };
  const own = factsAbout(supply, model, job).filter(goes).map((fact): Fit => ({
    value: fact.value, ...(fact.tells && { tells: fact.tells }), ...nameOf(fact, supply), ...onlyWith(fact), source: manual,
  }));
  for (const one of (NUMBERS[model.name] ?? []).filter((one) => one.supply === supply.id && goes(one))) {
    const fit = { ...fromCatalog(one), ...onlyWith(one) };
    const same = wanted(own).find(({ value, name, only }) => (one.insteadOf ? value === one.insteadOf : name === fit.name && String(only) === String(fit.only)));
    if (!same) own.push(fit);
    // Of another brand, the car takes just as many.
    else Object.assign(same, { or: [...(same.or ?? []), fit] }, !same.amount && fit.amount && { amount: fit.amount });
  }
  return own.sort((a, b) => Number(!!a.tells) - Number(!!b.tells));
}

const fromCatalog = ({ value, where, amount, note, sharedWith, sources: [source = { name: 'the catalog of its maker', url: '' }] }: PartNumber): Fit => ({
  value, ...(where && { name: where }), ...(amount && { amount }), ...(note && { note }), ...(sharedWith && { sharedWith }), source: { is: 'catalog', ...source },
});

/** What the manual says about it, each thing once. An amount only goes for the job it stands at. */
function factsAbout(supply: Supply, model: Model, job: string | undefined): Fact[] {
  const names = ({ supply: about }: Fact) => (Array.isArray(about) ? about : [about]).includes(supply.id);
  const here = job ? (model.facts[job as JobId] ?? []).filter(names) : [];
  if (here.length > 0) return here;
  const all = Object.values(model.facts).flat().filter(names);
  const once = all.filter((fact, index) => all.findIndex(({ value, name, engine }) => value === fact.value && name === fact.name && engine === fact.engine) === index);
  return job ? once.filter(({ tells }) => tells !== 'amount') : once;
}

/** 'Filter' says nothing new about an oil filter, but 'Driver' does about wiper blades. */
function nameOf({ name, tells }: Fact, supply: Supply): Pick<Fit, 'name'> {
  const isIn = (word: string) => rank(word, [supply.name], (text) => [[text, 1]]).length > 0;
  if (!tells && name === 'Size') return {};
  return tells === 'amount' || !name.split(/[^\w-]+/).every(isIn) ? { name } : {};
}

/** What to ask for. */
const wanted = (fits: readonly Fit[]) => fits.filter(({ tells }) => !tells);
const isSure = ({ only }: Fit) => !only;
/** 'With the 3.4-liter V6 and all-wheel drive' */
export const onlyText = ({ only = [] }: { only?: string[] | undefined }): string | null => (only.length > 0 ? `With ${only.join(' and ')}` : null);
/** 'Inner, with the 3.4-liter V6'. `null` if there is only the one. */
export function labelOf({ name, only }: Pick<Fit, 'name' | 'only'>): string | null {
  const needs = onlyText({ only });
  return name && needs ? `${name}, ${lower(needs)}` : (name ?? needs);
}

/**
 * What to ask the store for, if nothing about it is open: 'ACDelco PF47', '24 in (driver) and 19 in (passenger)'.
 * `null` if nobody knows, or if any of it depends on the engine or on which of several lights it is.
 */
export function clearFit({ jobs }: Supply, fits: readonly Fit[]): string | null {
  const [first, ...others] = sureOnes(fits);
  if (!first) return null;
  if (others.length === 0) return first.value;
  // A job that takes a new one every time takes all of them. For any other, the owner knows which one is broken.
  return jobs.length > 0 ? listed([first, ...others].map(named)) : null;
}

/** One for each place it goes to. None at all if one of them is open: the outer tie rod end alone would hide that there is an inner one. */
function sureOnes(fits: readonly Fit[]): Fit[] {
  const names = [...new Set(wanted(fits).map(({ name }) => name))];
  // Of the ones with the same name, the first is enough, because the others do the same.
  const sure = names.flatMap((name) => wanted(fits).find((fit) => fit.name === name && isSure(fit)) ?? []);
  return sure.length === names.length ? sure : [];
}

const named = ({ value, name }: Pick<Fit, 'value' | 'name'>) => (name ? `${value} (${lower(name)})` : value);

/** 'ACDelco ' */
const brandOf = (value: string) => /^[\p{L}-]+ (?=\S*\d)/u.exec(value)?.[0] ?? '';

/** What the store can give instead, if it is clear what fits: 'PF47E or WIX 51040' */
export function othersText(supply: Supply, fits: readonly Fit[]): string | null {
  if (!clearFit(supply, fits)) return null;
  const own = sureOnes(fits);
  // A brand that has only the driver's side is no replacement for both.
  const complete = Math.min(...own.map(({ or = [] }) => or.length));
  const others = Array.from({ length: complete }, (_, index) => listed(own.map(({ value, name, or = [] }) => {
    const other = or[index]!;
    const brand = brandOf(value);
    return named({ ...(name && { name }), value: brand && other.value.startsWith(brand) ? other.value.slice(brand.length) : other.value });
  })));
  return others.length > 0 ? others.join(' or ') : null;
}

/** '4.0 qt', or '6' if it is a number of pieces. */
export function amountIn(amount: string, units: Units): string {
  const { head, unit } = factParts(amount, units);
  return unit ? `${head} ${unit}` : head;
}

/** How much of it to buy, if nothing about that is open: '4.0 qt (3.8 L)', '6' */
export function amountOf(fits: readonly Fit[]): string | null {
  const [first, ...others] = wanted(fits);
  return fits.find((fit) => fit.tells === 'amount' && isSure(fit))?.value ?? (first && others.length === 0 && isSure(first) ? first.amount : null) ?? null;
}

/** What to ask for, each with how much of it goes in, and the amounts that stand for themselves. */
function askedIn(fits: readonly Fit[]): { asked: { fit: Fit; amount: string | undefined }[]; amounts: Fit[] } {
  const amounts = fits.filter(({ tells }) => tells === 'amount');
  const all = wanted(fits);
  // Nobody can say how the amount spreads over a driver's and a passenger's one.
  const isOneKind = all.every(({ name }) => name === all[0]?.name);
  const told = ({ only }: Fit) => (isOneKind ? (amounts.find((amount) => String(amount.only) === String(only)) ?? amounts.find(isSure)) : undefined);
  const used = new Set(all.map(told));
  return { asked: all.map((fit) => ({ fit, amount: told(fit)?.value ?? fit.amount })), amounts: amounts.filter((amount) => !used.has(amount)) };
}

/** What to say for one part in one line: '4.0 qt of SAE 5W-30 that meets GM6094M'. `null` if nobody has written anything down. */
export function fitText(supply: Supply, fits: readonly Fit[], units: Units): string | null {
  const { asked, amounts } = askedIn(fits);
  const [first] = asked;
  const withAmount = (what: string, amount: string | undefined) => (amount ? together(amountIn(amount, units), what) : what);
  const clear = clearFit(supply, fits);
  if (clear) return [withAmount(clear, first?.amount), ...(amounts.length > 0 ? [either(amounts, ({ value }) => amountIn(value, units))] : [])].join(', ');
  if (first) return either(asked.map(({ fit }) => fit), (fit) => withAmount(named(fit), asked.find((one) => one.fit === fit)?.amount));
  const [place] = fits.filter(({ tells }) => tells === 'where');
  if (place) return place.name ? `${place.name} ${lower(place.value)}` : place.value;
  const [none] = fits.filter(({ tells }) => tells === 'none');
  if (none) return none.value;
  const [amount] = amounts.filter(isSure);
  return amount?.name ? `${amount.name} ${amountIn(amount.value, units)}` : null;
}

/** One thing to ask for, in two sizes. */
export interface Said {
  /** What to read out: 'ACDelco PF47', '4.0 qt of SAE 5W-30'. Empty if all of it reads as a sentence. */
  large: string;
  /** What belongs to it: 'that meets GM6094M', 'Driver', 'With the 3.4-liter V6'. */
  small: string;
}

/** The same as in `fitText`, for the eye. Nothing if nobody has written anything down. */
export function saidOf(supply: Supply, fits: readonly Fit[], units: Units): Said[] {
  const { asked, amounts } = askedIn(fits);
  if (asked.length === 0) {
    const text = fitText(supply, fits, units);
    return text ? [{ large: '', small: text }] : [];
  }
  const isNew = ({ fit: { name, only } }: (typeof asked)[number], index: number) => asked.findIndex(({ fit }) => fit.name === name && String(fit.only) === String(only)) === index;
  return [
    ...asked.filter(isNew).map(({ fit, amount }) => inSizes(fit, amount, units)),
    ...amounts.map((fit) => ({ large: amountIn(fit.value, units), small: lower(onlyText(fit) ?? fit.name ?? '') })),
  ];
}

/** A text that somebody noted, in the same two sizes. */
export function saidAs(text: string, units: Units): Said {
  const { head, unit, rest } = factParts(text, units);
  return { large: [head, unit].filter(Boolean).join(' '), small: rest };
}

function inSizes(fit: Fit, amount: string | undefined, units: Units): Said {
  const { large, small } = saidAs(fit.value, units);
  const more = [small, fit.name, onlyText(fit)].filter((text) => !!text).map((text) => lower(text!)).join(', ');
  if (!amount) return { large, small: more };
  return large ? { large: together(amountIn(amount, units), large), small: more } : { large: amountIn(amount, units), small: `of ${more}` };
}

/** '4.0 qt of SAE 5W-30', '6 × ACDelco 41-101' */
export const together = (amount: string, what: string) => (/^\d+$/.test(amount) ? (amount === '1' ? what : `${amount} × ${what}`) : `${amount} of ${what}`);
/** '4.0 qt with the 3.4-liter V6 or 5.5 qt with the 3.6-liter V6 (GXP)' */
const either = (fits: readonly Fit[], show: (fit: Fit) => string) => fits.map((fit) => [show(fit), lower(onlyText(fit) ?? '')].filter(Boolean).join(' ')).join(' or ');

/** It has none, or nobody can change it alone, whatever engine it is. */
export const isNone = (fits: readonly Fit[]): boolean => wanted(fits).length === 0 && fits.some((fit) => fit.tells === 'none' && isSure(fit));

/** What every version of it needs: with 'all-wheel drive' in here, a car without it has no such part. */
export function commonNeeds(fits: readonly Fit[]): string[] {
  const [first, ...others] = wanted(fits);
  return (first?.only ?? []).filter((need) => others.every(({ only }) => only?.includes(need)));
}

/** Whether the engine has to be known to say what fits. */
export const needsEngine = (fits: readonly Fit[], { model }: Known): boolean => !!model?.engines.some(({ name }) => fits.some(({ only }) => only?.includes(`the ${name}`)));

/** The cars that take the very same number. Where several places have different lists, `labels` says which one is for what. */
export function sharedCars(fits: readonly Fit[]): { labels: string[]; cars: SharedCar[] }[] {
  const lists = new Map<string, { labels: string[]; cars: SharedCar[] }>();
  for (const fit of fits) {
    if (!fit.sharedWith) continue;
    const key = JSON.stringify(fit.sharedWith);
    lists.set(key, { labels: [...(lists.get(key)?.labels ?? []), labelOf(fit) ?? fit.value], cars: fit.sharedWith });
  }
  return [...lists.values()];
}

/** '2005–2009 Chevrolet Equinox with the 3.4-liter V6' */
export const carText = ({ make, model, from, to, engine }: SharedCar): string => `${from === to ? from : `${from}–${to}`} ${make} ${model}${engine ? ` with the ${engine}` : ''}`;

/** Everyone who says so, once. */
export const sourcesOf = (fits: readonly Fit[]): Source[] => [...new Map(fits.map(({ source }) => [source.name, source])).values()];

/** Every number that fits, of all brands. */
export const rightOnes = (fits: readonly Fit[]): string[] => wanted(fits).flatMap(({ value, or = [] }) => [value, ...or.map((other) => other.value)]);

/** Everything known for the cars of this model, whatever engine they have. For the search and for reading receipts. */
export const valuesOf = (supply: Supply, { model }: Pick<Care, 'model'>): string[] => rightOnes(fitsOf(supply, { model, plan: null }));
