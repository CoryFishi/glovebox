import { dayOf, formatOn } from '../core/days.ts';
import type { CarNow } from '../core/now.ts';
import { papersIn, type Entry, type Paper } from '../core/records.ts';
import { withoutVin } from '../core/vin.ts';
import { listed } from '../core/words.ts';
import { keyOf } from './finding.ts';

/** What the app has filled in from papers by itself, and what wasn't clear on them. */

type Known = Pick<CarNow, 'entries' | 'papers'>;

/** Seconds by which an entry can seem older than its paper, because the app gives the rows of a list one second each. */
const slackFor = (rows: number) => rows + 60;

/** Whether the app made this from a paper and the owner had no hand in it yet. If they wrote it and added the paper later, it is still theirs. */
export function isFromApp(entry: Entry, now: Known): boolean {
  if (!('auto' in entry) || !entry.auto || entry.auto.touched || entry.by !== 'owner') return false;
  const papers = now.papers.filter(({ id }) => papersIn(entry).includes(id));
  const rows = papers.flatMap((paper) => entriesFrom(paper, now)).length;
  return papers.length > 0 && madeAt(entry) >= Math.min(...papers.map(madeAt)) - slackFor(rows) * 1000;
}

export const entriesFrom = (paper: Paper, { entries }: Pick<Known, 'entries'>): Entry[] => entries.filter((entry) => papersIn(entry).includes(paper.id));

const madeAt = ({ id }: Pick<Entry | Paper, 'id'>): number => Date.parse(keyOf({ id }).replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z.*$/, '$1-$2-$3T$4:$5:$6Z'));

/** '“invoice.pdf” (key 20261227T102900Z-paper)' */
export const calledIn = (paper: Paper): string => (paper.name ? `“${withoutVin(paper.name)}” (key ${keyOf(paper)})` : keyOf(paper));

/** 'Dec 27, 2026', when a paper came in. */
export const cameOn = (paper: Paper): string => formatOn(dayOf(new Date(madeAt(paper))));

/** What the app calls a field, in words. */
const FIELD_NAMES: Record<string, string> = {
  on: 'the day', odometer: 'the mileage', jobs: 'whether that is all that was done', title: 'what was done', doneBy: 'who did it', shop: 'the shop', cost: 'the cost', parts: 'the parts',
  text: 'the text', liters: 'the amount of fuel', full: 'whether the tank was full', job: 'which job it is', due: 'when it is due',
};

/** What wasn't clear on the paper, as the record calls it. */
export const unsureOf = (entry: Entry): readonly string[] => ('auto' in entry && entry.auto?.unsure) || [];

/** The same in words: 'the mileage (left out)'. */
export const unclearIn = (entry: Entry, fields = unsureOf(entry)): string[] =>
  fields.map((field) => `${FIELD_NAMES[field] ?? field}${entry[field as keyof Entry] === undefined ? ' (left out)' : ''}`);

/** What to know about an entry apart from what it says: 'key 20261227T103000Z-work, paper 20261227T102900Z-paper, filled in by the app, not clear on its paper: the cost (left out)' */
export function aboutEntry(entry: Entry, now: Known): string {
  const unclear = unclearIn(entry);
  return [
    `key ${keyOf(entry)}`,
    paperKeys(entry),
    isFromApp(entry, now) && 'filled in by the app',
    unclear.length > 0 && `not clear on its paper: ${listed(unclear)}`,
  ].filter(Boolean).join(', ');
}

/** 'paper 20261227T102900Z-paper' */
export function paperKeys(entry: Entry): string | false {
  const keys = papersIn(entry).map((id) => keyOf({ id }));
  return keys.length > 0 && `${keys.length > 1 ? 'papers' : 'paper'} ${listed(keys)}`;
}
