import { packed } from '../../core/papers/pieces.ts';
import { areBlurred, readIn, type ReadIn } from '../../core/papers/stack.ts';
import { cameIn, type Paper, type Piece } from '../../core/records.ts';
import { withoutVin } from '../../core/vin.ts';
import type { OpenFile } from './open.ts';
import { CantRead, type Read, type Turn } from './recognize.ts';

/** A file that was read, whether the log has it already or not. */
export interface Item extends ReadIn {
  /** When it came in, in milliseconds. */
  at: number;
  isPhoto: boolean;
  /** What it is called in the inbox, as long as it is in there. */
  name?: string;
  /** Its record, if the log has it. */
  paper?: Paper;
  /** What becomes its record. */
  fresh?: Fresh;
}

export type Fresh = Pick<Paper, 'name' | 'type' | 'hash' | 'pages' | 'turned' | 'read' | 'preview'> & { file: Blob };

export const itemOf = (paper: Paper): Item => ({ ...readIn(paper), at: cameIn(paper), isPhoto: isPhoto(paper.type), paper });

export const isPhoto = (type: string): boolean => type.startsWith('image/');

/** Whether another photo would help. */
export const areHardToRead = (items: readonly Item[]): boolean => items.every((item) => item.isPhoto) && areBlurred(items);

type Recognize = (picture: ImageBitmap, page: number, signal?: AbortSignal) => Promise<Read>;

/** Milliseconds for one page, with loading the reader over a slow connection. After that it is stuck, and everything else would wait behind it. */
const PATIENCE = 5 * 60_000;

/** Longest side of a page in pixels, so that the small print can be read. */
const SHARP = 4096;
const LONGEST_NAME = 200;

/** Reads all of a file. `known` is a paper with the same content, so nobody has to read it twice. Throws `CantRead` without the reader. */
export async function readItem(opened: OpenFile, { name, at }: { name: string; at: number }, recognize: Recognize, known?: Paper): Promise<Item> {
  const isTable = opened.sheets.length > 0;
  const { pieces, turned } = known?.read ? { pieces: readIn(known).pieces, turned: (known.turned ?? []) as Turn[] } : await readPages(opened, recognize);
  const { file, type } = await opened.keep(turned[0] ?? 0);
  const fresh: Fresh = {
    name: withoutVin(opened.name).slice(-LONGEST_NAME),
    type,
    hash: opened.hash,
    file,
    // A photo is kept upright.
    ...(await toldOf(opened, pieces, turned, isPhoto(type))),
  };
  return { name, at, isPhoto: isPhoto(type), pages: Math.max(1, opened.pages.length), pieces, ...(isTable && { sheets: opened.sheets }), fresh };
}

/** Reads a file that is in the log just as it came. `null` for a spreadsheet, whose cells nobody has to recognize. Throws `CantRead` without the reader. */
export async function readKept(opened: OpenFile, recognize: Recognize): Promise<Partial<Paper> | null> {
  if (opened.sheets.length > 0) return null;
  const { pieces, turned } = await readPages(opened, recognize);
  return toldOf(opened, pieces, turned, false);
}

async function toldOf(opened: OpenFile, pieces: readonly Piece[], turned: Turn[], isUpright: boolean): Promise<Pick<Paper, 'pages' | 'turned' | 'read' | 'preview'>> {
  const preview = await opened.preview(turned[0] ?? 0).catch(() => undefined);
  return {
    ...(opened.sheets.length === 0 && { pages: opened.pages.length, read: packed(pieces.map((piece) => ({ ...piece, text: withoutVin(piece.text) }))) }),
    ...(!isUpright && turned.some((turn) => turn !== 0) && { turned }),
    ...(preview && { preview }),
  };
}

async function readPages({ pages }: OpenFile, recognize: Recognize): Promise<{ pieces: Piece[]; turned: Turn[] }> {
  const pieces: Piece[] = [];
  const turned: Turn[] = [];
  for (const [index, page] of pages.entries()) {
    const words = await page.words();
    if (words) {
      pieces.push(...words);
      turned.push(0);
      continue;
    }
    const picture = await page.draw(SHARP);
    const read = await recognize(picture, index, AbortSignal.timeout(PATIENCE))
      .catch((error: unknown): Read => {
        // It is kept all the same, and its owner can say what is on it.
        if (error instanceof CantRead && error.why === 'picture') return { pieces: [], turned: 0 };
        throw error instanceof CantRead ? error : new CantRead('loading', error);
      })
      .finally(() => picture.close());
    pieces.push(...read.pieces);
    turned.push(read.turned);
  }
  return { pieces, turned };
}
