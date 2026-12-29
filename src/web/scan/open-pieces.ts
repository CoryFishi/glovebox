import type { Piece } from '../../core/records.ts';

/** Text as a file has it, in the units of its page. */
export interface Run {
  text: string;
  /** Where it begins. */
  x: number;
  /** The line its letters stand on, counted from the top. */
  y: number;
  width: number;
  /** How large it is written. */
  size: number;
  font: string;
  /** What is between two of its letters if they are set wide, in sizes of the letters. */
  gap?: number;
}

/** An upright line on the page. */
export interface Line {
  x: number;
  top: number;
  bottom: number;
}

/** In sizes of the letters. A space is a quarter, or 0.6 where all letters are equally wide. Columns are further apart. */
const NEXT_WORD = 0.7;
/** A bold name and what is filled in behind it are two things, unless only a space is between them. */
const NEXT_FONT = 0.45;
/** Closer together than this it is one word. */
const SAME_WORD = 0.12;
/** How far the letters reach above and below their line. */
export const ABOVE = 0.78;
export const BELOW = 0.22;

/** Joins what a person sees as one, words next to each other, and keeps columns apart. From top to bottom. */
export function piecesOf(runs: readonly Run[], lines: readonly Line[], page: number, width: number, height: number): Piece[] {
  const joined: Run[] = [];
  for (const run of runs.toSorted((a, b) => a.x - b.x)) {
    const before = joined.findLast((one) => isNext(one, run) && !lines.some((line) => isBetween(line, one, run)));
    if (!before) joined.push({ ...run });
    else if (!isTwice(before, run)) append(before, run);
  }
  return joined
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map(({ text, x, y, width: long, size }) => ({
      text: text.replace(/\s+/g, ' ').trim(),
      page,
      x: share(x / width),
      y: share((y - ABOVE * size) / height),
      width: share(long / width),
      height: share(((ABOVE + BELOW) * size) / height),
    }));
}

function isNext(before: Run, run: Run): boolean {
  const small = Math.min(before.size, run.size);
  const gap = run.x - (before.x + before.width);
  // Where letters are further apart, words are too.
  const wide = 2 * Math.min(before.gap ?? 0, run.gap ?? 0);
  const near = gap < ((before.font === run.font ? NEXT_WORD : NEXT_FONT) + wide) * small;
  return Math.abs(before.y - run.y) < small / 4 && near && (gap > -small / 2 || isTwice(before, run));
}

function isBetween({ x, top, bottom }: Line, before: Run, run: Run): boolean {
  const middle = run.y - run.size / 3;
  return top < middle && middle < bottom && x > before.x + before.width - run.size / 5 && x < run.x + run.size / 5;
}

/** Some programs print a word twice, a hair apart, to make it bold. */
const isTwice = (before: Run, run: Run) => before.text.endsWith(run.text.trim()) && run.x + run.width - (before.x + before.width) < run.size / 4;

function append(before: Run, run: Run): void {
  const gap = run.x - (before.x + before.width);
  before.text += (gap > SAME_WORD * Math.min(before.size, run.size) ? ' ' : '') + run.text;
  before.width = run.x + run.width - before.x;
  before.font = run.font;
  // The line of the larger letters holds the smaller ones too.
  if (run.size > before.size) Object.assign(before, { y: run.y, size: run.size });
}

/** The pairs of letters that make up most of English, Spanish, German and French words. */
const PAIRS = new Set(
  ('th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ic ne ea ra ce li ch ll be ' +
    'ma si om ur il pe ta el la ec un us et ot ut ir lo ss em ee pl tr ge id no ct mo so wh am di fo su ad ac po pr oo ab').split(' '),
);

/**
 * Some PDF files don't say which letters their fonts have. They look fine, and what comes out of them is '7KH TXLFN' or
 * worse. Real words have more than a third of their pairs in the list, even 'SYN BLND OIL FLTR'. Mixed-up letters have a seventh.
 */
export function makesSense(text: string): boolean {
  const odd = text.match(/[\p{Cc}\p{Co}\p{Cn}\ufffd]/gu)?.length ?? 0;
  if (odd > text.length / 20) return false;
  const pairs = (text.toLowerCase().match(/[a-z]{2,}/g) ?? []).flatMap((word) => Array.from({ length: word.length - 1 }, (_, at) => word.slice(at, at + 2)));
  return pairs.length < 40 || pairs.filter((pair) => PAIRS.has(pair)).length > pairs.length * 0.27;
}

/** What stands for a letter that the file doesn't name. */
const NAMELESS = /[\0-\x08\x0e-\x1f\p{Co}\p{Cn}\ufffd]/u.source;
const LOST = new RegExp(`${NAMELESS}\\p{Ll}`, 'u');
const ENDS_LOST = new RegExp(`${NAMELESS}$`, 'u');

/** Whether words miss letters. Many files draw 'fi' as one letter without a name, and 'filter' comes out of them as 'lter'. */
export function hasGaps(runs: readonly Run[]): boolean {
  const goesOn = (run: Run) => runs.some((next) => /^\p{Ll}/u.test(next.text) && Math.abs(next.y - run.y) < run.size / 4 && Math.abs(next.x - run.x - run.width) < run.size * SAME_WORD);
  return runs.some((run) => LOST.test(run.text) || (ENDS_LOST.test(run.text) && goesOn(run)));
}

/** To the width of a hair. More digits would only make the records longer. */
const share = (value: number) => Math.round(value * 1e4) / 1e4;
