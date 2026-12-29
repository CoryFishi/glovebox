import type { Money } from '../records.ts';

export type Distance = 'mi' | 'km';
export type Volume = 'gal' | 'uk gal' | 'L' | 'kWh';

export interface Amount {
  value: number;
  /** What stands before and after it: '$', 'mi'. */
  words: string;
  /** Somebody only knew it roughly: '84k', '~84,000'. */
  isRough?: boolean;
}

const NUMBER = /(?<![\d.,])\d{1,3}(?:[,.'’ ]\d{3})+(?:[.,]\d+)?(?!\d)|\d+(?:[.,]\d+)?|[.,]\d+/;
const ROUGH = /[~≈?]|\b(?:about|around|approx\w*|ca|circa|est|estimated?|ish|roughly)\b\.?|(?<=\d|\s)(?:ish|\+\/-|±)/gi;

/**
 * The number in a cell with nothing but its unit next to it. `null` if there is none, or more than one. `comma` tells
 * that this file writes '46,301' for a bit more than 46.
 */
export function amountOf(cell: string, comma = false): Amount | null {
  const text = cell.replace(/[\s\u202f]+/g, ' ').trim();
  const bare = text.replace(ROUGH, '').replace(/\(\s*\)/g, '').trim();
  const found = NUMBER.exec(bare);
  if (!found) return null;
  const [before, after] = [bare.slice(0, found.index), bare.slice(found.index + found[0].length)];
  if (/\d/.test(before + after) || /^x+\b/i.test(after)) return null;
  const isMinus = /[-−–]\s*\p{Sc}?\s*$|\(\s*\p{Sc}?\s*$/u.test(before) || /^\s*[-−–]\s*$/.test(after);
  const isThousands = /^ ?k\b(?!\s*(?:m\b|w))/i.test(after);
  const words = `${before.replace(/[-−–(]\s*(?=\p{Sc}?\s*$)/u, '')} ${isThousands ? after.replace(/k/i, '') : after.replace(/^\s*\)/, '')}`.trim();
  const value = valueOf(found[0], comma) * (isThousands ? 1000 : 1) * (isMinus ? -1 : 1);
  return { value: Math.round(value * 1e6) / 1e6, words, ...((isThousands || bare !== text) && { isRough: true }) };
}

/** '1,234.5', '1.234,5', '46,30' and '84,207'. */
function valueOf(digits: string, comma: boolean): number {
  const plain = digits.replace(/[ '’]/g, '');
  const last = Math.max(plain.lastIndexOf('.'), plain.lastIndexOf(','));
  const mark = plain[last];
  if (mark === undefined) return Number(plain);
  const isOnly = plain.indexOf(mark) === last;
  const hasBoth = plain.includes('.') && plain.includes(',');
  const isDecimal = isOnly && (hasBoth || plain.length - last !== 4 || (mark === ',') === comma);
  return isDecimal ? Number(`${plain.slice(0, last).replace(/[.,]/g, '') || '0'}.${plain.slice(last + 1)}`) : Number(plain.replace(/[.,]/g, ''));
}

const UNITS = /\b(?:mi|miles?|kms?|kilomet(?:er|re)s?|gal(?:lon)?s?|g|l|lit(?:er|re)s?|ltrs?|us|uk|imp|mpg|kwh|usd|eur|gbp|cad|aud|dollars?|bucks|euros?|psi|qts?|quarts?|k|per|each|ea|cr)\b|%|\p{Sc}/giu;

/** Whether a cell has a number in it and nothing else but its unit. */
export function isAmount(cell: string): boolean {
  const amount = /\d/.test(cell) ? amountOf(cell) : null;
  return amount !== null && !/[a-z]{2}/i.test(amount.words.replace(UNITS, ''));
}

/** Whether these cells write '46,30' and '1.234,5'. A number such as '84,207' doesn't tell. */
export function hasCommas(cells: Iterable<string>): boolean {
  let [comma, point] = [0, 0];
  for (const cell of cells) {
    const digits = NUMBER.exec(cell)?.[0];
    if (!digits || digits.length < 3 || /\d[./-]\d+[./-]\d/.test(cell)) continue;
    if (/,\d{1,2}$|\.\d{3},\d+$|,\d{4,}$/.test(digits)) comma += 1;
    else if (/\.\d{1,2}$|,\d{3}\.\d+$|\.\d{4,}$/.test(digits)) point += 1;
  }
  return comma > point;
}

const DISTANCES: readonly [words: RegExp, unit: Distance][] = [
  [/\bkm\b|\bkms\b|\bkilomet(?:er|re)s?\b/i, 'km'],
  [/\bmi\b|\bmiles?\b|\bmls\b/i, 'mi'],
];
const VOLUMES: readonly [words: RegExp, unit: Volume][] = [
  [/\b(?:uk|imp(?:erial)?\.?) ?gal(?:lon)?s?\b|\bgal(?:lon)?s? ?\(?(?:uk|imp)/i, 'uk gal'],
  [/\bgal(?:lon)?s?\b|\bg\b/i, 'gal'],
  [/\bkwh\b/i, 'kWh'],
  [/\blit(?:er|re)s?\b|\bltrs?\b|\bl\b/i, 'L'],
];
const unitIn = <U>(units: readonly [RegExp, U][], words: string): U | undefined => units.find(([is]) => is.test(words))?.[1];

/** The unit in a heading or behind a number. */
export const distanceIn = (words: string): Distance | undefined => unitIn(DISTANCES, words);
export const volumeIn = (words: string): Volume | undefined => unitIn(VOLUMES, words);

const SIGNS: readonly [sign: RegExp, currency: string][] = [
  [/€|\beuros?\b/i, 'EUR'], [/£/, 'GBP'], [/₹|\brs\b/i, 'INR'], [/¥/, 'JPY'], [/\bzł/i, 'PLN'], [/\bkč/i, 'CZK'], [/R\$/, 'BRL'], [/\b(?:CA|C)\$/i, 'CAD'], [/\bAU?\$/, 'AUD'], [/\bUS\$/i, 'USD'],
];
const CODE = /\b(USD|EUR|GBP|CAD|AUD|NZD|MXN|JPY|INR|CHF|SEK|NOK|DKK|PLN|CZK|BRL|ZAR)\b/;
const IN_DOLLARS = ['USD', 'CAD', 'AUD', 'NZD', 'MXN'];

/** What the money in these words is. A lone '$' is what the owner pays with, if that is some kind of dollar. */
export function currencyIn(words: string, usual: string): string | undefined {
  const known = CODE.exec(words)?.[1] ?? SIGNS.find(([sign]) => sign.test(words))?.[1];
  return known ?? (words.includes('$') ? (IN_DOLLARS.includes(usual) ? usual : 'USD') : undefined);
}

export function moneyOf(cell: string, currency: string, comma = false): Money | null {
  const amount = amountOf(cell, comma);
  // '$45 for parts' says more than its number.
  if (!amount || /[a-z]{4}/i.test(amount.words.replace(/\b(?:euros?|dollars?|bucks|total|paid|cash)\b/gi, ''))) return null;
  return { amount: Math.round(amount.value * 100) / 100, currency: currencyIn(amount.words, currency) ?? currency };
}
