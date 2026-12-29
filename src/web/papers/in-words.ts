import { formatOn } from '../../core/days.ts';
import { formatDistance, formatMoney, formatVolume, type Units } from '../../core/format.ts';
import { jobOf } from '../../core/jobs.ts';
import type { CarNow } from '../../core/now.ts';
import { isSpreadsheet } from '../../core/papers/file-type.ts';
import type { Question } from '../../core/papers/filing.ts';
import { sortedOut } from '../../core/papers/listed.ts';
import type { Matter } from '../../core/papers/matters.ts';
import type { Said, Visit } from '../../core/papers/paper.ts';
import type { Entry, Paper } from '../../core/records.ts';
import { listed, lower } from '../../core/words.ts';
import { ASKS, linesText } from '../scan/news.ts';

/** What is on a paper, in words. */

const NOUNS: Record<Visit['is'], string> = { work: 'Receipt', parts: 'Parts receipt', fuel: 'Fuel receipt', estimate: 'Estimate', other: 'Paper' };

export const kindOf = (matter: Matter): string => (matter.is === 'list' ? 'List' : NOUNS[matter.visit.is]);

/** The shop says best which receipt it is. The words of a spreadsheet aren't kept with it, so there its entries tell. */
export function titleIn(matters: readonly Matter[], { type }: Paper, entries: readonly Entry[]): string {
  if (isSpreadsheet(type)) return entries.length === 0 ? 'Spreadsheet' : entries.every(({ kind }) => kind === 'fuel') ? 'Fuel log' : 'Service history';
  const [first, ...others] = matters;
  if (!first) return 'Paper';
  if (others.length > 0) return `${matters.length} receipts`;
  if (first.is === 'list') return first.listed.every(({ kind }) => kind === 'fuel') ? 'Fuel log' : 'Service history';
  return first.visit.shop?.value ?? kindOf(first);
}

/** Half a word from a blurred line only confuses, so what wasn't clear stays out. */
const clear = <T,>(all: readonly (Said<T> | undefined)[]): T[] => all.flatMap((one) => (one?.sure ? [one.value] : []));

/** What was done, bought or offered. A long list ends after the second. */
export function whatOf({ is, jobs, others, parts, meant = [], liters }: Visit, units: Units): string {
  if (is === 'fuel') return clear([liters]).map((all) => formatVolume(all, units)).join();
  const done = [...clear(others), ...clear(jobs).flatMap((id) => jobOf(id)?.done ?? [])];
  const wanted = meant.flatMap((id) => jobOf(id)?.name ?? []);
  const all = is === 'estimate' ? (wanted.length > 0 ? wanted : done) : is === 'parts' ? clear(parts).map((part) => partWords(part).what) : done;
  const [first, second, ...more] = all;
  if (!first) return '';
  // Two parts of one kind can have commas of their own.
  const between = is === 'parts' ? '; ' : ', ';
  return [first, second && `${between}${is === 'parts' ? second : lower(second)}`, more.length > 0 && ` and ${more.length} more`].filter(Boolean).join('');
}

/** 'Gearhead Auto Supply, Dec 20, 2026, $81.95' */
export function factsOf(matter: Matter, withShop = true): string {
  if (matter.is === 'list') return `${matter.listed.length} entries`;
  const { shop, on, cost } = matter.visit;
  return [...(withShop ? clear([shop]) : []), ...clear([on]).map(formatOn), ...clear([cost]).map(formatMoney)].join(', ');
}

/** So many lines can be shown in full, and so many by their number. */
const [IN_FULL, BY_NUMBER] = [3, 12];
const LONGEST = 140;

/** Lines of a list that have no entry. Nothing else says where they went. */
export function leftOutTexts(matters: readonly Matter[], now: CarNow, units: Units): string[] {
  const lists = matters.flatMap((matter) => (matter.is === 'list' ? [matter] : []));
  const lines = lists.flatMap((list) => sortedOut(list.listed, now).left);
  const readings = lines.flatMap(({ kind, filled }) => (kind === 'mileage' ? [`${formatDistance(filled.odometer, units)} on ${formatOn(filled.on)}`] : []));
  const wrong = lines.filter(({ kind, filled }) => kind !== 'mileage' && 'on' in filled && filled.on);
  const days = [...new Set(wrong.flatMap(({ filled }) => ('on' in filled && filled.on ? formatOn(filled.on) : [])))];
  const unclear = lists.flatMap(({ left }) => left);
  const words = unclear.flatMap(({ text }) => (text ? `“${text.length > LONGEST ? `${text.slice(0, LONGEST - 1).trimEnd()}…` : text}”` : []));
  return [
    readings.length > 0 && `${readings.length > 3 ? `${readings.length} readings of the mileage` : listed(readings)} ${readings.length === 1 ? 'is left out, because it doesn’t' : 'are left out, because they don’t'} fit the others.`,
    wrong.length > 0 && `${linesText(wrong.map(({ written }) => written ?? { text: '' }), BY_NUMBER)} ${wrong.length === 1 ? 'is' : 'are'} left out, because ${days.length > 3 ? 'their days' : listed(days)} can’t be right.`,
    unclear.length > 0 && `${linesText(unclear, BY_NUMBER)} ${unclear.length === 1 ? 'wasn’t clear, so it isn’t' : 'weren’t clear, so they aren’t'} in the log${words.length > 0 && words.length <= IN_FULL ? `: ${listed(words)}` : ''}.${unclear.some(({ row }) => row) ? ` Put ${unclear.length === 1 ? 'it' : 'them'} right there, then add the file again.` : ''}`,
  ].filter((text) => text !== false);
}

/** 'Mar 14, 2023 to Nov 16, 2026' */
export function daysOf(matters: readonly Matter[]): string {
  const days = matters.flatMap((matter) => (matter.is === 'visit' ? clear([matter.visit.on]) : [])).sort();
  return [...new Set([days[0], days.at(-1)])].flatMap((day) => (day ? formatOn(day) : [])).join(' to ');
}

/** The number in front may be that of its maker: 'ACD PF47'. '5W-30' and '14MM' are no numbers of a part. */
const PART = /^(?<what>.*?\S)(?: (?<number>(?:[A-Z]{3} )?(?=\S*\d)(?!\d+W-?\d+(?:,|$)|\d+(?:MM|IN|QT|L)(?:,|$))[A-Z\d][A-Z\d./-]{3,}))?(?:, (?<amount>\d[\d.,/]*(?: ?[a-z]{1,8})?))?$/;

/** 'Oil 5W-30 12345616, 5' as people say it: '5 × Oil 5W-30'. The number is for whoever needs it. */
export function partWords(text: string): { what: string; number?: string | undefined } {
  const { what = text, number, amount } = PART.exec(text)?.groups ?? {};
  return { what: !amount || amount === '1' ? what : /^\d+$/.test(amount) ? `${amount} × ${what}` : `${what}, ${amount}`, number };
}

/** A receipt for parts doesn't say what they are for. */
export const askText = ({ ask }: Question, matter: Matter): string => (ask === 'work' && matter.is === 'visit' && matter.visit.is === 'parts' ? 'What are the parts for?' : ASKS[ask]);
