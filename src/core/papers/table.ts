import { papers } from '../papers.ts';
import type { About, Listing } from './paper.ts';

/** The entries of a spreadsheet or of what another app has exported. `null` if it isn't about a car. */
export const tableIn: (cells: readonly (readonly string[])[], about: About) => Listing | null = papers.of('papers/table', 'tableIn');
