import { core } from '../core.ts';
import type { SupplyId } from './supplies.ts';

/**
 * Which part numbers fit which car. What the owner's manual names stands in src/core/models. Here is what it doesn't
 * name, each looked up in the catalog of a maker, never concluded from a similar car.
 */
export interface PartNumber {
  supply: SupplyId;
  /** Brand and number, as somebody would ask for it: 'ACDelco 17D1037CH'. */
  value: string;
  /**
  * What the manual names for it, word for word as in the model. This one is its new number then, or what another brand
  * has for it, and nothing to buy on top.
  */
  insteadOf?: string;
  /** Only for this engine, as in the model. */
  engine?: string;
  /** Only with this drive. */
  drive?: 'two-wheel' | 'four-wheel';
  /** Where it goes, if there are different ones: 'Driver’s side'. */
  where?: string;
  /**
  * How many the car takes, or how much: '6', '5.5 qt (5.2 L)'. Only for what is changed all at once, because the page
  * says '6 × …'. Of the sensors and the like, an owner needs the one that is broken.
  */
  amount?: string;
  /** What to mind when buying it, in one short sentence. */
  note?: string;
  /** For the junkyard: every car that takes this very number, as its maker lists them. The car itself is among them. */
  sharedWith?: SharedCar[];
  /** Who says so. The first one is the maker of the car or of the part. */
  sources: {
    name: string;
    url: string;
  }[];
}
export interface SharedCar {
  make: string;
  model: string;
  /** The first and the last year. */
  from: number;
  to: number;
  /** Only with this engine, by its name. */
  engine?: string;
}
/** The day all of them were looked up. */
export const LOOKED_UP = "2026-12-28";
/** By the name of the model in src/core/models. Of several for the same place, the owner takes one. */
export const NUMBERS: Record<string, PartNumber[]> = core.constant('finder/numbers', 'NUMBERS');
