import { core } from '../core.ts';
import type { CarNow } from '../now.ts';
import type { Work } from '../records.ts';
import type { Supply } from './supplies.ts';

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
export const historyOf: (supply: Supply, now: Logged) => History = core.of('finder/last', 'historyOf');
/** 'Mobil 1 0W-20, 5 qt; oil filter PF47' are two things. */
export const piecesOf: (parts: string) => string[] = core.of('finder/last', 'piecesOf');
