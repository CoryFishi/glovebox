import { filePath, isReal, merge, paperPath, parseRecord, type GloveboxRecord, type Paper } from '../core/records.ts';
import { isSame, onTop, together } from '../core/versions.ts';
import { isGone, readFile, readFolder, removeRecord, writeFile, writeRecord, writeText, type Contents } from './folder.ts';
import { papersHere } from './paper-files.ts';
import { Pending } from './pending.ts';
import { completed, finished, openDatabase } from './storage.ts';

export interface State {
  /** `null` until they are loaded. */
  records: GloveboxRecord[] | null;
  /** Something isn't kept and would be gone with the page, for example in a private window or on a full disk. */
  forgetful: boolean;
  folder: Folder | null;
}

export interface Folder {
  name: string;
  /** All of it, in the desktop app. Browsers don't tell. */
  path?: string;
  /** Locked: the browser wants to be asked again before it lets the page in. */
  state: 'connected' | 'locked' | 'failed';
  reason?: string;
  /** Files of Glovebox that can't be read, such as '2008-pontiac-torrent/plan.json'. What is changed here doesn't get into them. */
  unreadable?: string[];
}

/** An original is only in the folder, and nobody can get at that right now. */
export class OutOfReach extends Error {
  constructor(cause: unknown) {
    super('An original is only in your folder, and Glovebox can’t get at it right now. Connect the folder again first.', { cause });
  }
}

/** Holds the records and tells the page when they change. The demo needs no more than this. */
export class Shelf {
  #state: State = { records: null, forgetful: false, folder: null };
  readonly #listeners = new Set<() => void>();
  readonly #files = new Map<string, Blob>();

  readonly state = (): State => this.#state;

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  protected change(changes: Partial<State>): void {
    this.#state = { ...this.#state, ...changes };
    for (const listener of this.#listeners) listener();
  }

  /** Adds records. One with a known id takes the place of the old one. */
  async save(...records: GloveboxRecord[]): Promise<void> {
    const ids = new Set(records.map(({ id }) => id));
    this.change({ records: [...(this.#state.records ?? []).filter(({ id }) => !ids.has(id)), ...records] });
  }

  async remove(...records: GloveboxRecord[]): Promise<void> {
    const ids = new Set(records.map(({ id }) => id));
    this.change({ records: (this.#state.records ?? []).filter(({ id }) => !ids.has(id)) });
  }

  /** The file of a paper, or `null` if it is gone. Throws `OutOfReach` as long as nobody can tell. */
  async file(paper: Paper): Promise<Blob | null> {
    return this.#files.get(paper.id) ?? null;
  }

  /** Keeps the file of a new paper, before its record. `false` if another paper came in at the same second. */
  async keepFile(paper: Paper, file: Blob): Promise<boolean> {
    if (this.#files.has(paper.id)) return false;
    this.#files.set(paper.id, file);
    return true;
  }

  /** Leaves what hasn't changed as it was, so that the page has nothing to redraw. */
  protected keepSame(records: GloveboxRecord[]): GloveboxRecord[] {
    const before = this.#state.records ?? [];
    const known = new Map(before.map((record) => [record.id, record]));
    const after = records.map((record) => {
      const old = known.get(record.id);
      return old && JSON.stringify(old) === JSON.stringify(record) ? old : record;
    });
    return after.length === before.length && after.every((record) => known.get(record.id) === record) ? before : after;
  }
}

/** What this browser knows about the folder. */
interface Notes {
  /** Records that were removed here and may still have a file there. */
  removed: Set<string>;
  /** From when each record was that the folder held after the last sync. */
  held: Map<string, string>;
  /** Records that were changed here since then, as the folder has them. */
  before: Map<string, GloveboxRecord>;
}

const nothing = (): Notes => ({ removed: new Set(), held: new Map(), before: new Map() });

/** Also keeps the records in this browser, and in a folder if there is one. */
export class BrowserShelf extends Shelf {
  #database: IDBDatabase | null = null;
  #folder: FileSystemDirectoryHandle | null = null;
  #busy: Promise<void> = Promise.resolve();
  readonly #pending = new Pending();
  #notes = nothing();

  /** Also picks up what another tab or Claude has added in the meantime. */
  async load(): Promise<void> {
    await this.#keep();
    this.#folder ??= (await this.#savedFolder().catch(() => undefined)) ?? null;
    await this.#sync();
    await this.#tidy().catch(() => {});
  }

  /** Lets go of the files whose papers are gone. A paper that only a newer Glovebox can read is still there, and so is one that a full disk doesn't take. */
  async #tidy(): Promise<void> {
    if (!this.#database) return;
    const stored = await finished(this.#database.transaction('records').objectStore('records').getAllKeys());
    const shown = this.state().records ?? [];
    await papersHere.tidy(new Set([...stored.map(String), ...shown.map(({ id }) => id)]));
  }

  override async file(paper: Paper): Promise<Blob | null> {
    const asked = papersHere.file(paper.id);
    if (await asked.catch(() => null)) return asked;
    // This browser may have no room for all of them. A page that was just opened asks before it has got to the folder.
    const folder = this.#folder ?? (await this.#savedFolder().catch(() => undefined));
    if (!folder) return asked;
    try {
      if ((await folder.queryPermission?.({ mode: 'readwrite' })) !== 'granted') throw new Error('The folder is locked.');
      return await readFile(folder, paperPath(paper));
    } catch (error) {
      throw new OutOfReach(error);
    }
  }

  override keepFile(paper: Paper, file: Blob): Promise<boolean> {
    return papersHere.add(paper.id, file);
  }

  override async save(...records: GloveboxRecord[]): Promise<void> {
    this.#pending.save(records, this.state().records ?? []);
    await super.save(...records);
    await this.#keep();
    await this.#sync();
    // Asks the browser not to throw the records away when it runs out of space.
    void navigator.storage?.persist?.();
  }

  override async remove(...records: GloveboxRecord[]): Promise<void> {
    this.#pending.remove(records);
    await super.remove(...records);
    await this.#keep();
    await this.#sync();
  }

  /**
   * Stores what is waiting, and shows everything that is stored. `there` is what
   * the folder has by now, and `gone` what it doesn't have any more. It all goes
   * in at once, so neither a second tab nor a closed page can leave half of it.
   */
  async #keep(there: Iterable<GloveboxRecord> = [], gone: string[] = []): Promise<void> {
    const waiting = this.#pending.list();
    try {
      const transaction = await this.#begin('readwrite');
      const store = transaction.objectStore('records');
      const settings = transaction.objectStore('settings');
      const { stored, notes } = await readAll(transaction);
      const refused = new Set<string>();

      for (const [id, change] of waiting) {
        const known = stored.get(id);
        if (!change) {
          store.delete(id);
          stored.delete(id);
          notes.before.delete(id);
          if (this.#folder) notes.removed.add(id);
        } else if (known === null) {
          // A newer version of this page may have stored it, and this one can't read it.
          refused.add(id);
        } else {
          const next = known ? onTop(known, change) : change.after;
          store.put(next);
          stored.set(id, next);
          notes.removed.delete(id);
          // One that comes back must not look as if somebody had deleted it in the folder. On a full disk it never left here.
          if (!known || known.at === next.at) notes.held.delete(id);
          else if (notes.held.get(id) === known.at) notes.before.set(id, known);
        }
      }
      for (const id of gone) {
        notes.removed.delete(id);
        notes.held.delete(id);
      }
      for (const record of there) {
        const here = stored.get(record.id);
        notes.held.set(record.id, record.at);
        if (here && here.at !== record.at) notes.before.set(record.id, record);
        else notes.before.delete(record.id);
      }
      settings.put([...notes.removed], 'removed');
      settings.put(notes.held, 'held');
      settings.put(notes.before, 'before');
      await completed(transaction);

      this.#notes = notes;
      for (const [id, change] of waiting) if (!refused.has(id)) this.#pending.done(id, change);
      this.change({ records: this.#with(stored), forgetful: refused.size > 0 });
    } catch {
      // Nothing can be written to a full disk, but what is on it can still be read.
      const found = await this.#begin('readonly').then(readAll).catch(() => null);
      if (found) this.#notes = found.notes;
      this.change({ records: found ? this.#with(found.stored) : (this.state().records ?? []), forgetful: true });
    }
  }

  async #begin(mode: IDBTransactionMode): Promise<IDBTransaction> {
    // Phones close it behind a page that is out of sight for long.
    this.#database ??= await openDatabase('glovebox', makeStores, () => (this.#database = null));
    return this.#database.transaction(['records', 'settings'], mode);
  }

  /** What is stored, with what is still waiting for that. */
  #with(stored: Stored['stored']): GloveboxRecord[] {
    return this.keepSame(this.#pending.on([...stored.values()].filter((record) => record !== null)));
  }

  /** Has to be called from a click. */
  async chooseFolder(): Promise<void> {
    const chosen = await window.showDirectoryPicker?.({ id: 'glovebox', mode: 'readwrite' }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return undefined;
      throw error;
    });
    if (!chosen) return;
    await this.#use(chosen);
    await this.#sync();
  }

  /** Browsers ask again after a restart. Has to be called from a click. */
  async unlockFolder(): Promise<void> {
    await this.#folder?.requestPermission?.({ mode: 'readwrite' });
    await this.#sync();
  }

  async forgetFolder(): Promise<void> {
    await this.#use(null);
    this.change({ folder: null });
  }

  async #use(folder: FileSystemDirectoryHandle | null): Promise<void> {
    // The same one again, for example after it was unplugged. What still has to be removed in there counts on.
    const again = folder !== null && (await this.#folder?.isSameEntry(folder)) === true;
    this.#folder = folder;
    if (!again) this.#notes = nothing();
    if (!this.#database) return;
    const store = this.#database.transaction('settings', 'readwrite').objectStore('settings');
    if (folder) store.put(folder, 'folder');
    else store.delete('folder');
    if (!again) for (const name of Object.keys(this.#notes)) store.delete(name);
    await completed(store.transaction);
  }

  /** Puts a file next to the cars, such as the connector for Claude. */
  async putFile(name: string, text: string): Promise<void> {
    if (this.#folder) await writeText(this.#folder, name, text);
  }

  /** Brings browser and folder to the same state, one run at a time. */
  #sync(): Promise<void> {
    this.#busy = this.#busy.then(async () => {
      const folder = this.#folder;
      if (!folder) return;
      const tell = (state: Folder['state'], more?: Pick<Folder, 'reason' | 'unreadable'>) => {
        // The visitor may have chosen another folder by now, or none.
        if (folder === this.#folder) this.change({ folder: { name: folder.name, state, ...more } });
      };
      try {
        if ((await folder.queryPermission?.({ mode: 'readwrite' })) !== 'granted') return tell('locked');
        const found = await readFolder(folder);
        // Reading can take a while. What happened here or in another tab until now counts too.
        await this.#keep();
        const theirs = new Map(merge([], found.records.filter(isReal)).map((record) => [record.id, record]));
        const deleted = await this.#deletedIn(folder, theirs);
        if (deleted.length > 0) {
          this.#pending.remove(deleted);
          await super.remove(...deleted);
          await this.#keep([], deleted.map(({ id }) => id));
        }

        const gone = [...this.#notes.removed, ...this.#pending.list().flatMap(([id, change]) => (change ? [] : id))];
        for (const id of gone) theirs.delete(id);
        const mine = new Map((this.state().records ?? []).map((record) => [record.id, record]));
        const all = new Map(mine);
        for (const [id, record] of theirs) all.set(id, this.#either(mine.get(id), record));
        const news = [...all.values()].filter((record) => record.at !== mine.get(record.id)?.at);
        if (news.length > 0) {
          this.#pending.save(news, [...mine.values()]);
          await super.save(...news);
          await this.#keep(theirs.values());
        }

        await this.#removeIn(folder, gone, found);
        const mended = new Set<string>();
        for (const record of all.values()) {
          const file = filePath(record).join('/');
          if (record.at === theirs.get(record.id)?.at || found.locked.includes(file)) continue;
          await writeRecord(folder, record);
          theirs.set(record.id, record);
          mended.add(file);
        }
        await this.#keep(theirs.values(), gone);
        await this.#syncFiles(folder, all.values(), found.others);
        const unreadable = [...found.locked, ...found.broken.filter((file) => !mended.has(file))];
        tell('connected', unreadable.length > 0 ? { unreadable } : undefined);
      } catch (error) {
        tell('failed', { reason: String(error) });
      }
    });
    return this.#busy;
  }

  async #removeIn(folder: FileSystemDirectoryHandle, ids: string[], { files, records }: Contents): Promise<void> {
    const papers = new Map(records.filter((record) => record.kind === 'paper').map((paper) => [paper.id, paper]));
    for (const id of ids) {
      const paper = papers.get(id);
      const file = paper && (await readFile(folder, paperPath(paper)));
      // The file goes with it if this browser can bring it back. Without room for it here, it stays.
      const isSafe = !file || (await papersHere.add(id, file).then(() => true, () => false));
      await removeRecord(folder, id, [...(files.get(id) ?? []), ...(paper && isSafe ? [paperPath(paper).join('/')] : [])]);
    }
  }

  /** Brings the files of the papers to both places. Not for the record of a paper alone, because Claude keeps the file first. */
  async #syncFiles(folder: FileSystemDirectoryHandle, records: Iterable<GloveboxRecord>, there: ReadonlySet<string>): Promise<void> {
    const papers = [...records].filter((record) => record.kind === 'paper');
    if (papers.length === 0) return;
    const here = await papersHere.ids().catch(() => null);
    for (const paper of papers) {
      const path = paperPath(paper);
      if (there.has(path.join('/'))) {
        const file = here && !here.has(paper.id) && (await readFile(folder, path).catch(() => null));
        // Without room for it in this browser, it is read from the folder.
        if (file) await papersHere.add(paper.id, file).catch(() => {});
      } else if (here?.has(paper.id)) {
        const file = await papersHere.file(paper.id);
        if (file) await writeFile(folder, path, file);
      }
    }
  }

  /** What a record has to be in both places. */
  #either(mine: GloveboxRecord | undefined, theirs: GloveboxRecord): GloveboxRecord {
    if (!mine || isSame(mine, theirs)) return theirs;
    const before = this.#notes.before.get(theirs.id);
    if (before) return onTop(theirs, { before, after: mine });
    if (!this.#notes.held.has(theirs.id)) return together(mine, theirs);
    return theirs.at > mine.at ? theirs : mine;
  }

  /**
   * Entries that somebody else deleted in the folder, such as Claude. What was changed here since then stays. Nobody
   * deletes the car itself there, so a folder without it has lost its files, and gets them all back.
   */
  async #deletedIn(folder: FileSystemDirectoryHandle, theirs: Map<string, GloveboxRecord>): Promise<GloveboxRecord[]> {
    // On a full disk the notes don't know that one was deleted here and has come back.
    const changed = new Map(this.#pending.list());
    const missing = (this.state().records ?? []).filter(
      (record) => 'car' in record && theirs.has(record.car) && !theirs.has(record.id) && !changed.has(record.id) && this.#notes.held.get(record.id) === record.at,
    );
    const gone = await Promise.all(missing.map(({ id }) => isGone(folder, id)));
    const still = new Set(this.state().records);
    return missing.filter((record, index) => gone[index] && still.has(record));
  }

  async #savedFolder(): Promise<FileSystemDirectoryHandle | undefined> {
    return this.#database ? finished(this.#database.transaction('settings').objectStore('settings').get('folder')) : undefined;
  }
}

interface Stored {
  /** By their ids. `null` stands for one that this version can't read. */
  stored: Map<string, GloveboxRecord | null>;
  notes: Notes;
}

async function readAll(transaction: IDBTransaction): Promise<Stored> {
  const settings = transaction.objectStore('settings');
  const [all, removed, held, before] = await Promise.all([
    finished<{ id: string }[]>(transaction.objectStore('records').getAll()),
    finished<string[] | undefined>(settings.get('removed')),
    finished<Notes['held'] | undefined>(settings.get('held')),
    finished<Notes['before'] | undefined>(settings.get('before')),
  ]);
  return { stored: new Map(all.map((record) => [record.id, parseRecord(record)])), notes: { removed: new Set(removed), held: new Map(held), before: new Map(before) } };
}

function makeStores(database: IDBDatabase): void {
  database.createObjectStore('records', { keyPath: 'id' });
  database.createObjectStore('settings');
}
