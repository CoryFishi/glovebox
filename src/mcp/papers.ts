import { isAbsolute, join, parse, relative, resolve } from 'node:path';
import { mayBeSame } from '../core/days.ts';
import type { Units } from '../core/format.ts';
import { carNow, type CarNow } from '../core/now.ts';
import { openOn, placeFor, type Facts } from '../core/papers/file-paper.ts';
import { aboutFor } from '../core/papers/matters.ts';
import type { About } from '../core/papers/paper.ts';
import { stackOf } from '../core/papers/stack.ts';
import { carsIn, filePath, INBOX, isInbox, only, papersIn, type CarRecord, type Fuel, type GloveboxRecord, type Paper, type Work } from '../core/records.ts';
import { withoutVin } from '../core/vin.ts';
import { listed } from '../core/words.ts';
import { keyOf } from './finding.ts';
import type { Everything, Found, Wanted } from './garage.ts';
import { some, type Maybe } from './inputs.ts';
import { fileOf, isThere, readFileAt, type NewFile } from './paper-files.ts';
import type { Pen } from './pen.ts';

/** Which paper is meant, and what an entry needs from it. */

/**
 * What a key, a name or a path stands for: a paper, or a file that isn't one yet. That one has its place in `from` if it
 * is in the inbox. `page` was said along with it, as in '20261227T102900Z-paper#3', but is counted from 0 here.
 */
export type Meant = ({ is: 'paper'; paper: Paper } | { is: 'file'; path: string; from: string | null }) & { page?: number };

export async function meantBy(typed: string, all: Everything): Promise<Meant> {
  const wanted = typed.trim();
  const [, name, page] = /^(.+)#(\d{1,4})$/s.exec(wanted) ?? [];
  const found = named(wanted, all);
  if (found || !name) return found ?? atPath(wanted, all);
  const meant = named(name, all) ?? (await atPath(name, all));
  const most = meant.is === 'paper' ? (meant.paper.pages ?? 1) : Infinity;
  if (Number(page) < 1 || Number(page) > most) throw new Error(`This paper has no page ${page}. It has ${most === 1 ? 'only one' : `pages 1 to ${most}`}.`);
  return { ...meant, page: Number(page) - 1 };
}

/** How the tools name one of the receipts in a file. */
export const keyOfPage = (paper: Pick<Paper, 'id'>, page: number): string => `${keyOf(paper)}#${page + 1}`;

/** The pages with these places, which are as `open` of a paper says them. */
const pagesWith = (places: readonly number[]): number[] => [...new Set(places.map(Math.floor))];

/** Two receipts on one page have the same key. */
export const keysAt = (paper: Pick<Paper, 'id'>, places: readonly number[]): string[] => pagesWith(places).map((page) => keyOfPage(paper, page));

export const isOnPage = (page: number) => (place: number): boolean => Math.floor(place) === page;

function named(wanted: string, all: Everything): Meant | null {
  const papers = only(all.records, 'paper');
  const [paper, ...others] = papers.filter((one) => [keyOf(one), one.id].includes(wanted));
  if (paper && others.length > 0) throw new Error(`Several cars have a paper with this key. Use one of these instead: ${listed([paper, ...others].map(({ id }) => id))}.`);
  const waiting = all.inbox.find(({ name }) => isNamed(name, wanted.replace(/^inbox[\\/]/i, '')));
  if (!paper && waiting) return { is: 'file', path: join(all.root, INBOX, waiting.name), from: `${INBOX}/${waiting.name}` };
  const called = paper ? [paper] : papers.filter(({ name }) => !!name && isNamed(name, wanted));
  if (called.length > 1) throw new Error(`Several papers were called “${wanted}”. Use the key of the right one: ${listed(called.map(keyOf))}.`);
  return called[0] ? { is: 'paper', paper: called[0] } : null;
}

const isNamed = (name: string, wanted: string): boolean => [name, withoutVin(name)].some((one) => one.toLowerCase() === wanted.toLowerCase());

async function atPath(wanted: string, all: Everything): Promise<Meant> {
  const { root } = all;
  const path = resolve(root, wanted);
  const inside = relative(root, path);
  const [folder = '', file] = inside.split(/[\\/]/);
  // Windows would sign in at any computer on the internet that a paper names here.
  if (/^[\\/]{2}/.test(path) && parse(path).root !== parse(root).root) throw new Error('Glovebox only takes files from this computer. Ask the owner to put it into the inbox.');
  if (file === undefined || folder === '..' || isAbsolute(inside)) {
    if (await isThere(path)) return { is: 'file', path, from: null };
  } else if (!isInbox(folder)) {
    const paper = only(all.records, 'paper').find((one) => filePath(one).join('/').replace(/json$/, '') === `${folder}/${file.replace(/[^.]*$/, '')}`);
    if (paper) return { is: 'paper', paper };
  }
  throw new Error(`There is no paper “${withoutVin(wanted)}”. ${thereIs(all)}`);
}

const MOST_NAMES = 10;

function thereIs({ inbox, records }: Everything): string {
  const names = inbox.slice(0, MOST_NAMES).map(({ name }) => `“${withoutVin(name)}”`);
  return `${names.length > 0 ? `The inbox has ${listed(names)}${inbox.length > names.length ? ' and more' : ''}.` : 'The inbox is empty.'}${only(records, 'paper').length > 0 ? ' get_papers has the keys of the papers.' : ''}`;
}

/** The car that a key is about, so that nobody has to name it as well. A file in the inbox is about none of them yet, so any will do. */
export const carWith = (car: Maybe<string>, key: string): Wanted => async (all) => {
  if (car) return car;
  const cars = all.records.flatMap((record) => ('car' in record && [keyOf(record), record.id].includes(key.trim()) ? record.car : []));
  // Every car has a plan, for example.
  if (cars.length > 0) return cars.length > 1 ? undefined : cars[0];
  const meant = await meantBy(key, all).catch(() => null);
  return meant?.is === 'paper' ? meant.paper.car : carsIn(all.records)[0]?.id;
};

/** A paper for an entry, or a file that becomes one. */
export interface Behind {
  /** With its other pages, if each has a photo of its own. Empty if there is only the file. */
  papers: Paper[];
  /** With papers, it is only a copy of those. */
  file: NewFile | null;
  /** If a file has several receipts in it: the paper where this one waits for an entry, and where on it. */
  open?: Taken | undefined;
  /** Whether the page was named, so that nobody has to wonder which receipt it is. */
  isSaid?: boolean;
}

/** Some of the receipts that wait in a file. */
export interface Taken {
  paper: Paper;
  /** Where all of them wait, as `open` of the paper says it. */
  open: readonly number[];
  places: number[];
  /** No entry names the file. */
  isUnused?: boolean;
}

/** The papers for an entry that says this. It writes nothing, so everything else can still be checked first. */
export async function papersFor(wanted: Maybe<readonly string[]>, facts: Facts, now: Found, units: Units): Promise<Behind[]> {
  const found: Behind[] = [];
  for (const typed of wanted ?? []) {
    const meant = await meantBy(typed, now);
    const file = meant.is === 'file' ? await readFileAt(meant.path, meant.from) : null;
    const paper = meant.is === 'paper' ? meant.paper : knownBy(file, now, now.car.id);
    const next = paper && paper.car !== now.car.id ? await fromOther(paper, meant.page, facts, now, units) : behindOf(paper, file, meant.page, facts, now, units);
    const same = found.find((other) => (next.papers.length > 0 ? other.papers[0]?.id === next.papers[0]!.id : other.file?.hash === next.file?.hash));
    if (!same) found.push(next);
    // One invoice can begin on a page that the app took for the next receipt.
    else if (next.open) same.open = { ...next.open, places: [...new Set([...(same.open?.places ?? []), ...next.open.places])] };
  }
  return found;
}

function behindOf(paper: Paper | null, file: NewFile | null, page: Maybe<number>, facts: Facts, now: Found, units: Units): Behind {
  if (!paper) return { papers: [], file };
  const about = aboutIn(now, units);
  const open = openIn(paper, now, about);
  const its = open.filter((place) => page === undefined || isOnPage(page)(place));
  // Only a look at the file tells which one is meant.
  if (pagesWith(its).length > 1) throw new Error(`This file has several receipts, and ${pagesText(its)} have no entry yet. Say which one this is about: ${keysAt(paper, its).join(' or ')}.`);
  return { papers: stackOf(paper, now.papers), file, open: takenFrom(paper, open, its, facts, now, about), isSaid: page !== undefined };
}

/** One of several receipts in a file can be about another car. Then that one gets a copy. */
async function fromOther(paper: Paper, page: Maybe<number>, facts: Facts, now: Found, units: Units): Promise<Behind> {
  const car = carOf(paper, now);
  const about = aboutIn(now, units);
  const its = car && carNow(car, now.records, units);
  const open = its ? openIn(paper, its, about) : [];
  const taken = its && page !== undefined && takenFrom(paper, open, open.filter(isOnPage(page)), facts, its, about);
  if (taken) {
    const isUnused = !now.records.some((record) => 'papers' in record && record.papers?.includes(paper.id));
    return { papers: [], file: { ...(await fileOf(now.root, paper)), from: null }, open: { ...taken, isUnused }, isSaid: true };
  }
  const one = open.length > 0 ? ` If only one receipt in it is, name its page: ${keysAt(paper, open).join(' or ')}.` : '';
  throw new Error(`This paper is with the ${car?.name ?? paper.car} (key ${keyOf(paper)}). If it is about the ${now.car.name}, move it with change_paper first.${one}`);
}

/** How the app reads papers on this computer. */
export const aboutIn = ({ records, care }: Pick<Found, 'records' | 'care'>, units: Units): About =>
  aboutFor(records, units, care.today, Intl.DateTimeFormat().resolvedOptions().locale);

/** Where receipts wait in a file that has several. One that Claude has added doesn't say so itself. */
export function openIn(paper: Paper, now: CarNow, about: About): readonly number[] {
  const open = openOn(paper, now, about, new Date());
  return paper.open || open.length > 1 ? open : [];
}

/** If two receipts wait at `places`, which are on one page, only the one that the entry is about gets it. */
const takenFrom = (paper: Paper, open: readonly number[], [first, ...others]: readonly number[], facts: Facts, now: CarNow, about: About): Taken | undefined =>
  first === undefined ? undefined : { paper, open, places: [placeFor(facts, [first, ...others], paper, now, about, new Date())] };

/** 'pages 3 and 5' */
export function pagesText(places: readonly number[]): string {
  const numbers = pagesWith(places).map((page) => String(page + 1));
  return `page${numbers.length > 1 ? 's' : ''} ${listed(numbers)}`;
}

export const carOf = ({ car }: Pick<Paper, 'car'>, { records }: Pick<Everything, 'records'>): CarRecord | undefined => only(records, 'car').find(({ id }) => id === car);

/** The paper that a file was made into before. If it is about two cars, both have it. */
export function knownBy(file: Pick<NewFile, 'hash'> | null, { records }: { records: readonly GloveboxRecord[] }, car?: string): Paper | null {
  const known = only(records, 'paper').filter(({ hash }) => hash === file?.hash);
  return known.find((paper) => paper.car === car) ?? known[0] ?? null;
}

/** Makes papers from the files, and gives back what an entry has to name. */
export async function keepAll(behind: readonly Behind[], pen: Pen): Promise<Maybe<string[]>> {
  const ids: string[] = [];
  for (const { papers, file, open } of behind) {
    if (open) await take(open, pen);
    if (papers.length > 0 && file?.from) await pen.drop(file.name);
    ids.push(...(papers.length > 0 || !file ? papers : [await pen.keep(file, open && readOn(open.paper))]).map(({ id }) => id));
  }
  return some(ids);
}

/** These receipts don't wait for an entry any more. A file that no entry names would wait as a whole after the last of them, so it is just kept then. */
export function take({ paper, open, places, isUnused }: Taken, pen: Pen): Promise<Paper> {
  const left = some(open.filter((place) => !places.includes(place)));
  return pen.change(paper, { open: left, ...(!left && isUnused && { kept: true }) });
}

/** What the app has found out by reading the file. */
export const readOn = ({ pages, turned, read, preview }: Paper): Partial<Paper> => ({ pages, turned, read, preview });

/** 'It counts as the receipt on page 5 of its paper. Page 3 still has no entry (20261227T102900Z-paper#3).' */
export function pagesLeftText(behind: readonly Behind[], { records }: Pick<Everything, 'records'>): string | false {
  const said = behind.flatMap(({ open }) => {
    if (!open) return [];
    const left = only(records, 'paper').find(({ id }) => id === open.paper.id)?.open ?? [];
    const isShared = pagesWith(open.places).some((page) => left.some(isOnPage(page)));
    return `It counts as ${isShared ? 'one of the receipts' : 'the receipt'} on ${pagesText(open.places)} of its paper. ${left.length > 0 ? `Still without an entry: ${keysAt(open.paper, left).join(', ')}.` : 'Every receipt in that file has an entry now.'}`;
  });
  return said.join(' ') || false;
}

/** What to do with a paper if its entry was in the log before. */
export const attachText = (behind: readonly Behind[]): string | false => behind.length > 0 && 'To add the paper to that entry, use change_entry (papers).';

/** What was already logged from the same paper. A paper can list many visits, so one from another day doesn't count, unless it is all that the app could make of it. */
export function twinFrom<E extends Work | Fuel>(behind: readonly Behind[], on: string, entries: readonly E[]): E | undefined {
  const unsaid = behind.filter(({ open, isSaid }) => !open || !isSaid).flatMap(({ papers }) => papers.map(({ id }) => id));
  const same = entries.filter((entry) => papersIn(entry).some((id) => unsaid.includes(id)));
  return same.find((entry) => mayBeSame(entry.on, on)) ?? (same.length === 1 && !behind.some(({ open }) => open) ? same.find(({ auto }) => auto) : undefined);
}
