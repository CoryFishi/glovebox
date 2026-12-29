import assert from 'node:assert/strict';
import type { About, Said, Visit } from '../src/core/papers/paper.ts';
import { rowsOf } from '../src/core/papers/rows.ts';
import { visitsIn } from '../src/core/papers/visit.ts';
import type { Piece } from '../src/core/records.ts';
import { TODAY } from './log.ts';

/** Pretend papers for the tests, written as text, and what is read on them, short enough to compare. */

export interface Given extends Partial<About> {
  /** It is a photo, and this is how sure the reader is of each piece. What has a ¿ in it was hard to read, and with two of them it is a guess. */
  photo?: number;
}

/** The pieces of a text in the letters of a typewriter. A form feed begins a new page. */
export function typed(text: string, photo?: number): Piece[] {
  return text.split('\f').flatMap((its, page) => {
    const rows = its.replace(/^\n/, '').split('\n');
    const wide = Math.max(60, ...rows.map(({ length }) => length)) + 6;
    const high = Math.max(40, rows.length) + 4;
    return rows.flatMap((row, y) =>
      [...row.matchAll(/\S+(?: \S+)*/g)].map(({ 0: words, index }): Piece => ({
        text: words.replaceAll('¿', ''), page, x: (index + 3) / wide, y: (y + 2.1) / high, width: words.length / wide, height: 0.8 / high,
        ...((photo ?? (words.includes('¿') || undefined)) && { sure: words.includes('¿¿') ? 0.001 : words.includes('¿') ? 0.3 : photo! }),
      })),
    );
  });
}

export const visitsOn = (text: string, { photo, ...about }: Given = {}): Visit[] =>
  visitsIn(rowsOf(typed(text, photo)), { today: TODAY, units: 'us', currency: 'USD', dayFirst: false, ...about });

/** The values alone. One that isn't sure has a question mark behind it. */
export interface Plain {
  pages: readonly number[];
  is: Visit['is'];
  on?: string;
  miles?: string;
  cost?: string;
  shop?: string;
  number?: string;
  vinEnd?: string;
  liters?: string;
  car?: string;
  jobs: string[];
  others: string[];
  parts: string[];
  advice: string[];
  meant?: string[];
}

const mark = <T>({ value, sure }: Said<T>, show: (value: T) => string = String) => show(value) + (sure ? '' : '?');

export function plain({ pages, is, on, odometer, cost, shop, number, vinEnd, liters, car, jobs, others, parts, advice, meant }: Visit): Plain {
  return {
    pages, is,
    ...(on && { on: mark(on) }),
    ...(odometer && { miles: mark(odometer, (km) => String(Math.round(km / 1.609344))) }),
    ...(cost && { cost: mark(cost, ({ amount, currency }) => amount.toFixed(2) + (currency === 'USD' ? '' : ` ${currency}`)) }),
    ...(shop && { shop: mark(shop) }), ...(number && { number: mark(number) }), ...(vinEnd && { vinEnd: mark(vinEnd) }), ...(liters && { liters: mark(liters) }),
    ...(car && { car: [car.year, car.make, car.model].filter(Boolean).join(' ') }),
    jobs: jobs.map((job) => mark(job)), others: others.map((other) => mark(other)), parts: parts.map((part) => mark(part)),
    advice: advice.map(({ text, job }) => (job ? `${text} [${job}]` : text)),
    ...(meant && { meant: [...meant] }),
  };
}

/** What is read on a text with one receipt. */
export function read(text: string, given?: Given): Plain {
  const visits = visitsOn(text, given);
  assert.equal(visits.length, 1, `${visits.length} visits instead of one`);
  return plain(visits[0]!);
}

/** An invoice with these lines, for what doesn't depend on the rest of it. */
export const invoice = (...lines: string[]): string => `
SADDLE ROAD GARAGE
412 Saddle Road, Benson, AZ 85602     (520) 555-0171
INVOICE 4471                          03/14/2026
2008 Pontiac Torrent                  Odometer 151,204

${lines.join('\n')}`;
