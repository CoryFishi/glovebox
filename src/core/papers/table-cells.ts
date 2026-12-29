import { toKm } from '../format.ts';
import type { Money } from '../records.ts';
import type { About } from './paper.ts';
import type { Sheet } from './table-columns.ts';
import { dayOf } from './table-days.ts';
import type { Facts } from './table-facts.ts';
import type { Field, Head } from './table-heads.ts';
import type { Item } from './table-items.ts';
import { amountOf, currencyIn, distanceIn, isAmount, moneyOf, type Amount } from './table-numbers.ts';
import { upper } from './table-title.ts';
import type { Told } from './table-work.ts';

/** Reads the cells of one line: what its odometer said, what was paid, and whatever is left over. */

export interface Place {
  sheet: Sheet;
  facts: Facts;
  about: About;
  /** The file writes '46,301' for a bit more than 46. */
  comma: boolean;
  /** `workIn` that remembers what it has seen, because a log says 'Oil change' again and again. */
  told: (words: string) => Told;
}

/** A line on its way to becoming an entry. */
export interface Work {
  item: Item;
  cells: Reader;
  on: string | undefined;
  unsure: string[];
  place: Place;
}

/** These say something about the other cells, or are read for every line anyway. */
const SILENT: readonly Field[] = ['nothing', 'economy', 'day', 'date', 'month', 'year', 'distance-unit', 'volume-unit', 'currency', 'income', 'template', 'full', 'partial', 'missed', 'car', 'make', 'model', 'car-year'];
/** Columns that hold a number which only the app itself can read. */
const CODES: Readonly<Record<string, RegExp>> = { 'Fuel Log': /^recurrence$/, Fuelio: /^fuel type$/, LubeLogger: /^initial odometer$/, Spritmonitor: /^(?:tires|roads|driving style|fuel)$/ };

export type Reader = ReturnType<typeof readerOf>;
/** Remembers which cells were used, so that nothing gets lost. */
export function readerOf({ cells }: Pick<Item, 'cells'>, { heads, fields }: Sheet, from: string | undefined) {
  const used = new Set<number>();
  const isCode = (column: number) => !!from && /^-?\d+$/.test(cells[column]!) && (CODES[from]?.test(heads[column]!.words) ?? false);
  // 'Date In' says nothing new if the car was ready on the same day.
  const isSameDay = (column: number) => cells[column] === cells[fields.indexOf('day')] && dayOf(cells[column]!) !== null;
  const columns = (field: Field) => fields.flatMap((one, column) => (one === field && cells[column] && !isCode(column) ? [column] : []));
  const take = (field: Field) => columns(field).map((column) => {
    used.add(column);
    return { head: heads[column]!, cell: cells[column]! };
  });
  return {
    has: (field: Field) => columns(field).length > 0,
    take,
    is: (field: Field): string => take(field)[0]?.cell ?? '',
    headOf: (field: Field): Head | undefined => heads[fields.indexOf(field)],
    /** With its heading: 'Payment: Visa' */
    said: (...all: Field[]): string[] => all.flatMap((field) => take(field).flatMap(({ head, cell }) => (isEmpty(cell) ? [] : [labelled(head, cell)]))),
    /** All that nobody has asked for. */
    rest: (): string[] => cells.flatMap((cell, column) => {
      const field = fields[column];
      if (!cell || used.has(column) || field === undefined || SILENT.includes(field) || isCode(column) || isSameDay(column)) return [];
      return isEmpty(cell) ? [] : [labelled(heads[column]!, cell)];
    }),
  };
}

const isEmpty = (cell: string) => /^(?:0+(?:[.,]0+)?|no|false|-1)$/i.test(cell);

export function labelled({ text, words }: Pick<Head, 'text' | 'words'>, cell: string): string {
  // 'RepeatOdo' and 'partial_fuelup' are names for computers.
  const name = /[a-z][A-Z]|_/.test(text.replace(/kWh/g, '')) ? upper(words) : text.replace(/\s*\(optional\)|\s*:$/gi, '');
  return name ? `${name}: ${cell}` : cell;
}

/** What has no field of its own, each piece on its own line. */
export function textOf(work: Work, pieces: readonly (string | undefined | false)[]): string | undefined {
  const all = [...pieces, vagueDay(work), ...dueOf(work), ...work.cells.rest()];
  return [...new Set(all.filter((piece): piece is string => !!piece).map((piece) => piece.trim()))].join('\n') || undefined;
}

export const isOn = (cell: string) => /^(?:1|x+|y|yes|true|✓|✔|☑|ja|s[ií]|sim|tak|oui)$/i.test(cell);

/** The day as it stood there, if the log can't say it as exactly. There is no February 31. */
function vagueDay({ item: { day }, cells, on, unsure }: Work): string | undefined {
  const isCut = on?.length === 7 && unsure.includes('on') && (day?.date ?? day?.pair) !== undefined;
  const field = cells.has('day') ? 'day' : 'date';
  const cell = cells.is(field);
  return cell && (isCut || (field === 'day' && (!day || dayOf(cell)?.isVague))) ? labelled(cells.headOf(field)!, cell) : undefined;
}

/** When it is due again. Apps repeat the day of the visit there if nobody has set anything. */
function dueOf({ cells, on, place }: Work): string[] {
  return [...cells.take('due'), ...cells.take('every')].flatMap(({ head, cell }) => {
    const isUnset = /^0+(?:\.0+)?$/.test(cell) || (place.facts.from !== undefined && on !== undefined && (writtenDay(cell) ?? '9') <= on);
    return isUnset ? [] : [labelled(head, cell)];
  });
}

/** '2025-03' if a cell has a day with its year and month. */
export function writtenDay(cell: string): string | undefined {
  const { year, month, date } = dayOf(cell) ?? {};
  return year && month ? [year, month, ...(date ? [date] : [])].map((part) => String(part).padStart(2, '0')).join('-') : undefined;
}

export interface Stand {
  km?: number;
  /** Its words, if they say more: '~84k' */
  said?: string | undefined;
}

/** What an odometer said. None shows thousandths, but some people write '84.207'. */
export function readingOf(cell: string, comma: boolean): Amount | null {
  const amount = isAmount(cell) ? amountOf(cell, comma) : null;
  return amount && /^\D*\d{1,3}\.\d{3}\D*$/.test(cell) && !Number.isInteger(amount.value) ? { ...amount, value: Math.round(amount.value * 1000) } : amount;
}

/** No odometer has more digits. */
const MOST = 9_999_999;
export function standOf({ cells, place: { comma, facts } }: Work, field: Field = 'odometer'): Stand {
  const cell = cells.is(field);
  if (!cell || /^\W*0*\W*$/.test(cell)) return {};
  const head = cells.headOf(field)!;
  const amount = readingOf(cell, comma);
  if (!amount || amount.value <= 0 || amount.value > MOST) return amount?.value === 0 ? {} : { said: labelled(head, cell) };
  const unit = distanceIn(amount.words) ?? distanceIn(cells.is('distance-unit')) ?? head.distance ?? facts.distance;
  const whole = amount.value < 1000 && /\bx ?1,?000\b|\(k\)|thousand/i.test(head.text) ? amount.value * 1000 : amount.value;
  return { km: toKm(whole, unit === 'mi' ? 'us' : 'metric'), said: amount.isRough && /[~≈?]|about|around|approx|ish|est/i.test(cell) ? labelled(head, cell) : undefined };
}

export interface Paid {
  cost?: Money | undefined;
  said: (string | undefined)[];
}

const FREE = /^(?:free|n\/?c|no (?:charge|cost)|gratis|complimentary|comped)\b/i;
/** What a line cost. Without a total, its parts are added up. */
export function costOf({ cells, place }: Work): Paid {
  const { sheet, comma, about, facts } = place;
  const usual = currencyIn(cells.is('currency').toUpperCase(), about.currency) ?? about.currency;
  const read = (cell: string, head: Head) => {
    const money = moneyOf(cell, currencyIn(head.text, usual) ?? usual, comma);
    return money && sheet.isMinus ? { ...money, amount: -money.amount } : money;
  };
  const cell = cells.is('cost');
  const head = cells.headOf('cost')!;
  const total = cell ? read(cell, head) : null;
  const parts = [...cells.take('share'), ...cells.take('job').filter(({ cell: one }) => isPrice(one))].map((part) => ({ ...part, money: read(part.cell, part.head) }));
  // A single price below 'Oil change' is what all of it cost.
  const isAll = parts.length === 1 && !cell && sheet.fields.includes('job');
  const said = parts.filter(({ cell: one, money }) => !isAll && one !== cell && money?.amount !== 0).map((part) => labelled(part.head, part.cell));
  if (FREE.test(cell)) return { cost: { amount: 0, currency: usual }, said: [...said, /\s\S+\s/.test(cell) && labelled(head, cell)].map((one) => one || undefined) };
  if (cell && !total) return { said: [...said, labelled(head, cell)] };
  const shares = parts.flatMap(({ money }) => money ?? []);
  if (!total && shares.length === 0) return { said };
  const amount = total?.amount ?? Math.round(shares.reduce((sum, one) => sum + one.amount, 0) * 100) / 100;
  // An app writes 0 if nobody has typed a price. Whoever keeps a list of their own means it.
  if (amount === 0 && facts.from) return { said };
  const isMore = /[a-z]{2}/i.test(cell.replace(/\b(?:usd|cad|eur|gbp|dollars?|bucks|euros?|total|paid|cash)\b/gi, ''));
  return { cost: { amount, currency: (total ?? shares[0])!.currency }, said: [...said, isMore ? labelled(head, cell) : undefined] };
}

export const isPrice = (cell: string) => isAmount(cell) && !/^[01]$/.test(cell);
