import { rank } from '../core/find.ts';
import type { CarRecord, Entry } from '../core/records.ts';

/** Which car, entry or cause is meant. Guessing would change the wrong one, so in doubt these ask. */

/** The items with some of these words, the best first. Endings and small typos don't matter. */
export const withSome = <T>(typed: string, items: readonly T[], textOf: (item: T) => string): T[] => rank(typed, items, (item) => [[textOf(item), 1]]);

/** Only the items with all of these words. */
export const withEvery = <T>(typed: string, items: readonly T[], textOf: (item: T) => string): T[] => items.filter((item) => typed.split(/\s+/).every((word) => withSome(word, [item], textOf).length > 0));

/** The items that a few words stand for. */
export function meant<T>(typed: string, items: readonly T[], textOf: (item: T) => string): T[] {
  const same = items.filter((item) => textOf(item).toLowerCase() === typed.trim().toLowerCase());
  if (same.length > 0) return same;
  // 'Front pads' is only one of two kinds of pads, although some of it fits both.
  const all = withEvery(typed, items, textOf);
  return all.length > 0 ? all : withSome(typed, items, textOf);
}

/** What the tools call an entry: its id without the car. */
export const keyOf = ({ id }: Pick<Entry, 'id'>): string => id.slice(id.indexOf('/') + 1);

/** The one entry that a key or words from its name stand for. `what` is what the list holds: 'open problem'. */
export function pick<E extends Entry>(wanted: string, entries: readonly E[], nameOf: (entry: E) => string, what: string): E {
  const list = (some: readonly E[]) => some.map((entry) => `“${nameOf(entry)}” (key ${keyOf(entry)})`).join(', ');
  const byKey = entries.find((entry) => [keyOf(entry), entry.id].includes(wanted.trim()));
  if (byKey) return byKey;
  if (entries.length === 0) throw new Error(`This car has no ${what}.`);
  const matches = meant(wanted, entries, nameOf);
  const [match] = matches;
  if (!match) throw new Error(`No ${what} fits “${wanted}”. There is: ${list(entries)}.`);
  if (matches.length > 1) throw new Error(`“${wanted}” fits several: ${list(matches)}. Use the key of the right one, and ask the owner if that isn’t clear.`);
  return match;
}

const namesOf = (cars: readonly CarRecord[]) => cars.map(({ name, nickname }) => (nickname ? `${name} (“${nickname}”)` : name)).join(', ');

export const emptyText = (root: string): string =>
  `No cars in ${root} yet. In Glovebox, add a car. If there is one already, it is kept in another folder: choose this one under “Your data”.`;

/** `wanted` may be missing if there is only one car. */
export function carNamed(wanted: string | undefined, cars: readonly CarRecord[], root: string): CarRecord {
  const [first] = cars;
  if (!first) throw new Error(emptyText(root));
  if (wanted === undefined) {
    if (cars.length === 1) return first;
    throw new Error(`There are several cars, so say which one is meant: ${namesOf(cars)}.`);
  }
  const typed = wanted.trim().toLowerCase();
  const words = typed.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const same = cars.filter(({ id, name, nickname }) => id === typed || name.toLowerCase() === typed || nickname?.toLowerCase() === typed);
  const matches = same.length > 0 ? same : cars.filter(({ name, nickname = '' }) => words.every((word) => `${name} ${nickname}`.toLowerCase().includes(word)));
  const [match] = matches;
  if (!match) throw new Error(`There is no car called “${wanted}” in ${root}. Cars: ${namesOf(cars)}.`);
  if (matches.length > 1) throw new Error(`“${wanted}” fits several cars: ${namesOf(matches)}. Use the full name.`);
  return match;
}
