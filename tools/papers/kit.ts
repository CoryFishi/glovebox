import type { JobId } from '../../src/core/jobs.ts';
import type { Listed, Visit } from '../../src/core/papers/paper.ts';
import type { Money } from '../../src/core/records.ts';

/** What is really on a paper: the fields of a `Visit`, without where they stand. */
export interface TrueVisit {
  pages: number[];
  is: Visit['is'];
  on?: string;
  /** In kilometers, when the car came in. */
  odometer?: number;
  shop?: string;
  cost?: Money;
  jobs: JobId[];
  others: string[];
  parts?: string[];
  advice?: { text: string; job?: JobId }[];
  /** Jobs that the paper speaks for, although a careful owner may leave them out. Neither finding nor missing them is wrong. */
  arguable?: JobId[];
  /** Jobs that are named on the paper but weren't done. */
  notDone?: JobId[];
  /** What the bought parts are for, or what the estimate offers. */
  meant?: JobId[];
  vinEnd?: string;
  car?: { year?: string; make?: string; model?: string };
  number?: string;
  liters?: number;
}

type Plain<T> = T extends unknown ? Omit<T, 'line'> : never;

/** `arguable`: neither finding it nor leaving it out is wrong. */
export type TrueEntry = Plain<Listed> & { arguable?: true };

export type Truth =
  | { is: 'visits'; visits: TrueVisit[] }
  | { is: 'history'; visits: []; listing: { from?: string; entries: TrueEntry[] } }
  | { is: 'other'; visits: TrueVisit[] };

/** What a paper is made of and how it was printed. The photos need it. */
export interface Sheet {
  print?: 'laser' | 'thermal' | 'dots' | 'ink' | 'copy';
  /** The color of the paper itself. */
  paper?: string;
  /** How it was folded before: a letter for an envelope, once in the middle, or twice. */
  folds?: 'letter' | 'half' | 'quarter' | 'none';
  /** Torn off a roll, so its ends have small teeth and it curls. */
  roll?: boolean;
  /** How often the head of a dot matrix printer goes over each line. */
  passes?: 1 | 2;
  /** Scanned in color. */
  colored?: boolean;
}

/** A careful person, one in a hurry, or one in the dark. */
export type Manner = 'good' | 'usual' | 'bad';

export interface Shot {
  /** What it lies on: 'oak', 'seat' and so on, see photo.py. */
  on?: string;
  /** Who holds it: 'hold', 'grip' or 'press' with 'light', 'tan' or 'brown', or '' for nobody. */
  hand?: string;
  megapixels?: number;
  /** How far the camera was turned: the photo lies on its side or upside down. */
  turned?: 90 | 180 | 270;
  /** Whether the file says so. */
  tagged?: boolean;
  /** One photo of the upper part and one of the lower part, as people do with a long receipt. */
  parts?: 2;
  /** Divides the blur. Small print needs that in a bad photo, or not even a person could read the day and the total. */
  sharper?: number;
  /** Left so blurred that nobody can read it. The truth says so, because the only right answer is to say it too. */
  unreadable?: true;
  /** Anything else that photo.py decides by chance: 'fold', 'crumple', 'pitch' and so on. */
  [more: string]: string | number | boolean | undefined;
}

export interface PretendPaper {
  name: string;
  /** In inches. Without a height it is as long as its text. */
  size: [width: number, height?: number];
  css: string;
  /** The HTML of each page. */
  pages: string[];
  truth: Truth;
  sheet?: Sheet;
  shots?: Partial<Record<Manner, Shot>>;
  /** The PDF is only pictures, like one from a scanner. */
  scanned?: boolean;
  /** Only these photos, instead of all three. Nobody takes any of a whole stack. */
  photos?: Manner[];
}

export const LETTER: [number, number] = [8.5, 11];
export const LEGAL: [number, number] = [8.5, 14];

export const km = (miles: number): number => Math.round(miles * 16.09344) / 10;
export const usd = (amount: number): Money => ({ amount, currency: 'USD' });
export const cents = (amount: number): number => Math.round(amount * 100) / 100;
export const sum = (...amounts: number[]): number => cents(amounts.reduce((all, one) => all + one, 0));
export const money = (amount: number): string => amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const liters = (gallons: number): number => Math.round(gallons * 3785.411784) / 1000;

const WORTH: Record<string, number> = {
  ...Object.fromEntries([...'0123456789'].map((digit) => [digit, Number(digit)])),
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/**
 * A VIN with the right check digit that no car can have: `U` and `Z` stand for no model year. It takes the first eight
 * characters and the last seven.
 */
export function vin(start: string, end: string, year: 'U' | 'Z' = 'U'): string {
  const without = `${start}0${year}${end}`;
  if (without.length !== 17) throw new Error(`${start} and ${end} make no VIN`);
  const rest = [...without].reduce((all, sign, index) => all + (WORTH[sign] ?? 0) * (WEIGHTS[index] ?? 0), 0) % 11;
  return `${start}${rest === 10 ? 'X' : rest}${year}${end}`;
}

/** A line of typewriter print: what stands in which column. A text begins in its column, an amount ends in it. */
export function typed(...parts: [what: string | number, column: number][]): string {
  let line = '';
  for (const [what, column] of parts) {
    const text = typeof what === 'number' ? money(what) : what;
    const begins = typeof what === 'number' ? column - text.length : column;
    if (line.length > begins) throw new Error(`No room for ${text} after ${line}`);
    line = line.padEnd(begins) + text;
  }
  return line;
}

/** Lines of a narrow receipt, so many letters wide. One that begins with '^' stands in the middle. */
export const slip = (width: number, lines: string[]): string =>
  lines.map((line) => (line.startsWith('^') ? ' '.repeat(Math.max(0, Math.floor((width - line.length + 1) / 2))) + line.slice(1) : line)).join('\n');

/** Several papers in one PDF. Small ones lie on a page of the usual size, as after a scan. */
export function stack(name: string, papers: PretendPaper[], more: Partial<PretendPaper> = {}): PretendPaper {
  const visits: TrueVisit[] = [];
  const pages: string[] = [];
  for (const [index, paper] of papers.entries()) {
    const before = pages.length;
    for (const visit of paper.truth.visits) visits.push({ ...visit, pages: visit.pages.map((page) => page + before) });
    const [width, height] = paper.size;
    const place = height ? 'left: 0; top: 0' : `left: ${(LETTER[0] - width) / 2}in; top: 0.35in`;
    for (const html of paper.pages) pages.push(leaf(paper, index, html, place));
  }
  return { name, size: LETTER, css: papers.map(only).join('\n'), pages, truth: { is: 'visits', visits }, photos: [], ...more };
}

/** Small papers next to each other on one page, as on the glass of a copier. */
export function onOnePage(name: string, papers: PretendPaper[], more: Partial<PretendPaper> = {}): PretendPaper {
  const visits = papers.flatMap(({ truth }) => truth.visits.map((visit): TrueVisit => ({ ...visit, pages: [0] })));
  const free = (LETTER[0] - papers.reduce((all, { size: [width] }) => all + width, 0)) / (papers.length + 1);
  let left = 0;
  const leaves = papers.map((paper, index) => {
    left += free;
    const place = `left: ${left}in; top: ${0.5 + 0.3 * index}in`;
    left += paper.size[0];
    return leaf(paper, index, paper.pages.join(''), place);
  });
  return { name, size: LETTER, css: papers.map(only).join('\n'), pages: [leaves.join('')], truth: { is: 'visits', visits }, ...more };
}

/** The rules of one paper, so that they only hold for what came from it. */
const only = ({ css }: PretendPaper, index: number): string => `.from-${index} { ${css.replaceAll('.page', '.leaf')} }`;

function leaf({ size: [width, height] }: PretendPaper, index: number, html: string, place: string): string {
  const edge = width < LETTER[0] ? 'box-shadow: 0 0 1.5px #999;' : '';
  const size = `width: ${width}in; ${height ? `height: ${height}in;` : ''}`;
  return `<div class="from-${index}" style="position: absolute; ${place}"><div class="leaf" style="position: relative; overflow: hidden; ${size} ${edge}">${html}</div></div>`;
}

export const escaped = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
