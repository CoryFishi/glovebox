import { carNow, type CarNow } from '../../core/now.ts';
import { allPlaces, fileAnew, fileApart, fileNext, filePaper, isAsMade, waitingOn, withoutOpen, type Filing, type Outcome } from '../../core/papers/file-paper.ts';
import { aboutFor, mattersIn, type Matter } from '../../core/papers/matters.ts';
import { goingAlong, movedAlong } from '../../core/papers/moving.ts';
import type { About } from '../../core/papers/paper.ts';
import { readIn, stackOf } from '../../core/papers/stack.ts';
import { cameIn, changed, freeMoment, newPaper, only, papersIn, type CarRecord, type Entry, type GloveboxRecord, type Paper } from '../../core/records.ts';
import { takeBack, versionsOf } from '../actions.ts';
import type { Shelf } from '../shelf.ts';
import { recallUnits } from '../units.ts';
import type { Item } from './item.ts';

/** Puts what was made out of a paper into the log, with the file, and knows the way back. */

export interface Done {
  filing: Filing;
  undo: () => Promise<void>;
}

interface Task {
  /** One file, or those of one invoice. */
  items: readonly Item[];
  matters: readonly Matter[];
  car: CarRecord;
  about: About;
  /** False if there is more in the files than these matters. */
  isAll: boolean;
}

/** Throws if there is no room for the files. */
export async function fileItems(shelf: Shelf, { items, matters, car, about, isAll }: Task): Promise<Done> {
  const log = () => carNow(car, shelf.state().records ?? [], about.units, about.today);
  const knownIn = ({ papers }: CarNow, { paper, fresh }: Item) => papers.find(({ id, hash }) => id === paper?.id || hash === fresh?.hash);
  const [first] = items;
  if (items.length === 1 && matters.every(({ is }) => is === 'list')) {
    const there = knownIn(log(), first!);
    const draft = filePaper(matters, [there ?? newPaper(car.id, toldBy(first!))], log(), about, new Date(), isAll);
    // Nobody needs a spreadsheet twice. If it comes in once more, the lines that aren't there any more have been thrown away.
    const isAgain = !!there && first!.at >= cameIn(there) + 1000;
    const isKnown = draft.outcomes.every((outcome) => outcome.is === 'list' && outcome.known > 0);
    if (isAgain || (draft.entries.length === 0 && isKnown)) return { filing: { ...draft, entries: [], papers: [], outcomes: isAgain ? draft.outcomes.map(onceMore) : draft.outcomes }, undo: async () => {} };
  }

  const kept = new Map<Item, Paper>();
  for (const item of items) if (!knownIn(log(), item)) kept.set(item, await keepNew(shelf, car, toldBy(item), item.fresh?.file ?? null, item.at, [...kept.values()]));
  // Keeping the files took a moment, and somebody may have changed the log in it.
  const now = log();
  const papers = items.flatMap((item) => kept.get(item) ?? knownIn(now, item) ?? []);
  const its = papers.length === items.length ? matters : mattersIn(papers.map(readIn), about, [now]);
  // A single file can be in the log already, with another part whose car nobody knew.
  const { filing, old } = papers.length > 1 ? fileAnew(its, papers, now, about, isAll) : { filing: fileNext(its, papers, now, about, new Date(), isAll), old: [] };
  return { filing, undo: await save(shelf, filing, about, car, old, kept.size === 0) };
}

const onceMore = (outcome: Outcome): Outcome => (outcome.is === 'list' && outcome.added > 0 ? { ...outcome, added: 0, again: true } : outcome);

type Told = Parameters<typeof newPaper>[1];

export function toldBy({ fresh }: Item): Told {
  const { file: _, ...told } = fresh!;
  return { by: 'owner', ...told };
}

/** A new paper with its file. `at` is when it came in. A file without a record can still be there from that second, and then it gets the next one. */
export async function keepNew(shelf: Shelf, { id: car }: CarRecord, told: Told, file: Blob | null, at: number, others: readonly Paper[]): Promise<Paper> {
  for (let from = Math.min(at, Date.now()); ; from += 1000) {
    const paper = newPaper(car, told, freeMoment([...(shelf.state().records ?? []), ...others], 'paper', car, new Date(from)));
    if (!file || (await shelf.keepFile(paper, file))) return paper;
    from = cameIn(paper);
  }
}

/** Saves what was filed from papers that are in the log already. */
export const saveFiling = async (shelf: Shelf, filing: Filing, about: About, car: CarRecord): Promise<Done> => ({ filing, undo: await save(shelf, filing, about, car) });

/** `old` goes, because these take its place. With `isRest`, the log had the papers before, and what was filed from them now came out of the inbox. */
async function save(shelf: Shelf, { entries, papers, unfiled, outcomes }: Filing, about: About, car: CarRecord, old: readonly Entry[] = [], isRest = false): Promise<() => Promise<void>> {
  const before = versionsOf(shelf);
  const isNew = ({ id }: GloveboxRecord) => !before.has(id);
  // A receipt that nothing came of is still a receipt.
  const isList = outcomes.length > 0 && outcomes.every(({ is }) => is === 'list');
  await atOnce(shelf, [...papers.filter((paper) => before.get(paper.id) !== paper), ...entries], old);
  return async () => {
    const there = versionsOf(shelf);
    // Nobody misses a spreadsheet whose lines aren't wanted, but a receipt is still a receipt, and it can't go back into the inbox.
    const left = papers.filter((paper) => (isNew(paper) || (isRest && !isList)) && there.has(paper.id));
    const still = isList ? [] : left.map((paper) => unfiled.find(({ id }) => id === paper.id) ?? paper);
    const back = takeBack(shelf, before, [...papers.filter((paper) => !left.includes(paper)), ...entries].filter((record) => !isNew(record)));
    const again = [...back, ...still].map((record) => {
      const { at } = there.get(record.id)!;
      // What only had a photo put to it is as it was made again, so that the next clear one can still put it right.
      if (record.kind !== 'paper') return isAsMade({ ...record, at } as Entry) ? changed<GloveboxRecord>({ ...record, at }, {}, new Date(at)) : record;
      const was = still.includes(record) ? record : (before.get(record.id) as Paper);
      return waitsAgain(record, was, papers.find(({ id }) => id === record.id)!, there.get(record.id) as Paper);
    });
    await atOnce(shelf, [...old, ...again], [...entries.filter(isNew), ...(isList ? left : [])]);
    await wakeUp(shelf, about, car);
    if (!isList) await settleDown(shelf, unfiled, about, car);
  };
}

/** The paper with everything open that filing it has settled. What has come to wait on it since stays, and so does what was settled since. */
function waitsAgain(paper: Paper, { open: was = [] }: Paper, { open: filed = [] }: Paper, { open: now = [] }: Paper): Paper {
  const open = allPlaces(without(was, filed), without(now, without(filed, was)));
  const { open: _, ...rest } = paper;
  return changed<Paper>(rest, open.length > 0 ? { open } : {});
}

const without = (places: readonly number[], gone: readonly number[]): number[] => places.filter((place) => !gone.includes(place));

/** In one step, so that a page that is closed meanwhile leaves neither both of them nor none. */
export async function atOnce(shelf: Shelf, saved: readonly GloveboxRecord[], gone: readonly GloveboxRecord[]): Promise<void> {
  await Promise.all([shelf.save(...saved), ...(gone.length > 0 ? [shelf.remove(...gone)] : [])]);
}

/** Why receipts on a paper have gone quiet: by the entry that has one of them, its other papers, and what was `open` until then, or `null` if the paper didn't say. */
type Quiet = Map<string, { others: readonly string[]; open: readonly number[] | null }>;
/** What the steps of an Undo have made quiet so far, by paper. */
const quieted = new WeakMap<Shelf, { last: number; papers: Map<string, Quiet> }>();
/** They come right after each other. An entry that goes later was deleted by somebody, and that is no reason to ask. */
const NEXT_STEP = 2000;

function quietSoFar(shelf: Shelf): Map<string, Quiet> {
  const known = quieted.get(shelf);
  return known && Date.now() - known.last < NEXT_STEP ? known.papers : new Map();
}

/** What was taken back must not go to the same entry again by itself. Whatever else is on its paper still waits. */
async function settleDown(shelf: Shelf, papers: readonly Paper[], about: About, car: CarRecord): Promise<void> {
  const now: CarNow = carNow(car, shelf.state().records ?? [], about.units, about.today);
  const isFree = ({ id }: Paper) => !now.entries.some((entry) => papersIn(entry).includes(id));
  const quiet = new Map<string, Paper>();
  const known = quietSoFar(shelf);
  for (const paper of now.waiting.filter(({ id }) => papers.some((one) => one.id === id))) {
    const waits = waitingOn(paper, now, about, new Date());
    const drawn = waits.filter(({ fits }) => fits);
    if (drawn.length === 0) continue;
    const others = waits.flatMap(({ matter, fits }) => (fits ? [] : matter));
    let pages = stackOf(paper, now.papers);
    const why = pages.map(({ id }): Quiet => new Map(known.get(id)));
    for (const waiting of drawn) {
      const left = new Map(withoutOpen({ ...waiting, papers: pages, others }, new Date()).map((page) => [page.id, page]));
      const next = pages.map((page) => left.get(page.id) ?? page);
      const besides = papersIn(waiting.fits!).filter((id) => !pages.some((page) => page.id === id));
      for (const [index, { open }] of pages.entries()) {
        const { open: still } = next[index]!;
        why[index]!.set(waiting.fits!.id, { others: besides, open: open || !still ? without(open ?? [], still ?? []) : null });
      }
      pages = next;
    }
    for (const [index, page] of pages.entries()) {
      // Its other pages would take it along.
      const next = page.open || !isFree(page) ? page : changed<Paper>(page, { kept: true });
      if (now.papers.includes(next)) continue;
      quiet.set(page.id, next);
      known.set(page.id, why[index]!);
    }
  }
  quieted.set(shelf, { last: Date.now(), papers: known });
  if (quiet.size > 0) await shelf.save(...quiet.values());
}

/** What one step of an Undo has made quiet waits again if the next one has taken the entry away, with all that it was from. */
export async function wakeUp(shelf: Shelf, about: About, car: CarRecord): Promise<void> {
  const there = versionsOf(shelf);
  const known = quietSoFar(shelf);
  const woken = only([...there.values()], 'paper').flatMap((paper) => {
    const quiet: Quiet = (paper.car === car.id && known.get(paper.id)) || new Map();
    const gone = [...quiet].filter(([entry, { others }]) => ![entry, ...others].some((id) => there.has(id)));
    if (gone.length === 0) return [];
    for (const [entry] of gone) quiet.delete(entry);
    const { open: now = [], kept: _, ...rest } = paper;
    const open = gone.some(([, was]) => !was.open) ? [] : allPlaces(now, ...gone.map(([, was]) => was.open!));
    return changed<Paper>(rest, open.length > 0 ? { open } : {});
  });
  if (woken.length === 0) return;
  await shelf.save(...woken);
  await settleDown(shelf, woken, about, car);
}

/** For a paper that went to the wrong car. Everything that was made from it goes along. Throws if there is no room for the files. */
export async function movePaper(shelf: Shelf, paper: Paper, from: CarNow, to: CarNow): Promise<{ papers: Paper[]; undo: () => Promise<void> }> {
  const about = aboutFor(shelf.state().records ?? [], recallUnits(), to.care.today, navigator.language);
  const papers = new Map<string, Paper>();
  for (;;) {
    // Somebody may change the log while a file is being copied.
    const [here, there] = [from, to].map(({ car }) => carNow(car, shelf.state().records ?? [], about.units, about.today)) as [CarNow, CarNow];
    if (!here.papers.some(({ id }) => id === paper.id)) throw new Error('This paper was deleted meanwhile.');
    const along = goingAlong(paper, here);
    const next = along.papers.find(({ id }) => !papers.has(id));
    if (next) {
      const { version: _, kind: __, id, at: ___, car: ____, with: first, ...told } = next;
      const known = there.papers.find(({ hash }) => !!hash && hash === next.hash);
      const its = { ...told, ...(first && { with: papers.get(first)?.with ?? papers.get(first)?.id }) };
      papers.set(id, known ?? (await keepNew(shelf, to.car, its, await shelf.file(next), cameIn(next), [...papers.values()])));
      continue;
    }
    const before = versionsOf(shelf);
    const isNew = ({ id }: GloveboxRecord) => !before.has(id);
    const { saved: all, gone } = movedAlong(along, { from: here, to: there, papers, about });
    const saved = all.filter((record) => before.get(record.id) !== record);
    await atOnce(shelf, saved, gone);
    return {
      papers: [...papers.values()],
      undo: () => atOnce(shelf, [...gone, ...takeBack(shelf, before, saved.filter((record) => !isNew(record)))], saved.filter(isNew)),
    };
  }
}

/** Files each photo on its own, because they aren't pages of one invoice after all. */
export async function takeApart(shelf: Shelf, paper: Paper, car: CarRecord, about: About): Promise<Done> {
  const now = carNow(car, shelf.state().records ?? [], about.units, about.today);
  const { filing, old } = fileApart(stackOf(paper, now.papers), now, about);
  return { filing, undo: await save(shelf, filing, about, car, old) };
}
