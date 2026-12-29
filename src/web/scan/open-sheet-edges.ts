import type { Dots, Line } from './open-sheet-lines.ts';

/** A place in a picture, from its top left corner. */
export interface Point {
  x: number;
  y: number;
}

/** The edge of a sheet near a line, looked up at every second dot. Paper bends, so it is never quite straight. */
export interface Edge extends Line {
  /** Where along the line the first place is. The four edges of a sheet follow each other clockwise. */
  first: number;
  /** How far the edge is from the line at each place, toward the paper. */
  aside: Float32Array;
  /** How bright the paper is there, and how much darker it is on the other side. */
  bright: Float32Array;
  step: Float32Array;
}

export const EVERY = 2;
/** How far from its line an edge may be. */
export const ASIDE = 18;
/** What is less dark than this next to the paper is no edge. */
export const DARKER = 8;
/** A smaller part of the photo isn't cut out. */
const SMALLEST = 0.08;

export const pointAt = ({ angle, off }: Line, { width, height }: Dots, along: number, aside: number): Point => ({
  x: width / 2 + (off + aside) * Math.cos(angle) + along * Math.sin(angle),
  y: height / 2 + (off + aside) * Math.sin(angle) - along * Math.cos(angle),
});

/** Which place of an edge is closest to a point. */
export const placeOf = ({ angle, first }: Edge, { width, height }: Dots, { x, y }: Point): number => ((x - width / 2) * Math.sin(angle) - (y - height / 2) * Math.cos(angle) - first) / EVERY;

export const valueAt = ({ data, width, height }: Dots, x: number, y: number): number =>
  data[Math.min(height - 1, Math.max(0, Math.floor(y))) * width + Math.min(width - 1, Math.max(0, Math.floor(x)))]!;

/** Whether a point is in the picture, or at most so far outside. */
export const isIn = ({ width, height }: Dots, { x, y }: Point, by = 0): boolean => x >= -by && y >= -by && x <= width + by && y <= height + by;

/** Follows the edge along a line: of all ways through its surroundings it takes the steepest that has no sharp bends. */
export function followed(line: Line, dots: Dots): Edge {
  const half = Math.hypot(dots.width, dots.height) / 2;
  let [first, last] = [-half, half];
  while (first < last && !isIn(dots, pointAt(line, dots, first, 0), -3)) first += EVERY;
  while (first < last && !isIn(dots, pointAt(line, dots, last, 0), -3)) last -= EVERY;
  const count = Math.max(1, Math.floor((last - first) / EVERY) + 1);
  const wide = 2 * ASIDE + 1;
  const [cos, sin] = [Math.cos(line.angle), Math.sin(line.angle)];
  const sums = new Float32Array(count * wide);
  const from = new Int8Array(count * wide);
  for (let place = 0; place < count; place++) {
    const start = pointAt(line, dots, first + place * EVERY, -ASIDE);
    for (let way = 0; way < wide; way++) {
      const [x, y] = [start.x + way * cos, start.y + way * sin];
      const steep = valueAt(dots, x + 2 * cos, y + 2 * sin) - valueAt(dots, x - 2 * cos, y - 2 * sin);
      const before = (place - 1) * wide + way;
      let [best, by] = [place ? sums[before]! : 0, 0];
      if (place && way && sums[before - 1]! - 4 > best) [best, by] = [sums[before - 1]! - 4, -1];
      if (place && way < wide - 1 && sums[before + 1]! - 4 > best) [best, by] = [sums[before + 1]! - 4, 1];
      sums[before + wide] = best + Math.min(50, Math.max(0, steep));
      from[before + wide] = by;
    }
  }
  const edge: Edge = { ...line, first, aside: new Float32Array(count), bright: new Float32Array(count), step: new Float32Array(count) };
  const ends = sums.subarray((count - 1) * wide);
  let way = ends.indexOf(Math.max(...ends));
  for (let place = count - 1; place >= 0; place--) {
    edge.aside[place] = way - ASIDE;
    const { x, y } = pointAt(line, dots, first + place * EVERY, way - ASIDE);
    edge.bright[place] = valueAt(dots, x + 5 * cos, y + 5 * sin);
    edge.step[place] = edge.bright[place]! - valueAt(dots, x - 5 * cos, y - 5 * sin);
    way += from[place * wide + way]!;
  }
  return edge;
}

/** Top left, top right, lower right and lower left: where each line meets the one before it. */
export const cornersOf = (lines: readonly Line[], dots: Dots): Point[] => lines.map((line, index) => crossing(lines[(index + 3) % 4]!, line, dots));

function crossing(one: Line, other: Line, { width, height }: Dots): Point {
  const [a, b, c, d] = [Math.cos(one.angle), Math.sin(one.angle), Math.cos(other.angle), Math.sin(other.angle)];
  const both = a * d - b * c;
  return { x: width / 2 + (one.off * d - other.off * b) / both, y: height / 2 + (other.off * a - one.off * c) / both };
}

/** The part of the picture inside four corners. 0 if no sheet can lie like that. */
export function shareOf(corners: readonly Point[], dots: Dots): number {
  let area = 0;
  for (const [index, here] of corners.entries()) {
    const [before, after] = [corners[(index + 3) % 4]!, corners[(index + 1) % 4]!];
    if (!isIn(dots, here, 0.02 * dots.height)) return 0;
    const [ax, ay, bx, by] = [here.x - before.x, here.y - before.y, after.x - here.x, after.y - here.y];
    const turn = (Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180) / Math.PI;
    if (turn < 55 || turn > 125) return 0;
    area += (here.x * after.y - after.x * here.y) / 2;
  }
  const share = area / dots.width / dots.height;
  return share < SMALLEST ? 0 : share;
}

export const isWithin = ({ x, y }: Point, corners: readonly Point[], by: number): boolean =>
  corners.every((from, index) => {
    const to = corners[(index + 1) % 4]!;
    return ((to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x)) / Math.hypot(to.x - from.x, to.y - from.y) > -by;
  });

/** The places of an edge between its two corners, without so many at both ends. */
export function between(edge: Edge, index: number, corners: readonly Point[], dots: Dots, without = 0): [from: number, to: number] {
  const [from, to] = [corners[index]!, corners[(index + 1) % 4]!].map((corner) => placeOf(edge, dots, corner)) as [number, number];
  return [Math.max(0, Math.ceil(from + without)), Math.min(edge.step.length - 1, Math.floor(to - without))];
}

/** How clear and how straight all four edges are, up to 1. 0 if one of them is hidden for too long. */
export function clearness(edges: readonly Edge[], corners: readonly Point[], dots: Dots, worst: number, usual: number): number {
  let [clear, good] = [0, 0];
  for (const [index, edge] of edges.entries()) {
    const [from, to] = between(edge, index, corners, dots, 3);
    let [seen, straight] = [0, 0];
    for (let place = from; place <= to; place++) {
      if (edge.step[place]! < DARKER) continue;
      seen++;
      straight += Math.max(0, 1 - Math.abs(edge.aside[place]!) / ASIDE) * Math.min(1, edge.step[place]! / 40);
    }
    const all = to - from + 1;
    if (all < 2 || seen < worst * all) return 0;
    clear += seen / all / 4;
    good += straight / all / 4;
  }
  return clear < usual ? 0 : good;
}

/** The edge along the line that most of it follows between two places. A thumb on it doesn't bend it. */
export function straightened(edge: Edge, [from, to]: readonly [number, number], dots: Dots): Edge {
  let [start, slope] = [0, 0];
  for (let round = 0; round < 4; round++) {
    let [n, sumT, sumD, sumTT, sumTD] = [0, 0, 0, 0, 0];
    for (let place = from; place <= to; place++) {
      if (edge.step[place]! < DARKER) continue;
      const [t, d] = [edge.first + place * EVERY, edge.aside[place]!];
      const weight = 1 / (1 + ((d - start - slope * t) / 3) ** 2);
      n += weight;
      sumT += weight * t;
      sumD += weight * d;
      sumTT += weight * t * t;
      sumTD += weight * t * d;
    }
    const spread = n * sumTT - sumT * sumT;
    if (!(spread > 0)) return edge;
    slope = (n * sumTD - sumT * sumD) / spread;
    start = (sumD - slope * sumT) / n;
  }
  const angle = edge.angle + Math.atan(slope);
  const { x, y } = pointAt(edge, dots, 0, start);
  return followed({ angle, off: (x - dots.width / 2) * Math.cos(angle) + (y - dots.height / 2) * Math.sin(angle) }, dots);
}
