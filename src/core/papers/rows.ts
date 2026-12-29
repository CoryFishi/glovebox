import type { Piece } from '../records.ts';
import type { Row } from './paper.ts';

/** A piece by its middle. `level` is where that would be if the paper lay flat and straight. */
interface Spot {
  piece: Piece;
  x: number;
  /** Without the bend that is being tried. */
  y: number;
  left: number;
  right: number;
  height: number;
  level: number;
}

/**
 * Puts the pieces of a paper into lines, page by page from top to bottom. On a photo the lines are often a little crooked,
 * and a receipt curls, so the right end of a line can be as high as the left end of the one before.
 */
export function rowsOf(pieces: readonly Piece[]): Row[] {
  const pages = new Map<number, Piece[]>();
  for (const piece of pieces) if (piece.text.trim()) pages.set(piece.page, [...(pages.get(piece.page) ?? []), piece]);
  return [...pages.keys()].sort((a, b) => a - b).flatMap((page) => rowsOn(page, pages.get(page)!));
}

/** Cameras are never sure of every letter on a page. Words from a file have no `sure`, or 1 once they were saved. */
export const isPhoto = (pieces: readonly Piece[]): boolean => pieces.some(({ sure = 1 }) => sure < 1);

function rowsOn(page: number, pieces: readonly Piece[]): Row[] {
  // A receipt can be small in its photo. How lines run is measured in shares of what is written on it.
  const [left, right] = [Math.min(...pieces.map(({ x }) => x)), Math.max(...pieces.map(({ x, width }) => x + width))];
  const [top, bottom] = [Math.min(...pieces.map(({ y }) => y)), Math.max(...pieces.map(({ y, height }) => y + height))];
  const size = Math.max(right - left, bottom - top, 0.2);
  const [across, down] = [(x: number) => (x - (left + right) / 2) / size + 0.5, (y: number) => (y - (top + bottom) / 2) / size + 0.5];
  const spots = pieces.map((piece) => {
    const y = down(piece.y + piece.height / 2);
    return { piece, x: across(piece.x + piece.width / 2), y, left: across(piece.x), right: across(piece.x + piece.width), height: piece.height / size, level: y };
  });
  // A page from a file lies straight.
  if (isPhoto(pieces)) flatten(spots);
  return together(spots).rows
    .sort((a, b) => levelOf(a) - levelOf(b))
    .map((row) => row.sort((a, b) => a.left - b.left))
    .map((row) => ({ page, text: textOf(row), pieces: row.map(({ piece }) => piece) }));
}

const levelOf = (row: readonly Spot[]) => row.reduce((sum, { level }) => sum + level, 0) / row.length;
const middle = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;

/** Two pieces that would be in one line at a certain slope. */
interface Pair {
  slope: number;
  /** How far apart they are, in heights of the smaller one, and where. */
  across: number;
  y: number;
  /** Less if one is written larger than the other: a large total stands next to a large amount. */
  weight: number;
}

/** How steep lines are looked for, in shares of the page: a photo held 15 degrees askew has 0.2. */
const STEEPEST = 0.25;
const STEP = 0.005;
const SLOPES = Array.from({ length: Math.round((2 * STEEPEST) / STEP) + 1 }, (_, index) => index * STEP - STEEPEST);
/** The page is looked at in so many bands from top to bottom, because the lines fan out and bend. */
const BANDS = 16;

/** A way the lines can run. Taken from the side or from below, they fan out. */
interface Fan {
  /** In the middle of the page. */
  slope: number;
  /** How much steeper the last line is than the first. */
  change: number;
}

/** Column edges lean by at most 45 in 100, and are told apart by 1 in 100. */
const [LEAN, LEANS] = [0.01, 45];
/** Two tries with nearly the same slope lead to the same lines. */
const SAME = 0.01;
/** If a flat page has so many lines less one way than any other, it runs that way. */
const CLEARLY = 2.5;
/** How much steeper or flatter the lines may be than they look at first. On folded paper, an amount can seem to stand level with the words one line below its own. */
const TILTS = [0.03, -0.03, 0.045, -0.045, 0.06, -0.06, 0.08, -0.08];
/** How much higher or lower both ends of a line may be than its middle, because receipts curl. */
const [CURLED, OTHER_BENDS] = [[0.03, -0.03], [0.015, -0.015, 0.045, -0.045]];

interface Try {
  bend: number;
  slope: number;
  levels: number[];
  /** About how many lines there are, and more for all that speaks against them. The smaller, the better. */
  value: number;
}

function flatten(spots: readonly Spot[]): void {
  const heights = spots.map(({ y }) => y);
  const turned = -slantOf(spots) / 2;
  const tries: Try[] = [];
  const bentBy = (bend: number, against: number, fansFrom = ([best]: readonly Fan[]): readonly Fan[] => [best!]): void => {
    spots.forEach((spot, index) => { spot.y = heights[index]! - bend * 4 * (spot.x - 0.5) ** 2; });
    const pairs = pairsOf(spots);
    if (pairs.length === 0) return;
    const bands = bandsOf(pairs);
    fansFrom(fansOf(pairs, bands)).forEach((fan, index) => {
      const slopes = smoothest(bands, (y) => fan.slope + fan.change * (y - 0.5));
      const slope = slopes.reduce((sum, one) => sum + one, 0) / BANDS;
      if (tries.some((one) => one.bend === bend && Math.abs(one.slope - slope) < SAME)) return;
      straighten(spots, slopes);
      const { rows, loose } = together(spots);
      tries.push({ bend, slope, levels: spots.map(({ level }) => level), value: rows.length + loose + 20 * unevenness(spots) + 20 * Math.min(0.1, Math.abs(slope - turned)) + (index && !against ? 0.3 : against) });
    });
  };
  bentBy(0, 0, ([best, ...others]) => [best!, ...others.slice(0, 2), { slope: 0, change: 0 }]);
  for (const bend of CURLED) bentBy(bend, 1.5);
  const inOrder = () => tries.sort((a, b) => a.value - b.value);
  const [first, second] = inOrder();
  if (!first) return;
  if (first.bend || (second && second.value < first.value + CLEARLY)) {
    bentBy(0, 1.5, ([best]) => TILTS.map((tilt) => ({ slope: best!.slope + tilt, change: best!.change })));
    for (const bend of OTHER_BENDS) bentBy(bend, 1.5);
  }
  const [{ levels }] = inOrder() as [Try];
  spots.forEach((spot, index) => { spot.level = levels[index]!; });
}

/** How the left and right edges of columns lean: to the left further down if the page is turned clockwise. */
function slantOf(spots: readonly Spot[]): number {
  const near = 0.35 * middle(spots.map(({ left, right, piece }) => (right - left) / piece.text.length));
  const votes = new Float64Array(2 * LEANS + 1);
  for (const one of spots) {
    for (const other of spots) {
      const down = other.y - one.y;
      if (down < 0.7 * one.height || down > 0.4) continue;
      for (const across of [other.left - one.left, other.right - one.right]) {
        const [lean, reach] = [across / down / LEAN, Math.max(1, near / down / LEAN)];
        for (let index = Math.max(-LEANS, Math.ceil(lean - reach)); index <= Math.min(LEANS, Math.floor(lean + reach)); index += 1) votes[index + LEANS]! += (1 - ((index - lean) / reach) ** 2) * Math.min(1, down / (4 * one.height));
      }
    }
  }
  return (votes.indexOf(Math.max(...votes)) - LEANS) * LEAN;
}

function straighten(spots: readonly Spot[], slopes: readonly number[]): void {
  for (const spot of spots) {
    spot.level = spot.y;
    // Which line it is on decides its slope, and that is only known once it is straightened.
    for (let round = 0; round < 3; round += 1) spot.level = spot.y - slopeAt(slopes, spot.level) * (spot.x - 0.5);
  }
  unbend(spots);
}

/** Two pieces beside each other that can be on one line. */
interface Link {
  one: Spot;
  /** To the right of it. */
  other: Spot;
  /** How much higher or lower, in heights of the smaller one. */
  off: number;
}

const byLevel = (spots: readonly Spot[]): Spot[] => [...spots].sort((a, b) => a.level - b.level);

/** All pieces beside each other that aren't further apart than this. */
function linksOf(spots: readonly Spot[], near: number): Link[] {
  const links: Link[] = [];
  const sorted = byLevel(spots);
  sorted.forEach((spot, at) => {
    for (let index = at + 1; index < sorted.length; index += 1) {
      const next = sorted[index]!;
      const down = next.level - spot.level;
      if (down > near * spot.height) break;
      if (down > near * next.height) continue;
      const [one, other] = spot.left < next.left ? [spot, next] : [next, spot];
      if (other.left >= one.right - 0.01) links.push({ one, other, off: down / Math.min(spot.height, next.height) });
    }
  });
  return links;
}

/** The lines of a text are equally far apart. At a wrong slope they aren't, because the middle of a longer one is further right. */
function unevenness(spots: readonly Spot[]): number {
  const below = new Map<Spot, Spot>();
  const sorted = byLevel(spots);
  sorted.forEach((one, at) => {
    for (let index = at + 1; index < sorted.length; index += 1) {
      const next = sorted[index]!;
      const down = next.level - one.level;
      if (down >= 2.4 * one.height) return;
      if (down < 0.4 * one.height || Math.min(one.right, next.right) - Math.max(one.left, next.left) < 0.3 * Math.min(one.right - one.left, next.right - next.left)) continue;
      below.set(one, next);
      return;
    }
  });
  const all = [...below].flatMap(([one, next]) => {
    const last = below.get(next);
    return last ? [Math.min(0.5, Math.abs(2 * next.level - one.level - last.level) / Math.min(one.height, next.height, last.height))] : [];
  });
  return all.reduce((sum, one) => sum + one, 0) / Math.max(1, all.length);
}

function pairsOf(spots: readonly Spot[]): Pair[] {
  const pairs: Pair[] = [];
  for (const one of spots) {
    for (const other of spots) {
      const across = other.x - one.x;
      if (other.left < one.right - 0.01 || Math.abs(other.y - one.y) > STEEPEST * across + one.height) continue;
      const height = Math.min(one.height, other.height);
      pairs.push({ slope: (other.y - one.y) / across, across: across / height, y: (one.y + other.y) / 2, weight: height / Math.max(one.height, other.height) });
    }
  }
  return pairs;
}

/** How well a pair fits a slope: 1 if they are level, less than 0 if one is half a line higher. */
function fits(pair: Pair, slope: number): number {
  const off = Math.abs(pair.slope - slope) * pair.across;
  return off < 0.4 ? pair.weight * (1 - (off / 0.4) ** 2) : off < 0.9 ? -0.25 : 0;
}

const CHANGES = Array.from({ length: 11 }, (_, index) => (index - 5) * 0.06);

/** The ways that fit the most pairs, the best one first. In a table, lines that run from one row into the next fit nearly as well as its own. */
function fansOf(pairs: readonly Pair[], bands: readonly Float64Array[]): Fan[] {
  const against = (slope: number, change: number) => (Math.abs(slope) + Math.abs(change)) * 0.5 * Math.sqrt(pairs.length);
  let [near, most] = [0, -Infinity];
  for (const change of CHANGES) {
    const more = bands.map((_, at) => Math.round((change * ((at + 0.5) / BANDS - 0.5)) / STEP));
    for (let index = 0; index < SLOPES.length; index += 1) {
      let value = -against(SLOPES[index]!, change);
      for (let at = 0; at < BANDS; at += 1) value += bands[at]![index + more[at]!] ?? 0;
      if (value > most) [near, most] = [change, value];
    }
  }
  // The bands only show it roughly.
  const fans = SLOPES.filter((_, index) => index % 2 === 0).map((slope) => ({ slope, change: 0, value: -Infinity }));
  for (const change of CHANGES.filter((one) => Math.abs(one - near) < 0.13)) {
    const values = fans.map(({ slope }) => -against(slope, change));
    for (const pair of pairs) {
      const [slope, reach] = [pair.slope - change * (pair.y - 0.5), 0.9 / pair.across];
      const [from, to] = [Math.max(0, Math.ceil((slope - reach + STEEPEST) / STEP / 2)), Math.min(fans.length - 1, Math.floor((slope + reach + STEEPEST) / STEP / 2))];
      for (let index = from; index <= to; index += 1) values[index]! += fits(pair, pair.slope - slope + fans[index]!.slope);
    }
    values.forEach((value, index) => { if (value > fans[index]!.value) fans[index] = { slope: fans[index]!.slope, change, value }; });
  }
  const best = Math.max(...fans.map(({ value }) => value));
  return fans
    .filter(({ value }, index) => value >= best / 2 && fans.slice(Math.max(0, index - 4), index + 5).every((other) => other.value <= value))
    .sort((a, b) => b.value - a.value);
}

/** How well the pairs in each band fit each slope, from top to bottom. */
function bandsOf(pairs: readonly Pair[]): Float64Array[] {
  const bands = Array.from({ length: BANDS }, () => new Float64Array(SLOPES.length));
  for (const pair of pairs) {
    const at = Math.min(BANDS - 1, Math.max(0, pair.y * BANDS - 0.5));
    const [above, share] = [Math.floor(at), at % 1];
    // Further off, it has no say.
    const reach = 0.9 / pair.across;
    const [from, to] = [Math.max(0, Math.ceil((pair.slope - reach + STEEPEST) / STEP)), Math.min(SLOPES.length - 1, Math.floor((pair.slope + reach + STEEPEST) / STEP))];
    for (let index = from; index <= to; index += 1) {
      const fit = fits(pair, SLOPES[index]!);
      bands[above]![index]! += fit * (1 - share);
      if (above + 1 < BANDS) bands[above + 1]![index]! += fit * share;
    }
  }
  return bands;
}

/** The way through the bands that has the most pairs level, without sudden changes. */
function smoothest(bands: readonly Float64Array[], usual: (y: number) => number): number[] {
  let best = SLOPES.map(() => 0);
  const cameFrom: number[][] = [];
  bands.forEach((band, at) => {
    // One table with six columns shouldn't outvote everything around it.
    const most = Math.max(1, ...band);
    const expected = usual((at + 0.5) / BANDS);
    const from: number[] = [];
    best = SLOPES.map((slope, index) => {
      let [top, before] = [-Infinity, index];
      for (let other = Math.max(0, index - 5); other <= Math.min(SLOPES.length - 1, index + 5); other += 1) {
        const value = best[other]! - 0.12 * (index - other) ** 2;
        if (value > top) [top, before] = [value, other];
      }
      from.push(before);
      return top + (band[index]! / most) * Math.min(3, most) - 12 * Math.abs(slope - expected);
    });
    cameFrom.push(from);
  });
  let at = best.indexOf(Math.max(...best));
  const slopes: number[] = [];
  for (const from of cameFrom.reverse()) {
    slopes.unshift(SLOPES[at]!);
    at = from[at]!;
  }
  return slopes;
}

function slopeAt(slopes: readonly number[], y: number): number {
  const at = Math.min(BANDS - 1, Math.max(0, y * BANDS - 0.5));
  const above = Math.floor(at);
  return slopes[above]! * (1 - (at % 1)) + (slopes[Math.min(BANDS - 1, above + 1)] ?? 0) * (at % 1);
}

/** Takes out how the lines bend from left to right, as far as the pieces that are clearly level show it. */
function unbend(spots: readonly Spot[]): void {
  const bends = [
    ({ x }: Spot) => (x - 0.5) ** 2,
    ({ x }: Spot) => (x - 0.5) ** 3,
    ({ x, y }: Spot) => (x - 0.5) ** 2 * (y - 0.5),
    ({ x, y }: Spot) => (x - 0.5) * (y - 0.5) ** 2,
    ({ x }: Spot) => x - 0.5,
  ];
  for (const near of [0.6, 0.45, 0.4]) {
    // Each piece with the next one on its line.
    const nexts = new Map<Spot, Spot>();
    for (const { one, other } of linksOf(spots, near)) if (other.left < (nexts.get(one)?.left ?? Infinity)) nexts.set(one, other);
    if (nexts.size < 8) return;
    const steps = [...nexts].map(([one, other]) => ({ down: other.level - one.level, along: bends.map((bend) => bend(other) - bend(one)) }));
    const most = solved(
      bends.map((_, row) => bends.map((__, column) => steps.reduce((sum, { along }) => sum + along[row]! * along[column]!, row === column ? 0.02 : 0))),
      bends.map((_, row) => steps.reduce((sum, { along, down }) => sum + along[row]! * down, 0)),
    );
    for (const spot of spots) spot.level -= bends.reduce((sum, bend, index) => sum + most[index]! * bend(spot), 0);
  }
}

/** Solves a few equations with as many unknowns. */
function solved(rows: number[][], results: number[]): number[] {
  const all = rows.map((row, index) => [...row, results[index]!]);
  all.forEach((row, at) => {
    const first = row[at]!;
    for (let index = at; index < row.length; index += 1) row[index]! /= first;
    for (const other of all) {
      if (other === row) continue;
      const times = other[at]!;
      for (let index = at; index < row.length; index += 1) other[index]! -= times * row[index]!;
    }
  });
  return all.map((row) => row.at(-1)!);
}

/** Joins the pieces to lines, those that are most clearly level first. `loose` is how many heights they are off, all together. */
function together(spots: readonly Spot[]): { rows: Spot[][]; loose: number } {
  const rowOf = new Map<Spot, Spot[]>(spots.map((spot) => [spot, [spot]]));
  // What is far away has had more room to go astray.
  const doubt = ({ one, other, off }: Link) => off + 0.3 * (other.left - one.right);
  let loose = 0;
  for (const { one, other, off } of linksOf(spots, 0.6).sort((a, b) => doubt(a) - doubt(b))) {
    const [row, more] = [rowOf.get(one)!, rowOf.get(other)!];
    if (row === more || !isOneLine(row, more)) continue;
    loose += off;
    row.push(...more);
    for (const spot of more) rowOf.set(spot, row);
  }
  return { rows: [...new Set(rowOf.values())], loose };
}

function isOneLine(row: readonly Spot[], more: readonly Spot[]): boolean {
  const height = Math.min(middle(row.map((spot) => spot.height)), middle(more.map((spot) => spot.height)));
  if (Math.abs(levelOf(row) - levelOf(more)) > 0.6 * height) return false;
  return row.every((one) => more.every((other) => Math.min(one.right, other.right) - Math.max(one.left, other.left) < 0.3 * Math.min(one.right - one.left, other.right - other.left)));
}

/** In widths of a letter. Words are closer together, columns further apart. */
const COLUMN = 1.7;

function textOf(row: readonly Spot[]): string {
  return row.map(({ piece: { text }, left, right }, index) => {
    const before = row[index - 1];
    if (!before) return text;
    const letter = Math.min((right - left) / text.length, (before.right - before.left) / before.piece.text.length);
    return `${left - before.right > COLUMN * letter ? '\t' : ' '}${text}`;
  }).join('');
}
