import { calledAmongWords, isCarName, isSameCar, squash } from './table-cars.ts';
import type { Sheet } from './table-columns.ts';
import { groupBy } from './table-groups.ts';
import { UNNAMED, type Head } from './table-heads.ts';
import { amountOf, isAmount } from './table-numbers.ts';
import { isWork, workIn } from './table-work.ts';
import { remembered } from './visit-words.ts';

/** Cars that only the words of a line tell apart: 'Civic oil change', 'New battery (truck)'. */

interface Beside {
  name: string;
  /** The words without it. */
  rest: string;
}

/** 'Truck' and 'Kim’s car' are cars, but 'Trailer hitch' and 'Dave’s tire shop' are about something else. */
const KIND = /(?:\b(?:truck|van|suv|pick-?up)|['’]s? car|\bcar ?#? ?\d)$/i;
/** What only sounds like a car. */
const BRAND = /\b(?:optima\b.*\bbatter|batter\w*\b.*\boptima|goodyear wrangler|michelin defender|liberty mutual|truck stop)/i;
const EDGE = /^[\s:–—,|/([-]+|[\s:–—,|/()[\]-]+$/g;
const PAID = /^(?:gas|fuel|fill[- ]?up|payment|parking|tolls?|tickets?|loan|lease|tags?|title|plates?)\b/i;

/** Looking for a name takes long, and most lines have none. */
const canName = remembered((word) => /\b(?:truck|van|suv|pick-?up|car|grand|santa|monte|crown|town|park|range|model|series|cruiser|f)\b/i.test(word) || isCarName(`${word.replace(EDGE, '')} x`));

function nameIn(text: string): string | undefined {
  const own = text.replace(EDGE, '').replace(/^(?:the|my|our) /i, '');
  // 'Silverado - front' isn't only a name.
  const called = /[:–—|,;(/]|\s-\s/.test(own) ? undefined : calledAmongWords(own, false);
  return called && squash(called.name) === squash(own) && (called.is === 'car' || KIND.test(own)) ? called.name : undefined;
}

/** The car at the beginning or at the end of a text, or if the text is nothing else. */
export function carBeside(text: string): Beside | undefined {
  const words = text.length > 150 ? [] : text.split(' ');
  if (!words.some(canName) || BRAND.test(text)) return undefined;
  // 'Honda Civic' comes before 'Civic'.
  for (const count of [5, 4, 3, 2, 1]) {
    for (const [own, others] of [[words.slice(0, count), words.slice(count)], [words.slice(-count), words.slice(0, -count)]] as const) {
      const name = nameIn(own.join(' '));
      if (name) return { name, rest: others.join(' ').replace(/ (?:for|on|in|to)$/i, '').replace(EDGE, '') };
    }
  }
  return undefined;
}

/** Above the column with the cars from the words. */
export const BESIDE: Head = { ...UNNAMED };

/** Adds a column for the car if the words or the notes of a table name it. */
export function withCarsRead(sheet: Sheet): Sheet {
  const { heads, fields, lines } = sheet;
  const columns = fields.includes('car') ? [] : (['what', 'notes'] as const).map((field) => fields.indexOf(field)).filter((column) => column >= 0);
  const beside = lines.map(({ cells }) => columns.map((column) => ({ column, car: carBeside(cells[column] ?? '') })).find(({ car }) => car));
  const names = new Set(beside.flatMap((one) => (one?.car && (!one.car.rest || isAbout(one.car.rest)) ? [one.car.name] : [])));
  // 'Civic' and '2012 Honda Civic' are the same one.
  const cars = new Map<string, string>();
  for (const name of names) cars.set(name, [...cars.values()].find((car) => car.toLowerCase() === name.toLowerCase() || isSameCar(car, name)) ?? name);
  const said = beside.map((one) => cars.get(one?.car?.name ?? ''));
  const odometer = fields.indexOf('odometer');
  const stands = lines.map(({ cells }) => (isAmount(cells[odometer] ?? '') ? amountOf(cells[odometer]!)!.value : undefined));
  const all = [...new Set(cars.values())];
  const several = areSeveral(said, stands);
  if (all.length === 0 || (!several && said.filter(Boolean).length * 2 < lines.length)) return sheet;
  // 'Truck' alone is what every truck is called.
  const [only, ...others] = all.filter((name) => !KIND.test(name));
  const isOne = !(several ?? all.length > 1);
  if (isOne && (!only || others.length > 0)) return sheet;
  return {
    ...sheet, heads: [...heads, BESIDE], fields: [...fields, 'car'],
    lines: lines.map((line, index) => {
      const cells = [...heads.map((_, column) => line.cells[column] ?? ''), (said[index] && isOne ? only : said[index]) ?? ''];
      if (said[index]) cells[beside[index]!.column] = beside[index]!.car!.rest;
      return { ...line, cells };
    }),
  };
}

const isAbout = (text: string): boolean => PAID.test(text) || isWork(text) || workIn(text).jobs.length > 0;

/** What the mileage says about it. 'Truck' between the lines about an F-150 is that one if all of it goes up. `undefined` if it doesn't say anything. */
function areSeveral(cars: readonly (string | undefined)[], stands: readonly (number | undefined)[]): boolean | undefined {
  const read = cars.flatMap((car, index) => (stands[index] ? [{ car, stand: stands[index]! }] : []));
  const changes = read.filter(({ car }, index) => index > 0 && car !== read[index - 1]!.car).length;
  const isSteady = (some: typeof read, way: number) => some.every(({ stand }, index) => index === 0 || (stand - some[index - 1]!.stand) * way >= 0);
  // The newest line can be the first one.
  const ways = [1, -1];
  if (ways.some((way) => isSteady(read, way))) return changes > 2 ? false : undefined;
  const own = [...groupBy(read, ({ car }) => car).values()];
  return changes > 1 && ways.some((way) => own.every((some) => isSteady(some, way))) ? true : undefined;
}
