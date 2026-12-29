import type { Units } from '../format.ts';
import type { JobId } from '../jobs.ts';
import type { EntryKind, Filled, Money, Piece } from '../records.ts';

/** What a paper says, before anybody compares it with the log. */
/** One line of a paper, with its pieces from left to right. */
export interface Row {
  page: number;
  /** All of its text, with a tab wherever a new column begins. */
  text: string;
  pieces: readonly Piece[];
}
/** Something that was read on a paper. */
export interface Said<T> {
  value: T;
  /** Where it stands on the paper. */
  from: readonly Piece[];
  /** False if it was hard to read, if something on the paper contradicts it, or if it was only concluded. */
  sure: boolean;
  /** What else it could be, the likeliest first. */
  or?: readonly T[];
}
/** What has to be known to read a paper. */
export interface About {
  today: string;
  /** What a distance or a volume is in, where the paper doesn't tell. */
  units: Units;
  /** What a price is in, where the paper doesn't tell. */
  currency: string;
  /** Whether '3/4' is the third of April, where the paper doesn't tell. */
  dayFirst?: boolean | undefined;
  /** The shops from the log. One of them may stand here in worse print. */
  shops?: readonly string[];
}
/** What a receipt, an invoice or a work order says. */
export interface Visit {
  /** Which pages it is on, counted from 0. */
  pages: readonly number[];
  /**
  * `work`: something was done to the car. `parts`: something was bought, and nobody knows if it is in the car yet.
  * `fuel`: a fill-up. `estimate`: an offer, so nothing was done. `other`: about something else, or it couldn't be read.
  */
  is: 'work' | 'parts' | 'fuel' | 'estimate' | 'other';
  /** The day of the work, as '2026-12-27'. */
  on?: Said<string>;
  /** In kilometers, when the car came in. */
  odometer?: Said<number>;
  shop?: Said<string>;
  /** All of it, with tax. */
  cost?: Said<Money>;
  jobs: readonly Said<JobId>[];
  /** Work that no job stands for, in the words of the paper. */
  others: readonly Said<string>[];
  /** Brands, numbers and amounts: 'Mobil 1 0W-20, 5 qt'. */
  parts: readonly Said<string>[];
  /** What the shop wants to do next or found to be worn. It wasn't done. */
  advice: readonly {
    text: string;
    job?: JobId;
    from: readonly Piece[];
  }[];
  /** What the bought parts are for, or what the estimate offers. Nobody knows yet if it was done, so it isn't in `jobs`. */
  meant?: readonly JobId[];
  /** The last four characters of the VIN. */
  vinEnd?: Said<string>;
  car?: {
    year?: string;
    make?: string;
    model?: string;
    from: readonly Piece[];
  };
  /** The number of the invoice, to know another photo of it. */
  number?: Said<string>;
  liters?: Said<number>;
}
export type ListedKind = Extract<EntryKind, 'work' | 'fuel' | 'mileage' | 'note' | 'to-do' | 'noticed'>;
/** An entry as a history or a spreadsheet has it. */
export type Listed = {
  [K in ListedKind]: {
    kind: K;
    filled: Omit<Filled<K>, 'by' | 'papers' | 'auto'>;
    /** Which line of the file or row of the paper it is from, counted from 0. */
    line: number;
    /** What the file calls the car, if it says so. */
    car?: string;
    /** Fields that weren't clear. */
    unsure?: string[];
    written?: Written;
  };
}[ListedKind];
/** A line as it stands in the file, so that its owner finds it there. Only the rows of a spreadsheet have numbers. */
export interface Written {
  text: string;
  row?: number;
  /** Which one, if the file has several. */
  sheet?: string;
}
/** What a file says that is about many days. */
export interface Listing {
  /** The app or the service that wrote it, if it gives itself away: 'Fuelio'. */
  from?: string;
  entries: readonly Listed[];
  /** Lines that say something nobody could make sense of. */
  left: readonly number[];
  /** What the file doesn't tell although all of its numbers depend on it. They are read as `About` has it. */
  open?: readonly ('units' | 'days')[];
}
