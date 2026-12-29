import { changed, happenedOn, type GloveboxRecord } from './records.ts';

/**
 * One record can be changed in two places at once: by the owner in a form, by
 * Claude through its connector, or on another device. Then a change goes on top
 * of what is there by now, field by field. If the newer record simply won, what
 * the other one had changed would be gone.
 */

/** A record as somebody found it, and what they made of it. Without `before` it is new. */
export interface Change<R extends GloveboxRecord = GloveboxRecord> {
  before: R | null;
  after: R;
}

/** What is there by now, with the change. Where both changed the same field, the change wins, unless it `isUndo`. */
export function onTop<R extends GloveboxRecord>(there: R, { before, after }: Change<R>, isUndo = false): R {
  // Not by their times. After a clock ran ahead, two changes to one record can both be a millisecond newer than it.
  if (isSame(there, after) || (before && there.at <= before.at)) return after;
  const newest = there.at > after.at ? there : after;
  const both = { ...(joined(there, before ?? {}, after, isUndo) as R), at: newest.at };
  // Later than both, so that nobody takes it for one of them.
  return isSame(both, newest) ? newest : changed(both, {}, new Date(newest.at));
}

/** One record from two, if nobody knows what it was before they went apart. */
export function together<R extends GloveboxRecord>(one: R, other: R): R {
  const [older, newer]: [R, R] = one.at > other.at ? [other, one] : [one, other];
  return SHARED.includes(newer.kind) ? onTop(older, { before: null, after: newer }) : newer;
}

/** Every device fills these in. Anything else is written once and only gets copied. */
const SHARED: GloveboxRecord['kind'][] = ['car', 'plan'];

/** Takes a change back, and nothing else that has happened to the record since. */
export function takenBack<R extends GloveboxRecord>(there: R, { before, after }: { before: R; after: R }): R {
  // A note without a day is from when it was written, and it gets a new time here.
  const day = before.kind === 'note' ? { on: happenedOn(before) } : {};
  return onTop(there, { before: after, after: changed<R>({ ...before, ...day, at: after.at }, {}) }, true);
}

/** Whether two values say the same. The order of their fields says nothing. */
export const isSame = (one: unknown, other: unknown): boolean => one === other || (typeof one === 'object' && typeof other === 'object' && inOrder(one) === inOrder(other));

const inOrder = (value: unknown): string | undefined =>
  JSON.stringify(value, (_, part: unknown) => (isMap(part) ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1))) : part));

const isMap = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Fields that only make sense as a whole. Half of one price and half of another would be a third one. */
const WHOLE = ['cost', 'over', 'due', 'every', 'looks', 'codes', 'auto', 'read', 'turned', 'open', 'buy'];

function joined(there: unknown, before: unknown, after: unknown, isUndo: boolean, name = ''): unknown {
  // A new car says `vinEnd: null`, which takes nothing away from what is known about it.
  if (isSame(before ?? null, after ?? null)) return there;
  const winner = isUndo && !isSame(there ?? null, before ?? null) ? there : after;
  if (WHOLE.includes(name)) return winner;
  const all = [there, before, after].filter((one) => one !== undefined);
  if (all.every(Array.isArray)) {
    const [theirs, known, mine] = [there ?? [], before ?? [], after ?? []] as [unknown[], unknown[], unknown[]];
    const kept = theirs.filter((one) => mine.includes(one) || !known.includes(one));
    const list = [...kept, ...mine.filter((one) => !known.includes(one) && !kept.includes(one))];
    return after === undefined && list.length === 0 ? undefined : list;
  }
  if (all.every(isMap)) {
    const [theirs, known, mine] = [there ?? {}, before ?? {}, after ?? {}] as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
    const names = [...new Set([theirs, known, mine].flatMap((one) => Object.keys(one)))];
    const fields = names.map((one) => [one, joined(theirs[one], known[one], mine[one], isUndo, one)] as const).filter(([, value]) => value !== undefined);
    return after === undefined && fields.length === 0 ? undefined : Object.fromEntries(fields);
  }
  return winner;
}
