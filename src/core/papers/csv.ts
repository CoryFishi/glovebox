/** What can stand between two cells. If two of them fit equally well, it's the one that is rarer in a text. */
const SEPARATORS = ['\t', ';', '|', ','];
/** A comma that isn't in the middle of a number, as in '84,207'. */
const COMMA_BETWEEN = /,(?!\d{3}(?!\d))|(?<!\d),/;

/** The cells of a CSV file, whatever separates them. An empty line is an empty row, so the rows count as in the file. */
export function cellsOfCsv(text: string): string[][] {
  const lines = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (lines.trim() === '') return [];
  // Excel writes and reads a first line that tells.
  const told = /^"?sep=(.)"?(?:\n|$)/i.exec(lines);
  return told ? [[], ...rowsOf(lines.slice(told[0].length), told[1]!)] : rowsOf(lines, separatorOf(lines));
}

/** A real separator gives a row as many cells as the row above or below it has. A line break if every line is one cell. */
function separatorOf(lines: string): string {
  const start = lines.slice(0, 40_000);
  let [best, most] = ['\n', 0];
  for (const separator of SEPARATORS) {
    if (separator === ',' && !COMMA_BETWEEN.test(start)) continue;
    const counts = rowsOf(start, separator).slice(0, 200).map((row) => row.length).filter((count) => count > 0);
    const fits = (count: number, row: number) => counts.length === 1 || count === counts[row - 1] || count === counts[row + 1];
    const points = counts.reduce((sum, count, row) => sum + (fits(count, row) ? Math.log(count) : 0), 0);
    if (points > most) [best, most] = [separator, points];
  }
  return best;
}

function rowsOf(lines: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  for (;;) {
    const [cell, end] = quotedAt(lines, at, separator) ?? plainAt(lines, at, separator);
    row.push(cell);
    at = end + 1;
    if (end < lines.length && lines[end] !== '\n') continue;
    rows.push(row.length === 1 && cell === '' ? [] : row);
    if (end >= lines.length) return rows;
    row = [];
  }
}

function plainAt(lines: string, at: number, separator: string): [cell: string, end: number] {
  let end = at;
  while (end < lines.length && lines[end] !== separator && lines[end] !== '\n') end += 1;
  return [lines.slice(at, end), end];
}

/** A cell in quotes may have separators, line breaks and doubled quotes in it. `null` if there is none here. */
function quotedAt(lines: string, at: number, separator: string): [cell: string, end: number] | null {
  let from = at;
  while (lines[from] === ' ') from += 1;
  if (lines[from] !== '"') return null;
  const isEnd = (place: number) => place >= lines.length || lines[place] === separator || lines[place] === '\n';
  for (let quote = lines.indexOf('"', from + 1); quote >= 0; quote = lines.indexOf('"', quote + 1)) {
    if (lines[quote + 1] === '"') {
      quote += 1;
      continue;
    }
    let end = quote + 1;
    while (lines[end] === ' ') end += 1;
    if (!isEnd(end)) continue;
    const cell = lines.slice(from + 1, quote);
    return isEnd(from + 1) && isMark(cell, separator) ? null : [cell.replaceAll('""', '"'), end];
  }
  return null;
}

/** People write a single quote for "the same as above". Then the next one begins or ends another cell. */
const isMark = (cell: string, separator: string) => cell.endsWith(separator) || cell.includes(`${separator}"`)
  || (cell.includes(separator) && (cell.endsWith('\n') || cell.includes('\n"')));
