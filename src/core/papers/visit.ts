import { papers } from '../papers.ts';
import type { About, Row, Visit } from './paper.ts';

/** What the pages of a file say. They can be one long invoice or a stack of receipts. */
export const visitsIn: (rows: readonly Row[], about: About) => Visit[] = papers.of('papers/visit', 'visitsIn');
