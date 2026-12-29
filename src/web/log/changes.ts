import { nameOf, papersText } from '../../core/logbook.ts';
import type { CarNow } from '../../core/now.ts';
import { isAsMade, openWithout } from '../../core/papers/file-paper.ts';
import { cameIn, changed, freeMoment, newEntry, papersIn, unknownIn, type Entry, type EntryKind, type EntryOf, type Filled, type Paper } from '../../core/records.ts';
import { onTop } from '../../core/versions.ts';
import { firstLine } from '../../core/words.ts';
import { drop, takeBack, versionsOf, wayBack, type OfCar } from '../actions.ts';

/** What the forms of the log do with an entry. */

/** Only what was filled in. An empty field must not end up in a record. */
export function given<T extends object>(fields: T): { [K in keyof T]?: NonNullable<T[K]> } {
  const filled = Object.entries(fields).flatMap(([name, value]: [string, unknown]) => {
    const own = typeof value === 'string' ? value.trim() : value;
    return own === undefined || own === '' || (Array.isArray(own) && own.length === 0) ? [] : [[name, own]];
  });
  return Object.fromEntries(filled) as { [K in keyof T]?: NonNullable<T[K]> };
}

/**
 * A new entry, or the one that was opened as the form has it now. What was
 * cleared there is gone from it, and what Claude wrote is the owner's word from
 * then on. What Claude has changed while the form was open stays.
 */
export function written<K extends EntryKind>(kind: K, { car, entries }: CarNow, opened: EntryOf<K> | undefined, filled: Omit<Filled<K>, 'by'>): EntryOf<K> {
  if (!opened) return newEntry(kind, car.id, { ...filled, by: 'owner' } as unknown as Filled<K>, freeMoment(entries, kind, car.id));
  const { version, id, at } = opened;
  const after = changed({ ...unknownIn(opened), ...unseenIn(opened), version, kind, id, at, car: car.id, by: 'owner', ...filled } as unknown as EntryOf<K>, {});
  return onTop(latest(entries, opened), { before: opened, after });
}

/** What no form shows and none may lose. `auto` isn't among it: from now on the owner has looked it over. */
const UNSEEN = ['papers', 'buy'];
const unseenIn = (entry: Entry): object => Object.fromEntries(Object.entries(entry).filter(([name]) => UNSEEN.includes(name)));

/** The entry as it is by now. A form keeps the one it was opened with. */
export const latest = <E extends Entry>(entries: readonly Entry[], entry: E): E => entries.find((one): one is E => one.id === entry.id) ?? entry;

/** '“Hisses under the hood” is open again.' */
export function openAgain(entries: readonly Entry[]): string {
  const names = entries.flatMap((entry) => {
    if (entry.kind === 'to-do') return entry.done ? [] : `“${firstLine(entry.text)}”`;
    return entry.kind === 'noticed' && !entry.over ? `“${nameOf(entry)}”` : [];
  });
  return names.length === 0 ? '' : names.length === 1 ? `${names[0]} is open again.` : `${names.join(' and ')} are open again.`;
}

const NAMES: Record<EntryKind, string> = {
  work: 'work', noticed: 'problem', fuel: 'fill-up', mileage: 'mileage', asked: 'service message', 'to-do': 'reminder', note: 'note', 'check-up': 'check-up', plan: 'plan',
};

/** Takes an entry out of the log, and its papers if no other entry has them. What only this one had settled is open again. */
export function removeEntry({ shelf, say, now }: OfCar, opened: Entry): void {
  const entry = latest(now.entries, opened);
  // Something else on a paper can still wait for an answer.
  const papers = papersOnlyIn(entry, now).filter(({ open = [] }) => open.length === 0);
  const reopened = openWithout([entry], now.entries.filter(({ id }) => id !== entry.id), now);
  const text = `Deleted the ${NAMES[entry.kind]}${papers.length > 0 ? ` and its ${papersText(papers)}` : ''}.`;
  if (reopened.length === 0) return drop({ shelf, say }, text, entry, ...papers);
  const before = versionsOf(shelf);
  void shelf.remove(entry, ...papers);
  void shelf.save(...reopened);
  say(`${text} ${openAgain(reopened)}`, () => void shelf.save(entry, ...papers, ...takeBack(shelf, before, reopened)));
}

/** What came into the log with these papers and is about nothing else. An entry that was there before only got them added. */
export function entriesFrom(papers: readonly Paper[], entries: readonly Entry[]): Entry[] {
  const ids = papers.map(({ id }) => id);
  const since = Math.min(...papers.map((paper) => cameIn(paper)));
  return entries.filter((entry) => {
    const own = papersIn(entry);
    return own.length > 0 && own.every((id) => ids.includes(id)) && (isAsMade(entry) || cameIn(entry) >= since);
  });
}

/** 'photo', '2 photos' or 'file' */
export function originalsText(papers: readonly Paper[]): string {
  const name = papers.every(({ type }) => type.startsWith('image/')) ? 'photo' : 'file';
  return papers.length === 1 ? name : `${papers.length} ${name}s`;
}

/** Takes papers out of the log, and with them the entries that go as well. */
export function removePapers({ shelf, say, now }: OfCar, papers: readonly Paper[], made: readonly Entry[] = []): void {
  const isGone = (id: string) => papers.some((paper) => paper.id === id);
  const others = now.entries.filter((entry) => !made.includes(entry));
  const reopened: Entry[] = openWithout(made, others, now);
  const all = others.map((entry) => reopened.find(({ id }) => id === entry.id) ?? entry);
  const left = all.filter((entry) => reopened.includes(entry) || papersIn(entry).some(isGone)).map((entry) => withoutPapers(entry, isGone));
  const undo = wayBack(shelf, left);
  void shelf.remove(...papers, ...made);
  void shelf.save(...left);
  const what = `Deleted the ${originalsText(papers)}${made.length === 0 ? '' : made.length === 1 ? ' and the entry' : ` and ${made.length} entries`}.`;
  say([what, openAgain(reopened)].filter(Boolean).join(' '), () => {
    void shelf.save(...papers, ...made);
    undo();
  });
}

function withoutPapers(entry: Entry, isGone: (id: string) => boolean): Entry {
  const { papers = [], ...rest } = entry as Entry & { papers?: string[] };
  const others = papers.filter((id) => !isGone(id));
  return changed({ ...rest, ...(others.length > 0 && { papers: others }) } as Entry, {});
}

/** Without this entry, nobody would know what they are about. */
export function papersOnlyIn(entry: Entry, { entries, papers }: Pick<CarNow, 'entries' | 'papers'>): Paper[] {
  const own = papersIn(entry);
  const others = new Set(entries.filter(({ id }) => id !== entry.id).flatMap((entry) => papersIn(entry)));
  return papers.filter(({ id }) => own.includes(id) && !others.has(id));
}
