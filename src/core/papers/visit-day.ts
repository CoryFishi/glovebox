import { daysBetween } from '../days.ts';
import { namesPart } from './job-words.ts';
import type { About, Said } from './paper.ts';
import { above, before, CLEAR, clearness, LEGIBLE, piecesAt, says, saysLast, saysOnly, type Label, type Line, type Place } from './visit-lines.ts';

/** On which day the work was done. A paper has many days, and the words next to them tell which one counts. */

export interface Day extends Place {
  value: string;
  /** The same digits the other way round: 3/4 can be in March or in April. */
  other?: string;
  /** How likely it is the day of the work, 0 if it is about something else. */
  rank: number;
  /** The marks between its parts are missing or were read as digits, or there is a gap in it. */
  isGuess?: boolean;
}

const DIGIT = '[\\dOoDQIl|SBZ]';
const MONTH = '(?<month>jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|[o0]ct(?:[o0]ber)?|n[o0]v(?:ember)?|dec(?:ember)?)';
const YEAR = `(?<year>(?:19|20|2[Oo])${DIGIT}{2}|['’]?${DIGIT}{2})`;
/** 'DATE06/21/26' has lost its space. */
const START = '(?:(?<![\\w.,/-])|(?<=\\b[Dd][Aa][Tt][Ee]))';
const FORMATS: readonly RegExp[] = [
  new RegExp(`(?<![\\w.,/-])(?<year>20${DIGIT}{2}) ?([-/.]) ?(?<second>${DIGIT}{1,2}) ?\\2 ?(?<first>${DIGIT}{1,2})(?!\\d|[/-]\\d)`, 'g'),
  new RegExp(`${START}(?<first>${DIGIT}{1,2}) ?([/.-]) ?(?<second>${DIGIT}{1,2}) ?\\2 ?${YEAR}(?!\\d|[/-]\\d|\\.\\d)`, 'g'),
  new RegExp(`(?<![a-z])${MONTH}[. ]*(?<first>${DIGIT}{1,2})(?:st|nd|rd|th)?[, .]+${YEAR}(?!\\d|[:/-]\\d)`, 'gi'),
  new RegExp(`(?<![\\w.,/-])(?<first>${DIGIT}{1,2})(?:st|nd|rd|th)?[-. /]*(?:of )?${MONTH}[-,. /]*${YEAR}(?!\\d|[:/-]\\d)`, 'gi'),
];
/** A day as people write it, for rules that only have to look past it. */
export const ANY_DAY = '\\d{1,4}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?|(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{1,2} (?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\\.?(?:,? \\d{4})?';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const digitsOf = (text = '') => text.replace(/[^\dOoDQIl|SBZ]/g, '').replace(/[OoDQIl|SBZ]/g, (sign) => ({ I: '1', l: '1', '|': '1', S: '5', B: '8', Z: '2' })[sign] ?? '0');

/** `null` if the calendar has no such day. */
function written(year: string, month: number, day: number): string | null {
  const full = year.length === 2 ? `20${year}` : year;
  const date = new Date(Date.UTC(Number(full), month - 1, day));
  if (month < 1 || month > 12 || date.getUTCMonth() !== month - 1) return null;
  return `${full}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** What makes a day the one that counts, the strongest first. Before those stands what makes it another one. */
const OTHER_DAYS = says(
  'next', 'due', 'expires', 'expire', 'expiration', 'exp', 'exp date', 'valid', 'until', 'thru', 'good through', 'come back', 'warranty', 'warr', 'warr exp', 'birth', 'dob', 'date of birth', 'in service', 'in service date',
  'prod date', 'production', 'production date', 'build date', 'built', 'original purchase', 'last service', 'last visit', 'last', 'shipped', 'shipped on', 'ships', 'arriving', 'arrives', 'estimated delivery', 'orig', 'orig inv', 'orig invoice', 'original invoice', 'original sale', 'original order', 'original receipt', 'previous', 'prior', 'since', 'date of loss', 'loss date', 'loss', 'accident', 'incident', 'compliant', 'first registered',
  'rev', 'revised', 'revision', 'established', 'mfg', 'manufactured', 'dot', 'tags', 'registration', 'approved', 'authorized', 'revised estimate', 'original estimate', 'offer', 'coupon', 'recall', 'first use', 'renewal', 'license', 'member since', 'appointment for', 'follow up',
);
/** These only count right in front of the day: 'or 12/18/2026', but 'Paid by Visa'. */
const OTHER_ENDS = saysLast('by', 'or', 'before', 'sold', 'date sold', 'sold on', 'sold date');
/** The day the car was handed over, be it after a repair or when it was new. */
const HANDED_OVER = says('delivered', 'delivery', 'delivery date', 'del date', 'date delivered');
const LABELS: readonly [rule: RegExp, rank: number][] = [
  [says('date completed', 'completed', 'completed on', 'completion date', 'date closed', 'closed', 'close date', 'closed on', 'finished', 'finish date', 'ready', 'date out', 'out date', 'time out', 'picked up', 'date of service', 'service date', 'date serviced', 'serviced on', 'performed on', 'date performed', 'work date', 'repair date', 'date of repair', 'installed on', 'install date', 'test date', 'date tested', 'inspection date', 'date of inspection', 'inspected on'), 5],
  [saysOnly('out', 'done', 'complete'), 5],
  [says('invoice date', 'inv date', 'date invoiced', 'invoiced', 'invoiced on', 'date of invoice', 'bill date', 'billing date', 'receipt date', 'transaction date', 'trans date', 'tran date', 'sale date', 'date of sale', 'purchase date', 'date of purchase'), 5],
  [says('date paid', 'paid on', 'payment date', 'paid', 'payment received', 'posted', 'posted on'), 4],
  // Dealers print old orders again: 'Page 1, Created: 11/12/2026 09:14 AM'
  [/(?<![a-z])page[^a-z]+created/, 1],
  [says('printed', 'print date', 'printed on', 'date printed', 'reprinted', 'reprint'), 1],
  [says('written by', 'prepared by', 'created by', 'estimated by', 'estimator', 'service writer'), 1.5],
  [saysOnly('in'), 1.5],
  [says('opened', 'open date', 'date opened', 'ro date', 'r.o. date', 'date in', 'in date', 'time in', 'written', 'date written', 'received', 'date received', 'arrived', 'drop off', 'dropped off', 'started', 'start date', 'check in', 'checked in', 'work order date', 'wo date'), 1.5],
  // On these the car wasn't there yet.
  [says('created', 'date created', 'created on', 'appointment', 'appt', 'scheduled', 'requested', 'called'), 1.4],
  // Shops often need longer than they promised.
  [says('promised', 'promise date', 'promised by', 'promise time', 'promised time', 'promise', 'promised date', 'promised for'), 1.1],
  [says('date', 'dated', 'today', 'date time', 'date and time', 'issued', 'date issued', 'order date', 'ordered', 'placed', 'visit date', 'date of visit', 'your visit', 'estimate date', 'date of estimate', 'quote date'), 4],
  [says('effective', 'effective date', 'policy period', 'term begins'), 1.2],
];
export const [OPENED, CREATED] = [1.5, 1.4];
/** 'Tires were installed on 12/02/2025': only a paper without any other day is from that one. */
const TOLD = 1.3;
const TIME = /(?<!\d)(?:[01]?\d|2[0-3])[:.][0-5]\d(?:[:.][0-5]\d)?(?: ?[ap]\.?m?\b)?/i;

export function daysIn(lines: readonly Line[], { today, dayFirst }: About): Day[] {
  const days = lines.flatMap((line) => {
    const found: (Place & Numbers & { month?: number | undefined })[] = [];
    FORMATS.forEach((format, index) => {
      for (const match of line.text.matchAll(format)) {
        const { first, second, month, year } = match.groups!;
        const place = { line, from: match.index, to: match.index + match[0].length };
        if (!/\d/.test(year!) || match[0].replace(/\D/g, '').length < (month ? 2 : 3) || found.some(({ from, to }) => from < place.to && place.from < to)) continue;
        found.push({ ...place, isGuess: isTorn(place, first!, year!), first: Number(digitsOf(first)), second: Number(digitsOf(second)), year: digitsOf(year), isYearFirst: index === 0, month: month && MONTHS.indexOf(month.toLowerCase().replaceAll('0', 'o').slice(0, 3)) + 1 || undefined });
      }
    });
    for (const match of line.digits.matchAll(/(?<![\w.,/-])\d[\d/]{5,9}(?![\w.,/-])/g)) {
      const place = { line, from: match.index, to: match.index + match[0].length };
      const isDate = found.every(({ from, to }) => to <= place.from || place.to <= from) && rankOf(lines, place) >= 4;
      if (isDate) found.push(...unmarked(match[0]).filter(({ first, second }) => first <= 31 && second <= 31).slice(0, 1).map((numbers) => ({ ...place, ...numbers })));
    }
    return found;
  });
  const isPlain = days.filter(({ month, isYearFirst, isGuess }) => month === undefined && !isYearFirst && !isGuess);
  // One day after the twelfth tells how the whole paper writes them.
  const settled = isPlain.some(({ first, second }) => first > 12 && second <= 12) ? true : isPlain.some(({ first, second }) => second > 12 && first <= 12) ? false : undefined;
  const isDayFirst = settled ?? dayFirst ?? false;
  const read = days.flatMap(({ line, from, to, first, second, month, year, isYearFirst, isGuess }) => {
    const ways = month !== undefined ? [written(year, month, first)] : isYearFirst || !isDayFirst ? [written(year, isYearFirst ? second : first, isYearFirst ? first : second), written(year, second, first)] : [written(year, second, first), written(year, first, second)];
    const possible = ways.filter((day) => day !== null);
    const value = possible.find((day) => day <= today) ?? possible[0];
    if (!value) return [];
    const isOpen = month === undefined && !isYearFirst && settled === undefined && possible.length > 1 && possible[0] !== possible[1] && possible.every((day) => day <= today) && dayFirst === undefined;
    const place = { line, from, to };
    return [{ ...place, value, ...(isOpen && { other: possible.find((day) => day !== value)! }), ...(isGuess && { isGuess }), rank: value > today || value < '1980' ? 0 : rankOf(lines, place) }];
  });
  const isBackSoon = ({ value }: Day) => read.some(({ rank, value: came }) => (rank === OPENED || rank === CREATED) && value >= came && daysBetween(came, value) < 120);
  return read.map((day) => (day.rank < 0 ? { ...day, rank: isBackSoon(day) ? 5 : 0 } : day));
}

/** '1 2/14/2026' was in December, and '03/14/20 26' not in 2020. */
const isTorn = (place: Place, first: string, year: string): boolean =>
  place.line.isPhoto && ((first.length === 1 && /(?<!\d)[0-3] $/.test(place.line.digits.slice(0, place.from))) || (/^(?:19|20)$/.test(digitsOf(year)) && /^ \d\d(?![\d:])/.test(place.line.digits.slice(place.to))));

interface Numbers {
  first: number;
  second: number;
  year: string;
  isYearFirst: boolean;
  isGuess?: boolean;
}

/** '07292025', and '7129125' for 7/29/25, because a slash looks like a one. */
function unmarked(text: string): Numbers[] {
  const [, year = '', month = '', day = ''] = /^(20\d\d)([01]\d)([0-3]\d)$/.exec(text) ?? [];
  if (year) return [{ first: Number(day), second: Number(month), year, isYearFirst: true }];
  const [, first = '', second = '', last = ''] = /^([01]\d)([0-3]\d)(20\d\d)$/.exec(text) ?? [];
  if (last) return [{ first: Number(first), second: Number(second), year: last, isYearFirst: false }];
  return [/^(\d\d?)[1/](\d\d?)[1/](\d\d|20\d\d)$/, /^(\d\d)[1/](\d\d?)[1/](\d\d|20\d\d)$/, /^(\d\d)(\d\d)(\d\d)$/].flatMap((form) => {
    const [, one, two, three = ''] = form.exec(text) ?? [];
    return three ? [{ first: Number(one), second: Number(two), year: three, isYearFirst: false, isGuess: true }] : [];
  });
}

/** 'Sold to: Dana Whitlock' in the column before says nothing about a day. */
const isFilled = ({ text, where, place }: Label, day: Place): boolean => (where === 'above' || place.to < day.from) && /[a-z][^:]*:\s*\S/i.test(text) && !/:\s*$/.test(text);
const WEEKDAY = /(?<![a-z])(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|frl|sat(?:ur)?|sun)(?:day)?[^a-z]*$/;

/** Whether it is in the middle of a sentence, behind the name of a part or behind 'On'. 'Battery test date' and 'Installed on' are labels. */
function isInSentence({ line, from }: Place): boolean {
  const cell = line.cells.find((one) => one.from <= from && from <= one.to);
  const words = line.text.slice(cell?.from ?? from, from);
  return !/(?::|\bdate)\s*$/i.test(words) && (/^\s*(?:[a-z]{2}|(?:Back |BACK )?O[Nn]\s+$)/.test(words) || namesPart(words));
}

/** -1 if it is the day when the car was handed over. */
function rankOf(lines: readonly Line[], place: Place): number {
  const rank = labeled(lines, place);
  return rank > TOLD && isInSentence(place) ? TOLD : rank;
}

function labeled(lines: readonly Line[], place: Place): number {
  const words = [before(place), above(lines, place)];
  // Browsers print the day under the address of the page.
  if (/https?:\/\//.test(place.line.text) && !/^(?!.*https?:).*[a-z]{4}/i.test(words[0]?.text ?? '')) return 1;
  for (const [index, label] of words.entries()) {
    if (!label || isFilled(label, place)) continue;
    // 'Next service due' reaches further than 'Date', and whatever is named after another day isn't this one.
    const near = label.shape.replace(/^.*\d{3}[^a-z]*(?=[a-z].*[a-z])/, '').replace(WEEKDAY, '');
    const rank = LABELS.find(([rule]) => rule.test(near))?.[1];
    if (OTHER_ENDS.test(near) || (OTHER_DAYS.test(label.shape) && !(rank !== undefined && rank >= 5 && !OTHER_DAYS.test(near)))) return 0;
    if (HANDED_OVER.test(near)) return -1;
    if (rank === undefined) continue;
    return rank === 4 && index === 0 && isUnderNext(lines, place) ? 0 : rank;
  }
  if (isUnderNext(lines, place)) return 0;
  const isTimed = TIME.test(place.line.text.slice(Math.max(0, place.from - 12), place.from)) || TIME.test(place.line.text.slice(place.to, place.to + 14));
  return (place.line.middle < 0.4 ? 3 : 2) + (isTimed ? 0.5 : 0);
}

const NEXT = says('next service', 'next visit', 'next appointment', 'next oil change', 'next due', 'service due', 'due next', 'next maintenance', 'warranty', 'coupon', 'expires', 'recommended');

/** Whether the words above, not further than two lines, are a heading for something that is still to come. */
function isUnderNext(lines: readonly Line[], place: Place): boolean {
  const label = above(lines, place);
  return [label, label && above(lines, { ...label.place, to: label.place.to })].some((one) => one && NEXT.test(one.shape));
}

/** After how many months shops want to see a car again, and how long their warranties last. */
const AGAIN = [3, 6, 12, 24, 36];
/** 'June 18, 2026' and 'come back by 12/18/2026' prove each other. */
function isBackAfter({ value }: Day, later: Day): boolean {
  const [year = 0, month = 0, day = 0] = value.split('-').map(Number);
  return clearness(later) > LEGIBLE && !later.isGuess && AGAIN.some((months) => written(String(year + Math.floor((month - 1 + months) / 12)), ((month - 1 + months) % 12) + 1, day) === later.value);
}

/** Without a word next to them all days are alike, and the newest is the one of the paper. */
const isBare = ({ rank }: Day): boolean => rank >= 2 && rank < 4;
const areAlike = (a: Day, b: Day): boolean => (isBare(a) && isBare(b)) || (a.rank === TOLD && b.rank === TOLD);
const isReadable = (day: Day): boolean => clearness(day) > LEGIBLE && !day.isGuess;

/** An estimate is from the day it was written, and a work order from the day it was opened. `from` is the rank of the first of these that counts. */
export function dayOf(days: readonly Day[], about: About, from = Infinity): Said<string> | undefined {
  const byRank = (a: Day, b: Day) => (areAlike(a, b) ? Number(isReadable(b)) - Number(isReadable(a)) || Number(b.value > a.value) - Number(b.value < a.value) : 0) || b.rank - a.rank || clearness(b) - clearness(a);
  const possible = days.map((day) => (day.rank >= from && day.rank < 2 ? { ...day, rank: 4 } : day)).filter(({ rank }) => rank > 0).sort(byRank);
  const [best] = possible;
  if (!best) return undefined;
  const again = possible.filter((day) => day !== best && day.value === best.value);
  const others = possible.filter(({ value, rank }) => value !== best.value && rank > 1 && !(rank === TOLD && value < best.value));
  const rivals = others.filter(({ rank, value }) => rank >= best.rank - 1 && !(best.rank >= 5 && rank < 5 && Math.abs(daysBetween(value, best.value)) < 4));
  const clear = clearness(best);
  // An insurance card has no other day than the one from which it counts.
  const isPlaced = best.rank >= 4 || (others.length === 0 && (best.rank >= 2 || best.rank === TOLD || best.rank === 1.2));
  const isRead = clear > (again.length > 0 || days.some((day) => day.rank === 0 && isBackAfter(best, day)) ? LEGIBLE : CLEAR);
  const sure = isPlaced && isRead && !best.isGuess && rivals.length === 0 && !(best.other && about.units !== 'us');
  const or = [...new Set([...rivals.map(({ value }) => value), ...(best.other && !sure ? [best.other] : [])])];
  return { value: best.value, from: piecesAt(best), sure, ...(or.length > 0 && { or }) };
}
