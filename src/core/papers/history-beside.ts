import { headingsIn } from './history-heads.ts';
import { isMoney, standIn } from './history-words.ts';
import { mentionsIn } from './job-words.ts';
import { TO_DO } from './table-items.ts';
import { amountOf } from './table-numbers.ts';
import { namesThing } from './table-title.ts';
import { isTrouble, isWork } from './table-work.ts';
import type { Line } from './visit-lines.ts';

/** What a printed history has besides the visits: what is still to do, and what somebody noted down between them. */

/** 'History' or 'Past services' below the wishes */
const PAST = /^\W*(?:(?:service|maintenance|repair|vehicle|car|work|full|my) )*(?:history|log|records?|completed|(?:past|previous|recent) (?:services?|visits?|work|maintenance|repairs?))\W*$/i;

/** A list of what is still to do, its heading first. `dated` are the lines with a day, which look like visits. */
export function wishesOn(page: readonly Line[], dated: ReadonlySet<Line>): Line[] {
  const isHead = (line: Line | undefined) => line !== undefined && headingsIn(line) !== null;
  const from = page.findIndex((line) => TO_DO.test(line.cells[0]!.text) && (line.cells.length === 1 || isHead(line)));
  if (from < 0) return [];
  // 'Date', 'Miles' and 'Service' can stand right below 'Upcoming'.
  const first = from + (isHead(page[from + 1]) ? 2 : 1);
  const below = page.slice(first);
  const end = below.findIndex((line, index) => {
    const [gap, next] = [line.middle - page[first + index - 1]!.middle, below[index + 1]];
    const isLog = dated.has(line) && isExact(line) && below.slice(0, index).some((wish) => !dated.has(wish));
    // Closer to the days below it than to the wishes, it is the title of those.
    const isTitle = line.cells.length === 1 && !dated.has(line) && next !== undefined && dated.has(next) && (PAST.test(line.text) || gap > 1.5 * (next.middle - line.middle));
    return gap > 3 * line.height || isLog || isTitle || isHead(line) || isHead(next) || /^[A-Z][A-Za-z ]{1,20}: /.test(line.text);
  });
  return [page[from]!, ...(end < 0 ? below : below.slice(0, end))];
}

/** '106,872' comes from a dashboard, and '$61.18' from a receipt. Plans have '105,000' and '$60'. */
const isExact = ({ cells }: Line): boolean => cells.some(({ text }) => {
  const stand = standIn(text);
  const value = amountOf(stand ?? (isMoney(text) ? text : ''))?.value ?? 0;
  return value % (stand ? 100 : 5) > 0;
});

/** What a program or a shop prints around its lists is meant for everybody. */
const TO_ALL = /\b(?:you|your|we|our|us|thank\w*|may|guarante\w*|warrant\w*|page|continued|records?|report\w*|history|generated|printed|orders|customer pay|totals?|amount|balance)\b/i;

/** 'Radio still broken', 'Customer declined the brake fluid' or 'NEXT: oil at 94,500' */
export const isRemark = (line: Line): boolean =>
  line.text.length < 80 && !TO_ALL.test(line.text) && headingsIn(line) === null && (isWork(line.text) || namesThing(line.text) || isTrouble(line.text) || mentionsIn(line.text).length > 0);
