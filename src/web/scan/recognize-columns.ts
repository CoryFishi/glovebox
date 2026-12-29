import { TALL } from './recognize-cut.ts';

/** Finds the words in a line of print by the ink, and with them where a new column begins. */

/** From one dot of a cut to another, the second not included. */
export interface Span {
  from: number;
  to: number;
}

/** A column of dots has ink if it is at least this dark, compared with the darkest ones of the line. */
const INK = 0.35;
/** Words further apart than this are read by themselves. An empty stretch takes as long to read as a full one. */
const APART = 72;
/** What is longer is read in parts. */
const LONGEST = 600;
/** These rows of a cut lie above and below most letters, so they show the paper. */
const OUTER = [2, 6, 10, 37, 41, 45];

/** The words in a cut by their ink. What is far apart, or parted by the line of a table, isn't in the same row of words. */
export function wordsIn(cut: Float32Array, long: number): Span[][] {
  const { ink, ruled, usual } = inkOf(cut, long);
  const rows: Span[][] = [];
  let parted = true;
  for (let at = 0; at < long; at++) {
    if (ruled[at]) {
      parted = true;
      continue;
    }
    if (ink[at]! < INK * usual) continue;
    const last = rows.at(-1)?.at(-1);
    if (last && !parted && at === last.to) last.to++;
    else if (last && !parted && at - last.to < APART) rows.at(-1)!.push({ from: at, to: at + 1 });
    else rows.push([{ from: at, to: at + 1 }]);
    parted = false;
  }
  return rows;
}

/** Parts a row of words that is too long to be read at once, at the widest space near its middle. */
export function parted(words: Span[]): Span[][] {
  const [first, last] = [words[0]!, words.at(-1)!];
  const middle = (first.from + last.to) / 2;
  let [best, where] = [-Infinity, 0];
  for (let index = 1; index < words.length; index++) {
    const [before, next] = [words[index - 1]!, words[index]!];
    const good = next.from - before.to - Math.abs((before.to + next.from) / 2 - middle) / 25;
    if (good > best) [best, where] = [good, index];
  }
  if (where === 0 || last.to - first.from <= LONGEST) return [words];
  return [...parted(words.slice(0, where)), ...parted(words.slice(where))];
}

/** Where a row of words has a space this wide, a new column begins. */
export function columnsIn(words: readonly Span[], wide: number): Span[] {
  const columns: Span[] = [];
  for (const { from, to } of words) {
    const last = columns.at(-1);
    if (last && from - last.to < wide) last.to = to;
    else columns.push({ from, to });
  }
  return columns;
}

/** How far the darkest dots of each column are from the paper, how far they usually are, and which columns are the lines of a table. */
function inkOf(cut: Float32Array, long: number): { ink: Float32Array; ruled: Uint8Array; usual: number } {
  const green = cut.subarray(TALL * long);
  const column = new Float32Array(TALL);
  const [ink, least] = [new Float32Array(long), new Float32Array(long)];
  let paper = 0;
  for (let at = 0; at < long; at++) {
    // It changes slowly. Bold print can cover more than half of what is between.
    if (at % 8 === 0) {
      const [from, to] = [Math.max(0, at - 20), Math.min(long, at + 28)];
      const around = new Float32Array(OUTER.length * (to - from));
      OUTER.forEach((row, index) => around.set(green.subarray(row * long + from, row * long + to), index * (to - from)));
      paper = around.sort()[around.length >> 1]!;
    }
    for (let row = 0; row < TALL; row++) column[row] = Math.abs(green[row * long + at]! - paper);
    column.sort();
    // Single dots can be dust.
    ink[at] = (column[TALL - 1]! + column[TALL - 2]! + column[TALL - 3]!) / 3;
    least[at] = column[2]!;
  }
  const usual = ink.slice().sort()[Math.floor(long * 0.8)]!;
  // A letter leaves some paper above or below it.
  return { ink, ruled: Uint8Array.from(least, (value) => (value > 0.4 * usual ? 1 : 0)), usual };
}
