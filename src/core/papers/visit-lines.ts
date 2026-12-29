import type { Piece } from '../records.ts';

/** The rows of a paper, ready to look for words and for what stands next to them. */
export interface Line {
  /** Its place among all lines of the visit, from 0. */
  at: number;
  page: number;
  /** As it stands there, with a tab before each new column. `shape` and `digits` are the same text letter by letter. */
  text: string;
  /** For words: small letters, and what looks alike is the same. See `says`. */
  shape: string;
  /** For numbers: '1O5' and 'l05' are 105. */
  digits: string;
  cells: readonly Cell[];
  pieces: readonly Piece[];
  middle: number;
  height: number;
  /** Whether its page was read from a picture, so that anything on it can be misread. */
  isPhoto: boolean;
}
/** What stands in one column of a line. */
export interface Cell {
  text: string;
  /** Where it begins and ends in the text of the line. */
  from: number;
  to: number;
  left: number;
  right: number;
}
/** A part of a line. */
export interface Place {
  line: Line;
  from: number;
  to: number;
}
/** A part of what one piece says. */
export interface Part {
  piece: Piece;
  /** Where it begins and ends in the text of the piece. */
  from: number;
  to: number;
}
/** The words that tell what a value is: before it in its line, or else above it, as on a form with a table. */
export interface Label {
  text: string;
  shape: string;
  where: 'before' | 'above';
  place: Place;
}
