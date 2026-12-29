import type { CarNow } from '../now.ts';
import { plainOf } from '../papers/visit-words.ts';
import { only, type Work } from '../records.ts';
import { numbersFor, saysWhat, suppliesIn } from './naming.ts';
import { jobsTaking, suppliesFor, type Supply, type SupplyId } from './supplies.ts';

/** What was put in last time, as whoever logged it wrote it down. */
export interface LastTime {
  work: Work;
  /** 'oil filter PF47' */
  text: string;
  /** All that the entry says about parts, because nobody can tell which of it belongs to this one. */
  isWhole: boolean;
}

export interface History {
  last: LastTime | null;
  /** The newest work that took one as well, if the log doesn't say which. */
  silent: Work | null;
}

export type Logged = Pick<CarNow, 'entries' | 'looks' | 'care'>;

export function historyOf(supply: Supply, now: Logged): History {
  let silent: Work | null = null;
  for (const work of only(now.entries, 'work')) {
    const last = partsOf(work, supply, now);
    if (last) return { last, silent };
    if (!silent && supply.jobs.some((job) => work.jobs.includes(job))) silent = work;
  }
  return { last: null, silent };
}

/** The parts that jobs can be about, always or sometimes. */
export const takenBy = (jobs: readonly string[], { looks }: Pick<CarNow, 'looks'>): SupplyId[] =>
  suppliesFor(looks).filter((supply) => jobsTaking(supply).some((job) => jobs.includes(job))).map(({ id }) => id);

function partsOf(work: Work, { id, jobs }: Supply, now: Logged): LastTime | null {
  const { pieces, usual, replaced } = readIn(work, now);
  const own = pieces.filter(({ names }) => names.includes(id));
  if (own.length > 0) return { work, text: own.map(({ text }) => text).join(', '), isWhole: false };

  if (jobs.some((job) => work.jobs.includes(job))) {
    const open = pieces.filter(({ names }) => names.length === 0);
    const left = usual.filter((one) => !pieces.some(({ names }) => names.includes(one)));
    const [one, ...others] = open.filter(({ isBare }) => isBare);
    // 'Mobil 1 0W-20, PH7317' after an oil change: only the filter is left for the second one.
    if (one && others.length === 0 && open.length === 1 && left.length === 1 && (pieces.length === 1 || /\d/.test(one.text))) return { work, text: one.text, isWhole: false };
    if (open.length > 0) return { work, text: work.parts!, isWhole: pieces.length > 1 };
  }
  return replaced.includes(id) ? { work, text: work.title!, isWhole: false } : null;
}

/** What an entry says about parts. */
interface Read {
  pieces: {
    text: string;
    names: SupplyId[];
    /** It doesn't even say what kind of thing it is: 'STP SA9876' */
    isBare: boolean;
  }[];
  /** What its jobs take every time. */
  usual: SupplyId[];
  /** 'New alternator' in the title says it without any parts. */
  replaced: SupplyId[];
}

/** A page asks for many parts of one car. In a long log, reading every entry anew for each of them would take seconds. */
const known = new WeakMap<Logged, Map<Work, Read>>();

function readIn(work: Work, now: Logged): Read {
  const all = known.get(now) ?? new Map<Work, Read>();
  known.set(now, all);
  const before = all.get(work);
  if (before) return before;

  const { parts = '', title = '' } = work;
  const numbers = numbersFor(now.care.model);
  const taken = takenBy(work.jobs, now);
  const read = {
    pieces: piecesOf(parts).map((text) => {
      const names = suppliesIn(text, taken, numbers);
      return { text, names, isBare: names.length === 0 && !saysWhat(text, numbers) };
    }),
    usual: suppliesFor(now.looks).filter(({ jobs }) => jobs.some((job) => work.jobs.includes(job))).map(({ id }) => id),
    replaced: /\breplace\b/.test(plainOf(title).text) ? suppliesIn(title, taken, numbers) : [],
  };
  all.set(work, read);
  return read;
}

/** '5 qt', '24 in', and '5 qt 383921' with the store's own number for it. */
const AMOUNT = /^(?:about |up to |ca\.? )?\d[\d.,/]*[ -]?(?:x|pcs?|pieces?|packs?|qts?|quarts?|gal(?:lon)?s?|l|liters?|litres?|ml|oz|pints?|bottles?|cans?|jugs?|in|inch(?:es)?|["”″]|mm|ft|lbs?|months?|years?)?\.?(?: #?\d{4,})?$/i;
const SIDE = /^(?:(?:front|rear|left|right|driver|passenger|upper|lower|inner|outer|side|both|and|pair|set)(?:['’]s)?[ -]?)+$/i;

/** 'Mobil 1 0W-20, 5 qt; oil filter PF47' are two things. */
export function piecesOf(parts: string): string[] {
  const pieces: string[] = [];
  // Between semicolons, a comma belongs to the thing itself: 'Brake rotor, front BD126153, 2'.
  const all = parts.split(/[;\n]/.test(parts) ? /[;\n]/ : /,(?!\d)/);
  for (const piece of all.map((text) => text.trim()).filter(Boolean)) {
    if ((AMOUNT.test(piece) || SIDE.test(piece)) && pieces.length > 0) pieces.push(`${pieces.pop()}, ${piece}`);
    else pieces.push(piece);
  }
  return pieces;
}
