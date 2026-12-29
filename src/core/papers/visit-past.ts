import { daysBetween } from '../days.ts';
import { toKm, type Units } from '../format.ts';
import type { Said } from './paper.ts';
import { CREATED, type Day } from './visit-day.ts';
import type { Item } from './visit-items.ts';
import { COMING, DID, PAST } from './visit-moods.ts';

/** Finds the days and the miles in a text that are from long before this visit, 'Battery was replaced on 12/02/2025, tested good today', and those that are still to come: 'Spark plugs at 160,000'. */

/** When the car was there, as far as the paper tells. */
export interface Stay {
  days: readonly Day[];
  on?: Said<string> | undefined;
  odometer?: Said<number> | undefined;
  units: Units;
}

/** Invoices are written some days after the work, and nobody notes the miles exactly. */
const [DAYS, KM] = [7, 500];

/** 'in December 2025', '12/2025' and 'in 2024'. In 'in 2008 Pontiac Torrent' the year belongs to the car. */
const MONTH_OR_YEAR = /(?<![\d/.-])(?:(?:(?<name>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s(?:of\s)?|(?<number>0?[1-9]|1[0-2])\s?\/\s?)|(?<=\b(?:in|since|from|during|early|late|mid|summer|fall|winter|spring|done|replaced|changed)\s))(?<year>(?:19|20)\d\d)(?![\d/.-]*\d)(?=\W*$|\s*[^\w\s]|\s(?:and|or|by|at|per|with|for|but|so|was|were|is|are|has|still|under|when|last|tested|we|the|good|ok)\b)/gi;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** 'at 98,000 miles', '@ 98K' and 'replaced 98,410 mi'. 'Due at 150,000' is why something was done, and '60,000 mile tires' is how long they last. */
const MILEAGE = new RegExp(`(?:(?<!\\b(?:due|recommended|scheduled|required|needed|expected|overdue|again|service|interval)\\s)(?:\\b(?:at|around|near)\\b|@)\\s?(?:about\\s|around\\s|approx\\.?\\s)?|(?<=\\b${DID}\\s))(?<number>\\d{2,3}[,.]?\\d{3}|\\d{2,3}(?=\\s?k\\b))(?![\\w,.]*\\d)(?!\\s?(?:k\\s)?(?:(?:miles?|mi|kms?)\\s)?(?:service|maintenance|warranty|tires?|check|inspection|interval|package)\\b)(?:\\s?(?<unit>k\\b(?:\\s?(?:miles?|mi|km)\\b)?|(?:miles?|mi|kms?)\\b))?`, 'gi');

/** The text of an item, with a sign in place of everything that is from before the car came in or comes after it. What is left stands where it stood. */
export function withoutPast({ text, parts }: Item, { days, on, odometer, units }: Stay): string {
  const signs = text.split('');
  const strike = (from: number, to: number, sign = PAST) => signs.fill(sign, from, to);
  const its = on ? [on.value, ...days.filter(({ rank }) => rank >= CREATED).map(({ value }) => value)].sort() : [];
  const [came, left] = [its[0], its.at(-1)];
  if (came && left) {
    for (const { start, place } of parts) {
      for (const { line, from, to, value } of days) {
        const sign = daysBetween(value, came) > DAYS ? PAST : daysBetween(left, value) > DAYS ? COMING : undefined;
        if (sign && line === place.line && from >= place.from && to <= place.to) strike(start + from - place.from, start + to - place.from, sign);
      }
    }
    for (const { index, 0: words, groups } of text.matchAll(MONTH_OR_YEAR)) {
      const month = groups!.name ? MONTHS.indexOf(groups!.name.toLowerCase()) + 1 : Number(groups!.number ?? 12);
      if (`${groups!.year}-${String(month).padStart(2, '0')}-31` < came) strike(index, index + words.length);
    }
  }
  if (odometer) {
    for (const { index, 0: words, groups } of text.matchAll(MILEAGE)) {
      const { number, unit = '' } = groups as { number: string; unit?: string };
      const distance = Number(number.replace(/\D/g, '')) * (/^k(?!m)/i.test(unit) ? 1000 : 1);
      const km = toKm(distance, /km/i.test(unit) ? 'metric' : /m/i.test(unit) ? 'us' : units);
      if (km < Math.min(odometer.value, ...(odometer.or ?? [])) - KM) strike(index, index + words.length);
      if (km > Math.max(odometer.value, ...(odometer.or ?? [])) + KM) strike(index, index + words.length, COMING);
    }
  }
  return signs.join('');
}
