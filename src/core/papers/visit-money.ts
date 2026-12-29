import type { Money } from '../records.ts';
import type { About, Said } from './paper.ts';
import { above, before, CLEAR, clearness, hasWords, isSplit, LEGIBLE, piecesAt, says, saysOnly, shapeOf, type Label, type Line, type Place } from './visit-lines.ts';
import { isWorkBeside } from './visit-moods.ts';
import { alike } from './visit-words.ts';

/** What the visit cost. A total is only trusted if the other amounts on the paper lead to it too. */

type Kind =
  | 'saved' | 'rate' | 'before tax' | 'part' | 'tax' | 'change' | 'payment' | 'fee' | 'discount' | 'balance' | 'total' | 'item'
  /** What an insurance or a warranty pays, and what is left for the owner. */
  | 'insured' | 'share'
  /** What it would cost if somebody wanted it: 'Total of recommended repairs'. */
  | 'offered';

export interface Amount extends Place {
  value: number;
  /** What it is in, if a sign tells: '$'. */
  mark: string;
  kind: Kind;
  /** The words before it. */
  label: string;
  /** How much its label sounds like the one amount that counts. */
  rank: number;
}

const AMOUNT =
  /(?<![\w.,/:#*%-])(?<open>\()?\s?(?<minus>[-–—]\s?)?(?<mark>US\$|CA?\$|[$£€S]|USD|CAD|EUR|GBP)?\s?(?<minus2>[-–—]\s?)?(?:(?:(?<whole>\d{1,3}(?:[.,][^\S\t]?\d{3})+|\d{1,6}) ?)?\.[^\S\t]?(?<cents>\d\d)|(?<whole2>\d{1,3}(?:[. ]\d{3})+|\d{1,6}),(?<cents2>\d\d)|(?<=[$£€]\s?-?)(?<whole3>\d{1,3}(?:,\d{3})+|\d{1,5}))(?!\d|\s?%|[.,:/]\d)(?<after>\s?[-–](?![\w.])|\s?CR\b|\)|\s?(?:€|EUR\b))?/g;

/** Not money: '0.31°', '4.60 mm', '1.50 hrs'. */
const UNIT = /^\s?(?:[°º]|(?:mm|cm|deg|volts?|psi|gals?|gallons?|lit(?:er|re)s?|qts?|quarts?|lbs?|hrs?|hours?|miles?|cca)(?![a-z]))/i;

/** The price of one of something, or of an hour: '2 @ 45.00', '$35 a day'. */
const EACH = /^ ?(?:\/ ?[a-z]|per |an? (?:day|hour|week|month|year|gallon|mile|tire|wheel|piece)|each(?![a-z])|ea(?![a-z]))/i;
const isEach = (line: Line, from: number, to: number): boolean => /@\s?$/.test(line.text.slice(0, from)) || EACH.test(line.text.slice(to));

/** The first one that fits a label tells what the amount is. A word that is on other lines too has to stand alone: 'Change', but not 'Oil change'. */
const KINDS: readonly [kind: Kind, rules: readonly RegExp[], rank?: number][] = [
  ['saved', [says('you saved', 'you save', 'total savings', 'savings total', 'your savings', 'saved today', 'savings today', 'points balance', 'rewards balance', 'gift card balance', 'card balance', 'account balance', 'previous balance', 'points')]],
  ['rate', [says('price gal', 'price gallon', 'per gallon', 'per gal', 'ppg', 'ppu', 'labor rate', 'hourly rate', 'per hour', 'per axle', 'shop rate', 'unit price', 'price unit'), saysOnly('rate', 'price')]],
  ['before tax', [says('sub total', 'subtotal', 'subtotals', 'sub ttl', 'before tax', 'taxable amount', 'total taxable', 'taxable', 'pretax total', 'net total', 'merchandise', 'non taxable', 'excl vat', 'ex vat', 'excl tax', 'excluding tax', 'without tax'), saysOnly('sub', 'sub tot', 'subtot', 'subtl', 'net', 'net amount', 'total net')]],
  ['insured', [says(
    'by insurance', 'by insurer', 'insurance pay', 'insurance pays', 'insurance paid', 'insurance payment', 'insurance portion', 'insurance share', 'insurance total', 'insurance company', 'paid by insurance', 'paid by ins', 'billed to insurance', 'bill to insurance', 'less insurance', 'due from insurance', 'covered by insurance', 'insurer pays', 'insurer paid', 'paid by insurer', 'claim payment',
    'warranty pays', 'warranty paid', 'warranty company', 'paid by warranty', 'covered by warranty', 'billed to warranty', 'less warranty', 'contract pays', 'contract paid', 'paid by contract', 'covered by contract', 'goodwill',
  )]],
  ['share', [says('deductible')]],
  ['share', [says('customer pay', 'customer pays', 'customer owes', 'customer portion', 'customer share', 'customer responsibility', 'customer amount', 'due from customer', 'your portion', 'your share', 'owner pays', 'owner portion', 'owner owes')], 3],
  ['total', [says('total incl', 'total inc', 'total including', 'total with tax', 'total after tax', 'total w tax')], 3],
  ['tax', [says('tax', 'taxes', 'gst', 'hst', 'pst', 'qst', 'tps', 'tvq', 'vat', 'mwst'), saysOnly('state', 'local', 'city', 'county')]],
  ['part', [says('total parts', 'parts total', 'parts subtotal', 'total labor', 'labor total', 'labor subtotal', 'total labour', 'labour total', 'total sublet', 'total gog', 'total g.o.g', 'total misc', 'misc total', 'total supplies', 'total fees', 'fees total', 'total services', 'total materials', 'total discount', 'total discounts', 'total hours', 'total items', 'total qty', 'total gallons', 'total pieces', 'item total', 'total coupons', 'parts amount', 'labor amount', 'sublet amount', 'warranty total', 'total warranty', 'internal total', 'total internal', 'warranty pay', 'service total', 'total for this job', 'total for job')]],
  ['change', [says('change due', 'cash back', 'your change'), saysOnly('change', 'cash change', 'change given')]],
  ['total', [says('total paid', 'amount paid', 'paid in full', 'amount charged', 'total charged')], 1.5],
  ['payment', [says('tendered', 'visa', 'mastercard', 'master card', 'amex', 'american express', 'debit', 'credit card', 'card payment', 'deposit', 'down payment', 'payment', 'payments', 'gift card', 'contactless', 'apple pay', 'google pay', 'zelle', 'venmo', 'paypal', 'cash app', 'paid', 'prepaid', 'check no', 'financed', 'cfna', 'synchrony', 'fleet card', 'store card'), saysOnly('cash', 'check', 'cheque', 'credit', 'card', 'discover', 'mc', 'approved', 'ach', 'synchrony', 'affirm')], 1],
  ['total', [says('please pay', 'pay this amount', 'this amount', 'grand total', 'invoice total', 'total invoice', 'total due', 'total amount', 'total to pay', 'amount to pay', 'customer total', 'total customer', 'you pay', 'total sale', 'sale total', 'total price', 'order total', 'total order', 'net amount due', 'estimate total', 'total estimate', 'estimated total', 'total estimated', 'quote total', 'total quote', 'total cost', 'final total', 'final cost', 'repair total', 'total repair', 'total repairs', 'ticket total', 'receipt total', 'purchase total', 'total purchase', 'total owed', 'fuel total', 'fuel sale', 'total fuel')], 3],
  ['balance', [says('balance due', 'bal due', 'amount due', 'amt due', 'amount owed', 'you owe', 'due now', 'remaining balance', 'left to pay', 'still to pay', 'still due', 'to be paid', 'outstanding', 'due today'), saysOnly('balance', 'due', 'net due')], 2],
  ['total', [says('total charges', 'total charge')], 2],
  ['fee', [says('shop supplies', 'supplies', 'shop materials', 'shop material', 'fee', 'fees', 'disposal', 'hazardous', 'hazmat', 'haz waste', 'waste oil', 'waste disposal', 'waste removal', 'waste handling', 'waste management', 'epa', 'environmental', 'recycling', 'surcharge', 'freight', 'shipping', 'handling', 'core charge', 'core deposit', 'core return', 'misc charges'), saysOnly('core', 'misc', 'tip', 'waste')]],
  ['discount', [says('coupon', 'coupons', 'discount', 'discounts', 'promo', 'promotion', 'rebate', 'savings', 'markdown', 'price match'), /^[^a-z]*less(?![a-z])|(?:\d|%|percent) ?off(?![a-z])/]],
  ['total', [says('total', 'totals', 'ttl', 'totale')], 2.5],
  ['total', [saysOnly('amount', 'amt', 'invoice amount', 'invoice amt', 'bill amount', 'sale amount', 'purchase amount', 'purchase', 'sale')], 1.5],
];

/** Where the total of a part of the paper stands: 'TOTAL LINE A', 'JOB# 2 TOTAL', 'TOTAL - MISC'. Written as `Line.shape` has it. */
const PARTS_OF_IT = `(?:${['job', 'line', 'section', 'item', 'operation', 'op', 'concern'].map(alike).join('|')})`;
const PART_OF_IT = new RegExp(`(?<![a-z])${PARTS_OF_IT}[ #:.]*(?:[a-z\\d]{1,3}[ \\d:]*)?totals?|totals?[ -]+(?:${PARTS_OF_IT}|mlsc|parts?|labor)(?![a-z]{2})`);

const RATE = saysOnly('rate', 'labor rate', 'labour rate', 'shop rate', 'hourly rate', 'rate hr', 'rate hour');

/** 'Total (excluding tax)' without its beginning. */
const CUT_OFF = /^[^a-z(]*tax\)[^a-z]*$/;

/** 'Oil change due' isn't about money. */
const OF_CAR = says('oil change', 'filter change', 'fluid change', 'coolant change', 'belt change', 'tire change');

const NOT_COVERED = says('not covered', 'isn t covered', 'wasn t covered', 'not be covered', 'not paid');
const FOR_DISPOSAL = says('for disposal');
const AT_LAST = says('prepare', 'prepared', 'prep', 'ready', 'strip', 'stripped', 'retire', 'retired', 'decommission', 'decommissioned');
const LEFT_OVER = says('tire', 'tires', 'oil', 'battery', 'batteries', 'fluid', 'fluids', 'coolant', 'antifreeze', 'filter', 'filters', 'waste', 'used parts', 'old parts');
/** 'Prepare van for disposal' is about the whole car, and no fee for old tires. */
export const isForDisposal = (shape: string): boolean => FOR_DISPOSAL.test(shape) && AT_LAST.test(shape) && !LEFT_OVER.test(shape);

const SUM = says('total', 'totals', 'ttl', 'subtotal', 'sub total', 'sum', 'amount', 'cost');
const UNWANTED = says('recommended', 'recommendation', 'recommendations', 'suggested', 'suggestions', 'declined', 'deferred', 'refused', 'postponed', 'optional', 'not approved', 'not authorized', 'not done', 'if approved');

/** 'Front pads replaced, shop supplies incl.' has the price of the pads. */
const ALONG: ReadonlySet<Kind> = new Set<Kind>(['fee', 'discount', 'payment', 'tax']);
const isAlong = (text: string, kind: Kind): boolean => isWorkBeside(text, (part) => KINDS.some(([one, rules]) => one === kind && rules.some((rule) => rule.test(shapeOf(part)))));
/** 'Windshield replaced, billed to insurance': the sum is what somebody else pays, but the work was done. */
export const tellsWork = ({ kind, label }: Amount): boolean => (kind === 'insured' || kind === 'share') && isAlong(label, kind);

/** `text`: the same words as they are, if work in them counts. */
function kindOf(words: string, text = ''): { kind: Kind; rank: number } {
  // The edge of a scan takes the first letter away.
  const shape = words.replace(/^[^a-z]*otal(?![a-z])/, 'total');
  if (PART_OF_IT.test(shape)) return { kind: 'part', rank: 0 };
  if (CUT_OFF.test(shape)) return { kind: 'total', rank: 1 };
  if (SUM.test(shape) && UNWANTED.test(shape)) return { kind: 'offered', rank: 2 };
  const found = KINDS.find(([kind, rules]) => rules.some((rule) => rule.test(shape)) && !(kind === 'change' && OF_CAR.test(shape)) && !(kind === 'insured' && NOT_COVERED.test(shape)) && !(kind === 'fee' && isForDisposal(shape)));
  if (found && ALONG.has(found[0]) && isAlong(text, found[0])) return { kind: 'item', rank: 0 };
  return { kind: found?.[0] ?? 'item', rank: found?.[2] ?? 0 };
}

const number = (whole = '0', cents = '0') => Number(`${whole.replace(/\D/g, '') || '0'}.${cents}`);

/** All amounts of money, from top to bottom, and what each of them is. */
export function amountsIn(lines: readonly Line[]): Amount[] {
  const amounts = withoutHours(writtenIn(lines));
  const hasPrices = amounts.some(({ kind }) => kind !== 'total' && kind !== 'balance' && kind !== 'payment');
  const whole = hasPrices ? [] : wholeIn(lines, amounts);
  return whole.length > 0 ? whole : withCover(withFees(amounts));
}

/** What stands between the total and the owner's part of it, and leaves just that, was paid by somebody else, even if nobody can read who. */
function withCover(amounts: readonly Amount[]): Amount[] {
  const first = amounts.findIndex(({ kind, rank }) => kind === 'total' && rank >= 2.5);
  const total = amounts[first]?.value ?? 0;
  const below = first < 0 || total <= 0 ? [] : amounts.slice(first + 1);
  const isCover = ({ kind, value }: Amount) => kind === 'item' && value !== 0 && below.some((share) => share.kind === 'share' && (share.value > 0 || share.rank > 0) && same(Math.abs(value) + share.value, total));
  return amounts.map((amount) => (below.includes(amount) && isCover(amount) ? { ...amount, kind: 'insured' } : amount));
}

/** Little that is added between the price and the total is a fee, whatever it is called: 'SALE 25.95', 'TAX 1.69', 'OIL 0.75', 'TOTAL 28.39'. */
function withFees(amounts: readonly Amount[]): Amount[] {
  const all = counting(amounts);
  const fees = new Set(all.filter(({ kind, rank }) => kind === 'total' && rank >= 2.5).flatMap((total) => {
    const parts = addends(total.value, total, all) ?? [];
    const price = parts.at(-1);
    return price && (price.kind === 'before tax' || price.kind === 'total') ? parts.filter(({ kind, value }) => kind === 'item' && value < price.value / 10) : [];
  }));
  return amounts.map((amount) => (fees.has(amount) ? { ...amount, kind: 'fee' } : amount));
}

/** Where every price has its '$', the 'TOTAL 20.50' in the notes of a mechanic are hours. */
function withoutHours(amounts: readonly Amount[]): Amount[] {
  const marked = amounts.filter(({ mark }) => mark !== '');
  const isHours = ({ mark, line, from }: Amount) => mark === '' && hasWords(line.text.slice(line.cells.findLast((cell) => cell.from <= from)?.from ?? 0, from));
  if (marked.length < 5 || marked.length < amounts.length * 0.8 || !marked.some(({ kind }) => kind === 'total' || kind === 'balance' || kind === 'share')) return [...amounts];
  return amounts.map((amount) => (isHours(amount) ? { ...amount, kind: 'rate', rank: 0 } : amount));
}

const WHOLE = /(?<![\w.,/:#*%-])(\d{1,3}(?:,\d{3})+|\d{1,5})\s*$/;

/** By hand, many leave out the cents: 'pads 190', 'labor 120', and below them 310 or '$310'. They only count if the last one is the sum of the others. */
function wholeIn(lines: readonly Line[], written: readonly Amount[]): Amount[] {
  const all = lines.flatMap((line): Amount[] => {
    const own = written.filter((amount) => amount.line === line);
    if (own.length > 0) return own;
    const found = WHOLE.exec(line.digits);
    if (!found) return [];
    const place = { line, from: found.index, to: found.index + found[1]!.length };
    const label = before(place);
    return [{ ...place, value: number(found[1]), mark: '', label: label?.text ?? '', ...kindOf(label?.shape ?? '') }];
  });
  for (const [at, total] of [...all.entries()].reverse()) {
    let left = total.value;
    for (let first = at - 1; first >= 0 && left > 0; first -= 1) {
      left -= all[first]!.value;
      if (Math.abs(left) < 0.005 && at - first > 1) return [...all.slice(first, at), total.kind === 'item' ? { ...total, kind: 'total', rank: 1.5 } : total];
    }
  }
  return [];
}

function writtenIn(lines: readonly Line[]): Amount[] {
  return lines.flatMap((line) =>
    [...line.digits.matchAll(AMOUNT)].filter((found) => found.groups!.mark || !UNIT.test(line.text.slice(found.index + found[0].length))).map((found): Amount => {
      const { open, minus, minus2, after = '', mark = '', whole, cents, whole2, cents2, whole3 } = found.groups!;
      const value = cents2 !== undefined ? number(whole2, cents2) : number(whole ?? whole3, cents);
      const from = found.index + found[0].length - found[0].trimStart().length;
      const place = { line, from, to: found.index + found[0].length };
      const beside = before(place);
      const label = (kindOf(beside?.shape ?? '').kind === 'item' ? nameOver(lines, place) : null) ?? beside ?? headerOf(lines, place);
      const isMinus = Boolean(minus || minus2 || /[-–]|CR/.test(after));
      const own = kindOf(label?.shape ?? '', isMinus ? '' : label?.text);
      // '(10.00)' in a column is less, but 'Wiper blades ($48)' only tells the price.
      const isRemark = own.kind === 'item' && /[A-Za-z]{2}[^\t]*$/.test(line.text.slice(0, found.index));
      const isLess = isMinus || Boolean(open && after === ')' && !isRemark);
      // On a form, the price of an hour stands next to the name of the customer.
      const isRate = own.kind === 'item' && (isEach(line, from, place.to) || RATE.test(above(lines, place)?.shape ?? ''));
      return { ...place, value: isLess ? -value : value, mark: mark === 'S' ? '$' : mark || /€|EUR/.exec(after)?.[0] || '', label: label?.text ?? '', ...(isRate ? { kind: 'rate', rank: 0 } : own) };
    }),
  );
}

/** Some forms have a narrow column with each name above its amount: 'TOTAL:', and below it '312.40'. */
function nameOver(lines: readonly Line[], { line, from }: Place): Label | null {
  const [over, own] = [lines[line.at - 1], line.cells.at(-1)!];
  const name = over?.cells.at(-1);
  if (!over || !name || over.page !== line.page || own.from > from || hasWords(own.text) || !/[a-z] ?:\s*$/i.test(name.text)) return null;
  const isRightAbove = line.middle - over.middle < 2.5 * Math.max(line.height, over.height) && name.left < own.right && own.left - name.right < 0.1;
  const shape = shapeOf(name.text);
  const { kind } = kindOf(shape);
  return isRightAbove && kind !== 'item' && kind !== 'rate' ? { text: name.text, shape, where: 'above', place: { line: over, from: name.from, to: name.to } } : null;
}

const HEADER = says('tax', 'subtotal', 'sub total', 'gallons', 'fuel total');

/** Some papers have a row of names and the amounts below it. The table of the work has a column named 'Total' too, but no tax. */
function headerOf(lines: readonly Line[], place: Place): { text: string; shape: string } | null {
  const label = above(lines, place);
  return label && HEADER.test(label.place.line.shape) ? label : null;
}

/** What an amount adds to the sum below it. A discount is less, with or without a minus. */
const added = ({ value, kind }: Amount) => (kind === 'discount' ? -Math.abs(value) : value);
const same = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** The amounts that count, one for each thing. In '1.50  140.00  210.00' only the last does. */
const counting = (amounts: readonly Amount[]): Amount[] =>
  amounts.filter((amount, index) => {
    const next = amounts[index + 1];
    return !(next && next.line === amount.line && next.label === amount.label);
  });

const NOT_ADDED: readonly Kind[] = ['saved', 'rate', 'payment', 'change', 'balance', 'insured', 'share', 'offered'];

/** The amounts right above this one that add up to `sum`, or `null`. */
function addends(sum: number, total: Amount, amounts: readonly Amount[]): Amount[] | null {
  const found: Amount[] = [];
  let all = 0;
  for (let index = amounts.indexOf(total) - 1; index >= 0 && found.length < 60; index -= 1) {
    const amount = amounts[index]!;
    if (NOT_ADDED.includes(amount.kind) || (total.kind === 'payment' && amount.kind === 'total')) continue;
    // The same total once more proves that it was read right, but not that it is the total.
    if (found.length === 0 && amount.kind === 'total' && same(amount.value, sum)) continue;
    found.push(amount);
    all += added(amount);
    if (!same(all, sum)) continue;
    // If everything on the paper is 0.00, it was free.
    if (found.filter(({ value }) => value !== 0).length > 1 || found.some(({ kind }) => kind === 'before tax') || (found.length > 2 && found.some(({ kind }) => kind === 'tax'))) return found;
  }
  return null;
}

const isPrice = ({ kind }: Amount): boolean => kind === 'total' || kind === 'balance' || kind === 'payment';

/** The last sum of a bill, and whether the prices above it are all that it is made of. */
export function endOfBill(amounts: readonly Amount[]): { line: Line; isComplete: boolean } | undefined {
  const all = counting(amounts);
  const sums = all.filter((amount) => isPrice(amount) || amount.kind === 'before tax' || amount.kind === 'share');
  const last = sums.at(-1);
  if (!last) return undefined;
  const above = all.filter(({ kind, line }) => kind === 'item' && line.at < last.line.at);
  if (above.length === 0) {
    // 'Your total was $189.47' can stand above its prices, but also above those of an offer.
    const below = all.filter(({ kind, line }) => line.at > last.line.at && !NOT_ADDED.includes(kind));
    return same(below.reduce((sum, amount) => sum + added(amount), 0), last.value) ? undefined : { line: last.line, isComplete: false };
  }
  const isMade = (sum: Amount) => addends(sum.value, sum, all)?.some(({ kind }) => kind === 'item') ?? false;
  return { line: last.line, isComplete: sums.some((sum) => isMade(sum) || (above.length === 1 && same(above[0]!.value, sum.value))) };
}

/** Cameras see a 5 or an 8 in a '$'. If only the number without it is the sum of what stands above or stands there once more, that is what was meant. */
function readAs(amount: Amount, amounts: readonly Amount[]): { value: number; parts: Amount[] | null } {
  const parts = addends(amount.value, amount, amounts);
  const text = amount.line.digits.slice(amount.from, amount.to).trim();
  if (parts || !/^[58],?\d/.test(text)) return { value: amount.value, parts };
  const value = Number(text.slice(1).replace(/[^\d.]/g, ''));
  const others = addends(value, amount, amounts);
  return others || amounts.some((other) => isPrice(other) && same(other.value, value)) ? { value, parts: others } : { value: amount.value, parts };
}

export interface Bill {
  lines: readonly Line[];
  amounts: readonly Amount[];
  /** What the pump's own numbers come to. */
  fuel?: number | undefined;
  /** Nothing was done yet, so what the insurance is going to pay belongs to it. */
  isOffer: boolean;
}

/** What a pump shows is off by a cent or two, because it rounds the gallons and the price. */
const isPumped = (fuel: number | undefined, value: number): boolean => fuel !== undefined && Math.abs(fuel - value) < 0.021;

/** An amount that can be what the visit cost. */
interface Found {
  value: number;
  amount: Amount;
  sure: boolean;
  or: number[];
}

const OFFERED = says('estimate', 'estimated', 'est', 'quote', 'quoted', 'proposal');
const PAID = says('paid', 'payment received');
/** A payment that isn't the whole price. */
const PARTLY = says('deposit', 'down payment', 'gift card', 'prepaid', 'financed', 'credit');

/** 'PLEASE PAY THIS AMOUNT' in small print can be hard to read, but nothing else is the sum of all charges and the tax. */
const isUnnamedTotal = (amount: Amount, amounts: readonly Amount[]): boolean => {
  const parts = amount.kind === 'item' && amount.value > 0 ? addends(amount.value, amount, amounts) : null;
  return parts !== null && parts.some(({ kind }) => kind === 'tax') && parts.some(({ kind }) => kind === 'before tax' || kind === 'total');
};

/** Whoever writes it down for himself has no word for it: 'Oil change  $38.00'. A certificate may only name its fee. */
function isOnlyPrice({ line, to, value, mark, kind, label }: Amount, amounts: readonly Amount[], lines: readonly Line[]): boolean {
  if (amounts.length !== 1 || lines.length > 15 || value <= 0) return false;
  return kind === 'item' ? mark !== '' : kind === 'fee' && label.split(' ').length < 5 && line.text.slice(to).trim() === '';
}

/** The total of the paper: the amount whose name sounds most like it, and to which the others lead. */
function totalOf(amounts: readonly Amount[], { lines, fuel, isOffer }: Bill): Found | undefined {
  const isCovered = coveredBy(amounts) > 0;
  const change = amounts.findLast(({ kind }) => kind === 'change')?.value;
  const payments = amounts.filter(({ kind }) => kind === 'payment');
  const isPaid = payments.some(({ value }) => value > 0) || lines.some(({ shape }) => PAID.test(shape));
  const candidates = amounts
    .filter((amount) => amount.value >= 0 && (isPrice(amount) || (isOffer && amount.kind === 'offered') || (amount.kind === 'share' && amount.rank > 0 && (!isCovered || isLeft(amount, amounts))) || isUnnamedTotal(amount, amounts) || isOnlyPrice(amount, amounts, lines)))
    .map((amount) => {
      const { value, parts } = readAs(amount, amounts);
      const agreeing = amounts.filter((other) => other !== amount && isPrice(other) && same(other.value, value)).length
        + (change !== undefined && payments.some((payment) => same(payment.value - change, value)) ? 1 : 0)
        + (isPumped(fuel, value) ? 2 : 0);
      const hasTax = parts?.some(({ kind }) => kind === 'tax') ?? false;
      // What is left after a payment isn't what the visit cost.
      const isRest = amount.kind === 'balance' && (isPaid || value === 0);
      const isGiven = amount.kind === 'payment' && change !== undefined && change > 0;
      // The offer for more work stands below the bill for what was done.
      const isOther = !isOffer && OFFERED.test(shapeOf(amount.label));
      // 'FEE PAID  $17.00' is all that some receipts say.
      const isAll = amount.kind === 'payment' && PAID.test(shapeOf(amount.label)) && !PARTLY.test(shapeOf(amount.label)) && amounts.every((other) => other.value <= value && !['total', 'balance', 'before tax'].includes(other.kind));
      const rank = isOther ? 0 : isAll || amount.kind === 'item' || amount.kind === 'fee' || parts?.some(({ kind }) => kind === 'before tax') ? Math.max(1.5, amount.rank) : amount.rank;
      const points = rank + (parts ? 3 : 0) + (hasTax ? 1 : 0) + Math.min(2, agreeing) + (!isOffer && isLeft(amount, amounts) ? 3 : 0) - ((isRest && !isCovered) || isGiven || isOther ? 4 : 0) + amount.line.at / 1e4;
      return { amount, value, parts, agreeing, rank, points, isOther };
    });
  const [first] = candidates.sort((a, b) => b.points - a.points);
  if (!first) return undefined;
  // The offer for more work can have a total as well, but only one of them was paid.
  const isAsPaid = ({ value }: { value: number }) => payments.some((payment) => same(payment.value, value)) || same(payments.reduce((sum, payment) => sum + payment.value, 0), value);
  const best = isOffer || first.amount.kind !== 'total' || isAsPaid(first) ? first : (candidates.find((one) => one.amount.kind === 'total' && one.value > 0 && isAsPaid(one)) ?? first);
  const others = candidates.filter((one) => one !== best);
  const { amount, value, parts, agreeing, rank } = best;
  // An amount that another one is made of is only a part of the total.
  const isOwn = !isOffer && isLeft(amount, amounts);
  // What the owner had to pay can stand below the total. If it's less and nobody can read who paid the rest, one of the two is wrong.
  const isRival = ({ amount: { kind, line }, rank: its, parts: made }: (typeof others)[number]) => (kind === 'total' && (its >= 2 || made !== null)) || (kind === 'share' && amount.kind === 'total' && line.at > amount.line.at && !isOffer && !isCovered);
  const rivals = isOwn ? [] : others.filter((other) => !same(other.value, value) && isRival(other) && !other.isOther && !parts?.includes(other.amount));
  const isAgain = amount.kind === 'total' && (agreeing > 0 || amounts.some((other) => other.line !== amount.line && same(other.value, value)));
  const isProven = parts !== null || agreeing > 1 || isAgain || isOwn;
  const isFree = value === 0 && amounts.every((other) => other.value === 0 || other.kind === 'saved' || other.kind === 'rate');
  const { isPhoto } = amount.line;
  // Nothing on a bill costs more than all of it, unless something was taken off. An offer can stand right below, and on a photo the rows are easily mixed up.
  const isOdd = parts === null && !isOwn && (value === 0 ? !isFree : agreeing === 0 && amounts.some(({ kind, value: other, line }) => ['item', 'before tax', 'tax', 'fee', 'payment'].includes(kind) && line.at < amount.line.at + (isPhoto ? 3 : 1) && other > value + 0.005) && !amounts.some(({ kind }) => kind === 'discount'));
  // A number on a photo that nothing proves only counts if it is the only one.
  const isOnly = amounts.every((other) => other === amount || other.kind === 'saved' || other.kind === 'rate');
  const isClear = isProven || isFree ? clearness(amount) > LEGIBLE : clearness(amount) > CLEAR && (isOnly || !isPhoto);
  const isElsewhere = (isWell: (other: Amount) => boolean) => amounts.some((other) => other !== amount && same(other.value, value) && isWell(other));
  // '600' was 6.00 before the camera lost the point. It loses all of them on some photos, so only an amount with cents proves one without.
  const isWhole = isPhoto && value !== 0 && !hasCents(amount) && !parts?.some(hasCents) && !isElsewhere(hasCents);
  const isTorn = isSplit(amount) && parts === null && !isElsewhere((other) => !isSplit(other));
  // One of the three numbers was misread, and nobody knows which.
  const isAgainst = isPhoto && fuel !== undefined && !amounts.some((other) => isPumped(fuel, other.value));
  const sure = rank >= 1.5 && rivals.length === 0 && !isOdd && !isAgainst && (isPumped(fuel, value) || !(isWhole || isTorn)) && isClear;
  return { value, amount, sure, or: [...new Set([...rivals.map((other) => other.value), ...(isAgainst ? [fuel] : [])])] };
}

/** What the total is made of. If it isn't sure, only what costs more than all of it tells something. */
export interface Charged {
  /** Whatever else stands beside these prices, somebody had to pay them. */
  prices: ReadonlySet<Amount>;
  /** The total is made of nothing else, so nobody has paid any other price on the paper. */
  isAll: boolean;
  /** Nothing if there are two bills on the paper and no payment tells which of them counts. */
  isPaid: boolean;
  /** With what an insurance or the maker has paid. */
  total: number;
  /** The sums on the way to the total, such as the subtotal. */
  sums: readonly number[];
}

export function chargedIn(bill: Bill): Charged | undefined {
  const all = counting(bill.amounts);
  const total = totalOf(all, bill);
  if (!total) return undefined;
  const prices = new Set<Amount>();
  // What somebody else pays isn't in the total.
  let isAll = !all.some(({ kind, value }) => value !== 0 && (kind === 'insured' || kind === 'share'));
  // The total is made of a subtotal and the tax, and the subtotal of the prices.
  const sums = [total.amount];
  for (const sum of sums) {
    const value = sum === total.amount ? total.value : sum.value;
    const last = all.slice(0, all.indexOf(sum)).findLast(({ kind }) => !NOT_ADDED.includes(kind));
    const parts = addends(value, sum, all) ?? (last && (last.kind === 'item' || last.kind === 'fee') && same(last.value, value) ? [last] : []);
    isAll &&= parts.length > 0;
    for (const part of parts) {
      if (part.kind === 'item' && part.value > 0) prices.add(part);
      if (part.value !== 0 && (part.kind === 'before tax' || part.kind === 'total' || part.kind === 'part')) sums.push(part);
    }
  }
  const isPaid = total.sure || all.some(({ kind, value }) => kind === 'payment' && value > 0 && same(value, total.value));
  return { ...(total.sure || isAll ? { prices, isAll, isPaid } : { prices: new Set(), isAll: false, isPaid: false }), total: total.value + coveredBy(all), sums: [total.value, ...sums.map(({ value }) => value)] };
}

const hasCents = ({ line, from, to }: Amount): boolean => /[.,] ?\d\d(?!\d)/.test(line.digits.slice(from, to));

/** 'Subtotal 95.00, billed to insurance -95.00, customer pays 0.00', and 'TOTAL CHARGES 48.10, LESS INSURANCE 48.10, PLEASE PAY THIS AMOUNT 0.00' */
function isLeft(share: Amount, amounts: readonly Amount[]): boolean {
  const covered = coveredBy(amounts);
  const tax = amounts.find(({ kind }) => kind === 'tax')?.value ?? 0;
  const charged = amounts.filter(({ kind }) => kind === 'item' || kind === 'fee' || kind === 'discount').reduce((sum, amount) => sum + added(amount), 0);
  const isAll = ({ kind, value }: Amount) => kind === 'before tax' || (kind === 'total' && !same(value, share.value));
  const before = [charged, ...amounts.filter(isAll).map(({ value }) => value)];
  return (share.kind === 'share' || share.kind === 'balance' || (share.kind === 'total' && share.rank >= 3)) && covered > 0 && before.some((all) => same(all - covered, share.value) || same(all + tax - covered, share.value));
}

/** What others pay, each amount only once. */
const coveredBy = (amounts: readonly Amount[]): number => [...new Set(amounts.filter(({ kind }) => kind === 'insured').map(({ value }) => Math.abs(value)))].reduce((sum, value) => sum + value, 0);

/** The part of the total that its owner had to pay. */
function ownPart(total: Found, amounts: readonly Amount[], isOffer: boolean): Found {
  const covered = coveredBy(amounts);
  const rest = Math.round((total.value - covered) * 100) / 100;
  if (isOffer || covered === 0 || rest < 0 || total.amount.kind === 'share' || isLeft(total.amount, amounts)) return total;
  const stated = amounts.find((amount) => amount !== total.amount && ['share', 'balance', 'payment', 'total'].includes(amount.kind) && same(Math.abs(amount.value), rest));
  return stated ? { value: rest, amount: stated, sure: total.sure && clearness(stated) > LEGIBLE, or: [] } : { ...total, value: rest, sure: false, or: [total.value] };
}

/** Coffee and snacks from the same receipt didn't go into the tank. */
function pumped(total: Found | undefined, amounts: readonly Amount[], fuel: number | undefined): Found | undefined {
  const amount = amounts.find(({ value }) => isPumped(fuel, value));
  return amount && !(total && total.value < amount.value + 0.005) ? { value: amount.value, amount, sure: clearness(amount) > LEGIBLE, or: [] } : total;
}

/** If nobody wrote down or could read the sum with the tax. */
function withTax(amounts: readonly Amount[]): Found | undefined {
  const amount = amounts.findLast(({ kind, value }) => kind === 'before tax' && value > 0);
  const tax = amounts.findLast(({ kind }) => kind === 'tax')?.value ?? 0;
  return amount && { value: Math.round((amount.value + tax) * 100) / 100, amount, sure: false, or: [] };
}

export function costOf(bill: Bill, about: About): Said<Money> | undefined {
  const { lines, fuel, isOffer } = bill;
  const amounts = counting(bill.amounts);
  const total = pumped(totalOf(amounts, bill), amounts, fuel) ?? withTax(amounts);
  if (!total) return undefined;
  const { value, amount, sure, or } = ownPart(total, amounts, isOffer);
  const money = (some: number): Money => ({ amount: some, currency: currencyOf(lines, amount, about) });
  return { value: money(value), from: piecesAt(amount), sure, ...(or.length > 0 && { or: or.map(money) }) };
}

const CURRENCIES: Readonly<Record<string, string>> = { '£': 'GBP', '€': 'EUR', US$: 'USD', C$: 'CAD', CA$: 'CAD' };
const CANADIAN = says('gst', 'hst', 'pst', 'qst', 'tps', 'tvq');

function currencyOf(lines: readonly Line[], { mark }: Amount, { currency }: About): string {
  const sign = CURRENCIES[mark] ?? (/^[A-Z]{3}$/.test(mark) ? mark : undefined);
  if (sign) return sign;
  // Only Canada has these taxes and writes '$' too.
  return currency === 'USD' && lines.some(({ shape }) => CANADIAN.test(shape)) ? 'CAD' : currency;
}
