import { core } from './core.ts';
import type { GloveboxRecord } from './records.ts';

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
export const onTop: <R extends GloveboxRecord>(there: R, { before, after }: Change<R>, isUndo?: boolean) => R = core.of('versions', 'onTop');
/** One record from two, if nobody knows what it was before they went apart. */
export const together: <R extends GloveboxRecord>(one: R, other: R) => R = core.of('versions', 'together');
/** Takes a change back, and nothing else that has happened to the record since. */
export const takenBack: <R extends GloveboxRecord>(there: R, { before, after }: {
  before: R;
  after: R;
}) => R = core.of('versions', 'takenBack');
/** Whether two values say the same. The order of their fields says nothing. */
export const isSame: (one: unknown, other: unknown) => boolean = core.of('versions', 'isSame');
