import { factParts } from '../models/value.ts';
import { readName, withoutEnd } from '../name.ts';
import type { CarNow } from '../now.ts';
import { lower } from '../words.ts';
import { clearFit, fitsOf, valuesOf, type Fit } from './fits.ts';
import { numbersFor } from './naming.ts';
import { STORES, type Store, type Wanted } from './stores.ts';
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

export function storeCar({ car, care: { model, plan } }: Pick<CarNow, 'car' | 'care'>): StoreCar {
  const { year, make, model: rest } = readName(model?.name ?? withoutEnd(car.name));
  const engines = model?.engines ?? [];
  const engine = engines.find(({ id }) => id === plan?.engine)?.name ?? null;
  return { year, make, model: make ? rest : null, ...((!model || engines.length > 1) && { engine }) };
}

/** A part, or what the owner typed. */
export function storesFor(wanted: Supply | string, now: Pick<CarNow, 'car' | 'care'>): Offer[] {
  const { year, make, model, engine } = storeCar(now);
  const { fits, isOther } = numberFor(wanted, now);
  const asked: Wanted = {
    car: { ...(year && { year }), ...(make && { make }), ...(model && { model }) },
    part: typeof wanted === 'string' ? wanted : wanted.name,
    ...(engine && { engine }), ...(typeof wanted !== 'string' && { supply: wanted.id }),
  };
  return STORES.filter(({ makes }) => !makes || (make && makes.includes(make.toLowerCase()))).flatMap((store) => {
    const link = store.link({ ...asked, ...(fits && (!isOther || KNOW_ONLY_WORDS.has(store.id)) && { fits }) });
    return link ? [{ store, link }] : [];
  });
}

/** What to type into the search of a store by hand: 'ACDelco PF47', or 'oil filter' if no number says it all. */
export function wordsFor(wanted: Supply | string, now: Pick<CarNow, 'car' | 'care'>): string {
  const { fits, isOther } = numberFor(wanted, now);
  return fits && !isOther ? fits : typeof wanted === 'string' ? wanted : lower(wanted.name);
}

function numberFor(wanted: Supply | string, { care }: Pick<CarNow, 'care'>): { fits: string | null; isOther: boolean } {
  if (typeof wanted === 'string') return { fits: null, isOther: false };
  const known = fitsOf(wanted, care);
  return { fits: askedFor(wanted, known, care), isOther: known.some(isOtherBrand) };
}

/**
 * By a number of the carmaker, every store finds what fits. By one of another brand, a catalog sorted by car would only
 * show that brand, and a dealer nothing at all.
 */
const isOtherBrand = ({ source, value }: Fit) => source.is === 'catalog' && !/^(?:ACDelco|GM|Honda) /.test(value);
/** Both find a number of any brand better than the name of the part. */
const KNOW_ONLY_WORDS = new Set(['amazon', 'ebay']);

/** 'ACDelco PF47' finds the filter by itself. '194' needs words next to it: '194 side marker bulb'. */
function askedFor(supply: Supply, known: readonly Fit[], care: CarNow['care']): string | null {
  const clear = clearFit(supply, known);
  // Two lengths of wiper blades are two searches.
  if (!clear || !valuesOf(supply, care).includes(clear)) return null;
  const { head, unit } = factParts(clear, 'us');
  const value = [head || clear, unit].filter(Boolean).join(' ');
  const hasBrand = /^\p{L}+ /u.test(value);
  if (hasBrand && numbersFor(care.model).some(({ supply: about, is }) => about === supply.id && is.test(value))) return value;
  const missing = supply.name.toLowerCase().split(' ').filter((word) => !value.toLowerCase().includes(word));
  return [value, ...missing].join(' ');
}
