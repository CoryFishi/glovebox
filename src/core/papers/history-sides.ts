import type { Moved } from './history-flat.ts';
import type { About } from './paper.ts';
import { groupBy } from './table-groups.ts';
import { daysIn } from './visit-day.ts';
import { xOf, type Line } from './visit-lines.ts';

/** The boxes of a service booklet stand side by side. This gives the left half of each page, and then its right half as a page of its own. `null` if the days don't stand in two columns next to each other. */
export function sidesOf(lines: readonly Line[], about: About): Moved | null {
  const days = daysIn(lines, about);
  const sides: Moved = { rows: [], from: [] };
  for (const [page, own] of groupBy(lines, (line) => line.page)) {
    const border = borderOf(own, days.filter(({ line }) => line.page === page));
    if (border === null) return null;
    for (const half of [0, 0.5]) {
      for (const line of own) {
        const cells = line.cells.filter(({ left, right }) => (half === 0) === (left + right) / 2 < border);
        const pieces = line.pieces.filter(({ x, width }) => (half === 0) === x + width / 2 < border);
        if (cells.length === 0 || pieces.length === 0) continue;
        sides.rows.push({ page: page + half, text: cells.map(({ text }) => text).join('\t'), pieces });
        sides.from.push(line.at);
      }
    }
  }
  return sides.rows.length > 0 ? sides : null;
}

/** Where the right half begins. */
function borderOf(lines: readonly Line[], days: ReturnType<typeof daysIn>): number | null {
  // The cell with the day also has its label: 'Date: 9/20/2019'
  const all = days.map(({ line, from, to }) => ({ begin: line.cells.find((cell) => cell.from <= from && cell.to > from)!.left, end: xOf(line, to) })).sort((a, b) => a.begin - b.begin);
  const gaps = all.map(({ begin }, index) => (index > 0 ? begin - all[index - 1]!.begin : 0));
  const widest = gaps.indexOf(Math.max(...gaps));
  const [left, right] = [all.slice(0, widest), all.slice(widest)];
  // On a crooked photo, two boxes next to each other can look as if one were a line higher. As many days are in both columns anyway.
  if (left.length < 2 || right.length < 2 || Math.abs(left.length - right.length) > 1) return null;
  const border = right[0]!.begin - 0.01;
  const across = lines.filter(({ cells }) => cells.some((cell) => cell.left < border - 0.02 && cell.right > border + 0.02)).length;
  return left.every(({ end }) => end < border) && across * 4 < lines.length ? border : null;
}
