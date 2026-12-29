import type { JobId } from '../jobs.ts';
import { mentionsIn, namesPart } from './job-words.ts';
import type { Visit } from './paper.ts';
import type { Item } from './visit-items.ts';
import { says, saysOnly, shapeOf, type Line } from './visit-lines.ts';
import type { Amount } from './visit-money.ts';
import { moodsOf } from './visit-moods.ts';
import type { Told } from './visit-told.ts';

/** What kind of paper it is. That decides what its lines mean: on an estimate nothing was done, and what a store sold isn't in the car yet. */

const OFFER = says('estimate', 'quote', 'quotation', 'proposal');
/** These talk about an offer that came before the work, or about offers in general. */
const NO_TITLE = says('original', 'org', 'orig', 'current', 'initial', 'previous', 'revised', 'approved', 'free', 'declined', 'waived', 'waives', 'waive', 'no', 'not', 'get', 'request');
const SAYS_OFFER = says(
  'this is an estimate', 'this is only an estimate', 'this is a quote', 'this is a preliminary', 'estimate only', 'quote only', 'not an invoice', 'not a bill', 'not a receipt', 'estimate is valid', 'estimate valid', 'estimate expires', 'estimate is good', 'estimate good', 'quote is valid', 'quote valid', 'quote expires', 'quote is good', 'quote good',
  'prices are good', 'prices good', 'good until', 'valid until', 'if you approve', 'to approve', 'approve this', 'approved by', 'work has not started', 'proposed work', 'proposed repairs',
);
/** What the customer signs in the morning, before anything was done. */
const APPROVAL = says('approved services', 'authorized services', 'services approved', 'services authorized', 'approved repairs', 'authorized repairs', 'approved work', 'authorized work');
const SIGNED = says('signed total', 'total signed');
/** Nobody closes an order before the work is done. */
const CLOSED = says('ro status closed', 'order status closed', 'status closed', 'ro closed', 'order closed');
const ORDER = saysOnly('work order', 'repair order', 'service order', 'job card');
const SURELY_OFFER = says('this is an estimate', 'estimate only', 'not an invoice', 'this is a quote', 'this is a preliminary', 'quote only');
/** In a letter nobody calls it an offer: 'We'd be at $640. Let me know if you want to come in.' */
const TALKS_OFFER = says(
  'we d be at', 'we would be at', 'would be about', 'would be around', 'would run', 'would cost', 'would come to', 'price would be', 'ballpark', 'we can do it for', 'i can do it for', 'can do that for', 'let me know if you want', 'let us know if you want', 'let me know if you d like', 'let us know if you d like', 'on the schedule', 'want me to go ahead',
  'want us to go ahead', 'should we go ahead', 'should i go ahead', 'do you want us to', 'do you want me to',
);
const PRICED_OFFER = /(?<![a-z])would (?:be|cost|run|total|come to) (?:about |around |roughly )?\$ ?\d/;
const BILL = says('invoice', 'receipt', 'final bill', 'bill', 'repair order', 'work order', 'sales slip', 'ticket');
const INVOICE = says('invoice', 'receipt', 'final bill');
const PAID = says('paid', 'paid in full', 'payment received');
/** Who works on a car, and what is written down when it comes in. */
const WORKSHOP = says('labor', 'labour', 'technician', 'tech', 'mechanic', 'advisor', 'adviser', 'service writer', 'repair order', 'work order', 'mileage in', 'odometer in', 'miles in', 'installer', 'bay');
/** What only a store or a warehouse prints. */
const STORE: readonly RegExp[] = [
  says('cashier', 'your cashier', 'associate', 'clerk'), says('register', 'reg', 'trn', 'transaction', 'trans', 'tran'), says('sku', 'upc'), says('items sold', 'number of items', 'item count', 'items purchased'), says('change due', 'tendered', 'debit tend', 'cash tend'), says('member', 'rewards', 'perks', 'points'), says('returns', 'return policy', 'return parts', 'refund'),
  says('ship to', 'shipping', 'shipped', 'arrives', 'tracking', 'delivery', 'deliver to', 'freight', 'warehouse'), says('order total', 'your order', 'order placed', 'order number', 'order date'), says('sold by', 'sold to', 'salesperson', 'slsm', 'counter'), says('part number', 'part no', 'part'), says('core charge', 'core return', 'core deposit', 'core'), says('in stock', 'pick up', 'pickup', 'store'),
  says('auto parts', 'parts store', 'parts depot', 'parts counter', 'counter sale', 'counter ticket', 'parts invoice', 'parts sale'), /(?<![a-z])(?:st|op|te|tr|tc|tlll)# ?\d/,
];
/** Whoever was paid for one of these has worked, also in a store. */
const FITTED = says('installation', 'install', 'installed', 'labor', 'labour', 'performed', 'replaced', 'rotated', 'rotation', 'alignment', 'diagnostic', 'diagnosis', 'inspection', 'mount and balance', 'mounting and balancing');
/** It is sold in a box or a bottle, whatever its name says. */
const GOODS = says('kit', 'cleaner', 'tool', 'tools', 'oz', 'pack', 'pk', 'bottle', 'can', 'spray', 'gauge', 'charger', 'cable', 'cables', 'paint', 'polish', 'wax', 'towel', 'towels', 'sponge', 'tape', 'each', 'ea', 'wash fluid', 'washer fluid', 'wash brush', 'wash mitt', 'wash soap');
const LABOR = says('labor', 'labour');
const CHARGED = says('undercoating', 'undercoat', 'rustproofing', 'rust proofing', 'tint', 'tinting', 'programming', 'calibration', 'recalibration', 'wash', 'towing', 'tow', 'detail', 'detailing', 'labor', 'repair', 'replace', 'service');
const COUPON = says('coupon', 'coupons', 'valid until', 'valid thru', 'valid through', 'expires', 'special', 'specials', 'offer', 'offers', 'one per customer', 'not valid with', 'we miss you', 'may be due', 'is due for', 'our records show', 'limited time', 'call today', 'schedule your', 'book online', 'save');

/** What a supermarket sells. */
const FOOD = says(
  'milk', 'chicken', 'beef', 'bread', 'eggs', 'cheese', 'banana', 'bananas', 'apples', 'lettuce', 'tomato', 'tomatoes', 'potato', 'potatoes', 'onions', 'cereal', 'juice', 'soda', 'yogurt', 'butter', 'pasta', 'coffee', 'sugar', 'flour', 'detergent', 'paper towel', 'paper towels', 'bath tissue', 'toilet paper', 'shampoo', 'toothpaste', 'diapers', 'dog food', 'cat food', 'chips', 'cookies', 'turkey',
  'bacon', 'sausage', 'salad', 'pizza', 'ice cream',
);
/** Their names say enough on the short lines of a store. */
const BRANDS = says(
  'mobil1', 'mobil 1', 'castrol', 'valvoline', 'pennzoil', 'quaker state', 'havoline', 'rotella', 'supertech', 'super tech', 'rain x', 'rainx', 'prestone', 'zerex', 'stp', 'fram', 'wix', 'purolator', 'ngk', 'autolite', 'acdelco', 'motorcraft', 'mopar', 'trico', 'anco', 'armor all', 'armorall', 'turtle wax', 'meguiars', 'meguiar s', 'everstart', 'seafoam', 'sea foam', 'gumout', 'techron',
);
const VISCOSITY = /\d{1,2}W ?-? ?\d{2}\b/i;
export const isForCar = (text: string): boolean => namesPart(text) || VISCOSITY.test(text) || BRANDS.test(shapeOf(text));
export const hasFood = (items: readonly Item[]): boolean => items.some(({ text, price }) => price !== undefined && FOOD.test(shapeOf(text)));
/** Where a car only stood, or was lent. */
const ELSEWHERE = says('parking', 'length of stay', 'rental agreement', 'rent a car', 'car rental', 'renter', 'toll plaza', 'toll road', 'turnpike', 'citation');

/** What a business does that writes its trade into its name. */
export type Trade = 'wash' | 'tow' | 'shop';
const TRADES: readonly [Trade, RegExp][] = [
  ['shop', says('dent repair', 'hail repair', 'upholstery', 'window tinting', 'radiator service', 'truck repair', 'diesel repair', 'diesel service', 'auto repair', 'auto care', 'auto service', 'automotive', 'car care', 'service center', 'tire', 'tires', 'garage', 'lube', 'oil change', 'collision', 'body shop', 'auto body', 'auto glass', 'transmission', 'transmissions', 'muffler', 'mufflers', 'brakes', 'alignment', 'mechanic', 'autoworks', 'auto clinic', 'auto center', 'locksmith', 'locksmiths', 'windshield repair')],
  ['wash', says('car wash', 'auto wash', 'auto spa', 'detailing', 'hand wash', 'express wash')],
  ['tow', says('towing', 'recovery', 'roadside', 'wrecker')],
];

export function tradeOf(lines: readonly Line[]): Trade | undefined {
  const top = lines.slice(0, 7).map(({ text }) => shapeOf(text));
  return TRADES.find(([, rule]) => top.some((shape) => rule.test(shape)))?.[0];
}

const wordCount = (text: string): number => text.trim().split(/\s+/).length;

/** 'Estimate: 0.00' in the head of a bill only asks for an amount. */
const isField = ({ cells }: Line, index: number): boolean =>
  /:\W*0?\.00\W*$|\$\W*$/.test(cells[index]!.text) || (/:\W*$/.test(cells[index]!.text) && /^\W*0?\.00\W*$/.test(cells[index + 1]?.text ?? ''));

/** The short texts at the top of a paper, above its first sum. */
function titlesOf(lines: readonly Line[], amounts: readonly Amount[]): string[] {
  const sum = amounts.find(({ kind }) => kind === 'before tax' || kind === 'total' || kind === 'payment' || kind === 'balance' || kind === 'tax')?.line.at ?? Infinity;
  const first = lines[0];
  return lines.filter(({ at, page }) => page === first?.page && at - first.at < 16 && at < sum).flatMap((line) => line.cells.filter((_, index) => !isField(line, index)).map(({ text }) => shapeOf(text))).filter((shape) => wordCount(shape) < 7);
}

const isTitle = (titles: readonly string[], rule: RegExp): boolean => titles.some((title) => rule.test(title) && !NO_TITLE.test(title));

const isPaidOn = (lines: readonly Line[], amounts: readonly Amount[]): boolean => amounts.some(({ kind, value }) => kind === 'payment' && value !== 0) || lines.some(({ text }) => PAID.test(shapeOf(text)));

/** Whether somebody had to pay what it adds up. A list of what is recommended can have a total too. */
export const isBill = (lines: readonly Line[], amounts: readonly Amount[]): boolean => isTitle(titlesOf(lines, amounts), INVOICE) || isPaidOn(lines, amounts);

/** Whether nothing was done yet. `maybe` if the paper calls itself an offer and a bill. */
export function isOffer(lines: readonly Line[], amounts: readonly Amount[]): 'yes' | 'maybe' | 'no' {
  const titles = titlesOf(lines, amounts);
  const has = (rule: RegExp) => lines.some(({ text }) => rule.test(shapeOf(text)));
  if (has(CLOSED)) return 'no';
  const isPaid = isPaidOn(lines, amounts);
  // 'Customer approved work' on a bill tells how it came to it.
  const isCalled = isTitle(titles, OFFER) || (!isTitle(titles, INVOICE) && titles.some((title) => APPROVAL.test(title))) || amounts.some(({ label }) => SIGNED.test(shapeOf(label)));
  const isTalk = (has(TALKS_OFFER) || has(PRICED_OFFER)) && !lines.some(({ text }) => moodsOf(text).has('done') && namesPart(text));
  const points = (isCalled ? 3 : 0) + (isTalk ? 2 : 0) + (has(SAYS_OFFER) ? 1 : 0) + (has(SURELY_OFFER) ? 2 : 0)
    + (amounts.some(({ kind, label }) => kind === 'total' && OFFER.test(shapeOf(label))) ? 1 : 0)
    - (isTitle(titles, BILL) ? 2 : 0) - (isPaid ? 3 : 0);
  return points > 1 ? 'yes' : points > 0 && isCalled ? 'maybe' : 'no';
}

/** Whether it goes with the car into the shop, before there is a bill. */
export function isOrder(lines: readonly Line[], amounts: readonly Amount[]): boolean {
  const titles = titlesOf(lines, amounts);
  return titles.some((title) => ORDER.test(title)) && !titles.some((title) => INVOICE.test(title)) && !amounts.some(({ kind, value }) => value > 0 && (kind === 'total' || kind === 'balance' || kind === 'payment'));
}

/** What a paper is about as a whole, because it is a card, a certificate or the printout of a machine. */
export interface Topic {
  job: JobId;
  line: Line;
  /** The test wasn't passed, or it is only a reminder. */
  isOpen: boolean;
}

const TITLES: readonly [JobId, RegExp][] = [
  ['insurance', says('evidence of insurance', 'proof of insurance', 'insurance card', 'insurance identification card', 'insurance id card', 'insurance identification', 'certificate of insurance', 'auto id card', 'insurance declarations', 'policy declarations', 'declarations page', 'evidence of liability')],
  ['registration', says('vehicle registration', 'registration card', 'registration renewal', 'registration certificate', 'registration receipt', 'certificate of registration', 'registration validation', 'registration and title', 'renewal of registration')],
  ['inspection', says('missions inspection', 'emissions inspection', 'emission inspection', 'emissions test', 'emission test', 'emissions report', 'smog check', 'smog test', 'smog inspection', 'smog certificate', 'safety inspection', 'state inspection', 'annual inspection', 'inspection certificate', 'certificate of inspection', 'certificate of compliance', 'vehicle inspection report')],
  ['look-over', says('multi point', 'report card', 'health check', 'health report', 'vehicle health', 'courtesy inspection', 'courtesy check', 'vehicle inspection', 'inspection sheet', 'inspection report', 'vehicle check', 'vehicle report', 'inspection checklist')],
  ['battery-check', says('battery test', 'battery tester', 'battery report', 'battery check', 'battery analysis')],
];
/** Only an office of the state or a station has these. */
const OFFICIAL = says('state of', 'station', 'emissions', 'smog', 'certificate', 'sticker', 'department', 'dmv', 'division', 'inspector', 'gvw', 'obd', 'inspection fee', 'test fee', 'overall result', 'inspection result', 'test result', 'result pass', 'result passed', 'result fail', 'result failed', 'vehicle passed', 'vehicle failed');
const MEASURED = says('cca', 'volts', 'voltage', 'measured', 'cranking');
const [POLICY, NO_TOPIC, FAILED, NOTICE, SETTLED, PROOF] = [
  says('policy'), says('not a', 'free', 'with every', 'customer'), says('fail', 'failed', 'rejected', 'reject'),
  says('renewal notice', 'please pay', 'amount due', 'payment due', 'pay by', 'reminder', 'final notice'), says('paid', 'receipt'), says('proof of', 'evidence of'),
];
/** 'Amount due if paid by 01/31' is a bill, and so is a paper that calls itself no registration. */
const [UNPAID, NOT_YET] = [says('if paid', 'when paid', 'until paid', 'unless paid', 'must be paid', 'to be paid', 'not paid', 'paid late'), says('not a registration', 'not a valid registration', 'not valid as registration', 'not proof of registration', 'not proof of insurance')];
const ANGLES = [says('camber'), says('caster'), says('toe', 'total toe')];
const [ANGLE, BEFORE, AFTER] = [says('camber', 'caster'), says('before', 'initial', 'previous'), says('actual', 'after', 'final', 'current')];

export function topicOf(lines: readonly Line[], items: readonly Item[], amounts: readonly Amount[]): Topic | undefined {
  const top = lines.filter(({ page, at }) => page === lines[0]?.page && at < Math.max(12, lines.length * 0.45));
  const all = lines.map(({ shape }) => shape).join('\n');
  const isPriced = new Set(items.filter(({ price }) => price !== undefined).map(({ line }) => line));
  const isAny = (rule: RegExp) => rule.test(all);
  // Many garages have 'State inspection' in their letterhead.
  const isBill = items.some(({ text, price }) => (price ?? 0) > 0 && mentionsIn(text).some(({ job }) => job !== 'inspection'));
  for (const [job, rule] of TITLES) {
    const isNamed = (shape: string) => rule.test(shape) && wordCount(shape) < 13 && !NO_TOPIC.test(shape);
    const line = top.find((one) => !isPriced.has(one) && one.cells.some(({ text }) => isNamed(shapeOf(text))));
    if (!line) continue;
    if (job === 'insurance' && !isAny(POLICY)) continue;
    if (job === 'inspection' && (!isAny(OFFICIAL) || isBill)) continue;
    if (job === 'battery-check' && !isAny(MEASURED)) continue;
    if (job === 'look-over' && amounts.some(({ kind, value }) => kind === 'total' && value > 0)) continue;
    const isFailed = job === 'inspection' && top.some(({ shape }) => FAILED.test(shape));
    const isSettled = lines.some(({ shape }) => SETTLED.test(shape) && !UNPAID.test(shape)) || (job === 'insurance' && isAny(PROOF));
    const isNotice = (job === 'registration' || job === 'insurance') && (isAny(NOT_YET) || (isAny(NOTICE) && !isSettled));
    return { job, line, isOpen: isFailed || isNotice };
  }
  const aligned = lines.find(({ shape }) => ANGLE.test(shape));
  if (aligned && ANGLES.filter(isAny).length > 1 && isAny(BEFORE) && isAny(AFTER)) return { job: 'alignment', line: aligned, isOpen: false };
  return undefined;
}

const RETURN = saysOnly('return', 'returns', 'refund', 'return receipt', 'refund receipt', 'merchandise return', 'credit memo');
const [ENTRY, EXIT] = [says('entry', 'entered', 'time in'), says('exit', 'exited', 'time out')];

/** Gas stations sell a wash with the gas. */
const WASH = says('wash', 'car wash');

interface Paper {
  lines: readonly Line[];
  items: readonly Item[];
  amounts: readonly Amount[];
  told: readonly Told[];
  hasOdometer: boolean;
  hasFuel: boolean;
  isOrder: boolean;
  topic: Topic | undefined;
  trade: Trade | undefined;
}

const storeSigns = (lines: readonly Line[]): number => STORE.filter((rule) => lines.some(({ shape }) => rule.test(shape))).length;

/** Whether a store has printed it, and nobody who works on cars. */
export const isStoreOn = (lines: readonly Line[], hasOdometer: boolean): boolean => storeSigns(lines) > 2 && !hasOdometer && !lines.some(({ shape }) => WORKSHOP.test(shape));

export function kindOf({ lines, items, amounts, told, hasOdometer, hasFuel, isOrder, topic, trade }: Paper): Visit['is'] {
  if (topic) return topic.isOpen && topic.job !== 'inspection' ? 'other' : 'work';
  const stores = storeSigns(lines);
  const isStore = isStoreOn(lines, hasOdometer);
  const sums = amounts.filter(({ kind }) => kind === 'total' || kind === 'balance' || kind === 'payment' || kind === 'before tax' || kind === 'share');
  // Whoever got money back has brought something back.
  const isReturn = lines.some(({ at, cells, shape }) => at < 8 && cells.some(({ from, to }) => RETURN.test(shape.slice(from, to))));
  if (sums.some(({ kind, value }) => (kind === 'total' || isReturn) && value < 0) && !sums.some(({ value }) => value > 0)) return 'other';
  const isAdvert = sums.length === 0 && lines.filter(({ shape }) => COUPON.test(shape)).length > 1;
  const isDone = !isAdvert && told.some((one) => one.is === 'did' && isWork(one, isStore) && !(hasFuel && WASH.test(shapeOf(one.text))));
  if (hasFuel && !isDone) return 'fuel';
  if (isDone) return 'work';
  if (sums.length === 0) return isOrder && hasOdometer ? 'work' : 'other';
  if (lines.some(({ shape }) => ELSEWHERE.test(shape)) || (lines.some(({ shape }) => ENTRY.test(shape)) && lines.some(({ shape }) => EXIT.test(shape)))) return 'other';
  // 'Front brakes  240.00' from a garage. And no store reads the odometer.
  if ((trade && stores < 2) || (hasOdometer && stores === 0)) return 'work';
  const rows = items.filter(({ price, isRule }) => price !== undefined && price >= 0 && !isRule);
  const own = rows.filter(({ text }) => isForCar(text));
  if (own.length > 1 || (own.length > 0 && own.length > rows.length / 4)) return 'parts';
  return trade && !isStore ? 'work' : 'other';
}

/** Somebody did it, and not only sold what it takes. */
function isWork({ text, item, moods, zone }: Told, isStore: boolean): boolean {
  if (zone === 'note') return true;
  const shape = shapeOf(text);
  if (moods.has('done') && !moods.has('terms') && (namesPart(text) || FITTED.test(shape))) return true;
  if (LABOR.test(shape) && (namesPart(text) || (item.price ?? 0) > 0) && !isStore) return true;
  if (item.price === undefined || GOODS.test(shape)) return false;
  return FITTED.test(shape) || (!isStore && (CHARGED.test(shape) || mentionsIn(text).some(({ how }) => how !== 'named' && how !== 'mount')));
}
