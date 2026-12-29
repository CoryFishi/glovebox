import { daysBetween } from '../days.ts';
import { readName } from '../name.ts';
import { isRemark, wishesOn } from './history-beside.ts';
import { bitsOf, bordersOf, columnAt, headingsAt, headingsIn, isAcross, isWords, type Bit, type Column } from './history-heads.ts';
import type { About } from './paper.ts';
import { isMoney, isOwner, isShopName, standIn } from './history-words.ts';
import { DITTO } from './table-blocks.ts';
import { dayOf, monthIn, type Day } from './table-days.ts';
import { groupBy } from './table-groups.ts';
import { headOf } from './table-heads.ts';
import { yearIn } from './table-items.ts';
import { isWork } from './table-work.ts';
import { daysIn } from './visit-day.ts';
import { says, xOf, type Line, type Place } from './visit-lines.ts';

/** Tells a list of many visits from a paper about a single one, which can have just as many days on it. */

/** What a list says about one day: the line with the day, and those that belong to it. */
export interface Block {
  /** Missing if there is one that nobody could read. */
  day: Spot | undefined;
  lines: Line[];
}

export interface Spot extends Place {
  /** '2019-02-09', or only '2019-02' */
  value: string;
  /** From a heading above it, because the day itself has none. */
  year?: number | undefined;
  /** Only its number stands there, and the month above it. */
  isNumber?: boolean;
  left: number;
  right: number;
  /** What the words next to it say, as in `visit-day.ts`: from 5 for the day of a visit down to 0 for one that is only due. */
  rank: number;
}

/** It is next to words such as 'next', 'due' or 'printed', or hasn't come yet. */
const isOther = ({ rank }: Spot): boolean => rank <= 1;
/** When the car came in, or was promised. If the paper also says when it was ready, that is the day. */
const isBefore = ({ rank }: Spot): boolean => rank < 2;

/** A part of a page whose columns stay the same. */
export interface Section {
  /** Empty if it has no headings. */
  columns: readonly Column[];
  borders: readonly number[];
  blocks: Block[];
  /** Lines between the visits and below them. */
  others: Line[];
  /** A list of what is still to do, with its heading. */
  wishes: Line[];
}

/** The visits of a list. `null` if the paper is about one visit, or about something else. */
export function sectionsOf(lines: readonly Line[], about: About): Section[] | null {
  const periods = periodsIn(lines);
  const spots = spotsOf(lines, periods, about);
  const dated = new Set(spots.map(({ line }) => line));
  const wished = new Set<Line>();
  const pages = pagesOf(lines, spots).map((all) => {
    const wishes = wishesOn(all, dated);
    wishes.forEach((line) => wished.add(line));
    const page = all.filter((line) => !wished.has(line));
    const within = new Set(page);
    const own = spots.filter(({ line }) => within.has(line));
    const { top, tables } = tablesOn(page);
    return { page, wishes, own, top, tables: sectionsIn(tables, own, periods) };
  });
  const lead = leadOf(pages.filter(({ tables }) => tables.length === 0).flatMap(({ page, own }) => ({ page, days: columnOf(own) ?? [] })));
  const sections: Section[] = [];
  pages.forEach(({ page, wishes, own, top, tables }, index) => {
    const before = pages.slice(0, index).findLast((other) => other.tables.length > 0)?.tables.at(-1);
    // Only one page may have headings, or only one where they could be read.
    const like = before ?? pages.slice(index + 1).find((other) => other.tables.length > 0)?.tables[0];
    const section = tables.length > 0 ? before && restOf(before, top, own, periods) : ((like && goingOn(like, page, own, periods)) ?? listOf(page, own, lead, periods));
    const found = [...(section ? [section] : []), ...tables];
    sections.push(...found);
    if (wishes.length > 0) (found.findLast(({ blocks }) => blocks[0]!.lines[0]!.at < wishes[0]!.at) ?? found[0] ?? sections.at(-1))?.wishes.push(...wishes);
  });
  sections.forEach(endAbovePaid);
  sections.forEach((section, index) => goOnAbove(section, sections[index - 1], lines));
  return isList(sections, lines.filter((line) => !wished.has(line)), spots.filter(({ line }) => !wished.has(line))) ? sections : null;
}

/** What stands below headings without any days is about no visit. */
function sectionsIn(tables: readonly Table[], spots: readonly Spot[], periods: readonly Period[]): Section[] {
  const sections: Section[] = [];
  for (const table of tables) {
    const section = tableOf(table, spots, periods);
    if (section) sections.push(section);
    else sections.at(-1)?.others.push(...table.lines);
  }
  return sections;
}

/** The pages. If a paper has the visits of several cars below each other, what is about one car is like a page of its own. */
function pagesOf(lines: readonly Line[], spots: readonly Spot[]): Line[][] {
  const dated = new Set(spots.map(({ line }) => line));
  const cars = new Map(lines.flatMap((line) => {
    const { year, make, model } = readName(line.cells[0]!.text.replace(/^(?:vehicle|car|unit)\W+/i, ''));
    return year && make && model && !dated.has(line) && !MONEY.test(line.text) && line.text.length < 100 ? [[line, `${year} ${make} ${/^\S*/.exec(model)![0]}`] as const] : [];
  }));
  // An app can say with each visit which car it was.
  const isAbove = new Set(cars.values()).size > 1 && (cars.size * 2 <= dated.size || [...cars.keys()].every(({ at }) => lines.slice(at + 1, at + 4).some((line) => headingsIn(line))));
  let number = 0;
  return [...groupBy(lines, (line) => `${line.page} ${isAbove && cars.has(line) ? (number += 1) : number}`).values()];
}

/** What only the last visit has is about the whole paper: 'Paid by cash. Thank you!' */
function endAbovePaid({ blocks, others }: Section): void {
  const last = blocks.at(-1)!;
  const end = last.lines.findIndex((line, index) => index > 0 && isPaid(line));
  if (end > 0 && !blocks.slice(0, -1).some(({ lines }) => lines.some(isPaid))) others.push(...last.lines.splice(end));
}

/** A visit at the end of a page can go on at the top of the next one. */
function goOnAbove(section: Section, before: Section | undefined, lines: readonly Line[]): void {
  const [last, first] = [before?.blocks.at(-1), section.blocks[0]?.lines[0]];
  if (!before || !last || !first || first.page === last.lines[0]!.page) return;
  const seen = new Set(lines.filter(({ page }) => page === last.lines[0]!.page).map(({ text }) => text));
  const above = lines.slice(0, first.at).filter(({ page }) => page === first.page);
  const from = above.findLastIndex((line) => !(isWork(line.text) || MONEY.test(line.text)) || seen.has(line.text) || FOOT.test(line.text) || headingsIn(line) !== null) + 1;
  const own = above.slice(from);
  section.others = section.others.filter((line) => !own.includes(line));
  // On a photo, the columns of the next page stand somewhere else.
  const moved = (line: Line): Line => (section.columns.length !== before.columns.length ? line : { ...line, pieces: line.pieces.map((piece) => {
    const at = columnAt(section.borders, piece.x + piece.width / 2);
    return { ...piece, x: piece.x + (before.columns[at]?.left ?? 0) - (section.columns[at]?.left ?? 0) };
  }) });
  last.lines.push(...own.map(moved));
}

const MONEY = /\d[.,]\d\d(?!\d)/;

/* Days */

/** A year or a month that stands above the lines about it, as a heading of its own. */
interface Period {
  line: Line;
  year: number;
  month?: number;
}

const periodAbove = ({ at }: Line, periods: readonly Period[]): Period | undefined => periods.findLast(({ line }) => line.at < at);
const isPeriod = (line: Line, periods: readonly Period[]): boolean => line.cells.length === 1 && periods.some((one) => one.line === line);

function periodsIn(lines: readonly Line[]): Period[] {
  // On a crooked photo, they can stand in one line with the words beside them.
  const beside = lines.filter(({ cells: [first, next] }) => next && /^(?:19|20)\d\d$/.test(first!.text) && dayOf(next.text) === null);
  const isGroup = new Set(beside.map(({ cells }) => cells[0]!.text)).size > 1 && beside.every(({ cells }) => Math.abs(cells[0]!.left - beside[0]!.cells[0]!.left) < 0.02);
  const years = lines.filter((line) => (line.cells.length === 1 && yearIn(line.text) !== undefined) || (isGroup && beside.includes(line))).map((line): Period => ({ line, year: yearIn(line.cells[0]!.text)! }));
  const months = lines.flatMap((line): Period[] => {
    if (line.cells.length > 1) return [];
    const day = dayOf(line.text);
    const [month, year] = [day && !day.date && !day.pair ? day.month : monthIn(line.text), day?.year ?? periodAbove(line, years)?.year];
    return month && year ? [{ line, year, month }] : [];
  });
  // Without numbers below it, a month is the day of a visit by itself.
  const days = lines.flatMap((line) => dayBelow(line.cells[0]!.text, periodAbove(line, months)) ?? []).filter(({ isNumber }) => isNumber).map(({ value }) => value);
  const isByMonth = new Set(days.map((day) => day.slice(0, 7))).size > 1 && isSteady(days);
  return isByMonth ? [...years, ...months].sort((a, b) => a.line.at - b.line.at) : years;
}

/** '14' or 'Sat 14' */
const NUMBER_ONLY = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*[.,]? )?(\d{1,2})(?:st|nd|rd|th|\.)?$/i;

/** A day as it stands there. If that is none, its numbers are what they look like: '4/Z/2020' on a photo is '4/2/2020'. */
export function dayAt({ line, from, to }: Place): string {
  const text = line.text.slice(from, to);
  return dayOf(text) ? text : line.digits.slice(from, to);
}

/** What a day leaves out, the heading above it says: the year of '3/14', and the month of '14'. */
function dayBelow(text: string, period: Period | undefined): Pick<Spot, 'value' | 'year' | 'isNumber'> | undefined {
  const day = dayOf(text);
  if (day && (day.month || day.year || day.pair)) return { value: writtenOf(day, period?.year), year: day.year ? undefined : period?.year };
  const date = Number(NUMBER_ONLY.exec(text)?.[1]);
  return period?.month && date >= 1 && date <= 31 ? { value: writtenOf({ month: period.month, date }, period.year), isNumber: true } : undefined;
}

function spotsOf(lines: readonly Line[], periods: readonly Period[], about: About): Spot[] {
  const spots = daysIn(lines, about).map(({ line, from, to, value, rank }) => ({ line, from, to, value, rank }));
  const seen = new Set(spots.map(({ line }) => line));
  // 'Oct 2021' is enough for a list, and so is '3/14' below '2021', but not on a receipt.
  const others = lines.filter((line) => !seen.has(line) && !isPeriod(line, periods)).flatMap((line) => line.cells.slice(0, 2).flatMap(({ from, to }, index) => {
    const text = dayAt({ line, from, to });
    const found = dayBelow(text, index === 0 ? periodAbove(line, periods) : undefined);
    const { year, month, date } = dayOf(text) ?? {};
    return found && (found.isNumber || found.year || (year && month && !date)) ? [{ line, from, to, ...found, rank: found.value > about.today ? 0 : UNTOLD }] : [];
  }));
  return [...spots, ...others].map((spot) => ({ ...spot, left: xOf(spot.line, spot.from), right: xOf(spot.line, spot.to) })).sort((a, b) => a.line.at - b.line.at || a.from - b.from);
}

/** The rank of a day without any words next to it. */
const UNTOLD = 3;

/** Only good enough to compare days. Which number is the month, all of them tell together. */
function writtenOf({ year, month, date, pair }: Day, above: number | undefined): string {
  const [first, second] = pair && pair[0] > 12 ? [pair[1], pair[0]] : (pair ?? [month ?? 1, date]);
  return `${year ?? above ?? NO_YEAR}-${[first, ...(second ? [second] : [])].map((part) => String(part).padStart(2, '0')).join('-')}`;
}

const NO_YEAR = '0000';
export const hasYear = ({ value }: Spot): boolean => !value.startsWith(NO_YEAR);

/** The days right below each other that are the most. Days beside them say when something was ordered or is due again. */
function columnOf(spots: readonly Spot[]): Spot[] | null {
  const columns: Spot[][] = [];
  for (const spot of spots) {
    const column = columns.find((some) => isBelow(some, spot));
    if (!column) columns.push([spot]);
    else if (column.at(-1)!.line !== spot.line) column.push(spot);
  }
  const possible = columns.filter((column) => column.filter(isOther).length * 3 <= column.length);
  const most = Math.max(...possible.map(countOf));
  const isEarly = (column: readonly Spot[]) => Number(column.filter(isBefore).length * 2 > column.length);
  return possible.filter((column) => countOf(column) >= 0.8 * most).sort((a, b) => isEarly(a) - isEarly(b) || countOf(b) - countOf(a) || a[0]!.left - b[0]!.left)[0] ?? null;
}

const countOf = (spots: readonly (Spot | undefined)[]): number => new Set(spots.flatMap((spot) => (spot && !isOther(spot) ? spot.value : []))).size;

function isBelow(column: readonly Spot[], { left, right }: Pick<Spot, 'left' | 'right'>): boolean {
  const last = column.slice(-5);
  const [from, to] = [last.reduce((sum, one) => sum + one.left, 0) / last.length, last.reduce((sum, one) => sum + one.right, 0) / last.length];
  return Math.min(to, right) - Math.max(from, left) > 0.5 * Math.min(to - from, right - left);
}

/* Tables */

interface Table {
  columns: readonly Column[];
  lines: Line[];
}

/** `top` is what stands above the first headings. */
function tablesOn(page: readonly Line[]): { top: Line[]; tables: Table[] } {
  const tables: Table[] = [];
  const top: Line[] = [];
  let read = -1;
  page.forEach((line, index) => {
    if (index <= read) return;
    const [last, found] = [tables.at(-1), headingsAt(page, index)];
    const heads = found && last && isGoingOn(last, line, found.columns) ? null : found;
    const above = last?.lines ?? top;
    if (heads && heads.from < index) above.pop();
    if (heads) tables.push({ columns: heads.columns, lines: [] });
    else above.push(line);
    read = heads?.to ?? index;
  });
  return { top, tables };
}

/** A name can take two lines, and then 'Group' stands next to 'Recommended maintenance', with nothing below the days. */
function isGoingOn({ columns, lines }: Table, { cells }: Line, found: readonly Column[]): boolean {
  const day = columns.findIndex(({ field }) => field === 'day');
  const [from, to] = [columns[day]?.left ?? 0, columns[day + 1]?.left ?? 1];
  return day >= 0 && lines.length > 0 && found.length < 3 && cells.every(({ left, right }) => right < from || left > to - 0.02);
}

/** The table of one page can end at the top of the next one, where another one begins below it. */
function restOf(before: Section, top: readonly Line[], spots: readonly Spot[], periods: readonly Period[]): Section | null {
  const from = before.blocks.findLast(({ day }) => day)?.day?.left;
  const within = new Set(top);
  const own = spots.filter((spot) => within.has(spot.line) && spot.from === 0 && from !== undefined && Math.abs(spot.left - from) < 0.05 && !TIMED.test(spot.line.text.slice(spot.to)));
  return goingOn(before, top, own, periods);
}

/** What a browser prints above and below a page: '12/27/26, 10:14 AM' */
const TIMED = /^,? *\d{1,2}:\d\d/;

/** The table of one page goes on in another. On a photo, it can have moved to the side. */
function goingOn({ columns, blocks }: Section, page: readonly Line[], spots: readonly Spot[], periods: readonly Period[]): Section | null {
  const [days, before] = [columnOf(spots), blocks.findLast(({ day }) => day)?.day];
  if (!days || !before) return null;
  const by = days[0]!.left - before.left;
  if (Math.abs(by) > 0.15) return null;
  const from = page.indexOf(days[0]!.line);
  return tableOf({ columns: columns.map((column) => ({ ...column, left: column.left + by, right: column.right + by })), lines: page.slice(from) }, spots, periods);
}

/** What was meant to be a day where only days stand: '2-919' or '0ct 2O21' */
export const isNearlyDay = (text: string): boolean => NEARLY_DAY.test(text) || isGarbledDay(text);
/** The same anywhere: 'e2/24/201z' */
export const isGarbledDay = (text: string): boolean => garbledIn(text).some(({ from, to }) => from === 0 && to === text.length);
const NEARLY_DAY = /^(?=.*\d)(?:[\dOoQDIl|SBZ][\dOoQDIl|SBZ\s.,/:'’-]{3,9}|[A-Za-z0]{3,9}[.,]? ?[\dOoIl|SB]{1,2}[.,]? ?[\dOoIl|SB'’]{2,5})$/;
const [SIGN, MONTH] = ['[\\da-z|?]', '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'];
const GARBLED = new RegExp(`(?:(?<![\\w.,/-])|(?<=\\bdate))(?:${SIGN}{1,2} ?([/.-]) ?${SIGN}{1,2} ?\\1 ?${SIGN}{2,4}|${MONTH}\\.? ?${SIGN}{1,2}(?:,? ?['’]?${SIGN}{2,4})?)(?![\\w/-])`, 'gi');

/** Where something has the form of a day, whether or not anybody can read it. A month needs a number, unless there is nothing else beside it: 'Nov B', but not 'may be' */
const garbledIn = (text: string): { from: number; to: number }[] =>
  [...text.matchAll(GARBLED)].map(({ 0: found, 1: sign, index }) => ({ found, sign, from: index, to: index + found.length }))
    .filter(({ found, sign, from, to }) => found.replace(/\D/g, '').length > (sign ? 2 : 1) || (!sign && /(?:^|\t)$/.test(text.slice(0, from)) && /^(?:\t|$)/.test(text.slice(to))));
const NUMBER = /^\W*\d[\d,. ]*(?: ?(?:mi|miles|km))?\W*$/i;
const FOOT = /^\W*(?:continued|page \d|end of (?:report|list|history)|(?:report|grand) totals?\b|totals? (?:for|of)\b|\d{1,3}(?:-\d{1,3})?\W*$)/i;
export const TOTAL = /\btotals?\b/i;

function tableOf({ columns, lines }: Table, spots: readonly Spot[], periods: readonly Period[]): Section | null {
  const borders = bordersOf(columns, lines);
  const read = lines.map((line) => ({ line, bits: bitsOf(line, borders) }));
  const daysAt = columns.map((_, column) => read.map(({ line, bits }) => spots.find((spot) => spot.line === line && columnAt(borders, (spot.left + spot.right) / 2) === column) ?? vagueDay(line, bits[column]!.text, periods)));
  const counts = daysAt.map(countOf);
  const named = columns.findIndex(({ field }, column) => field === 'day' && counts[column]! > 0);
  // The heading can be misread as well.
  const most = Math.max(...columns.map(({ field }, column) => (field === undefined || field === 'day' ? counts[column]! : 0)));
  const at = named >= 0 ? named : most > 1 ? counts.indexOf(most) : -1;
  if (at < 0) return null;

  const days = [...daysAt[at]!];
  days.forEach((day, index) => {
    const before = days[index - 1];
    if (!day && before && DITTO.test(read[index]!.bits[at]!.text)) days[index] = { ...before, line: read[index]!.line, from: 0, to: 0, year: undefined };
  });
  const stands = columns.findIndex(({ field }) => field === 'odometer');
  const usual = percentile(read.slice(1).map(({ line }, index) => line.middle - read[index]!.line.middle), 0.9);
  const isUnderDay = (index: number) => days[index - 1] !== undefined && days[index] === undefined && read[index]!.bits[at]!.text !== '';
  const isHabit = read.filter((_, index) => isUnderDay(index)).length > 0.4 * days.filter(Boolean).length;
  const besides = (bits: readonly Bit[]) => bits.filter(({ text }, column) => column !== at && text).length;
  // A line of a photo that has as much as the others, except for a day. If many are like that, they go on with what stands above them.
  const full = Math.max(3, percentile(read.flatMap(({ bits }, index) => (days[index] ? [besides(bits)] : [])), 0.5) - 1);
  const dayless = read.filter(({ line, bits }, index) => line.isPhoto && !days[index] && !bits[at]!.text && besides(bits) >= full).map(({ line }) => line);
  const areRare = dayless.length * 3 <= days.filter(Boolean).length;
  const isLost = (line: Line, bits: readonly Bit[]) => (areRare && dayless.includes(line)) ||
    (besides(bits) > 1 && (isNearlyDay(bits[at]!.text) || (!isWords(bits[at]!.text) && stands >= 0 && /\d{2}/.test(bits[stands]!.text) && NUMBER.test(bits[stands]!.text))));
  const section: Section = { columns: columns.map((column, index) => (index === at && column.field !== 'day' ? { ...column, text: 'Date', field: 'day' } : column)), borders, blocks: [], others: [], wishes: [] };
  let isOpen = false;
  read.forEach(({ line, bits }, index) => {
    const day = days[index];
    if (day || isLost(line, bits)) {
      section.blocks.push({ day, lines: [line] });
      isOpen = true;
      return;
    }
    const isNear = index === 0 || line.middle - read[index - 1]!.line.middle < 1.5 * usual;
    isOpen &&= isNear && !FOOT.test(line.text) && !isAcross(line, borders) && (bits[at]!.text === '' || (isHabit && !(line.cells.length === 1 && isRemark(line))));
    (isOpen ? section.blocks.at(-1)!.lines : section.others).push(line);
  });
  return section;
}

/** '3/14' or 'spring 2019', as people write it in their own lists. */
function vagueDay(line: Line, text: string, periods: readonly Period[]): Spot | undefined {
  const from = Math.max(0, line.text.indexOf(text));
  const found = text && !isPeriod(line, periods) ? dayBelow(dayAt({ line, from, to: from + text.length }), periodAbove(line, periods)) : undefined;
  return found && { line, from, to: from + text.length, ...found, left: xOf(line, from), right: xOf(line, from + text.length), rank: UNTOLD };
}

const percentile = (values: readonly number[], share: number): number => [...values].sort((a, b) => a - b)[Math.floor(values.length * share)] ?? Infinity;

/* Lists without headings */

function listOf(page: readonly Line[], spots: readonly Spot[], lead: number, periods: readonly Period[]): Section | null {
  const days = columnOf(spots);
  if (!days) return null;
  const own = page.filter((line) => !isPeriod(line, periods));
  const cutWith = (lost: readonly Line[]) => cutAt(own, [...days.map((day) => ({ day, line: day.line })), ...lost.map((line) => ({ day: undefined, line }))].sort((a, b) => a.line.at - b.line.at), lead);
  // The first visit can be among them, so they are also looked for as many lines above as a visit has.
  const first = own.indexOf(days[0]!.line);
  const above = own.slice(Math.max(0, first - percentile(days.slice(1).map(({ line }, index) => own.indexOf(line) - own.indexOf(days[index]!.line)), 0.5)), first);
  const garbled = garbledOn([...above, ...own.slice(first)], days, spots);
  const blocks = cutWith([...garbled, ...daylessIn(cutWith(garbled), above.filter((line) => !garbled.includes(line)))]);
  const within = new Set(blocks.flatMap(({ lines }) => lines));
  const from = page.indexOf(blocks[0]!.lines[0]!);
  return { ...(columnsOf(blocks) ?? { columns: [], borders: [] }), blocks, others: page.slice(from).filter((line) => !within.has(line)), wishes: [] };
}

/** If every visit takes one line, and everything in it stands right below the same thing in the others, then these are columns. What stands in them tells their headings. */
function columnsOf(blocks: readonly Block[]): Pick<Section, 'columns' | 'borders'> | null {
  if (blocks.length < 3 || blocks.some(({ lines }) => lines.length > 1)) return null;
  const columns: { left: number; right: number; texts: string[] }[] = [];
  for (const { text, left, right } of blocks.flatMap(({ lines }) => lines[0]!.cells).sort((a, b) => a.left - b.left)) {
    const last = columns.at(-1);
    if (!last || left > last.right) columns.push({ left, right, texts: [text] });
    else Object.assign(last, { right: Math.max(last.right, right), texts: [...last.texts, text] });
  }
  if (columns.length < 3 || columns.some(({ texts }) => texts.length > blocks.length)) return null;
  const named = columns.map(({ left, right, texts }): Column => {
    const [text] = NAMES.find(([, is]) => texts.filter(is).length > 0.6 * texts.length) ?? ['Notes'];
    return { text, field: headOf(text).means[0], left, right };
  });
  const words = named.filter(({ field }) => field === 'notes');
  if (words.length === 0 || named.filter(({ field }) => field === 'day').length !== 1 || named.filter(({ field }) => field === 'odometer' || field === 'cost').length === 0) return null;
  words[0]!.text = 'Description';
  words[0]!.field = 'what';
  return { columns: named, borders: named.slice(1).map(({ left }, index) => (named[index]!.right + left) / 2) };
}

const NAMES: readonly [string, (text: string) => boolean][] = [['Date', (text) => dayOf(text) !== null], ['Total', isMoney], ['Mileage', (text) => standIn(text) !== undefined], ['Shop', (text) => isOwner(text) || isShopName(text)]];

/** Every line goes with the day above it. The last one of a page only gets as many as the others have, because the foot of the page follows. */
function cutAt(page: readonly Line[], starts: readonly { day: Spot | undefined; line: Line }[], lead: number): Block[] {
  const begins = starts.map(({ line }, index) => Math.max(index > 0 ? page.indexOf(starts[index - 1]!.line) + 1 : 0, page.indexOf(line) - lead));
  const usual = percentile(begins.slice(1).map((begin, index) => begin - begins[index]!), 0.75);
  return starts.map(({ day }, index) => {
    const lines = page.slice(begins[index]!, begins[index + 1] ?? begins[index]! + (usual === Infinity ? 1 : usual));
    const end = lines.findIndex((line) => FOOT.test(line.text));
    return { day, lines: end > 0 ? lines.slice(0, end) : lines };
  });
}

/** Where a visit begins on a photo whose day nobody can read. Without it, the visit above would get its work. */
function garbledOn(page: readonly Line[], days: readonly Spot[], spots: readonly Spot[]): Line[] {
  const known = new Set(days.map(({ line }) => line));
  return page.filter((line) => line.isPhoto && !known.has(line) && garbledIn(line.text).some(({ from, to }) =>
    !spots.some((spot) => spot.line === line && spot.from < to && spot.to > from) && isBelow(days, { left: xOf(line, from), right: xOf(line, to) })));
}

/** The same if nothing is left of the day: below the mileage of a visit stands another one that fits between it and the next. */
function daylessIn(blocks: readonly Block[], above: readonly Line[]): Line[] {
  const isShort = blocks.filter(({ lines }) => lines.length > 1).length * 3 <= blocks.length;
  const usual = numbersIn(blocks).find(({ offset, numbers }) => offset === 0 && numbers.length > 0.6 * blocks.length && (isShort || isSteady(numbers.map(({ value }) => value))));
  if (!usual) return [];
  const way = Math.sign(usual.numbers.at(-1)!.value - usual.numbers[0]!.value);
  const standOn = (line: Line | undefined) => line && wholeIn(line).find((one) => Math.min(usual.right, one.right) > Math.max(usual.left, one.left))?.value;
  const isBetween = (before: number | undefined, stand: number | undefined, after: number | undefined) =>
    stand !== undefined && (isShort || ((before === undefined || (stand - before) * way > 0) && (after === undefined || (after - stand) * way > 0)));
  const stands = blocks.map(({ day }) => standOn(day?.line));
  return [
    ...above.filter((line) => line.cells.length > 1 && isBetween(undefined, standOn(line), stands[0])),
    ...blocks.flatMap(({ day, lines }, index) => (stands[index] === undefined ? [] : lines.filter((line) => line !== day?.line && isBetween(stands[index], standOn(line), stands[index + 1])))),
  ].filter((line) => line.isPhoto);
}

interface Listed {
  page: readonly Line[];
  days: readonly Spot[];
}

/** How many lines stand above the day of a visit and belong to it. The gap between two visits is larger than those within one. */
function leadOf(pages: readonly Listed[]): number {
  const all = pages.filter(({ days }) => days.length > 0);
  const gapAbove = (lead: number) => percentile(all.flatMap(({ page, days }) => days.slice(1).flatMap(({ line }) => {
    const at = page.indexOf(line) - lead;
    return page[at - 1] && page[at] ? [page[at]!.middle - page[at - 1]!.middle] : [];
  })), 0.5);
  // It can't be more than there are between two days, but a photo can have lost one of them.
  const between = all.flatMap(({ page, days }) => days.slice(1).map(({ line }, index) => page.indexOf(line) - page.indexOf(days[index]!.line) - 1));
  const gaps = [0, 1, 2, 3].filter((lead) => lead <= percentile(between, 0.1)).map(gapAbove).map((gap) => (gap === Infinity ? 0 : gap));
  const best = gaps.indexOf(Math.max(...gaps));
  return gaps[best]! > 1.35 * gaps[0]! ? best : (leadBySides(all) ?? 0);
}

/** Without such a gap, the first and the last visit tell: one of them would have less than the others. */
function leadBySides(pages: readonly Listed[]): number | undefined {
  const around = pages.flatMap(({ page, days }) => days.map(({ line }) => (offset: number) => page[page.indexOf(line) + offset]));
  const between = Math.min(...pages.flatMap(({ page, days }) => days.slice(1).map(({ line }, index) => page.indexOf(line) - page.indexOf(days[index]!.line) - 1)));
  if (around.length < 3 || between < 1 || between > 3) return undefined;
  const isUsual = (visit: number, offset: number) => {
    const line = around.at(visit)!(offset);
    const others = around.filter((one) => one !== around.at(visit)).map((one) => one(offset));
    return line !== undefined && others.filter((other) => other && isAlike(line, other)).length * 2 >= others.length;
  };
  const offsets = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  return Array.from({ length: between + 1 }, (_, lead) => lead).find((lead) => offsets(lead).every((offset) => isUsual(0, -offset)) && offsets(between - lead).every((offset) => isUsual(-1, offset)));
}

/** Whether two lines say the same kind of thing at the same place. */
const isAlike = (one: Line, other: Line): boolean =>
  [MONEY, /\d/].every((sign) => sign.test(one.text) === sign.test(other.text)) && one.cells.length === other.cells.length && Math.abs(one.cells[0]!.left - other.cells[0]!.left) < 0.03;

/* The decision */

/** What is only on a receipt: how it was paid, and the thanks at its end. */
const PAID = says(
  'subtotal', 'sub total', 'amount due', 'balance due', 'total due', 'please pay', 'amount paid', 'paid by', 'tendered', 'change due', 'visa', 'mastercard', 'amex', 'discover', 'debit', 'cash', 'auth', 'approval', 'payment method', 'card ending', 'signature', 'cashier', 'your cashier',
  'thank you', 'thanks for', 'i hereby authorize', 'authorized by', 'ship to', 'bill to', 'sold to', 'qty', 'unit price', 'invoice date', 'mileage in', 'odometer in', 'promised',
);
const isPaid = (line: Line): boolean => PAID.test(line.shape);
const GAS = says('gallons', 'gal', 'fuel', 'gas', 'mpg', 'liters');
const HISTORY = says('history', 'service history', 'maintenance log', 'service log', 'vehicle log', 'maintenance record', 'maintenance records', 'service record', 'service records', 'past services', 'past visits', 'previous visits', 'repair orders');
const INVOICE = says('invoice', 'receipt', 'estimate');
const NOTICES = says('recall', 'recalls', 'nhtsa', 'bulletin', 'bulletins', 'tsb', 'tsbs');
/** What becomes of a parcel. The parts in it can lie in the garage for years. */
const SENT = /^\W*(?:delivered|shipped|returned|refunded|cancell?ed|in transit|out for delivery)\b/i;
/** 'P0420'. A scan tool says when it first saw each of its codes. */
const FAULT = /\b[PBCU][0-3][\dA-F]{3}\b/;
const EARLIER = says('previous', 'prior', 'earlier');
const RESULT = says('pass', 'passed', 'fail', 'failed', 'result', 'results');
const STAND = /\d ?(?:mi|miles|km)\b/i;

/** So many lines can make up the head of a paper. */
const TOP = 4;

/** A block whose day is known. */
interface Visit extends Block {
  day: Spot;
  section: Section;
}

function isList(sections: readonly Section[], lines: readonly Line[], spots: readonly Spot[]): boolean {
  const isKnown = isLogbook(sections) ? () => true : hasYear;
  const visits = sections.flatMap((section) => section.blocks.flatMap(({ day, lines: own }): Visit[] => (day && isKnown(day) ? [{ day, lines: own, section }] : [])));
  const days = [...new Set(visits.map(({ day }) => day.value))].sort();
  const lost = sections.flatMap(({ blocks }) => blocks.flatMap(({ day, lines: own }) => (day || !own[0]!.isPhoto ? [] : [own[0]!])));
  const within = new Set(sections.flatMap(({ blocks }) => blocks.flatMap((block) => block.lines)));
  const outside = lines.filter((line) => !within.has(line));
  const paid = outside.filter(isPaid).length;
  const title = outside.findIndex((line) => line.text.length < 80 && HISTORY.test(line.shape));
  const isTitled = title >= 0;
  // Below the title of a history, a later day only says when somebody printed it.
  const isPrinted = ({ line }: Spot) => isTitled && hasColumn(sections, 'odometer', 'what') && (title < TOP || title <= outside.indexOf(line));
  if (days.length < 2 || isAboutLater(days.at(-1)!, spots.filter((spot) => !within.has(spot.line) && !isPrinted(spot)), outside)) return false;
  if (!isEnough(visits, days, lost) && !(isTitled && paid === 0 && hasColumn(sections, 'odometer', 'what'))) return false;
  if (isInvoice(sections, visits, outside)) return false;

  const isRising = numbersIn(visits).some(({ numbers }) => numbers.length > 2 && isSteady(numbers.sort((a, b) => a.day.localeCompare(b.day)).map(({ value }) => value), 1));
  if (!isInOrder(visits, days) && !(isRising && days.length > 3)) return false;
  const span = daysBetween(whole(days[0]!), whole(days.at(-1)!));
  if (span < (isRising ? 14 : lines.some(({ shape }) => GAS.test(shape)) ? 7 : 45)) return false;

  // A letter about recalls says when each of them was announced, and so does a list of what mechanics should know about a model.
  const hasStands = hasColumn(sections, 'odometer') || visits.some((visit) => visit.lines.some(({ text }) => STAND.test(text)));
  if (!isTitled && !hasStands && outside.some(({ shape }) => NOTICES.test(shape))) return false;
  const areMostly = (is: (visit: Visit) => boolean) => visits.filter(is).length * 2 > visits.length;
  if (areMostly((visit) => visit.lines.filter(isPaid).length > 1) || areMostly((visit) => visit.lines.some(({ cells }) => cells.some(({ text }) => SENT.test(text) || FAULT.test(text))))) return false;
  // A shop thanks its customers below a list as well.
  const isSaidToBe = isTitled && title < TOP && hasColumn(sections, 'odometer') && hasColumn(sections, 'what');
  if (within.size < lines.length * (paid > 2 ? 0.6 : paid > 0 && !isSaidToBe ? 0.35 : 0.15)) return false;
  return visits.filter(isAboutCar).length * 3 >= visits.length;
}

const hasColumn = (sections: readonly Section[], ...fields: readonly Column['field'][]): boolean => sections.some(({ columns }) => columns.some(({ field }) => fields.includes(field)));

/** Hardly anybody writes the year next to every day of a logbook. A bank leaves it out as well, but there is no mileage in its lists. */
const isLogbook = (sections: readonly Section[]): boolean =>
  sections.some((section) => hasColumn([section], 'odometer') && numbersIn(section.blocks).some(({ numbers }) => numbers.length > 2 && isSteady(numbers.map(({ value }) => value))));

/** The paper is about a later day than those in its list: an inspection report can end with the earlier ones. */
const isAboutLater = (last: string, others: readonly Spot[], outside: readonly Line[]): boolean =>
  others.some(({ value, rank }) => value > last && (rank >= 5 || (rank >= 4 && outside.some(({ shape }) => EARLIER.test(shape) || RESULT.test(shape)))));

/** A stack of receipts has one or two of them on a page. `lost` are the visits whose days nobody can read. */
function isEnough(visits: readonly Visit[], days: readonly string[], lost: readonly Line[]): boolean {
  const pages = [...groupBy([...visits.map(({ day }) => day.line), ...lost], ({ page }) => Math.floor(page)).values()];
  return days.length + lost.length > 2 && Math.max(...pages.map((page) => page.length)) > 2 && visits.length + lost.length >= 1.6 * pages.length;
}

/** An invoice has amounts of its own, and can end with a list of what was last done and when that is due again. */
function isInvoice(sections: readonly Section[], visits: readonly Visit[], outside: readonly Line[]): boolean {
  const amounts = outside.filter(({ text }) => MONEY.test(text)).length;
  const isReminder = sections.every(({ columns }) => columns.some(({ text, field }) => field === 'day' && /^last\b/i.test(text)));
  return amounts >= Math.max(3, visits.length) || (isReminder && (amounts > 0 || outside.some((line) => isPaid(line) || INVOICE.test(line.shape))));
}

/** Whether the days go one way, or those of each car if there are several. Boxes side by side are read from left to right. */
function isInOrder(visits: readonly Visit[], days: readonly string[]): boolean {
  const inOrder = visits.toSorted(({ day: { line: a } }, { day: { line: b } }) => Math.floor(a.page) - Math.floor(b.page) || (a.page === b.page ? 0 : a.middle - b.middle));
  const isOneWay = (some: readonly Visit[]) => isSteady(some.map(({ day }) => day.value));
  const lists = [...groupBy(inOrder, ({ section }) => section).values()];
  return days.length === 2 || isOneWay(inOrder) || (lists.some(isOneWay) && lists.every((list) => list.length < 3 || isOneWay(list)));
}

function isAboutCar({ lines, section: { columns, borders } }: Visit): boolean {
  const at = columns.findIndex(({ field }) => field === 'odometer');
  return lines.some((line) => isWork(line.text) || GAS.test(line.shape) || STAND.test(line.text) || (at >= 0 && /\d/.test(bitsOf(line, borders)[at]!.text)));
}

const whole = (day: string): string => (day.length === 10 ? day : `${day}-15`);

/** Whether nearly all of them go into the same direction, although one or the other was misread. */
function isSteady<T extends string | number>(values: readonly T[], direction?: 1): boolean {
  const own = values.filter((value, index) => value !== values[index - 1]);
  const longest = (goesOn: (value: T, before: T) => boolean) => {
    const runs: number[] = [];
    own.forEach((value, at) => runs.push(1 + own.slice(0, at).reduce((most, before, index) => (goesOn(value, before) ? Math.max(most, runs[index]!) : most), 0)));
    return Math.max(...runs);
  };
  return own.length > 2 && Math.max(longest((value, before) => value >= before), direction ? 0 : longest((value, before) => value <= before)) >= 0.8 * own.length;
}

interface Numbers {
  /** How many lines below the day. */
  offset: number;
  left: number;
  right: number;
  numbers: { day: string; value: number }[];
}

/** The numbers without cents that stand at the same place in every visit: mileages, or the numbers of the invoices. */
function numbersIn(blocks: readonly Block[]): Numbers[] {
  const columns: Numbers[] = [];
  for (const { day, lines } of blocks) {
    if (day) lines.slice(0, 6).forEach((line, index) => {
      const offset = index - lines.indexOf(day.line);
      for (const { from, to, left, right, value } of wholeIn(line)) {
        if (line === day.line && from < day.to && to > day.from) continue;
        const number = { day: day.value, value };
        const column = columns.find((one) => one.offset === offset && Math.min(one.right, right) > Math.max(one.left, left));
        if (column) column.numbers.push(number);
        else columns.push({ offset, left, right, numbers: [number] });
      }
    });
  }
  return columns;
}

const wholeIn = (line: Line) => [...line.digits.matchAll(/(?<![\w$#.,/-])(?:\d{1,3}(?:[,.]\d{3})+|\d{2,7})(?![\w/-]|[.,]\d)/g)].map(({ 0: found, index: from }) =>
  ({ from, to: from + found.length, left: xOf(line, from), right: xOf(line, from + found.length), value: Number(found.replace(/[,.]/g, '')) }));
