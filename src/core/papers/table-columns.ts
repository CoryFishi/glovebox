import type { Line, Table } from './table-blocks.ts';
import { calledIn, isCarName } from './table-cars.ts';
import { dayOf, dayOfSerial, monthIn } from './table-days.ts';
import type { Field, Head } from './table-heads.ts';
import { amountOf, distanceIn, isAmount, volumeIn } from './table-numbers.ts';
import { namesThing } from './table-title.ts';
import { isBareDeed, isWork, workIn } from './table-work.ts';

/** What each column of a table is about. Its heading says what it can be, and what stands below it has to fit. */

export interface Sheet extends Table {
  /** One for each column. Those without a use are `nothing`. */
  fields: readonly Field[];
  /** What was spent has a minus, as in a checkbook. */
  isMinus?: boolean;
}

interface Content {
  /** The share of lines that have something here. */
  filled: number;
  /** Shares of these cells. '1' is a number as well as a mark. */
  days: number;
  numbers: number;
  money: number;
  marks: number;
  words: number;
  /** How many of the words are about work. */
  jobs: number;
  /** How many of them name a job or a part of a car. 'Completed' doesn't. */
  things: number;
  /** Prices, and words that stand in for one: 'free', 'warranty', '$45 + tax' */
  paid: number;
  /** Shares of numbers such as '42.18'. */
  cents: number;
  /** Shares of numbers below zero. */
  minus: number;
  /** Hardly any of its cells has more than two words. */
  isShort: boolean;
  /** The number in the middle, if they were in order. */
  middle: number;
  /** The share of steps from line to line that go the way most of them go. */
  steady: number;
  /** One for each line that was looked at. */
  values: readonly (number | undefined)[];
  /** The first few cells that aren't empty. */
  some: readonly string[];
}

/** So many lines are enough to know what a column is about. */
const ENOUGH = 300;
const PAID = /^\W*\d|^(?:free|no (?:charge|cost)|n\/?c|(?:under |in )?warranty|comp(?:ed|limentary)?|included|covered|gratis|goodwill|gift)\b/i;
const MARK = /^(?:x+|[✓✔☑✗✘☐]|yes|no|y|n|true|false|0|1|done|ok|full|partial|part|not full|half|top(?:ped)?(?: off)?|filled(?: up)?|f|p|ja|nein|s[ií]|não|nao|sim|tak|nie|oui|non)$/i;

export function contentOf(lines: readonly Pick<Line, 'cells'>[], column: number, comma: boolean): Content {
  const step = Math.ceil(lines.length / ENOUGH);
  const cells = lines.filter((_, index) => index % step === 0).map((line) => line.cells[column] ?? '');
  const filled = cells.filter(Boolean);
  const share = (is: (cell: string) => boolean, of = filled) => (of.length === 0 ? 0 : of.filter(is).length / of.length);
  const values = cells.map((cell) => (isAmount(cell) ? amountOf(cell, comma)!.value : undefined));
  // Apps write 0 where nobody has typed anything.
  const known = values.filter((value) => value);
  const some = filled.slice(0, 40);
  const steps = known.flatMap((value, index) => (index > 0 && value !== known[index - 1] ? [value! - known[index - 1]!] : []));
  const up = steps.filter((one) => one > 0).length;
  return {
    filled: cells.length === 0 ? 0 : filled.length / cells.length,
    days: share((cell) => dayOf(cell) !== null),
    numbers: share(isAmount),
    money: share((cell) => /\p{Sc}/u.test(cell) && isAmount(cell)),
    marks: share((cell) => MARK.test(cell)),
    words: share((cell) => /\p{L}{2}/u.test(cell) && !isAmount(cell) && !MARK.test(cell) && dayOf(cell) === null),
    jobs: share((cell) => workIn(cell).jobs.length > 0 || isWork(cell), some),
    things: share((cell) => workIn(cell).jobs.length > 0 || namesThing(cell), some),
    paid: share((cell) => PAID.test(cell) && dayOf(cell) === null),
    cents: share((cell) => /^\d[\d,]*\.\d\d$/.test(cell)),
    minus: known.filter((value) => value! < 0).length / Math.max(1, known.length),
    isShort: share((cell) => !/\S\s+\S+\s+\S/.test(cell)) >= 0.9,
    middle: [...known].sort((a, b) => a! - b!)[known.length >> 1] ?? 0,
    steady: steps.length < 2 ? 1 : Math.max(up, steps.length - up) / steps.length,
    values,
    some,
  };
}

/** 'March' or 'March 2024' above the lines of that month. */
const isMonth = (text: string): boolean => monthIn(text) !== undefined || (({ month, year, date, pair }) => month !== undefined && year !== undefined && date === undefined && pair === undefined)(dayOf(text) ?? {});
const isNumeric = ({ numbers }: Content) => numbers >= 0.5;
export const isCounter = ({ middle, steady }: Content) => middle >= 1500 && steady >= 0.75;
/** What has to stand below a heading. Fields that aren't here can have anything. */
const SUITS: Partial<Record<Field, (content: Content) => boolean>> = {
  day: ({ days, values, middle }) => days >= 0.5 || (middle > 20_000 && middle < 60_000 && values.every((value) => value === undefined || dayOfSerial(String(value)) !== null)),
  date: (content) => isNumeric(content) && content.values.every((value) => value === undefined || (value >= 1 && value <= 31)),
  until: ({ days }) => days >= 0.5,
  year: ({ days }) => days >= 0.5,
  odometer: (content) => isNumeric(content) && (content.middle >= 1000 || (content.middle >= 30 && content.steady >= 0.75)),
  start: isNumeric,
  trip: (content) => isNumeric(content) && !isCounter(content),
  volume: (content) => isNumeric(content) && content.money < 0.3 && content.middle < 1000,
  station: ({ numbers, jobs }) => numbers < 0.5 && jobs < 0.3,
  price: ({ numbers }) => numbers >= 0.3,
  cost: ({ numbers, paid }) => numbers >= 0.3 || paid >= 0.6,
  share: ({ numbers }) => numbers >= 0.5,
  economy: isNumeric,
  full: ({ marks, words }) => marks >= 0.5 || words >= 0.5,
  partial: ({ marks, words }) => marks >= 0.5 || words >= 0.5,
  missed: ({ marks }) => marks >= 0.5,
  status: ({ marks, words, things }) => marks >= 0.5 || (words >= 0.5 && things < 0.5),
  what: ({ numbers, marks }) => numbers < 0.8 && marks < 0.8,
  notes: ({ numbers }) => numbers < 0.9,
  grade: ({ money }) => money < 0.5,
  parts: ({ money }) => money < 0.5,
  // Some fleets number their cars. Below 'Truck' and next to 'Civic' stands what each of them has cost.
  car: ({ numbers, money, cents, filled }) => numbers < 0.5 || (filled === 1 && money === 0 && cents === 0),
};
/** A zero here says nothing. */
const COUNTED: readonly Field[] = ['odometer', 'start', 'trip', 'volume', 'price', 'economy', 'due', 'every'];
const suits = (field: Field, content: Content) => SUITS[field]?.(content) ?? true;

/** There can be several columns of these. Of the others, the first one counts and the rest are details. */
const SHARED: readonly Field[] = ['kind', 'notes', 'parts', 'share', 'due', 'every', 'job', 'detail', 'nothing'];

export function sheetOf(table: Table, comma: boolean): Sheet {
  const { heads, lines } = table;
  // A year or the name of a car between the lines says nothing about the column it stands in.
  const whole = lines.filter(({ cells }) => cells.filter(Boolean).length > 1);
  const contents = heads.map((_, column) => contentOf(whole.some(({ cells }) => cells[column]) ? whole : lines, column, comma));
  const isMonthly = heads.some(({ means }) => means[0] === 'month') || lines.some(({ cells }) => cells.filter(Boolean).length === 1 && isMonth(cells.find(Boolean)!));
  const hasFuel = isAboutFuel(table);
  const hasCars = namesCars(table, hasFuel);
  const hasDay = heads.some(({ means }) => means.includes('day'));
  /** What the words of a heading mean next to the others. */
  const meant = (field: Field, { words }: Head, content: Content): Field => {
    // Fleets call each of their cars a unit.
    if (words === 'unit' && !content.some.some((cell) => distanceIn(cell) ?? volumeIn(cell))) return 'car';
    // 'Day' next to 'Month' is only the number of the day.
    if (field === 'day' && isMonthly && suits('date', content)) return 'date';
    if (!hasCars) return field === 'make' || field === 'model' ? 'detail' : field;
    if (field === 'year') return 'car-year';
    if (words === 'brand' && !hasDay) return 'make';
    return words === 'name' && (hasFuel || !hasDay) ? 'car' : field;
  };
  const wishes = heads.flatMap((head, column) => {
    const content = contents[column]!;
    if (content.filled === 0) return [];
    if (isNumbering(content) && !head.means.some((field) => field === 'day' || field === 'date' || field === 'month')) return [];
    if (content.middle === 0 && content.numbers === 1 && head.means.some((field) => COUNTED.includes(field))) return [];
    const named = isMeasured(heads, contents, column) ? ['volume' as const] : isMeasured(heads, contents, column - 1) ? ['volume-unit' as const] : head.means.map((field) => meant(field, head, content))
      .filter((field) => suits(field, content) && (field !== 'volume' || hasFuel || !/^(?:qty|quantity|volume)$/.test(head.words)));
    const all: Field[] = [...named, ...(named.length === 0 ? guessed(head, content) : []), 'detail'];
    return all.map((field, rank) => ({ column, field, weight: (field === 'detail' ? 0 : named.length === 0 ? 3 : 10) - 2 * rank + better(field, head, content) }));
  });
  const fields: Field[] = heads.map(() => 'nothing');
  const taken = new Set<number>();
  for (const { column, field } of wishes.sort((a, b) => b.weight - a.weight || a.column - b.column)) {
    if (taken.has(column) || (fields.includes(field) && !SHARED.includes(field))) continue;
    fields[column] = field;
    taken.add(column);
  }
  settleFuel(fields, table, contents);
  settleWork(fields, table, contents);
  // Without any gas in it, a brand is that of a part, and with gas, a product is what kind it was.
  const settled = (field: Field, column: number): Field => (field === 'station' && !fields.includes('volume') ? 'parts' : field === 'parts' && fields.includes('volume') && heads[column]!.means.includes('grade') ? 'grade' : field);
  return { ...table, fields: fields.map(settled), isMinus: (contents[fields.indexOf('cost')]?.minus ?? 0) > 0.5 };
}

/** 'Model' is that of the car in an export, but in a list of tires or gadgets it is theirs. */
function namesCars({ titles, heads, lines }: Table, hasFuel: boolean): boolean {
  const at = (is: (head: Head) => boolean) => heads.flatMap((head, column) => (is(head) ? [column] : []));
  const [makes, models] = [at(({ means }) => means[0] === 'make'), at(({ means }) => means[0] === 'model')];
  if (makes.length + models.length === 0) return false;
  if (!heads.some(({ means }) => means.includes('day')) && [...titles, ...heads.map(({ words }) => words)].some((words) => /\b(?:vehicles?|cars?|garage|vin|plate|lic)\b/i.test(words))) return true;
  // Michelin has a Defender as well. Next to gas, a brand is only that of the gas.
  const columns = [...makes, ...at(({ words }) => words === 'brand' && !hasFuel), ...models];
  const names = lines.slice(0, 40).map(({ cells }) => columns.map((column) => cells[column]).filter(Boolean).join(' ')).filter(Boolean);
  return names.filter(isCarName).length * 2 > names.length;
}

/** 1, 2, 3 and so on: 'Fill #' */
function isNumbering({ some, filled }: Content): boolean {
  const step = Number(some[1]) - Number(some[0]);
  return some.length > 2 && filled === 1 && Math.abs(step) === 1 && some.every((cell, index) => Number(cell) === Number(some[0]) + index * step) && (some[0] === '1' || step < 0);
}

/** 'Amount' next to a column that says 'gal' and 'kWh' is no money. */
const isMeasured = (heads: readonly Head[], contents: readonly Content[], column: number): boolean =>
  /^(?:amount|qty|quantity|value|how much)$/.test(heads[column]?.words ?? '') && isNumeric(contents[column]!) && /^(?:units?|uom)$/.test(heads[column + 1]?.words ?? '') && contents[column + 1]!.some.every((cell) => volumeIn(cell) !== undefined);

/** 'Qty' can be anything as long as nothing else speaks of gas. */
const isAboutFuel = ({ titles, heads, lines }: Table): boolean =>
  [...titles, ...heads.map(({ words }) => words), ...lines.slice(0, 20).flatMap(({ cells }) => cells)].some((words) => /\b(?:fuel|gas|petrol|diesel|mpg|octane|gal(?:lon)?s?|lit(?:er|re)s?|station|tank|fill(?:ed)?(?:[- ]?ups?)?|refuel\w*|unleaded|100 ?km)\b/i.test(words));

const QUESTION = /\?|^(?:how|what|who|when|where|why|which|did|do|is|was|are|any)\b/i;
const SIDES = /^(?:\W|\b(?:front|rear|left|right|both|all|driver|passenger|upper|lower|inner|outer|side|only|new|two|four|2|4|and|lf|rf|lr|rr)\b)+$/i;

/** What a column can be whose heading nobody understands, or that has none. */
function guessed({ text, words }: Head, content: Content): Field[] {
  const isNamed = words !== '';
  const { jobs } = workIn(text);
  const isJob = isNamed && (jobs.length > 0 || (isWork(text) && !isBareDeed(text) && !QUESTION.test(text)));
  if (isJob && (content.marks >= 0.5 || (isNumeric(content) && content.middle < 1500))) return ['job'];
  if (content.some.every((cell) => ['car', 'kind'].includes(calledIn(cell)?.is ?? ''))) return ['car'];
  // A few words next to the table are a remark about their line.
  if (!isNamed && content.filled < 0.3) return ['notes'];
  if (content.days >= 0.6 && content.numbers < 0.6) return ['day'];
  // The numbers of invoices rise as well.
  if (isNumeric(content)) return isCounter(content) ? (/#|\b(?:id|code|zip|phone|serial|ref|account)\b/.test(words) ? [] : ['odometer']) : content.money >= 0.5 || (!isNamed && content.cents >= 0.5) ? ['cost'] : [];
  // 'Mobil 1 5W-30' below 'Oil' is what was used, and 'front' below 'Brakes' says where.
  const isUsed = (cell: string) => !SIDES.test(cell) && !isWork(cell) && workIn(cell).jobs.every((job) => jobs.includes(job));
  if (isJob && content.some.filter(isUsed).length * 2 > content.some.length) return ['parts'];
  if (isJob && content.isShort) return ['job'];
  return content.jobs >= 0.3 || !isNamed ? ['what', 'notes'] : [];
}

/** Decides between two columns with the same meaning. Less than 1, because what the heading says counts more. */
function better(field: Field, { words }: Head, { middle, steady, filled, jobs }: Content): number {
  switch (field) {
    case 'cost': return /total|grand/.test(words) ? 0.5 : /paid|cost/.test(words) ? 0.2 : 0;
    case 'odometer': return (steady >= 0.75 ? 0.4 : 0) + (middle >= 1000 ? 0.4 : 0);
    case 'day': return (words === 'date' ? 0.4 : /complet|perform|servic|done|\bout\b|close|picked up/.test(words) ? 0.5 : 0) + filled * 0.1;
    case 'shop': return /shop|garage|dealer|vendor|station|provider|facility|center|source/.test(words) ? 0.4 : /city|address|location/.test(words) ? -0.4 : 0;
    case 'what': return jobs * 0.5 + filled * 0.1;
    default: return 0;
  }
}

/** Whether one number times the other is the third in most lines that have all of them. */
function isProduct(contents: readonly Content[], one: number, other: number, whole: number): boolean {
  let [right, all] = [0, 0];
  contents[whole]!.values.forEach((total, line) => {
    const [a, b] = [contents[one]!.values[line], contents[other]!.values[line]];
    if (!total || !a || !b) return;
    all += 1;
    // A price is often written without its last digit: 3.45 for 3.459.
    if (Math.abs(a * b - total) <= Math.max(0.06, total * 0.02)) right += 1;
  });
  return all > 0 && right >= all * 0.6;
}

/** The volume times its price is the cost. That tells which number is which where the headings leave it open. */
function settleFuel(fields: Field[], { heads, isBare }: Table, contents: readonly Content[]): void {
  const at = (field: Field) => fields.indexOf(field);
  const isSettled = (['volume', 'price', 'cost'] as const).every((field) => at(field) >= 0) && isProduct(contents, at('volume'), at('price'), at('cost'));
  const isFuel = isBare || at('volume') >= 0 || heads.some(({ means }) => means[0] === 'price' || means[0] === 'economy' || means.includes('volume'));
  if (isFuel && !isSettled) {
    const open = fields.flatMap((field, column) => {
      const { means } = heads[column]!;
      const isOpen = field === 'detail' ? means.length === 0 || means.includes('volume') || means.includes('cost') : field === 'volume' || field === 'price' || field === 'cost';
      return isOpen && isNumeric(contents[column]!) ? [column] : [];
    });
    const [found] = open.flatMap((one) => open.flatMap((other) => (one < other ? open.filter((whole) => whole !== one && whole !== other && isProduct(contents, one, other, whole)).map((whole) => [one, other, whole] as const) : [])));
    if (found && (!isBare || found.slice(0, 2).some((column) => contents[column]!.middle < 10))) {
      const [one, other, whole] = found;
      const says = (column: number, field: Field) => heads[column]!.means[0] === field;
      const isTurned = says(one, 'price') || says(other, 'volume') || (!says(one, 'volume') && !says(other, 'price') && contents[one]!.middle < contents[other]!.middle);
      for (const column of open) if (fields[column] !== 'detail') fields[column] = 'detail';
      [fields[isTurned ? other : one], fields[isTurned ? one : other], fields[whole]] = ['volume', 'price', 'cost'];
    } else if (at('price') < 0 && at('cost') >= 0 && at('volume') >= 0) {
      // Nobody fills up for less than ten dollars all the time.
      const { middle } = contents[at('cost')]!;
      if (middle > 0 && middle < 10 && contents[at('volume')]!.middle > 4) fields[at('cost')] = 'price';
    }
  }
  // 'Mileage' next to an odometer is how far a gallon goes.
  const [trip, volume] = [at('trip'), at('volume')];
  if (trip >= 0 && volume >= 0 && at('economy') < 0 && heads[trip]!.means.includes('economy') && contents[trip]!.middle < 3 * contents[volume]!.middle) fields[trip] = 'economy';
}

/** The words about the work can stand under any heading. */
function settleWork(fields: Field[], { heads, titles }: Table, contents: readonly Content[]): void {
  if (fields.includes('what') || fields.includes('volume')) return;
  // In a list called 'Oil changes', notes are only notes, unless most of them tell of a job.
  const isNamed = titles.some((title) => workIn(title).jobs.length > 0);
  const namesJobs = ({ some }: Content) => some.filter((cell) => workIn(cell).jobs.length > 0).length * 2 > some.length;
  // 'Tire Barn' is where it was done.
  const tells = (content: Content, field: Field) => (isNamed ? content.filled >= 0.5 && namesJobs(content) : field === 'by' || field === 'shop' ? namesJobs(content) : content.jobs >= 0.3);
  // Next to a column for each job, notes are what they say.
  const isBeside = (column: number) => fields.includes('job') && /^(?:notes?|comments?|remarks?)$/.test(heads[column]!.words);
  const isNotDone = (column: number) => !fields.includes('every') && /\b(?:declined|deferred|refused|postponed|suggested|recommend\w*|advised|not \w+)\b/.test(heads[column]!.words);
  const likely = (['kind', 'notes', 'parts', 'detail', 'grade', 'by', 'shop'] as const)
    .flatMap((field) => fields.flatMap((one, column) => (one === field && contents[column]!.words >= 0.5 ? [column] : [])))
    .filter((column) => !isNotDone(column) && !isBeside(column) && ((fields[column] === 'kind' && !isNamed) || ((fields[column] !== 'parts' || heads[column]!.means.length > 0) && tells(contents[column]!, fields[column]!))));
  const best = likely.sort((a, b) => contents[b]!.jobs - contents[a]!.jobs)[0];
  if (best !== undefined) fields[best] = 'what';
}
