import type { Units } from '../format.ts';

/** A value from the manual, taken apart, so that what somebody looks up for the second time stands out. */
export interface FactParts {
  /** 'SAE 5W-30', or the number of an amount. Empty if the whole value reads as a sentence. */
  head: string;
  /** 'qt' */
  unit: string;
  /** 'that meets GM6094M', or the same amount in other units. */
  rest: string;
}

/** Longer than this it is no name or number that can stand large. */
const LONGEST = 24;

/** '4.0 qt (3.8 L)' starts with quarts or with liters, as the owner counts. */
export function factParts(value: string, units: Units): FactParts {
  const [, first = value, more = ''] = /^(.+?)(?:, | (?=that |\())(.+)$/.exec(value) ?? [];
  if (first.length > LONGEST || first.includes('. ')) return { head: '', unit: '', rest: value };
  const rest = more.replace(/^\((.+?)\)/, '$1');
  const [, number, unit] = AMOUNT.exec(first) ?? [];
  if (!number || !unit) return { head: first, unit: '', rest };
  const [other = '', ...others] = rest.split(', ');
  const [, metric, metricUnit] = AMOUNT.exec(other) ?? [];
  if (units === 'metric' && metric && metricUnit) return { head: metric, unit: metricUnit, rest: [first, ...others].join(', ') };
  return { head: number, unit, rest };
}

const AMOUNT = /^([\d.,]+) (\D+)$/;
