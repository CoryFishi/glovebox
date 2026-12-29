import type { JobId } from '../jobs.ts';
import { mentionsIn, namesPart } from './job-words.ts';
import type { Said } from './paper.ts';
import type { Zone } from './visit-headings.ts';
import { areTires, isClear, isStart, legibilityOf, NOTE_OF, piecesOf, type Item } from './visit-items.ts';
import { hasFood, isForCar } from './visit-kind.ts';
import { says, shapeOf, type Cell, type Line } from './visit-lines.ts';
import type { Amount } from './visit-money.ts';
import { aheadOf, isDoneTo, SOUNDS_LIKE } from './visit-moods.ts';
import { HOURS, partOf, STRONG } from './visit-others.ts';
import { isPrivate } from './visit-private.ts';
import { axlesOut, sentenceOf } from './visit-text.ts';
import { firstSentence, mentionsDeed, type Told } from './visit-told.ts';

/** What was bought or built in: its name, its number and how much of it. */

export interface Good {
  item: Item;
  /** 'Oil filter' */
  name: string;
  /** 'Oil filter PF61', or 'Oil 5W-30 12345616, 5 qt'. */
  text: string;
  /** How many of them, 1 if the paper doesn't tell. */
  count: number;
}

/** They stand among the goods and have a price, but nobody can put them into a car. */
const NO_GOODS = says(
  'fee', 'fees', 'disposal', 'recycling', 'supplies', 'supply', 'tax', 'freight', 'shipping', 'handling', 'delivery', 'discount', 'coupon', 'savings', 'save', 'core charge', 'core return', 'core deposit', 'core exchange', 'protection plan', 'plan', 'certificate', 'labor', 'labour', 'tip for', 'driver tip', 'deposit', 'service call', 'trip charge', 'road service', 'hazard', 'hazardous', 'waste',
  'environmental', 'surcharge', 'gift card', 'donation', 'bag fee', 'paper bag', 'plastic bag', 'shopping bag', 'points', 'deal', 'promo', 'rebate', 'subtotal', 'total', 'installation', 'install', 'storage', 'hotel', 'insurance', 'deductible', 'customer', 'inspection', 'diagnosis', 'diagnostic', 'survey', 'win', 'sweepstakes', 'feedback',
);
const isFee = (text: string): boolean => NO_GOODS.test(shapeOf(text.replace(SOUNDS_LIKE, ' ')));
const NO_THING = /^\W*(?:tips?|gratuity)\W*$|^\W*[a-z]+(?: [a-z]+){0,3} (?:was|were)\b|\breset\b(?! tool)|\b(?:check engine|service engine|warning) lights?\W+(?:is )?on\b|\bflat (?:rear |front )?tires?\b|\b(?:undercoating|rust ?proofing)\b(?!.*\b(?:spray|can|aerosol|oz|gal)\b)|\b(?:alignment|rotation|rotate|balancing)\b(?!.*\b(?:kit|bolts?|cam|shims?|weights?)\b)|^\W*(?:good|better|best|option ?(?:\d|[a-c]))\t|\b(?:apple pa|google pa|visa|master ?card|amex)|^\W*(?:core(?! (?:plug|support))|cause|complaint|concern|correction|reason|note)\b|\d ?%? off\b|\boff any\b|\b\d{1,2}:\d\d\b|\b\d\d[A-Z]{3}\d\d\b|\bwash(?! ?(?:er|fluid|mitt|brush|soap|sponge|bucket|concentrate))\b|^\W*(?:(?:front|rear|all|4|four)[ -](?:wheel )?)?brakes?\W*$|\bdtc\b|\bcodes?\b\W*[pbcu]\d{4}\b|^\W*perform\b|\b(?:list|unit|net|sale) price\b|^(?!.*\bw(?:ith\b|\/)).*\bholes?\W*$|^(?!.*\b(?:gau?ge|pump|inflator|compressor|hose)\b).*\b\d{1,2} ?psi\b|\b\d{1,2} ?\/ ?32\b|\bpads?\b.*\b\d{1,2} ?mm\b/i;
/** 'Road hazard warranty' was bought, but 'Alternator, lifetime warranty' is an alternator. */
const COVER = /\b(?:extended|hazard|plan|protection|certificate|replacement)\b/i;
/** What comes behind the name of a thing and isn't about it. */
const TAIL = /(?:, up to \d.*|,? while (?:it|we|they|the)\b.*|\s*(?:[,;(-]\s*)?(?:\d[\d,]* ?-?(?:miles?|mi|months?|mo|years?|yrs?)\s)?(?:(?:limited|lifetime|treadwear|life)\s)*(?:warranty|warr?)\b.*|\s*(?:\d+ ?@.*|\bincl\.?|\bw\/? ?svc|\binstalled))$/i;

/** The number of a part, be it as short as '41-101': it has digits, and it isn't only an amount, a range like '26-50' and '50-100' or the long number under a bar code. */
const NUMBER = /^(?=[^\t]*\d)(?!\d{1,2}W-?\d\d[A-Z]?$)(?!\d{1,3}(?:\.\d+|-\d{1,2})?$)(?!\d+0-\d+0$)(?!\d{9,}$)[A-Z\d][A-Z\d./-]*(?: [A-Z\d][A-Z\d-]*){0,2}$/;
/** The number under a bar code only means something to the store. */
const BAR_CODE = /(?<![\w-])\d{9,14}(?![\w-])/g;
/** 'Engine air filter BA-1883' */
const NUMBER_INSIDE = /(?<![\w-])(?=[A-Z-]*\d)(?!\d{1,2}W-?\d\d)[A-Z]{1,5}-?\d[A-Z\d-]{2,}(?![\w-])/;
/** '1 94109-14000 WASHER, DRAIN PLUG': whoever counts a number like this has it on a shelf. */
const COUNTED = /^\d{1,3}(?:\.\d+)?\s+(?=[A-Z\d-]*\d)(?:[A-Z\d]+(?:-[A-Z\d]+)+|[A-Z\d]{6,})\s+\S/;
/** '40871-9010 - GREASE, BRAKE 1': its number, its name and how many of it. */
const COUNTED_LAST = /^(?=[A-Z-]*\d)(?:[A-Z\d]+(?:-[A-Z\d]+)+|\d{5,8}) +(?:- +)?[A-Z][A-Z ,/&.-]*[A-Z] (\d{1,3})(?=\t| *$)/;
/** '04711-T50-A90ZZ' is what a maker calls a part, also if the word beside it is 'Repl'. */
const FULL_NUMBER = /(?<![\w-])(?=[A-Z-]*\d)[A-Z\d]{4,6}-[A-Z\d]{2,4}-[A-Z\d]{2,6}(?![\w-])/;
/** Beside the labor stand the parts, but also work that has no deed in its name. */
const UNNAMED = says('set up', 'setup', 'off track', 'get ready', 'maintenance', 'tune up', 'package', 'special', 'topped', 'done', 'work', 'job', 'program', 'visit', 'coating', 'interior', 'exterior', 'electrical', 'mechanical', 'sales tax');
/** What a mechanic takes from the shelf, also by the pack: 'Shop towel 6PK', 'RTV black, 3 oz'. 'Grease' alone is a thing, 'grease the hinges' isn't. */
const SMALL = /^\W*(?:[a-z-]+ ){0,2}(?:grease|anti-?seize|(?:brake|parts|carb(?:uretor)?|contact|glass|engine) clean(?:er)?|thread ?lock(?:er)?|loctite|rtv|silicone|sealant|sealer|gasket maker|adhesive|rags?|towels?|(?:zip|cable|wire) ties?|fasteners?|clips?|screws?|bolts?|nuts?|rivets?|washers?|o-?rings?|clamps?|tape|solder|heat ?shrink|connectors?|gloves|penetrating oil|penetrant|lubricant)(?:[\s,(]+(?:[^\s,(\d]*\d[^\s,(]*|pk|packs?|ct|count|pcs?|pieces?|box|each|ea|fl|oz|ml|tube|can|bottle|roll|bag|black|clear|blue|red|white|gr[ae]y|small|medium|large))*\W*$/i;
const isSmall = (name: string): boolean => SMALL.test(name) && !/^\W*(?:re-?)?(?:torque|tighten|check|replace|install|secure)\b/i.test(name) && !mentionsDeed(name.replace(/grease/i, ''));
/** 'Service kit' and 'patch/plug combo' only sound like work, but 'set to 35 psi' and 'toe set' are some. */
const KIT = /\b(?:kit|combo|pack|(?<!\btoe )set(?! (?:to|at|on|off|up|tires?)\b))\b/i;
/** 'Windshield replaced  389.00' and 'Installed new sensor  205.00'. A rebuilt alternator is a thing. */
const DONE = /^\W*(?:we )?(?:installed|fitted|mounted|removed)\s|\b(?:replaced|repaired|changed|resealed|serviced|adjusted|cleaned|fixed|patched|plugged|painted|welded|machined|resurfaced|programmed|calibrated|diagnosed|tested|inspected|performed|completed)\b/i;
const VISCOSITY = /\b(\d{1,2})W ?-? ?(\d{2})\b/i;

const UNIT = '(?:qts?|quarts?|gal(?:lons?)?|lbs?|liters?|ltr|pts?|pints?)';
const UNITS: Readonly<Record<string, string>> = { q: 'qt', g: 'gal', l: 'lb', p: 'pt' };
const unitOf = (word: string): string => (/^l(?:iters?|tr)$/i.test(word) ? 'L' : UNITS[word[0]!.toLowerCase()]!);

/** How often it was sold: the number that makes the price of one the price of all, the one before '@' and 'ea', or one that stands alone. */
function countOf(item: Item, lines: readonly Line[], amounts: readonly Amount[]): number | undefined {
  const near = lines.slice(item.line.at, item.line.at + (item.isBelow ? 4 : 1));
  const own = amounts.filter(({ line, value }) => near.includes(line) && value > 0).map(({ value }) => value);
  const total = item.price ?? 0;
  const numbers = near.flatMap(({ digits }) => [...digits.matchAll(/(?<![\w.,/-])(\d{1,3}(?:\.\d{1,2})?)(?= *(?:\t|$|@|ea\b|x\b|qts?\b|gal\b|lbs?\b|pcs?\b| [A-Z\d-]{4,}))/gi)].map(([, number]) => Number(number)));
  const proven = numbers.find((number) => number > 0 && number !== total && own.some((price) => Math.abs(price * number - total) < 0.006 * Math.max(1, number)));
  if (proven) return proven;
  const written = near.map(({ digits }) => /(?:^|\t| )(\d{1,2}) ?(?:@|x (?=\$?\d)|ea\b)/i.exec(digits)?.[1]).find(Boolean) ?? countBelow(item.line, lines);
  const first = /^(\d{1,2}(?:\.\d)?)(?:\t| (?=[A-Z\d-]*\d[A-Z\d-]*\s))/.exec(item.line.digits.slice(0, 24))?.[1];
  const alone = item.line.digits.split('\t').slice(1).findLast((cell) => /^ *\d{1,2}(?:\.\d{1,2})? *$/.test(cell) && Number(cell) > 0 && !own.includes(Number(cell)));
  return Number(written ?? alone ?? first ?? 0) || undefined;
}

/** A number below 'QTY' says how many, also if it is written like a price: '5.00'. */
function countBelow({ at, page, cells }: Line, lines: readonly Line[]): string | undefined {
  const isCount = ({ text }: Cell) => /^\W*(?:qty|quantity|quan)\W*$/i.test(text);
  const column = lines.slice(Math.max(0, at - 30), at).findLast((line) => line.page === page && line.cells.some(isCount))?.cells.find(isCount);
  const cell = column && cells.find(({ left, right, text }) => /^ *\d{1,2}(?:\.\d{1,2})? *$/.test(text) && Number(text) > 0 && left < column.right && right > column.left);
  return cell?.text;
}

/** 'FILTER, OIL' is what catalogs say. */
const turned = (text: string): string =>
  text.replace(/^([A-Za-z/]+(?: [A-Za-z/]+)?)\.?, ?((?!set\b|pair\b|each\b|new\b|kit\b|black\b|oem\b)[A-Za-z/&-]+(?: [A-Za-z/&-]+)?)$/i, (_, thing: string, kind: string) => `${kind} ${/[a-z]/.test(thing) ? thing[0]!.toLowerCase() + thing.slice(1) : thing}`);

const LONG: readonly [RegExp, string][] = [[/\b(?:fltr|flter|filt)\b/i, 'filter'], [/\bbatt\b/i, 'battery'], [/\bbrk\b/i, 'brake'], [/\bwash fluid\b/i, 'washer fluid'], [/\b(?:assy|asy|asm)\b\.?/i, 'assembly'], [/\bfrt\b/i, 'front'], [/\bwhl\b/i, 'wheel'], [/\brr(?= (?:brake|disc|drum|axle|wiper)\b)/i, 'rear'], [/\bdrv(?= belt)/i, 'drive'], [/\bdrv\b/i, 'driver side'], [/\bpass\b/i, 'passenger side'], [/\bw\/ ?(?=[a-z])/i, 'with ']];
const LONG_OIL: readonly [RegExp, string][] = [[/\bhm\b/i, 'high mileage'], [/\bsyn\b/i, 'synthetic'], [/\bconv\b/i, 'conventional']];

/** The words of a receipt as somebody would write them down. */
function tidy(name: string): string {
  const text = sentenceOf(turned(axlesOut(name).replace(/(?<=[a-z]),(?=[a-z])/gi, ', ').replace(/^(\d{1,2}(?:\.\d+)?)[^\w.]{0,3}q(?:ts?|uarts?)\.? (?:of )?(.+)$/i, (_, much: string, what: string) => `${/[a-z]{3}/i.test(what) ? '' : 'Oil '}${what}, ${much} qt`))).replace(new RegExp(VISCOSITY, 'gi'), '$1W-$2').replace(/[,\s]+(\d{1,2}(?:\.\d+)?) ?q(?:ts?|uarts?)?$/i, ', $1 qt');
  return sentenceOf([...LONG, ...(VISCOSITY.test(text) ? LONG_OIL : [])].reduce((all, [short, long]) => all.replace(short, long), text));
}

/** '8 (S)LIFTER' and '1 CLUTCH', but not '12 VOLT BATTERY' */
const HOW_MANY = /^(\d{1,3}) ?(?:\([A-Z](?:, ?[A-Z])*\) ?-? ?(?=[A-Z])|(?=[A-ZÀ-Ý]{3})(?!(?:AMP|MIN|VOLT|INCH|YEAR|YR|MONTH|MILE|PACK|PIECE|FEET|FOOT|WATT|COUNT|GAL|LIT|POINT|WAY|PIN|SPEED|CYL|QT|QUART|PSI)S?))/;

/** A code in front of several lines says what they belong to, and isn't the number of one thing. */
const isShared = (code: string, lines: readonly Line[]): boolean => lines.filter(({ text }) => text.startsWith(code)).length > 1;

function goodOf(item: Item, lines: readonly Line[], amounts: readonly Amount[]): Good {
  const { text, main } = item;
  const many = HOW_MANY.exec(text.slice(main.from, main.to));
  const last = COUNTED_LAST.exec(text.slice(main.from, main.to))?.[1];
  const count = countOf(item, lines, amounts) ?? Number(many?.[1] ?? last ?? 1);
  let name = firstSentence(text.slice(main.from, main.to).split('\t')[0]!.replace(BAR_CODE, ' ').replace(/ {2,}/g, ' ').trim()).replace(/^N\/C (?=\S)/i, '');
  name = many ? name.slice(many[0].length) : name.replace(/^(?:\d{1,3} (?:of|x)\b:? ?|\d{1,3}(?:\.\d+)? (?!QT|QUART)(?=[A-Z\d-]*[A-Z\d]{3})|[•*·-] ?)/, '');
  // 'FILTER 1.640' has the group of the maker behind its name.
  name = (last ? name.replace(/\s\d{1,3}$/, '') : name).replace(/[\s,;-]*\bpart ?(?:#|no\b\.?|number\b)\s*:?\s*(?=[A-Z\d])/i, ' ').replace(/(?<=[A-Z]{3}) \d{1,2}\.\d{3}$/, '');
  name = ((isFee(name) && aheadOf(name, isFee)) || name).replace(TAIL, '').replace(TAIL, '').replace(/ x ?\d{1,3}$/i, '').replace(/[\s,;:-]+$/, '') || name;
  // '15400-PLM-A02 FILTER, OIL' stands in one column.
  const ahead = /^(?!\d{1,2}W-)((?=\S*\d)[A-Z\d]+(?:-[A-Z\d]+)+|\d{5,8}) (?:- )?(?=[A-Z]{2}[A-Z\d]|[A-Z]-[A-Z]{2}|\d{1,2}W)/.exec(name)?.[1];
  if (ahead) name = name.slice(ahead.length).replace(/^[\s-]+/, '');
  // 'Gear oil 75W-140, qt', or '5' in one column and 'qts 5W30' in the next
  const unit = new RegExp(`[, ]+(?:per |by the )?(${UNIT})\\.?$`, 'i').exec(name) ?? new RegExp(`^(${UNIT})\\.? (?:of )?(?=\\S)`, 'i').exec(name);
  const isMeasured = unit !== null && !/(?<!\d{1,2}W ?-? ?\d)\d$/i.test(name.slice(0, unit.index));
  if (isMeasured) name = unit.index > 0 ? name.slice(0, unit.index).replace(/[\s-]+$/, '') : name.slice(unit[0].length);
  if (/^\d{1,2}W ?-? ?\d\d$/i.test(name)) name = `Oil ${name}`;
  const beside = text.split('\t').map((cell) => cell.trim()).find((cell, index) => cell !== name && NUMBER.test(cell) && !isPrivate(cell) && !name.includes(cell) && !cell.includes(name) && !(index === 0 && isShared(cell, lines)));
  const number = ahead ?? beside;
  const much = isMeasured ? `, ${count} ${unitOf(unit[1]!)}` : count > 1 ? `, ${count}` : '';
  name = tidy(name);
  return { item, count, name, text: `${name}${number ? ` ${number}` : ''}${much}` };
}

interface Bought {
  items: readonly Item[];
  told: readonly Told[];
  zones: ReadonlyMap<Item, Zone>;
  lines: readonly Line[];
  amounts: readonly Amount[];
  /** Everything a store sells is a good. On the bill of a workshop it needs to stand among the parts, or to have a number and no work in it. */
  isStore: boolean;
  /** A store that has also worked on the car: 'Wiper blades  24.99, installed free'. */
  isFitted: boolean;
}

/** What nobody would call anything but a thing for a car, with some of those who only make such things. */
const THING = says('filter', 'filters', 'towel', 'towels', 'refrigerant', 'freon', 'r134a', 'r 134a', 'r1234yf', 'bosch', 'denso', 'duralast', 'dorman', 'dayco', 'moog', 'kyb', 'timken', 'akebono', 'raybestos', 'brembo');
/** 'Rear struts are new' is no name. */
const isSentence = ({ text, main }: Item): boolean => /\b(?:you|your|we|they|them|are|was|were|has|have)\b/i.test(text.slice(main.from, main.to).replace(TAIL, ''));

function isThing(item: Item): boolean {
  const { text, main } = item;
  if (isSentence(item)) return false;
  return isForCar(text) || THING.test(shapeOf(text)) || partOf(text) !== undefined || isSmall(text.slice(main.from, main.to)) || [KIT, COUNTED, COUNTED_LAST, FULL_NUMBER, /(?<![\w-])\d{8}(?![\w-])/].some((rule) => rule.test(text));
}

/** How many lines can be between two things of a list. */
const NEAR = 4;

/** On a crooked photo a price can stand beside anything, also beside a name. But nobody writes one between the things on a bill and their sum. */
function thingsIn(items: readonly Item[], amounts: readonly Amount[]): Set<Item> {
  const sum = amounts.findLast(({ kind }) => kind === 'before tax' || kind === 'total' || kind === 'balance')?.line.at ?? -1;
  const things = new Set<Item>();
  let last: Line | undefined;
  for (const item of items) {
    const { line, price, isCharged, isRule, text } = item;
    if (isRule || price === undefined) continue;
    if (isThing(item) || (isCharged === true && last?.page === line.page && line.at - last.at < NEAR && line.at < sum && isClear(item) && !isSentence(item))) things.add(item);
    last = things.has(item) || mentionsDeed(text) ? item.parts.at(-1)!.place.line : undefined;
  }
  return things;
}

export function goodsIn({ items, told, zones, lines, amounts, isStore, isFitted }: Bought): Good[] {
  const charged = new Set(told.filter(({ is }) => is === 'did').map(({ item }) => item));
  const hasNumber = (text: string) => text.split('\t').some((cell) => NUMBER.test(cell.trim())) || NUMBER_INSIDE.test(text);
  const isMany = (item: Item) => countOf(item, lines, amounts) !== undefined;
  const hasLabor = amounts.some(({ label, value }) => value > 0 && LABOR.test(shapeOf(label)));
  const things = thingsIn(items, amounts);
  const isGood = (item: Item): boolean => {
    const { text, price } = item;
    if (item.isRule || item.isSum || item.isCharged === false || price === undefined || price < 0 || !charged.has(item) || (isFee(text) && !aheadOf(text, isFee)) || HOURS.test(text) || NO_THING.test(text) || NO_THING.test(text.slice(item.main.from, item.main.to)) || NOTE_OF.test(text)) return false;
    if (/\bwarranty\b/i.test(text) && (COVER.test(text) || !namesPart(text))) return false;
    // What it costs to get rid of the old oil.
    if (/^\W*(?:waste |used )?oil\W*$/i.test(text) && price > 0 && price < 3) return false;
    // In print, the total can prove that somebody has paid for these words.
    if ((item.isCharged !== true || item.line.isPhoto) && !things.has(item)) return false;
    if (isStore || COUNTED.test(text) || (COUNTED_LAST.test(text) && price > 0) || (FULL_NUMBER.test(text) && (price > 0 || isMany(item)))) return true;
    const zone = zones.get(item);
    if (isStart(item) || zone === 'checks' || zone === 'money') return false;
    if (zone === 'parts') return true;
    // The code of a job isn't the number of a part.
    if (item.isJob && !hasNumber(text.slice(item.main.from))) return false;
    const isInstalled = /\binstalled\W*$/i.test(text) && /\d/.test(text);
    const own = isInstalled ? text.replace(/\binstalled\W*$/i, '') : firstSentence(text).replace(TAIL, '');
    if (isSmall(own) && price > 0 && price < 40) return true;
    if ((mentionsDeed(own) || DONE.test(own) || isDoneTo(own)) && !KIT.test(own)) return false;
    // Whoever has a line for the labor sells everything else without a word about work as a part.
    if (isFitted || (item.isCharged && hasLabor && zone !== 'work' && !/%/.test(text) && !UNNAMED.test(shapeOf(own)) && !STRONG.test(shapeOf(own)))) return true;
    return hasNumber(text) || FILTER.test(text) || ((namesPart(text) || partOf(text) !== undefined || KIT.test(text)) && (zone !== 'work' || isMany(item)));
  };
  const isMixed = isStore && hasFood(items);
  const found = items.filter((item) => isGood(item) && (!isMixed || (isForCar(item.text) && !hasFood([item]))));
  const bought = new Set(found);
  // If nobody was paid for working, the names of the parts stand for the work: 'Front struts  640.00'.
  const goods = isStore || isFitted || isLaborPaid(items, bought, amounts) ? found : found.filter((item) => hasNumber(item.text) || isMany(item) || COUNTED.test(item.text) || isSmall(item.text) || zones.get(item) === 'parts');
  // A name in two lines has its price below both of them.
  const last = (item: Item) => item.parts.at(-1)!.place.line.at;
  return goods.flatMap((item, index): Good[] => {
    const before = goods[index - 1];
    if (item.isBelow && before?.isBelow && before.price === item.price && item.line.at === last(before) + 1) return [];
    return [goodOf(item, lines, amounts)];
  });
}

/** What was booked by mistake stands there once more with a minus. */
export function withoutReturned(goods: readonly Good[], items: readonly Item[]): Good[] {
  const left = [...goods];
  for (const { text, price = 0 } of items) {
    const at = price < 0 ? left.findIndex(({ item }) => item.text === text && item.price === -price) : -1;
    if (at >= 0) left.splice(at, 1);
  }
  return left;
}

const LABOR = says('labor', 'labour', 'labor total', 'total labor');

/** Whether somebody was paid for working on the car, and not only for the parts. */
export const isLaborPaid = (items: readonly Item[], bought: ReadonlySet<Item>, amounts: readonly Amount[]): boolean =>
  amounts.some(({ label, value }) => value > 0 && LABOR.test(shapeOf(label))) || items.some((item) => (item.price ?? 0) > 0 && !bought.has(item) && mentionsDeed(item.text));

export const partsOf = (goods: readonly Good[], told: readonly Told[]): Said<string>[] =>
  [...goods.map(({ item, text }) => ({ value: text, from: piecesOf(item), sure: isClear(item) })), ...oilWithin(told, goods)];

const KINDS: readonly [RegExp, string][] = [
  [/\bhigh[ -]?mileage\b|\bHM\b/i, 'high mileage'], [/\bfull(?:y)?[ -]syn(?:thetic)?\b/i, 'full synthetic'], [/\bsyn(?:thetic)?[ -]?blend\b/i, 'synthetic blend'], [/\bsyn(?:thetic)?\b(?![ -]?blend)/i, 'synthetic'], [/\bconv(?:entional)?\b/i, 'conventional'],
];
const QUARTS = /(up to )?(?<![\w.])(\d{1,2}(?:\.\d{1,2})?) ?q(?:ts?|uarts?)\b/i;
const FILTER = /(?<!(?:air|cabin|fuel|pollen|trans)\s)\b(?:oil )?filter\s+(?:#\s?)?((?=[A-Z-]*\d)[A-Z\d][A-Z\d-]{2,})\b/i;
/** '26300-35505 oil filter' */
const NUMBER_FILTER = /(?<![\w-])((?=[A-Z-]*\d)[A-Z\d][A-Z\d-]{3,})\s+(?:engine )?oil filter\b/i;

/** Who only sells the whole service writes the oil into its name: 'Oil Change - High Mileage 5W-30 (up to 5 qts)'. */
function oilWithin(told: readonly Told[], goods: readonly Good[]): Said<string>[] {
  const changes = told.filter(({ is, text }) => is === 'did' && mentionsIn(text).some(({ job }) => job === 'oil'));
  const first = changes.find(({ text }) => VISCOSITY.test(text)) ?? changes[0];
  if (!first || goods.some(({ text }) => VISCOSITY.test(text))) return [];
  const at = told.indexOf(first);
  const near = [first, ...told.slice(Math.max(0, at - 2), at + 5).filter((one) => one !== first).filter(({ is, item, zone }) => (is === 'did' || is === 'named') && item.price === undefined && zone !== 'advice' && item.line.page === first.item.line.page)];
  const said = (value: string, from: readonly Told[]): Said<string> => ({
    value, from: from.flatMap(({ item, from: begin, to }) => piecesOf(item, begin, to)), sure: from.every(({ item, from: begin, to }) => legibilityOf(item, begin, to) > 0.7),
  });
  // 'Full synthetic oil change', and below it '5W-20  8.8 qts'
  const named = near.find(({ text }) => VISCOSITY.test(text));
  if (!named) return [];
  const quarts = near.find(({ text }) => QUARTS.test(text));
  const [, upTo, much] = QUARTS.exec(quarts?.text ?? '') ?? [];
  const [, thin, thick] = VISCOSITY.exec(named.text)!;
  const kinds = KINDS.filter(([rule]) => rule.test(`${first.text} ${named.text}`)).map(([, kind]) => kind).filter((kind, _, all) => kind !== 'synthetic' || !all.includes('full synthetic'));
  const grade = `${thin}W-${thick}`;
  const oil = said(sentenceOf(`${kinds.length > 0 ? `${kinds.join(' ')} ${grade}` : `${grade} oil`}${much ? `, ${upTo ? 'up to ' : ''}${Number(much)} qt` : ''}`), [...new Set([first, named, ...(quarts ? [quarts] : [])])]);
  const filter = goods.some(({ text }) => /\bfilter\b/i.test(text) && mentionsIn(text).some(({ job }) => job === 'oil')) ? undefined : near.find(({ text }) => FILTER.test(text) || NUMBER_FILTER.test(text));
  return [oil, ...(filter ? [said(`Oil filter ${(FILTER.exec(filter.text) ?? NUMBER_FILTER.exec(filter.text))![1]}`, [filter])] : [])];
}

/** So many quarts are for a change. Less of it only tops up what is in the car. */
const ENOUGH: Partial<Record<JobId, number>> = { oil: 3.5, coolant: 7, 'hybrid-coolant': 3, 'transmission-fluid': 3, 'axle-fluid': 1.9, 'brake-fluid': 0.9, 'steering-fluid': 0.9 };
const SIZES: readonly [RegExp, number][] = [[/^g/i, 4], [/^q/i, 1], [/^oz/i, 1 / 32], [/^ml/i, 1 / 946], [/^p/i, 0.5], [/^l/i, 1.06]];
/** Oil that is sold by the quart isn't an oil change yet. */
const OTHER_OIL = says('filter', 'gear', 'transmission', 'fork', 'chain', 'bar');
const WHOLE_CHANGE = says('filter', 'fltr', 'change', 'flter');

/** How many quarts it is all in all, or nothing if the paper doesn't tell. */
function quartsOf({ item, count }: Good): number | undefined {
  const found = /(?:(?<![\w.])(\d+(?:[.,]\d+)?) ?)?\b(?<unit>gal(?:lons?)?|q(?:ts?|uarts?)?|oz|ml|l(?:iters?|tr)?|pts?|pints?)\b/i.exec(item.text.replace(/\d+w-?\d+/gi, ' ').replace(/(\d)([a-z])/gi, '$1 $2'));
  if (!found?.groups?.unit) return undefined;
  const size = SIZES.find(([rule]) => rule.test(found.groups!.unit!))![1];
  return size * Number((found[1] ?? '1').replace(',', '.')) * count;
}

/** What somebody wants to do who has bought these. Rather nothing than something wrong. */
export function meantBy(goods: readonly Good[]): JobId[] {
  const much = new Map<JobId, number>();
  const jobs = new Set<JobId>();
  for (const good of goods) {
    const { text } = good.item;
    const shape = shapeOf(text);
    const quarts = quartsOf(good);
    // Winter tires that were bought are new ones.
    const named = new Set(mentionsIn(text.replace(/\t/g, ' ')).filter(({ isVague }) => !isVague).map(({ job, how }) => (job === 'tire-swap' && how !== 'swap' ? 'new-tires' : job)));
    if (named.size === 0 && areTires(good.item)) named.add('new-tires');
    if (VISCOSITY.test(text) && named.size === 0 && quarts !== undefined && !OTHER_OIL.test(shape) && !mentionsDeed(text)) named.add('oil');
    for (const job of named) {
      const enough = ENOUGH[job];
      if (enough === undefined || (job === 'oil' && WHOLE_CHANGE.test(shape))) jobs.add(job);
      else if (quarts !== undefined) much.set(job, (much.get(job) ?? 0) + quarts);
    }
  }
  for (const [job, quarts] of much) if (quarts >= ENOUGH[job]!) jobs.add(job);
  const side = jobs.has('front-pads') || jobs.has('rear-pads') ? undefined : sideOf(goods.map(({ item }) => item.text));
  return side ? [...jobs, side] : [...jobs];
}

const [PADS, BRAKES] = [/\b(?:brake|brk|disc|ceramic|metallic)\b.*\bpads?\b|\bpads?\b.*\b(?:brake|brk)\b/i, /\b(?:brakes?|brk|rotors?|pads?|calipers?)\b/i];

/** 'Ceramic brake pads' and 'Brake rotor, front' are for the same wheels. */
export function sideOf(texts: readonly string[]): JobId | undefined {
  if (!texts.some((text) => PADS.test(text))) return undefined;
  const sides = new Set(texts.filter((text) => BRAKES.test(text)).flatMap((text) => [...text.matchAll(/\b(f)(?:ront|rt)\b|\b(?:rear|rr)\b/gi)].map(([, front]): JobId => (front ? 'front-pads' : 'rear-pads'))));
  return sides.size === 1 ? [...sides][0] : undefined;
}
