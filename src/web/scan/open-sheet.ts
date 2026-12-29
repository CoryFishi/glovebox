import { outlined, type Doubts, type Look } from './open-sheet-beyond.ts';
import { between, clearness, cornersOf, followed, isWithin, shareOf, straightened, type Edge, type Point } from './open-sheet-edges.ts';
import { calmed, linesIn, type Dots } from './open-sheet-lines.ts';

/** The corners of a sheet, in shares of its photo, clockwise from its top left one. */
export type Sheet = readonly [Point, Point, Point, Point];

type Photo = Pick<ImageData, 'data' | 'width' | 'height'>;

/** More than this, and the sheet could be larger. Measured with real and pretend photos: only from about 1.5 times as much does anything get cut off. */
const LIMITS: Doubts = { beside: 0.04, elsewhere: 0.012, goesOn: 0.45, band: 0.02, thinBand: 0.05, askew: 22 };
/** How many outlines are looked at closely. Those after them were only ever wrong. */
const TRIES = 4;

/** Finds the sheet of paper in a photo of about 500 dots. `null` if its edges aren't clear or if it could be larger than they say. */
export function findSheet(photo: Photo): Sheet | null {
  const colors = balanced(photo);
  const soft = colors.map(blurred);
  /** The corners of what turned out to be only a part of a sheet. */
  const tooSmall: Point[] = [];
  // On a white table a sheet has almost no edges, but its white is another one.
  for (const onlyColor of [false, true]) {
    const white = whitened(colors, onlyColor);
    const found = searched({ white, calm: calmed(white), colors: soft }, tooSmall);
    // Nobody holds a phone that straight: it is a picture of a screen or from a scanner, and all of it matters.
    if (found) return found.isLevel ? null : (found.corners.map(({ x, y }) => ({ x: x / photo.width, y: y / photo.height })) as unknown as Sheet);
  }
  return null;
}

/** Red, green and blue, so that the brightest dots of the photo are white. Under most lamps paper is bluer than a table, and this shows it. */
function balanced({ data, width, height }: Photo): [red: Dots, green: Dots, blue: Dots] {
  return [0, 1, 2].map((color) => {
    const counts = new Uint32Array(256);
    for (let at = color; at < data.length; at += 4) counts[data[at]!]!++;
    let [brighter, top] = [0, 255];
    while (top > 30 && (brighter += counts[top]!) < 0.05 * width * height) top--;
    const values = new Uint8Array(width * height);
    for (let at = 0; at < values.length; at++) values[at] = Math.min(255, (data[at * 4 + color]! * 215) / top);
    return { data: values, width, height };
  }) as [Dots, Dots, Dots];
}

/** How white each dot is: bright in all three colors, or with little color, no matter how bright. */
function whitened([red, green, blue]: readonly [Dots, Dots, Dots], onlyColor: boolean): Dots {
  const data = new Uint8Array(red.data.length);
  for (let at = 0; at < data.length; at++) {
    const [r, g, b] = [red.data[at]!, green.data[at]!, blue.data[at]!];
    data[at] = onlyColor ? (255 * Math.min(r, g, b)) / Math.max(40, r, g, b) : Math.min(r, g, b);
  }
  return { ...red, data };
}

/** Each dot gets the mean of the 5 × 5 around it. */
function blurred({ data, width, height }: Dots): Dots {
  const sums = summed(summed(data, width, height, 1, width), height, width, width, 1);
  const soft = new Uint8Array(sums.length);
  for (let at = 0; at < soft.length; at++) soft[at] = sums[at]! / 25;
  return { data: soft, width, height };
}

/** Adds up the five dots around each dot of each row. */
function summed(values: Uint8Array | Uint16Array, long: number, rows: number, step: number, down: number): Uint16Array {
  const sums = new Uint16Array(values.length);
  for (let row = 0; row < rows; row++) {
    const [first, last] = [row * down, row * down + (long - 1) * step];
    let sum = 3 * values[first]! + values[Math.min(last, first + step)]! + values[Math.min(last, first + 2 * step)]!;
    for (let at = first; at <= last; at += step) {
      sums[at] = sum;
      sum += values[Math.min(last, at + 3 * step)]! - values[Math.max(first, at - 2 * step)]!;
    }
  }
  return sums;
}

function searched(look: Look, tooSmall: Point[]): { corners: Point[]; isLevel: boolean } | undefined {
  const { calm } = look;
  for (const edges of outlinesIn(calm).slice(0, TRIES)) {
    const corners = cornersOf(edges, calm);
    const straight = tooSmall.every((point) => isWithin(point, corners, 0.02 * calm.height)) && straightenedAll(edges, calm);
    if (!straight) continue;
    const { outline, doubts } = outlined(straight, look);
    if (Object.entries(LIMITS).every(([doubt, most]) => doubts[doubt as keyof Doubts] <= most)) return { corners: cornersOf(outline, calm), isLevel: straight.every(isLevel) };
    tooSmall.push(...corners);
  }
  return undefined;
}

/** Less than half a degree from level or upright. The angle of a sharp edge isn't known any better than that. */
const isLevel = ({ angle }: Edge) => Math.abs(angle / (Math.PI / 2) - Math.round(angle / (Math.PI / 2))) * 90 < 0.5;

/** All sets of four edges that could be a sheet, the clearest first. */
function outlinesIn(calm: Dots): Edge[][] {
  const [tops, rights, lows, lefts] = linesIn(calm).map((lines) => lines.map((line) => followed(line, calm))) as [Edge[], Edge[], Edge[], Edge[]];
  const found: { edges: Edge[]; good: number }[] = [];
  for (const top of tops) for (const right of rights) for (const low of lows) for (const left of lefts) {
    const edges = [top, right, low, left];
    const corners = cornersOf(edges, calm);
    const share = shareOf(corners, calm);
    const clear = share && clearness(edges, corners, calm, 0.55, 0.7);
    // Of two that are equally clear, the larger one leaves less out.
    if (clear) found.push({ edges, good: clear + 0.3 * Math.sqrt(share) });
  }
  return found.sort((a, b) => b.good - a.good).map(({ edges }) => edges);
}

/** `undefined` if they are no clear edges of a sheet after all. */
function straightenedAll(edges: readonly Edge[], calm: Dots): readonly Edge[] | undefined {
  for (let round = 0; round < 2; round++) {
    const corners = cornersOf(edges, calm);
    if (!shareOf(corners, calm)) return undefined;
    edges = edges.map((edge, index) => straightened(edge, between(edge, index, corners, calm, 3), calm));
  }
  const corners = cornersOf(edges, calm);
  return shareOf(corners, calm) && clearness(edges, corners, calm, 0.7, 0.88) ? edges : undefined;
}
