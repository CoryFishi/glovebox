import { core } from './core.ts';

/** Finds what an owner means in a long list, such as the symptoms or the jobs, whatever words and endings they use. */

/** Whether there are only words such as "the" or "my car" in it. For those, a search gives back everything. */
export const saysNothing: (text: string) => boolean = core.of('find', 'saysNothing');

const ranked: (text: string, texts: [text: string, weight: number][][]) => number[] = core.of('find', 'ranked');
/** The items that fit what was typed, best first, and all of them if it says nothing. `textsOf` tells where to look and how much a hit there counts. */
export const rank = <T>(text: string, items: readonly T[], textsOf: (item: T) => [text: string, weight: number][]): T[] => ranked(text, items.map(textsOf)).map((at) => items[at]!);
