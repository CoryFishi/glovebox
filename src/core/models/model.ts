import type { SupplyId } from '../finder/supplies.ts';
import type { JobId } from '../jobs.ts';
import type { Every } from '../records.ts';

/** What the owner's manual of one model says about its care. */
export interface Model {
  /** '2008 Pontiac Torrent' */
  name: string;
  /** A car is one of these if all words and one of the years are in its name. */
  words: string[];
  years: number[];
  manual: {
    name: string;
    url: string;
  };
  /** The engines it came with, if there were several. */
  engines: ModelEngine[];
  /** How the car itself asks for service. */
  display: Display;
  /** What the manual counts as a hard life: 'towing often, or …' */
  hard: string;
  care: CareLine[];
  /** What to buy and what to set, by job. */
  facts: Partial<Record<JobId, Fact[]>>;
  /** Good to know, in the words of an owner. */
  tips: string[];
}
export interface ModelEngine {
  id: string;
  /** '3.4-liter V6' */
  name: string;
  /** How to tell which one it is. */
  tell: string;
}
export interface Display {
  /** 'Maintenance Minder' */
  name: string;
  /** What it does, in one or two sentences. */
  what: string;
  codes: DisplayCode[];
  /** How to set it back once the work is done. */
  reset: string[];
}
export interface DisplayCode {
  /** What the display shows: 'A', '1'. An id for a light without a code. */
  id: string;
  /** 'Code A' or 'Change engine oil' */
  name: string;
  /** What the manual wants done then. */
  means: string;
  jobs: JobId[];
}
export interface CareLine {
  job: JobId;
  /** Whichever comes first. */
  every?: Every;
  /** Instead of `every` for a car with a hard life. */
  hard?: Every;
  /** Along with every oil change, or with every second one. */
  withOil?: 1 | 2;
  /** Ids of the display's codes that ask for it. */
  codes?: string[];
  /** Where the manual says so. `null` if it doesn't, and this is a rule of thumb. */
  page: string | null;
  note?: string;
}
export interface Fact {
  /** 'Amount with a new filter' */
  name: string;
  value: string;
  /** Only for this engine. */
  engine?: string;
  /** Only with all-wheel drive. */
  drive?: 'four-wheel';
  /** What gets bought by it. Missing for what only has to be set or known. */
  supply?: SupplyId | SupplyId[];
  /**
  * What the value says about the supply, if it isn't what the store has to be asked for. `amount`: how much the car
  * takes. `new`: the job takes a new one every time. `where`: where it stands on the car. `none`: there is nothing to buy.
  */
  tells?: 'amount' | 'new' | 'where' | 'none';
}
