import { partsNamed } from './job-words.ts';
import { says, shapeOf } from './visit-lines.ts';
import { plainOf } from './visit-words.ts';

/** Tells whether two sentences are about the same thing. Papers name most things more than once. */

const SIDES = /^(?:left|right|front|rear|upper|lower|inner|outer|driver|passenger)$/;
const OPPOSITES = [['left', 'right'], ['front', 'rear'], ['upper', 'lower'], ['inner', 'outer'], ['driver', 'passenger']] as const;
const EMPTY = /^(?:and|the|for|with|from|new|set|both|two|all|assembly|asm|service|labor|old|out|off|was|were|has|been|includ\w*|system|complimentary|perform\w*|vehicle|car)$/;
const REPLACED = says('replaced', 'replace', 'replacement', 'installed', 'install', 'installation', 'remove', 'removed', 'rebuilt', 'swapped', 'changed', 'fitted', 'renewed');

/** 'Tire hotel' is where the other tires are stored. */
const STORED = /^(?:hotel|stor(?:e|ed|age|ing))$/;
const stemOf = (word: string): string => (STORED.test(word) ? 'store' : word.replace(/(?:ed|es|s|ing)$/, '').slice(0, 6));

export interface Content {
  words: ReadonlySet<string>;
  sides: ReadonlySet<string>;
}

/** The words that say what a sentence is about, without where it is and what was done. */
export function contentOf(text: string): Content {
  // 'HOSE ASM,RR BRK' is the part for 'replaced rear brake hose'.
  const all = plainOf(text).text.match(/[a-z]{3,}/g) ?? [];
  const own = all.filter((word) => !SIDES.test(word) && !EMPTY.test(word) && !REPLACED.test(shapeOf(word)));
  return { words: new Set(own.map(stemOf)), sides: new Set(all.filter((word) => SIDES.test(word))) };
}

/** The left one and the right one are two. */
const areApart = (a: Content, b: Content): boolean =>
  OPPOSITES.some(([one, other]) => [[a, b], [b, a]].some(([x, y]) => x!.sides.has(one) && !x!.sides.has(other) && y!.sides.has(other) && !y!.sides.has(one)));

export function isSame(one: string, other: string): boolean {
  const [a, b] = [contentOf(one), contentOf(other)];
  const [few, many] = a.words.size <= b.words.size ? [a, b] : [b, a];
  if (few.words.size === 0) return many.words.size === 0;
  if (few.words.has('store') && many.words.has('store')) return true;
  return !areApart(a, b) && [...few.words].filter((word) => many.words.has(word)).length > few.words.size * 0.6;
}

/** Whether `text` has all the words of something that `finding` names: 'play in wheel bearing' and 'replaced wheel hub and bearing'. */
export function isAbout(text: string, finding: string): boolean {
  const own = contentOf(text);
  return !areApart(own, contentOf(finding)) && partsNamed(finding).some((part) => [...contentOf(part).words].every((word) => own.words.has(word)) && contentOf(part).words.size > 0);
}
