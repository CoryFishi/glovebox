import { withoutVin } from '../core/vin.ts';

/** What people and papers say in a record. The other fields hold ids, and those have to stay as they are. */
const WORDS = ['title', 'shop', 'parts', 'text', 'name'];

/** Cuts a whole VIN out of everything that somebody could have copied from a paper into a record. */
export function withoutVins<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, typeof one === 'string' && WORDS.includes(name) ? withoutVin(one) : withoutVins(one)])) as T;
}
