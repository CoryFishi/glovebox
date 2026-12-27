import type { Unit } from './readings.ts';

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
