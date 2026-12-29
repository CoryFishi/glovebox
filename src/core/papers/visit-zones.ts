import { isOnlyWork, mentionsIn, namesPart } from './job-words.ts';
import { isFailure, isWishList, opensAdvice, zoneOf, type Zone } from './visit-headings.ts';
import { isRefusal, isStart, legibilityOf, type Item } from './visit-items.ts';
import { isSurelyAddress } from './visit-shop.ts';
import { says, saysOnly, shapeOf, type Line } from './visit-lines.ts';
import { endOfBill, type Amount } from './visit-money.ts';
import { moodsOf, refusalIn } from './visit-moods.ts';
import { isDeedFirst, mentionsDeed } from './visit-told.ts';

/** Titles of columns. The names of the work stand under another one, further to the left. */
const COLUMN = saysOnly(
  'amount', 'amt', 'price', 'prices', 'qty', 'quantity', 'total', 'hours', 'hrs', 'each', 'list', 'net', 'rate', 'charge', 'cost', 'ext', 'extended', 'extension', 'unit price', 'unit', 'tax', 'qty hrs', 'hrs qty', 'number', 'no', 'code', 'tech', 'technician', 'type', 'op code', 'opcode', 'status', 'result', 'bin', 'line', 'oper', 'paint', 'description', 'item', 'priority', 'interval',
);
/** What a dealer means with colors: 'Good', 'Watch it', 'Needs work now'. It stands above everything and says nothing about it. */
const LEGEND = says('good', 'ok', 'checked and ok', 'pass', 'watch', 'soon', 'immediate', 'now', 'may require', 'requires', 'attention', 'fail', 'green', 'yellow', 'red');

const PRICES = saysOnly('amount', 'amt', 'price', 'prices', 'total', 'charge', 'cost', 'ext', 'extended', 'extension', 'net');
/** 'DESCRIPTION  QTY  PRICE' to the right of a check list is the head of the bill beside it. */
const opensBill = ({ left, line: { cells } }: Item, checks: Heading): boolean =>
  left > checks.left + 0.2 && cells.length > 1 && cells.every(({ text }) => COLUMN.test(shapeOf(text))) && cells.some(({ text }) => PRICES.test(shapeOf(text)));

/** 'Estimate 90417-A' on a bill is about what stands below it, also with its sum or 'Amount' beside it. */
const NUMBERED = /^\W*(?:estimate|quote|quotation)\W+(?=\S*\d)[A-Z\d-]{3,}\W*(?:amount\W*|price\W*)?$/i;
/** So is 'DECLINED JOBS', and on a crooked photo the price of something else can stand there. If the total is made of it, somebody has paid for a 'Recommended service'. */
const hasOwnPrice = ({ text, price, isCharged, line }: Item, isEstimate: boolean): boolean =>
  price !== undefined && !(NUMBERED.test(text) && !isEstimate) && ((isCharged === true && !line.isPhoto) || !['advice', 'said'].includes(zoneOf(text, isEstimate) ?? '') || namesPart(text) || mentionsIn(text).length > 0);

export interface Heading {
  item: Item;
  zone: Zone;
  /** The columns it is about. */
  left: number;
  right: number;
  /** Whether it stands before its text, and not above. */
  isBeside: boolean;
}

const WHO = /\b(?:customer|cust|owner|guest|client|driver)\b/i;

/** 'Customer declined' is about the line above it, unless something follows that nobody has paid for. */
function isRemark(item: Item, before: Item | undefined, after: Item | undefined, amounts: readonly Amount[]): boolean {
  if (!(WHO.test(item.text) || item.text.trim().split(/\s+/).length === 1) || refusalIn(item.text) !== 'no') return false;
  const { page, at } = item.line;
  const end = before?.parts.at(-1)?.place.line;
  if (end?.page !== page || end.at !== at - 1) return false;
  const isLast = !after || after.isRule || after.line.page !== page || amounts.some(({ kind, line }) => kind !== 'item' && line.at > at && line.at < after.line.at);
  return isLast || (after.isCharged === true && WHO.test(item.text));
}

export function headingsOf(items: readonly Item[], amounts: readonly Amount[], isEstimate: boolean): Heading[] {
  const byLine = Map.groupBy(items, ({ line }) => line);
  const end = endOfBill(amounts)?.line.at ?? Infinity;
  return items.flatMap((item, index): Heading[] => {
    if (item.isRule || hasOwnPrice(item, isEstimate) || (item.line.at < end && isPoint(item, items[index - 1], items[index + 1]))) return [];
    const beside = byLine.get(item.line)!.filter((other) => other !== item && !other.isRule);
    const colors = beside.filter(({ text }) => LEGEND.test(shapeOf(text)) && !namesPart(text)).length;
    if (colors > 0 && LEGEND.test(shapeOf(item.text)) && !namesPart(item.text)) return [];
    const zone = zoneOf(item.text, isEstimate) ?? (opensAdvice(item.text) ? 'advice' : undefined);
    // 'We suggest replacing it soon' is about what stands above it.
    if (!zone || isRemark(item, items[index - 1], items[index + 1], amounts) || (namesPart(item.text) && !isFailure(item.text) && (zone === 'advice' || !isPlainHeading(item.text))) || (zone === 'advice' && /\b(?:it|them)\b/i.test(item.text))) return [];
    // 'CAUSE  MAINTENANCE DUE' is no heading for what stands below it.
    const isPair = beside.length === 1 && [item, beside[0]!].sort((a, b) => a.left - b.left).map(({ text }) => zoneOf(text, isEstimate)).join() === 'said,advice';
    if (isPair && zone === 'advice') return [];
    const next = beside.filter(({ left }) => left > item.left).sort((a, b) => a.left - b.left)[0];
    const isTitle = next !== undefined && !isPair && (colors > 1 || COLUMN.test(shapeOf(next.text)) || zoneOf(next.text, isEstimate) !== undefined);
    if (next && !isTitle && next.price === undefined && !isStart(item)) return [{ item, zone, left: next.left - 0.02, right: 1, isBeside: true }];
    const bound = beside.filter(({ left, text }) => left > item.left && !COLUMN.test(shapeOf(text))).map(({ left }) => left);
    return [{ item, zone, left: item.left - 0.03, right: Math.min(1, ...bound.map((left) => left - 0.005)), isBeside: false }];
  });
}

const bulletOf = (item: Item | undefined): string | undefined => /^\s*([-•*·»>])\s/.exec(item?.text ?? '')?.[1];

/** 'Multi-point inspection' is something that was done and no heading, unless what was looked at stands below it. */
function isPoint(item: Item, before: Item | undefined, after: Item | undefined): boolean {
  if (!mentionsIn(item.text).some(({ job }) => job === 'look-over')) return false;
  const bullet = bulletOf(item);
  if (bullet && (bulletOf(before) === bullet || bulletOf(after) === bullet)) return true;
  if (!after || after.isRule || after.price !== undefined || after.line.at > item.parts.at(-1)!.place.line.at + 1) return true;
  return mentionsIn(after.text).some(({ how }) => how !== 'named' && how !== 'check');
}

/** 'Tires and brakes' is the heading of a check list, although both are parts of a car. */
const isPlainHeading = (text: string): boolean => !/[.\d]/.test(text) && text.split(/\s+/).length < 7;

/** How far down the name and the address of a shop can stand. */
const HEAD = 8;

/** What stands above the address of a shop or right below it is about the shop: 'Brakes - Tires - State inspection'. */
function letterheadOf(items: readonly Item[]): Set<Item> {
  const top = items.filter(({ line, isRule }) => line.page === items[0]?.line.page && line.at - items[0]!.line.at < HEAD && !isRule);
  const last = top.findIndex(({ text }) => isSurelyAddress(text));
  const isSlogan = ({ text, price }: Item) => price === undefined && !/\d/.test(text) && !moodsOf(text).has('done') && text.split(/\s*[•·|*\t]\s*|\s[-–—]\s/).filter((part) => /[a-z]{3}/i.test(part)).length > 2;
  let end = last + 1;
  while (end > 0 && end < top.length && (isSurelyAddress(top[end]!.text) || isSlogan(top[end]!))) end += 1;
  // 'Changed the oil' can stand above the number to call, but 'Rebuilt transmissions' is what a shop sells.
  const isWork = ({ text }: Item) => isDeedFirst(text) && namesPart(text) && !/^\W*rebuilt\b/i.test(text);
  return new Set([...top.slice(0, end), ...top.filter(isSlogan)].filter((item) => item.price === undefined && !isWork(item)));
}

/** Forms have a list of everything that a shop does, and what somebody has marked on it by hand can't be read. */
const FEW = 3;

interface Paper {
  items: readonly Item[];
  amounts: readonly Amount[];
  headings: readonly Heading[];
  isEstimate: boolean;
  isBill: boolean;
  /** The lines with a price that are about nothing on the paper. */
  aside: ReadonlySet<Item>;
}

/** Which heading each item is under. Sums and the next part of the invoice end what a heading is about. */
export function zonesOf({ items, amounts, headings, isEstimate, isBill, aside }: Paper): Map<Item, Zone> {
  const isHeading = new Map(headings.map((heading) => [heading.item, heading]));
  const sums = new Map<Line, number>(amounts.filter(({ kind }) => kind === 'before tax' || kind === 'total' || kind === 'balance' || kind === 'part' || kind === 'offered').map(({ line, from }) => [line, from]));
  const zones = new Map<Item, Zone>();
  const accepted = new Set<Item>();
  let open: Heading[] = [];
  let at = -1;
  const byLine = Map.groupBy(items, ({ line }) => line);
  const letterhead = letterheadOf(items);
  const bill = endOfBill(amounts);
  const lastPaid = items.findLast(({ isCharged }) => isCharged)?.line.at ?? Infinity;
  /** Nobody has paid for it. Below the sum of the bill it was only offered, and anywhere else nobody knows. */
  const unpaid = (item: Item): Zone => ([...sums.keys()].some(({ at: end }) => end > lastPaid && end < item.line.at) ? 'advice' : 'unclear');
  for (const item of items) {
    if (letterhead.has(item)) {
      zones.set(item, 'terms');
      continue;
    }
    if (item.line.page !== open[0]?.item.line.page) open = [];
    // Everything between the last line and this one that ends a part of the paper.
    for (at = Math.max(at, 0); at < item.line.at; at += 1) for (const [line] of sums) if (line.at === at && !byLine.get(line)?.some(({ price, isRule }) => price === undefined && !isRule)) open = open.filter(({ zone }) => zone === 'checks' || zone === 'terms');
    if (isStart(item)) open = open.filter(({ zone }) => zone === 'terms');
    open = open.filter((one) => one.zone !== 'checks' || !opensBill(item, one));
    // Nobody charges for what a customer said.
    if (item.price || item.isPaid) open = open.filter(({ zone }) => zone !== 'said');
    const heading = isHeading.get(item);
    if (heading) {
      open = [heading, ...open.filter(({ left, right }) => right <= heading.left + 0.02 || left >= heading.right)];
      continue;
    }
    if (aside.has(item)) {
      zones.set(item, 'terms');
      continue;
    }
    if (item.isRule) {
      if (/\*{5}/.test(item.line.text)) open = [];
      continue;
    }
    if (item.price === undefined && !namesPart(item.text)) {
      open = open.filter(({ zone }) => zone !== 'unclear');
      if (isUnread(item)) open = [{ item, zone: 'unclear', left: item.left - 0.03, right: 1, isBeside: false }, ...open.filter(({ zone }) => zone === 'terms')];
    }
    const above = open.filter(({ left, right }) => item.left >= left && item.left < right);
    const over = above.find((one) => !(one.zone === 'advice' && isAccepted(item, one.item.text)));
    if (!over && above.some((one) => isWishList(one.item.text))) accepted.add(item);
    const label = labelZone(item, isEstimate);
    const zone = item.isDetail ? 'parts' : item.isCharged === false && (label ?? over?.zone) !== 'advice' ? unpaid(item) : label ?? behindBill(item, over, bill) ?? over?.zone;
    // Nobody pays for what they have declined, so one of the two isn't true.
    if (zone) zones.set(item, zone === 'advice' && item.isCharged ? 'unclear' : zone);
  }
  // A list of what is recommended can have a sum too, but then nothing else is on the bill.
  const isPaid = amounts.some(({ kind, value }) => kind === 'payment' && value > 0);
  if (!isPaid && items.every((item) => !item.isCharged || accepted.has(item))) for (const item of accepted) zones.set(item, 'unclear');
  // 'Oil change' and 'Tire rotation', and below them one price for both
  if (bill && !isEstimate && !items.some(({ price = 0 }) => price > 0) && amounts.some(({ kind, value }) => (kind === 'total' || kind === 'payment') && value > 0)) {
    const isDone = (text: string) => mentionsDeed(text) && mentionsIn(text).every(({ how }) => how !== 'check');
    // 'NO' in the next column is about the work
    const isAlone = ({ cells }: Line) => cells.filter(({ text }) => /[a-z]/i.test(text)).length < 2;
    const works = items.filter((item) => !zones.has(item) && !item.isRule && !item.isJob && item.line.at < bill.line.at && isAlone(item.line) && isDone(item.text));
    const isTyped = works.length <= FEW && works.every(({ line }) => !line.isPhoto);
    for (const item of works) {
      if (isBill && isTyped && isOnlyWork(item.line.text)) zones.set(item, 'work');
      else if (mentionsIn(item.text).length > 0) zones.set(item, 'unclear');
    }
  }
  return zones;
}

/** What the total is made of was done, also below 'Recommended'. Only 'Declined' above it can't be true at the same time. */
const isAccepted = ({ isCharged }: Item, heading: string): boolean => isCharged === true && (refusalIn(heading) !== 'no' || /\b(?:estimate|quote)\b/i.test(heading));

/** What has a price below the last sum was only offered, if the bill is complete without it. */
function behindBill(item: Item, over: Heading | undefined, bill: ReturnType<typeof endOfBill>): Zone | undefined {
  if (!bill || !((item.price ?? 0) > 0) || item.line.at <= bill.line.at) return undefined;
  // Nothing on a check list has a price, and 'Work done' above the total says nothing about what stands below it.
  const isOver = !over || over.zone === 'checks' || ((over.zone === 'work' || over.zone === 'parts') && over.item.line.at < bill.line.at);
  return isOver ? (bill.isComplete ? 'advice' : 'unclear') : undefined;
}

/** A line on a photo that can have said 'Done today' as well as 'Next time'. */
const isUnread = (item: Item): boolean => !/^\W*[-•*·]\s/.test(item.text) && item.text.replace(/[^A-Za-z]/g, '').length > 5 && legibilityOf(item) < 0.4;

/** 'Labor: timing belt and water pump', or the kind of the line in its first column. In the last one can stand what became of it: 'Cabin filter  64.00  DECLINED'. */
function labelZone(item: Item, isEstimate: boolean): Zone | undefined {
  const { text, main, amount } = item;
  if (amount && isRefusal(amount.line.text.slice(amount.to))) return 'advice';
  const label = /^([^:»]{3,30})[:»]/.exec(text.slice(main.from))?.[1] ?? (main.from > 0 ? text.slice(0, main.from).split('\t')[0] : undefined);
  const zone = label && !namesPart(label) ? zoneOf(label, isEstimate) : undefined;
  return zone === 'advice' && isAccepted(item, label!) ? undefined : zone;
}
