import { papers } from '../papers.ts';
import type { About, Listing, Row } from './paper.ts';

/** The entries of a printed service history. `null` if the paper is about a single visit, or about something else. A photo that nobody could read has no entries, only lines in `left`. */
export const historyIn: (rows: readonly Row[], about: About) => Listing | null = papers.of('papers/history', 'historyIn');
