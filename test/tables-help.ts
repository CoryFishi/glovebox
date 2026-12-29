import { formatMoney } from '../src/core/format.ts';
import { cellsOfCsv } from '../src/core/papers/csv.ts';
import { historyIn } from '../src/core/papers/history.ts';
import type { About, Listing } from '../src/core/papers/paper.ts';
import { rowsOf } from '../src/core/papers/rows.ts';
import { tableIn } from '../src/core/papers/table.ts';
import type { Money } from '../src/core/records.ts';
import { TODAY } from './log.ts';
import { typed } from './visit-text.ts';

/** Pretend files and papers about many days, written as text, and what is read in them, short enough to stand next to each other. */

// The connector runs on Node.js 20, which has neither of them.
Reflect.deleteProperty(Map, 'groupBy');
Reflect.deleteProperty(Object, 'groupBy');

const US: About = { today: TODAY, units: 'us', currency: 'USD' };
export const EUROPE: Partial<About> = { units: 'metric', currency: 'EUR', dayFirst: true };

/** The entries of a file with commas or tabs. `null` if it isn't about a car. */
export function read(text: string, given: Partial<About> = {}): string[] | null {
  const about = { ...US, ...given };
  return short(tableIn(cellsOfCsv(text.replace(/^\n/, '')), about), about);
}

/** The visits on a paper in the letters of a typewriter. `null` if it is about something else than a car’s past. */
export function visits(text: string, { photo, ...given }: Partial<About> & { photo?: number } = {}): string[] | null {
  const about = { ...US, ...given };
  return short(historyIn(rowsOf(typed(text, photo)), about), about);
}

/** The fields of all kinds of entries. */
interface Fields {
  on?: string;
  odometer?: number;
  liters?: number;
  full?: boolean;
  cost?: Money;
  jobs?: readonly string[];
  title?: string;
  doneBy?: string;
  shop?: string;
  parts?: string;
  job?: string;
  due?: { on?: string; odometer?: number };
  text?: string;
}

/** An entry is a line such as 'Civic: work 2024-03-02 | 85230 mi | front-pads | $189.50 | at Hill Street Garage | Rotors still good'. What wasn’t understood comes last. */
function short(listing: Listing | null, { units }: About): string[] | null {
  const far = (km: number) => (units === 'us' ? `${Math.round(km / 1.609344)} mi` : `${km} km`);
  const much = (liters: number) => (units === 'us' ? `${Number((liters / 3.785411784).toFixed(3))} gal` : `${liters} L`);
  return listing && [
    ...(listing.from ? [`from ${listing.from}`] : []),
    ...listing.entries.map(({ kind, filled, car, unsure }) => {
      const { on, odometer, liters, full, cost, jobs, title, doneBy, shop, parts, job, due, text } = filled as Fields;
      return [
        `${car ? `${car}: ` : ''}${kind}${on ? ` ${on}` : ''}`,
        odometer !== undefined && far(odometer), liters !== undefined && much(liters), full === false && 'partial',
        [...(jobs ?? []), ...(job ? [job] : [])].join(', '), title && `“${title}”`, cost && formatMoney(cost),
        shop ? `at ${shop}` : doneBy && `by ${doneBy}`, parts && `parts: ${parts}`,
        due && `due ${[due.on, due.odometer !== undefined && far(due.odometer)].filter(Boolean).join(', ')}`,
        text?.replaceAll('\n', ' / '), unsure && `unsure: ${unsure.join(', ')}`,
      ].filter(Boolean).join(' | ');
    }),
    ...(listing.left.length > 0 ? [`left: ${listing.left.join(', ')}`] : []),
    ...(listing.open ? [`open: ${listing.open.join(', ')}`] : []),
  ];
}
