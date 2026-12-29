import type { Piece } from '../records.ts';
import { isSame } from '../versions.ts';
import { lettersOf } from '../words.ts';
import { historyOn, rowsIn, visitsOn } from './made-out.ts';
import type { About, Row, Said, Visit } from './paper.ts';
import { clearnessOf } from './pieces.ts';
import { asSeen, isNextTo, isSamePage, type Placed } from './same-page.ts';

/**
 * What tells that two photos belong together. Whoever empties a glove box takes one receipt after the other, often from the
 * same shop, so that they look alike or come in a row says nothing.
 */

/** One page, made out as far as somebody asks for it, because that takes a while. */
export class Page {
  readonly number: number;
  readonly pieces: readonly Piece[];
  #rows: readonly Row[] | undefined;
  #words: readonly string[] | undefined;
  #placed: readonly Placed[] | undefined;

  constructor(number: number, pieces: readonly Piece[]) {
    this.number = number;
    this.pieces = pieces;
  }

  get rows(): readonly Row[] {
    return (this.#rows ??= rowsIn(this.number === 0 ? this.pieces : this.pieces.map((piece) => ({ ...piece, page: 0 }))));
  }

  visit(about: About): Visit | undefined {
    return this.visits(about)[0];
  }

  /** Two receipts can lie next to each other. */
  visits(about: About): readonly Visit[] {
    return visitsOn(this.rows, about);
  }

  /** It has many days, numbers and sums, and none of them is that of the paper. */
  isHistory(about: About): boolean {
    return (historyOn(this.rows, about)?.entries.length ?? 0) > 1;
  }

  get words(): readonly string[] {
    return (this.#words ??= this.placed.map(({ word }) => word));
  }

  get placed(): readonly Placed[] {
    return (this.#placed ??= this.pieces.flatMap(({ text, x, y, width, height, sure = 1 }) =>
      wordsIn(text).map(({ word, middle }) => ({ word, x: x + (width * middle) / text.length, y: y + height / 2, sure })),
    ));
  }

  /** How much could be read. */
  get legible(): number {
    return this.pieces.reduce((sum, { text, sure = 1 }) => sum + text.length * sure, 0);
  }

  get clearness(): number {
    return clearnessOf(this.pieces);
  }

  /** 'Page 2 of 3' */
  get mark(): { page: number; of?: number } | undefined {
    for (const { text } of this.pieces) {
      const [, page, of] = /\b(?:page|pg)\W{0,3}(\d{1,2})\b(?:\s*(?:of|\/)\s*(\d{1,2})\b)?/i.exec(text) ?? /^\W*(\d{1,2}) of (\d{1,2})\W*$/i.exec(text) ?? [];
      if (Number(page) > 0) return { page: Number(page), ...(of && { of: Number(of) }) };
    }
    return undefined;
  }

  get goesOn(): boolean {
    const { page, of = 0 } = this.mark ?? {};
    return (page !== undefined && page < of) || this.pieces.some(({ text }) => /\bcontinue[ds]? (?:on|next|over)\b|\bsee (?:next page|reverse|other side|back)\b|\bmore on next page\b/i.test(text));
  }

  /** The back of an invoice has nothing but small print. */
  isBack(about: About): boolean {
    if (this.words.length < 40 || new Set(this.words.filter((word) => LEGAL.test(word))).size < 4) return false;
    const { on, number, cost, odometer, vinEnd } = this.visit(about) ?? {};
    return !on && !number && !cost && !odometer && !vinEnd;
  }
}

const known = new WeakMap<readonly Piece[], readonly Page[]>();

/** The pages of a file that have something on them. Whatever comes in is compared with every paper, so what was made out once is kept. */
export function pagesIn(pieces: readonly Piece[]): readonly Page[] {
  const pages = known.get(pieces) ?? pagesOf([...Map.groupBy(pieces, ({ page }) => page)], pieces);
  known.set(pieces, pages);
  return pages;
}

/** A single page keeps the pieces as they are, because whatever was made out of the file goes for the page too. */
const pagesOf = (groups: readonly [number, readonly Piece[]][], all: readonly Piece[]): readonly Page[] => groups.map(([number, its]) => new Page(number, groups.length === 1 ? all : its));

const LEGAL = /^(?:terms|conditions|warrant(?:y|ies|s|ed)|liab(?:le|ility)|lien|authori[sz]\w+|agree\w*|disclaim\w*|implied|expressly?|consequential|incidental|hereby|merchantability|purchaser|undersigned|responsible|void|arbitration|attorney\w*)$/;

/** Each with the place of its middle in the text. */
const wordsIn = (text: string) =>
  [...text.matchAll(/[\p{L}\d]+(?:[.,:/-][\p{L}\d]+)*/gu)].filter(([word]) => word.length > 2).map(({ 0: word, index }) => ({ word: word.toLowerCase(), middle: index + word.length / 2 }));

/** `null` if one of them wasn't clear. */
const compared = (a: Said<unknown> | undefined, b: Said<unknown> | undefined): boolean | null => (a?.sure && b?.sure ? isSame(a.value, b.value) : null);

/** The same letters are the same shop, however clear they are. */
const ofOneShop = (a: Visit | undefined, b: Visit | undefined): boolean | null => (a?.shop && b?.shop && lettersOf(a.shop.value) === lettersOf(b.shop.value) ? true : compared(a?.shop, b?.shop));

/** A letter in it may have been taken for another one. */
const numberIn = (visit: Visit | undefined): Said<string> | undefined => visit?.number && { ...visit.number, value: asSeen(visit.number.value) };

/** Below this, a photo was hard to read, and can be taken for anything. */
const CLEAR = 0.85;

/** Whether both show the same page. */
export function isRetake(one: Page, other: Page, about: About): boolean {
  if (one.mark && other.mark && one.mark.page !== other.mark.page) return false;
  if (!isSamePage(one.placed, other.placed)) return false;
  const [mine, theirs] = [one.visits(about), other.visits(about)];
  // A photo of two receipts next to each other isn't one of either of them.
  const [more, page] = mine.length > theirs.length ? [mine, other] : [theirs, one];
  if (mine.length !== theirs.length && !more.every((visit) => isOn(visit, page))) return false;
  const isClear = Math.min(one.clearness, other.clearness) > CLEAR;
  return Array.from({ length: Math.max(1, Math.min(mine.length, theirs.length)) }, (_, index) => mayBeOne(mine[index], theirs[index], isClear)).every((is) => is);
}

/** Whether most of what tells this receipt from others stands on that page too. */
function isOn({ on, number, odometer, cost }: Visit, page: Page): boolean {
  const facts = [on, number, odometer, cost].map((said) => digitsOf(said?.from ?? [])).filter((digits) => digits.length > 0);
  return facts.filter((digits) => digitsOf(page.pieces).includes(digits)).length > facts.length / 2;
}

const digitsOf = (pieces: readonly Piece[]): string => pieces.map(({ text }) => text.replace(/\D/g, '')).join('');

/** Whether nothing speaks against it that both are the same receipt. */
function mayBeOne(a: Visit | undefined, b: Visit | undefined, isClear: boolean): boolean {
  // An estimate and its invoice can have every line in common.
  if ((a?.is === 'estimate') !== (b?.is === 'estimate') && isClear) return false;
  // A car wash prints nothing but the day, and costs the same every time.
  const isNumbered = [[numberIn(a), numberIn(b)], [a?.odometer, b?.odometer]].some(([mine, theirs]) => !!mine && isSame(mine.value, theirs?.value));
  if (compared(a?.on, b?.on) === false && !isNumbered) return false;
  // A shop can write two invoices for one day, and only the number and the sum tell them apart. For two cars, the sum is often the same.
  if (compared(numberIn(a), numberIn(b)) === false && (compared(a?.cost, b?.cost) !== true || (isClear && isNextTo(a!.number!.value, b!.number!.value)))) return false;
  // Both of them are hardly wrong at once, however blurred it is.
  if ([[numberIn(a), numberIn(b)], [a?.cost, b?.cost]].every(([mine, theirs]) => mine && theirs && !isSame(mine.value, theirs.value))) return false;
  const facts: readonly (readonly [Said<unknown> | undefined, Said<unknown> | undefined])[] = [[a?.on, b?.on], [numberIn(a), numberIn(b)], [a?.odometer, b?.odometer], [a?.vinEnd, b?.vinEnd], [a?.cost, b?.cost]];
  // One of them can be read wrong. The next visit differs in more than that.
  if (facts.filter(([mine, theirs]) => compared(mine, theirs) === false).length > 1) return false;
  // On a blurred photo nothing is sure, but hardly all of it is wrong.
  const both = facts.filter(([mine, theirs]) => mine && theirs);
  return both.length < 3 || both.some(([mine, theirs]) => isSame(mine!.value, theirs!.value));
}

/** Whether both are pages of the same invoice, or of the same history. */
export function belongTogether(one: Page, other: Page, about: About): boolean {
  const [mark, next] = [one.mark, other.mark];
  if (mark && next && (mark.page === next.page || (mark.of ?? next.of) !== (next.of ?? mark.of) || Math.max(mark.page, next.page) > (mark.of ?? next.of ?? Infinity))) return false;
  const shared = sharedBy(one, other);
  const hasStrip = (!mark || !next) && (stripOf(one.rows, other.rows) > 0 || stripOf(other.rows, one.rows) > 0);
  const isWithBack = one.isBack(about) !== other.isBack(about);
  const isMarked = (mark && next) || one.goesOn || other.goesOn || ((mark ?? next)?.page ?? 1) > 1;
  // Making out both pages takes long, and most photos have nothing in common. The number of a small shop is too short to be among these.
  if (shared.length === 0 && !hasStrip && !isWithBack && !isMarked) return false;

  const [a, b] = [one.visit(about), other.visit(about)];
  const isSameCar = compared(a?.vinEnd, b?.vinEnd);
  if (isSameCar === false) return false;
  // A photo of two receipts next to each other is no page of one of them.
  if (one.visits(about).length > 1 || other.visits(about).length > 1) return false;
  const isSameShop = ofOneShop(a, b);
  const histories = [one, other].filter((page) => page.isHistory(about)).length;
  if (histories > 0) return hasStrip || (histories > 1 && !!isMarked && !!isSameCar && !!isSameShop);

  const isSameNumber = compared(numberIn(a), numberIn(b));
  // Two invoices of one day begin with the same rows, and these look like a strip.
  if (isSameNumber === false || compared(a?.on, b?.on) === false) return false;
  if (hasStrip) return true;
  if (isSameShop === false && !isSameNumber) return false;
  // Every small shop has had a number like that.
  if (shared.length === 0 && isSameNumber && !(isSameShop ?? (mark && next))) return false;
  const link = shared.filter((number) => !OF_THE_CAR.test(number));
  // The whole town has the same ZIP code.
  if (mark && next) return !!isSameNumber || link.some((number) => number.length > 5);
  if ([compared(a?.odometer, b?.odometer), compared(a?.cost, b?.cost)].includes(false)) return false;
  return isWithBack || !!isSameNumber || (!!isMarked && link.length > 2);
}

/** Another shop can have given out a shorter one too. */
const LONG = 5;

/** Whether both have the number of one invoice and one of them can't be all of it. Then they belong together, whatever came in between. */
export function isRest(one: Page, other: Page, about: About): boolean {
  const number = numberIn(other.visit(about));
  // Most papers don't have that number on them at all, and making them out takes long.
  if (!number?.sure || number.value.length < LONG || !one.words.some((word) => asSeen(word).endsWith(number.value))) return false;
  const [a, b] = [one.visit(about), other.visit(about)];
  // The estimate and the invoice of one visit are two papers.
  const isPart = [one, other].some(({ mark, goesOn }) => !!mark || goesOn) || !a?.on || !b?.on;
  return isPart && (a?.is === 'estimate') === (b?.is === 'estimate') && !!compared(numberIn(a), number) && ofOneShop(a, b) !== false;
}

/** Long numbers that are on both, such as that of the invoice or of the shop's phone. */
function sharedBy(one: Page, other: Page): string[] {
  const [mine, theirs] = [one, other].map(({ words }) => new Map(words.filter((word) => word.replace(/\D/g, '').length > 4).map((word) => [asSeen(word), word])));
  return [...mine!].flatMap(([seen, word]) => (theirs!.has(seen) ? word : []));
}

/** Every invoice of a car has its VIN, and two of them can have the same days and miles. */
const OF_THE_CAR = /^(?:[a-z\d]{17}|\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4})$/;

/** What a row that is on both photos is worth, and what one costs that isn't. */
const [SHARED, ODD] = [1, 0.6];
const FEWEST = 3;

/** How many rows at the top of `lower` are at the bottom of `upper` as well, because somebody took a long page in parts. */
export function stripOf(upper: readonly Row[], lower: readonly Row[]): number {
  const [above, below] = [upper, lower].map((rows) => rows.map(({ text }) => wordsIn(text).map(({ word }) => word)));
  // How well the rows of `upper` up to here fit to the first ones of `lower`, wherever that begins.
  let best = Array.from({ length: below!.length + 1 }, (_, count) => -ODD * count);
  for (const words of above!) {
    const next = [0];
    below!.forEach((others, index) => {
      const isShared = words.length > 0 && shareOf(words, others) > 0.6;
      next.push(Math.max(best[index]! + (isShared ? SHARED : -2 * ODD), best[index + 1]! - ODD, next[index]! - ODD));
    });
    best = next;
  }
  const most = Math.max(...best);
  const count = best.indexOf(most);
  // If it is all of it, that is the same page once more.
  return most >= FEWEST && count < 0.8 * below!.length ? count : 0;
}

/** Whether both texts say the same, apart from what was misread. */
export const isAlike = (one: string, other: string): boolean => shareOf(wordsIn(one).map(({ word }) => word), wordsIn(other).map(({ word }) => word)) > 0.6;

/** How much of both is the same, from 0 to 1. A word that is there twice also has to be there twice on the other one. */
function shareOf(a: readonly string[], b: readonly string[]): number {
  const left = new Map<string, number>();
  for (const word of a) left.set(word, (left.get(word) ?? 0) + 1);
  const shared = b.filter((word) => {
    const count = left.get(word) ?? 0;
    left.set(word, count - 1);
    return count > 0;
  }).length;
  return (2 * shared) / Math.max(1, a.length + b.length);
}
