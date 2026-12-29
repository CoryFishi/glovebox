import { papers } from '../papers.ts';
import type { CarNow } from '../now.ts';
import type { Entry } from '../records.ts';
import type { Listed } from './paper.ts';

/** Turns the lines of a spreadsheet or a printed history into entries of the log. Nobody wants to look over hundreds of them. */
export interface FiledList {
  /** All that has to be saved, new and changed ones. */
  entries: Entry[];
  added: number;
  /** Lines that the log had already. */
  known: number;
  /** Lines that can't be right for this car. */
  left: Listed[];
}
/** `wrong` are those whose mileage can't be right. Of a reading alone, nothing is left then. */
export const sortedOut: (listed: readonly Listed[], { car, care }: CarNow) => {
  possible: Listed[];
  wrong: ReadonlySet<Listed>;
  left: Listed[];
} = papers.of('papers/listed', 'sortedOut');
export const fileListed: (listed: readonly Listed[], papers: readonly string[], now: CarNow, at: Date) => FiledList = papers.of('papers/listed', 'fileListed');
/** The lines of each car that a file is about, by what it calls the car. */
export const byCar: (listed: readonly Listed[]) => Map<string | undefined, Listed[]> = papers.of('papers/listed', 'byCar');
