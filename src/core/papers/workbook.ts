import { unzip } from '../zip.ts';
import { FORMATS, shownAs } from './table-format.ts';

export interface Sheet {
  name: string;
  /**
   * As Excel shows them, except that a day is always '2026-12-27', or '2026-12-27 14:30' if its time is shown too.
   * What is only shown as a month or a year stays that: '2026-12', '2026'. Merged cells have their value in the first
   * of them, so that a cost doesn't count twice.
   */
  cells: string[][];
}

/** What all sheets of a file share. */
interface Book {
  strings: readonly string[];
  /** The format of every style. */
  formats: readonly string[];
  /** Whether days are counted from 1904, as Excel once did on a Mac. */
  from1904: boolean;
}

/** The sheets of an XLSX file, without the hidden and the empty ones. Throws if it isn't one, or if it's damaged. */
export async function sheetsOf(bytes: Uint8Array): Promise<Sheet[]> {
  const files = new Map(Array.from(await unzip(bytes), ([path, file]) => [path.toLowerCase(), file]));
  const read = (path = '') => new TextDecoder().decode(files.get(path.toLowerCase()));
  const linksOf = (path: string) => Array.from(
    elementsOf(read(path.replace(/[^/]*$/, '_rels/$&.rels')), 'Relationship'),
    ({ about: { Id, Type, Target = '' } }) => ({
      id: Id,
      type: Type?.replace(/^.*\//, ''),
      path: decodeURIComponent(new URL(Target, `http://x/${path}`).pathname.slice(1)),
    }),
  );

  const main = linksOf('').find(({ type }) => type === 'officeDocument')?.path ?? 'xl/workbook.xml';
  const workbook = read(main);
  if (!workbook.includes('sheet')) throw new Error('Not an XLSX file');
  const links = linksOf(main);
  const partOf = (type: string) => read(links.find((link) => link.type === type)?.path);
  const book: Book = {
    strings: Array.from(elementsOf(partOf('sharedStrings'), 'si'), ({ inside }) => textIn(inside)),
    formats: formatsIn(partOf('styles')),
    from1904: /^(1|true)$/.test(firstOf(workbook, 'workbookPr')?.about.date1904 ?? ''),
  };
  return Array.from(elementsOf(workbook, 'sheet'), ({ about: { name = '', state = 'visible', id } }) => ({
    name,
    cells: state === 'visible' ? cellsIn(read(links.find((link) => link.id === id)?.path), book) : [],
  })).filter(({ cells }) => cells.length > 0);
}

function cellsIn(sheet: string, book: Book): string[][] {
  const rows: string[][] = [];
  let row = -1;
  for (const { about, inside } of elementsOf(sheet, 'row')) {
    row = about.r ? Number(about.r) - 1 : row + 1;
    const cells: string[] = [];
    let column = -1;
    for (const cell of elementsOf(inside, 'c')) {
      column = cell.about.r ? columnOf(cell.about.r) : column + 1;
      const text = textOf(cell, book);
      if (text.trim() === '') continue;
      while (cells.length < column) cells.push('');
      cells[column] = text;
    }
    if (cells.length === 0) continue;
    while (rows.length < row) rows.push([]);
    rows[row] = cells;
  }
  return rows;
}

function textOf({ about: { t: type = 'n', s: style = '0' }, inside }: Element, { strings, formats, from1904 }: Book): string {
  if (type === 'inlineStr') return textIn(inside);
  const value = plain(firstOf(inside, 'v')?.inside ?? '');
  if (value === '') return '';
  if (type === 's') return strings[Number(value)] ?? '';
  if (type === 'b') return value === '1' ? 'TRUE' : 'FALSE';
  if (type === 'd') return value.slice(0, 16).replace('T', ' ').replace(' 00:00', '');
  return type === 'n' ? shownAs(formats[Number(style)] ?? 'General', Number(value), from1904) : value;
}

/** 'C12' is in the third column, which is number 2. */
const columnOf = (place: string) => Array.from(place.replace(/\d+$/, '')).reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

function formatsIn(styles: string): string[] {
  const own = new Map(Array.from(elementsOf(styles, 'numFmt'), ({ about }) => [Number(about.numFmtId), about.formatCode ?? '']));
  return Array.from(elementsOf(firstOf(styles, 'cellXfs')?.inside ?? '', 'xf'), ({ about }) => {
    const id = Number(about.numFmtId ?? 0);
    return own.get(id) ?? FORMATS[id] ?? 'General';
  });
}

interface Element {
  about: Record<string, string | undefined>;
  inside: string;
}

/** The elements with this name, whatever their prefix. One that is inside of another isn't found. */
function* elementsOf(xml: string, name: string): Generator<Element> {
  const tag = `(?:[\\w.-]+:)?${name}`;
  const pattern = new RegExp(`<${tag}((?:\\s+[\\w.:-]+\\s*=\\s*(?:"[^"]*"|'[^']*'))*)\\s*(?:/>|>([^]*?)</${tag}\\s*>)`, 'g');
  for (const [, about = '', inside = ''] of xml.matchAll(pattern)) {
    const pairs = Array.from(about.matchAll(/([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g));
    yield { about: Object.fromEntries(pairs.map(([, key, double, single]) => [key, plain(double ?? single ?? '')])), inside };
  }
}

const firstOf = (xml: string, name: string): Element | undefined => elementsOf(xml, name).next().value ?? undefined;

/** All of a text, whose parts can look different. Japanese files also tell how to pronounce it. */
const textIn = (xml: string) =>
  Array.from(elementsOf(xml.replace(/<((?:\w+:)?rPh)\b[^]*?<\/\1>/g, ''), 't'), ({ inside }) => plain(inside)).join('');

const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const plain = (xml: string) => xml
  .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, decimal?: string, name?: string) =>
    name ? SIGNS[name] ?? all : String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal)))
  .replace(/_x([\da-f]{4})_/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
  .replace(/\r\n?/g, '\n');
