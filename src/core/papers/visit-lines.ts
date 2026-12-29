import type { Piece } from '../records.ts';
import type { Row } from './paper.ts';
import { isPhoto } from './rows.ts';
import { alike, isKnown, mender, remembered, speller } from './visit-words.ts';

/** The rows of a paper, ready to look for words and for what stands next to them. */

export interface Line {
  /** Its place among all lines of the visit, from 0. */
  at: number;
  page: number;
  /** As it stands there, with a tab before each new column. `shape` and `digits` are the same text letter by letter. */
  text: string;
  /** For words: small letters, and what looks alike is the same. See `says`. */
  shape: string;
  /** For numbers: '1O5' and 'l05' are 105. */
  digits: string;
  cells: readonly Cell[];
  pieces: readonly Piece[];
  middle: number;
  height: number;
  /** Whether its page was read from a picture, so that anything on it can be misread. */
  isPhoto: boolean;
}

/** What stands in one column of a line. */
export interface Cell {
  text: string;
  /** Where it begins and ends in the text of the line. */
  from: number;
  to: number;
  left: number;
  right: number;
}

/** A part of a line. */
export interface Place {
  line: Line;
  from: number;
  to: number;
}

export function linesOf(rows: readonly Row[]): Line[] {
  const photos = new Set(rows.filter(({ pieces }) => isPhoto(pieces)).map(({ page }) => page));
  return rows.map(({ page, text, pieces }, at) => {
    const line: Line = {
      at, page, text, shape: shaped(text), digits: asDigits(text), cells: [], pieces,
      middle: average(pieces.map(({ y, height }) => y + height / 2)),
      height: average(pieces.map(({ height }) => height)),
      isPhoto: photos.has(page),
    };
    let from = 0;
    line.cells = text.split('\t').map((words) => {
      const cell = { text: words, from, to: from + words.length };
      from = cell.to + 1;
      return { ...cell, left: xOf(line, cell.from), right: xOf(line, cell.to) };
    });
    return line;
  });
}

const average = (numbers: readonly number[]) => numbers.reduce((sum, number) => sum + number, 0) / Math.max(1, numbers.length);

/** Each piece with where it begins in the text of its line. */
function piecesWithin(line: Line, from: number, to: number): { piece: Piece; begin: number }[] {
  let begin = 0;
  return line.pieces.flatMap((piece) => {
    const here = { piece, begin };
    begin += piece.text.length + 1;
    return here.begin < to && here.begin + piece.text.length > from ? [here] : [];
  });
}

export const piecesAt = ({ line, from, to }: Place): Piece[] => piecesWithin(line, from, to).map(({ piece }) => piece);

/** A part of what one piece says. */
export interface Part {
  piece: Piece;
  /** Where it begins and ends in the text of the piece. */
  from: number;
  to: number;
}

export const partsAt = ({ line, from, to }: Place): Part[] =>
  piecesWithin(line, from, to).map(({ piece, begin }) => ({ piece, from: Math.max(0, from - begin), to: Math.min(piece.text.length, to - begin) }));

/** How likely every sign of a place was read right, from 0 to 1. What stood in the file as words wasn't misread at all. */
export const clearness = ({ line, from, to }: Place): number =>
  piecesWithin(line, from, to).reduce((all, { piece: { text, sure = 1 }, begin }) => all * sure ** ((Math.min(to, begin + text.length) - Math.max(from, begin)) / text.length), 1);

const WORD = 6;
/** The same for a word of it. A long sentence with one wrong letter still says what it says. */
export const legibility = (place: Place): number => Math.min(1, ...piecesAt(place).map(({ text, sure = 1 }) => sure ** Math.min(1, WORD / text.length)));

/** From here on, a value can be counted on. Of 2,640 numbers on photos that were as clear as this, two were wrong. */
export const CLEAR = 0.8;
/** This is enough for a value that something else on the paper proves. */
export const LEGIBLE = 0.4;

/** Whether digits right beside a number on a photo may belong to it: '1 51,204', '1512 04' and '1 249.99'. */
export function isSplit(place: Place): boolean {
  const { line, from, to } = place;
  const text = line.digits.slice(from, to).trim();
  const [first = '', ...more] = text.split(/[.,]/);
  if (!/^\d+$/.test(first) || !line.isPhoto) return false;
  const isPrice = more.at(-1)?.length === 2;
  const room = more.length === 0 ? 6 - first.length : isPrice && first.length === 3 ? 3 : 3 - first.length;
  const ahead = /(?<!\d)\d+(?= $)/.exec(line.digits.slice(0, from))?.[0].length ?? 0;
  const behind = more.length > 0 ? 0 : /^ (\d+)/.exec(line.digits.slice(to))?.[1]!.length ?? 0;
  return [ahead, behind].some((count) => count > 0 && count <= room);
}

/** How far from the left edge of the page a letter stands. */
export function xOf(line: Line, index: number): number {
  const { piece, begin } = piecesWithin(line, index, index + 1)[0] ?? piecesWithin(line, index - 1, index)[0] ?? { piece: line.pieces.at(-1), begin: 0 };
  return piece ? piece.x + piece.width * Math.min(1, Math.max(0, (index - begin) / Math.max(1, piece.text.length))) : 0;
}

/** Digits inside a word are misread letters. At its end they may be real: 'CORR2', but 'TOTAL 68'. */
const shaped = (text: string): string =>
  sameLength(text.toLowerCase(), text).replace(/[a-z0-9|!$]*[a-z][a-z0-9|!$]*/g, (word) => {
    const letters = word.replace(/[^a-z]/g, '').length;
    const tail = /(?:\d{2,}|\$\d*)$/.exec(word)?.index ?? word.length;
    return letters > 2 && letters * 2 > tail ? alike(word.slice(0, tail)) + word.slice(tail) : word.replaceAll('i', 'l');
  });

/** Letters inside a number are misread digits. */
const asDigits = (text: string): string =>
  text.replace(/(?<![A-Za-z])[\dOoQDIl|SBZ]*\d[\dOoQDIl|SBZ]*(?:[.,/:-][\dOoQDIl|SBZ]+)*(?![A-Za-z])|(?<![A-Za-z\d])[OoIlSB]{1,3}[.,]\d\d(?!\w)/g, (word) =>
    // An 'S' before an amount is a '$'.
    word.replace(/^S(?=\d[\d,]*[.,]\d\d$)/, '$').replace(/[OoQDIl|SBZ]/g, (sign, _, all: string) =>
      all.replace(/[^A-Za-z|]/g, '').length * 2 <= all.replace(/[^\dA-Za-z|]/g, '').length || /^[Oo][.,]/.test(all) ? (({ I: '1', l: '1', '|': '1', S: '5', B: '8', Z: '2' })[sign] ?? '0') : sign));

/** Some letters get longer when they get small, and then nothing would stand at the same place any more. */
const sameLength = (text: string, like: string): string => (text.length === like.length ? text : like.replace(/[A-Z]/g, (letter) => letter.toLowerCase()));

const LINK = '[ \\t.,/:#&()_\'’-]*';
/** The words of all rules, to find them again in a label where one letter was misread. */
const spelling = speller(5);
/** Dot matrix printers make round letters that all look like an O. */
const ROUND: Readonly<Record<string, string>> = { c: '[co]', d: '[do]', o: '[ocdq]' };

const ruleOf = (phrase: string): string =>
  phrase.split(' ').map((word) => {
    spelling.learn(word);
    // 'Paid' with a round 'd' is the 'Palo' of a street.
    return word.length > 4 ? alike(word).replace(/[cdo]/g, (letter) => ROUND[letter]!) : shaped(word);
  }).join(LINK);

/** A rule for the `shape` of a line or a label that finds these words, also without the space between them. */
export const says = (...phrases: string[]): RegExp => new RegExp(`(?<![a-z])(?:${phrases.map(ruleOf).join('|')})(?![a-z])`);

/** The same if there is nothing else but numbers and signs. */
export const saysOnly = (...phrases: string[]): RegExp => new RegExp(`^[^a-z]*(?:${phrases.map(ruleOf).join('|')})[^a-z]*$`);

/** The same if they are the last words, and so the ones next to the value. */
export const saysLast = (...phrases: string[]): RegExp => new RegExp(`(?<![a-z])(?:${phrases.map(ruleOf).join('|')})[^a-z]*$`);

/** 'W.O.' is one too. */
export const hasWords = (text: string): boolean => /[a-z]{2}|\b[a-z]\. ?[a-z]\b/i.test(text);

/** The words that tell what a value is: before it in its line, or else above it, as on a form with a table. */
export interface Label {
  text: string;
  shape: string;
  where: 'before' | 'above';
  place: Place;
}

/** Puts the spaces of a sentence right, with the words of the rules and those that shops use. */
export const spaced = mender(spelling, (words) => words.some((word) => word === 'not' || word.length > 7));

/** Words with one wrong letter become the word of a rule that they look like. */
const spelled = (shape: string): string => shape.replace(/[a-z]{5,}/g, (word) => alike(spelling.exact(word) ?? (isKnown(word) ? word : spelling.almost(word)) ?? word));

/** Short words that turn a sentence around, with a letter missing, where they can't be anything else: 'were ot installed', 'customer sid no'. */
const MISREAD: readonly [wrong: RegExp, right: string][] = [
  [/\b(?:ot|nt|no[ -]t)(?= (?:installed|needed|done|replaced|included|covered|necessary|required|tested|checked|performed|approved|authorized)\b)/gi, 'not'],
  [/\bno(?= (?:needed|required|necessary|approved|authorized)\b)|(?<=\b(?:is|are|was|were|been) )no(?= (?:installed|done|replaced|included|covered|tested|checked|performed)\b)/gi, 'not'],
  [/\b(?:aid|sid|sad|sai)(?= no\b)/gi, 'said'],
  [/(?<=\bsaid )[no](?=[.,;]|\W*$)/gi, 'no'],
  [/\b(?:aid|pid|pad|pai)(?= (?:b[ -]?y|in full|with (?:check|cash|card))\b)/gi, 'paid'],
  [/\bb[ -]y\b|(?<=\bpaid )[by](?= ins)/gi, 'by'],
  [/\binspec\b/gi, 'inspect'],
  [/\b(sub)?(?:otal|ttal|toal|totl)\b/gi, '$1total'],
  [/\bwashe(?= fluid)/gi, 'washer'],
  [/(?<=\bsyn(?:th(?:etic)?)? )bled\b/gi, 'blend'],
];
const reread = (text: string): string => MISREAD.reduce((words, [wrong, right]) => words.replace(wrong, right), text);

/** The shape of a sentence, for the rules of `says`. */
export const shapeOf = remembered((text: string): string => spelled(shaped(reread(spaced(text).text))));

function labelAt(line: Line, from: number, to: number, where: Label['where']): Label {
  const text = line.text.slice(from, to).trim();
  return { text, shape: shapeOf(text), where, place: { line, from, to } };
}

/** They don't tell what a value is, so the words before them still count: 'Last visit  72,918 on Dec 14'. */
const LINKS = /^(?:[^a-z]|\d ?(?:ml|mlles|km)(?![a-z])|(?<![a-z])(?:on|at|or|by|and|to|of|from|the|ls|was|no|nr|number)(?![a-z]))*$/;

/** The nearest words to the left. */
export function before({ line, from }: Place): Label | null {
  const own = line.cells.find((cell) => cell.from <= from && from <= cell.to);
  const isNamed = own && hasWords(line.text.slice(own.from, from));
  if (isNamed && !LINKS.test(line.shape.slice(own.from, from))) return labelAt(line, own.from, from, 'before');
  const cell = line.cells.findLast(({ to, text }) => to <= (own?.from ?? from) && hasWords(text));
  return cell ? labelAt(line, cell.from, isNamed ? from : cell.to, 'before') : isNamed ? labelAt(line, own.from, from, 'before') : null;
}

/** How many lines above a value its label can be. On a form, other columns can have lines in between. */
const ABOVE = 4;

/** The nearest words right above, if no other value stands between them or with them. */
export function above(lines: readonly Line[], { line, from, to }: Place): Label | null {
  const [left, right] = [xOf(line, from), xOf(line, to)];
  for (let back = 1; back <= ABOVE; back += 1) {
    const other = lines[line.at - back];
    if (!other || other.page !== line.page || line.middle - other.middle > ABOVE * 1.6 * Math.max(line.height, other.height)) return null;
    const cell = nearest(other.cells.filter((one) => Math.min(one.right, right) > Math.max(one.left, left)), left, right) ?? nearest(other.cells.filter((one) => Math.abs(one.left - left) < 0.02), left, right);
    if (!cell) continue;
    return hasWords(cell.text) && !/\d\d/.test(cell.text) ? labelAt(other, cell.from, cell.to, 'above') : null;
  }
  return null;
}

function nearest(cells: readonly Cell[], left: number, right: number): Cell | undefined {
  const off = (cell: Cell) => Math.abs(cell.left + cell.right - left - right);
  return [...cells].sort((a, b) => off(a) - off(b))[0];
}
