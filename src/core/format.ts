import type { Unit } from './readings.ts';
import type { Money } from './records.ts';

export type Units = 'us' | 'metric';

/** The units people are used to where a language setting such as 'en-US' comes from. */
export const unitsFor = (locale: string): Units => (new Intl.Locale(locale).maximize().region === 'US' ? 'us' : 'metric');

interface Shown {
  label: string;
  digits: number;
  factor?: number;
  offset?: number;
}

const PLAIN: Record<Unit, Shown> = {
  '°C': { label: '°C', digits: 0 },
  '%': { label: '%', digits: 0 },
  rpm: { label: 'rpm', digits: 0 },
  'km/h': { label: 'km/h', digits: 0 },
  km: { label: 'km', digits: 0 },
  kPa: { label: 'kPa', digits: 0 },
  'fuel kPa': { label: 'kPa', digits: 0 },
  'g/s': { label: 'g/s', digits: 1 },
  V: { label: 'V', digits: 1 },
  '°': { label: '°', digits: 0 },
  s: { label: 'min', digits: 0, factor: 1 / 60 },
  min: { label: 'h', digits: 0, factor: 1 / 60 },
  λ: { label: 'λ', digits: 2 },
  'L/h': { label: 'L/h', digits: 1 },
  '': { label: '', digits: 0 },
};

const US: Partial<Record<Unit, Shown>> = {
  '°C': { label: '°F', digits: 0, factor: 1.8, offset: 32 },
  'km/h': { label: 'mph', digits: 0, factor: 0.621371 },
  km: { label: 'mi', digits: 0, factor: 0.621371 },
  'fuel kPa': { label: 'psi', digits: 0, factor: 0.145038 },
  'L/h': { label: 'gal/h', digits: 2, factor: 0.264172 },
};

const shown = (unit: Unit, units: Units): Shown => (units === 'us' ? US[unit] : undefined) ?? PLAIN[unit];

const convert = (value: number, { factor = 1, offset = 0 }: Shown) => value * factor + offset;

const number = (value: number, digits: number) =>
  // Adding 0 turns a rounded "-0" into "0".
  (Number(value.toFixed(digits)) + 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const withUnit = (text: string, label: string) =>
  label === '' ? text : label === '%' || label === '°' ? `${text}${label}` : `${text} ${label}`;

/** Fuel trims are corrections, so their sign is half the message. */
const isTrim = (id: string) => id.includes('_trim_');
const digitsFor = (id: string, wanted: Shown) => (isTrim(id) ? 1 : wanted.digits);
const minus = (text: string) => text.replace('-', '−');

export function formatReading(id: string, value: number, unit: Unit, units: Units): string {
  const as = shown(unit, units);
  const converted = convert(value, as);
  const text = number(converted, digitsFor(id, as));
  return minus(withUnit(isTrim(id) && converted > 0 && text !== '0.0' ? `+${text}` : text, as.label));
}

/** A sensor's lowest and highest, with the unit only once: "0.1 to 0.8 V". */
export function formatRange(id: string, low: number, high: number, unit: Unit, units: Units): string {
  const [from, to] = [low, high].map((value) => formatReading(id, value, unit, units)) as [string, string];
  const { label } = shown(unit, units);
  return from === to ? to : `${label && from.endsWith(` ${label}`) ? from.slice(0, -label.length - 1) : from} to ${to}`;
}

/** The difference between the rounded values, so it adds up for whoever sees both. */
export function formatChange(id: string, before: number, now: number, unit: Unit, units: Units): string {
  const as = shown(unit, units);
  const digits = digitsFor(id, as);
  const rounded = (value: number) => Number(convert(value, as).toFixed(digits));
  const difference = rounded(now) - rounded(before);
  if (difference === 0) return 'same';
  const text = number(difference, digits);
  // A share going from 24% to 25% is one point more, not one percent more.
  const label = as.label !== '%' ? as.label : /^-?1$/.test(text) ? 'point' : 'points';
  return minus(withUnit(difference > 0 ? `+${text}` : text, label));
}

export const formatDay = (at: string) =>
  new Date(at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

export const formatMoment = (at: string) =>
  new Date(at).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const KM_PER_MILE = 1.609344;
const LITERS_PER_GALLON = 3.785411784;

export const distanceUnit = (units: Units): string => (units === 'us' ? 'mi' : 'km');
export const volumeUnit = (units: Units): string => (units === 'us' ? 'gal' : 'L');

/**
 * What somebody typed: '118,900', '10.612', '48,20' or '$48.20'. `null` if it isn't a number. With three digits
 * behind it, a comma parts thousands, and a point does only in a `whole` number such as the mileage, because
 * pumps show gallons with three decimals.
 */
export function parseNumber(typed: string, whole = false): number | null {
  const digits = /^[^\d-]*(\d[\d.,\s'’]*)[^\d]*$/.exec(typed)?.[1]?.replace(/[\s'’]|[.,]$/g, '');
  if (!digits) return null;
  const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  const mark = digits.charAt(last);
  const behind = digits.length - last - 1;
  const both = digits.includes('.') && digits.includes(',');
  const isDecimal = last >= 0 && digits.indexOf(mark) === last && (both || behind !== 3 || (mark === '.' && !whole));
  // '62k' and '116,8' say thousands, but they would read as 62 and 116.8.
  if (whole && ((isDecimal && last <= 3) || /\d[a-z]/i.test(typed.replace(/\s*(mi|km|months?)[a-z.]*\s*$/i, '')))) return null;
  const [front, back] = isDecimal ? [digits.slice(0, last), digits.slice(last + 1)] : [digits, '0'];
  return Number(`${front.replace(/[.,]/g, '')}.${back}`);
}

export const NOT_A_MILEAGE = 'Type the mileage as a number, such as 118,900.';

/** What the owner typed, in kilometers. A tenth is exact enough to get the same miles back. */
export const toKm = (distance: number, units: Units): number => Math.round(distance * (units === 'us' ? KM_PER_MILE : 1) * 10) / 10;
/** In whole miles or kilometers, as they stand on the dashboard. */
export const fromKm = (km: number, units: Units): number => Math.round(km / (units === 'us' ? KM_PER_MILE : 1));

export const toLiters = (volume: number, units: Units): number => Math.round(volume * (units === 'us' ? LITERS_PER_GALLON : 1) * 1000) / 1000;
export const fromLiters = (liters: number, units: Units): number => liters / (units === 'us' ? LITERS_PER_GALLON : 1);

/** '112,480 mi' */
export const formatDistance = (km: number, units: Units): string => withUnit(number(fromKm(km, units), 0), distanceUnit(units));

/** For what is only an estimate: '112,000 mi', '1,300 mi' or '40 mi'. */
export function formatAbout(km: number, units: Units): string {
  const distance = fromKm(km, units);
  const step = distance >= 10_000 ? 1000 : distance >= 500 ? 100 : 10;
  return withUnit(number(Math.max(step, Math.round(distance / step) * step), 0), distanceUnit(units));
}

/** For the mileage of today, worked out from the last ones: '116,800 mi' */
export const formatGuess = (km: number, units: Units): string => withUnit(number(Math.round(fromKm(km, units) / 100) * 100, 0), distanceUnit(units));

/** '10.6 gal' */
export const formatVolume = (liters: number, units: Units): string => withUnit(number(fromLiters(liters, units), 1), volumeUnit(units));

/** '27.4 mpg', where more is better, or '8.6 L/100 km', where less is. */
export function formatEconomy(litersPerKm: number, units: Units): string {
  if (units === 'metric') return `${number(litersPerKm * 100, 1)} L/100 km`;
  return `${number(LITERS_PER_GALLON / (litersPerKm * KM_PER_MILE), 1)} mpg`;
}

/** '$48.20', and '$48' if there are no cents. */
export function formatMoney({ amount, currency }: Money): string {
  const digits = Number.isInteger(amount) ? 0 : undefined;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
  } catch {
    return `${number(amount, digits ?? 2)} ${currency}`;
  }
}

const CURRENCIES: Record<string, string> = {
  US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', MX: 'MXN', JP: 'JPY', IN: 'INR', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', BR: 'BRL', ZA: 'ZAR',
};
const EURO = 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ');

/** What people pay with where a language setting such as 'en-US' comes from. */
export function currencyFor(locale: string): string {
  const region = new Intl.Locale(locale).maximize().region ?? 'US';
  return EURO.includes(region) ? 'EUR' : (CURRENCIES[region] ?? 'USD');
}
