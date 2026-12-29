import { files } from '../../core/files.ts';
import { cellsOfCsv } from '../../core/papers/csv.ts';
import { LARGEST, textOf, typeOf, XLSX } from '../../core/papers/file-type.ts';
import { sheetsOf, type Sheet } from '../../core/papers/workbook.ts';
import { papers } from '../../core/papers.ts';
import type { Piece } from '../../core/records.ts';
import { CantOpen, type Opened } from './open-kind.ts';
import { openText } from './open-text.ts';
import type { Turn } from './recognize.ts';

export { CantOpen, type WhyNot } from './open-kind.ts';

export interface OpenPage {
  /** The words that are in the file itself. `null` if the page is a picture, so somebody has to read it. */
  words(): Promise<Piece[] | null>;
  /** The page as the file has it, with a longest side of at most so many pixels. */
  draw(longest: number): Promise<ImageBitmap>;
}

export interface OpenFile {
  name: string;
  /** What it really is, whatever its name says. */
  type: string;
  /** The first 32 hex digits of its SHA-256. */
  hash: string;
  /** Empty for a spreadsheet. */
  pages: readonly OpenPage[];
  /** What is in a spreadsheet or a CSV file. Empty for everything else. */
  sheets: readonly Sheet[];
  /** What to keep: a photo redrawn upright and small, everything else as it came. */
  keep(turned: Turn): Promise<{ file: Blob; type: string }>;
  /** The first page very small, as a data address. `undefined` for a spreadsheet. */
  preview(turned: Turn): Promise<string | undefined>;
  close(): void;
}

const MAIL = 'message/rfc822';
/** How long a preview is, and how many letters its address may have. */
const PREVIEW = 160;
const PREVIEW_LETTERS = 6 * 1024;

/** Opens a photo, a PDF, a text or a spreadsheet. Throws `CantOpen`. */
export async function openFile(file: File): Promise<OpenFile> {
  if (file.size === 0) throw new CantOpen('empty');
  if (file.size > LARGEST) throw new CantOpen('too-large');
  await papers.load();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = typeOf(bytes, file.name);
  if (type === 'locked' || type === 'unknown') throw new CantOpen(type);
  const attached = type === MAIL && (await import('./open-mail.ts')).attachedTo(bytes);
  if (attached) return openFile(attached);
  const hash = await hashOf(bytes);
  const { pages, sheets = [], keep, close = () => {} } = await (type.startsWith('image/') ? openPhoto(file, type) : open(bytes, type));
  if (pages.length + sheets.length === 0) throw new CantOpen('empty');
  return {
    name: file.name,
    type,
    hash,
    pages,
    sheets,
    keep: async (turned) => {
      const kept = (await keep?.(turned)) ?? file.slice(0, file.size, type);
      return { file: kept, type: kept.type };
    },
    // Drawn larger first, thin lines and small print become gray instead of gaps.
    preview: async (turned) => pages[0] && small(await pages[0].draw(PREVIEW * 4), turned),
    close,
  };
}

/** What is in a spreadsheet that was kept as it came. */
export const sheetsIn = async (file: Blob, type: string): Promise<readonly Sheet[]> => (await open(new Uint8Array(await file.arrayBuffer()), type)).sheets ?? [];

/** What isn't a photo. */
async function open(bytes: Uint8Array, type: string): Promise<Opened> {
  if (type === 'application/pdf') return (await import('./open-pdf.ts')).openPdf(bytes);
  // Otherwise a lost connection would look like a damaged file.
  if (type === XLSX) await files.load();
  if (type === XLSX) return { pages: [], sheets: await sheetsOf(bytes).catch(() => Promise.reject(new CantOpen('damaged'))) };
  const text = textOf(bytes) ?? '';
  if (type === 'text/csv') return { pages: [], sheets: [{ name: '', cells: cellsOfCsv(text) }] };
  if (type === 'text/html') return openText((await import('./open-html.ts')).textOfHtml(text));
  if (type === MAIL) return openText((await import('./open-mail.ts')).textOfMail(bytes));
  return openText(text);
}

const openPhoto = async (photo: Blob, type: string): Promise<Opened> => (await import('./open-photo.ts')).openPhoto(photo, type);

async function hashOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

let last: { file: Blob; opened: Promise<Opened>; closing?: ReturnType<typeof setTimeout> } | undefined;

/** Draws a page of a paper that was kept. */
export async function drawPaper(file: Blob, type: string, page: number, longest: number, turned: Turn = 0): Promise<ImageBitmap> {
  // It was cut out of its photo before it was kept.
  if (type.startsWith('image/')) return createImageBitmap(turnedOn(await createImageBitmap(file), turned, longest));
  if (last?.file !== file) {
    forget();
    last = { file, opened: file.arrayBuffer().then((bytes) => open(new Uint8Array(bytes), type)) };
  }
  // Somebody who turns the pages wants the next one at once. Later the memory is worth more.
  clearTimeout(last.closing);
  last.closing = setTimeout(forget, 60_000);
  const drawn = (await last.opened).pages[page];
  if (!drawn) throw new CantOpen('damaged');
  const picture = await drawn.draw(longest);
  return turned ? createImageBitmap(turnedOn(picture, turned)) : picture;
}

function forget(): void {
  clearTimeout(last?.closing);
  void last?.opened.then(({ close }) => close?.(), () => {});
  last = undefined;
}

/** The first page as a data address, so it can be in a record. */
function small(picture: ImageBitmap, turned: Turn): string {
  const canvas = turnedOn(picture, turned, PREVIEW);
  // Safari can't write WebP and gives a PNG instead.
  const type = canvas.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  for (const quality of [0.7, 0.5, 0.3, 0.1]) {
    const address = canvas.toDataURL(type, quality);
    if (address.length <= PREVIEW_LETTERS) return address;
  }
  return canvas.toDataURL(type, 0);
}

/** The picture upright, and not longer than it may be. It closes the picture. */
function turnedOn(picture: ImageBitmap, turned: Turn, longest = Infinity): HTMLCanvasElement {
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const [width, height] = [picture.width * scale, picture.height * scale];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = (turned % 180 ? [height, width] : [width, height]).map(Math.round) as [number, number];
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turned * Math.PI) / 180);
  context.drawImage(picture, -width / 2, -height / 2, width, height);
  picture.close();
  return canvas;
}
