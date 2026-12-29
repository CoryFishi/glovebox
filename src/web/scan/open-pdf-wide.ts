import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Titles are often set wide, with a gap between all of their letters. pdf.js takes such gaps for spaces and makes
 * 'PA LO B R EA' of 'PALO BREA'. How a page is drawn says which of them are real.
 */
export interface Wide {
  /** With only the spaces it really has. */
  text: string;
  /** What is between two letters, in sizes of the letters. */
  gap: number;
}

/** With smaller gaps than this, pdf.js gets it right. */
const LEAST = 0.09;
/** So much more is between two words. */
const SPACE = 0.15;
/** How wide a space is that somebody typed. */
const TYPED = 0.28;
/** Further apart they are two texts. */
const APART = 2;

/** All texts of a page that are set wide. */
export function wideTexts(operations: readonly number[], args: readonly any[]): Wide[] {
  const found: Wide[] = [];
  let letters: { letter: string; gap: number }[] = [];
  let [size, spacing] = [1, 0];
  /** Where the line starts, where the last letter ended, and where the next one goes. */
  let [start, end, next] = [0, 0, 0];
  const finish = () => {
    found.push(...wideIn(letters));
    letters = [];
  };
  for (const [index, operation] of operations.entries()) {
    const [first, second] = args[index] ?? [];
    if (operation === OPS.setCharSpacing) spacing = first;
    if (operation === OPS.setFont || operation === OPS.setTextMatrix || operation === OPS.nextLine || operation === OPS.endText || (operation === OPS.moveText && second !== 0)) finish();
    if (operation === OPS.setFont) size = second;
    if (operation === OPS.beginText || operation === OPS.setTextMatrix) start = next = 0;
    if (operation === OPS.moveText) next = start += first;
    if (operation !== OPS.showText) continue;
    for (const glyph of first as (number | { unicode: string; width: number } | null)[]) {
      if (typeof glyph === 'number') next -= (glyph / 1000) * size;
      if (typeof glyph === 'number' || !glyph) continue;
      const gap = (next - end) / size;
      if (Math.abs(gap) > APART) finish();
      letters.push({ letter: glyph.unicode, gap });
      end = next + (glyph.width / 1000) * size;
      next = end + spacing;
    }
  }
  return found;
}

function wideIn(letters: readonly { letter: string; gap: number }[]): Wide[] {
  const typed = letters.map(({ letter }) => letter).join('').trim();
  // Somebody typed 'I N V O I C E   N O .' like that, with more spaces between the words.
  if (/^\p{L}( +[\p{L}:#.’'&]){2,}$/u.test(typed)) return [{ text: typed.replace(/(\S) (?=\S)/g, '$1').replace(/ +/g, ' '), gap: TYPED }];
  const inWords = letters.filter(({ letter }, index) => index > 0 && letter.trim() && letters[index - 1]!.letter.trim());
  const gap = inWords.map(({ gap }) => gap).sort((a, b) => a - b)[inWords.length >> 1] ?? 0;
  if (inWords.length < 2 || gap < LEAST) return [];
  const text = letters.map((one) => (one.gap > gap + SPACE ? ' ' : '') + one.letter).join('');
  return [{ text: text.replace(/\s+/g, ' ').trim(), gap }];
}

/** What a text of pdf.js really says if it is set wide, or `undefined`. */
export function wideAs(text: string, wide: readonly Wide[]): Wide | undefined {
  const letters = Array.from(text.replace(/\s/g, ''), (letter) => letter.replace(/[\\^$.*+?()[\]{}|]/, '\\$&'));
  const words = wide.length > 0 && letters.length > 1 && new RegExp(`(?<!\\S)${letters.join(' ?')}(?!\\S)`);
  for (const one of words ? wide : []) {
    const [found] = (words as RegExp).exec(one.text) ?? [];
    if (found && found.length <= text.trim().length) return { text: found, gap: one.gap };
  }
  return undefined;
}
