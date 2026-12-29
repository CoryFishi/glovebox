import { dayOf } from '../days.ts';
import { rank } from '../find.ts';
import type { Units } from '../format.ts';
import type { CarNow } from '../now.ts';
import { freeMoment, newEntry, only, type Todo } from '../records.ts';
import { lower } from '../words.ts';
import { amountIn, amountOf, clearFit, fitsOf, fitText, othersText, saidAs, saidOf, together, valuesOf, type Fit, type Said } from './fits.ts';
import type { Logged } from './last.ts';
import { ALL_SUPPLIES, supplyOf, type Supply } from './supplies.ts';

/** The shopping list of a car. An item is a reminder with `buy`, and it is bought when it is done. */

export interface Item {
  todo: Todo;
  /** `null` for what the owner typed, and for a part that only a newer version knows. */
  supply: Supply | null;
  /** 'Oil filter', or what the owner typed. */
  name: string;
  /** '4.0 qt of SAE 5W-30 that meets GM6094M'. `null` if nobody knows. */
  fits: string | null;
  /** The same for the eye. */
  said: Said[];
  /** What fits just as well: 'PF47E or WIX 51040' */
  others: string | null;
}

export const isShopping = (todo: Todo): boolean => !!todo.buy;

/** The day it was put on the list. `at` moves with every change, but the id keeps the first moment. */
export const listedOn = ({ id }: Pick<Todo, 'id'>): string => dayOf(id.replace(/^.*\/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-.*$/, '$1-$2-$3T$4:$5:$6Z'));

const itemsOf = ({ entries }: Pick<CarNow, 'entries'>) => only(entries, 'to-do').filter(isShopping).sort((a, b) => a.id.localeCompare(b.id));

/** What still has to be bought, in the order it was put on the list. */
export const openItems = (now: Pick<CarNow, 'entries'>): Todo[] => itemsOf(now).filter(({ done }) => !done);
export const boughtItems = (now: Pick<CarNow, 'entries'>): Todo[] => itemsOf(now).filter(({ done }) => done);

export const shoppingList = (now: Pick<CarNow, 'entries' | 'care'>, units: Units): Item[] => openItems(now).map((todo) => itemOf(todo, now, units));

export function itemOf(todo: Todo, { care }: Pick<CarNow, 'care'>, units: Units): Item {
  const supply = supplyOf(todo.buy?.supply ?? '');
  const noted = todo.buy?.fits ?? null;
  const asNoted = { fits: noted, said: noted ? [saidAs(noted, units)] : [], others: null };
  if (!supply) return { todo, supply, name: asName(todo.text.replace(/^Buy (?=\S)/, '')), ...asNoted };
  const fits = fitsOf(supply, care, todo.job);
  // Somebody may have said by now which engine it is, so what comes from the manual is looked up again.
  const isOwn = noted !== null && noted !== clearFit(supply, fits) && !valuesOf(supply, care).includes(noted);
  return { todo, supply, name: supply.name, ...(isOwn ? asNoted : { fits: fitText(supply, fits, units), said: saidOf(supply, fits, units), others: othersText(supply, fits) }) };
}

/** 'roof rack' stands next to names such as 'Oil filter', but 'iPhone holder' stays. */
export const asName = (typed: string) => (/^\p{Ll}+(?![\p{L}\p{N}])/u.test(typed) ? typed.charAt(0).toUpperCase() + typed.slice(1) : typed);

/** What somebody typed, if it is the name of a part: 'oil filter' */
export const supplyNamed = (words: string): Supply | null => ALL_SUPPLIES.find(({ name }) => name.toLowerCase() === tidy(words).toLowerCase()) ?? null;

const tidy = (words: string) => words.trim().replace(/\s+/g, ' ');
const sameWords = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The item on the list for this part or for these words, if there is one. */
export function onList(wanted: Supply | string, now: Pick<CarNow, 'entries'>): Todo | null {
  const supply = typeof wanted === 'string' ? supplyNamed(wanted) : wanted;
  const text = typeof wanted === 'string' ? `Buy ${tidy(wanted)}` : '';
  return openItems(now).find((todo) => (supply ? todo.buy?.supply === supply.id : sameWords(todo.text, text))) ?? null;
}

export interface Wish {
  /** A part, or what the owner typed. */
  wanted: Supply | string;
  /** The job it is for. */
  job?: string | undefined;
}

/** New items for the list, without what is on it already. */
export function newItems(wishes: readonly Wish[], now: Pick<CarNow, 'car' | 'entries' | 'care' | 'looks'>, units: Units, at = new Date()): Todo[] {
  const made: Todo[] = [];
  for (const { wanted, job } of wishes) {
    if (onList(wanted, { entries: [...now.entries, ...made] })) continue;
    const supply = typeof wanted === 'string' ? supplyNamed(wanted) : wanted;
    const buy = supply ? wantedOf(supply, now, units, job) : { text: `Buy ${tidy(wanted as string)}`, buy: {} };
    made.push(newEntry('to-do', now.car.id, { by: 'owner', ...buy }, freeMoment([...now.entries, ...made], 'to-do', now.car.id, at)));
  }
  return made;
}

/** Older versions show only the text, so it has to say everything. */
function wantedOf(supply: Supply, { care }: Pick<CarNow, 'care'>, units: Units, wished: string | undefined): Pick<Todo, 'text' | 'job' | 'buy'> {
  // Without a word about the job, there is only one that takes it, or nobody knows.
  const job = wished ?? (supply.jobs.length === 1 ? supply.jobs[0] : undefined);
  const fits = fitsOf(supply, care, job);
  const clear = clearFit(supply, fits);
  const what = clear && clearText(clear, fits, units);
  return { text: `Buy ${lower(supply.name)}${what ? ` (${what})` : ''}`, ...(job && { job }), buy: { supply: supply.id, ...(clear && { fits: clear }) } };
}

function clearText(clear: string, fits: readonly Fit[], units: Units): string {
  const amount = amountOf(fits);
  return amount ? together(amountIn(amount, units), clear) : clear;
}

/** For the way to the store: one line for each item, and the car first, because everybody there asks for it. */
export function listText(items: readonly Item[], { car, care: { model, plan } }: Pick<CarNow, 'car' | 'care'>): string {
  const engine = model?.engines.find(({ id }) => id === plan?.engine)?.name;
  return [`For my ${car.name}${engine ? ` (${engine})` : ''}:`, ...items.map(({ name, fits, others }) => `- ${name}${fits ? `: ${[fits, others].filter(Boolean).join(' or ')}` : ''}`)].join('\n');
}

/** Whether every word of `typed` stands in the line. */
export const allIn = (typed: string, line: string): boolean => typed.split(/[^\p{L}\p{N}]+/u).filter(Boolean).every((word) => rank(word, [line], (text) => [[text, 1]]).length > 0);

/** When this part was last bought, if nobody has used it for its job since. */
export function boughtSince(supply: Supply, now: Pick<Logged, 'entries'>): string | null {
  const last = only(now.entries, 'work').find(({ jobs }) => supply.jobs.some((job) => jobs.includes(job)))?.on ?? '';
  const [newest] = boughtItems(now).filter(({ buy, done }) => buy?.supply === supply.id && done! > last).map(({ done }) => done!).sort().reverse();
  return newest ?? null;
}
