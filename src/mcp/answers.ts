import { dueText, lastText, type Care, type CareItem } from '../core/care.ts';
import { entryLine } from '../core/for-claude.ts';
import { formatDistance, formatGuess, type Units } from '../core/format.ts';
import { jobOf } from '../core/jobs.ts';
import { theCar } from '../core/name.ts';
import { carNow, type CarNow } from '../core/now.ts';
import { only, type Entry, type GloveboxRecord } from '../core/records.ts';
import type { Suggestion } from '../core/suggestions.ts';
import { lower } from '../core/words.ts';
import { aboutEntry, paperKeys } from './filled-in.ts';
import { keyOf } from './finding.ts';
import type { Found } from './garage.ts';
import { pagesLeftText, type Behind } from './papers.ts';

/** What the tools say back: exactly what the folder has now, and what that changes for the car. */

export const answer = (text: string) => ({ content: [{ type: 'text' as const, text }] });

export const count = (amount: number, one: string, many = `${one}s`): string => `${amount} ${amount === 1 ? one : many}`;

/** Paragraphs, without the ones that have nothing to say. */
export const paragraphs = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join('\n\n');

export const bullets = (title: string, lines: readonly string[]): string | false => lines.length > 0 && `${title}\n${lines.map((line) => `- ${line}`).join('\n')}`;

const MOST_LISTED = 20;

/** A line for each, but only so many that nobody has to read a whole log. */
export const listOf = <T>(items: readonly T[], lineOf: (item: T) => string): string[] => [...items.slice(0, MOST_LISTED).map(lineOf), ...(items.length > MOST_LISTED ? [`and ${items.length - MOST_LISTED} more`] : [])];

/** The entry as the log has it by now. */
export const lineOf = ({ id }: Entry, { entries, ...rest }: CarNow, units: Units): string => entryLine(entries.find((entry) => entry.id === id)!, { entries, ...rest }, units);

export const savedText = (entry: Entry, after: Found, units: Units, behind: readonly Behind[] = []): string =>
  paragraphs(`Saved in the log of ${theCar(after.car.name)}:\n- ${lineOf(entry, after, units)}\n${keysOf(entry)}`, pagesLeftText(behind, after));
export const changedText = (entry: Entry, after: CarNow, units: Units): string => `Saved. The log now says:\n- ${lineOf(entry, after, units)}\n${keysOf(entry)}`;

/** 'Key: 20261227T103000Z-work (paper 20261227T102900Z-paper)' */
export function keysOf(entry: Entry): string {
  const papers = paperKeys(entry);
  return `Key: ${keyOf(entry)}${papers ? ` (${papers})` : ''}`;
}

/** Why nothing was saved, if the log has it already, and what to do about it. */
export const thereAlready = (what: string, entry: Entry, now: CarNow, units: Units, ...ways: (string | false)[]): Error =>
  new Error(`Nothing was saved, because ${what}:\n- ${entryLine(entry, now, units)} (${aboutEntry(entry, now)})\n${ways.filter(Boolean).join(' ')}`);

export const samePaper = (entry: Entry, now: CarNow, units: Units): Error =>
  thereAlready('this paper is already in the log, with', entry, now, units, 'Correct or complete that entry with change_entry. Only if the paper lists another visit besides this one, call this again with owner_confirmed.');

/** Puts what has the same to say into one line: 'Check the brakes, rotate the tires', 'the car has asked since Dec 18, 2026'. */
export function together(said: readonly (readonly [name: string, what: string])[]): [names: string, what: string][] {
  const groups = new Map<string, string[]>();
  for (const [name, what] of said) groups.set(what, [...(groups.get(what) ?? []), name]);
  return [...groups].map(([what, names]) => [names.map((name, index) => (index === 0 ? name : lower(name))).join(', '), what]);
}

const MOST_OTHERS = 5;

/** What is different after something was written. `jobs` are what it was about, so the plan is told for those in any case. */
export function effectText(before: CarNow, after: CarNow, units: Units, jobs: readonly string[] = []): string {
  const about = jobs.filter((id) => itemOf(before.care, id) ?? itemOf(after.care, id) ?? only(after.entries, 'work').find((work) => work.jobs.includes(id)));
  const others = after.care.items.filter((item) => !jobs.includes(item.job.id) && hasMoved(item, before.care, after.care, units));
  const linesFor = (ids: readonly string[]) => together(ids.map((id) => [jobOf(id)?.name ?? id, jobChange(id, before.care, after.care, units)])).map(([names, what]) => `${names}: ${what}`);
  const more = linesFor(others.map(({ job }) => job.id));
  const lines = [
    ...mileageChange(before.care, after.care, units),
    ...linesFor(about),
    ...more.slice(0, MOST_OTHERS),
    ...(more.length > MOST_OTHERS ? ['More has moved in the care plan. get_care_plan has all of it.'] : []),
    ...suggestionChanges(before.suggestions, after.suggestions),
  ];
  return bullets('What this changes:', lines) || 'Nothing else changes: the same things are due and suggested as before.';
}

/** The same for every car that entries were written or deleted for. Empty if there are none, because a paper alone changes nothing. */
export function effectsText(before: Found, after: Found, units: Units, touched: readonly (GloveboxRecord | null)[]): string {
  const entries = touched.filter((record): record is Entry => !!record && record.kind !== 'car' && record.kind !== 'paper');
  const cars = [...new Set(entries.map(({ car }) => car))];
  return cars.map((car) => {
    const jobs = entries.flatMap((entry) => (entry.kind === 'work' && entry.car === car ? entry.jobs : []));
    const [was, is] = [carsNow(car, before, units), carsNow(car, after, units)];
    return `${cars.length > 1 ? `${is.car.name}. ` : ''}${effectText(was, is, units, [...new Set(jobs)])}`;
  }).join('\n\n');
}

/** Another car from the same look into the folder. */
export const carsNow = (car: string, all: Found, units: Units): CarNow => (all.car.id === car ? all : carNow(only(all.records, 'car').find(({ id }) => id === car) ?? all.car, all.records, units));

const itemOf = ({ items }: Care, id: string): CareItem | undefined => items.find(({ job }) => job.id === id);

/** With every new mileage, all dates in the plan move a little. Only another state or interval is worth a line. */
function hasMoved(item: CareItem, before: Care, after: Care, units: Units): boolean {
  const was = itemOf(before, item.job.id);
  return was?.state !== item.state || (JSON.stringify(was.every) !== JSON.stringify(item.every) && whenText(was, before, units) !== whenText(item, after, units));
}

function mileageChange(before: Care, after: Care, units: Units): string[] {
  const [was, now] = [before, after].map(({ mileage: { now: km, stands }, today }) => {
    if (km === null) return 'not known';
    return stands.some(({ on }) => on === today) ? formatDistance(km, units) : `about ${formatGuess(km, units)}`;
  });
  return now === was ? [] : [`Mileage today: ${now} (before: ${was})`];
}

/** 'next in Aug 2027, or when the car asks (before: the car has asked since Dec 18, 2026)' */
function jobChange(id: string, before: Care, after: Care, units: Units): string {
  const [was, item] = [itemOf(before, id), itemOf(after, id)];
  if (!item) return was ? 'no longer in the care plan' : 'kept in the log, but not counted in the care plan';
  const [then, now] = [was && whenText(was, before, units), whenText(item, after, units)];
  if (now !== then) return `${now} (before: ${then ?? 'not in the plan'})`;
  const last = lastText(item, units);
  return `still ${now}${last ? (item.asked ? `, because that is after the last time in the log (${last})` : `, counted from ${last}`) : ''}`;
}

function whenText(item: CareItem, care: Care, units: Units): string {
  const due = lower(dueText(item, care, units));
  if (item.state !== 'later' || item.withOil) return due;
  return `next ${/^at /.test(due) ? '' : 'in '}${due}`;
}

function suggestionChanges(before: readonly Suggestion[], after: readonly Suggestion[]): string[] {
  const without = (some: readonly Suggestion[], others: readonly Suggestion[]) => some.filter(({ title }) => !others.some((other) => other.title === title));
  const gone = without(before, after).map(({ title }) => `“${title}”`);
  return [
    ...(gone.length > 0 ? [`No longer suggested: ${gone.join(', ')}`] : []),
    ...together(without(after, before).map(({ title, why }) => [`“${title}”`, why])).map(([titles, why]) => `Now suggested: ${titles}. ${why}`),
  ];
}
