import { AnnotationMode, OPS, Util, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { wideTexts, type Wide } from './open-pdf-wide.ts';
import type { Line } from './open-pieces.ts';

type Six = [a: number, b: number, c: number, d: number, x: number, y: number];
type Point = readonly [x: number, y: number];

const FILLS = new Set<number>([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke]);
const PICTURES = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
/** From this share of the page on, a picture is what the page is about. */
const MOST = 0.6;
/** With fewer letters on top of it, it is a scan that somebody printed a line onto. */
const FEW = 300;
/** The largest letters of a headline, in points. */
const LETTER = 40;

/** What a page looks like besides its text. */
export interface Look {
  /**
   * The page is a picture. Many scanners put what they read themselves under it, as text nobody sees. It is worse than
   * what this device reads, and doesn't say where it is guessing.
   */
  scan: boolean;
  /** Letters that are drawn as shapes, so its text doesn't have them. Firefox does that with bold print when it saves a page as a PDF. */
  drawn: number;
  /** Upright lines, which keep the cells of a table apart. */
  lines: Line[];
  wide: Wide[];
}

export async function lookAt(page: PDFPageProxy): Promise<Look> {
  const { fnArray, argsArray } = await page.getOperatorList({ annotationMode: AnnotationMode.DISABLE });
  const view = page.getViewport({ scale: 1 });
  const lines: Line[] = [];
  const before: { at: Six; hidden: boolean }[] = [];
  let now = { at: view.transform as Six, hidden: false };
  let [covered, letters, drawn] = [0, 0, 0];
  for (const [index, operation] of fnArray.entries()) {
    const args = argsArray[index];
    if (operation === OPS.save || operation === OPS.paintFormXObjectBegin) before.push({ ...now });
    if (operation === OPS.restore || operation === OPS.paintFormXObjectEnd) now = before.pop() ?? now;
    if (operation === OPS.transform) now.at = Util.transform(now.at, args) as Six;
    if (operation === OPS.paintFormXObjectBegin && args[0]) now.at = Util.transform(now.at, args[0]) as Six;
    if (operation === OPS.setTextRenderingMode) now.hidden = args[0] === 3 || args[0] === 7;
    if (operation === OPS.showText && !now.hidden) letters += args[0].filter((glyph: { unicode?: string } | number | null) => typeof glyph === 'object' && glyph?.unicode?.trim()).length;
    // A path that ends without paint only limits what comes next.
    if (operation === OPS.constructPath && args[0] !== OPS.endPath && args[1][0]) {
      lines.push(...uprights(args[1][0], now.at));
      if (FILLS.has(args[0])) drawn += lettersIn(args[1][0], now.at);
    }
    if (PICTURES.has(operation)) {
      const share = shareOf(view, now.at);
      covered += share;
      // Whatever is under it can't be seen.
      if (share > MOST) letters = 0;
    }
  }
  return { scan: covered > MOST && letters < FEW, drawn, lines, wide: wideTexts(fnArray, argsArray) };
}

/** How much of a page a picture covers. In a PDF every picture is one unit wide and high, until the page stretches it. */
function shareOf({ width, height }: { width: number; height: number }, [a, b, c, d, x, y]: Six): number {
  const long = (most: number, start: number, one: number, two: number) =>
    Math.max(0, Math.min(most, start + Math.max(0, one, two, one + two)) - Math.max(0, start + Math.min(0, one, two, one + two)));
  return (long(width, x, a, c) * long(height, y, b, d)) / (width * height);
}

/** How many numbers follow each step of a path: move, line, two kinds of curves, and back to where it began. */
const STEPS = [2, 2, 6, 4, 0];
const [MOVE, LINE, CLOSE] = [0, 1, 4];

/** Every step of a path, with where it begins and ends on the page. */
function* stepsOf(path: Float32Array, [a, b, c, d, x, y]: Six): Generator<[step: number, from: Point, to: Point]> {
  let [from, first]: [Point, Point] = [
    [0, 0],
    [0, 0],
  ];
  for (let at = 0; at < path.length; ) {
    const step = path[at]!;
    const end = at + (STEPS[step] ?? path.length);
    const [px, py] = [path[end - 1]!, path[end]!];
    const to: Point = step === CLOSE ? first : [a * px + c * py + x, b * px + d * py + y];
    if (step === MOVE) first = to;
    yield [step, from, to];
    from = to;
    at = end + 1;
  }
}

function uprights(path: Float32Array, at: Six): Line[] {
  const lines: Line[] = [];
  for (const [step, from, to] of stepsOf(path, at)) {
    const { left, right, top, bottom } = boxOf([from, to]);
    if ((step === LINE || step === CLOSE) && right - left < 1 && bottom - top > 5) lines.push({ x: (left + right) / 2, top, bottom });
  }
  return lines;
}

/** How many letters a path draws. Side by side they make it wider than high, which an icon isn't. */
function lettersIn(path: Float32Array, at: Six): number {
  const shapes: Point[][] = [];
  for (const [step, , to] of stepsOf(path, at)) {
    if (step === MOVE) shapes.push([]);
    shapes.at(-1)?.push(to);
  }
  const letters = shapes.filter((shape) => {
    const { left, right, top, bottom } = boxOf(shape);
    // The bars of a barcode have four corners.
    const corners = new Set(shape.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`)).size;
    return corners > 4 && right - left < LETTER && bottom - top < LETTER;
  });
  const { left, right, top, bottom } = boxOf(letters.flat());
  return letters.length > 2 && right - left > 2 * (bottom - top) ? letters.length : 0;
}

function boxOf(points: readonly Point[]) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of points) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  return { left, right, top, bottom };
}
