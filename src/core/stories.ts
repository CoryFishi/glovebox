import { core } from './core.ts';
import type { Rule } from './compare.ts';
import type { PlaceId, Problem, SystemId } from './places.ts';

/**
 * What codes and rules of thumb mean for an owner, and the usual suspects.
 *
 * To correct or add something: a code belongs to the story with the narrowest
 * range that has it, so 'P0128' beats 'P0100-P02FF' wherever it stands. Codes
 * count in hexadecimal: after P2139 comes P213A, not P2140. The suspects are
 * common causes, the easiest and cheapest to check first. They say what to
 * look at, never what to buy. When two problems are equally serious, the one
 * higher up here comes first on the page.
 */
export interface Story {
  /** Single codes and ranges: 'P0171 P2177-P2179'. */
  codes: string;
  rule?: Rule;
  /** Stories of a group are told as one, by the one that comes first here. */
  group?: string;
  /** Two to five words. */
  title: string;
  /** The title when only one cylinder is meant. */
  cylinder?: string;
  means: string;
  /** Added to `means` when a reading gave it away. */
  measured?: string;
  /** Where the car points. Of several, the first one the car has. */
  place: PlaceId | PlaceId[] | null;
  /** Where it belongs if it has no place. Several if it could be any of them, 'any' if nobody can tell. */
  system?: SystemId | SystemId[] | 'any';
  /** The most telling first. '#' is the side of the engine. */
  readings?: string[];
  suspects?: Usual[];
  driving?: Problem['driving'];
  /** One sentence. */
  note?: string;
}
type Usual = [text: string, place: PlaceId | null];
export const STORIES: Story[] = core.constant('stories', 'STORIES');
