import type { Line, Table } from './table-blocks.ts';
import { calledIn } from './table-cars.ts';
import { dayOf } from './table-days.ts';
import { headOf, type Field } from './table-heads.ts';
import { amountOf, isAmount } from './table-numbers.ts';

/** Most lists have a line for each visit. Here, those that lie on their side are turned until they have one as well. */

export interface Placed extends Pick<Line, 'at' | 'cells'> {
  /** It has the names of the columns, however they sound. */
  isHead?: boolean;
}

export const turned = (lines: readonly Placed[]): readonly Placed[] => fromCards(lines) ?? fromColumns(lines) ?? fromGrid(lines) ?? lines;

const filledOf = ({ cells }: Pick<Line, 'cells'>): string[] => cells.filter(Boolean);
const isDayName = (label: string) => headOf(label).means[0] === 'day';
const isWholeDay = (cell: string) => (({ month, pair }) => month ?? pair)(dayOf(cell) ?? {}) !== undefined;
const lined = (first: string | undefined, more: string) => (first ? `${first}, ${more}` : more);

/** 'Mileage' next to '84,207', or 'Mileage: 84,207'. */
function pairOf(line: Placed): [label: string, value: string] | null {
  const [first = '', second = '', ...others] = filledOf(line);
  const [label = '', value = ''] = second ? [first.replace(/\s*:$/, ''), second] : (/^([^:]{2,30}):\s*(\S.*)$/.exec(first)?.slice(1) ?? []);
  return value && others.length === 0 && label.length <= 30 && /^\p{L}/u.test(label) ? [label, value] : null;
}

/** 'Date', 'Mileage' and 'Work' below each other with what they were, and the same again for the next visit. */
function fromCards(lines: readonly Placed[]): Placed[] | null {
  const pairs = lines.map(pairOf);
  const count = (label: string) => pairs.filter((pair) => pair?.[0] === label).length;
  const day = pairs.find((pair) => pair && isDayName(pair[0]) && isWholeDay(pair[1]));
  if (!day || count(day[0]) < 2) return null;
  const from = pairs.findIndex((pair) => pair && count(pair[0]) === count(day[0]));
  const first = pairs[from]![0];
  const cards: { at: number; said: Map<string, string> }[] = [];
  let strays = 0;
  for (let index = from; index < lines.length; index += 1) {
    const [line, pair] = [lines[index]!, pairs[index]];
    if (filledOf(line).length === 0 || (!pair && headOf(filledOf(line)[0]!).means.length > 0)) continue;
    if (!pair) strays += 1;
    if (pair?.[0] === first) cards.push({ at: line.at, said: new Map() });
    const { said } = cards.at(-1)!;
    const [label, value] = pair ?? ['Notes', filledOf(line).join(', ')];
    said.set(label, lined(said.get(label), value));
  }
  const labels = [...new Set(cards.flatMap(({ said }) => [...said.keys()]))];
  if (strays > cards.length || labels.length < 3) return null;
  return [...lines.slice(0, from), { at: lines[from]!.at, cells: labels, isHead: true }, ...cards.map(({ at, said }) => ({ at, cells: labels.map((label) => said.get(label) ?? '') }))];
}

/** A column for each visit, with 'Date', 'Mileage' and 'Oil change' in front of the lines. */
function fromColumns(lines: readonly Placed[]): Placed[] | null {
  const start = lines.findIndex((line, index) => {
    const [label = '', ...days] = filledOf(line);
    const isBare = !line.cells[0] && isWholeDay(label) && lines.slice(index + 1, index + 3).every(({ cells }) => /\p{L}/u.test(cells[0] ?? ''));
    return (isDayName(label) || isBare) && days.length > 1 && days.every((cell) => isWholeDay(cell) || /^total/i.test(cell));
  });
  if (start < 0) return null;
  const { at, cells: days } = lines[start]!;
  const columns = days.flatMap((cell, column) => (isWholeDay(cell) ? [column] : []));
  // 'Visit' or 'Shop' can stand above the days, but a title has nothing beside it.
  const above = lines.slice(0, start).findLastIndex(({ cells }) => !cells[0] || !columns.some((column) => cells[column]));
  const block = lines.slice(above + 1).filter((line) => filledOf(line).length > 0);
  const isInside = ({ cells }: Placed) => columns.some((column) => cells[column]);
  const inside = block.filter(isInside);
  if (inside.length < 2) return null;
  const labels = inside.map(({ cells }) => cells[0] || (cells === days ? 'Date' : ''));
  const visits = columns.map((column) => ({ at, cells: inside.map(({ cells }) => cells[column] ?? '') }));
  return [...lines.slice(0, above + 1), { at, cells: labels, isHead: true }, ...visits, ...block.filter((line) => !isInside(line))];
}

/** A line for each job and a day in every cell: when it was done the first time, the second time and so on. */
function fromGrid(lines: readonly Placed[]): Placed[] | null {
  const isRow = (line: Placed) => {
    const [name = '', ...days] = filledOf(line);
    return days.length > 0 && /\p{L}{3}/u.test(name) && dayOf(name) === null && days.every(isWholeDay);
  };
  const from = lines.findIndex(isRow);
  const rows = lines.slice(from).filter((line) => filledOf(line).length > 0);
  if (from < 0 || rows.length < 2 || !rows.every(isRow) || !rows.some((line) => filledOf(line).length > 2)) return null;
  const head = lines.slice(0, from).findLast((line) => filledOf(line).length > 0);
  const columns = [...new Set(rows.flatMap(({ cells }) => cells.flatMap((cell, column) => (isWholeDay(cell) ? [column] : []))))];
  const names = columns.map((column) => head?.cells[column] ?? '');
  const areCars = names.length > 1 && names.every(carOver);
  // 'Last done' and 'Next due' are different things.
  const isAlike = areCars || names.every((name) => headOf(name).means.length === 0 || (isDayName(name) && name.replace(/\W*\d+$/, '') === names[0]!.replace(/\W*\d+$/, '')));
  if (!isAlike) return null;
  const all = rows.flatMap(({ at, cells }) => columns.flatMap((column, index) => (cells[column] ? [{ at, cells: [dayUnder(names[index]!, cells[column]), filledOf({ cells })[0]!, remarkOf(names[index]!)] }] : [])));
  return [...lines.slice(0, from).filter((line) => line !== head || filledOf(line).length < 2), { at: head?.at ?? rows[0]!.at, cells: ['Date', 'Service', areCars ? 'Car' : 'Notes'], isHead: true }, ...all];
}

/** '3/14' below '2019' */
const dayUnder = (name: string, cell: string): string => (/^(?:19|20)\d\d$/.test(name) && dayOf(cell)?.year === undefined ? `${cell}${/[a-z]/i.test(cell) ? ', ' : '/'}${name}` : cell);
const remarkOf = (name: string): string =>
  isAmount(name) && amountOf(name)!.value >= 500 && !/^(?:19|20)\d\d$/.test(name) ? `Due at ${name}` : /^(?:\D{0,8}\d{1,4}(?:st|nd|rd|th)?|(?:first|second|third|fourth|fifth|sixth)(?: \w+)?)$/i.test(name) || isDayName(name) ? '' : name;

const KIND = /^(?:(?:car|auto|vehicle|total) )?(?:gas(?:oline)?|fuel|petrol|diesel|charging|insurance|repairs?|maint(?:enance)?|servic(?:e|ing)|registration|reg|dmv|tags|taxes|tolls?|parking|wash(?:es|ing)?|detailing|tires?|oil(?: changes?)?|payments?|note|loan|lease|tickets?|fines?|inspections?|smog|emissions?|parts|accessories|upgrades?|mods?|other|misc(?:ellaneous)?|fees)$/;
const GAS = /\b(?:gas(?:oline)?|fuel|petrol|diesel|charging)$/;
const isSum = ({ cells }: Line) => cells.some((cell) => /^(?:grand |sub-?)?(?:totals?|sum|average|avg|mean|ytd)\b/i.test(cell));
/** What goes for everything in a line, and not only for its first amount. */
const FOR_ALL: readonly Field[] = ['day', 'date', 'month', 'year', 'odometer', 'car', 'make', 'model', 'car-year'];

/** What was spent each month, with a column for gas, one for repairs and so on. Each amount becomes a line of its own. */
export function byKind(table: Table, comma: boolean): Table {
  const { heads, lines } = table;
  const amount = (line: Line, column: number) => (isAmount(line.cells[column] ?? '') ? amountOf(line.cells[column]!, comma)!.value : 0);
  const isMoney = (column: number) => lines.some((line) => amount(line, column) > 0) && lines.every(({ cells }) => !cells[column] || isAmount(cells[column]));
  const kinds = heads.flatMap(({ words }, column) => (KIND.test(words) && isMoney(column) ? [column] : []));
  const gas = kinds.find((column) => GAS.test(heads[column]!.words));
  const isByMonth = heads.some(({ means }) => means[0] === 'month');
  const isFuelLog = heads.some(({ means, words }, column) => (means[0] === 'price' || means[0] === 'economy' || means[0] === 'volume') && words !== '' && !kinds.includes(column));
  if (kinds.length < 2 || isFuelLog || (gas === undefined && !isByMonth)) return table;
  const wholes = heads.flatMap(({ means }, column) => (means[0] === 'cost' && !kinds.includes(column) ? [column] : []));
  const sums = lines.filter((line) => wholes.some((column) => Math.abs(kinds.reduce((sum, kind) => sum + amount(line, kind), 0) - amount(line, column)) < 0.02));
  const looksPaid = gas === undefined || lines.filter((line) => amount(line, gas) >= 20 || /\p{Sc}|[.,]\d\d$/u.test(line.cells[gas] ?? '')).length * 2 > lines.filter((line) => line.cells[gas]).length;
  if (wholes.length > 0 ? sums.length * 2 <= lines.length : !looksPaid) return table;
  const others = heads.flatMap((_, column) => (kinds.includes(column) || wholes.includes(column) ? [] : [column]));
  const apart = lines.flatMap((line) => {
    const paid = isSum(line) ? [] : kinds.filter((column) => amount(line, column) > 0);
    const own = (isFirst: boolean) => others.map((column) => (isFirst || FOR_ALL.includes(heads[column]!.means[0]!) ? (line.cells[column] ?? '') : ''));
    return paid.length === 0 ? [{ ...line, cells: own(true) }] : paid.map((column, index) => ({ ...line, cells: [...own(index === 0), heads[column]!.text, line.cells[column]!] }));
  });
  return { ...table, heads: [...others.map((column) => heads[column]!), headOf('Expense'), headOf('Cost')], lines: apart };
}

/** What stands below 'Civic miles' or 'Cost (truck)'. */
const SAYS: readonly [head: string, is: RegExp][] = [
  ['Mileage', /\b(?:miles|mileage|odo(?:meter)?|mi|kms?)\b/i], ['Cost', /\b(?:costs?|price|paid|spent|amount|expenses?)\b|\p{Sc}/iu], ['Date', /\b(?:date|day|when)\b/i], ['Work', /\b(?:work|service|maintenance|what)\b/i],
];

/** The car that a column is about, and what else its heading says. 'Truck #' is only the number of one. */
function carOver(text: string): { name: string; says: string | undefined } | undefined {
  const [head, is] = SAYS.find(([, one]) => one.test(text)) ?? [];
  const called = /#|\b(?:no|number|id)\b/i.test(text) ? undefined : calledIn(is ? text.replace(is, ' ') : text);
  return called && called.is !== 'maybe' ? { name: called.name, says: head } : undefined;
}

/** The same for a column that is only called 'Civic'. `undefined` if it has nothing but marks. */
function saysBelow(cells: readonly string[]): string | undefined {
  if (cells.every((cell) => /^(?:x+|[✓✔☑]|yes|y|1)$/i.test(cell))) return undefined;
  if (cells.every(isWholeDay)) return 'Date';
  if (!cells.every(isAmount)) return 'Work';
  const middle = cells.map((cell) => amountOf(cell)!.value).sort((a, b) => a - b)[cells.length >> 1]!;
  return middle >= 1500 && !cells.some((cell) => /\p{Sc}|[.,]\d\d$/u.test(cell)) ? 'Mileage' : 'Cost';
}

/** What was only paid or read once, even if a line is about two cars. */
const ONCE: readonly Field[] = ['cost', 'share', 'odometer', 'volume', 'price'];

/** A column for each car, with what it has cost, what its odometer said or what was done. Each car gets a line of its own. */
export function byCar(table: Table): Table {
  const { heads, lines } = table;
  const own = heads.flatMap(({ text }, column) => {
    const cells = lines.flatMap((line) => line.cells[column] || []);
    const car = text && cells.length > 0 ? carOver(text) : undefined;
    return car ? [{ column, name: car.name, field: car.says ?? saysBelow(cells) }] : [];
  });
  const names = [...new Set(own.map(({ name }) => name))];
  if (names.length < 2) return table;
  const amount = (line: Line, column: number) => (isAmount(line.cells[column] ?? '') ? amountOf(line.cells[column]!)!.value : 0);
  const sumOf = (numbers: readonly number[]) => numbers.reduce((sum, one) => sum + one, 0);
  const paid = own.filter(({ field }) => field === 'Cost').map(({ column }) => column);
  const isWhole = (column: number) => paid.length > 0 && heads[column]!.means[0] === 'cost' && lines.every((line) => Math.abs(sumOf(paid.map((one) => amount(line, one))) - amount(line, column)) < 0.02);
  const others = heads.flatMap((_, column) => (own.some((one) => one.column === column) || isWhole(column) ? [] : [column]));
  const fields = [...new Set(own.flatMap(({ field }) => field ?? []))];
  const sofar = paid.map(() => 0);
  const apart = lines.flatMap((line, index) => {
    // What each car has cost by then, with nothing beside it
    const isSumLine = index > 1 && others.every((column) => !line.cells[column]) && paid.some((column, at) => amount(line, column) > 0 && Math.abs(sofar[at]! - amount(line, column)) < 0.02);
    if (isSum(line) || isSumLine) return [];
    paid.forEach((column, at) => (sofar[at] = sofar[at]! + amount(line, column)));
    const told = names.filter((name) => own.some((one) => one.name === name && line.cells[one.column]));
    const isShared = told.length > 1 && others.some((column) => heads[column]!.means[0] === 'cost' && line.cells[column]);
    return (told.length > 0 ? told : ['']).map((name, car) => {
      const said = fields.map((field) => line.cells[own.find((one) => one.name === name && one.field === field)?.column ?? -1] ?? '');
      const once = others.map((column) => (car > 0 && ONCE.includes(heads[column]!.means[0]!) ? '' : (line.cells[column] ?? '')));
      return { ...line, cells: [...once, name, ...said, isShared && car === 0 ? `Cost is for ${told.join(' and ')}` : ''] };
    });
  });
  return { ...table, heads: [...others.map((column) => heads[column]!), headOf('Car'), ...fields.map(headOf), headOf('Notes')], lines: apart };
}
