import { core } from './core.ts';
import type { Entry } from './records.ts';

export interface Costs {
  /** '2026' */
  year: string;
  currency: string;
  work: number;
  fuel: number;
}
/** What the car cost, newest year first. Currencies are never added up. */
export const costsOf: (entries: readonly Entry[]) => Costs[] = core.of('costs', 'costsOf');
