import { core } from '../core.ts';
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
/** '4.0 qt (3.8 L)' starts with quarts or with liters, as the owner counts. */
export const factParts: (value: string, units: Units) => FactParts = core.of('models/value', 'factParts');
