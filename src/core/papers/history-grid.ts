import { nameFrom, readName } from '../name.ts';
import { isRemark } from './history-beside.ts';
import { dayAt, hasYear, isGarbledDay, TOTAL, type Block, type Section, type Spot } from './history-blocks.ts';
import { bitsOf, columnAt, headingsIn, isWords, type Bit, type Column } from './history-heads.ts';
import { isAddress, isMoney, isName, isOwner, isReporter, isShopName, standIn, withoutTown } from './history-words.ts';
import type { About } from './paper.ts';
import { dayOf } from './table-days.ts';
import { groupBy } from './table-groups.ts';
import { headOf, type Field } from './table-heads.ts';
import { calledIn, carIn, withoutTrim } from './table-cars.ts';
import { amountOf } from './table-numbers.ts';
import { namesThing } from './table-title.ts';
import { isWork, workIn } from './table-work.ts';
import { carOn } from './visit-car.ts';
import { CLEAR, clearness, LEGIBLE, legibility, linesOf, says, type Line } from './visit-lines.ts';
import { shopOf } from './visit-shop.ts';
import { nameOf, sentenceOf } from './visit-text.ts';

/** Puts a printed history into the lines of a spreadsheet, one for each visit, so that both are read the same way. */

export interface Grid {
  cells: string[][];
  /** For each of these lines: the line of the paper it begins with, the fields that were hard to read there, and the car above it. */
  from: { at: number; unsure: string[]; car: string | undefined }[];
  /** Lines of the paper that say something about the car, but belong to no visit. */
  left: number[];
}

/** One visit: what stands in its columns, by their headings. */
type Visit = Map<string, Bit>;

export function gridOf(sections: readonly Section[], lines: readonly Line[], about: About): Grid {
  const grid: Grid = { cells: [], from: [], left: [] };
  let [car, from]: [Car | undefined, number] = [undefined, 0];
  const add = (cells: string[], at: number, unsure: string[] = []) => {
    grid.cells.push(cells);
    grid.from.push({ at, unsure, car: car && nameFrom(car) });
  };
  const shop = shopAbove(sections, lines, about);
  const blurred = blurredIn(lines);
  for (const { columns, borders, blocks: all, others, wishes } of sections) {
    const blocks = withoutSum(all);
    if (blocks.length === 0) continue;
    // What looks like a visit above the first day can also be about the car.
    const begin = (blocks.find(({ day }) => day) ?? blocks[0]!).lines[0]!.at;
    const above = lines.slice(from, begin);
    const next = carAbove(above);
    // Only a model: it tells whose visits these are, but a 'Frontier' above a list can also be a phone company.
    const model = next ? undefined : modelAbove(above);
    if (model && !isSameCar(car, model)) car = model;
    if (next && !isSameCar(car, next)) {
      car = next;
      const year = blocks.some(({ day }) => day && !hasYear(day)) ? yearOnTop(above) : undefined;
      // As a title, it also says that the list is about a car.
      add(year ? [nameFrom({ ...next, year: undefined }), year] : [nameFrom(next)], begin);
    }
    const visits = columns.length > 0 ? visitsInTable(columns, borders, blocks) : visitsOnCards(blocks);
    const isShifted = columns.length === 0 && isAmountAlone(lines[begin - 1]);
    const heads = [...new Set(visits.flatMap((visit) => [...visit.keys()]))];
    const own = shop && !heads.some((head) => headOf(head).means[0] === 'shop') ? [...heads, 'Shop'] : heads;
    const fields = new Map(own.map((head) => [head, headOf(head).means[0]]));
    const standOf = (visit: Visit | undefined) => heads.flatMap((head) => (fields.get(head) === 'odometer' ? (visit?.get(head)?.text.replace(/\D/g, '') || []) : []))[0];
    // Among the lines of an invoice, a name can be that of another company: 'SUBLET Tow, Hollow Bend Towing'
    const doubtful = !own.some((head) => fields.get(head) === 'shop') && blocks.some((block) => block.lines.some(isItem)) ? ['Shop'] : [];
    const title = [...fields.values()].includes('what') ? undefined : above.flatMap(({ cells }) => cells).find(({ text }) => isTitle(text));
    if (title) add([title.text], begin);
    add(own, begin);
    let before: Visit | undefined;
    visits.forEach((visit, index) => {
      const { day, lines: [first] } = blocks[index]!;
      // Somebody has to look up a day that nobody could read, unless the line is still about the visit before.
      const isDayless = !day && first!.isPhoto;
      const isSame = standOf(visit) !== undefined && standOf(visit) === standOf(before);
      const lost = heads.filter((head) => (NUMBERS.includes(fields.get(head)) && (visit.get(head)?.sure ?? 1) < LEGIBLE) || (isDayless && fields.get(head) === 'day'));
      if (blurred.has(first!.page) || (day ? clearness(day) < LEGIBLE : isDayless && !isSame) || lost.some((head) => fields.get(head) === 'volume')) {
        grid.left.push(first!.at);
        return;
      }
      before = visit;
      const cells = own.map((head) => (lost.includes(head) ? '' : visit.get(head)?.text ?? (head === 'Shop' && shop ? shop : '')));
      const unsure = heads.filter((head) => (visit.get(head)?.sure ?? 1) < (isWords(visit.get(head)?.text ?? '') ? READABLE : CLEAR) || (isShifted && fields.get(head) === 'cost') || (isDayless && fields.get(head) === 'day' && visit.get(head)?.text));
      add(cells, first!.at, [...unsure, ...doubtful]);
    });
    for (const { at, cells } of wishesFrom(wishes)) add(planIn(cells, fields) ?? [cells.join(' ')], at);
    for (const line of others) if ((line.text.match(MEASURED) ?? []).length > 1 || isRemark(line) || isVisitLike(line)) grid.left.push(line.at);
    from = blocks.at(-1)!.lines.at(-1)!.at + 1;
  }
  return grid;
}

/** 'Dodge Ram' and at the end of the same line '2025': the year of the page, if its days have none. */
const yearOnTop = (lines: readonly Line[]): string | undefined =>
  lines.flatMap(({ cells }) => (cells.length > 1 ? cells.slice(-1) : [])).find(({ text }) => /^(?:19|20)\d\d$/.test(text))?.text;

/** 'Tire rotation record' says what was done if the visits don't. */
const isTitle = (text: string): boolean => /\b(?:records?|log|history|list|card|tracker)\b/i.test(text) && workIn(text).jobs.length === 1;

/** On a photo, a table with a single visit can have lost its only day. */
const isVisitLike = ({ cells, isPhoto }: Line): boolean => isPhoto && cells.length > 2 && cells.some(({ text }) => isGarbledDay(text));

/** 'Tires: 235/65R17, 30 psi' has two. What is printed below every list has none. */
const MEASURED = /\d ?(?:mi|miles|kms?|psi|qts?|quarts?|gal|gallons|lb|ft|nm|volts?|mm)\b|\b\d{3}\/\d{2}r?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{1,2}w-?\d{2}\b/gi;

/** The same for words, which still say what they say if a letter of them is wrong. */
export const READABLE = 0.5;
const NUMBERS: readonly (Field | undefined)[] = ['odometer', 'cost', 'volume', 'price'];

/** Pages on which hardly anything could be read. Their lines are mixed up as well, so nothing is taken from them. */
export function blurredIn(lines: readonly Line[]): Set<number> {
  const pages = groupBy(lines.flatMap(({ page, pieces }) => pieces.map(({ sure = 1 }) => ({ page, sure }))), ({ page }) => page);
  return new Set([...pages].filter(([, pieces]) => pieces.map(({ sure }) => sure).sort((a, b) => a - b)[Math.floor(pieces.length / 2)]! < 0.85).map(([page]) => page));
}

/** On a tilted photo, amounts far to the right can look as if they stood one line higher. Then one of them is left over above the first visit. */
const isAmountAlone = (line: Line | undefined): boolean => line?.cells.length === 1 && isMoney(line.text);

const amountsIn = (lines: readonly Line[]): number[] => lines.flatMap(({ cells }) => cells.flatMap(({ text }) => (isMoney(text) ? (amountOf(text)?.value ?? []) : [])));

/** What all visits cost together stands right below the last one, as if it were a part of it. */
function withoutSum(blocks: readonly Block[]): readonly Block[] {
  const most = Math.max(0, ...blocks.flatMap(({ lines }) => amountsIn(lines.slice(0, 1))));
  const isSum = (line: Line) => TOTAL.test(line.text) || (!/\p{L}{2}/u.test(line.text) && most > 0 && amountsIn([line]).some((amount) => amount > most));
  const sumAt = ({ lines }: Block) => lines.findIndex((line, index) => index > 0 && isSum(line));
  const last = blocks.at(-1);
  if (!last || sumAt(last) < 0 || blocks.slice(0, -1).some((block) => sumAt(block) >= 0)) return blocks;
  const own = last.lines.slice(0, sumAt(last));
  const [amounts, sums] = [amountsIn(own), amountsIn(last.lines.slice(own.length))];
  const isOwn = amounts.length > 1 && sums.some((sum) => Math.abs(sum - amounts.reduce((all, one) => all + one, 0)) < 0.01);
  return isOwn ? blocks : [...blocks.slice(0, -1), { ...last, lines: own }];
}

type Car = NonNullable<ReturnType<typeof carOn>>;

function carAbove(lines: readonly Line[]): Car | undefined {
  // 'Durango Auto' is a shop, and 'Tahoe City, CA' a town.
  const isPlace = ({ year, from }: Car) => !year && lines.some(({ cells, pieces }) => cells.some(({ text, left, right }) =>
    (isShopName(text) || isAddress(text)) && from.some((piece) => pieces.some(({ x, y, width }) => x === piece.x && y === piece.y && x + width / 2 > left && x + width / 2 < right))));
  const car = carOn(lines.map((line, at) => ({ ...line, at })));
  if (car?.model && !isPlace(car)) return car;
  const name = namesIn(lines).map(carIn).find(Boolean);
  const { year, make, model } = readName(withoutTrim(name ?? ''));
  return make ? { ...(year && { year }), make, model, from: [] } : undefined;
}

/** 'Civic log book' */
function modelAbove(lines: readonly Line[]): Car | undefined {
  const called = namesIn(lines).map(calledIn).find((one) => one?.is === 'car');
  return called && { model: called.name, from: [] };
}

const namesIn = (lines: readonly Line[]): string[] => lines.flatMap(({ cells }) => cells.map(({ text }) => text)).filter((text) => !isShopName(text) && !isAddress(text));

const isSameCar = (one: Car | undefined, other: Car): boolean =>
  !!one && one.model === other.model && (one.year === other.year || !one.year || !other.year || other.from.some(({ sure = 1 }) => sure < CLEAR));

/** Whose list it is, if a shop has printed it. An app or an owner has a name on top as well. */
function shopAbove(sections: readonly Section[], lines: readonly Line[], about: About): string | undefined {
  const blocks = sections.flatMap((section) => section.blocks);
  const above = lines.slice(0, blocks[0]?.lines[0]?.at ?? 0).filter((line) => !headingsIn(line));
  const thanks = lines.slice((blocks.at(-1)?.lines.at(-1)?.at ?? 0) + 1).filter(({ text }) => /\bthank/i.test(text));
  const isNumbered = sections.some(({ columns }) => columns.some(({ text }) => NUMBERED.test(text))) || blocks.filter(({ lines: own }) => own[0]!.cells.some(({ text }) => NUMBERED.test(text))).length * 2 > blocks.length;
  // Neither an app nor an owner puts an address on top of a list.
  const [letterhead] = above.flatMap(({ cells }, index) => cells.flatMap(({ text }) => {
    const [name = '', ...rest] = text.split(/, | [•·|] /);
    return isShopName(name) && [rest.join(', '), ...cells.map((cell) => cell.text).filter((other) => other !== text), above[index + 1]?.text ?? ''].some(isAddress) ? [nameOf(name)] : [];
  }));
  return letterhead ?? (isNumbered || above.some(({ shape }) => SHOPS.test(shape)) ? shopOf(withoutTitles([...above, ...thanks]), about)?.value : undefined);
}

const TITLE = /^\W*(?:(?:customer|vehicle|car|auto|service|maintenance|repair|work|order|visit|full|complete|my|your|our|past|previous) )*(?:histor(?:y|ies)|records?|log|report|summary|statement|inquiry|overview)(?: (?:histor(?:y|ies)|records?|log|report|summary|inquiry|overview))*\W*$/i;

/** 'SERVICE HISTORY' stands next to the name of the shop, in letters that are as large. */
const withoutTitles = (lines: readonly Line[]): Line[] => linesOf(lines.flatMap(({ page, cells, pieces }) => {
  const own = cells.filter(({ text }) => !TITLE.test(text));
  return own.length === 0 ? [] : [{ page, text: own.map(({ text }) => text).join('\t'), pieces: pieces.filter(({ x, width }) => own.some(({ left, right }) => x + width / 2 > left && x + width / 2 < right)) }];
}));

const SHOPS = says('repair order history', 'repair orders', 'invoice', 'invoices', 'customer', 'customer history', 'work order', 'work orders', 'ro history', 'your service history', 'our records');
const NUMBERED = /^\W*(?:r[./]?o\.?|repair order|invoice|inv|work order|w[./]?o\.?|ticket)\b/i;

interface Wish {
  at: number;
  cells: string[];
}

/** What is still to do, below its heading. A long wish can take two lines. */
function wishesFrom([heading, ...lines]: readonly Line[]): Wish[] {
  if (!heading) return [];
  const wishes: Wish[] = [];
  const wide = Math.max(60, ...lines.map(({ text }) => text.length));
  for (const { at, text, cells } of lines) {
    const last = wishes.at(-1);
    if (last && isCut(last.cells.join(' '), text, wide)) last.cells.push(text);
    else wishes.push({ at, cells: cells.map((cell) => cell.text) });
  }
  return [{ at: heading.at, cells: [heading.cells[0]!.text] }, ...wishes];
}

/** 'due at 97,000 mi' and 'by May 2027' */
const DUE = /^(?:(?:due|at|by|before|on|around|about)\b:? *)+/i;

/** A plan with a day, a mileage or a price, in the columns that the visits have. `null` if there are none for it. */
function planIn(cells: readonly string[], fields: ReadonlyMap<string, Field | undefined>): string[] | null {
  const plan = new Map<Field, string>();
  for (const cell of cells) {
    const bare = cell.replace(DUE, '');
    const text = dayOf(bare) || standIn(bare) ? bare : cell;
    const field = dayOf(text) ? 'day' : standIn(text) ? 'odometer' : isMoney(text) ? 'cost' : 'what';
    if (plan.has(field) && field !== 'what') return null;
    plan.set(field, [plan.get(field), standIn(text) ?? text].filter(Boolean).join(' '));
  }
  const all = [...fields.values()];
  if (plan.size < 2 || !plan.has('what') || [...plan.keys()].some((field) => !all.includes(field))) return null;
  return all.map((field, index) => (field && all.indexOf(field) === index && plan.get(field)) || '');
}

/* Tables */

function visitsInTable(columns: readonly Column[], borders: readonly number[], blocks: readonly Block[]): Visit[] {
  const read = blocks.map(({ lines }) => lines.map((line) => ({ line, bits: bitsOf(line, borders) })));
  const used = columns.map((column, index) => isUseful(column, read.flatMap((lines) => lines.map(({ bits }) => bits[index]!.text)).filter(Boolean)));
  const at = (field: Column['field']) => columns.findIndex((column) => column.field === field);
  const wide = columns.map((_, index) => Math.max(...read.flat().map(({ bits }) => bits[index]!.text.length)));
  return read.map((lines, number) => {
    const visit: Visit = new Map();
    const parts: Bit[] = [];
    const isTotal = lines.map(({ line }, index) => index > 0 && TOTAL.test(line.text));
    const told = lines.filter((_, index) => !isTotal[index]);
    columns.forEach(({ text, field }, index) => {
      if (!used[index]) return;
      const bits = told.map((line) => ({ ...line.bits[index]!, kind: line.bits.find((bit) => KIND.test(bit.text))?.text }));
      const filled = bits.filter((bit) => bit.text);
      if (index === at('cost')) visit.set(text, costOf(filled, lines.filter((_, line) => isTotal[line]).flatMap(({ bits: all }) => all.findLast((bit) => isMoney(bit.text)) ?? [])));
      else if (field === 'shop' || field === 'station') visit.set(text, shopFrom(filled));
      else if (field === 'detail') visit.set(text, { text: filled.map((bit) => bit.text).join(' '), sure: 1 });
      else if (field === undefined ? filled.some((bit) => isWords(bit.text)) : ['what', 'notes', 'kind', 'parts'].includes(field)) {
        parts.push(...filled.filter(isPart));
        visit.set(text, itemsFrom(filled.filter((bit) => !isPart(bit)), wide[index]!));
      } else visit.set(text, filled[0] ?? { text: '', sure: 1 });
      const { day } = blocks[number]!;
      if (day && filled[0] && columnAt(borders, (day.left + day.right) / 2) === index) visit.set(text, { ...filled[0], text: inFull(filled[0].text, day) });
    });
    if (parts.length > 0) visit.set('Parts', partsFrom(parts));
    return visit;
  });
}

const CODE = /^[A-Z\d*#./-]{1,8}(?: [A-Z\d*#./-]{1,6})?$/;
/** 'Tread (32nds)' above '11', and 'Result' above 'PASS' */
const MEASURE = /\b(?:tread|depth|psi|pressure|mm|32nds?|volts?|qts?|quarts?|results?)\b/i;
/** A company with many cars has a number of its own for each order. */
const PURCHASE = /^\W*(?:p[./]?o\.?|purchase order)\W*(?:#|no\.?|number)?\W*$/i;
/** Shops number everything. Of all that, only the number of the invoice or of the order helps to find a paper again. */
function isUseful({ text, field }: Column, cells: readonly string[]): boolean {
  const share = (is: (cell: string) => boolean) => cells.filter(is).length / cells.length;
  if (cells.length === 0 || share((cell) => KIND.test(cell)) > 0.5) return false;
  if (field === undefined && (share(isMoney) > 0.3 || namesThing(text) || MEASURE.test(text) || PURCHASE.test(text))) return true;
  if (field === undefined || field === 'by' || field === 'kind' || field === 'status' || field === 'shop') {
    return share((cell) => /^\W*\w{1,2}\W*$/.test(cell) && !isOwner(cell)) < 0.5 && (share((cell) => CODE.test(cell) && !isOwner(cell)) < 0.7 || share((cell) => /\d/.test(cell)) < 0.1 && field !== undefined);
  }
  return field !== 'detail' || NUMBERED.test(text) || PURCHASE.test(text) || MEASURE.test(text) || share((cell) => CODE.test(cell)) < 0.7;
}

/* Lists without headings */

const LABEL = /^([A-Za-z][A-Za-z #./&]{0,22}?) ?[:#] ?(\S.*)$/;
/** 'Invoice 118-20441' */
const NUMBER_OF = /^((?:invoice|inv|repair order|r[./]?o|work order|w[./]?o|ticket|receipt|order)(?: (?:no|number))?)\.? (?=\S*\d\S*$)(\S+)$/i;
/** 'Opened 03/02/24' */
const ON = /^([A-Za-z][A-Za-z ]{1,20}?) (?=\S*\d)([A-Za-z]{0,9}\.? ?[\d/., -]{4,12})$/;
/** 'Total $186.20' */
const PAID = /^([A-Za-z][A-Za-z .]{2,20}?)[ :=]*(\p{Sc} ?[\d,]+(?:\.\d\d)?|[\d,]+\.\d\d)$/u;
const TIME = /^\W*\d{1,2}:\d\d(?::\d\d)?(?: ?[ap]\.?m\.?)?\W*$/i;
/** What an app has around its list says nothing about a visit. */
const AROUND = /^\W*(?:visit|service|completed?|paid|closed|done|view(?: \w+)?|(?:see )?(?:more |all )?details|receipt|download|print(?:ed)?|invoice|(?:service|maintenance|repair|vehicle) (?:history|log|records?)|»|›|>)\W*$/i;

/** 'Advisor 411' */
const STAFF = /^\W*(?:(?:service )?(?:advis[eo]r|tech(?:nician)?|writer)|cashier|clerk|bay|stall|hat|tag|operator)\W*(?:#|no\.?)?\W*\d{1,6}\W*$/i;
const NO_CHARGE = /^\W*(?:free|no (?:charge|cost)|n\/c)\W*$/i;

function visitsOnCards(blocks: readonly Block[]): Visit[] {
  // Where most visits have the name of a shop, the others have one as well.
  const places = groupBy(blocks.flatMap(({ day, lines }) => lines.flatMap((line, at) => {
    const own = day?.line === line ? day : undefined;
    return partsOf(line, own).flatMap(({ text }, index) => (isShopName(text) ? [`${at - lines.findIndex((one) => one === day?.line)} ${index}`] : []));
  })), (place) => place);
  const [best] = [...places].sort((a, b) => b[1].length - a[1].length);
  const shopAt = best && best[1].length * 3 >= blocks.length ? best[0] : undefined;
  return blocks.map((block) => visitOnCard(block, shopAt));
}

function visitOnCard({ day, lines }: Block, shopAt: string | undefined): Visit {
  const visit: Visit = new Map();
  const [items, parts, amounts, totals]: [Bit[], Bit[], Bit[], Bit[]] = [[], [], [], []];
  const set = (head: string, bit: Bit) => {
    if (!visit.has(head)) visit.set(head, bit);
  };
  const dayAt = lines.findIndex((line) => line === day?.line);
  lines.forEach((line, at) => {
    const pieces = partsOf(line, at === dayAt ? day : undefined);
    const kind = pieces.find(({ text }) => KIND.test(text))?.text;
    const isTotal = TOTAL.test(line.text);
    const named = pieces.map(({ text }) => text).filter((text) => /\S \S/.test(text) && isWork(text)).join('; ');
    pieces.forEach((bit, index) => {
      const { text } = bit;
      const [, label = '', value = ''] = LABEL.exec(text) ?? NUMBER_OF.exec(text) ?? ON.exec(text) ?? PAID.exec(text) ?? [];
      const field = label ? headOf(label).means[0] : undefined;
      if ([KIND, TIME, AROUND, STAFF].some((is) => is.test(text)) || isAddress(text)) return;
      const stand = field === 'odometer' ? value : standIn(text);
      if (stand) set('Mileage', { ...bit, text: stand });
      else if (isMoney(text) || NO_CHARGE.test(text)) (isTotal ? totals : amounts).push(bit);
      else if (field === 'cost' && isMoney(value)) totals.push({ ...bit, text: value });
      else if (field && (field === 'day' ? isDay(value) : field !== 'what' && field !== 'notes')) set(/^date$/i.test(label) ? 'Other date' : label, { ...bit, text: value });
      else if (isOwner(text)) set('By', bit);
      else if (isReporter(text)) set('Source', bit);
      else if (!kind && (isShopName(text) || (shopAt === `${at - dayAt} ${index}` && isName(text)))) set('Shop', { ...bit, text: nameOf(withoutTown(text)) });
      else if (isWholeCar(text)) set('Vehicle', { ...bit, text: withoutTrim(text) });
      else if (/[A-Za-z]{2}/.test(text) && !isShortFor(text, named)) (isPart({ ...bit, kind }) ? parts : items).push(bit);
    });
  });
  const cost = costOf(amounts, totals);
  return new Map([
    ['Date', day ? { text: inFull(day.line.text.slice(day.from, day.to), day), sure: clearness(day) } : { text: '', sure: 1 }], ...visit,
    ...(items.length > 0 ? [['Description', itemsFrom(items, Infinity)] as const] : []), ...(parts.length > 0 ? [['Parts', partsFrom(parts)] as const] : []), ...(cost.text ? [['Total', cost] as const] : []),
  ]);
}

const isDay = (text: string): boolean => (({ date, pair }) => (date ?? pair) !== undefined)(dayOf(text) ?? {});
/** Shops have a short name for each of their jobs: 'BRKF' next to 'Replace front brake pads', and 'LOF' next to 'Lube, oil and filter' */
const isShortFor = (text: string, named: string): boolean =>
  named !== '' && /^[A-Z\d]{2,6}$/.test(text) && (named.toUpperCase().includes(text) || (!isWork(text) && workIn(text).jobs.every((job) => workIn(named).jobs.includes(job))));
const isWholeCar = (text: string): boolean => (({ year, make, model }) => !!year && !!make && !!model && text.length < 50)(readName(text));

/** 'Date of service: ' or 'Closed ' before the day. Every letter stays where it is, because that tells how well it was read. */
function withoutLabel(before: string): string {
  const [all = '', words = '', colon = ''] = /(?:^|\t)([^\t:]{0,24}?)(:?) ?$/.exec(before) ?? [];
  const isLabel = headOf(words).means.includes('day') || AROUND.test(words) || (colon !== '' && !isWork(words) && workIn(words).jobs.length === 0);
  return isLabel && all !== '' ? before.slice(0, before.length - all.length) + '\t'.padEnd(all.length) : before.replace(/\bon $/i, '\t  ');
}

/** What stands between its tabs and dots, and before each new label. The day is known already. */
function partsOf(line: Line, day: Block['day']): Bit[] {
  const before = day && withoutLabel(line.text.slice(0, day.from));
  const text = day ? `${before}${'\t'.padEnd(day.to - day.from)}${line.text.slice(day.to)}` : line.text;
  let from = 0;
  // 'On 3/14/2024 at 131,220 miles we changed the oil'
  return text.replace(/((?:^|\t)\s*(?:at|@) [\d,.]+ ?(?:miles|mi|kms?|k)\b,?) /i, '$1\t').split(/(\t| +[·•|–—] +|[·•|]|(?<=\S) +(?=[A-Z][A-Za-z #.]{1,20}: ))/).flatMap((part, index) => {
    const place = { line, from, to: from + part.length };
    from = place.to;
    return index % 2 === 1 || !part.trim() ? [] : [{ text: part.trim(), sure: isWords(part) ? legibility(place) : clearness(place) }];
  });
}

/* What both have in common */

/** '3/14' below the heading '2021', or '14' below 'March 2021' */
function inFull(text: string, day: Spot): string {
  const clear = text.replace(day.line.text.slice(day.from, day.to), () => dayAt(day));
  return day.isNumber ? day.value : day.year ? `${clear.replace(/\W+$/, '')}${/\d([/.-])\d/.exec(clear)?.[1] ?? ' '}${day.year}` : clear;
}

/** Whether a line of an invoice is about the work or about a part. */
const KIND = /^\W*(?:labou?r|lbr|parts?|prt|sublet|materials?)\W*$/i;
const isItem = ({ cells }: Line): boolean => cells.some(({ text }) => KIND.test(text));
const isDone = (text: string): boolean => /\b(?:topped|installed|replaced|flush(?:ed)?|changed|added|serviced|performed|recharged?)\b/i.test(text);
const isPart = ({ text, kind }: Bit & { kind?: string | undefined }): boolean => /^\W*(?:part|prt|material)/i.test(kind ?? '') && !isDone(text);
/** Lines that only say where a part of the price comes from. */
const isFee = (text: string): boolean => (text.toLowerCase().match(/[a-z]+/g) ?? []).every((word) => FEES.has(word));
const FEES = new Set('ro grand invoice shop supplies sales tax taxes discount discounts coupon coupons hazmat hazardous waste environmental disposal fee fees core charge charges returned return deposit misc miscellaneous total labor labour parts subtotal sum due paid cash card visa and'.split(' '));

/** The total, or the sum of all amounts if there is none. */
function costOf(amounts: readonly Bit[], totals: readonly Bit[]): Bit {
  const values = amounts.map(({ text }) => amountOf(text)?.value ?? 0);
  const sum = Math.round(values.reduce((all, value) => all + value, 0) * 100) / 100;
  // On a tilted photo, the total of the next visit can get in between.
  const total = totals.find(({ text }) => amountOf(text)?.value === sum) ?? totals.at(-1);
  if (total && totals.some(({ text }) => amountOf(text)?.value !== amountOf(total.text)?.value) && amountOf(total.text)?.value !== sum) return { ...total, sure: 0.7 };
  // Tax and fees make it more, but nothing makes it less unless there is a discount.
  if (total) return { text: total.text, sure: amounts.length > 1 && values.every((value) => value >= 0) && sum > (amountOf(total.text)?.value ?? 0) + 0.005 ? Math.min(0.7, total.sure) : total.sure };
  if (amounts.length < 2) return amounts[0] ?? { text: '', sure: 1 };
  if (amounts.length > 2 && Math.abs(sum - 2 * values.at(-1)!) < 0.005) return amounts.at(-1)!;
  return { text: sum.toFixed(2), sure: Math.min(0.7, ...amounts.map(({ sure }) => sure)) };
}

/** Their names can take two lines, and the address follows. */
function shopFrom(bits: readonly Bit[]): Bit {
  const end = bits.findIndex(({ text }) => isAddress(text));
  const own = end < 1 ? bits : bits.slice(0, end);
  return { text: nameOf(withoutTown([...new Set(own.map(({ text }) => text))].join(' '))), sure: Math.min(1, ...own.map(({ sure }) => sure)) };
}

/** '4040610 Battery replacement' */
const OPERATION = /^\d{5,8} +(?=[A-Za-z]{3})(?!(?:miles?|kms?|kilomet\w+|hours?)\b)/i;
const COURTESY = /^(?:courtesy|complimentary|free) (?:car )?(?:wash|vacuum)\b/i;
const BULLET = /^[\s•·*▪◦‣+–—-]+(?=\S)/;
/** Whether a text goes on in the next line, because there was no more room. */
function isCut(text: string, next: string, wide: number): boolean {
  if (BULLET.test(next)) return false;
  return /(?:[,+&/–—-]|\b(?:and|with|of|for|the|to|in|on|a|at|incl|w\/))$/i.test(text) || (/^[a-z(]/.test(next) && text.length > 0.75 * wide);
}

/** All items of a visit, with a semicolon between those that have a line of their own. */
function itemsFrom(bits: readonly Bit[], wide: number): Bit {
  const items: string[] = [];
  bits.forEach(({ text }, index) => {
    const before = bits[index - 1];
    if (before && isCut(before.text, text, wide)) items.push(`${items.pop() ?? ''} ${text}`.trim());
    else items.push(text);
  });
  const told = items.map((item) => sentenceOf(item.replace(BULLET, '').replace(OPERATION, ''))).filter((item) => item && !isFee(item) && (items.length === 1 || !COURTESY.test(item)));
  return { text: told.join('; '), sure: Math.min(1, ...bits.map(({ sure }) => sure)) };
}

function partsFrom(bits: readonly Bit[]): Bit {
  const told = bits.filter(({ text }) => !isFee(text));
  return { text: told.map(({ text }) => sentenceOf(text)).join(', '), sure: Math.min(1, ...told.map(({ sure }) => sure)) };
}
