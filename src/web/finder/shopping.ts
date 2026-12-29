import { formatOn } from '../../core/days.ts';
import { newItems, type Item, type Wish } from '../../core/finder/list.ts';
import type { Supply } from '../../core/finder/supplies.ts';
import { formatDistance, type Units } from '../../core/format.ts';
import type { Looks } from '../../core/looks.ts';
import type { CarNow } from '../../core/now.ts';
import { changed, type Work } from '../../core/records.ts';
import { lower } from '../../core/words.ts';
import { drop, keep, type OfCar } from '../actions.ts';
import { lit } from '../scene.ts';
import type { Mark } from '../stage/Stage.tsx';

/** What the pages do with the shopping list, each with its way back. */

export function putOn(props: OfCar, wishes: readonly Wish[]): void {
  const made = newItems(wishes, props.now, props.units);
  const [wish] = wishes;
  if (!wish || made.length === 0) return;
  keep(props, made.length === 1 && wishes.length === 1 ? `On your list: ${nameOf(wish.wanted)}` : `${made.length} more on your list.`, ...made);
}

export const buy = (props: OfCar, { todo, name }: Pick<Item, 'todo' | 'name'>): boolean => keep(props, `Bought: ${lower(name)}`, changed(todo, { done: props.now.care.today }));

export const takeOff = (props: OfCar, { todo, name }: Pick<Item, 'todo' | 'name'>): void => drop(props, `Off your list: ${lower(name)}`, todo);

const nameOf = (wanted: Supply | string) => (typeof wanted === 'string' ? wanted : lower(wanted.name));

/** 'Dec 23', and with the year only if it's another one. */
export const dayText = (day: string, now: CarNow): string => formatOn(day).replace(`, ${now.care.today.slice(0, 4)}`, '');

/** 'Jun 23, 2026 at 112,126 mi' */
export const atMileage = ({ on, odometer }: Work, units: Units): string => [formatOn(on), odometer !== undefined && `at ${formatDistance(odometer, units)}`].filter(Boolean).join(' ');

/** 'Put both on the list' */
export const putText = (count: number): string => (count === 1 ? 'Put it on the list' : count === 2 ? 'Put both on the list' : `Put all ${count} on the list`);

/** Parts lit up in the car, in white, because nothing has to be wrong with them. Each name opens the page of its part. */
export const partMarks = (supplies: readonly Supply[], looks: Looks): Mark[] =>
  supplies.flatMap(({ id, name, places }): Mark[] => {
    const parts = lit(looks, places).flatMap((mark) => mark.parts);
    return parts.length > 0 ? [{ id: `part ${id}`, parts, label: name, tone: 'neutral' }] : [];
  });
