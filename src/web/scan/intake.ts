import { openCopy, isZip } from '../../core/copy.ts';
import { dayOf } from '../../core/days.ts';
import { files as unpacker } from '../../core/files.ts';
import { readName } from '../../core/name.ts';
import { carNow, type CarNow } from '../../core/now.ts';
import { papers as part } from '../../core/papers.ts';
import { fileAnswered, fileSettled, type Filing, type Waiting } from '../../core/papers/file-paper.ts';
import type { Answers } from '../../core/papers/filing.ts';
import { aboutFor, carsOf, mattersIn, type Matter } from '../../core/papers/matters.ts';
import type { About } from '../../core/papers/paper.ts';
import type { WhichCar } from '../../core/papers/which-car.ts';
import { carId, carsIn, changed, newCar, only, paperPath, papersIn, type CarRecord, type GloveboxRecord, type Paper } from '../../core/records.ts';
import { isSame } from '../../core/versions.ts';
import { CantUnzip, unzip } from '../../core/zip.ts';
import { addCopy } from '../copies.ts';
import type { Say } from '../parts.tsx';
import { OutOfReach, type Shelf } from '../shelf.ts';
import { recallUnits } from '../units.ts';
import { recallDeclined, rememberDeclined } from './declined.ts';
import { fileItems, movePaper, saveFiling, takeApart, wakeUp, type Done } from './filer.ts';
import type { Arrived, Inbox } from './inbox.ts';
import { areHardToRead, readItem, readKept, type Item } from './item.ts';
import { joined, type Stack } from './joining.ts';
import { newsOf, textOf, type News, type Telling } from './news.ts';
import { CantOpen, openFile, type OpenFile, type WhyNot } from './open.ts';
import { CantRead, recognize } from './recognize.ts';
import { replacePaper } from './replacing.ts';

/** Reads and files whatever comes into the inbox, one after another, and keeps the questions that only the owner can answer. */

export interface IntakeState {
  /** What is being read right now, and how many there are. */
  reading: { name: string; number: number; of: number } | null;
  stuck: readonly Stuck[];
}

/** Something that has to stay in the inbox until its owner has said more. */
export interface Stuck {
  id: string;
  /** What they are called in the inbox. Several belong to one invoice. */
  names: readonly string[];
  /** When it came in, in milliseconds. */
  at: number;
  preview?: string | undefined;
  /** Another photo helps more than an answer. */
  isBlurred?: boolean;
  why:
    | { is: 'car'; which: WhichCar; matters: readonly Matter[] }
    /** `held` by another program. */
    | { is: 'shut'; why: WhyNot | 'held' }
    /** It looks more like a book. */
    | { is: 'long'; pages: number }
    /** What reads photos couldn't be loaded. */
    | { is: 'reader' }
    /** There is no room to keep it. */
    | { is: 'full' };
}

/** One file, or those of one invoice. */
interface Files {
  items: Item[];
  /** Everything in them. What names no car goes by the rest of it. */
  all: readonly Matter[];
}

/** What a question about a car is about. */
interface Asked extends Files {
  /** Ids of cars that it went to without an answer, until its owner took it back. */
  notFor?: readonly string[];
}

/** What of these files is filed in one go. */
interface Parts extends Files {
  matters: readonly Matter[];
  /** The car of each matter. */
  cars: readonly (CarNow | WhichCar)[];
}

/** A file of a question, as it was in the inbox. */
interface Waited {
  name: string;
  file: File | null;
  mark: string | undefined;
  hash: string | undefined;
  /** On whose page it came in. */
  car: string | undefined;
}

const LONGEST = 60;
const AGAIN = { after: 5000, times: 12 };
/** Milliseconds until a change of somebody else is looked at, because most of them come in a row. */
const CALM = 400;

/** What can be in a ZIP file or a folder and is worth a look. */
const USABLE = /\.(jpe?g|png|webp|hei[cf]|avif|gif|bmp|pdf|csv|tsv|txt|xlsx|eml|html?)$/i;
export const isUsable = (path: string): boolean => USABLE.test(path) && !path.split(/[\\/]/).some((part) => part.startsWith('.') || part === '__MACOSX');

export class Intake {
  readonly #shelf: Shelf;
  readonly #inbox: Inbox;
  readonly #demo: boolean;
  readonly #open: typeof openFile;
  readonly #recognize: typeof recognize;
  readonly #listeners = new Set<() => void>();
  #state: IntakeState = { reading: null, stuck: [] };
  #say: Say = () => {};
  #sayAlso: Say = () => {};

  /** What was looked at already, by its name in the inbox. */
  readonly #tried = new Map<string, string>();
  readonly #held = new Map<string, number>();
  /** On which car's page something came in. */
  readonly #inView = new Map<string, string>();
  readonly #despite = new Set<string>();
  /** What a better photo stands in for: the id of a question or of a paper. */
  readonly #instead = new Map<string, string>();
  /** Papers that somebody else has put into the log, once each of them had its try. */
  readonly #others = new Set<string>();
  /** Names of cars that the owner has taken back. */
  readonly #declined: Set<string>;
  /** What the questions about a car are about, by their id. */
  readonly #asked = new Map<string, Asked>();
  #count = 0;

  #isFirst = true;
  #running: Promise<void> | null = null;
  #isWanted = false;
  #putting = 0;
  #turn: Promise<unknown> = Promise.resolve();
  /** The records as they were when everything that waits was last looked at. */
  #seen: readonly GloveboxRecord[] | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor({ shelf, inbox, demo = false, open = openFile, read = recognize }: { shelf: Shelf; inbox: Inbox; demo?: boolean; open?: typeof openFile; read?: typeof recognize }) {
    this.#shelf = shelf;
    this.#inbox = inbox;
    this.#demo = demo;
    this.#open = open;
    this.#recognize = read;
    this.#declined = new Set(demo ? [] : recallDeclined());
  }

  readonly state = (): IntakeState => this.#state;

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  #change(changes: Partial<IntakeState>): void {
    this.#state = { ...this.#state, ...changes };
    for (const listener of this.#listeners) listener();
  }

  /** From now on everything that comes in is filed. `sayAlso` adds to the message that is there. Gives back how to stop. */
  start(say: Say, sayAlso: Say): () => void {
    this.#say = say;
    this.#sayAlso = sayAlso;
    const look = () => void this.look();
    const again = () => void this.again();
    const stops = [this.#inbox.onChange(look), this.#shelf.subscribe(() => this.#onRecords())];
    globalThis.addEventListener?.('online', again);
    // Only the page in view looks into the inbox.
    globalThis.document?.addEventListener('visibilitychange', look);
    this.#onRecords();
    look();
    return () => {
      for (const stop of stops) stop();
      globalThis.removeEventListener?.('online', again);
      globalThis.document?.removeEventListener('visibilitychange', look);
      clearTimeout(this.#timer);
    };
  }

  /** What was dropped, chosen or pasted. `car` is the one on whose page that was, `insteadOf` a question or a paper that a better photo stands in for. */
  async add(files: readonly File[], { car, insteadOf }: { car?: string | undefined; insteadOf?: string | undefined } = {}): Promise<void> {
    this.#putting += 1;
    try {
      for (const file of files) {
        const name = await this.#inbox.put(file);
        if (car) this.#inView.set(name, car);
        if (insteadOf) this.#instead.set(name, insteadOf);
      }
    } catch {
      this.#say('Not everything could be taken in. Is there still room on this device?');
    } finally {
      this.#putting -= 1;
    }
    await this.look();
  }

  /** A file that waits in the inbox, by its name. Null if it is gone. */
  file(name: string): Promise<File | null> {
    return this.#inbox.file(name);
  }

  /** Takes in what is new in the inbox, and is done when nothing is left to do. */
  async look(): Promise<void> {
    this.#isWanted = true;
    if (this.#putting === 0 && this.#shelf.state().records) await (this.#running ??= this.#run());
  }

  async #run(): Promise<void> {
    try {
      while (this.#isWanted) {
        this.#isWanted = false;
        await this.#inbox.alone(async () => {
          await this.#takeIn();
          await this.#readOthers();
        });
      }
    } catch (error) {
      // The next change in the inbox gives it another try.
      console.error(error);
    } finally {
      this.#running = null;
      this.#change({ reading: null });
    }
  }

  /** Gives everything another try that can go better this time. */
  async again(): Promise<void> {
    for (const { id, names, why } of this.#state.stuck) {
      if (why.is !== 'reader' && why.is !== 'full' && !(why.is === 'shut' && why.why === 'held')) continue;
      this.#unstick(id);
      for (const name of names) this.#tried.delete(name);
    }
    await this.look();
  }

  /** The owner wants a long file read all the same. */
  async despite(id: string): Promise<void> {
    for (const name of this.#namesOf(id)) {
      this.#despite.add(name);
      this.#tried.delete(name);
    }
    this.#unstick(id);
    await this.look();
  }

  async leaveOut(id: string): Promise<void> {
    const stuck = this.#state.stuck.find((one) => one.id === id);
    if (!stuck) return;
    const { names } = stuck;
    const undo = await this.#letGo(stuck);
    const isPart = this.#state.stuck.some((one) => one.names.some((name) => names.includes(name)));
    this.#say(isPart ? `That part of “${names[0]}” is left out.` : names.length === 1 ? `“${names[0]}” is left out.` : `${names.length} photos are left out.`, () => void this.#inTurn(undo));
  }

  /** Nobody has to answer this any more. Gives back how to ask it again. */
  async #letGo(stuck: Stuck): Promise<() => Promise<void>> {
    const part = this.#asked.get(stuck.id);
    const files = this.#filesOf(stuck, part);
    this.#unstick(stuck.id);
    const waited = await files;
    for (const name of stuck.names) if (!this.#isNeeded(name)) await this.#done(name);
    return async () => {
      if (!(await this.#askAgain(stuck, waited, part))) void this.add(waited.flatMap(({ file }) => file ?? []));
    };
  }

  /** Several receipts in one file can each have a question of their own. */
  readonly #isNeeded = (name: string): boolean => this.#state.stuck.some(({ names }) => names.includes(name));

  #filesOf({ names }: Stuck, part?: Asked): Promise<Waited[]> {
    const hashOf = (name: string) => part?.items.find((item) => item.name === name)?.fresh?.hash;
    return Promise.all(names.map(async (name) => ({ name, mark: this.#tried.get(name), hash: hashOf(name), car: this.#inView.get(name), file: await this.#inbox.file(name) })));
  }

  /** The same question once more, where it was, without reading its files again. False if one of them can't be put back. */
  async #askAgain(stuck: Stuck, files: readonly Waited[], part?: Asked): Promise<boolean> {
    const names = await this.#putBack(files);
    if (!names) return false;
    const mattersOf = ({ why }: Stuck) => (why.is === 'car' ? why.matters : []);
    // A part of it can have asked on its own since.
    for (const one of this.#state.stuck) if (mattersOf(one).some((matter) => mattersOf(stuck).includes(matter))) this.#unstick(one.id);
    if (part) this.#asked.set(stuck.id, { ...part, items: part.items.map((item) => ({ ...item, name: names[stuck.names.indexOf(item.name!)]! })) });
    const again = { ...stuck, names };
    this.#change({ stuck: [...this.#state.stuck, again].sort((one, other) => Number(one.id) - Number(other.id)) });
    this.#sayTo(names, textOf({ is: 'stuck', stuck: again }, this.#telling()));
    return true;
  }

  /** Puts files back into the inbox as something that was looked at already. Gives back what they are called now, or null if one of them is lost. */
  async #putBack(files: readonly Waited[]): Promise<string[] | null> {
    const names: string[] = [];
    const put: string[] = [];
    this.#putting += 1;
    try {
      for (const { name, file, mark, hash, car } of files) {
        const there = new Map((await this.#inbox.list()).map((one) => [one.name, markOf(one)]));
        // Another receipt in the same file may be waiting again already.
        const others = [...this.#asked.values()].flatMap(({ items }) => items.flatMap((item) => (hash && item.fresh?.hash === hash && item.name) || []));
        let here = mark && there.get(name) === mark ? name : others.find((other) => there.has(other) && there.get(other) === this.#tried.get(other));
        if (!here) {
          if (!file) throw new Error(`${name} is gone`);
          here = await this.#inbox.put(file);
          put.push(here);
          const arrived = (await this.#inbox.list()).find((one) => one.name === here);
          if (arrived) this.#tried.set(here, markOf(arrived));
          if (car) this.#inView.set(here, car);
        }
        names.push(here);
      }
      return names;
    } catch (error) {
      console.error(error);
      for (const name of put) await this.#done(name);
      return null;
    } finally {
      this.#putting -= 1;
      if (this.#isWanted) void this.look();
    }
  }

  /** The owner has said which car these are about. What names the same car goes there too. */
  isFor(ids: readonly string[], car: string): Promise<void> {
    return this.#round((round) => this.#fileAsked(ids, car, round));
  }

  /** It is about a car that isn't in the log yet, and the owner wants it there. */
  isForNew(stuck: string): Promise<void> {
    return this.#round(async (round) => {
      const { why } = this.#state.stuck.find((one) => one.id === stuck) ?? {};
      if (why?.is !== 'car' || !why.which.other) return;
      const id = carId(why.which.other);
      const known = this.#log().cars.find(({ car }) => car.id === id)?.car;
      await this.#fileAsked([stuck], (known ?? (await this.#addCar(why.which.other, round))).id, round);
    });
  }

  /** The owner has said more about something that waited on a paper. */
  settle(waiting: Waiting, answers: Answers): Promise<void> {
    return this.#round(async (round) => {
      const { about, cars } = this.#log();
      const now = cars.find(({ car }) => car.id === waiting.papers[0]?.car);
      if (!now) return;
      const { filing, undo } = await saveFiling(this.#shelf, fileAnswered(waiting, answers, now, new Date(), about), about, now.car);
      // “Look” leads to the paper, even if nothing about that has changed.
      const papers = filing.papers.length > 0 ? filing.papers : waiting.papers;
      this.#tell({ filing: { ...filing, papers }, undo }, now.car, waiting.papers[0]?.name, round);
    });
  }

  /** A paper went to the wrong car. What was made from it goes along. */
  move(paper: Paper, car: string): Promise<void> {
    return this.#round(async (round) => {
      const { cars } = this.#log();
      const [from, to] = [paper.car, car].map((id) => cars.find((now) => now.car.id === id));
      if (!from || !to || from === to) return;
      const moved = await movePaper(this.#shelf, paper, from, to).catch((error: unknown) => {
        console.error(error);
        this.#say(error instanceof OutOfReach ? 'Glovebox can’t get at your folder right now, so nothing was moved.' : 'There is no room for a copy, so nothing was moved.');
      });
      if (!moved) return;
      round.steps.push(moved.undo);
      round.news.push({ is: 'moved', car: to.car, papers: moved.papers });
    });
  }

  /** These photos aren't pages of one invoice after all. */
  takeApart(paper: Paper): Promise<void> {
    return this.#round(async (round) => {
      const { about, cars } = this.#log();
      const now = cars.find(({ car }) => car.id === paper.car);
      if (now) this.#tell(await takeApart(this.#shelf, paper, now.car, about), now.car, paper.name, round);
    });
  }

  async #takeIn(): Promise<void> {
    await this.#round(async (round) => {
      for (let number = 1; ; number += 1) {
        const all = await this.#inbox.list();
        this.#forgetGone(all);
        const left = all.filter((one) => this.#tried.get(one.name) !== markOf(one));
        const [next] = left;
        if (!next) return;
        this.#tried.set(next.name, markOf(next));
        this.#change({ reading: { name: next.name, number, of: number - 1 + left.length } });
        await this.#take(next, round);
      }
    }, true);
  }

  /** Claude puts only the file into the log. What is on it is read here, for the search, and so that nobody files it twice. */
  async #readOthers(): Promise<void> {
    this.#change({ reading: null });
    for (const { id } of this.#unread()) {
      // What somebody waits for comes first, and the rest has its turn after that.
      if (this.#isWanted) return;
      this.#others.add(id);
      const paper = this.#paper(id);
      const file = paper && (await this.#shelf.file(paper).catch(() => null));
      const opened = file && (await this.#open(new File([file], paperPath(paper)[1])).catch(() => null));
      if (!opened) continue;
      try {
        const read = opened.pages.length <= LONGEST ? await readKept(opened, this.#recognize) : null;
        const there = this.#paper(id);
        if (read && there && !there.read) await this.#shelf.save(changed<Paper>(there, read));
      } catch (error) {
        // Without what reads photos, the others wait too, until the connection is back.
        if (error instanceof CantRead) return void this.#others.delete(id);
        console.error(error);
      } finally {
        opened.close();
      }
    }
  }

  readonly #paper = (id: string): Paper | undefined => only(this.#shelf.state().records ?? [], 'paper').find((paper) => paper.id === id);

  readonly #unread = (): Paper[] => only(this.#shelf.state().records ?? [], 'paper').filter(({ id, read, by }) => !read && by === 'claude' && !this.#others.has(id));

  async #take(arrived: Arrived, round: Round): Promise<void> {
    const { name, at } = arrived;
    const stick = (why: Stuck['why']): void => void this.#stick({ names: [name], at, why }, round);
    /** A copy or a ZIP file can hold more than there is room for. */
    const orFull = (isTaken: Promise<boolean>) =>
      isTaken.catch((error: unknown) => {
        if (!(error instanceof CantOpen || error instanceof CantRead)) console.error(error);
        stick(error instanceof CantOpen ? { is: 'shut', why: error.why } : error instanceof CantRead ? { is: 'reader' } : { is: 'full' });
        return true;
      });
    const file = await this.#inbox.file(name);
    if (!file) return this.#hold(name, () => stick({ is: 'shut', why: 'held' }));
    this.#held.delete(name);
    let opened: OpenFile;
    try {
      opened = await this.#open(file);
    } catch (error) {
      if (!(error instanceof CantOpen)) console.error(error);
      // Anything else means that a part of Glovebox didn't load, for example offline.
      if (!(error instanceof CantOpen)) return stick({ is: 'reader' });
      if ((error.why === 'unknown' || error.why === 'too-large') && (await orFull(this.#unpack(file, name)))) return;
      return stick({ is: 'shut', why: error.why });
    }
    try {
      if (opened.type === 'text/plain' && (await orFull(this.#addCopy(file, name)))) return;
      if (opened.pages.length > LONGEST && !this.#despite.has(name)) return stick({ is: 'long', pages: opened.pages.length });
      const known = only(this.#shelf.state().records ?? [], 'paper').find(({ hash }) => hash === opened.hash);
      const item = await readItem(opened, arrived, this.#recognize, known);
      await this.#inTurn(() => this.#file(item, round));
    } catch (error) {
      if (!(error instanceof CantRead)) console.error(error);
      stick(error instanceof CantRead ? { is: 'reader' } : { is: 'shut', why: 'damaged' });
    } finally {
      opened.close();
    }
  }

  /** Another program may still be writing it. */
  #hold(name: string, giveUp: () => void): void {
    const times = (this.#held.get(name) ?? 0) + 1;
    this.#held.set(name, times);
    if (times > AGAIN.times) return giveUp();
    setTimeout(() => {
      this.#tried.delete(name);
      void this.look();
    }, AGAIN.after);
  }

  /** A ZIP file is a copy of Glovebox, or it has papers in it. */
  async #unpack(file: File, name: string): Promise<boolean> {
    if (!isZip(new Uint8Array(await file.slice(0, 4).arrayBuffer()))) return false;
    if (await this.#addCopy(file, name)) return true;
    // Documents of Word or Pages are ZIP files too, but the pictures in them aren’t papers.
    if (!/\.zip$/i.test(name)) return false;
    const files = await unzip(new Uint8Array(await file.arrayBuffer())).catch((error: unknown) => {
      throw new CantOpen(error instanceof CantUnzip ? error.why : 'damaged');
    });
    const inside = [...files].filter(([path]) => isUsable(path));
    for (const [path, content] of inside) {
      const put = await this.#inbox.put(new File([content], path.split('/').pop()!));
      const car = this.#inView.get(name);
      if (car) this.#inView.set(put, car);
    }
    if (inside.length > 0) await this.#done(name);
    return inside.length > 0;
  }

  async #addCopy(file: File, name: string): Promise<boolean> {
    // Without it nobody can tell whether the file is a copy, so it has to wait.
    await unpacker.load().catch((error: unknown) => Promise.reject(new CantRead('loading', error)));
    const copy = await openCopy(new Uint8Array(await file.arrayBuffer())).catch(() => null);
    if (!copy) return false;
    await addCopy({ shelf: this.#shelf, say: this.#say }, copy);
    await this.#done(name);
    return true;
  }

  async #file(item: Item, round: Round): Promise<void> {
    if ((await this.#replace(item, round)) || (await this.#isAsked(item, round))) return;
    const { about, cars } = this.#log();
    // Whoever adds a receipt once more that only waits there, like after an Undo, wants it in the log.
    const known = item.sheets ? [] : cars.filter(({ papers, waiting }) => papers.some((paper) => paper.hash === item.fresh?.hash && !waiting.includes(paper)));
    const asked = [...this.#asked].map(([stuck, { items }]): Stack => ({ stuck, items }));
    const stack = known.length === 0 ? joined(item, asked, cars, about) : null;
    if (stack?.stuck) this.#unstick(stack.stuck);
    const items = stack?.items ?? [item];
    const matters = stack?.matters ?? mattersIn(items, about, cars);
    const found = stack?.car ? matters.map(() => stack.car!) : await this.#carsFor({ items, all: matters }, round);
    // Whoever takes in the same receipt twice shouldn't be asked twice.
    const isDouble = known.length > 0 && (matters.length === 1 || found.every((one) => 'ask' in one));
    // Its owner may have moved it to another car since.
    const isAway = (one: CarNow | WhichCar) => known.length > 0 && !('ask' in one) && !known.some(({ car }) => car.id === one.car.id);
    await this.#fileParts({ items, all: matters, matters, cars: found.map((one) => (isDouble || isAway(one) ? known[0]! : one)) }, round, known);
  }

  /** The same file once more, while the first one waits for an answer. On the page of a car it brings the answer along. */
  async #isAsked(item: Item, round: Round): Promise<boolean> {
    const asked = this.#state.stuck.filter(({ id }) => this.#asked.get(id)?.items.some(({ fresh }) => !!fresh && fresh.hash === item.fresh?.hash));
    const { name } = item;
    if (asked.length === 0 || !name) return false;
    // It is the file of that question, which an Undo has just put back.
    if (asked.some(({ names }) => names.includes(name))) return true;
    const car = this.#inView.get(name);
    for (const stuck of asked) if (!car || !(await this.#fileStuck(stuck, round, car))) round.news.push({ is: 'stuck', stuck });
    await this.#done(name);
    return true;
  }

  /** For another photo of something. What waited for an answer just makes room for it, but a paper in the log has entries that go along. */
  async #replace(item: Item, round: Round): Promise<boolean> {
    const { name = '', fresh, at } = item;
    const instead = this.#instead.get(name);
    this.#instead.delete(name);
    const stuck = this.#state.stuck.find(({ id }) => id === instead);
    const undo = stuck && (await this.#letGo(stuck));
    const isHere = ({ hash }: Paper) => !!fresh && hash === fresh.hash;
    const isKnown = only(this.#shelf.state().records ?? [], 'paper').some(isHere);
    if (undo) round.steps.push(async () => {
      for (const { id, names } of this.#state.stuck.filter(({ id }) => this.#asked.get(id)?.items.includes(item))) {
        this.#unstick(id);
        await this.#done(name);
        // What it was joined with gets a question of its own again.
        for (const other of names) this.#tried.delete(other);
      }
      // With both of them there, the old one would go right back into the log.
      if (!isKnown) await this.#shelf.remove(...only(this.#shelf.state().records ?? [], 'paper').filter(isHere));
      await undo();
    });

    const { about, cars } = this.#log();
    const old = instead && this.#paper(instead);
    const now = old && cars.find(({ car }) => car.id === old.car);
    if (!old || !now || !fresh || item.sheets || old.hash === fresh.hash) return false;
    const done = await replacePaper(this.#shelf, old, item, now, about).catch((error: unknown) => void console.error(error));
    if (!done) this.#stick({ names: [name], at, preview: fresh.preview, why: { is: 'full' } }, round);
    else {
      this.#tell(done, now.car, name, round, [item]);
      if (!this.#shelf.state().forgetful) await this.#done(name);
    }
    return true;
  }

  /** The car of everything in these files. */
  async #carsFor({ items, all }: Files, round: Round): Promise<(CarNow | WhichCar)[]> {
    const inView = new Set(items.flatMap(({ name = '' }) => this.#inView.get(name) ?? []));
    const find = () => carsOf(all, this.#log().cars, { name: items.at(-1)?.fresh?.name, inView: inView.size === 1 ? [...inView][0] : undefined });
    let found = find();
    // Whoever starts with a stack of receipts doesn't have to set up the cars first.
    for (let name = this.#newIn(found); round.isStart && name; name = this.#newIn(found)) {
      await this.#addCar(name, round);
      found = find();
    }
    return found;
  }

  /** The full name of a car that isn't in the log. */
  #newIn(found: readonly (CarNow | WhichCar)[]): string | undefined {
    const names = found.flatMap((one) => ('ask' in one && one.other) || []);
    return names.find((name) => readName(name).year && readName(name).make && !this.#declined.has(name) && !this.#log().cars.some(({ car }) => car.id === carId(name)));
  }

  async #addCar(name: string, round: Round): Promise<CarRecord> {
    const car = newCar(name);
    await this.#shelf.save(car);
    round.news.push({ is: 'new-car', car });
    round.steps.push(async () => {
      this.#declined.add(name);
      if (!this.#demo) rememberDeclined([...this.#declined]);
      const { papers, entries } = carNow(car, this.#shelf.state().records ?? [], recallUnits());
      // Somebody may have written something down for it since.
      if (entries.length > 0) return;
      const files = await Promise.all(papers.map(async (paper) => ({ name: paper.name ?? 'Paper', file: await this.#shelf.file(paper) })));
      for (const { name, file } of files) if (file) await this.#inbox.put(new File([file], name));
      await this.#shelf.remove(car, ...papers);
    });
    return car;
  }

  /** `known` are cars that had the same file before. */
  async #fileParts({ items, all, matters, cars }: Parts, round: Round, known: readonly CarNow[] = []): Promise<void> {
    const files = items.flatMap(({ name }) => name ?? []);
    const whose = Map.groupBy(matters.map((matter, index) => ({ matter, car: cars[index]! })), ({ car }) => ('ask' in car ? JSON.stringify(car) : car.car.id));
    for (const its of whose.values()) {
      const { car } = its[0]!;
      const those = its.map(({ matter }) => matter);
      if ('ask' in car) this.#stickCar({ items, all }, those, car, round);
      else if (known.some((one) => one.car.id === car.car.id)) this.#tellOne({ is: 'known', car: car.car, papers: car.papers.filter(({ hash }) => hash === items[0]!.fresh?.hash) }, items, round);
      else {
        const { about } = this.#log();
        const done = await fileItems(this.#shelf, { items, isAll: those.length === all.length, matters: those, car: car.car, about }).catch((error: unknown) => void console.error(error));
        if (done) this.#tell(done, car.car, files[0], round, items);
        else if (!this.#state.stuck.some(({ names, why }) => why.is === 'full' && names[0] === files[0])) this.#stick({ names: files, at: items[0]!.at, preview: items[0]!.fresh?.preview, why: { is: 'full' } }, round);
      }
    }
    // As long as it isn't on the disk, the inbox has the only one.
    if (this.#shelf.state().forgetful) return;
    for (const name of files) if (!this.#isNeeded(name)) await this.#done(name);
  }

  async #fileAsked(ids: readonly string[], car: string, round: Round): Promise<void> {
    const asked = this.#state.stuck.filter(({ why }) => why.is === 'car');
    const names = new Set(asked.filter(({ id }) => ids.includes(id)).flatMap((one) => nameOnIt(one) ?? []));
    for (const one of asked) {
      const name = nameOnIt(one);
      if (ids.includes(one.id) || (name && names.has(name))) await this.#fileStuck(one, round, car);
    }
  }

  /** Without `car`, only if the log can tell it by now. */
  async #fileStuck(stuck: Stuck, round: Round, car?: string): Promise<boolean> {
    const { id, why } = stuck;
    const part = this.#asked.get(id);
    if (why.is !== 'car' || !part) return false;
    const given = this.#log().cars.find((now) => now.car.id === car);
    const known = given ? [] : await this.#carsFor(part, round);
    const found = why.matters.map((matter) => given ?? known[part.all.indexOf(matter)]!);
    if (found.every((one) => 'ask' in one)) {
      const which = found[0]!;
      // With another car in the log, the question can be a different one.
      if (!isSame(which, why.which) && found.every((one) => isSame(one, which))) this.#change({ stuck: this.#state.stuck.map((one) => (one.id === id ? { ...one, why: { ...why, which } } : one)) });
      return false;
    }
    const cars = [...new Set(found.flatMap((one) => ('ask' in one ? [] : one)))];
    if (!given && cars.some((now) => part.notFor?.includes(now.car.id))) return false;
    this.#unstick(id);
    // The first step is taken back last. What came in just now stays with its car, where it can be moved.
    if (given) round.steps.push(await this.#askingAgain(stuck, part, cars));
    else if (round.waited.has(id)) round.steps.push(await this.#askingAgain(stuck, { ...part, notFor: [...(part.notFor ?? []), ...cars.map((now) => now.car.id)] }, cars));
    await this.#fileParts({ ...part, matters: why.matters, cars: found }, round);
    return true;
  }

  /** `cars` may be the wrong ones. Gives back how to ask once more, which needs everything as it is now. */
  async #askingAgain(stuck: Stuck, part: Asked, cars: readonly CarNow[]): Promise<() => Promise<void>> {
    const files = await this.#filesOf(stuck, part);
    return async () => {
      const records = this.#shelf.state().records ?? [];
      const papers = only(records, 'paper')
        .filter(({ car, hash }) => cars.some((now) => now.car.id === car) && part.items.some(({ fresh }) => fresh?.hash === hash))
        .map((paper) => ({ paper, before: cars.flatMap((now) => now.papers).find(({ id }) => id === paper.id) }));
      const isUsed = ({ id }: Paper) => records.some((record) => record.kind !== 'car' && record.kind !== 'paper' && papersIn(record).includes(id));
      // Somebody has made something else of it since, or its file is lost. Then it stays where it is.
      if (papers.some(({ paper, before }) => !before && isUsed(paper)) || !(await this.#askAgain(stuck, files, part))) return;
      await this.#shelf.remove(...papers.flatMap(({ paper, before }) => (before ? [] : paper)));
      // With other receipts in the same file, its paper was there already, and must not ask about this one as well.
      await this.#shelf.save(...papers.flatMap(({ paper, before }) => (before ? changed<Paper>(paper, { open: before.open, kept: before.kept }) : [])));
    };
  }

  /** Files what waited and has its answer by now, because the log knows more than before. */
  async #reconsider(round: Round): Promise<void> {
    const before = this.#log();
    // An Undo can end with an entry that was written by hand.
    for (const { car } of before.cars) await wakeUp(this.#shelf, before.about, car);
    // What one of them brings into the log can be the answer to another.
    for (let known: unknown; known !== this.#shelf.state().records; ) {
      known = this.#shelf.state().records;
      for (const stuck of this.#state.stuck) await this.#fileStuck(stuck, round);
      const { about, cars } = this.#log();
      for (const now of cars) {
        for (const filing of now.waiting.length > 0 ? fileSettled(now.waiting, now, about, new Date()) : []) {
          const done = await saveFiling(this.#shelf, filing, about, now.car);
          round.steps.push(done.undo);
          round.bought += boughtIn(filing);
          for (const outcome of filing.outcomes) round.news.push({ is: 'settled', outcome, car: now.car, papers: filing.unfiled, file: filing.unfiled[0]?.name ?? '' });
        }
      }
    }
    this.#seen = this.#shelf.state().records;
  }

  /** Somebody else has changed the log: its owner by hand, Claude, or another device. */
  #onRecords(): void {
    const { records } = this.#shelf.state();
    if (!records || records === this.#seen) return;
    const isFirst = this.#seen === null;
    this.#seen = records;
    if (isFirst || this.#unread().length > 0) void this.look();
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#round(async () => {}, false, this.#sayAlso), CALM);
  }

  /** Without any paper there is nothing to look over, and what understands papers doesn't have to load. */
  async #isIdle(): Promise<boolean> {
    if (this.#state.stuck.length > 0 || this.#shelf.state().records?.some(({ kind }) => kind === 'paper')) return false;
    const all = await this.#inbox.list();
    if (all.length === 0) this.#forgetGone(all);
    return all.length === 0;
  }

  /** Everything that one action or one batch of files brings about. It gets one message and one Undo. */
  async #round(action: (round: Round) => Promise<void>, isLong = false, say = this.#say): Promise<void> {
    if (await this.#isIdle()) {
      if (isLong) this.#isFirst = false;
      return;
    }
    try {
      await part.load();
    } catch (error) {
      console.error(error);
      return say('Glovebox couldn’t load the part that reads papers. Check your connection and try again.');
    }
    const round: Round = { news: [], steps: [], bought: 0, isStart: this.#log().cars.length === 0, waited: new Set(this.#state.stuck.map(({ id }) => id)) };
    // Reading takes a while, and nobody should have to wait for it with an answer. Such an action takes its turns itself.
    if (isLong) await action(round);
    // Nobody has brought anything, so the message that is there stays.
    const isAside = isLong && round.news.length === 0;
    await this.#inTurn(async () => {
      if (!isLong) await action(round);
      await this.#reconsider(round);
    });
    // What was asked for one photo can be answered by the next.
    const news = round.news.filter((one) => one.is !== 'stuck' || this.#state.stuck.includes(one.stuck));
    // Whoever opens Glovebox doesn't need to hear once more what has been waiting since the last time.
    const isOld = isLong && this.#isFirst && !news.some(({ is }) => is === 'filing' || is === 'settled');
    if (isLong) this.#isFirst = false;
    const told = isOld ? null : newsOf(news, this.#telling(), round.bought);
    if (told) (isAside ? this.#sayAlso : say)(told.text, round.steps.length > 0 ? () => this.#takeBack(round, isLong) : undefined, told.see, round.bought === 0 && news.every(isAsked));
  }

  async #takeBack(round: Round, wereNew: boolean): Promise<void> {
    const { steps, news } = round;
    const isBack = await this.#inTurn(async () => {
      for (let undo = steps.at(-1); undo; undo = steps.at(-1)) {
        await undo();
        steps.pop();
      }
      return true;
    }).catch((error: unknown) => {
      console.error(error);
      return false;
    });
    this.#seen = this.#shelf.state().records;
    if (!isBack) return this.#say('Glovebox can’t get at your folder right now. When it is back, press “Undo” again.', () => this.#takeBack(round, wereNew));
    if (!wereNew) return;
    // Several photos can be the pages of one receipt.
    const kept = news.flatMap((one) => ('outcome' in one && one.outcome.is !== 'list' ? one.papers.filter((paper) => !paper.with) : []));
    if (kept.length > 0) this.#say(`Taken back. The ${kept.length === 1 ? 'receipt is' : 'receipts are'} still here.`, undefined, { demo: this.#demo, page: 'papers' });
  }

  #inTurn<T>(action: () => Promise<T>): Promise<T> {
    const done = this.#turn.then(action);
    this.#turn = done.catch(() => {});
    return done;
  }

  #log(): { about: About; cars: CarNow[] } {
    const records = this.#shelf.state().records ?? [];
    const about = aboutFor(records, recallUnits(), dayOf(new Date()), navigator.language);
    return { about, cars: carsIn(records).map((car) => carNow(car, records, about.units, about.today)) };
  }

  #telling(): Telling {
    return { units: recallUnits(), cars: carsIn(this.#shelf.state().records ?? []).map(({ name }) => name), demo: this.#demo };
  }

  #tell({ filing, undo }: Done, car: CarRecord, file = '', round: Round, items: readonly Item[] = []): void {
    round.steps.push(undo);
    round.bought += boughtIn(filing);
    // With another page of the same invoice, only the last word counts.
    const ids = new Set(items.flatMap(({ paper }) => paper?.id ?? []));
    round.news = round.news.filter((one) => !('papers' in one) || !one.papers.some(({ id }) => ids.has(id)));
    for (const outcome of filing.outcomes) this.#tellOne({ is: 'filing', outcome, car, papers: filing.papers, file }, items, round);
  }

  #tellOne(news: Exclude<News, { is: 'stuck' }>, items: readonly Item[], round: Round): void {
    round.news.push(news);
    this.#sayTo(items.flatMap(({ name }) => name ?? []), textOf(news, this.#telling()));
  }

  #sayTo(names: readonly string[], text: string): void {
    for (const name of names) void this.#inbox.say(name, text).catch(() => {});
  }

  #stick(stuck: Omit<Stuck, 'id'>, round: Round): string {
    this.#count += 1;
    const full: Stuck = { id: String(this.#count), ...stuck };
    this.#change({ stuck: [...this.#state.stuck, full] });
    round.news.push({ is: 'stuck', stuck: full });
    this.#sayTo(full.names, textOf({ is: 'stuck', stuck: full }, this.#telling()));
    return full.id;
  }

  #stickCar(part: Asked, matters: Matter[], which: WhichCar, round: Round): void {
    const [first] = part.items;
    const id = this.#stick({ names: part.items.flatMap(({ name }) => name ?? []), at: first!.at, preview: first!.fresh?.preview, isBlurred: areHardToRead(part.items), why: { is: 'car', which, matters } }, round);
    this.#asked.set(id, part);
  }

  #unstick(id: string): void {
    this.#asked.delete(id);
    this.#change({ stuck: this.#state.stuck.filter((one) => one.id !== id) });
  }

  readonly #namesOf = (id: string): readonly string[] => this.#state.stuck.find((one) => one.id === id)?.names ?? [];

  async #done(name: string): Promise<void> {
    // If it can't be removed now, the next start finds out that the log has it.
    await this.#inbox.done(name).catch(() => {});
    this.#inView.delete(name);
    this.#despite.delete(name);
    this.#instead.delete(name);
  }

  /** Somebody can also take a file out of the inbox by hand. */
  #forgetGone(all: readonly Arrived[]): void {
    const there = new Set(all.map(({ name }) => name));
    for (const name of this.#tried.keys()) if (!there.has(name)) this.#tried.delete(name);
    for (const { id, names } of this.#state.stuck) {
      if (names.every((name) => there.has(name))) continue;
      this.#unstick(id);
      // What is left of it gets a question of its own.
      for (const name of names) this.#tried.delete(name);
    }
  }
}

interface Round {
  news: News[];
  /** How to take each step back, in the order they were taken. */
  steps: (() => Promise<void>)[];
  /** How much of the shopping lists it ticked off. */
  bought: number;
  /** The log had no car before. */
  isStart: boolean;
  /** Ids of the questions that were there before. */
  waited: ReadonlySet<string>;
}

/** There is nothing else to tell about it. */
const isAsked = (news: News): boolean => news.is === 'stuck' || (news.is === 'filing' && news.outcome.is === 'asks');

const boughtIn = ({ entries }: Filing): number => only(entries, 'to-do').filter(({ buy, done }) => buy && done).length;

/** Another file can come in under the same name. */
const markOf = ({ at, size }: Arrived): string => `${at}:${size}`;

/** What tells its car apart from the others, if there is anything. */
function nameOnIt({ why }: Stuck): string | null {
  if (why.is !== 'car') return null;
  const vinEnd = why.matters.map((matter) => (matter.is === 'visit' && matter.visit.vinEnd?.sure ? matter.visit.vinEnd.value : null)).find((end) => end);
  return vinEnd ?? why.which.other ?? null;
}
