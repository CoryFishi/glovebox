import { addDays, dayOf, daysBetween, mayBeSame } from '../days.ts';
import type { CarNow } from '../now.ts';
import { cameIn, only, papersIn, type Filled, type Paper, type Piece, type Work } from '../records.ts';
import { lettersOf } from '../words.ts';
import { isSpreadsheet } from './file-type.ts';
import { historyOn, rowsIn, visitsOn } from './made-out.ts';
import type { About, Said, Visit } from './paper.ts';
import { clearnessOf } from './pieces.ts';
import { rowsOf } from './rows.ts';
import { asSeen, isNextTo } from './same-page.ts';
import { readIn } from './stack.ts';
import { linesOf } from './visit-lines.ts';
import { numberOf } from './visit-number.ts';

/** Knows a visit again that the log already has, because the same receipt twice would count its costs twice. */

type Read = Pick<Filled<'work'>, 'on' | 'jobs' | 'odometer' | 'cost' | 'shop' | 'title' | 'doneBy'> & {
  /** Somebody typed it in, like a line of a spreadsheet. */
  isTyped?: boolean | undefined;
};
type Papers = readonly Paper[];

/** `isApart` if its owner has taken the paper apart from another one. The number then only tells what the paper isn't about. */
type InvoiceNumber = Pick<Said<string>, 'value' | 'sure'> & { isApart?: boolean | undefined };

/** Below this, a photo was hard to read. */
const CLEAR = 0.85;

/** Days between the work and its bill, or between a slip of the memory and the paper. */
const NEARBY = 3;
/** Days in which an invoice may be found again by its number. Shops start over with their numbers. */
const NUMBERED = 60;

export function twinOf(read: Read, number: InvoiceNumber | undefined, { entries, papers }: Pick<CarNow, 'entries' | 'papers'>): Work | null {
  const works = only(entries, 'work');
  // Days are compared as text, because a spreadsheet can ask this for each of its thousand lines.
  const [first, last] = [addDays(read.on, -NUMBERED), addDays(read.on, NUMBERED)];
  const near = works.filter(({ on }) => (on >= first && on <= last) || mayBeSame(on, read.on));
  const alike = near.map((work) => ({ work, like: likeness(work, read, papers) })).filter(({ like }) => like > 0).sort((a, b) => b.like - a.like).map(({ work }) => work);
  if (!number || number.value.length <= 3) return alike[0] ?? null;

  const { isIt, names, isNamed, isAbout } = numbered(number, works, papers);
  const isNumbered = (work: Work) => names(work.text) || (isNamed(work) && (isSameCost(work, read, papers) || isAbout(work)));
  // A shop can write two invoices for one day, and not every page has the sum.
  const mayBeOther = (work: Work) => number.sure && !isSameCost(work, read, papers);
  const areOther = (numbers: readonly string[]) => !numbers.some(isIt) && numbers.some((one) => isNextTo(one, number.value));
  const isOnOther = (work: Work) => {
    if (!mayBeOther(work) || isNamed(work)) return false;
    const clear = papersOf(work, papers).filter(isClear);
    const filed = clear.flatMap(numbersOn);
    if (filed.length > 0) return areOther(filed);
    // Another receipt still waits on the same page, and each number there can be the one of that.
    const isThere = clear.some((paper) => readIn(paper).pieces.some(({ text }) => names(text)));
    return isThere ? !sharesWork(work, read) : areOther(clear.flatMap((paper) => [...numbersByPage(paper).values()].flat()));
  };
  // What an entry says itself counts more than its papers.
  const possible = alike.filter((work) => !mayBeOther(work) || !areOther([numberIn(work.text)?.value ?? '']));
  const itsOwn = number.isApart ? undefined : (possible.find(isNamed) ?? near.find(isNumbered));
  return itsOwn ?? possible.find((work) => !isOnOther(work)) ?? null;
}

/** The visit of a receipt whose day can't be read. Its number tells it, or the mileage together with the sum. */
export function twinWithoutDay(read: Omit<Read, 'on'>, number: InvoiceNumber | undefined, { entries, papers }: Pick<CarNow, 'entries' | 'papers'>): Work | null {
  const works = only(entries, 'work');
  const { isIt, isNamed, isAbout } = numbered(number?.sure && !number.isApart ? number : undefined, works, papers);
  const those = works.filter((work) => {
    const cost = isSameCost(work, read, papers);
    const isThere = Math.abs((work.odometer ?? NaN) - (read.odometer ?? NaN)) <= 2;
    if (cost) return isThere || isNamed(work);
    // Another shop can have the same number, and what looks like one can be that of the customer.
    const isLike = cost === null && isSameShop(work, read) !== false && (isThere || sharesWork(work, read));
    return isLike && (isIt(numberIn(work.text)?.value ?? '') || (isNamed(work) && isAbout(work)));
  });
  return those.length === 1 ? those[0]! : null;
}

/** Whether the log tells of this very work already, but has no other receipt of it. */
export function logTellsOf({ is, on, cost, shop, jobs, number }: Visit, { entries, papers }: Pick<CarNow, 'entries' | 'papers'>): boolean {
  if (is !== 'work' || !on?.sure || !cost?.sure) return false;
  const works = only(entries, 'work');
  const { isNamed } = numbered(number?.sure ? number : undefined, works, papers);
  return works.some((work) => {
    const isSame = work.on === on.value && isSameCost(work, { cost: cost.value }, papers) && (isSameShop(work, { shop: shop?.value }) || work.jobs.some((job) => jobs.some(({ value }) => value === job)));
    // Two cars can be at the same shop on the same day and cost the same.
    return isSame && (isNamed(work) || papersOf(work, papers).every(isList));
  });
}

/** The work of the shop's invoice with this number, because an estimate often has the same one. */
export const workNumbered = (number: InvoiceNumber | undefined, shop: string | undefined, { entries, papers }: Pick<CarNow, 'entries' | 'papers'>): Work | undefined => {
  const works = only(entries, 'work');
  const { isNamed } = numbered(number?.sure ? number : undefined, works, papers);
  return works.find((work) => isSameShop(work, { shop }) && isNamed(work));
};

const papersOf = (work: Work, papers: Papers): Paper[] => papers.filter((paper) => papersIn(work).includes(paper.id));

/** What tells the entries that an invoice is about by its number. Short numbers are all over a receipt. */
function numbered(number: InvoiceNumber | undefined, works: readonly Work[], papers: readonly Paper[]) {
  const seen = number && number.value.length > 3 ? asSeen(number.value) : null;
  const isIt = (one: string) => seen !== null && asSeen(one) === seen;
  const names = (text = '') => text.split(/[\s:#]+/).some(isIt);
  const isNamed = (work: Work) => names(work.text) || papersOf(work, papers).some((paper) => filedOn(paper).some(({ text }) => names(text)));
  // Two receipts in one file have both numbers, and only one of them is about this entry. An invoice can also name the one before it, and a printed history has all of them.
  const isOnlyAbout = (paper: Paper) => works.filter((work) => papersIn(work).includes(paper.id)).length === 1 && numbersOn(paper).length > 0 && numbersOn(paper).every(isIt) && !isHistory(paper);
  return { isIt, names, isNamed, isAbout: (work: Work) => papersOf(work, papers).some(isOnlyAbout) };
}

const isClear = (paper: Paper): boolean => clearnessOf(readIn(paper).pieces) > CLEAR;

const isFiled = (paper: Paper, page: number): boolean => !paper.open?.some((place) => Math.floor(place) === page);

/** What is on a paper, without the pages where another receipt still waits. */
const filedOn = (paper: Paper): Piece[] => readIn(paper).pieces.filter(({ page }) => isFiled(paper, page));

/** The number of the invoice in what an entry or a line of a list says besides: 'Invoice #: 118-20441' */
export function numberIn(text = ''): InvoiceNumber | undefined {
  const [, value] = /\b(?:invoice|receipt|ticket|order|r\/?o|w\/?o)(?: (?:no|nr|number))?\W{1,4}(\S*\d\S*)/i.exec(text) ?? [];
  return value ? { value, sure: true } : undefined;
}

/** The number of the one invoice that these papers are about. */
export function numberOn(papers: readonly Paper[]): InvoiceNumber | undefined {
  const [value, ...more] = papers.filter(isClear).flatMap(numbersOn);
  if (!value || more.some((one) => asSeen(one) !== asSeen(value)) || papers.some(isList)) return undefined;
  return { value, sure: true, isApart: papers.some(({ apart }) => apart) };
}

/** The numbers of the receipts on a paper, without those that still wait. */
const numbersOn = (paper: Paper): string[] => [...numbersByPage(paper)].flatMap(([page, numbers]) => (isFiled(paper, page) ? numbers : filedBeside(paper, page)));

/** The same for a page where another one waits, as long as each of them can be told from the others. */
function filedBeside(paper: Paper, page: number): string[] {
  const visits = visitsOn(rowsIn(readIn(paper).pieces.filter((piece) => piece.page === page)), aboutThen(paper));
  const waiting = (paper.open ?? []).filter((place) => Math.floor(place) === page).map((place) => Math.round((place - page) * 10));
  return waiting.every((nth) => nth < visits.length) ? visits.flatMap(({ number }, nth) => (number && !waiting.includes(nth) ? [number.value] : [])) : [];
}

const known = new WeakMap<Paper, ReadonlyMap<number, readonly string[]>>();

function numbersByPage(paper: Paper): ReadonlyMap<number, readonly string[]> {
  const pages = known.has(paper) ? [] : [...Map.groupBy(readIn(paper).pieces, ({ page }) => page)];
  const numbers = known.get(paper) ?? new Map(pages.map(([page, pieces]) => [page, [numberOf(linesOf(rowsOf(pieces)))].flatMap((number) => (number ? [number.value, ...(number.or ?? [])] : []))]));
  known.set(paper, numbers);
  return numbers;
}

/** Whether it tells of many visits, whatever its numbers are in. */
const isHistory = (paper: Paper): boolean => historyOn(rowsIn(readIn(paper).pieces), aboutThen(paper)) !== null;

const aboutThen = (paper: Paper): About => ({ today: dayOf(new Date(cameIn(paper))), units: 'us', currency: 'USD' });

/** The same for spreadsheets, whose words aren't kept. */
export const isList = (paper: Paper): boolean => isSpreadsheet(paper.type) || isHistory(paper);

/** 0 if it was another visit. */
function likeness(work: Work, read: Read, papers: Papers): number {
  const shared = work.jobs.filter((job) => read.jobs.includes(job)).length;
  const cost = isSameCost(work, read, papers);
  const shop = isSameShop(work, read);
  const km = work.odometer !== undefined && read.odometer !== undefined ? Math.abs(work.odometer - read.odometer) : null;
  const points = shared + (cost === true ? 3 : 0) + (km !== null && km <= 2 ? 2 : 0) + (shop ? 1 : 0);
  const speaksAgainst = cost === false || (km !== null && km > 160) || shop === false || (work.doneBy === 'owner' && read.doneBy === 'shop');

  if (work.on === read.on) {
    // A dealer often writes two invoices for one day, and each has its own sum.
    const isSame = sharesWork(work, read) || cost === true || (cost !== false && (shop || (km !== null && km <= 2)));
    return isSame ? points + 10 : 0;
  }
  if (mayBeSame(work.on, read.on)) return shared > 0 && !speaksAgainst ? points + 5 : 0;
  // Nobody has the same done twice without having driven in between, so one of the days is wrong.
  if (Math.abs(daysBetween(work.on, read.on)) > NEARBY && (km === null || km > 2)) return 0;
  return cost === true || (shared > 0 && !speaksAgainst) ? points : 0;
}

const sharesWork = (work: Work, { jobs, title }: Pick<Read, 'jobs' | 'title'>): boolean => work.jobs.some((job) => jobs.includes(job)) || (!!title && nameOf(work.title) === nameOf(title));

/** Nobody types in more than 'Lopez' for 'Lopez Auto Repair'. */
export function isSameShop(a: Pick<Work, 'shop'>, b: Pick<Work, 'shop'>): boolean | null {
  const [short = '', long = ''] = [nameOf(a.shop), nameOf(b.shop)].sort((one, other) => one.length - other.length);
  return short ? long === short || (short.length > 3 && long.startsWith(short)) : null;
}

/** `null` if nobody can say. Nothing can be told from work that was free. */
function isSameCost(work: Work, { cost: b, isTyped }: Pick<Read, 'cost' | 'isTyped'>, papers: Papers): boolean | null {
  const { cost: a } = work;
  if (!a || !b || (a.amount === 0 && b.amount === 0)) return null;
  if (a.currency !== b.currency) return false;
  const off = Math.abs(a.amount - b.amount);
  if (off < 0.005) return true;
  // A receipt has the cents, but whoever types in $575.09 often leaves it at 575 or 600.
  const round = [a.amount, b.amount].filter(Number.isInteger);
  if (round.length === 0 || !(isTyped || papersOf(work, papers).every(isList))) return false;
  if (off < 1) return true;
  return round.some((amount) => off <= (ROUND.find((step) => amount % step === 0) ?? 0) / 2) ? null : false;
}

const ROUND = [100, 50, 10, 5];

const nameOf = (text: string | undefined) => lettersOf(text ?? '');
