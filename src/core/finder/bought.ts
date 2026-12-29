import { addDays, daysBetween } from '../days.ts';
import { factParts } from '../models/value.ts';
import { changed, only, type Todo } from '../records.ts';
import { lower } from '../words.ts';
import { amountOf, clearFit, fitsOf, rightOnes, valuesOf, type Fit } from './fits.ts';
import { takenBy, type Logged } from './last.ts';
import { allIn, asName, boughtItems, itemOf, listedOn, openItems } from './list.ts';
import { gradeIn, numbersFor, suppliesIn } from './naming.ts';
import { jobsTaking, supplyOf, type Supply, type SupplyId } from './supplies.ts';

/**
 * Keeps the shopping list by itself: a receipt ticks off what was bought, and work that gets logged takes along what was
 * bought for it. What is ticked wrongly is missing at the store, so whatever isn't clear stays on the list.
 */

export interface Paid {
  /** What stands on the receipt or in the field for parts, one thing in each. */
  lines: readonly string[];
  /** The jobs that this is for. */
  jobs: readonly string[];
  /** The day it was bought or done. */
  on: string;
  /** These jobs are done, so nobody needs their parts any more, whether a line names them or not. */
  done: boolean;
}

/** Days. Who ticks things off in the store scans the receipt at home. */
const SAME_TRIP = 3;

/**
 * The items of the list that this settles, ticked off. They only have to be saved. `fits` has the words of the receipt from
 * then on, because the list may have asked for another brand. What was ticked off by hand on the same trip gets them too.
 */
export function settledItems({ lines, jobs, on, done }: Paid, now: Logged): Todo[] {
  const ticked = boughtItems(now).filter((todo) => Math.abs(daysBetween(todo.done!, on)) <= SAME_TRIP);
  const items = [...openItems(now), ...ticked].filter((todo) => listedOn(todo) <= on);
  const listed = items.flatMap(({ buy }) => supplyOf(buy?.supply ?? '')?.id ?? []);
  const bought = lines.filter((line) => !UNSURE.test(line)).map((line) => ({ line, names: suppliesIn(line, takenBy(jobs, now), numbersFor(now.care.model), listed) }));
  return items.flatMap((todo) => {
    const words = counted(linesFor(todo, bought, now)).slice(0, 200);
    const isNews = todo.done ? words !== '' && words !== todo.buy?.fits : words !== '' || (done && isFor(todo, jobs));
    return isNews ? changed(todo, { done: todo.done ?? on, ...(words && { buy: { ...todo.buy, fits: words } }) }) : [];
  });
}

/** Money that comes back, a deposit, or something that a shop only talks about. */
const UNSURE = /\b(?:return(?:ed)?|refund(?:ed)?|void(?:ed)?|core|deposit|credit|recommend(?:ed)?|declined?|estimate|quote|coupon|discount|rebate|warranty)\b|(?:^|\s)-\s?\$?\d+\.\d\d\b|\d\.\d\d ?-(?:\s|$)/i;

function isFor({ job, buy }: Todo, jobs: readonly string[]): boolean {
  // Topping up doesn't use the oil that is on the list for a change.
  const usual = job ?? supplyOf(buy?.supply ?? '')?.jobs[0];
  return !!usual && jobs.includes(usual);
}

interface Line {
  line: string;
  names: SupplyId[];
}

/** The lines that settle an item together. None if they are for something else or not enough. */
function linesFor(todo: Todo, bought: readonly Line[], now: Logged): string[] {
  const supply = supplyOf(todo.buy?.supply ?? '');
  const isThis = supply ? ({ names }: Line) => names.includes(supply.id) : ({ line }: Line) => !todo.buy?.supply && allIn(itemOf(todo, now, 'us').name, line);
  const lines = bought.filter(isThis).map(({ line }) => line);
  return supply && (lines.some((line) => isOther(line, supply, now)) || !isEnough(lines, supply, todo, now)) ? [] : lines;
}

/** 'Wiper blade 24 and Wiper blade 19', '4 × Pennzoil 5W-30, 1 qt' */
const counted = (lines: readonly string[]): string =>
  [...new Set(lines)].map((line) => {
    const count = lines.filter((one) => one === line).length;
    return count > 1 ? `${count} × ${line}` : line;
  }).join(' and ');

/** Oil of another grade, or the filter of the other engine. */
function isOther(line: string, supply: Supply, { care }: Logged): boolean {
  const right = rightOnes(fitsOf(supply, care));
  const grades = right.flatMap((value) => gradeIn(value) ?? []);
  const grade = gradeIn(line);
  if (grade && grades.length > 0 && !grades.includes(grade)) return true;
  const known = numbersFor(care.model).filter((number) => number.supply === supply.id && number.is.test(line));
  return known.length > 0 && !known.some(({ is }) => right.some((value) => is.test(supply.id.endsWith('-bulb') ? `${value} bulb` : value)));
}

const LITERS: Record<string, number> = { qt: 0.946, quart: 0.946, gal: 3.785, gallon: 3.785, l: 1, liter: 1, litre: 1, oz: 0.0296, pint: 0.473, ml: 0.001 };
const VOLUME = /(?<number>\d+(?:\.\d+)?)[ -]?(?<unit>qt|quart|gal|gallon|liter|litre|l|oz|pint|ml)s?\b/i;
/** 'Pennzoil 5W-30 QT' is a single one. */
const ONE = /\b(?<unit>qt|quart|gal|gallon|liter|litre|pint)\b/i;
/** '5 @ 6.99', 'QTY 5', '5-pack', and ', 5' as papers/visit-parts.ts has it. */
const COUNT = /\b(\d{1,2})[ -]?(?:@|x\b|ea\b|pcs?\b|pk\b|pack\b|ct\b)|\bx ?(\d{1,2})\b|\bqty:? ?(\d{1,2})\b|, ?(\d|1[0-2])$/i;

const countIn = (line: string): number => Number(COUNT.exec(line)?.slice(1).find(Boolean) ?? 1);
const countOf = (lines: readonly string[]) => lines.reduce((sum, line) => sum + countIn(line), 0);
/** Nobody sells a single one as 'spark plugs', unless a number says so. */
const areSeveral = (line: string) => !COUNT.test(line) && /\b(?:set|pair|kit|pack)\b|\b(?:plug|rotor|disc|drum|shock|strut|blade|wiper)s\b/i.test(line);

/** `null` if it is no volume. A grade such as '5W-30' isn't one either. */
function litersIn(line: string): number | null {
  const text = line.replace(/\d+ ?w ?-? ?\d+/gi, ' ');
  const found = VOLUME.exec(text) ?? ONE.exec(text);
  if (!found) return null;
  const { number = '1', unit = '' } = found.groups!;
  return Number(number) * LITERS[unit.toLowerCase()]! * countIn(text.replace(found[0], ''));
}

/** One quart is no oil change, and one blade isn't both. */
function isEnough(lines: readonly string[], supply: Supply, todo: Todo, { care }: Logged): boolean {
  const fits = fitsOf(supply, care, todo.job);
  if (supply.id !== 'wiper-blades') return amountsOf(fits).every((needed) => isAsMuch(lines, needed));
  const lengths = fits.map(({ value }) => /^\d+/.exec(value)?.[0] ?? '').filter(Boolean);
  const all = lines.join(' ');
  const hasAll = lengths.length > 0 && lengths.every((length) => new RegExp(`(?<![\\d.])${length}(?![\\d.])`).test(all));
  return hasAll || countOf(lines) > 1 || (!/\b[12]\d\b/.test(all) && areSeveral(all));
}

/** How much it takes. While the engine is open, it has to be enough for each of them. */
function amountsOf(fits: readonly Fit[]): string[] {
  const clear = amountOf(fits);
  return clear ? [clear] : fits.filter(({ tells }) => tells === 'amount').map(({ value }) => value);
}

function isAsMuch(lines: readonly string[], needed: string): boolean {
  const liters = litersIn(needed);
  if (liters === null) return countOf(lines) >= Number(needed) || lines.some(areSeveral);
  const got = lines.map((line) => litersIn(line) ?? 0);
  // Some receipts don't say how much it was.
  return got.every((amount) => amount === 0) || got.reduce((sum, amount) => sum + amount, 0) >= liters * 0.9;
}

/** Days. What was bought longer ago was for something else, or the work was never logged. */
const BEFORE = 60;
/** Days. Some log the work first and tick off the list later. */
const AFTER = 3;

/**
 * What was bought for these jobs, for the field with the parts: 'Mobil 1 5W-30, 5 qt; STP oil filter S3614' from a receipt,
 * 'Engine oil SAE 5W-30; oil filter ACDelco PF47' from the list alone. Empty if nothing was.
 */
export function partsBought(jobs: readonly string[], on: string, now: Logged): string {
  const takes = takenBy(jobs, now);
  const works = only(now.entries, 'work');
  const items = boughtItems(now).filter(({ done, job, buy }) => {
    if (done! < addDays(on, -BEFORE) || done! > addDays(on, AFTER)) return false;
    const supply = supplyOf(buy?.supply ?? '');
    if (job ? !jobs.includes(job) : !supply || !takes.includes(supply.id)) return false;
    // Work that was logged since then has used it.
    const uses = job ? [job] : supply ? jobsTaking(supply) : [];
    return !works.some((work) => work.on >= done! && work.jobs.some((one) => (uses as string[]).includes(one)));
  });
  return asName([...new Set(items.map((todo) => partText(todo, now)))].join('; ')).slice(0, 500);
}

function partText(todo: Todo, { care }: Logged): string {
  const { supply, name } = itemOf(todo, { care }, 'us');
  if (!supply) return name;
  const noted = todo.buy?.fits;
  const isKnown = !!noted && valuesOf(supply, care).includes(noted);
  if (noted && !isKnown && suppliesIn(noted, [], []).includes(supply.id)) return noted;
  const fits = fitsOf(supply, care);
  // What was known when it went on the list may have been for the other engine.
  const value = noted && (!isKnown || rightOnes(fits).includes(noted)) ? noted : clearFit(supply, fits);
  const short = value && (factParts(value, 'us').head || value).replace(/ \((?:driver|passenger)\)/g, '');
  return short ? `${lower(name)} ${short}` : lower(name);
}
