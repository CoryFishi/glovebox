import { formatOn, lastDayOf } from '../core/days.ts';
import { settledItems } from '../core/finder/bought.ts';
import { piecesOf } from '../core/finder/last.ts';
import { noticedAfter } from '../core/fixes.ts';
import { nameOf, openNoticed } from '../core/logbook.ts';
import type { CarNow } from '../core/now.ts';
import { openWithout } from '../core/papers/file-paper.ts';
import { only, type Entry, type NoticedEntry, type Todo, type Work } from '../core/records.ts';
import { firstLine } from '../core/words.ts';
import { keyOf, pick } from './finding.ts';
import type { Pen } from './pen.ts';

/** What work does to the problems in the log and to the shopping list. */

/** The problem that work from this day fixed. One that is over already has to be named by its key, because an open one can have the same name. */
export function problemFor(wanted: string, on: string, { entries }: CarNow): NoticedEntry {
  const problem = only(entries, 'noticed').find((entry) => keyOf(entry) === wanted.trim()) ?? pick(wanted, openNoticed(entries), nameOf, 'open problem');
  if (problem.on > lastDayOf(on)) throw new Error(`“${nameOf(problem)}” began on ${formatOn(problem.on)}, after this work, so this can’t have fixed it. Check the day, or leave it out of fixes.`);
  return problem;
}

/**
 * Closes the problems that work has fixed, and opens those again that it no longer fixes, by the same rules as the
 * page. `null` stands for work that isn't there. Gives back the problems that changed, as they are now.
 */
export async function settle({ entries }: CarNow, pen: Pen, before: Work | null, after: Work | null): Promise<NoticedEntry[]> {
  const changes: NoticedEntry[] = [];
  for (const { id, over } of noticedAfter(entries, before, after)) {
    const problem = only(entries, 'noticed').find((entry) => entry.id === id);
    if (problem) changes.push(await pen.change(problem, { over }));
  }
  return changes;
}

/** Opens the problems and reminders again that only these entries had settled, by the same rules as the page. `others` is what the log keeps. */
export async function reopen(gone: readonly Entry[], others: readonly Entry[], now: CarNow, pen: Pen): Promise<(NoticedEntry | Todo)[]> {
  const changes: (NoticedEntry | Todo)[] = [];
  for (const { id } of openWithout(gone, others, now)) {
    const entry = others.find((one) => one.id === id);
    if (entry?.kind === 'to-do') changes.push(await pen.change(entry, { done: undefined }));
    if (entry?.kind === 'noticed') changes.push(await pen.change(entry, { over: undefined }));
  }
  return changes;
}

/** Ticks off what stood on the shopping list for this work, by the same rules as the page. Gives back what was still to buy. */
export async function settleShopping({ jobs, on, parts = '' }: Work, now: CarNow, pen: Pen): Promise<Todo[]> {
  const ticked: Todo[] = [];
  for (const { id, done, buy } of settledItems({ lines: piecesOf(parts), jobs, on, done: true }, now)) {
    const item = only(now.entries, 'to-do').find((todo) => todo.id === id);
    if (!item) continue;
    const after = await pen.change(item, { done, buy });
    if (!item.done) ticked.push(after);
  }
  return ticked;
}

/** 'Closed as fixed: “Squeals when braking”.' */
export function settledText(changes: readonly (NoticedEntry | Todo)[]): string | false {
  const names = (some: readonly (NoticedEntry | Todo)[]) => some.map((entry) => `“${entry.kind === 'to-do' ? firstLine(entry.text) : nameOf(entry)}”`).join(', ');
  const isClosed = (entry: NoticedEntry | Todo) => !!(entry.kind === 'to-do' ? entry.done : entry.over);
  const [closed, open] = [changes.filter(isClosed), changes.filter((entry) => !isClosed(entry))];
  return [closed.length > 0 && `Closed as fixed: ${names(closed)}.`, open.length > 0 && `Open again: ${names(open)}.`].filter(Boolean).join(' ') || false;
}
