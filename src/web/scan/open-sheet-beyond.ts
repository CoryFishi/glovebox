import { ASIDE, between, cornersOf, DARKER, EVERY, isIn, placeOf, pointAt, valueAt, type Edge, type Point } from './open-sheet-edges.ts';
import type { Dots, Line } from './open-sheet-lines.ts';

/** Finds out whether a sheet could be larger than its four edges say. Then nothing may be cut off. */

/** A photo as the search needs it. */
export interface Look {
  /** How white each dot is. */
  white: Dots;
  /** The same without print. */
  calm: Dots;
  /** Red, green and blue, a little blurred. */
  colors: readonly Dots[];
}

/** What hints at more paper. */
export interface Doubts {
  /** The part of the strip along one side that looks like the paper, white letters in a colored bar included. */
  beside: number;
  /** The part of the photo that looks like the paper and isn't the table. */
  elsewhere: number;
  /** How bright an edge still is beyond its corner. Where a printed bar or a shadow ends, the paper goes on. */
  goesOn: number;
  /** How much the table differs from what is between the two edges beyond a side, all along and very close to it. */
  band: number;
  thinBand: number;
  /** How many degrees opposite edges are from being parallel. */
  askew: number;
}

/** How far from the outermost place of an edge the photo is cut. */
const MARGIN = 3;
/** How wide the strip along a side is. */
const STRIP = 14;

/** What the paper is like along one of its edges. */
interface Paper {
  edge: Edge;
  from: number;
  /** At every eighth place, from those around it. Fingers and stains don't count. */
  bright: number[];
  step: number[];
  /** How white it is, from 0 for a pure color to 1. */
  plain: number;
}

/** The outline to cut along, and what speaks against it. */
export function outlined(edges: readonly Edge[], look: Look): { outline: Line[]; doubts: Doubts } {
  const corners = cornersOf(edges, look.calm);
  const papers = edges.map((edge, index) => paperAlong(edge, between(edge, index, corners, look.calm), look));
  const outline = papers.map((paper, index) => outermost(paper, between(paper.edge, index, corners, look.calm), look));
  const ends = papers.map((paper, index) => [beyond(paper, corners[index]!, -1, look), beyond(paper, corners[(index + 1) % 4]!, 1, look)] as const);
  // Beyond the upper edge, the left one ends and the right one starts.
  const sides = ends.map((_, index) => [ends[(index + 3) % 4]![1], ends[(index + 1) % 4]![0]] as const);
  return {
    outline,
    doubts: {
      ...paperAround(outline, papers, look),
      goesOn: Math.max(...ends.flat().map(({ light }) => light)),
      band: Math.max(...sides.map(([one, other]) => alike(one.far, other.far))),
      thinBand: Math.max(...sides.map(([one, other]) => alike(one.close, other.close))),
      askew: Math.max(...[0, 1].map((side) => Math.abs((Math.abs(edges[side + 2]!.angle - edges[side]!.angle) * 180) / Math.PI - 180))),
    },
  };
}

function paperAlong(edge: Edge, [from, to]: readonly [number, number], look: Look): Paper {
  const paper: Paper = { edge, from, bright: [], step: [], plain: 0 };
  const plains: number[] = [];
  for (let place = from; place <= to; place += 8) {
    const [first, last] = [Math.max(from, place - 30), Math.min(to, place + 30) + 1];
    paper.bright.push(edge.bright.slice(first, last).sort()[Math.floor((last - first) * 0.75)]!);
    paper.step.push(edge.step.slice(first, last).sort()[Math.floor((last - first) * 0.6)]!);
    plains.push(plainAt(look, pointAt(edge, look.calm, edge.first + place * EVERY, edge.aside[place]! + 7)));
  }
  paper.plain = plains.sort((a, b) => a - b)[Math.floor(plains.length * 0.6)] ?? 0;
  return paper;
}

const mean = (values: ArrayLike<number>): number => Array.from(values).reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

/** 1 for white and gray, less for a color. */
function plainAt({ colors }: Look, { x, y }: Point): number {
  const values = colors.map((color) => valueAt(color, x, y));
  return Math.min(...values) / Math.max(1, ...values);
}

/** Whether a point looks like the paper at the closest place of its edge. Skin and wood can be as bright, but they are redder. */
function isLike({ edge, from, bright, step, plain }: Paper, point: Point, dots: Dots, look: Look): boolean {
  const at = Math.min(bright.length - 1, Math.max(0, Math.round((placeOf(edge, dots, point) - from) / 8)));
  return valueAt(dots, point.x, point.y) > bright[at]! - 0.55 * Math.max(DARKER, step[at]!) && plainAt(look, point) > 0.85 * plain;
}

/** The line outside of all that belongs to the paper along an edge. */
function outermost(paper: Paper, [from, to]: readonly [number, number], look: Look): Line {
  const { edge } = paper;
  let farthest = 0;
  for (let place = from; place <= to; place++) {
    let out = -edge.aside[place]!;
    // The tip of a crumpled corner is too steep to be followed, so this walks on as long as there is paper.
    for (; out < ASIDE + 10; out++) {
      const point = pointAt(edge, look.white, edge.first + place * EVERY, -out - 1);
      if (!isIn(look.white, point) || !isLike(paper, point, look.white, look)) break;
    }
    if (edge.step[place]! >= DARKER || out > -edge.aside[place]!) farthest = Math.max(farthest, out);
  }
  return { angle: edge.angle, off: edge.off - farthest - MARGIN };
}

/** What is left of an edge beyond its corner. */
interface Beyond {
  /** How much brighter the side of the paper is, compared with the edge itself. */
  light: number;
  /** How different red, green and blue are on both sides, compared with the paper. Two places may be an exception. */
  far: number[];
  /** The same very close to the corner. */
  close: number[];
}

function beyond({ edge, bright, step }: Paper, corner: Point, way: number, look: Look): Beyond {
  const place = Math.round(placeOf(edge, look.calm, corner));
  /** A point beyond the corner, beside the line. */
  const at = (far: number, aside: number) => pointAt(edge, look.calm, edge.first + place * EVERY + way * far, aside);
  const fars = [7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27].filter((far) => isIn(look.calm, at(far, 0), -6));
  if (fars.length < 6) return { light: 0, far: [0, 0, 0], close: [0, 0, 0] };
  // Bent paper isn't on its line at the corner.
  const bent = mean(edge.aside.slice(Math.max(0, Math.min(place, place - way * 10)), Math.max(0, place, place - way * 10)));
  const differences = (fars: readonly number[], exceptions: number) =>
    look.colors.map((color) => {
      const values = fars.map((far) => {
        const [inner, outer] = [at(far, bent + 6), at(far, bent - 6)];
        return (valueAt(color, inner.x, inner.y) - valueAt(color, outer.x, outer.y)) / mean(bright);
      });
      values.sort((a, b) => a - b);
      return Math.max(0, values[exceptions]!) + Math.min(0, values.at(-1 - exceptions)!);
    });
  const lights = fars.map((far) => {
    const [inner, outer] = [6, -6].map((aside) => valueAt(look.calm, at(far, aside).x, at(far, aside).y)) as [number, number];
    return (inner - outer) / Math.max(20, inner);
  });
  return { light: (mean(lights) * mean(bright)) / mean(step), far: differences(fars, 1), close: differences([6, 8, 10, 12], 0) };
}

/** How different both ends are, if they are in the same color and the same way. */
const alike = (one: readonly number[], other: readonly number[]): number => Math.max(...one.map((value, color) => (value * other[color]! > 0 ? Math.min(Math.abs(value), Math.abs(other[color]!)) : 0)));

function paperAround(outline: readonly Line[], papers: readonly Paper[], look: Look): { beside: number; elsewhere: number } {
  const { white, calm } = look;
  const [wide, high] = [Math.floor((white.width + 1) / 3), Math.floor((white.height + 1) / 3)];
  const [paper, all] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  /** 0 the sheet, 1 something else, 2 like the paper, 3 the table. */
  const kinds = new Uint8Array(wide * high);
  const table: number[] = [];
  for (let at = 0; at < kinds.length; at++) {
    const point = { x: 1.5 + 3 * (at % wide), y: 1.5 + 3 * Math.floor(at / wide) };
    const outs = outline.map(({ angle, off }) => off - (point.x - white.width / 2) * Math.cos(angle) - (point.y - white.height / 2) * Math.sin(angle));
    const out = Math.max(...outs);
    if (out < 0) continue;
    const side = outs.indexOf(out);
    const like = isLike(papers[side]!, point, out < STRIP ? white : calm, look);
    kinds[at] = like ? 2 : 1;
    if (out >= STRIP) continue;
    all[side]!++;
    if (like) paper[side]!++;
    else table.push(at);
  }
  spread(kinds, table, wide, white, Math.max(2, 0.3 * mean(papers.flatMap(({ step }) => step))));
  return { beside: Math.max(...paper.map((count, side) => count / Math.max(all[side]!, 40))), elsewhere: kinds.filter((kind) => kind === 2).length / kinds.length };
}

/** Whatever can be reached from the table without crossing an edge is the table too, even where a lamp makes it as bright as paper. */
function spread(kinds: Uint8Array, table: number[], wide: number, { data, width }: Dots, most: number): void {
  const values = Float32Array.from(kinds, (_, at) => {
    let sum = 0;
    for (let down = 0; down < 3; down++) for (let across = 0; across < 3; across++) sum += data[(3 * Math.floor(at / wide) + down) * width + 3 * (at % wide) + across]! / 9;
    return sum;
  });
  const steep = (at: number, by: number) => Math.abs((values[at + by] ?? values[at]!) - (values[at - by] ?? values[at]!));
  for (const at of table) kinds[at] = 3;
  for (let at = table.pop(); at !== undefined; at = table.pop()) {
    for (const next of [at % wide ? at - 1 : -1, (at + 1) % wide ? at + 1 : -1, at - wide, at + wide]) {
      if (!kinds[next] || kinds[next] === 3 || steep(next, 1) > most || steep(next, wide) > most) continue;
      kinds[next] = 3;
      table.push(next);
    }
  }
}
