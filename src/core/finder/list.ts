import { core } from '../core.ts';
import type { Units } from '../format.ts';
import type { CarNow } from '../now.ts';
import type { Todo } from '../records.ts';
import type { Said } from './fits.ts';
import type { Logged } from './last.ts';
import type { Supply } from './supplies.ts';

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
/** The day it was put on the list. `at` moves with every change, but the id keeps the first moment. */
export const listedOn: ({ id }: Pick<Todo, 'id'>) => string = core.of('finder/list', 'listedOn');
/** What still has to be bought, in the order it was put on the list. */
export const openItems: (now: Pick<CarNow, 'entries'>) => Todo[] = core.of('finder/list', 'openItems');
export const shoppingList: (now: Pick<CarNow, 'entries' | 'care'>, units: Units) => Item[] = core.of('finder/list', 'shoppingList');
export const itemOf: (todo: Todo, { care }: Pick<CarNow, 'care'>, units: Units) => Item = core.of('finder/list', 'itemOf');
/** 'roof rack' stands next to names such as 'Oil filter', but 'iPhone holder' stays. */
export const asName: (typed: string) => string = core.of('finder/list', 'asName');
/** What somebody typed, if it is the name of a part: 'oil filter' */
export const supplyNamed: (words: string) => Supply | null = core.of('finder/list', 'supplyNamed');
/** The item on the list for this part or for these words, if there is one. */
export const onList: (wanted: Supply | string, now: Pick<CarNow, 'entries'>) => Todo | null = core.of('finder/list', 'onList');
export interface Wish {
  /** A part, or what the owner typed. */
  wanted: Supply | string;
  /** The job it is for. */
  job?: string | undefined;
}
/** New items for the list, without what is on it already. */
export const newItems: (wishes: readonly Wish[], now: Pick<CarNow, 'car' | 'entries' | 'care' | 'looks'>, units: Units, at?: Date) => Todo[] = core.of('finder/list', 'newItems');
/** For the way to the store: one line for each item, and the car first, because everybody there asks for it. */
export const listText: (items: readonly Item[], { car, care: { model, plan } }: Pick<CarNow, 'car' | 'care'>) => string = core.of('finder/list', 'listText');
/** Whether every word of `typed` stands in the line. */
export const allIn: (typed: string, line: string) => boolean = core.of('finder/list', 'allIn');
/** When this part was last bought, if nobody has used it for its job since. */
export const boughtSince: (supply: Supply, now: Pick<Logged, 'entries'>) => string | null = core.of('finder/list', 'boughtSince');
