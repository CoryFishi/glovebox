/** Finds entries of the log by any words in them. Unlike the search for jobs, it takes all of them, so more words find less. */

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '');

const wordsOf = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** 'brakes' has to find 'Brake fluid', and 'changed' has to find 'Oil change'. */
const stemOf = (word: string) => (word.length > 4 ? word.replace(/(?:ing|ed|es|s)$/, '') : word);

/** Tells whether a text has all the typed words in it, or at least their beginnings. */
export function matcherOf(typed: string): (text: string) => boolean {
  const wanted = wordsOf(typed).map(stemOf);
  return (text) => {
    const words = wordsOf(text);
    return wanted.every((word) => words.some((one) => one.startsWith(word)));
  };
}
