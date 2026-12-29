import { files } from '../files.ts';

export interface Sheet {
  name: string;
  /**
  * As Excel shows them, except that a day is always '2026-12-27', or '2026-12-27 14:30' if its time is shown too.
  * What is only shown as a month or a year stays that: '2026-12', '2026'. Merged cells have their value in the first
  * of them, so that a cost doesn't count twice.
  */
  cells: string[][];
}
/** The sheets of an XLSX file, without the hidden and the empty ones. Throws if it isn't one, or if it's damaged. */
export const sheetsOf: (bytes: Uint8Array) => Promise<Sheet[]> = files.later('papers/workbook', 'sheetsOf');
