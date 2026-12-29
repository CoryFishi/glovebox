import { core } from '../core.ts';
import type { CarNow } from '../now.ts';
import type { Store } from './stores.ts';
import type { Supply } from './supplies.ts';

/** Where to get a part: the stores that have it for this car, each with the address of its own search. */
export interface Offer {
  store: Store;
  link: string;
}
/** How a store asks for a car. `null` where the owner hasn't said it. */
export interface StoreCar {
  year: string | null;
  make: string | null;
  model: string | null;
  /** '3.4-liter V6'. Missing if there is nothing to choose. */
  engine?: string | null;
}
export const storeCar: ({ car, care: { model, plan } }: Pick<CarNow, 'car' | 'care'>) => StoreCar = core.of('finder/where', 'storeCar');
/** A part, or what the owner typed. */
export const storesFor: (wanted: Supply | string, now: Pick<CarNow, 'car' | 'care'>) => Offer[] = core.of('finder/where', 'storesFor');
/** What to type into the search of a store by hand: 'ACDelco PF47', or 'oil filter' if no number says it all. */
export const wordsFor: (wanted: Supply | string, now: Pick<CarNow, 'car' | 'care'>) => string = core.of('finder/where', 'wordsFor');
