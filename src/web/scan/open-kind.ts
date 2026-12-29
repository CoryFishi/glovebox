import type { Sheet } from '../../core/papers/workbook.ts';
import type { OpenPage } from './open.ts';
import type { Turn } from './recognize.ts';

/** Why a file can't be opened. The page has a sentence for each. */
export type WhyNot = 'empty' | 'too-large' | 'damaged' | 'locked' | 'packed' | 'unknown';

export class CantOpen extends Error {
  readonly why: WhyNot;
  constructor(why: WhyNot) {
    super(`Can’t open this file: ${why}`);
    this.why = why;
  }
}

/** What each kind of file has to offer. */
export interface Opened {
  pages: readonly OpenPage[];
  sheets?: readonly Sheet[];
  /** Only for what isn't kept as it came. */
  keep?: (turned: Turn) => Promise<Blob>;
  close?: () => void;
}
