import { jobsIn } from './job-words.ts';
import { BESIDE } from './table-beside.ts';
import { calledAbove, calledAmongWords, calledBy, calledIn, cardOn, isGroup, isPlain, isShop, type Called, type Card } from './table-cars.ts';
import type { Sheet } from './table-columns.ts';
import { dayOf, dayOfSerial, monthIn, type Day } from './table-days.ts';
import type { Field } from './table-heads.ts';
import { remarkIn } from './table-line.ts';
import { amountOf, isAmount } from './table-numbers.ts';
import { isWork } from './table-work.ts';

/** Which lines of a table go together. People put a year above a group of lines, a sum below them, and a second job into the next line. */

/** A visit or a fill-up: a line, and those below it that go on about the same. */
export interface Item {
  /** Its first line. */
  at: number;
  cells: string[];
  day: Day | null;
  /** From the headings above it. */
  year: number | undefined;
  under: string | undefined;
  /** Which of the sections it is in. */
  section: number;
}

/** Lines about the same car. A name between the lines begins one. */
export interface Section {
  called: Called | undefined;
  /** Where the name stands. The first section has it from the titles. */
  at?: number;
}

export const cellOf = ({ fields }: Pick<Sheet, 'fields'>, { cells }: { cells: readonly string[] }, field: Field): string => cells[fields.indexOf(field)] ?? '';

/** Everything below headings such as 'Still to do' hasn't been done. */
export const TO_DO = /^\W*(?:(?:things? |work |stuff |list )?(?:still )?to[- ]?do(?: list| soon| next| later)?|(?:still |what )?needs?(?: (?:to be done|doing|work|attention|done|fixing))?|(?:upcoming|planned|future)(?: [a-z]+){0,3}|wish ?list|next (?:services?|maintenance|up)(?: due)?|coming up|due soon|reminders?|open items?|not done yet|still open)\W*$/i;
/** What stands in front of each wish in a list, and in front of one that has come true. */
const MARK = /^(?:[-–—•*·▪◦‣●○☐]|\[ ?\]|#?\d{1,2}[.)])\s+/;
const CHECKED = /^(?:\[x\]|[☑☒✓✔✅])/i;
const YEAR = /(?<![\d/.-])(?:19|20)\d\d(?![\d/-])/;
const SUM = /\b(?:sub-?)?(?:totals?|sums?|average|avg|mean|median|ytd|to date|minimum|maximum|lifetime)\b/i;

const PAGE = /^\W*(?:(?:page|pg\.?|p\.) ?\d+(?: ?(?:of|\/) ?\d+)?|\d+ of \d+|(?:continued|cont['’.]?d?)(?: .*)?)\W*$/i;

export function itemsIn(sheet: Sheet, shops: readonly string[]): { items: Item[]; left: number[]; sections: Section[] } {
  const { fields, lines, titles } = sheet;
  const items: Item[] = [];
  const left: number[] = [];
  const sections: Section[] = [{ called: calledAbove(titles) }];
  const hasDays = fields.some((field) => field === 'day' || field === 'date' || field === 'year');
  const title = yearAbove(titles);
  let [year, month, under]: [number | undefined, number | undefined, string | undefined] = [undefined, undefined, undefined];
  // `open` as long as nothing stands below that heading, and `cars` if names of cars do.
  let below: 'open' | 'cars' | undefined;
  // Behind a heading, nothing goes on about the line above it. In a schedule every line is about something else.
  let isNew = true;
  const isSchedule = fields.includes('every') || fields.includes('status');
  const isGrouped = isNamedOnce(sheet);
  const aboutWork = lines.filter(({ cells }) => isAboutWork(cells, fields));
  let card: { said: Card; at: number; year: number | undefined } | undefined;
  let [from, first] = [0, 0];
  const begin = (called: Called, at: number) => {
    const last = sections.at(-1)!;
    // The make and the model can stand in two lines.
    if (card && (last.at ?? -1) >= card.at) last.called = called;
    else sections.push({ called, at });
    if (below) below = 'cars';
    else under = undefined;
    [from, first, isNew] = [items.length, items.length, true];
  };
  const add = (at: number, cells: string[]) => {
    items.push({ at, cells, day: dayIn(sheet, cells, month), year, under, section: sections.length - 1 });
    if (below === 'open') below = undefined;
  };
  for (const [index, line] of lines.entries()) {
    const cells = withoutStats(sheet, line.cells);
    const filled = cells.flatMap((cell, column) => (cell ? [column] : []));
    if (filled.length === 0 || filled.every((column) => isNothing(cells[column]!))) continue;
    // The sum of all cars can stand below that of the last one.
    if (isLabelled(cells) || [...new Set([from, first, 0])].some((start) => isSumOf(sheet, cells, items.slice(start)))) {
      from = items.length;
      continue;
    }
    const told: CardRead | null = dayIn(sheet, cells, month) ? null : cardWith(card?.said, filled.map((column) => cells[column]!));
    if (told) {
      card = { said: told.said, at: card?.at ?? line.at, year: card ? card.year : year };
      // 'Year: 2023' is about the lines below, unless a make or a model stands next to it.
      const isYear: boolean = told.said.size === 1 && told.said.has('year');
      year = isYear ? Number(told.said.get('year')) : card.year;
      if (isYear) [month, under] = [undefined, undefined];
      if (told.called) begin(told.called, line.at);
      continue;
    }
    card = undefined;
    const [column = 0] = filled;
    const isAboveDay = () => !!lines[index + 1] && dayIn(sheet, lines[index + 1]!.cells, month) !== null;
    // With an empty line behind each one, no line stands apart from the others.
    const isBlock = line.isApart && !lines[index - 1]?.isApart;
    // Only a line that stands apart from the wishes above it can be about those below.
    const isWish: boolean = filled.length === 1 && TO_DO.test(under ?? '') && !(isBlock && isAboveDay());
    if (isWish && CHECKED.test(cells[column]!)) {
      left.push(line.at);
      continue;
    }
    if (isWish) cells[column] = cells[column]!.replace(MARK, '');
    const text = filled.length === 1 ? cells[column]! : '';
    if (PAGE.test(text)) continue;
    const name = isGrouped || text ? cellOf(sheet, { cells }, 'car') : '';
    if (name) {
      begin({ name, is: 'car' }, line.at);
      if (text) continue;
      cells[fields.indexOf('car')] = '';
    }
    const isAmongWords = isWords(fields[column]!);
    const isAboveWork = () => aboutWork.includes(line) && (line.isApart || aboutWork.length > 1) && isAboveDay();
    const found: Heading | null = text ? headingIn(text, isAmongWords, isAboveWork, () => line.isApart && isAboveDay()) : null;
    const heading: Heading | null = found && isWish && !endsWishes(found, text, isBlock) ? null : found;
    if (heading) {
      if ('called' in heading) begin(heading.called, line.at);
      else if ('month' in heading) [year, month] = [heading.year ?? year, heading.month];
      else if ('year' in heading) [year, month, under, below] = [heading.year, undefined, undefined, undefined];
      // 'Inside:' and 'Outside:' can both stand below 'To do'.
      else [under, below] = [isWish && !line.isApart && !TO_DO.test(text) ? under : heading.under, 'open'];
      if ('called' in heading && isWork(text)) under = text;
      if ('isUnclear' in heading && heading.isUnclear) left.push(line.at);
      isNew = true;
      // Only the lines below '2021 Grom' can tell if that is a car. If it isn't, it stays a remark.
      if (!('called' in heading) || heading.called.is !== 'maybe' || !/\d/.test(text)) continue;
    }
    const isRemark = text && !isAmongWords && !isAmount(text) && dayOf(text) === null;
    if (isRemark) {
      // Behind an empty line, it isn't about what stands below the last heading any more.
      if (isBlock && under !== undefined && items.at(-1)?.under === under) under = undefined;
      const own = remarkIn(sheet, text, shops);
      if (own) add(line.at, own);
      else left.push(line.at);
      isNew = true;
      continue;
    }
    const last = items.at(-1);
    // The log can go on below a list of wishes, most of which have no day.
    const isLogged = () => dayIn(sheet, cells, month) && isDone(sheet, cells, isBlock) && items.findLast((item) => item.under !== under || !item.day)?.under === under;
    if (TO_DO.test(under ?? '') && isLogged()) under = undefined;
    if (hasDays && last && !isNew && !isSchedule && !TO_DO.test(under ?? '') && !line.isApart && NO_DAY.test(cellOf(sheet, { cells }, 'day')) && !dayIn(sheet, cells, month) && goesOn(sheet, cells, last)) continue;
    add(line.at, cells);
    isNew = false;
  }
  // The year of a title is only as good as a heading if others follow. '2012 car log' can be about a car from 2012.
  return { items: items.map((item) => ({ ...item, year: item.year ?? (year !== undefined || item.day?.year === undefined ? title : undefined) })), left, sections };
}

/** From a heading such as '2021' or '2021 repairs (new job)'. With other words, it can be the year of the car: '2012 Prius' */
export function yearIn(text: string): number | undefined {
  const year = YEAR.exec(text)?.[0];
  return year && isPlain(text.replace(year, ' ').replace(/\(.*\)/, '')) ? Number(year) : undefined;
}

/** 'Year: 2012' next to 'Make: Honda' is that of the car. */
function yearAbove(titles: readonly string[]): number | undefined {
  const cards = titles.map((title) => cardOn([title]));
  const isCar = cards.some((card) => card?.has('make') || card?.has('model'));
  return titles.flatMap((title, index) => (isCar && cards[index] ? [] : (yearIn(title) ?? []))).at(-1);
}

interface CardRead {
  said: Card;
  /** `null` if nothing in it is a name. */
  called: Called | null;
}

/** What a line tells about a car, together with those right above it. */
function cardWith(above: Card | undefined, cells: readonly string[]): CardRead | null {
  const own = cardOn(cells);
  if (!own) return null;
  const said = new Map([...(above ?? []), ...own]);
  const called = calledBy(said);
  // 'Plate' next to '120' can be what the plates have cost.
  return called === undefined || (!called && !above && !cells.some((cell) => cell.includes(':'))) ? null : { said, called };
}

/** Some people write the car only into the first line about it. Below 'Civic oil change', 'Oil change' can be about any of them. */
function isNamedOnce({ heads, fields, lines }: Sheet): boolean {
  const column = fields.indexOf('car');
  const names = column < 0 || heads[column] === BESIDE ? [] : lines.map(({ cells }) => cells[column] ?? '');
  const own = names.filter(Boolean);
  return !!names[0] && own.length * 3 <= names.length * 2 && own.every((name, index) => name !== own[index - 1]);
}

const DEED = /\b(?:new|did|done|got|put|fix|needs?|[a-z]{3,}ed)\b/i;
/** 'Oil changes' alone in a line, but not 'New wipers', which is what somebody did. */
function isAboutWork(cells: readonly string[], fields: readonly Field[]): boolean {
  const filled = cells.flatMap((cell, column) => (cell ? [column] : []));
  const text = cells[filled[0] ?? 0] ?? '';
  return filled.length === 1 && !isWords(fields[filled[0]!]!) && text.length < 30 && !/\d/.test(text) && !DEED.test(text) && isWork(text);
}

type Heading = { year: number } | { year?: number | undefined; month: number } | { called: Called } | { under: string; isUnclear?: boolean };

/** A cell that stands alone in its line can be about the lines below it. */
function headingIn(text: string, isAmongWords: boolean, isAboveWork: () => boolean, isFirst: () => boolean): Heading | null {
  const year = yearIn(text);
  if (year) return { year };
  // 'March' and 'March 2024'
  const day = dayOf(text);
  const month = monthIn(text) ?? (day?.date === undefined && !day?.isVague ? day?.month : undefined);
  if (month) return { year: day?.year, month };
  if (TO_DO.test(text)) return { under: text };
  const called = isAmongWords ? calledAmongWords(text, isFirst()) : calledIn(text);
  if (called) return { called };
  if (isAmongWords || isAmount(text) || day) return null;
  if (isGroup(text) || isAboveWork()) return { under: text };
  return text.length < 40 && !/\d/.test(text) && (!isWork(text) || isShop(text)) ? { under: text, isUnclear: true } : null;
}

/** Below 'Still to do', 'Struts (seeping)' is no car called Seeping, and 'Body work' is no heading. */
function endsWishes(heading: Heading, text: string, isBlock: boolean): boolean {
  if ('called' in heading) return (heading.called.is === 'car' || heading.called.is === 'kind') && !isWork(text);
  return !('under' in heading) || TO_DO.test(text) || /:$/.test(text) || (isBlock && !heading.isUnclear);
}

/** A plan can have a day and a mileage too, but then it is '131,000' instead of '130,960', and '$120' instead of '$118.40'. */
function isDone({ fields }: Sheet, cells: readonly string[], isBlock: boolean): boolean {
  const isExact = (field: Field, step: number) => fields.some((one, column) => one === field && (amountOf(cells[column] ?? '')?.value ?? 0) % step > 0);
  const hasMileage = isBlock || !fields.includes('odometer') || !!cellOf({ fields }, { cells }, 'odometer');
  // Without a mileage, the price can be what a shop wants for it.
  return isExact('odometer', 100) || (hasMileage && (isExact('cost', 5) || isExact('share', 5)));
}

const isWords = (field: Field) => field === 'what' || field === 'notes' || field === 'detail' || field === 'kind';
/** Formulas that wait for somebody to fill in their line. */
const isNothing = (cell: string) => isAmount(cell) && amountOf(cell)!.value === 0;

/** What people calculate next to their table: 'Average MPG' and the number beside it. */
function withoutStats({ heads }: Sheet, cells: readonly string[]): string[] {
  const own = [...cells];
  heads.forEach((head, column) => {
    const cell = own[column] ?? '';
    if (head.words !== '' || !SUM.test(cell) || /\d/.test(cell) || cell.length > 40 || isWork(cell.replace(/\bservices?\b/i, ''))) return;
    own[column] = '';
    if (isAmount(own[column + 1] ?? '')) own[column + 1] = '';
  });
  return own;
}

function isLabelled(cells: readonly string[]): boolean {
  const words = cells.filter((cell) => cell && !isAmount(cell) && !/^\d{4}$/.test(cell));
  return words.length > 0 && words.every((cell) => SUM.test(cell) && cell.length < 40 && jobsIn(cell).length === 0);
}

/** A line of nothing but numbers below the others, where at least one of them is what they add up to. */
function isSumOf({ fields }: Sheet, cells: readonly string[], items: readonly Item[]): boolean {
  if (items.length < 2 || cells.some((cell) => cell && !isAmount(cell))) return false;
  return cells.some((cell, column) => {
    if (!cell || fields[column] === 'odometer') return false;
    const values = items.flatMap((item) => (isAmount(item.cells[column] ?? '') ? [amountOf(item.cells[column]!)!.value] : []));
    const [sum, is] = [values.reduce((all, one) => all + one, 0), amountOf(cell)!.value];
    return values.length > 1 && [sum, sum / values.length].some((one) => Math.abs(one - is) <= Math.max(0.02, one * 0.001));
  });
}

function dayIn(sheet: Sheet, cells: readonly string[], monthAbove: number | undefined): Day | null {
  // The odometer of a trip was read on its last day.
  const cell = (sheet.fields.includes('start') && cellOf(sheet, { cells }, 'until')) || cellOf(sheet, { cells }, 'day');
  const whole = cell ? (dayOf(cell) ?? dayOfSerial(cell)) : null;
  if (whole || cell) return whole;
  const [year, month = '', date] = (['year', 'month', 'date'] as const).map((field) => cellOf(sheet, { cells }, field));
  // 'Jan 2025' below 'Month'
  if (!/^\d{1,2}$/.test(month) && dayOf(month)?.year) return dayOf(month);
  const number = (cell: string, most: number) => (/^\d{1,2}$/.test(cell) && Number(cell) <= most ? Number(cell) || undefined : undefined);
  const named = month ? (number(month, 12) ?? monthIn(month)) : date ? monthAbove : undefined;
  const from = year ? dayOf(year)?.year : undefined;
  if (!named && !from) return null;
  return { year: from, month: named, date: named && date ? number(date, 31) : undefined };
}

/** What may stand in place of a day where a line goes on with the visit above. 'Sometime in spring' or '?' there means that nobody knows its day. */
const NO_DAY = /^[^\w?]*(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?|(?:the )?same(?: (?:day|date|visit|time|trip))?|cont(?:inued|['’]?d)?|also|and|plus)?[^\w?]*$/i;

/** Adds a line without a day to the one above it, or takes the day from there if it has a price of its own. */
function goesOn(sheet: Sheet, cells: string[], last: Item): boolean {
  const is = (field: Field, item = cells) => cellOf(sheet, { cells: item }, field);
  if (is('odometer') && is('odometer', last.cells) && is('odometer') !== is('odometer', last.cells)) return false;
  if (is('volume') || (is('cost') && is('cost', last.cells))) {
    for (const field of ['day', 'date', 'month', 'year', 'odometer', 'shop', 'by', 'car'] as const) {
      const column = sheet.fields.indexOf(field);
      if (column >= 0 && !cells[column]) cells[column] = last.cells[column] ?? '';
    }
    return false;
  }
  cells.forEach((cell, column) => {
    const before = last.cells[column];
    if (cell) last.cells[column] = !before ? cell : cell === before ? before : `${before}${sheet.fields[column] === 'notes' ? '\n' : ', '}${cell}`;
  });
  return true;
}
