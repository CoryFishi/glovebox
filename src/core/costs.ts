import { happenedOn, type Entry } from './records.ts';

export interface Costs {
  /** '2026' */
  year: string;
  currency: string;
  work: number;
  fuel: number;
}

/** What the car cost, newest year first. Currencies are never added up. */
export function costsOf(entries: readonly Entry[]): Costs[] {
  const all = new Map<string, Costs>();
  for (const entry of entries) {
    if ((entry.kind !== 'work' && entry.kind !== 'fuel') || !entry.cost) continue;
    const { amount, currency } = entry.cost;
    const year = happenedOn(entry).slice(0, 4);
    const costs = all.get(year + currency) ?? { year, currency, work: 0, fuel: 0 };
    costs[entry.kind] += amount;
    all.set(year + currency, costs);
  }
  return [...all.values()].sort((a, b) => b.year.localeCompare(a.year) || a.currency.localeCompare(b.currency));
}
