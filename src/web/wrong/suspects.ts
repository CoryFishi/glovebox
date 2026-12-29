import type { Looks } from '../../core/looks.ts';
import { placesOf, type Place } from '../../core/places.ts';
import type { Cause } from '../../core/symptoms.ts';
import type { Mark } from '../stage/Stage.tsx';

/** The usual causes of a symptom, numbered the same in the list and in the car. */

/** A usual cause that is still possible. */
export interface Suspect {
  /** The same in the list and in the car. */
  number: number;
  cause: Cause;
  /** `null` if the 3D car has no such part. */
  place: Place | null;
}

export function suspectsIn(causes: readonly Cause[], looks: Looks): Suspect[] {
  const places = placesOf(looks);
  return causes.map((cause, index) => ({ number: index + 1, cause, place: places.find(({ id }) => id === cause.place) ?? null }));
}

/** '2', '1–3' or '1, 3' */
export function numbersText(numbers: readonly number[]): string {
  const runs: [from: number, to: number][] = [];
  for (const number of numbers) {
    const last = runs.at(-1);
    if (last && number === last[1] + 1) last[1] = number;
    else runs.push([number, number]);
  }
  return runs.map(([from, to]) => (from === to ? from : `${from}–${to}`)).join(', ');
}

/**
 * One mark for each place, because several suspects can sit in the same one. `amber` is the number of the one to look
 * at next. The stage draws numbers only into amber signs, so everywhere else they stand in front of the name.
 */
export function suspectMarks(suspects: readonly Suspect[], amber: number | null): Mark[] {
  return [...Map.groupBy(suspects, ({ place }) => place?.id).values()].flatMap((members): Mark[] => {
    const place = members[0]?.place;
    if (!place) return [];
    const numbers = members.map(({ number }) => number);
    const isNext = amber !== null && numbers.includes(amber);
    const inSign = isNext && numbers.length === 1;
    return [
      {
        id: `suspect ${numbers[0]}`,
        parts: place.parts,
        // '1 12-volt battery' would read as 112 volts.
        label: inSign ? place.name : `${numbersText(numbers)}${/^\d/.test(place.name) ? ':' : ''} ${place.name}`,
        ...(inSign && { number: String(amber) }),
        tone: isNext ? 'look' : 'neutral',
      },
    ];
  });
}
