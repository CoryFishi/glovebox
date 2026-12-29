import type { Piece } from '../records.ts';
import type { About, Row } from './paper.ts';
import { rowsOf } from './rows.ts';
import { asSeen } from './same-page.ts';
import { dayOf, daysIn } from './visit-day.ts';
import { legibility, linesOf, says, shapeOf, type Line } from './visit-lines.ts';
import { amountsIn } from './visit-money.ts';
import { numberOf } from './visit-number.ts';
import { shopOf } from './visit-shop.ts';

/** Which lines are about the same visit: a file can be one long invoice, or a whole stack of receipts from the glove box. */

/** The pages of one visit. */
export interface Pile {
  /** All of them, also those with nothing but small print. */
  pages: number[];
  /** What the others say. */
  rows: Row[];
}

interface Page {
  rows: readonly Row[];
  number?: string;
  shop?: string;
  day?: string;
  mark?: Mark;
  /** The first lines, and the days in them. */
  head: readonly string[];
  days: readonly string[];
  /** The back of an invoice: terms from top to bottom, and no prices. */
  isTerms: boolean;
  /** It says that the next page belongs to it. */
  goesOn: boolean;
  /** The words of a title or a total: 'INVOICE', 'TOTAL'. */
  isWhole: boolean;
  /** It ends in the middle of a table, so its total has to be somewhere else. */
  isCut: boolean;
  /** It begins in the middle of one, without saying whose it is. */
  isRest: boolean;
  /** All of it could be read, so what isn't there was never on it. */
  isLegible: boolean;
}

/** 'Page 2 of 3' */
interface Mark {
  at: number;
  of?: number;
}

/** The rows of each visit, in the order of its pages. */
export function pilesOf(rows: readonly Row[], about: About): Pile[] {
  const sheets = [...Map.groupBy(rows, ({ page }) => page).values()].flatMap((page) => (isTerms(page) ? [page] : halvesOf(page, about) ?? [page]));
  if (sheets.length < 2) return sheets.map((sheet) => ({ pages: sheet.slice(0, 1).map(({ page }) => page), rows: [...sheet] }));
  const piles: Page[][] = [];
  for (const sheet of sheets) {
    const page = pageOf(sheet, about);
    const pile = pileFor(page, piles);
    if (!pile) {
      piles.push([page]);
      continue;
    }
    // A page without a number between the second and the third belongs to them.
    if (isNext(frontOf(pile), page)) pile.push(...piles.splice(piles.indexOf(pile) + 1).flat());
    pile.push(page.isTerms ? { ...page, ...(pile.at(-1)!.mark && { mark: pile.at(-1)!.mark! }) } : page);
  }
  return piles.map((pile) => {
    const pages = inOrder(pile);
    const said = pages.filter(({ isTerms }) => !isTerms);
    return { pages: [...new Set(pages.flatMap((page) => page.rows.slice(0, 1).map((row) => row.page)))], rows: (said.length > 0 ? said : pages).flatMap((page) => page.rows) };
  });
}

/** The last page of a pile that says something. */
const frontOf = (pile: readonly Page[]): Page | undefined => pile.findLast(({ isTerms }) => !isTerms);

function pileFor(page: Page, piles: readonly Page[][]): Page[] | undefined {
  const last = piles.at(-1);
  if (!last || page.isTerms || last.every(({ isTerms }) => isTerms)) return last;
  return piles.find((pile) => pile.some((one) => haveSameNumber(one, page))) ?? (follows(frontOf(last), page) ? last : undefined)
    ?? piles.findLast((pile, at) => isNext(frontOf(pile), page) && !isOther(frontOf(pile)!, page) && piles.slice(at + 1).every((some) => some.length === 1 && !some[0]!.mark && some[0]!.number === undefined));
}

/** Somebody may have put the second page first. */
const inOrder = (pile: readonly Page[]): readonly Page[] => (pile.every(({ mark }) => mark !== undefined) ? pile.toSorted((a, b) => a.mark!.at - b.mark!.at) : pile);

const GOES_ON = says('continued on next page', 'continued on page', 'continued next page', 'continues on', 'see next page', 'more on next page', 'continued');
const WHOLE = says('invoice', 'receipt', 'estimate', 'repair order', 'work order', 'statement', 'total', 'grand total', 'amount due', 'balance due');

/** So many lines have the name of the shop, the day and the car. */
const HEAD = 14;

const LONG = /(?:[A-Za-z']{2,}[^A-Za-z]+){7}/;
/** Words of lawyers. A mechanic may use one or two of them. */
const TERMS = ['warrant', 'liab', 'agree', 'shall', 'law', 'damages', 'hereby', 'responsib', 'pursuant', 'arbitrat', 'privacy', 'consent', 'rights', 'obligat', 'exclusive', 'implied', 'entitled', 'consumer', 'regulation'].map((word) => new RegExp(`\\b${word}`, 'i'));

function isTerms(rows: readonly Row[]): boolean {
  const written = rows.filter(({ text }) => /[A-Za-z]/.test(text));
  return written.length >= 20 && written.filter(({ text }) => LONG.test(text)).length > written.length * 0.6
    && !rows.some(({ text }) => /\d\.\d\d(?!\d)|^\W*dear\b/i.test(text)) && TERMS.filter((word) => rows.some(({ text }) => word.test(text))).length > 3;
}

const NOTHING = { goesOn: false, isWhole: false, isCut: false, isRest: false, isLegible: true, isTerms: true, head: [], days: [] };

function pageOf(rows: readonly Row[], about: About): Page {
  const lines = linesOf(rows).map((line, at) => ({ ...line, at }));
  const mark = markOn(lines);
  if (isTerms(rows)) return { rows, ...NOTHING, ...(mark && { mark }) };
  const all = daysIn(lines, about);
  const [number, shop, day] = [numberOf(lines), shopOf(lines, about), dayOf(all, about)];
  const amounts = amountsIn(lines);
  const hasAmount = (those: readonly Line[]) => amounts.some(({ line }) => those.includes(line));
  return {
    rows, ...(number && { number: number.value }), ...(shop?.sure && { shop: shop.value }), ...(day?.sure && { day: day.value }), ...(mark && { mark }), isTerms: false,
    head: rows.slice(0, HEAD).map(({ text }) => plain(text)).filter((text) => text.length > 3), days: [...new Set(all.filter(({ line }) => line.at < HEAD).map(({ value }) => value))].sort(),
    goesOn: lines.slice(-6).some(({ shape }) => GOES_ON.test(shape)), isWhole: lines.some(({ shape }) => WHOLE.test(shape)),
    isCut: hasAmount(lines.slice(-EDGE)) && !amounts.some(({ kind }) => kind === 'total' || kind === 'balance' || kind === 'payment'),
    isRest: hasAmount(lines.slice(0, EDGE)) && !number && !shop?.sure && !day?.sure,
    isLegible: lines.every((line) => legibility({ line, from: 0, to: line.text.length }) > 0.5),
  };
}

/** So many lines at the edge of a page tell whether a table goes on there. */
const EDGE = 3;

function markOn(lines: readonly Line[]): Mark | undefined {
  for (const { digits, text } of lines) {
    const found = /\b(?:page|pg\.?|p\.)\W{0,3}(\d{1,2})\b(?: ?(?:of|\/) ?(\d{1,2})\b)?/i.exec(digits) ?? /^\W*(\d{1,2}) ?(?:of|\/) ?(\d{1,2})\W*$/i.exec(text);
    if (found && Number(found[1]) > 0) return { at: Number(found[1]), ...(found[2] && { of: Number(found[2]) }) };
  }
  return undefined;
}

const plain = (name: string): string => asSeen(name.replace(/[^A-Za-z\d]/g, ''));

function haveSameNumber(one: Page, other: Page): boolean {
  if (one.number === undefined || other.number === undefined) return false;
  const [a, b] = [plain(one.number), plain(other.number)];
  const areTwo = Boolean(one.shop && other.shop && plain(one.shop) !== plain(other.shop));
  const digits = one.number.replace(/\D/g, '');
  // Two shops can both be at number 3318. And a photo may have lost a letter: 'CVS301266' and 'CVCS301266'.
  return (a === b && a.length > 2 && !(areTwo && a.length < 6)) || (digits.length > 4 && digits === other.number.replace(/\D/g, '') && !areTwo);
}

/** Whether two pages can't be about the same visit. */
const isOther = (one: Page, other: Page): boolean =>
  (one.number !== undefined && other.number !== undefined) || Boolean(one.shop && other.shop && plain(one.shop) !== plain(other.shop)) || Boolean(one.day && other.day && one.day !== other.day);

/** 'Page 3 of 5' after 'Page 2 of 5' */
const isNext = (one: Page | undefined, { mark }: Page): boolean => one?.mark !== undefined && mark !== undefined && mark.at === one.mark.at + 1 && (mark.of === undefined || one.mark.of === undefined || mark.of === one.mark.of);

/** Every page of a long invoice has the same day and the same car at the top. Another receipt from the same shop doesn't. */
function hasSameHead(one: Page, other: Page): boolean {
  const same = other.head.filter((line) => one.head.includes(line)).length;
  return same >= 8 && same > other.head.length * 0.7 && other.days.length > 0 && one.days.join() === other.days.join();
}

/** Whether a page goes on where the one before it ended, although it has no number. */
function follows(last: Page | undefined, page: Page): boolean {
  if (!last || isOther(last, page)) return false;
  if (page.mark?.at === 1) return false;
  if (last.goesOn || (last.isCut && page.isRest) || (page.mark && !last.mark) || isNext(last, page) || hasSameHead(last, page)) return true;
  // The back of an invoice has nothing but small print.
  return !page.isWhole && page.day === undefined && page.shop === undefined && page.isLegible;
}

/** So many lines are a receipt, and not only a column of numbers. */
const ENOUGH = 8;

/** A receipt has pieces with words like these, however badly it was read. */
const SUM = /total|ttl|amount|amt|(?<!re)pa[ly]|charged|sale|purchase|cost/;
const AMOUNT = /[\dOoIlSB][.,] ?[\dOoIlSB]{2}(?![\dA-Za-z])|\$ ?\d/;
const DATED = /\d ?[/.-] ?[\dOoIl|SB]|\d{4}|(?<![a-z])(?:jan|feb|mar|apr|may|jun|jul|aug|sep|[o0]ct|n[o0]v|dec)/i;

/** Two receipts that lie next to each other on one page, if each has its own day and its own total. */
function halvesOf(page: readonly Row[], about: About): Row[][] | null {
  const pieces = page.flatMap((row) => row.pieces);
  const [sums, days] = [new Set(pieces.filter(({ text }) => SUM.test(shapeOf(text)))), new Set(pieces.filter(({ text }) => DATED.test(text)))];
  if (sums.size < 2 || days.size < 2) return null;
  const tried = new Set<string>();
  for (const lean of [0, 0.03, -0.03, 0.06, -0.06, 0.1, -0.1]) {
    for (let off = 0; off < 0.24; off += 0.01) {
      for (const at of off === 0 ? [0.5] : [0.5 - off, 0.5 + off]) {
        const edge = ({ y, height }: Piece) => at + lean * (y + height / 2 - 0.5);
        if (pieces.filter((piece) => piece.x < edge(piece) - 0.004 && piece.x + piece.width > edge(piece) + 0.004).length > pieces.length / 60) continue;
        const isLeft = pieces.map((piece) => piece.x + piece.width / 2 < edge(piece));
        const way = isLeft.map(Number).join('');
        if (tried.has(way)) continue;
        tried.add(way);
        const sides = [true, false].map((left) => pieces.filter((_, index) => isLeft[index] === left));
        if (!sides.every((side) => side.length >= ENOUGH && side.some((piece) => days.has(piece)) && hasSum(side.filter((piece) => sums.has(piece)), side))) continue;
        // Putting the pieces into lines takes a while, so only those come here that can be receipts.
        const halves = sides.map(rowsOf);
        if (halves.every((rows) => rows.length >= ENOUGH && isReceipt(rows, about))) return halves;
      }
    }
  }
  return null;
}

/** The words of a total have their amount behind them or to their right. In a table that was cut in two, it's on the other side. */
function hasSum(words: readonly Piece[], side: readonly Piece[]): boolean {
  const middle = ({ y, height }: Piece) => y + height / 2;
  return side.some((amount) => AMOUNT.test(amount.text) && words.some((piece) => piece === amount || (amount.x > piece.x + piece.width / 2 && Math.abs(middle(amount) - middle(piece)) < piece.height + 0.25 * (amount.x - piece.x))));
}

function isReceipt(rows: readonly Row[], about: About): boolean {
  const lines = linesOf(rows);
  return amountsIn(lines).some(({ kind, value }) => kind === 'total' && value > 0) && dayOf(daysIn(lines, about), about) !== undefined;
}
