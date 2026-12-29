import type { Piece } from '../records.ts';
import { isSame } from '../versions.ts';
import { historyIn } from './history.ts';
import type { About, Row } from './paper.ts';
import { rowsOf } from './rows.ts';
import { tableIn } from './table.ts';
import { visitsIn } from './visit.ts';

/**
 * Making out a long history takes a second, and whatever comes in is compared with all that wait. So what was made out of
 * something is kept as long as the thing itself, for the last few ways to read it.
 */
export function remembered<Of extends object, Found>(make: (of: Of, about: About) => Found): (of: Of, about: About) => Found {
  const known = new WeakMap<Of, { about: About; found: Found }[]>();
  return (of, about) => {
    const before = known.get(of) ?? [];
    const there = before.find((one) => isSame(one.about, about)) ?? { about, found: make(of, about) };
    known.set(of, [there, ...before.filter((one) => one !== there)].slice(0, WAYS));
    return there.found;
  };
}

/** Both units, with both orders of day and month. */
const WAYS = 4;

const rows = new WeakMap<readonly Piece[], readonly Row[]>();

export function rowsIn(pieces: readonly Piece[]): readonly Row[] {
  const found = rows.get(pieces) ?? rowsOf(pieces);
  rows.set(pieces, found);
  return found;
}

export const [visitsOn, historyOn, tableOn] = [remembered(visitsIn), remembered(historyIn), remembered(tableIn)];
