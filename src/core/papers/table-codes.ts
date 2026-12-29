import type { Line, Table } from './table-blocks.ts';

/** Car makers print a letter for what is due, and many people keep their own table that way: 'R' below 'Air filter' is a new one, 'I' only a look at it. */

const USUAL: Readonly<Record<string, string>> = { R: 'replaced', I: 'inspected', C: 'cleaned', A: 'adjusted', L: 'lubricated', T: 'tightened' };
const LEGEND = /(?<![\p{L}\d])([A-Z])\s*[=:–—-]+\s*(\p{L}{3,})/gu;

/** Puts words in place of the letters. Only those for something new say that the job of their column was done. */
export function withCodesRead(table: Table, loose: readonly Line[]): Table {
  const { heads, lines, titles } = table;
  const beside = [...titles, ...loose.flatMap(({ cells }) => cells)].join('  ');
  const codes: Record<string, string> = { ...USUAL, ...Object.fromEntries([...beside.matchAll(LEGEND)].map(([, code, word]) => [code, word!.toLowerCase()])) };
  const columns = heads.flatMap(({ means, words }, column) => {
    const cells = lines.flatMap((line) => line.cells[column] || []);
    return means.length === 0 && words !== '' && cells.length > 0 && cells.every((cell) => cell in codes) ? [column] : [];
  });
  const has = (code: string) => lines.some(({ cells }) => columns.some((column) => cells[column] === code));
  if (!has('R') || !has('I')) return table;
  const read = (cell: string) => (/^(?:replac|chang|new|renew)/.test(codes[cell] ?? '') ? 'x' : (codes[cell] ?? cell));
  return { ...table, lines: lines.map((line) => ({ ...line, cells: line.cells.map((cell, column) => (columns.includes(column) ? read(cell) : cell)) })) };
}
