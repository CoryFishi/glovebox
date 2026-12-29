import type { About } from './paper.ts';

/** A day as somebody wrote it. What it leaves open, only the days around it can tell. */
export interface Day {
  year?: number | undefined;
  month?: number | undefined;
  date?: number | undefined;
  /** '3/4/2024': one of them is the month. */
  pair?: readonly [first: number, second: number];
  /** '3/19' and 'Mar 19' can also mean March 2019. */
  isShort?: boolean;
  /** Its words say more than the day that is left of them: 'spring 2019', 'about 3/2024'. */
  isVague?: boolean;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const YEAR = '((?:19|20)\\d\\d)';
const SHORT_YEAR = `(?:${YEAR}|['’]?(\\d\\d))`;
const DATE = '(\\d{1,2})(?:st|nd|rd|th)?';
const SEASON = "(?:spring|summer|fall|autumn|winter|q[1-4]|before|after|since|christmas|xmas|new year['’]?s(?: day| eve)?|easter|memorial day|labor day|halloween|thanksgiving)";

type Read = (found: readonly (string | undefined)[]) => Day;
const monthOf = (name = '') => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
/** '24' is 2024 and '98' is 1998. */
const yearOf = (year: string | undefined, short: string | undefined) =>
  year ? Number(year) : short === undefined ? undefined : Number(short) + (Number(short) > 60 ? 1900 : 2000);

const FORMS: readonly [form: string, read: Read][] = [
  // 2024-03-14, 2024/3
  [`${YEAR} ?([-/.]) ?(\\d{1,2})(?: ?\\2 ?(\\d{1,2}))?`, ([, year, , month, date]) => ({ year: Number(year), month: Number(month), date: date ? Number(date) : undefined })],
  // 3/14/2024, 14.3.24, 3/??/2024
  [`(\\d{1,2}) ?([-/.]) ?(\\d{1,2}|\\?+|x+) ?\\2 ?${SHORT_YEAR}`, ([, first, , second, year, short]) =>
    /\d/.test(second!) ? { pair: [Number(first), Number(second)], year: yearOf(year, short) } : { month: Number(first), year: yearOf(year, short), isVague: true }],
  // 3/2024
  [`(\\d{1,2}) ?[-/.] ?${YEAR}`, ([, month, year]) => ({ month: Number(month), year: Number(year) })],
  // March 14, 2024
  [`${MONTH}[- ]?${DATE}(?:, ?|[- ]| ?(?=['’]))${SHORT_YEAR}`, ([, month, date, year, short]) => ({ month: monthOf(month), date: Number(date), year: yearOf(year, short) })],
  // Mar 14-16, 2024
  [`${MONTH} ?\\d{1,2} ?[-–&] ?${DATE},? ${YEAR}`, ([, month, date, year]) => ({ month: monthOf(month), date: Number(date), year: Number(year), isVague: true })],
  // 14 March 2024
  [`${DATE}[-. ]{0,2}(?:of )?${MONTH},?[-. ]?${SHORT_YEAR}`, ([, date, month, year, short]) => ({ month: monthOf(month), date: Number(date), year: yearOf(year, short) })],
  // March 2024, Mar '24, Mar-24
  [`${MONTH},?(?:[-/ ]? ?(?:of )?${YEAR}| ?['’](\\d\\d)|-(\\d\\d))`, ([, month, year, quoted, dashed]) => ({ month: monthOf(month), year: yearOf(year, quoted ?? dashed) })],
  // March 14
  [`${MONTH} ?${DATE}`, ([, month, date]) => ({ month: monthOf(month), date: Number(date), isShort: true })],
  // 14 March
  [`${DATE}[-. ]{0,2}${MONTH}`, ([, date, month]) => ({ month: monthOf(month), date: Number(date) })],
  // 3/14
  ['(\\d{1,2}) ?[-/] ?(\\d{1,2})', ([, first, second]) => ({ pair: [Number(first), Number(second)], isShort: true })],
  // 14.3.
  ['(\\d{1,2})\\. ?(\\d{1,2})\\.', ([, date, month]) => ({ month: Number(month), date: Number(date) })],
  // spring of 2019, summer '19
  [`${SEASON}[- ](?:of )?(?:${YEAR}|['’](\\d\\d))(?:[-/]\\d\\d(?:\\d\\d)?)?`, ([, year, short]) => ({ year: yearOf(year, short), isVague: true })],
  [YEAR, ([, year]) => ({ year: Number(year) })],
];
const WHOLE = FORMS.map(([form, read]) => [new RegExp(`^(?:${form})$`, 'i'), read] as const);
/** In the middle of a line, a number with a slash or a year alone can be anything. */
const INSIDE = FORMS.slice(0, 7).map(([form, read]) => [new RegExp(`(?<![\\w./-])(?:${form})(?![\\w/-]|[.]\\d)`, 'i'), read] as const);

const WEEKDAY = /^(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\.?,? +(?=\S)/i;
const TIME = /(?:,? +(?:at |@ ?)?|t)\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?\s*(?:[ap]\.?m\.?)?(?: ?(?:z|utc|gmt|[+-]\d\d:?\d\d))?$|,? +\d{1,2} ?[ap]\.?m\.?$/i;
const ABOUT = /^(?:~|≈|c\.|ca\.?|circa|approx(?:imately)?\.?|about|around|on|in|sometime in|maybe|early|mid(?:dle of)?|late|(?:the )?(?:(?:beginning|start|end|(?:first|second|last|1st|2nd) (?:half|week|part|days?))|week(?:end)?) of)[\s-]*(?=\S)|\s*(?:\?+|\(?(?:approx|about|est|estimated?|ish)\.?\)?|ish)$/i;

/** The day in a cell with nothing else in it. */
export function dayOf(cell: string): Day | null {
  const bare = cell.trim().replace(/[\s\u202f]+/g, ' ').replace(WEEKDAY, '').replace(TIME, '');
  const text = bare.replace(ABOUT, '').replace(ABOUT, '');
  for (const [form, read] of WHOLE) {
    const found = form.exec(text);
    const day = found && read(found);
    if (day && isPossible(day)) return text === bare ? day : { ...day, isVague: true };
  }
  return rangeOf(text) ?? compactOf(text);
}

/** 'March' as a heading of its own, or below 'Month'. */
export const monthIn = (text: string): number | undefined => (/^\W*[a-z]{3,9}\W*$/i.test(text) ? dayOf(`${text.replace(/\W/g, '')} 2000`)?.month : undefined);

/** From a time at the shop, only the last day is known to be one on which everything was done. */
function rangeOf(text: string): Day | null {
  const [, first = '', last = ''] = /^(\S+(?: \S+){0,2}?) ?(?:-|–|—|to|thru|through) ?(\d\S*(?: \S+){0,2}|[a-z]{3}\S* \S+(?: \S+)?)$/i.exec(text) ?? [];
  const [from, to] = [first && dayOf(first), last && dayOf(last)];
  return from && to && (to.pair ?? to.month) && !to.isVague ? { ...to, isVague: true } : null;
}

/** '20240314' */
function compactOf(text: string): Day | null {
  const [, year, month, date] = /^((?:19|20)\d\d)(\d\d)(\d\d)$/.exec(text) ?? [];
  const day = year ? { year: Number(year), month: Number(month), date: Number(date) } : null;
  return day && isPossible(day) ? day : null;
}

/** The first day in a line, and where it stands. */
export function dayIn(line: string): { day: Day; from: number; to: number } | null {
  let first: { day: Day; from: number; to: number } | null = null;
  for (const [form, read] of INSIDE) {
    const found = form.exec(line);
    const day = found && read(found);
    if (found && day && isPossible(day) && (!first || found.index < first.from)) first = { day, from: found.index, to: found.index + found[0].length };
  }
  return first;
}

const LONGEST = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isDate = (month: number, date: number) => date >= 1 && date <= (LONGEST[month - 1] ?? 0);

function isPossible({ month, date, pair }: Day): boolean {
  if (pair) return isDate(pair[0], pair[1]) || isDate(pair[1], pair[0]) || (pair[0] >= 1 && pair[0] <= 12 && pair[1] < 100);
  return month === undefined || isDate(month, date ?? 1);
}

/** The days of a spreadsheet count from here if it lost their format: 45365 is March 14, 2024. */
export function dayOfSerial(cell: string): Day | null {
  if (!/^[2-5]\d{4}(\.\d+)?$/.test(cell.trim())) return null;
  const date = new Date(Date.UTC(1899, 11, 30 + Math.floor(Number(cell))));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, date: date.getUTCDate() };
}

/** A line with a day, in the order of the file. */
export interface Dated {
  day: Day | null;
  /** From a heading above it. */
  year?: number | undefined;
  /** What the odometer said, in whatever unit. It rises with the days. */
  stand?: number | undefined;
  /** Whose odometer it was, if every line says so. */
  car?: string | undefined;
}

export interface Told {
  on: string;
  /** False if the year or the order of its numbers had to be concluded from very little, or if there is no such day. */
  isSure: boolean;
}

/** The days of a table, once they have explained each other. `likely` is the year if none of them has one. */
export function daysOf(rows: readonly Dated[], dayFirst: boolean, today: string, likely?: number): (Told | null)[] {
  const ordered = rows.map(({ day }) => day && inOrder(day, dayFirst));
  const months = areMonths(rows, ordered);
  const settled = ordered.map((day) => (day && months && day.isShort ? { year: 2000 + day.date!, month: day.month } : day));
  const years = yearsOf(rows, settled, today, likely);
  return settled.map((day, index) => {
    const year = years[index];
    if (!day || !year) return null;
    const isTurned = rows[index]?.day?.pair !== undefined && !fits(rows[index].day.pair, dayFirst);
    const isReal = !day.month || !day.date || has(year.is, day.month, day.date);
    return { on: written(year.is, day), isSure: year.isSure && !isTurned && isReal };
  });
}

const two = (number: number) => String(number).padStart(2, '0');
const written = (year: number, { month, date }: Pick<Day, 'month' | 'date'>) =>
  [String(year), ...(month ? [two(month), ...(date && has(year, month, date) ? [two(date)] : [])] : [])].join('-');
const has = (year: number, month: number, date: number) => date <= new Date(Date.UTC(year, month, 0)).getUTCDate();

const fits = ([first, second]: readonly [number, number], dayFirst: boolean) => (dayFirst ? isDate(second, first) : isDate(first, second));

/** If one of two numbers can't be a month, the order is clear, whatever the others say. */
function inOrder(day: Day, dayFirst: boolean): Day {
  if (!day.pair) return day;
  const [first, second] = day.pair;
  const isTurned = fits(day.pair, dayFirst) ? dayFirst : fits(day.pair, !dayFirst) ? !dayFirst : false;
  return { ...day, month: isTurned ? second : first, date: isTurned ? first : second };
}

const isTelling = (day: Day | null): day is Day & { pair: readonly [number, number] } => day?.pair !== undefined && day.pair[0] !== day.pair[1];

export interface Order {
  dayFirst: boolean;
  /** Only the owner knows. */
  isOpen: boolean;
  /** The days themselves show it. */
  isShown: boolean;
}

/** Whether the day comes before the month. The numbers tell, and if they don't, the mileage and the order of the lines. */
export function orderOf(rows: readonly Dated[], about: Pick<About, 'dayFirst' | 'units' | 'today'>): Order {
  const usual = about.dayFirst ?? about.units === 'metric';
  const pairs = rows.flatMap(({ day }) => (isTelling(day) ? [day.pair] : []));
  const only = (dayFirst: boolean) => pairs.filter((pair) => fits(pair, dayFirst) && !fits(pair, !dayFirst)).length;
  if (pairs.length === 0) return { dayFirst: usual, isOpen: false, isShown: false };
  if (only(true) !== only(false)) return { dayFirst: only(true) > only(false), isOpen: false, isShown: true };
  const [dayFirst, monthFirst] = [trouble(rows, true, about.today), trouble(rows, false, about.today)];
  const [less, more] = [Math.min(dayFirst, monthFirst), Math.max(dayFirst, monthFirst)];
  return more > 2 * less ? { dayFirst: dayFirst < monthFirst, isOpen: false, isShown: true } : { dayFirst: usual, isOpen: true, isShown: false };
}

/** How often the days would jump back and forth, run against the mileage or lie ahead. */
function trouble(rows: readonly Dated[], dayFirst: boolean, today: string): number {
  const known = rows.flatMap(({ day, year, stand, car }) => {
    const { month, date, year: own = year } = day ? inOrder(day, dayFirst) : {};
    return own && month && date ? [{ on: written(own, { month, date }), stand, car }] : [];
  });
  let [up, down, against] = [0, 0, known.filter(({ on }) => on > today).length];
  const last = new Map<string | undefined, { on: string; stand: number }>();
  known.forEach(({ on, stand, car }, index) => {
    const before = known[index - 1]?.on ?? on;
    if (on > before) up += 1;
    if (on < before) down += 1;
    if (stand === undefined) return;
    const same = last.get(car);
    if (same && on !== same.on && (stand - same.stand) * (on > same.on ? 1 : -1) < 0) against += 1;
    last.set(car, { on, stand });
  });
  return Math.min(up, down) + against;
}

/** Whether '3/19, 7/19, 1/20' are months. As days they would need several years nobody has written down, as months they are in order. */
function areMonths(rows: readonly Dated[], ordered: readonly (Day | null)[]): boolean {
  const short = ordered.filter((day) => day?.isShort);
  if (short.length === 0 || rows.some(({ day, year }) => year || day?.year)) return false;
  if (short.some((day) => day!.date! > 31)) return true;
  const turns = (keys: number[]) => Math.min(...[1, -1].map((way) => keys.filter((key, index) => index > 0 && (key - keys[index - 1]!) * way < 0).length));
  const asMonths = turns(short.map((day) => day!.date! * 100 + day!.month!));
  const asDays = turns(short.map((day) => day!.month! * 100 + day!.date!));
  return asMonths === 0 && asDays > 0;
}

interface Year {
  is: number;
  isSure: boolean;
}

/** The year of each line. People write it once, above the lines or in the first of them. */
function yearsOf(rows: readonly Dated[], days: readonly (Day | null)[], today: string, likely = Number(today.slice(0, 4))): (Year | null)[] {
  const given = writtenYears(rows, days);
  const way = wayOf(rows, days, given.map((year) => year?.is));
  const years: (Year | null)[] = days.map(() => null);
  const carry = (from: number, to: number, step: 1 | -1, isSure: boolean) => {
    for (let index = from + step; index !== to; index += step) {
      const day = days[index];
      if (!day) continue;
      const near = days[from]!;
      const last = years[from]!;
      const turn = isBefore(day, near) === (way * step > 0) && key(day) !== key(near) ? way * step : 0;
      years[index] = { is: last.is + turn, isSure: isSure && last.isSure && turn === 0 };
      from = index;
    }
  };
  const known = given.flatMap((year, index) => (year === undefined ? [] : [index]));
  for (const index of known) years[index] = given[index]!;
  if (known.length === 0) {
    const last = way > 0 ? days.findLastIndex(Boolean) : days.findIndex(Boolean);
    if (last < 0) return years;
    years[last] = { is: written(likely, days[last]!) > today ? likely - 1 : likely, isSure: false };
    known.push(last);
  }
  known.forEach((index, at) => {
    const next = known[at + 1] ?? days.length;
    carry(index, next, 1, true);
    // The next year that is written down can confirm those between.
    const last = days.findLastIndex((day, place) => day && place < next);
    if (last <= index || next === days.length) return;
    const turn = isBefore(days[next]!, days[last]!) === (way > 0) ? way : 0;
    if (years[last]!.is + turn === years[next]!.is) for (let place = index + 1; place < next; place += 1) if (years[place]) years[place]!.isSure = true;
  });
  carry(known[0]!, -1, -1, true);
  return years;
}

const key = ({ month = 1, date = 1 }: Day) => month * 100 + date;
const isBefore = (one: Day, other: Day) => key(one) < key(other);

/** Whether a file goes on to later days (1) or to earlier ones (-1). The mileage says more about that than a day without its year. */
function wayOf(rows: readonly Dated[], days: readonly (Day | null)[], given: readonly (number | undefined)[]): 1 | -1 {
  const keys = days.flatMap((day, index) => (day ? [{ at: key(day), year: given[index], stand: rows[index]!.stand, car: rows[index]!.car }] : []));
  const last = new Map<string | undefined, number>();
  const steps = keys.map(({ at, year, stand, car }, index) => {
    const before = keys[index - 1];
    const driven = stand !== undefined && last.has(car) ? Math.sign(stand - last.get(car)!) : 0;
    if (stand !== undefined) last.set(car, stand);
    if (!before) return 0;
    return year !== undefined && before.year !== undefined && year !== before.year ? 3 * Math.sign(year - before.year) : Math.sign(at - before.at) + 2 * driven;
  });
  return steps.reduce((sum, step) => sum + step, 0) >= 0 ? 1 : -1;
}

/**
 * The years in the days and in the headings above them. Excel adds the current year to every '3/14' that somebody types,
 * so if all days have the same one, the headings are right. Otherwise the days are, and one of them may be a slip.
 */
function writtenYears(rows: readonly Dated[], days: readonly (Day | null)[]): (Year | undefined)[] {
  const both = rows.map(({ year }, index) => ({ above: year, own: days[index]?.year }));
  const told = both.filter(({ above, own }) => above !== undefined && own !== undefined);
  const count = (years: readonly (number | undefined)[]) => new Set(years).size;
  const isAdded = count(told.map(({ own }) => own)) === 1;
  const isShown = isAdded && count(told.map(({ above }) => above)) > 1;
  return both.map(({ above, own }, index) => {
    const is = isAdded ? (above ?? own) : (own ?? above);
    return days[index] && is !== undefined ? { is, isSure: above === undefined || own === undefined || above === own || isShown } : undefined;
  });
}
