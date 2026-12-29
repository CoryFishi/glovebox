import { freeName, type Arrived } from './scan/inbox.ts';
import { completed, finished, openDatabase } from './storage.ts';

/** The bytes and not a `Blob`, because Safari has lost those. */
interface Kept {
  id: string;
  type: string;
  bytes: ArrayBuffer;
}

interface Waiting extends Arrived {
  type: string;
}

const DAY = 86_400_000;

/**
 * The files of papers in this browser, and those that aren't filed yet. They have a database of their own, because the
 * records are read all at once and again and again.
 */
class PaperFiles {
  #database: IDBDatabase | null = null;

  async file(id: string): Promise<Blob | null> {
    const kept = await finished<Kept | undefined>((await this.#begin(['files'])).objectStore('files').get(id));
    return kept ? new Blob([kept.bytes], { type: kept.type }) : null;
  }

  /** `false` if there is one already. */
  async add(id: string, file: Blob): Promise<boolean> {
    const kept: Kept = { id, type: file.type, bytes: await file.arrayBuffer() };
    const transaction = await this.#begin(['files'], 'readwrite');
    const files = transaction.objectStore('files');
    if ((await finished(files.getKey(id))) !== undefined) return false;
    files.add(kept);
    await completed(transaction);
    return true;
  }

  async ids(): Promise<Set<IDBValidKey>> {
    return new Set(await finished((await this.#begin(['files'])).objectStore('files').getAllKeys()));
  }

  /** The files of deleted papers stay for a day, in case the owner takes it back. */
  async tidy(papers: ReadonlySet<string>): Promise<void> {
    const transaction = await this.#begin(['files', 'loose'], 'readwrite');
    const [files, loose] = [transaction.objectStore('files'), transaction.objectStore('loose')];
    const [ids, marked, times] = await Promise.all([finished(files.getAllKeys()), finished(loose.getAllKeys()), finished<number[]>(loose.getAll())]);
    const since = new Map(marked.map((id, index) => [id, times[index]!]));
    for (const id of ids) {
      if (papers.has(String(id))) loose.delete(id);
      else if (Date.now() - (since.get(id) ?? Infinity) > DAY) {
        files.delete(id);
        loose.delete(id);
      }
    }
    await completed(transaction);
    const news = ids.filter((id) => !papers.has(String(id)) && !since.has(id));
    if (news.length === 0) return;
    // On its own, because a full disk refuses all of a transaction that writes something.
    const marking = await this.#begin(['loose'], 'readwrite');
    for (const id of news) marking.objectStore('loose').put(Date.now(), id);
    await completed(marking);
  }

  async waiting(): Promise<Arrived[]> {
    const all = await finished<Waiting[]>((await this.#begin(['inbox'])).objectStore('inbox').getAll());
    return all.map(({ name, at, size }) => ({ name, at, size })).sort((a, b) => a.at - b.at);
  }

  async waitingFile(name: string): Promise<File | null> {
    const transaction = await this.#begin(['inbox', 'bytes']);
    const [found, bytes] = await Promise.all([
      finished<Waiting | undefined>(transaction.objectStore('inbox').get(name)),
      finished<ArrayBuffer | undefined>(transaction.objectStore('bytes').get(name)),
    ]);
    return found && bytes ? new File([bytes], found.name, { type: found.type }) : null;
  }

  /** Gives back the name it got, which is none of those that are taken. */
  async addWaiting(file: File, taken: readonly string[]): Promise<string> {
    const bytes = await file.arrayBuffer();
    const transaction = await this.#begin(['inbox', 'bytes'], 'readwrite');
    const inbox = transaction.objectStore('inbox');
    const name = freeName(file.name, [...taken, ...(await finished(inbox.getAllKeys())).map(String)]);
    inbox.add({ name, type: file.type, size: file.size, at: Date.now() } satisfies Waiting);
    transaction.objectStore('bytes').add(bytes, name);
    await completed(transaction);
    return name;
  }

  async removeWaiting(name: string): Promise<void> {
    const transaction = await this.#begin(['inbox', 'bytes'], 'readwrite');
    transaction.objectStore('inbox').delete(name);
    transaction.objectStore('bytes').delete(name);
    await completed(transaction);
  }

  async #begin(stores: string[], mode?: IDBTransactionMode): Promise<IDBTransaction> {
    this.#database ??= await openDatabase('glovebox-papers', makeStores, () => (this.#database = null));
    return this.#database.transaction(stores, mode);
  }
}

/** Whatever is listed lies apart from the bytes, or every list would load all of them. */
function makeStores(database: IDBDatabase): void {
  database.createObjectStore('files', { keyPath: 'id' });
  /** Since when no record belongs to a file, by its id. */
  database.createObjectStore('loose');
  database.createObjectStore('inbox', { keyPath: 'name' });
  /** What belongs to `inbox`, by its name. */
  database.createObjectStore('bytes');
}

export const papersHere = new PaperFiles();
