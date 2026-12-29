import { sectionsOf } from './history-blocks.ts';
import { flat } from './history-flat.ts';
import { gridOf } from './history-grid.ts';
import { reportIn } from './history-report.ts';
import { sidesOf } from './history-sides.ts';
import type { About, Listed, Listing, Row } from './paper.ts';
import { headOf } from './table-heads.ts';
import { tableIn } from './table.ts';
import { linesOf, type Line } from './visit-lines.ts';

/** The entries of a printed service history. `null` if the paper is about a single visit, or about something else. A photo that nobody could read has no entries, only lines in `left`. */
export function historyIn(rows: readonly Row[], about: About): Listing | null {
  const whole = flat(rows);
  const lines = linesOf(whole.rows);
  const listing = listingOf(lines, about);
  if (listing) return withLines(listing, whole.from);
  const sides = sidesOf(lines, about);
  const other = sides && listingOf(linesOf(sides.rows), about);
  return other && withLines(other, sides.from.map((line) => whole.from[line]!));
}

/** `from` tells for each line which one it was on the paper. */
const withLines = (listing: Listing, from: readonly number[]): Listing =>
  ({ ...listing, entries: listing.entries.map((entry) => ({ ...entry, line: from[entry.line]! })), left: [...new Set(listing.left.map((line) => from[line]!))].sort((a, b) => a - b) });

function listingOf(lines: readonly Line[], about: About): Listing | null {
  const report = reportIn(lines, about);
  if (report) return report;
  const sections = sectionsOf(lines, about);
  if (!sections) return null;
  const grid = gridOf(sections, lines, about);
  const listing = tableIn(grid.cells, about) ?? { entries: [], left: [] };
  if (listing.entries.length === 0 && grid.left.length === 0) return null;
  const entries = listing.entries.map((entry): Listed => {
    const { at, unsure, car } = grid.from[entry.line]!;
    const hard = unsure.flatMap((head) => FIELDS[headOf(head).means[0] ?? 'nothing'] ?? []).filter((field) => field in entry.filled || LEFT_OUT[entry.kind]?.includes(field));
    const all = [...new Set([...(entry.unsure ?? []), ...hard])];
    return { ...(car && { car }), ...entry, line: at, ...(all.length > 0 && { unsure: all }) };
  });
  return { ...listing, entries, left: [...new Set([...listing.left.map((line) => grid.from[line]!.at), ...grid.left])].sort((a, b) => a - b) };
}

/** What a column becomes in the log. */
const FIELDS: Partial<Record<string, string>> = { day: 'on', odometer: 'odometer', cost: 'cost', volume: 'liters', shop: 'shop', what: 'jobs', notes: 'jobs' };
/** The owner can fill in what nobody could read. */
const LEFT_OUT: Partial<Record<string, readonly string[]>> = { work: ['odometer', 'cost'], fuel: ['odometer', 'cost'] };
