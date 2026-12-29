import { papers } from '../papers.ts';
import type { CarNow } from '../now.ts';
import type { Filled, Work } from '../records.ts';
import type { Said } from './paper.ts';

/** Knows a visit again that the log already has, because the same receipt twice would count its costs twice. */
type Read = Pick<Filled<'work'>, 'on' | 'jobs' | 'odometer' | 'cost' | 'shop' | 'title' | 'doneBy'> & {
  /** Somebody typed it in, like a line of a spreadsheet. */
  isTyped?: boolean | undefined;
};
/** `isApart` if its owner has taken the paper apart from another one. The number then only tells what the paper isn't about. */
type InvoiceNumber = Pick<Said<string>, 'value' | 'sure'> & {
  isApart?: boolean | undefined;
};
export const twinOf: (read: Read, number: InvoiceNumber | undefined, { entries, papers }: Pick<CarNow, 'entries' | 'papers'>) => Work | null = papers.of('papers/twins', 'twinOf');
