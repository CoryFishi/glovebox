import { AnnotationType, getDocument, GlobalWorkerOptions, Util, VerbosityLevel, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import rendererSrc from 'pdfjs-dist/legacy/build/pdf.renderer.min.mjs?url';
import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { Piece } from '../../core/records.ts';
import { CantOpen, type Opened } from './open-kind.ts';
import { lookAt } from './open-pdf-look.ts';
import { wideAs } from './open-pdf-wide.ts';
import { ABOVE, BELOW, hasGaps, makesSense, piecesOf, type Run } from './open-pieces.ts';

// The legacy build also runs in the browsers of older phones.
GlobalWorkerOptions.workerSrc = workerSrc;
GlobalWorkerOptions.rendererSrc = rendererSrc;

/** What pdf.js fetches when a file needs it: letters of other languages, fonts that a file only names, and pictures of rare kinds. */
const folder = (name: string) => new URL(`scan/pdf/${name}/`, document.baseURI).href;

export async function openPdf(data: Uint8Array): Promise<Opened> {
  const task = getDocument({
    data,
    cMapUrl: folder('cmaps'),
    standardFontDataUrl: folder('standard_fonts'),
    wasmUrl: folder('wasm'),
    iccUrl: folder('iccs'),
    verbosity: VerbosityLevel.ERRORS,
  });
  const close = () => void task.destroy();
  try {
    const pdf = await task.promise;
    // Some damage only shows once a page is needed.
    await pdf.getPage(1);
    const pages = Array.from({ length: pdf.numPages }, (_, index) => ({
      words: async () => wordsOf(await pdf.getPage(index + 1), index),
      draw: async (longest: number) => draw(await pdf.getPage(index + 1), longest),
    }));
    return { pages, close };
  } catch (error) {
    close();
    const { name } = error as Error;
    if (name === 'PasswordException') throw new CantOpen('locked');
    // Anything else means that pdf.js itself could not start.
    throw name.endsWith('Exception') ? new CantOpen('damaged') : error;
  }
}

async function draw(page: PDFPageProxy, longest: number): Promise<ImageBitmap> {
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: longest / Math.max(width, height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  // For the screen, pdf.js would wait whenever the window is hidden.
  await page.render({ canvas, viewport, intent: 'print' }).promise;
  page.cleanup();
  return createImageBitmap(canvas);
}

/** Letters that are drawn as part of a shop's sign. The rest of the page is still text. */
const LOGO = 30;

async function wordsOf(page: PDFPageProxy, index: number): Promise<Piece[] | null> {
  const [asPrinted, typed, { scan, drawn, lines, wide }] = await Promise.all([printedOn(page), typedOn(page), lookAt(page)]);
  const printed = asPrinted.map((run) => ({ ...run, ...wideAs(run.text, wide) }));
  page.cleanup();
  const { width, height } = page.getViewport({ scale: 1 });
  const upright = [...printed.filter(({ sideways }) => !sideways), ...typed];
  // Sideways text at the edge belongs to the form. If most of it is sideways, the page is.
  if (scan || lettersOf(upright) <= lettersOf(printed) / 2) return null;
  // Only the picture of such a page has all of its words.
  if (drawn > LOGO || hasGaps(upright)) return null;
  // One font can be nonsense while the others are fine.
  const good = [...Map.groupBy(upright, ({ font }) => font).values()].filter((runs) => makesSense(runs.map(({ text }) => text).join(' '))).flat();
  if (lettersOf(good) < lettersOf(upright) * 0.9) return null;
  return piecesOf(good, lines, index, width, height);
}

const lettersOf = (runs: readonly Run[]) => runs.reduce((sum, { text }) => sum + text.trim().length, 0);

interface PrintedRun extends Run {
  sideways: boolean;
}

async function printedOn(page: PDFPageProxy): Promise<PrintedRun[]> {
  const { transform, userUnit } = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!('str' in item) || !item.str.trim()) return [];
    const [along, slope, , , x, y] = Util.transform(transform, item.transform) as [number, number, number, number, number, number];
    const angle = Math.atan2(slope, along);
    const run = { text: item.str, x, y, width: item.width * userUnit, size: item.height * userUnit, font: item.fontName };
    return { ...(Math.abs(angle) > 0.2 ? levelled(run, angle) : run), sideways: Math.abs(angle) > 1 };
  });
}

/** A stamp such as 'PAID' is often tilted. This is the box around it. */
function levelled(run: Run, angle: number): Run {
  const [along, down] = [Math.cos(angle), Math.sin(angle)];
  const xs = [0, run.width * along].flatMap((end) => [end + ABOVE * run.size * down, end - BELOW * run.size * down]);
  const ys = [0, run.width * down].flatMap((end) => [end - ABOVE * run.size * along, end + BELOW * run.size * along]);
  const size = Math.max(...ys) - Math.min(...ys);
  return { ...run, x: run.x + Math.min(...xs), y: run.y + Math.max(...ys) - BELOW * size, width: Math.max(...xs) - Math.min(...xs), size };
}

interface Field {
  annotationType: number;
  rect: [left: number, bottom: number, right: number, top: number];
  hidden?: boolean;
  fieldType?: string;
  fieldValue?: string | string[];
  textContent?: string[];
  textAlignment?: number;
  defaultAppearanceData?: { fontSize: number };
}

/** What somebody typed into the fields of a form, or onto the page. pdf.js doesn't count it as text of the page. */
async function typedOn(page: PDFPageProxy): Promise<Run[]> {
  const viewport = page.getViewport({ scale: 1 });
  const fields = ((await page.getAnnotations()) as Field[]).filter(
    ({ annotationType, fieldType, hidden }) => !hidden && (annotationType === AnnotationType.FREETEXT || fieldType === 'Tx' || fieldType === 'Ch'),
  );
  return fields.flatMap(({ rect, textContent, fieldValue = '', textAlignment, defaultAppearanceData }) => {
    const corners = [...viewport.convertToViewportPoint(rect[0], rect[1]), ...viewport.convertToViewportPoint(rect[2], rect[3])];
    const [left, top, right, bottom] = Util.normalizeRect(corners) as [number, number, number, number];
    const lines = textContent ?? [fieldValue].flat().join(', ').split(/\r\n?|\n/);
    const size = Math.min(defaultAppearanceData?.fontSize || 11, bottom - top);
    // A single line stands in the middle of its field, several begin at the top.
    const first = lines.length === 1 ? (top + bottom + size) / 2 : top + size * 1.1;
    return lines.map((text, line) => {
      const width = Math.min(right - left, text.length * size * 0.5);
      return { text, x: textAlignment === 2 ? right - width : left, y: first - size * BELOW + line * size * 1.15, width, size, font: 'typed' };
    });
  });
}
