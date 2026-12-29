import type { Turn } from './recognize.ts';
import { columnsIn, wordsIn } from './recognize-columns.ts';
import { bendAt, cutOut, TALL, type Dots } from './recognize-cut.ts';
import type { Networks } from './recognize-page.ts';
import { placed, stripsIn, tiltOf, type Strip } from './recognize-strips.ts';
import { signsIn, STEP } from './recognize-text.ts';

/** How many dots a network gets, from where on one counts as print, and how sure it has to be of a line as a whole. */
interface Look {
  dots: number;
  print: number;
  sure: number;
}

/** The first look only has to miss nothing. Whatever it takes for print by mistake, the second one drops. */
const FIRST: Look = { dots: 960 * 720, print: 0.1, sure: 0.2 };
const SECOND: Look = { dots: 1280 * 960, print: 0.2, sure: 0.4 };

/** The second look shows small print this many dots high. Any larger, and the letters of dot printers fall apart. */
const HIGH = 20;

/** Finds the lines of print on a page, and which way is up. */
export async function linesIn(picture: Dots, networks: Networks): Promise<{ strips: Strip[]; turned: Turn }> {
  const whole: Strip = { x: picture.width / 2, y: picture.height / 2, width: picture.width, height: picture.height, tilt: 0, bends: [0] };
  let strips = await find(picture, whole, FIRST, networks.glance);
  if (strips.length > 0) {
    // Without the table around the paper there are more dots for the print.
    const part = around(strips, picture);
    const heights = strips.map(({ height }) => height).sort((a, b) => a - b);
    const scale = Math.min(1, HIGH / heights[Math.floor(heights.length / 10)]!);
    strips = await find(picture, part, { ...SECOND, dots: Math.min(SECOND.dots, scale * scale * part.width * part.height) }, networks.find);
  }
  strips = strips.flatMap((strip) => (strip.height > 1.7 * strip.width ? digitsIn(picture, strip) : [strip]));
  // Lines that run up or down the picture were found one way or the other. They all have to go the same way.
  let tilt = tiltOf(strips);
  strips = strips.map((strip) => (Math.cos(strip.tilt - tilt) < 0 ? turnedAround(strip) : strip));
  if (await isUpsideDown(picture, strips, networks)) {
    strips = strips.map(turnedAround);
    tilt += Math.PI;
  }
  const quarters = Math.round(tilt / (Math.PI / 2));
  return { strips, turned: ((((-quarters % 4) + 4) % 4) * 90) as Turn };
}

/** What the network that finds print was trained with: the average and the spread of blue, green and red. */
const MEAN = [0.406, 0.456, 0.485];
const SPREAD = [0.225, 0.224, 0.229];

/** Finds the lines of print in a part of the picture. */
async function find(picture: Dots, part: Strip, { dots, print, sure }: Look, network: Networks['find']): Promise<Strip[]> {
  const scale = Math.min(1, Math.sqrt(dots / (part.width * part.height)));
  const [width, height] = [Math.ceil((part.width * scale) / 32) * 32, Math.ceil((part.height * scale) / 32) * 32];
  const input = cutOut(picture, { ...part, width: width / scale, height: height / scale }, width, height);
  for (let at = 0; at < input.length; at++) {
    const color = Math.floor(at / (width * height));
    input[at] = ((input[at]! + 1) / 2 - MEAN[color]!) / SPREAD[color]!;
  }
  return stripsIn(await network(input, width, height), width, height, print, sure).map((strip) => ({
    ...placed({ x: (strip.x - width / 2) / scale, y: (strip.y - height / 2) / scale }, part),
    width: strip.width / scale,
    height: strip.height / scale,
    tilt: strip.tilt + part.tilt,
    bends: strip.bends.map((bend) => bend / scale),
  }));
}

/** The part of the picture that has all the print, as level as the print lies. */
function around(strips: readonly Strip[], picture: Dots): Strip {
  const tilt = tiltOf(strips);
  const corners = strips
    .flatMap((strip) => [-1, 1].flatMap((right) => [-1, 1].map((down) => placed({ x: (right * strip.width) / 2, y: (down * strip.height) / 2 }, strip))))
    .map((corner) => placed(corner, { x: 0, y: 0, tilt: -tilt }));
  const [across, down] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const [left, right, top, bottom] = [Math.min(...across), Math.max(...across), Math.min(...down), Math.max(...down)];
  // The first look may have missed something at the edge.
  const more = 0.08 * Math.max(picture.width, picture.height);
  return { ...placed({ x: (left + right) / 2, y: (top + bottom) / 2 }, { x: 0, y: 0, tilt }), width: right - left + more, height: bottom - top + more, tilt, bends: [0] };
}

/** In a narrow column, digits below each other look like one patch. The paper between them parts them. */
function digitsIn(picture: Dots, strip: Strip): Strip[] {
  const middle = placed({ x: 0, y: bendAt(strip, 0.5) }, strip);
  const down: Strip = { ...middle, width: strip.height, height: strip.width, tilt: strip.tilt + Math.PI / 2, bends: [0] };
  const step = down.height / TALL;
  const long = Math.ceil(down.width / step);
  // The gaps between the dots of a dot printer are smaller than this.
  return columnsIn(wordsIn(cutOut(picture, down, long), long).flat(), 4)
    .filter(({ from, to }) => to - from > TALL / 4)
    .map(({ from, to }) => ({ ...strip, ...placed({ x: ((from + to - long) / 2) * step, y: 0 }, down), height: 1.5 * (to - from) * step, bends: [0] }));
}

const turnedAround = (strip: Strip): Strip => ({ ...strip, tilt: strip.tilt + Math.PI, bends: strip.bends.map((bend) => -bend).reverse() });

/** Reads up to twelve lines both ways, until it's clear. The wrong way makes little sense. */
async function isUpsideDown(picture: Dots, strips: readonly Strip[], networks: Networks): Promise<boolean> {
  const some = strips.filter(({ width, height }) => width > 4 * height && width < 16 * height);
  let more = 0;
  // They come from all over the page, because one part of it can be blurred.
  for (let at = 0; at < some.length && Math.abs(more) < 1; at += Math.ceil(some.length / 12)) {
    more += (await sense(picture, turnedAround(some[at]!), networks)) - (await sense(picture, some[at]!, networks));
  }
  return more > 0;
}

/** How sure the network is of the letters in a strip on average. */
async function sense(picture: Dots, strip: Strip, networks: Networks): Promise<number> {
  const long = Math.ceil((strip.width * TALL) / strip.height / STEP) * STEP;
  const signs = signsIn(await networks.read(cutOut(picture, strip, long), long)).filter(({ text }) => text !== ' ');
  return signs.reduce((sum, { sure }) => sum + sure, 0) / Math.max(1, signs.length);
}
