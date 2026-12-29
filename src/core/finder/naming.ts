import { core } from '../core.ts';
import type { Model } from '../models/index.ts';
import type { SupplyId } from './supplies.ts';

/** What is known to fit one model, to know a part by its number alone: 'PF-47' */
export interface KnownNumber {
  supply: SupplyId;
  is: RegExp;
}
export const numbersFor: (model: Model | null) => KnownNumber[] = core.of('finder/naming', 'numbersFor');
/**
 * The parts that a line surely names. `taken` are those that its job takes. They decide where the words leave several
 * open. What is `listed` on the shopping list only decides between the front and the rear, because 'filter' alone can
 * be one that isn't on the list.
 */
export const suppliesIn: (line: string, taken: readonly SupplyId[], numbers: readonly KnownNumber[], listed?: readonly SupplyId[]) => SupplyId[] = core.of('finder/naming', 'suppliesIn');
