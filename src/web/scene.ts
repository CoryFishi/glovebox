import { useLayoutEffect, useSyncExternalStore } from 'react';
import type { Looks } from '../core/looks.ts';
import type { Part } from '../core/parts.ts';
import { placesOf, type PlaceId } from '../core/places.ts';
import type { Mark } from './stage/Stage.tsx';

/**
 * What lights up in the car. Whatever stands in the column decides it, so the
 * words and the picture always say the same.
 */
export interface Scene {
  inside: boolean;
  marks: Mark[];
  /** The same with fewer names, for a picture too small for all of them. */
  fewer?: Mark[] | undefined;
  focus: Part[] | null;
  working: Part[] | null;
}

interface Answers {
  onPickPart?: (part: Part | null) => void;
  onPickMark?: (id: string) => void;
}

const PLAIN: Scene = { inside: false, marks: [], focus: null, working: null };

/** What the page shows. */
let scene = PLAIN;
/** What the mouse or the keyboard is on right now, wherever on the page. */
let pointed: Mark[] = [];
/** Both together. */
let shown = PLAIN;
let answers: Answers = {};
const listeners = new Set<() => void>();

function show(next: Scene, nextPointed: Mark[]): void {
  // The camera moves when this changes. A page that only renders again must not look like a change.
  if (JSON.stringify([next, nextPointed]) === JSON.stringify([scene, pointed])) return;
  scene = next;
  pointed = nextPointed;
  shown = pointed.length === 0 ? scene : { ...scene, marks: withPointed(scene.marks), ...(scene.fewer && { fewer: withPointed(scene.fewer) }) };
  for (const listener of listeners) listener();
}

const withPointed = (marks: Mark[]) => together([...marks.filter(({ tone }) => tone === 'look'), ...pointed, ...marks]);

/** A part has only one label, so the first mark that wants it gets it. */
export function together(marks: Mark[]): Mark[] {
  const taken = new Set<Part>();
  return marks.flatMap((mark) => {
    const parts = mark.parts.filter((part) => !taken.has(part));
    for (const part of parts) taken.add(part);
    return parts.length > 0 ? [{ ...mark, parts }] : [];
  });
}

/** Called once by each page. What it leaves out stays plain. */
export function useScene({ onPickPart, onPickMark, ...wanted }: Partial<Scene> & Answers): void {
  useLayoutEffect(() => {
    answers = { ...(onPickPart && { onPickPart }), ...(onPickMark && { onPickMark }) };
    show({ ...PLAIN, ...wanted }, pointed);
  });
  useLayoutEffect(
    () => () => {
      answers = {};
      show(PLAIN, []);
    },
    [],
  );
}

/** Lights up what is meant, in white, because nothing has to be wrong with it. */
export const lit = (looks: Looks, places: readonly (string | null | undefined)[]): Mark[] =>
  placesOf(looks)
    .filter(({ id }) => places.includes(id))
    .map(({ id, name, parts }) => ({ id: `place ${id}`, parts, label: name, tone: 'neutral' }));

/** For the camera. `null` if the car has no such place. */
export const partsAt = (looks: Looks, place: PlaceId | null | undefined): Part[] | null => placesOf(looks).find(({ id }) => id === place)?.parts ?? null;

/** Lights up on top of what the page shows, until it is called again with nothing. */
export const pointAt = (marks: Mark[]): void => show(scene, marks);

/** The same for parts, as readings have them. */
export const pointAtParts = (looks: Looks, parts: readonly Part[] | null): void =>
  pointAt(parts ? lit(looks, placesOf(looks).flatMap((place) => (place.parts.some((part) => parts.includes(part)) ? place.id : []))) : []);

/**
 * For whatever does something while the mouse or the keyboard is on it. A finger has nothing to point with, and a mouse
 * that lies still while the page changes or scrolls under it doesn't mean what it happens to be on.
 */
export const whileOn = <T>(what: T, tell: (what: T | null) => void) => ({
  onPointerMove: ({ pointerType }: { pointerType: string }) => pointerType === 'mouse' && tell(what),
  onPointerLeave: () => tell(null),
  onFocus: () => tell(what),
  onBlur: () => tell(null),
});

/** For a link or a button about parts of the car: `<a {...pointsAt(looks, job.places)}>`. They light up while the mouse or the keyboard is on it. */
export const pointsAt = (looks: Looks, places: readonly (string | null | undefined)[]) => whileOn(places, (on) => pointAt(on ? lit(looks, on) : []));

export const pickPart = (part: Part | null): void => answers.onPickPart?.(part);
export const pickMark = (id: string): void => answers.onPickMark?.(id);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useShownScene = (): Scene => useSyncExternalStore(subscribe, () => shown);
export const useIsPointed = (): boolean => useSyncExternalStore(subscribe, () => pointed.length > 0);
