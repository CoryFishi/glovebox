import { setTimeout as pause } from 'node:timers/promises';
import type { Units } from '../core/format.ts';
import { carNow, type CarNow } from '../core/now.ts';
import { carsIn, INBOX, merge, only, type GloveboxRecord } from '../core/records.ts';
import { isSame } from '../core/versions.ts';
import { carNamed, keyOf } from './finding.ts';
import { readFolder, type Saved } from './folder.ts';
import { areNew, inWords, isAside, isThere, readInbox, removeFile, SETTLED, type Arrived } from './paper-files.ts';
import { opposite, penFor, type Pen, type Step } from './pen.ts';

/** What the folder has, of all cars. */
export interface Everything {
  root: string;
  records: GloveboxRecord[];
  /** Files that nobody has filed yet, the first that came in first. */
  inbox: Arrived[];
  /** Files of Glovebox that can't be read. */
  unreadable: string[];
}

/** A car as it is now, and what else is in the folder. */
export interface Found extends CarNow, Everything {}

/** The name of a car, or how to tell it from what is in the folder. */
export type Wanted = string | undefined | ((all: Everything) => Promise<string | undefined>);

/** What to say about a change once the folder was read again, because only then is it certain. */
export type Tell = (after: Found) => string;

/** What one tool wrote in one go. */
interface Call {
  car: string;
  steps: Step[];
  /** Papers that have no entry any more because of it. */
  freed?: string[];
}

/** The cars in one Glovebox folder. Every tool gets to them through here. */
export class Garage {
  readonly root: string;
  readonly units: Units;
  /** The version in a browser keeps a copy of everything, and puts back what is gone from the folder. */
  readonly isCopied: boolean;
  /** What the tools have written since the program started. */
  readonly #calls: Call[] = [];
  #busy: Promise<unknown> = Promise.resolve();

  constructor(root: string, units: Units, isCopied: boolean) {
    this.root = root;
    this.units = units;
    this.isCopied = isCopied;
  }

  async load(): Promise<Everything> {
    const { records, unreadable } = await readFolder(this.root).catch((error: unknown) => {
      throw new Error(`The Glovebox folder ${this.root} can’t be read: ${error instanceof Error ? error.message : String(error)}`);
    });
    // A sync program that couldn't decide leaves two versions of one record. The newer one counts.
    return { root: this.root, records: merge([], records), inbox: await readInbox(this.root), unreadable };
  }

  async find(wanted?: Wanted): Promise<Found> {
    const all = await this.load();
    const name = typeof wanted === 'function' ? await wanted(all) : wanted;
    return { ...carNow(carNamed(name, carsIn(all.records), this.root), all.records, this.units), ...all };
  }

  /** Whoever files a paper writes that first, and what is made from it right after. In between, it looks as if it had no entry. */
  async #findSettled(wanted: Wanted): Promise<Found> {
    const now = await this.find(wanted);
    const filed = new Set(now.records.flatMap(namedBy));
    const mine = new Set(this.#calls.flatMap(({ steps }) => steps.map(({ after }) => after?.id)));
    const others = only(now.records, 'paper').filter(({ id, kept }) => !kept && !filed.has(id) && !mine.has(id));
    if (!(await areNew(this.root, others))) return now;
    await pause(SETTLED);
    return this.find(wanted);
  }

  /** Lets a tool write, all of it or nothing. One after the other, so that two calls at the same moment can't undo each other's work. */
  write(wanted: Wanted, write: (now: Found, pen: Pen) => Promise<Tell>): Promise<string> {
    return this.#inTurn(async () => {
      const now = await this.#findSettled(wanted);
      const call: Call = { car: now.car.id, steps: [] };
      this.#calls.push(call);
      const tell = await write(now, penFor(this.root, call.car, call.steps)).catch((error: unknown) => this.#giveUp(call, inWords(error)));
      if (call.steps.length === 0) this.#calls.pop();
      // The app may be reading the same paper, and hears a moment too late that this one was faster.
      if (call.steps.some(isFiling)) await pause(SETTLED);
      const after = await this.#check(call);
      const double = doubleOf(call.steps, now, after);
      if (double) await this.#giveUp(call, new Error(`Nothing was saved, because the app or somebody else filed the same paper at the same moment (key ${keyOf(double)}). Look at the log with get_log before you try again.`));
      call.freed = freedBy(call.steps, after);
      return tell(after);
    });
  }

  /** Takes back what a call wrote before something went wrong. */
  async #giveUp({ steps }: Call, error: Error): Promise<never> {
    const back: Step[] = [];
    try {
      await this.#takeBack(steps, back);
    } catch {
      const keys = steps.flatMap(namesOf);
      throw new Error(`${error.message} A part of this was written before that and couldn’t be taken back either. Use undo (${keys.at(-1)}) in a moment, and look at the log with get_log before you try again.`);
    }
    // Copies that nobody has asked for any more.
    for (const { file } of back) if (file && isAside(file.to)) await removeFile(this.root, file.to).catch(() => {});
    this.#calls.pop();
    throw error;
  }

  /** Takes back the last call that wrote something with this key, and everything else it did: all of it or nothing. `null` if there was none. */
  undo(key: string): Promise<{ before: Found; after: Found; steps: Step[] } | null> {
    return this.#inTurn(async () => {
      const index = this.#calls.findLastIndex(({ steps }) => steps.flatMap(namesOf).includes(key));
      const call = this.#calls[index];
      if (!call) return null;
      const before = await this.find(call.car);
      await this.#expectAsLeft(call, before);
      const steps: Step[] = [];
      await this.#takeBack(call.steps, steps).catch(async (error: unknown) => {
        await this.#takeBack(steps, call.steps).catch(() => {
          throw new Error(`${inWords(error).message} A part of it was taken back before that. Look at the log with get_log, and correct what is still wrong with the other tools.`);
        });
        throw inWords(error);
      });
      this.#calls.splice(index, 1);
      return { before, after: await this.#check({ car: call.car, steps }), steps };
    });
  }

  /** Taking back what somebody has gone on with since then would take that along. */
  async #expectAsLeft({ steps, freed = [] }: Call, { records }: Found): Promise<void> {
    const there = new Map(records.map((record) => [record.id, record]));
    for (const step of steps) if (step.after) catchUp(step, there.get(step.after.id));
    // A record it wrote twice counts with its last version.
    const left = new Map(steps.flatMap(({ before, after }) => (after ?? before ? [[(after ?? before)!.id, after]] as const : [])));
    if ([...left].some(([id, after]) => there.get(id)?.at !== after?.at)) throw new Error(CHANGED_SINCE);

    const papers = [...freed, ...steps.flatMap(({ before, after }) => (!before && after?.kind === 'paper' ? after.id : []))];
    const other = records.find((record) => !left.has(record.id) && namedBy(record).some((id) => papers.includes(id)));
    if (other) throw new Error(`Another entry has the same paper by now (key ${keyOf(other)}), so nothing was taken back. Take that one back first, or take the paper off it with change_entry (clear).`);
    for (const { file } of steps) if (file && !(await isThere(this.root, file.to))) throw new Error(isAside(file.to) ? THROWN_AWAY : CHANGED_SINCE);
  }

  /** Takes steps back, the last one first, and adds what that did to `done`. One by one, so that the rest can still be taken back if something goes wrong in between. */
  async #takeBack(steps: Step[], done: Step[]): Promise<void> {
    for (let step = steps.at(-1); step; step = steps.at(-1)) {
      const back = await opposite(this.root, step);
      steps.pop();
      done.push(back);
      if (back.after) this.#renew(back.after);
    }
  }

  /** What is taken back gets a new time. The call that wrote it has to know that one, or it couldn't be taken back as well. */
  #renew(record: Saved): void {
    const step = this.#calls.flatMap(({ steps }) => steps).findLast(({ after }) => after?.id === record.id);
    if (step) step.after = record;
  }

  /** Reads the folder again and makes sure that everything got there. */
  async #check({ car, steps }: Call): Promise<Found> {
    const now = await this.find(car);
    const there = new Map(now.records.map((record) => [record.id, record]));
    for (const { before, after, file } of steps) {
      const record = there.get((after ?? before)?.id ?? '');
      const isRight = after ? !!record && record.at >= after.at && (!file || (await isThere(this.root, file.to))) : !record;
      if (!isRight) throw new Error(`This was written to ${this.root}, but the folder doesn’t have it. Another program may be changing it at the moment. Look at the log with get_log before you try again.`);
    }
    return now;
  }

  #inTurn<T>(action: () => Promise<T>): Promise<T> {
    const turn = this.#busy.then(action);
    this.#busy = turn.catch(() => {});
    return turn;
  }
}

/** What `undo` takes for a step: the key of the record, or the name that its file had in the inbox. */
const namesOf = ({ before, after, file }: Step): string[] =>
  [(after ?? before) && keyOf((after ?? before)!), file?.from?.startsWith(`${INBOX}/`) && file.from.slice(INBOX.length + 1)].filter((name) => !!name) as string[];

/** The papers behind a record. */
const namedBy = (record: GloveboxRecord | null): readonly string[] => (record && 'papers' in record && record.papers) || [];

/** Whether a paper leaves the inbox or gets an entry with this. */
const isFiling = ({ before, after, file }: Step): boolean =>
  !!after && (!!file?.from?.startsWith(`${INBOX}/`) || namedBy(after).some((id) => !namedBy(before).includes(id)));

/** Papers that had an entry before these steps and have none after them. */
function freedBy(steps: readonly Step[], { records }: Everything): string[] {
  const filed = new Set(records.flatMap(namedBy));
  return steps.flatMap(({ before }) => namedBy(before)).filter((id) => !filed.has(id));
}

/** What somebody else made from the same file while this was written. Of two that do so at the same moment, at least one sees the other here. */
function doubleOf(steps: readonly Step[], before: Everything, after: Everything): GloveboxRecord | undefined {
  const hashes = new Map(only([...before.records, ...after.records], 'paper').map(({ id, hash }) => [id, hash]));
  const filesOf = (record: GloveboxRecord | null) => (record?.kind === 'paper' ? [record.hash] : namedBy(record).map((id) => hashes.get(id) ?? id));
  const mine = new Set(steps.flatMap((step) => step.after?.id ?? []));
  const files = steps.flatMap((step) => filesOf(step.after).filter((file) => !filesOf(step.before).includes(file)));
  const had = new Map(before.records.map((record) => [record.id, filesOf(record)]));
  // A paper of another connector doesn't count before it has an entry. That one gives it up by itself if it finds the file gone from the inbox.
  const others = after.records.filter((record) => !mine.has(record.id) && !(record.kind === 'paper' && record.by === 'claude'));
  return others.find((record) => filesOf(record).some((file) => files.includes(file) && !had.get(record.id)?.includes(file)));
}

/** The app reads a new paper whenever it gets to it. That is no reason not to take something back, and what it read stays. */
function catchUp(step: Step, there: GloveboxRecord | undefined): void {
  const { before, after } = step;
  if (there?.kind !== 'paper' || after?.kind !== 'paper') return;
  const { pages, turned, read, preview, open, with: first, at } = there;
  // It can also have found that a new file has several receipts in it, or that it is the second page of another one.
  const found = { pages, turned, read, preview, ...(!before && { open, with: first }) };
  if (!isSame({ ...after, ...found, at }, there)) return;
  step.after = there;
  if (before?.kind === 'paper') step.before = { ...before, ...found };
}

const CHANGED_SINCE = 'Something that this wrote was changed or deleted since then, by the owner or by another tool, so nothing was taken back. Look at the log with get_log, and correct what is still wrong with the other tools.';
const THROWN_AWAY = 'Nothing was taken back, because the app has put the file into the Recycle Bin by now. The owner can restore it there and put it into the inbox again.';
