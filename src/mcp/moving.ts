import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import type { CarNow } from '../core/now.ts';
import { allPlaces, openAgain } from '../core/papers/file-paper.ts';
import { goingAlong, leftBehind, openThere, workLost } from '../core/papers/moving.ts';
import { stackOf } from '../core/papers/stack.ts';
import { twinOf } from '../core/papers/twins.ts';
import { happenedOn, papersIn, type Entry, type EntryKind, type Filled, type Paper } from '../core/records.ts';
import { answer, bullets, carsNow, count, effectsText, lineOf, listOf, paragraphs } from './answers.ts';
import { checkWhole, isOpenToClaude, type Written } from './correcting.ts';
import { aboutEntry, calledIn, entriesFrom } from './filled-in.ts';
import { keyOf } from './finding.ts';
import { sameFill } from './fuel.ts';
import type { Found, Garage, Tell, Wanted } from './garage.ts';
import { CHANGES, CONFIRMED, text, type Confirmed, type Maybe } from './inputs.ts';
import { fileOf, readFileAt, type NewFile } from './paper-files.ts';
import { aboutIn, isOnPage, keyOfPage, keysAt, knownBy, meantBy, openIn, take } from './papers.ts';
import type { Pen } from './pen.ts';
import { reopen, settledText } from './settling.ts';

/** The tool for papers that need no entry or are with the wrong car. */

export function registerMoving(server: McpServer, garage: Garage): void {
  server.registerTool(
    'change_paper',
    {
      title: 'Keep a paper or move it to another car',
      description:
        'Keeps a paper that needs no entry, such as a warranty or an old estimate, so that nobody is asked about it again. Or moves a paper to the car it is really about, with the entries that Glovebox or Claude made from it. What the old car also has from a list, or had before the paper, stays there. ' +
        'A paper that gets an entry doesn’t need this, because the tools that write entries take it in papers. Returns what changed, with the new keys.',
      inputSchema: {
        paper: text(1000).describe('The key of the paper, or the name of a file in the inbox'),
        car: z.string().optional().describe('The car it is about, by its name or a part of it. If the paper is with another car, it moves.'),
        kept: z.boolean().optional().describe('true: it needs no entry. false: it waits for one again.'),
        ...CONFIRMED,
      },
      annotations: CHANGES,
    },
    async ({ car, ...input }) => {
      const wanted: Wanted = async (all) => {
        const meant = car ? null : await meantBy(input.paper, all);
        return meant?.is === 'paper' ? meant.paper.car : car;
      };
      return answer(await garage.write(wanted, (now, pen) => changePaper(input, now, pen, garage.units)));
    },
  );
}

interface PaperChange extends Confirmed {
  paper: string;
  kept?: Maybe<boolean>;
}

async function changePaper({ paper: typed, kept, owner_confirmed }: PaperChange, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const meant = await meantBy(typed, now);
  if (meant.is === 'file') return keepFile(await readFileAt(meant.path, meant.from), kept, now, pen);
  const { paper } = meant;
  const page = (paper.pages ?? 1) > 1 ? meant.page : undefined;
  if (paper.car !== now.car.id) {
    if (page !== undefined) throw new Error(`Only the whole paper can move. If one receipt in it is about the ${now.car.name}, log it for that car with ${keyOfPage(paper, page)} in papers, and it gets a copy.`);
    return movePaper(paper, kept, owner_confirmed, now, pen, units);
  }
  if (kept === undefined) throw new Error(`This paper is with the ${now.car.name}. Say in car which other one it is about, or in kept whether it needs an entry.`);
  return page === undefined ? keepPaper(paper, kept, now, pen) : keepPage(paper, page, kept, now, pen, units);
}

async function keepFile(file: NewFile, kept: Maybe<boolean>, now: Found, pen: Pen): Promise<Tell> {
  const known = knownBy(file, now, now.car.id);
  if (known) throw new Error(`Nothing was changed, because this is a copy of a paper that is there already: ${calledIn(known)}.${file.from ? ' delete_entry takes the copy out of the inbox.' : ''}`);
  const paper = await pen.keep(file, kept ? { kept } : {});
  return () => `Saved as a paper of the ${now.car.name}. ${kept ? 'It needs no entry' : 'It waits for an entry'}: ${calledIn(paper)}`;
}

/** All pages of it, if each has a photo of its own. */
async function keepPaper(paper: Paper, kept: boolean, now: Found, pen: Pen): Promise<Tell> {
  const stack = stackOf(paper, now.papers);
  const others = stack.filter((one) => !!one.kept !== kept);
  const isWaiting = now.waiting.some(({ id }) => stack.some((one) => one.id === id));
  if (others.length === 0 || isWaiting !== kept) {
    const why = isWaiting ? 'waits for an entry already' : entriesFrom(paper, now).length > 0 ? 'has an entry' : 'is kept without an entry already';
    return () => `Nothing was changed, because this paper ${why}: ${calledIn(paper)}`;
  }
  for (const one of others) await pen.change(one, { kept: kept || undefined });
  return () => `${kept ? 'It needs no entry any more' : 'It waits for an entry again'}: ${calledIn(paper)}`;
}

/** One of several receipts in a file. If two are on that page, both. */
async function keepPage(paper: Paper, page: number, kept: boolean, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const about = aboutIn(now, units);
  const open = openIn(paper, now, about);
  const places = open.filter(isOnPage(page));
  if (places.length > 0 !== kept) return () => `Nothing was changed, because page ${page + 1} of this paper ${kept ? 'doesn’t wait for an entry' : 'waits for an entry already'}: ${calledIn(paper)}`;
  const { open: left = [] } = await (kept
    ? take({ paper, open, places, isUnused: entriesFrom(paper, now).length === 0 }, pen)
    : pen.change(paper, { open: allPlaces(open, openAgain(page, paper, now, about, new Date())), kept: undefined }));
  return () => `Page ${page + 1} ${kept ? 'needs no entry any more' : 'waits for an entry again'}: ${calledIn(paper)}. ${left.length > 0 ? `Still without an entry: ${keysAt(paper, left).join(', ')}` : 'Nothing in this file waits any more'}.`;
}

/** Whoever put a whole spreadsheet with the wrong car is faster in the app. */
const MOST_MOVED = 60;

async function movePaper(paper: Paper, kept: Maybe<boolean>, isConfirmed: boolean, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const old = carsNow(paper.car, now, units);
  const along = goingAlong(paper, old);
  const { papers, entries } = along;
  expectMovable(papers, entries, old, now, units);
  if (!isConfirmed) for (const entry of entries) expectFits(entry, now, units);
  const about = aboutIn(now, units);
  const [places, stays] = [openThere(along, old, about), leftBehind(along, old, about)];

  const ids = new Map<string, string>();
  for (const one of papers) {
    const { version: _, kind: _kind, id, at: _at, car: _car, with: first, open: _open, ...rest } = one;
    const open = places.get(id);
    const moved = await pen.keep(await fileOf(now.root, one), { ...rest, ...(open && { open }), ...(first && { with: ids.get(first) }), ...(kept !== undefined && { kept: kept || undefined }) });
    ids.set(id, moved.id);
  }
  const moved: Entry[] = [];
  for (const entry of entries.toReversed()) {
    moved.unshift(await pen.add(entry.kind, elsewhere(entry, ids)));
    await pen.remove(entry);
  }
  const others = old.entries.filter((entry) => !entries.includes(entry) && !along.left.includes(entry));
  for (const { entry, changes } of stays) others.push(await pen.change(entry, changes));
  const settled = await reopen(workLost(along, stays), others, old, pen);
  for (const one of papers) await pen.remove(one);

  const isMoved = ({ id }: Paper) => [...ids.values()].includes(id);
  return (after) =>
    paragraphs(
      bullets(`Moved from the ${old.car.name} to the ${now.car.name}. Everything has a new key now:`, [
        ...listOf(after.papers.filter(isMoved), (one) => `the paper ${calledIn(one)}`),
        ...listOf(moved, (entry) => `${lineOf(entry, after, units)} (${aboutEntry(entry, after)})`),
      ]),
      bullets(`This stays with the ${old.car.name}, because that log had it before the paper or has it from a list as well:`, listOf(stays, ({ entry }) => `${lineOf(entry, carsNow(old.car.id, after, units), units)} (key ${keyOf(entry)})`)),
      waitsText(after.waiting.filter(isMoved), now.car.name),
      settledText(settled),
      effectsText(now, after, units, [...entries, ...moved, ...stays.map(({ entry }) => entry)]),
    );
}

const waitsText = (papers: readonly Paper[], car: string): string | false =>
  papers.length > 0 && `Without an entry there: ${papers.flatMap((paper) => (paper.open ? keysAt(paper, paper.open) : keyOf(paper))).join(', ')}. Log what is on it for the ${car}, with this key in papers.`;

/** An entry as it is written for another car. The problems it fixed stay with the old one. */
function elsewhere(entry: Entry, papers: ReadonlyMap<string, string>): Omit<Filled<EntryKind>, 'by'> {
  const { version: _, kind, id: _id, at: _at, car: _car, ...rest } = entry;
  return { ...rest, papers: papersIn(entry).map((one) => papers.get(one) ?? one), ...(kind === 'note' && { on: happenedOn(entry) }), ...(kind === 'work' && { fixes: undefined }) } as Omit<Filled<EntryKind>, 'by'>;
}

function expectMovable(papers: readonly Paper[], entries: readonly Entry[], old: CarNow, now: Found, units: Units): void {
  const mine = entries.find((entry) => !isOpenToClaude(entry, old));
  if (mine) throw new Error(`Nothing was moved, because the owner wrote an entry that has this paper: ${entryLine(mine, old, units)} (key ${keyOf(mine)}). Only they can move that one, in Glovebox. If the paper doesn’t belong to it, take it off first with change_entry (clear: papers).`);
  if (entries.length > MOST_MOVED) throw new Error(`Nothing was moved, because ${count(entries.length, 'entry', 'entries')} came from this paper. Ask the owner to delete it in Glovebox and to add the file again on the page of the ${now.car.name}.`);
  const double = now.papers.find(({ hash }) => papers.some((one) => one.hash === hash));
  if (double) throw new Error(`Nothing was moved, because the ${now.car.name} has the same paper already: ${calledIn(double)}. If this one is only a copy, take it away with delete_entry.`);
}

/** An entry that is right for one car can be wrong for another. That often tells that the paper isn't about that one. */
function expectFits(entry: Entry, now: Found, units: Units): void {
  const twin = entry.kind === 'work' ? twinOf(entry, undefined, now) : entry.kind === 'fuel' ? sameFill(entry, now) : undefined;
  if (twin) throw new Error(`Nothing was moved, because the ${now.car.name} has this already:\n- ${entryLine(twin, now, units)} (${aboutEntry(twin, now)})\nIf it is the same, delete the entry of this paper with delete_entry, move the paper, and add it to that one with change_entry (papers). If the owner says that there were two, call this again with owner_confirmed.`);
  try {
    checkWhole(entry as Written, now, units, false);
  } catch (error) {
    throw new Error(`Nothing was moved, because an entry from this paper doesn’t fit the ${now.car.name}. ${(error as Error).message.replace(/^Nothing was saved, because /, 'The reason: ')} If the paper is about that car all the same, you can also delete the entry with delete_entry, move the paper, and log it there.`);
  }
}
