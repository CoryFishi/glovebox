import { isReal, merge, parseRecord, type GloveboxRecord } from '../core/records.ts';
import { readFolder, removeRecord, writeRecord, writeText } from './folder.ts';

export interface State {
  /** `null` until they are loaded. */
  records: GloveboxRecord[] | null;
  /** The browser doesn't keep them, for example in a private window or on a full disk. */
  forgetful: boolean;
  folder: Folder | null;
}

export interface Folder {
  name: string;
  /** Locked: the browser wants to be asked again before it lets the page in. */
  state: 'connected' | 'locked' | 'failed';
  reason?: string;
}

/** Holds the records and tells the page when they change. The demo needs no more than this. */
export class Shelf {
  #state: State = { records: null, forgetful: false, folder: null };
  readonly #listeners = new Set<() => void>();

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
}

/** Also keeps the records in this browser, and in a folder if there is one. */
export class BrowserShelf extends Shelf {
  #database: IDBDatabase | null = null;
  #folder: FileSystemDirectoryHandle | null = null;
  #busy: Promise<void> = Promise.resolve();
  /** Records that were removed here and may still have a file in the folder. */
  readonly #removed = new Set<string>();
  /** Counts what the visitor does, because it can happen while something is being read. */
  #edits = 0;

  /** Also picks up what another tab or Claude has added in the meantime. */
  async load(): Promise<void> {
    try {
      if (!this.#database) {
        this.#database = await openDatabase();
        for (const id of (await this.#setting<string[]>('removed')) ?? []) this.#removed.add(id);
      }
      this.#folder ??= (await this.#setting<FileSystemDirectoryHandle>('folder')) ?? null;
      let stored: unknown[];
      let edits: number;
      do {
        edits = this.#edits;
        stored = await finished<unknown[]>(this.#records('readonly').getAll());
      } while (edits !== this.#edits);
      this.change({ records: stored.map(parseRecord).filter((record) => record !== null), forgetful: false });
    } catch {
      this.change({ records: this.state().records ?? [], forgetful: true });
    }
    await this.#sync();
  }

  override async save(...records: GloveboxRecord[]): Promise<void> {
    this.#edits += 1;
    for (const { id } of records) this.#removed.delete(id);
    await super.save(...records);
    await this.#keep(records);
    await this.#sync();
    // Asks the browser not to throw the records away when it runs out of space.
    void navigator.storage?.persist?.();
  }

  override async remove(...records: GloveboxRecord[]): Promise<void> {
    this.#edits += 1;
    if (this.#folder) for (const { id } of records) this.#removed.add(id);
    await super.remove(...records);
    const store = this.#database && this.#records('readwrite');
    if (store) {
      for (const { id } of records) store.delete(id);
      await completed(store.transaction);
    }
    if (this.#folder) await this.#set('removed', [...this.#removed]);
    await this.#sync();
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
    this.#folder = folder;
    this.#removed.clear();
    await this.#set('removed', undefined);
    await this.#set('folder', folder ?? undefined);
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
      const tell = (state: Folder['state'], reason?: string) => {
        // The visitor may have chosen another folder by now, or none.
        if (folder === this.#folder) this.change({ folder: { name: folder.name, state, ...(reason && { reason }) } });
      };
      try {
        if ((await folder.queryPermission?.({ mode: 'readwrite' })) !== 'granted') return tell('locked');
        const found = (await readFolder(folder)).filter(isReal);
        // Reading can take a while. What was removed until now must not come back from its file.
        const gone = [...this.#removed];
        const theirs = new Map(found.filter(({ id }) => !this.#removed.has(id)).map((record) => [record.id, record]));
        const mine = new Map((this.state().records ?? []).map((record) => [record.id, record]));
        const all = merge([...mine.values()], [...theirs.values()]);
        const news = all.filter((record) => record.at !== mine.get(record.id)?.at);
        if (news.length > 0) {
          this.change({ records: all });
          await this.#keep(news);
        }
        for (const id of gone) await removeRecord(folder, id);
        for (const record of all) if (record.at !== theirs.get(record.id)?.at) await writeRecord(folder, record);
        if (gone.length > 0) {
          for (const id of gone) this.#removed.delete(id);
          await this.#set('removed', [...this.#removed]);
        }
        tell('connected');
      } catch (error) {
        tell('failed', String(error));
      }
    });
    return this.#busy;
  }

  #records(mode: IDBTransactionMode): IDBObjectStore {
    if (!this.#database) throw new Error('The database is not open.');
    return this.#database.transaction('records', mode).objectStore('records');
  }

  async #keep(records: GloveboxRecord[]): Promise<void> {
    try {
      const store = this.#records('readwrite');
      for (const record of records) store.put(record);
      await completed(store.transaction);
    } catch {
      this.change({ forgetful: true });
    }
  }

  async #setting<T>(name: string): Promise<T | undefined> {
    return this.#database ? finished<T | undefined>(this.#database.transaction('settings').objectStore('settings').get(name)) : undefined;
  }

  async #set(name: string, value: unknown): Promise<void> {
    if (!this.#database) return;
    const store = this.#database.transaction('settings', 'readwrite').objectStore('settings');
    if (value === undefined) store.delete(name);
    else store.put(value, name);
    await completed(store.transaction);
  }
}

function openDatabase(): Promise<IDBDatabase> {
  const opening = indexedDB.open('glovebox', 1);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('records', { keyPath: 'id' });
    opening.result.createObjectStore('settings');
  };
  return finished(opening);
}

const finished = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const completed = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
