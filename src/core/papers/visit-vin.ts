import type { Row, Said } from './paper.ts';
import { above, before, CLEAR, clearness, LEGIBLE, linesOf, partsAt, piecesAt, says, saysLast, type Label, type Line, type Part, type Place } from './visit-lines.ts';

/** The end of the car's VIN. The whole number is nobody's business, so only its last four characters leave this file. */

/**
 * Where the rows have a VIN, up to its last four characters, so that whoever keeps the words of a paper can leave it out.
 * One that was read wrong counts too, and one in several pieces has a part in each of them.
 */
export function vinsOn(rows: readonly Row[]): Part[] {
  const lines = linesOf(rows);
  return lines.flatMap((line) => likeVins(lines, line)).flatMap(partsAt);
}

const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const VALUES: Readonly<Record<string, number>> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };

/** One digit in the middle of a VIN proves the others. Cars made for Europe don't have it. */
function isProven(vin: string): boolean {
  const rest = [...vin].reduce((sum, sign, at) => sum + (VALUES[sign] ?? Number(sign)) * WEIGHTS[at]!, 0) % 11;
  return vin[8] === (rest === 10 ? 'X' : String(rest));
}

/** I, O and Q are never in a VIN, and its last four signs are digits. */
const asVin = (text: string): string =>
  text.toUpperCase().replace(/I/g, '1').replace(/[OQ]/g, '0').replace(/.{4}$/, (end) => end.replace(/[SBZGLDT]/g, (sign) => ({ S: '5', B: '8', Z: '2', G: '6', L: '1', D: '0', T: '7' })[sign]!));

/** Pairs that text recognition mixes up. */
const MIXED = ['5S', '8B', '2Z', '6G', '0D', '1L', '1T', '7T', 'EF', '4A', 'UV', 'VY', 'CG', 'PR', 'MN', 'HN', 'KX', 'S8', '38', '3B', '56', '17', '69', '08'];

const VIN = says('vin', 'vehicle id', 'vehicle i d', 'v i n', 'serial', 'vin no', 'vehicle id no', 'vehicle identification');

export function vinEndOf(lines: readonly Line[]): Said<string> | undefined {
  const whole = lines.flatMap((line) => vinsIn(lines, line)).map(({ place, vin, isNamed }) => ({ place, end: vin.slice(-4), isNamed, isRight: isProven(vin), isNearly: isNearlyProven(vin), clear: clearness(place) }));
  const [best] = whole.sort((a, b) => Number(b.isRight) - Number(a.isRight) || b.clear - a.clear);
  if (!best) return lines.flatMap((line) => endsIn(lines, line))[0];
  const isRivaled = whole.some(({ end, isRight }) => end !== best.end && isRight === best.isRight);
  // Where every letter has a box of its own, reading is hard, but the digit in the middle proves them all.
  const isClear = best.clear > (best.isRight ? LEGIBLE : best.isNearly ? CLEAR : 0.95) || (best.isRight && best.isNamed);
  return { value: best.end, from: piecesAt(best.place), sure: !isRivaled && isClear };
}

const LAST = saysLast('vin', 'vin last', 'vin ending', 'vin ending in', 'vin ends in', 'vin end', 'vin no', 'vin number', 'vin last digits', 'vehicle id', 'vehicle id no', 'vehicle identification no', 'vehicle identification number');

/** 'VIN ending in 0417', 'VIN …301294', 'VIN (LAST 8)  U6040417' */
function endsIn(lines: readonly Line[], line: Line): Said<string>[] {
  // The second of '1402/1409' is where the odometer stood when the car left.
  return [...line.text.matchAll(/(?<![A-Za-z\d]|\d ?\/ ?)(?<hidden>[*xX#•]{3,})?[A-Z\d]{0,4}(?<end>\d{4})(?![\w.,/-]*[\w])/g)].flatMap((found) => {
    const { hidden, end } = found.groups!;
    const place = { line, from: found.index, to: found.index + found[0].length };
    const label = [before(place), above(lines, place)].find((one) => one && isRightBefore(one, place) && LAST.test(one.shape));
    // 'VIN: 2008 PONTIAC' only has an empty field.
    const isYear = /^(?:19|20)\d\d$/.test(found[0]) && !hidden && !/last|end|[.…*]{2}/i.test(label?.text ?? '');
    // The plate can stand right next to the VIN: 'CGR2217'
    const isPlate = found[0].length > 4 && !hidden && !/\d{5}$/.test(found[0]);
    return label && !isYear && !isPlate ? [{ value: end!, from: piecesAt(place), sure: clearness(place) > CLEAR }] : [];
  });
}

const isRightBefore = ({ where, place }: Label, { line, from }: Place): boolean => where === 'above' || !/[A-Za-z\d]/.test(line.text.slice(place.to, from));

/** One mistake in front of the last four explains why the number doesn't prove itself. */
const isNearlyProven = (vin: string): boolean =>
  /^\d{4}$/.test(vin.slice(-4)) && [...vin.slice(0, -4)].some((sign, at) => MIXED.some((pair) => pair.includes(sign) && isProven(vin.slice(0, at) + pair.replace(sign, '') + vin.slice(at + 1))));

/** Whether a text has a whole VIN in it, also one that was read wrong. */
export function hasVin(text: string): boolean {
  const lines = linesOf([{ page: 0, text, pieces: [] }]);
  const [line] = lines;
  const words = wordsOf(line!);
  return words.some((_, index) => runsFrom(words.slice(index)).some((run) => strengthOf(lines, line!, run) > 1));
}

interface Word {
  text: string;
  from: number;
  to: number;
}

const wordsOf = (line: Line): Word[] => [...line.text.matchAll(/[A-Za-z\d]+/g)].map((found) => ({ text: found[0], from: found.index, to: found.index + found[0].length }));

/** Everything that is a VIN or looks like one, without its last four characters. */
function likeVins(lines: readonly Line[], line: Line): Place[] {
  const words = wordsOf(line);
  const runs = words.flatMap((_, index) => runsFrom(words.slice(index))).flatMap((run) => {
    const strength = strengthOf(lines, line, run);
    return strength ? [{ ...run, strength }] : [];
  });
  const found: Run[] = [];
  for (const run of runs.sort((a, b) => b.strength - a.strength || Math.abs(a.text.length - 17) - Math.abs(b.text.length - 17))) {
    if (!found.some(({ from, to }) => run.from < to && from < run.to)) found.push(run);
  }
  return found.map(({ from, to }) => ({ line, from, to: from + [...line.text.slice(from, to).matchAll(/[A-Za-z\d]/g)].at(-4)!.index }));
}

/** Words that stand right next to each other. */
interface Run extends Word {
  words: readonly Word[];
}

function runsFrom(words: readonly Word[]): Run[] {
  const runs: Run[] = [];
  let text = '';
  for (const [index, word] of words.entries()) {
    text += word.text;
    if (text.length > 20 || (index > 0 && word.from - words[index - 1]!.to > 1)) break;
    runs.push({ text, from: words[0]!.from, to: word.to, words: words.slice(0, index + 1) });
  }
  return runs;
}

/** How much a run looks like a VIN. A camera can lose some of the characters or see too many, and still everybody could read it. */
function strengthOf(lines: readonly Line[], line: Line, { text, from, to, words }: Run): number {
  const digits = text.replace(/\D/g, '').length;
  if (digits < 4 || digits > text.length - 2) return 0;
  const isNamed = () => isNamedVin(lines, { line, from, to });
  const isEnded = /\d{4}$/.test(asVin(text));
  if (words.length === 1) return text.length > 14 && !isWords(text) ? 3 : text.length > 5 && isEnded && isNamed() ? 1 : 0;
  // 'HECTOR LUNA 418 1187' can stand below the word VIN, too.
  if (!isEnded || words.some((word) => /^[A-Za-z]{4,}$/.test(word.text))) return 0;
  const between = line.text.slice(from, to).replace(/[A-Za-z\d]/g, '');
  const specks = between.replace(/\s/g, '');
  // '2CKDL/43F3U6040417' has nothing but a speck in it.
  if (text.length === 17 && specks.length < 2 && (between === specks ? isVin(text) : isProven(asVin(text)))) return 2;
  return text.length > 14 && text.length < 20 && /^[./,]*$/.test(specks) && isNamed() ? 1 : 0;
}

/** Also with spaces in it, because some forms have a box for each letter. */
function vinsIn(lines: readonly Line[], line: Line): { place: Place; vin: string; isNamed: boolean }[] {
  const words = wordsOf(line);
  return words.flatMap((first, index) => {
    let text = '';
    let end = first.from;
    for (const { text: word, from, to } of words.slice(index)) {
      if (from - end > 1) break;
      text += word;
      end = to;
      if (text.length < 17) continue;
      const place = { line, from: first.from, to };
      const isNamed = isNamedVin(lines, place);
      // 'Customer5095550117' without its first letter has 17 signs, too.
      const isWord = /[a-z]{3}/.test(text) && /[A-Z]/.test(line.text);
      return text.length === 17 && isVin(text) && (isNamed || (word === text && !isWord)) ? [{ place, vin: asVin(text), isNamed }] : [];
    }
    return [];
  });
}

/** Text recognition loses the spaces between words: '2027or101614miles'. Only European VINs have that many letters in a row, 'WVWZZZAUZUW', and the end is always a number. */
const isWords = (text: string): boolean => (/[A-Za-z]{9}/.test(text) && !/^[A-Z\d]{3}ZZZ/i.test(text)) || !(/\d.*\d.{0,2}$/.test(text.slice(-4)) || /^[\dBDGILOQSZT]{4}$/i.test(text.slice(-4)));

const isNamedVin = (lines: readonly Line[], place: Place): boolean => [before(place), above(lines, place)].some((label) => label && VIN.test(label.shape));

const isVin = (text: string): boolean => {
  const digits = text.replace(/\D/g, '').length;
  return digits > 5 && digits < 16 && !isWords(text) && /[A-Za-z]/.test(text.slice(0, 5)) && /^\d{3,4}$/.test(asVin(text).slice(-4).replace(/[A-Z]/, ''));
};
