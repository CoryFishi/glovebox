import { core } from '../core.ts';
import type { About, SupplyId } from './supplies.ts';

/** What gets bought for a car, in the words of a store. The ids are in people's shopping lists, so they stay as they are. */
export const SUPPLIES: Record<SupplyId, About> = core.constant('finder/supply-list', 'SUPPLIES');
