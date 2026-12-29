import { daysBetween } from '../days.ts';
import { withoutVin } from '../vin.ts';
import type { About, Listed, Listing } from './paper.ts';
import { besideIn, isAboutCars } from './table-about.ts';
import { withCarsRead } from './table-beside.ts';
import { blocksIn, type Blocks, type Line } from './table-blocks.ts';
import { calledAbove, calledIn, carIn } from './table-cars.ts';
import { readingOf } from './table-cells.ts';
import { withCodesRead } from './table-codes.ts';
import { sheetOf, type Sheet } from './table-columns.ts';
import { dayOf, daysOf, orderOf, type Dated, type Order, type Told } from './table-days.ts';
import { entriesOf, inPieces } from './table-entries.ts';
import { appOf, carsListed, factsOf, isChecklist, isGarage, withKinds, type Facts } from './table-facts.ts';
import { groupBy } from './table-groups.ts';
import { cellOf, itemsIn, type Item, type Section } from './table-items.ts';
import { listIn, sheetOfLines, withStandsApart, withWordsRead } from './table-line.ts';
import { hasCommas } from './table-numbers.ts';
import { carsOf, type Part } from './table-sections.ts';
import { byCar, byKind } from './table-turned.ts';
import { workIn, type Told as Work } from './table-work.ts';

/** Nobody fills up every day for fifty years. */
const LONGEST = 20_000;

/** The entries of a spreadsheet or of what another app has exported. `null` if it isn't about a car. */
export function tableIn(cells: readonly (readonly string[])[], about: About): Listing | null {
  if (cells.length > LONGEST) return null;
  const all = blocksIn(withoutHints(cells).map((line) => (isExample(line) ? [] : line.map((cell) => (cell.length < 17 ? cell : withoutVin(cell))))));
  const comma = hasCommas(cells.flat());
  const shops = about.shops ?? [];
  const list = listIn(all, shops);
  const blocks: Blocks = list ? { tables: [], loose: [] } : all;
  const from = appOf(blocks);
  const read = blocks.tables.map((table) => sheetOf(from ? table : withCodesRead(withStandsApart(byCar(byKind(table, comma))), blocks.loose), comma));
  const beside = from ? { stories: [], data: null, left: [] } : besideIn(blocks.loose, shops);
  const stories = beside.stories.length > 0 ? [sheetOfLines(beside.stories, [], shops)] : [];
  const sheets = list ? [withCarsRead(list)] : from ? withKinds(read) : [...read.map((sheet) => withCarsRead(withWordsRead(sheet, shops))), ...stories];
  if (!isAboutCars(blocks, sheets)) return null;

  const logs = sheets.filter((sheet) => !isGarage(sheet, from) && !(from ? isBeside(sheet) : isChecklist(sheet) || isSummary(sheet, sheets))).map((sheet): Log => ({ sheet, ...itemsIn(sheet, shops) }));
  if (logs.length === 0 && !from) return null;
  const dated = logs.map(({ sheet, items }) => items.map((item) => datedOf(item, sheet, comma)));
  if (isRecording(dated.flat())) return null;
  const order = formatIn(blocks) ?? orderOf(dated.flat(), about);
  // Hardly anybody outside of the US writes 'March 14, 2024'.
  const isNamed = logs.some(({ sheet, items }) => items.some((item) => /^\W*[a-z]{3,9}\.? \d{1,2}(?:,| ['’]?\d)/i.test(cellOf(sheet, item, 'day'))));
  const facts = factsOf(blocks, sheets, about, order.isShown ? !order.dayFirst : isNamed || undefined);
  const daysIn = (rows: readonly Dated[], likely = yearBeside(blocks)) => {
    const days = daysOf(rows, order.dayFirst, about.today, likely);
    return days.map((day, at) => day ?? between(days, at));
  };
  const days = dated.map((rows) => daysIn(rows));
  const cars = from ? logs.map(({ sheet, sections }) => sections.map(() => sheet.titles.map(carIn).findLast(Boolean) ?? facts.car)) : carsIn(sheets, stories[0], new Map(logs.map((log, index) => [log.sheet, { ...log, dated: dated[index]!, days: days[index]! }])), facts, blocks.loose);

  const seen = new Map<string, Work>();
  const told = (words: string) => seen.get(words) ?? seen.set(words, workIn(words)).get(words)!;
  const { data } = beside;
  const first = from ? facts.car : (facts.car ?? cars.flat().find(Boolean));
  const entries: Listed[] = data ? inPieces({ kind: 'note', filled: { text: data.text }, ...(first && { car: first }) }).map((note) => ({ ...note, line: data.at }) as Listed) : [];
  const left = [...beside.left];
  logs.forEach(({ sheet, items, sections, left: unclear }, index) => {
    const own = items.map(({ section }) => cars[index]![section]);
    const settled = new Set(own).size > 1 ? daysApart(own, dated[index]!, daysIn) : days[index]!;
    // 'Betsy' was a car, and 'Before the move' wasn't.
    const maybe = sections.flatMap(({ called, at }, section) => (called?.is === 'maybe' && at !== undefined ? [{ at, isCar: cars[index]![section] === called.name }] : []));
    const names = new Set(maybe.flatMap(({ at, isCar }) => (isCar ? [at] : [])));
    const lines = new Set(items.map(({ at }) => at));
    left.push(...unclear, ...maybe.flatMap(({ at, isCar }) => (isCar || lines.has(at) ? [] : [at])));
    items.forEach((item, at) => {
      if (names.has(item.at)) return;
      const found = entriesOf(item, settled[at]!, { sheet, facts: { ...facts, car: own[at] }, about, comma, told });
      if (found) entries.push(...found.map((entry) => ({ ...entry, line: item.at }) as Listed));
      else left.push(item.at);
    });
  });
  // Its first lines can stand apart from the rest of it. That doesn't make them a log that nobody can read.
  if (entries.length === 0 && !from && sheets.some(isChecklist)) return null;
  const open = [...(facts.isOpen ? ['units' as const] : []), ...(order.isOpen ? ['days' as const] : [])];
  return { ...(from && { from }), entries: settled(entries, about.today), left: left.sort((a, b) => a - b), ...(open.length > 0 && { open }) };
}

interface Log {
  sheet: Sheet;
  items: Item[];
  left: number[];
  sections: Section[];
}

const KM = 1.609344;
/** The car of each section of somebody's own tables. What is told above all of them goes with the first one. */
function carsIn(sheets: readonly Sheet[], story: Sheet | undefined, logs: ReadonlyMap<Sheet, Log & { dated: readonly Dated[]; days: readonly (Told | null)[] }>, facts: Facts, loose: readonly Line[]): (string | undefined)[][] {
  const parts = sheets.map((sheet): Part[] => {
    const log = logs.get(sheet);
    if (!log) {
      // A table with nothing but one car in it is about those that follow.
      const [car, ...others] = isGarage(sheet, facts.from) ? carsListed(sheet) : [];
      return car && others.length === 0 ? [{ called: { name: car[1] || car[0], is: 'car' }, readings: [], isEmpty: true }] : [];
    }
    if (sheet === story) return [];
    const unit = sheet.heads[sheet.fields.indexOf('odometer')]?.distance ?? facts.distance;
    const own = groupBy(log.items.map((item, at) => ({ item, at })), ({ item }) => item.section);
    return log.sections.map(({ called }, section) => ({
      called, isEmpty: !own.has(section),
      readings: (own.get(section) ?? []).flatMap(({ item, at }) => {
        const [{ stand } = {}, { on } = {}] = [log.dated[at], log.days[at] ?? {}] as [Partial<Dated>, Partial<Told>];
        return stand && on && on.length > 4 && !cellOf(sheet, item, 'car') ? [{ on, km: unit === 'mi' ? stand * KM : stand }] : [];
      }),
    }));
  });
  const above = loose.flatMap(({ cells }) => (cells.filter(Boolean).length === 1 ? (calledAbove(cells.filter(Boolean)) ?? []) : []));
  const names = carsOf(parts.flat(), facts.car === undefined ? above : [{ name: facts.car, is: calledIn(facts.car)?.is === 'kind' ? 'kind' : 'car' }]);
  let from = 0;
  const cars = parts.map((own) => names.slice(from, (from += own.length)));
  return sheets.flatMap((sheet, index) => (!logs.has(sheet) ? [] : sheet === story ? [[facts.car ?? names.find(Boolean)]] : [cars[index]!]));
}

/** The cars in one table don't explain each other's days, but the only year in it is likely that of all of them. */
function daysApart(cars: readonly (string | undefined)[], rows: readonly Dated[], daysIn: (rows: readonly Dated[], likely?: number) => (Told | null)[]): (Told | null)[] {
  const years = new Set(rows.flatMap(({ day, year }) => day?.year ?? year ?? []));
  const days: (Told | null)[] = rows.map(() => null);
  for (const own of groupBy(rows.keys(), (at) => cars[at]).values()) {
    daysIn(own.map((at) => rows[at]!), years.size === 1 ? [...years][0] : undefined).forEach((day, index) => (days[own[index]!] = day));
  }
  return days;
}

/** 'Dodge Ram' and '2025' next to each other above a list. That can also be the year of the truck, but no other is as likely. */
function yearBeside({ loose }: Blocks): number | undefined {
  const years = loose.flatMap(({ cells }) => {
    const [before, last = ''] = cells.filter(Boolean).slice(-2);
    return /^(?:19|20)\d\d$/.test(last) && !/\byear\b/i.test(before!) ? [Number(last)] : [];
  });
  return years.length === 1 ? years[0] : undefined;
}

/** Templates tell whoever fills them in what to do, beside the table and with an arrow to the line that is meant. */
const HINT = /^\s*(?:[◄◀←⇐⇦⬅]|<-{1,3}\s|©|\(c\) ?(?:19|20)\d\d\b)/i;
function withoutHints(cells: readonly (readonly string[])[]): readonly (readonly string[])[] {
  const used = new Set(cells.flatMap((line) => line.flatMap((cell, column) => (cell.trim() ? [column] : []))));
  return cells.map((line) => line.map((cell, column) => (column > 0 && !used.has(column - 1) && HINT.test(cell) ? '' : cell)));
}

/** The sheet that Drivvo gives people to fill in shows them how. */
const isExample = ([name]: readonly string[]): boolean => name === 'NameVehicle';

function datedOf(item: Item, sheet: Sheet, comma: boolean): Dated {
  return { day: item.day, year: item.year, stand: readingOf(cellOf(sheet, item, 'odometer'), comma)?.value || undefined, car: cellOf(sheet, item, 'car') || undefined };
}

/** What a device has written down every second of a drive. */
function isRecording(lines: readonly Dated[]): boolean {
  const days = lines.flatMap(({ day }) => (day ? Object.values(day).join() : []));
  return days.length > 50 && days.length > 25 * new Set(days).size;
}

/** Lists that an export has besides its log: its kinds of costs, favorite gas stations and the like. */
function isBeside({ titles, heads, fields }: Sheet): boolean {
  if (/categor|station|picture|setting|driver|tire log/i.test(titles.at(-1) ?? '') || heads.some(({ words }) => words === 'recurring')) return true;
  return !fields.some((field) => field === 'day' || field === 'date' || field === 'year' || field === 'status') && !heads.some(({ words }) => words === 'is equipped');
}

/** What people add up below their log, month by month. */
const isSummary = ({ titles, fields, lines }: Sheet, all: readonly Sheet[]): boolean => {
  const isDate = (cell: string) => (({ date, pair }) => date ?? pair)(dayOf(cell) ?? {}) !== undefined;
  const isBroad = (sheet: Pick<Sheet, 'fields' | 'lines'>) => sheet.lines.every((line) => !isDate(cellOf(sheet, line, 'day')) && !cellOf(sheet, line, 'date'));
  const hasWords = fields.some((field) => field === 'what' || field === 'notes' || field === 'shop');
  return all.some((sheet) => sheet.lines !== lines && !isBroad(sheet)) && !hasWords && (/\b(?:summary|totals?|stat(?:istic)?s|averages?|(?:per|by) (?:month|year)|monthly|yearly|annual)\b/i.test(titles.at(-1) ?? '') || isBroad({ fields, lines }));
};

/** Some files tell how they write their days: 'MM/dd/yyyy' */
function formatIn({ tables, loose }: Blocks): Order | undefined {
  const cells = [...loose.flatMap((line) => line.cells), ...tables.flatMap(({ heads, lines }) => [...heads.map(({ text }) => text), ...lines.slice(0, 2).flatMap((line) => line.cells)])];
  const format = cells.map((cell) => /(?:^|\()(?:(m{1,2})|d{1,2})[/. -](?:m{1,2}|d{1,2})[/. -]y{2,4}(?:\b|\))/i.exec(cell)).find(Boolean);
  return format ? { dayFirst: format[1] === undefined, isOpen: false, isShown: true } : undefined;
}

/** A line without a day lies between two others. If both are in the same month, it is as well. */
function between(days: readonly (Told | null)[], at: number): Told | null {
  const [before, after] = [days.slice(0, at).findLast(Boolean), days.slice(at + 1).find(Boolean)];
  if (!before || !after) return null;
  const shared = [7, 4].map((length) => before.on.slice(0, length)).find((start) => after.on.startsWith(start) && start.length <= before.on.length);
  return shared ? { on: shared, isSure: false } : null;
}

/** So many days a noise can still be news. After that, or once somebody has worked on the car, it is a note. */
const RECENT = 90;
function settled(entries: readonly Listed[], today: string): Listed[] {
  const lastWork = new Map<string | undefined, string>();
  for (const one of entries) if (one.kind === 'work' && one.filled.on > (lastWork.get(one.car) ?? '')) lastWork.set(one.car, one.filled.on);
  return entries.flatMap((one): Listed[] => {
    if (one.kind !== 'noticed' || (daysBetween(one.filled.on, today) <= RECENT && one.filled.on >= (lastWork.get(one.car) ?? ''))) return [one];
    const { on, odometer, text = '' } = one.filled;
    return [...(odometer !== undefined ? [{ ...one, kind: 'mileage' as const, filled: { on, odometer } }] : []), { ...one, kind: 'note', filled: { on, text } }];
  });
}
