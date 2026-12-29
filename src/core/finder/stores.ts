import { core } from '../core.ts';
import type { SupplyId } from './supplies.ts';

/** Where to buy parts. Glovebox only opens the store's own search in the browser. It asks for no prices itself. */
export interface Store {
  id: string;
  /** 'RockAuto' */
  name: string;
  /** What it is good for, in a few words: 'Large choice, ships to your door'. */
  what: string;
  /** What to do there first, so that it shows only what fits. */
  tip?: string;
  /** Of which country its shelves are: 'US'. Missing if it ships almost everywhere. */
  country?: string;
  /** Only for cars of these makes, in lower case. */
  makes?: string[];
  /** The address of its search, with the car and the part filled in as far as the store can take them. `null` if it has nothing for this. */
  link: (wanted: Wanted) => string | null;
}
/** What goes into the address. Nothing else about the car or its owner ever does. */
export interface Wanted {
  /** A model without a make can be a nickname, so it stays out of every address. */
  car: {
    year?: string;
    make?: string;
    model?: string;
  };
  /** '3.4-liter V6' */
  engine?: string;
  /** 'Oil filter', or what the owner typed. */
  part: string;
  /** If it is one from supply-list.ts. With it, some stores open the right shelf instead of a search. */
  supply?: SupplyId;
  /** 'ACDelco PF47', if it is known what fits. */
  fits?: string;
}
const linkTo: (store: string, wanted: Wanted) => string | null = core.of('finder/stores', 'linkTo');
export const STORES: readonly Store[] = core.constant<Omit<Store, 'link'>[]>('finder/stores', 'STORES').map((store) => ({ ...store, link: (wanted) => linkTo(store.id, wanted) }));
