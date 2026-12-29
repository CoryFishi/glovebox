import type { CarNow } from '../now.ts';
import { cameIn, changed, freeMoment, happenedOn, newEntry, only, papersIn, type Entry, type EntryKind, type Filled, type GloveboxRecord, type Paper, type Work } from '../records.ts';
import { isSame } from '../versions.ts';
import { allPlaces, beginsOn, caughtUp, fileNext, isAsMade, isMain, laterThan, nowWith, openOn, openWithout, saidAbout, saidBy, type Facts } from './file-paper.ts';
import type { Answers } from './filing.ts';
import { knownAs } from './listed.ts';
import { mattersIn, type Matter } from './matters.ts';
import type { About, Listed } from './paper.ts';
import { clearnessOf } from './pieces.ts';
import { settledBy } from './reminders.ts';
import { inOneRow, readIn, stackOf } from './stack.ts';
import { isList } from './twins.ts';

/** For a paper that turns out to be about another car. The id of a record begins with its car, so everything gets a new one there. */

interface Bound {
  papers: Paper[];
  entries: Entry[];
}

/** The entries that have one of these papers. */
const entriesOf = (papers: readonly Paper[], entries: readonly Entry[]): Entry[] => entries.filter((entry) => papers.some(({ id }) => papersIn(entry).includes(id)));

/** These papers and the other pages of theirs, one stack for each invoice. */
const stacksOf = (those: readonly Paper[], papers: readonly Paper[]): Paper[][] =>
  [...new Set(those.map((paper) => stackOf(paper, papers)[0]!))].map((first) => stackOf(first, papers));

/**
 * What has to go along: the other pages, what was made from them, and the other papers of that. The first page of an
 * invoice comes before the rest. A list that is mostly about other visits stays, and so does what it says about this one.
 */
export function boundTo(paper: Paper, { papers, entries }: Pick<CarNow, 'papers' | 'entries'>): Bound {
  const namedBy = (those: readonly Paper[], among: readonly Entry[] = entries) => entriesOf(those, among);
  // Other papers that go along have more of its visits on them, and those are no reason to take it with them.
  const staying: Paper[] = [];
  let all = stackOf(paper, papers);
  for (;;) {
    const its = namedBy(all);
    const others = papers.filter((one) => !all.includes(one) && !staying.includes(one) && namedBy([one], its).length > 0).map((one) => stackOf(one, papers));
    const lists = others.filter((stack) => {
      const lines = namedBy(stack).filter(isMain);
      return lines.filter((line) => !its.includes(line)).length > lines.length / 2 && stack.some(isList);
    });
    staying.push(...lists.flat());
    const more = others.filter((stack) => !lists.includes(stack)).flat();
    if (more.length === 0) return { papers: all, entries: its.filter((entry) => !namedBy(staying).includes(entry)) };
    all = [...new Set([...all, ...more])];
  }
}

export interface Along extends Bound {
  /** These only lose the papers, because the log had them before any of those came in, or has them from a list that stays. */
  left: Entry[];
}

/** What somebody has written down so shortly before a paper is about the same as that. */
const JUST = 10 * 60_000;

/** Whether the log had it before any of its papers. */
const wasThere = (entry: Entry, papers: readonly Paper[]): boolean =>
  !isAsMade(entry) && papers.every((one) => !papersIn(entry).includes(one.id) || cameIn(entry) < cameIn(one) - JUST);

export function goingAlong(paper: Paper, { papers, entries }: Pick<CarNow, 'papers' | 'entries'>): Along {
  const bound = boundTo(paper, { papers, entries: entries.filter((entry) => !wasThere(entry, papers)) });
  return { ...bound, left: entriesOf(bound.papers, entries).filter((entry) => !bound.entries.includes(entry)) };
}

export interface Move {
  from: CarNow;
  to: CarNow;
  /** The record at the other car for each paper that goes along, by its old id. */
  papers: ReadonlyMap<string, Paper>;
  about: About;
}

/** What changes in both logs. */
export function movedAlong(along: Along, move: Move): { saved: GloveboxRecord[]; gone: GloveboxRecord[] } {
  const { from, to, papers, about } = move;
  const stays = leftBehind(along, from, about);
  const left = stays.map(({ entry, changes }) => changed<Entry>(entry, changes));
  const reopened = openWithout(workLost(along, stays), [...from.entries.filter((entry) => !along.entries.includes(entry) && !along.left.includes(entry)), ...left], from);
  const entries = entriesFor(to, along.entries, papers, about);
  const saved = new Map([...filedThere(along, entries, move), ...left, ...reopened].map((record) => [record.id, record]));
  return { saved: [...saved.values()], gone: [...along.papers, ...along.entries] };
}

/**
 * The papers at the other car, and its log with them. What stays here is new there. Its papers are filed one by one,
 * because two receipts of one visit aren't pages of one invoice.
 */
function filedThere(along: Along, entries: readonly Entry[], { from, to, papers, about }: Move): (Paper | Entry)[] {
  const there = along.papers.map((paper) => stillOpen(papers.get(paper.id)!, to, openOn(paper, from, about, new Date()), about));
  const made = new Map<string, Paper | Entry>([...there, ...entries].map((record) => [record.id, record]));
  const was = new Map(along.papers.map((paper) => [papers.get(paper.id)!.id, paper]));
  const wasIn = (those: readonly Paper[], log: readonly Entry[]) => entriesOf(those.flatMap(({ id }) => was.get(id) ?? []), log);
  const isKnown = ({ id }: Paper) => to.papers.some((paper) => paper.id === id);
  const clearness = (stack: readonly Paper[]) => clearnessOf(inOneRow(stack.map(readIn)));

  let now = nowWith(to, [...made.values()], about);
  // The others find the entry that the clearest one has made.
  for (const stack of stacksOf(there, now.papers).sort((a, b) => clearness(b) - clearness(a))) {
    const stays = wasIn(stack, along.left).filter(isMain);
    const matters = stays.length > 0 ? mattersIn(stack.map(readIn), about, [to]) : [];
    // The other car has dealt with the rest of it already.
    const news = stack.some(isKnown) || entriesOf(stack, entries).some(isMain) ? aboutThose(stays, matters, from) : matters;
    const filing = news.length > 0 ? fileNext(news, stack, now, about, new Date(), news === matters, toldBy(stays, matters, from)) : null;
    // Nothing on it is new to the other car, so nobody has to do anything about it.
    const isDone = (paper: Paper) => !isKnown(paper) && !paper.open && wasIn([paper], from.entries).length > 0 && entriesOf([paper], now.entries).length === 0;
    const changes = filing ? [...filing.papers, ...filing.entries] : stack.filter(isDone).map((paper) => changed(paper, { kept: true }));
    for (const record of changes) made.set(record.id, record);
    now = nowWith(now, changes, about);
  }
  return [...made.values()];
}

const BROUGHT = ['odometer', 'cost', 'shop', 'title', 'parts', 'text'] as const;

type Stays = { entry: Entry; changes: Partial<Work> };

/** Whether its owner wrote it, even if that was just before its papers. What comes from a list has moments from before that too, a second for each line. */
function isWritten(entry: Entry, { entries, papers }: CarNow): boolean {
  if ('auto' in entry && entry.auto) return false;
  const since = (paper: Paper) => cameIn(paper) - (isList(paper) ? 1000 * entriesOf([paper], entries).length : 0);
  return papers.every((paper) => !papersIn(entry).includes(paper.id) || cameIn(entry) < since(paper));
}

/**
 * What stays with the old car loses the papers, and what only those have said about it. A spreadsheet doesn't tell any
 * more what it had said, and nobody can tell what was added to an entry that its owner wrote before.
 */
export function leftBehind({ papers, left }: Along, from: CarNow, about: About): Stays[] {
  const others = from.papers.filter((paper) => !papers.includes(paper));
  const [theirs, rest] = [papers, others].map((those) => saidAbout(left, { ...from, papers: those }, about));
  return left.map((entry) => {
    const [said, still] = [theirs, rest].map((all) => all!.get(entry.id)) as [Work | undefined, Work | undefined];
    const names = papersIn(entry).filter((id) => !papers.some((paper) => paper.id === id));
    const changes: Partial<Work> = { papers: names.length > 0 ? names : undefined };
    const isUnknown = isWritten(entry, from) || wasThere(entry, from.papers) || others.some(({ id, read }) => names.includes(id) && !read?.length);
    if (entry.kind !== 'work' || !said || !still || isUnknown) return { entry, changes };
    const isTheirs = (field: (typeof BROUGHT)[number]) => entry[field] !== undefined && isSame(entry[field], said[field]) && !isSame(said[field], still[field]);
    const jobs = entry.jobs.filter((job) => !said.jobs.includes(job) || still.jobs.includes(job));
    return { entry, changes: { ...changes, ...Object.fromEntries(BROUGHT.filter(isTheirs).map((field) => [field, still[field]])), jobs } };
  });
}

/** The work that isn't in the old log any more: all of what goes, and of what stays the jobs that only the papers had said. */
export const workLost = ({ entries }: Along, stays: readonly Stays[]): Work[] => [
  ...only(entries, 'work'),
  ...stays.flatMap(({ entry, changes: { jobs } }) => (entry.kind === 'work' && jobs ? { ...entry, jobs: entry.jobs.filter((job) => !jobs.includes(job)), fixes: undefined } : [])),
];

/**
 * Where receipts on these papers wait once those are with the other car, by the ids of the papers: where they did before,
 * and where one is whose entry stays. A paper that no entry goes along with waits as a whole, so it isn't in here.
 */
export function openThere({ papers, entries, left }: Along, from: CarNow, about: About): Map<string, number[]> {
  return new Map(stacksOf(papers, papers).flatMap((stack) => {
    const stays = entriesOf(stack, left).filter(isMain);
    const matters = stays.length > 0 ? aboutThose(stays, mattersIn(stack.map(readIn), about, [from]), from) : [];
    return stack.flatMap((paper) => {
      if (!paper.open && entriesOf([paper], entries).length === 0) return [];
      const open = allPlaces(paper.open ?? [], matters.flatMap((matter) => beginsOn(paper, matter, stack) ?? []));
      return open.length > 0 ? [[paper.id, open] as const] : [];
    });
  }));
}

/**
 * Where a receipt waits again once its entry is gone, by the ids of the papers. A paper that has no other entry waits as a
 * whole, so it is only in here if something on it waits already.
 */
export function openWithoutIts(entry: Entry, now: CarNow, about: About): Map<string, number[]> {
  const others = now.entries.filter((one) => one.id !== entry.id && isMain(one));
  const papers = isMain(entry) ? now.papers.filter((paper) => papersIn(entry).includes(paper.id) && !isList(paper)) : [];
  return new Map(papers.flatMap((paper) => {
    const theirs = others.filter((one) => papersIn(one).includes(paper.id));
    if (theirs.length === 0 && !paper.open) return [];
    const stack = stackOf(paper, now.papers);
    const matters = mattersIn(stack.map(readIn), about, [now]);
    const still = aboutThose(theirs, matters, now);
    const places = aboutThose([entry], matters, now).flatMap((matter) => (still.includes(matter) ? [] : (beginsOn(paper, matter, stack) ?? [])));
    return places.length > 0 ? [[paper.id, allPlaces(paper.open ?? [], places)] as const] : [];
  }));
}

/** What its owner had to say about a receipt before stands in the entry that stays. */
function toldBy(left: readonly Entry[], matters: readonly Matter[], from: CarNow): Map<Matter, Answers> {
  const works = left.filter(isMain).toSorted((a, b) => Number(a.kind === 'work') - Number(b.kind === 'work'));
  return new Map(works.flatMap((entry) => {
    const matter = mostlyOf(entry, matters, from);
    return matter ? [[matter, { on: happenedOn(entry), done: true }] as const] : [];
  }));
}

/** The receipt on some papers that this entry has the most in common with. */
function mostlyOf(entry: Entry, matters: readonly Matter[], now: CarNow): Matter | undefined {
  const much = matters.map((matter) => saidBy(entry as Facts, matter, now, new Date()));
  return matters[much.indexOf(Math.max(1, ...much))];
}

/** What on some papers these entries are about. */
function aboutThose(entries: readonly Entry[], matters: readonly Matter[], now: CarNow): Matter[] {
  const best = entries.map((entry) => mostlyOf(entry, matters, now));
  return matters.flatMap((matter) => {
    if (matter.is === 'visit') return best.includes(matter) ? matter : [];
    const listed = matter.listed.filter((line) => knownAs(line, { ...now, entries: [...entries] }));
    return listed.length > 0 ? { ...matter, listed } : [];
  });
}

/** The other car can have had the same file before, with a receipt of its own on it. `more` is what waited on the one that comes. */
function stillOpen(paper: Paper, to: CarNow, more: readonly number[], about: About): Paper {
  const known = to.papers.find(({ id }) => id === paper.id);
  if (!known) return paper;
  const open = openOn(known, to, about, new Date());
  // One of several that wait as a whole may be filed now, and then the paper has to say where the others are.
  if (more.length === 0 && (known.open || open.length < 2)) return known;
  const { kept: _, ...rest } = known;
  return changed<Paper>(rest, { open: allPlaces(open, more) });
}

/** What changes in the log of the other car. A visit that is in there already only gets the papers and what is new, unless its owner has had a hand in both. */
function entriesFor(to: CarNow, entries: readonly Entry[], papers: ReadonlyMap<string, Paper>, about: About): Entry[] {
  const made = new Map<string, Entry>();
  const isOurs = (entry: Entry) => isAsMade(entry) && 'by' in entry && entry.by === 'owner';
  const behind = (entry: Entry) => papersIn(entry).flatMap((id) => papers.get(id) ?? []);
  const copies = copiesFor(to, entries, papers).map(({ copy, was }) => ({ copy, was, twin: isOurs(was) ? knownAs({ kind: copy.kind, filled: copy, line: 0 } as unknown as Listed, to, behind(was)) : undefined }));
  const said = saidAbout(copies.flatMap(({ twin }) => twin ?? []), to, about);
  for (const { copy, was, twin } of copies) {
    const known = twin && (made.get(twin.id) ?? twin);
    const after = known ? (caughtUp({ said: said.get(known.id) ?? known, there: known }, copy) ?? known) : copy;
    // Whoever has had a hand in it still has.
    if (after !== twin) made.set(after.id, known || isAsMade(was) ? after : changed(after, {}, laterThan([after])));
    if (after.kind !== 'work') continue;
    const jobs = after.jobs.filter((job) => !(known as Work | undefined)?.jobs.includes(job));
    for (const todo of settledBy(after, jobs, to)) if (!made.has(todo.id)) made.set(todo.id, todo);
  }
  return [...made.values()];
}

/** Each entry as the other car gets it, with what it was. */
function copiesFor({ car, entries: there }: CarNow, entries: readonly Entry[], papers: ReadonlyMap<string, Paper>): { copy: Entry; was: Entry }[] {
  const made: { copy: Entry; was: Entry }[] = [];
  for (const entry of [...entries].sort((a, b) => a.id.localeCompare(b.id))) {
    const { version: _, kind, id: __, at: ___, car: ____, ...rest } = entry;
    const filled = {
      ...rest,
      papers: papersIn(entry).map((one) => papers.get(one)?.id ?? one),
      // Without a day of its own, a note is from when it was written.
      ...(kind === 'note' && { on: happenedOn(entry) }),
    };
    // The problems it fixed stay with the old car.
    if ('fixes' in filled) delete filled.fixes;
    const at = freeMoment([...there, ...made.map(({ copy }) => copy)], kind, car.id, new Date(cameIn(entry)));
    made.push({ was: entry, copy: newEntry(kind, car.id, filled as unknown as Filled<EntryKind>, at) });
  }
  return made;
}
