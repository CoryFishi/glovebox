import type { CarNow } from '../../core/now.ts';
import { carsOf, mattersIn, type Matter } from '../../core/papers/matters.ts';
import type { About } from '../../core/papers/paper.ts';
import { isRestOf, stackOf, withPage, withRetake } from '../../core/papers/stack.ts';
import { itemOf, type Item } from './item.ts';

/** Files of one invoice: the photos of its pages, a second try of one of them, or the PDF that the shop has sent as well. */
export interface Stack {
  items: Item[];
  /** Where the log has them. */
  car?: CarNow;
  /** Their question, as long as nobody knows the car. */
  stuck?: string;
}

export interface Joined extends Stack {
  /** What all of them together are about. */
  matters: readonly Matter[];
}

/** Milliseconds in which the photos of one invoice come in one after another. */
const TOGETHER = 10 * 60_000;

/**
 * The files that this one belongs to, together with it: it shows one of their pages once more, or another page of the
 * same invoice. `asked` are those that wait for an answer about their car.
 */
export function joined(item: Item, asked: readonly Stack[], cars: readonly CarNow[], about: About): Joined | null {
  /** A scan of several receipts belongs to none of them. */
  const isSeveral = (items: readonly Item[]) => items.some(({ pages }) => pages > 1) && mattersIn(items, about, cars).length > 1;
  if (item.sheets || isSeveral([item])) return null;
  const inLog = cars.flatMap((car) => car.papers.filter((paper) => paper.pages && !paper.with).map((paper): Stack => ({ items: stackOf(paper, car.papers).map(itemOf), car })));
  const before = [...inLog, ...asked.filter(({ items }) => items.every(({ sheets }) => !sheets))].sort((a, b) => lastOf(b) - lastOf(a));

  const fitting = (stack: Stack, items: Item[] | null): Joined | null => {
    if (!items || isSeveral(stack.items) || isSeveral(items)) return null;
    const matters = mattersIn(items, about, cars);
    const namedBy = (those: readonly Matter[]) => new Set(carsOf(those, cars).map((one) => ('ask' in one ? one.other : one.car.id)));
    const [named, ...others] = namedBy(matters);
    // Another page can name a car that the first one didn't. If that one did too, its owner has moved it to where it is.
    const isOther = !!stack.car && !!named && named !== stack.car.car.id && !namedBy(mattersIn(stack.items, about, cars)).has(named);
    return others.length > 0 || isOther ? null : { ...stack, items, matters };
  };
  for (const stack of before) {
    const again = fitting(stack, withRetake(stack.items, item, about));
    if (again) return again;
  }
  for (const stack of before) {
    const rest = isRestOf(stack.items, item, about) ? fitting(stack, withPage(stack.items, item, about)) : null;
    if (rest) return rest;
  }
  const last = before.find(({ items }) => items.every(({ isPhoto }) => isPhoto));
  return item.isPhoto && last && Math.abs(item.at - lastOf(last)) < TOGETHER ? fitting(last, withPage(last.items, item, about)) : null;
}

const lastOf = ({ items }: Stack): number => Math.max(...items.map(({ at }) => at));
