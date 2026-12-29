import { papers } from '../papers.ts';

/** The cells of a CSV file, whatever separates them. An empty line is an empty row, so the rows count as in the file. */
export const cellsOfCsv: (text: string) => string[][] = papers.of('papers/csv', 'cellsOfCsv');
