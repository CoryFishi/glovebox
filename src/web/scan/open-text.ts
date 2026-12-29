import type { Piece } from '../../core/records.ts';
import type { Opened } from './open-kind.ts';

/** How many letters fit next to each other, and how many lines on a page. */
const COLUMNS = 100;
const LINES = 60;
const MARGIN = 4;
/** In widths of a letter. */
const LINE = 2;
const SIZE = 1 / 0.6;

/** Shows a text the way a typewriter would, so what is below each other in a receipt stays below each other. */
export function openText(text: string): Opened {
  const lines = linesOf(text);
  const pages = Array.from({ length: Math.ceil(lines.length / LINES) }, (_, page) => lines.slice(page * LINES, (page + 1) * LINES));
  const columns = Math.max(40, ...lines.map(({ length }) => length)) + 2 * MARGIN;
  return {
    pages: pages.map((lines, index) => {
      const rows = (lines.length + MARGIN) * LINE;
      const pieces = lines.flatMap((line, row) => piecesOf(line, index, row, columns, rows));
      return { words: async () => pieces, draw: async (longest) => draw(pieces, columns, rows, longest) };
    }),
  };
}

/** A new piece begins after a wide gap, where a receipt has its next column. */
const piecesOf = (line: string, page: number, row: number, columns: number, rows: number): Piece[] =>
  [...line.matchAll(/\S+(?: \S+)*/g)].map(({ 0: text, index }) => ({
    text,
    page,
    x: (MARGIN + index) / columns,
    y: ((row + MARGIN / 2) * LINE) / rows,
    width: text.length / columns,
    height: SIZE / rows,
  }));

function linesOf(text: string): string[] {
  const lines = text
    .replace(/\r\n?|[\f\v\u2028\u2029]/g, '\n')
    // Newsletters are full of letters nobody can see.
    .replace(/[\0-\x08\x0e-\x1f\x7f\u00ad\u034f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .replace(/\n\s*\n/g, '\n\n')
    .split('\n')
    .flatMap((line) => spaced(line).match(new RegExp(`.{1,${COLUMNS - 1}}(?:\\s|$)|.{1,${COLUMNS}}`, 'g')) ?? [''])
    .map((line) => line.trimEnd());
  while (lines[0] === '') lines.shift();
  while (lines.at(-1) === '') lines.pop();
  return lines;
}

/** A tab goes on to the next eighth letter, but always far enough to be seen. */
const spaced = (line: string) => line.split('\t').reduce((before, next) => before.padEnd(Math.ceil((before.length + 3) / 8) * 8) + next);

async function draw(pieces: readonly Piece[], columns: number, rows: number, longest: number): Promise<ImageBitmap> {
  const scale = longest / Math.max(columns, rows);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(columns * scale);
  canvas.height = Math.round(rows * scale);
  const context = canvas.getContext('2d', { alpha: false })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#111';
  context.font = `${SIZE * scale}px ui-monospace, Consolas, 'Courier New', monospace`;
  context.textBaseline = 'middle';
  // The width makes it fit its box, whatever typeface the device has.
  for (const { text, x, y, width, height } of pieces) context.fillText(text, x * canvas.width, (y + height / 2) * canvas.height, width * canvas.width);
  return createImageBitmap(canvas);
}
