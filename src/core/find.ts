/** Finds what an owner means in a long list, such as the symptoms or the jobs, whatever words and endings they use. */

/** They are in every other question and tell nothing apart. */
const FILLERS = new Set(
  `a about after all always am an and any are as at be been before broke broken but by came can cant car cars come comes coming could did didnt do
  does doesnt doing dont feel feeling feels for from get gets getting go goes going gone got had has have having how i if ill im in into is isnt it
  its ive just keeps kind like lot lots make makes making me my no not now of on only or our really seems so some something sometimes sound sounds
  suddenly than that the their them then there they this to too truck up vehicle very was we went what when whenever where which while why will with
  wont would you your`.split(/\s+/),
);

interface Word {
  whole: string;
  /** Without its ending: 'brak' for 'brakes', 'braking' and 'brake', 'stal' for 'stalls' and 'stalling'. */
  stem: string;
}

const stemOf = (word: string): string => word.replace(/^(.{3,}?)(?:ies|ing|ed|es|s|y|e)$/, '$1').replace(/(.)\1$/, '$1');

const wordsOf = (text: string): Word[] =>
  text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/\ba\/c\b/g, 'ac')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !FILLERS.has(word))
    .map((word) => ({ whole: word, stem: stemOf(word) }));

/** From 0 to 1. The more of a word is typed, the better it fits, so the list settles while the owner is still typing. */
function fit(typed: Word, word: Word): number {
  if (typed.whole === word.whole) return 1;
  if (typed.stem === word.stem) return 0.95;
  return word.whole.startsWith(typed.whole) ? typed.whole.length / word.whole.length : 0;
}

/** One letter wrong, missing, too many or swapped with the next one: 'squeek', 'transmision', 'strat'. The first one is usually right. */
function almost(a: string, b: string): boolean {
  if (a.length > b.length) return almost(b, a);
  // Short words are too much alike for this: 'hit' and 'hiss', 'try' and 'tray'.
  if (a.length < 4) return false;
  let at = 0;
  while (at < a.length && a[at] === b[at]) at += 1;
  if (at === 0) return false;
  const swapped = a[at] === b[at + 1] && a[at + 1] === b[at] && a.slice(at + 2) === b.slice(at + 2);
  return swapped || a.slice(at) === b.slice(at + 1) || a.slice(at + 1) === b.slice(at + 1);
}

/** Whether there are only words such as "the" or "my car" in it. For those, a search gives back everything. */
export const saysNothing = (text: string): boolean => wordsOf(text).length === 0;

/** The items that fit what was typed, best first, and all of them if it says nothing. `textsOf` tells where to look and how much a hit there counts. */
export function rank<T>(text: string, items: readonly T[], textsOf: (item: T) => [text: string, weight: number][]): T[] {
  const typed = wordsOf(text);
  if (typed.length === 0) return [...items];
  const entries = items.map((item) => ({
    item,
    score: 0,
    words: textsOf(item).flatMap(([part, weight]) => wordsOf(part).map((word) => ({ word, weight }))),
  }));
  const hitsOf = (fits: (word: Word) => number) => entries.map(({ words }) => Math.max(0, ...words.map(({ word, weight }) => weight * fits(word))));
  for (const word of typed) {
    let hits = hitsOf((other) => fit(word, other));
    // A word that is somewhere in the list is no typo, or 'fuses' would find 'fumes'.
    if (!hits.some(Boolean)) hits = hitsOf((other) => Number(almost(word.stem, other.stem)));
    const count = hits.filter(Boolean).length;
    if (count === 0) continue;
    // 'Eggs' says more than 'light', because only one item has it.
    const rarity = Math.log(1 + items.length / count);
    entries.forEach((entry, index) => {
      entry.score += hits[index]! * rarity;
    });
  }
  const best = Math.max(0, ...entries.map(({ score }) => score));
  return entries
    // Not 'best / 3', which rounds: a hit that counts exactly a third would come and go with the length of the list.
    .filter(({ score }) => score > 0 && score * 3 >= best)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}
