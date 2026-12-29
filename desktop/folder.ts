import { watch, type FSWatcher } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, rmdir, stat } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { besides, filePath, INBOX, isCarFolder, isInbox, paperPath, parseRecord, recordId, REMOVED, type GloveboxRecord, type Paper } from '../src/core/records.ts';
import { isSame, onTop, together, type Change } from '../src/core/versions.ts';
import { createFile, isTaken, noneIfGone, patiently, readFolder, readJson, replaceFile, type Contents } from '../src/mcp/folder.ts';
import { addTo } from './inbox.ts';

/** What in the folder has changed. */
export type Where = 'records' | 'inbox';

const DAY = 86_400_000;

/** The folder with everything Glovebox remembers: one folder per car, one file per record, and the file of a paper next to its record. */
export class RecordFolder {
  /** Not in Documents, because OneDrive would upload it from there. */
  readonly #usual: string;
  readonly #settings: string;
  readonly #tell: (where: Where) => void;
  #path: string;
  #watcher: FSWatcher | null = null;
  readonly #timers = new Map<Where, NodeJS.Timeout>();
  #busy: Promise<unknown> = Promise.resolve();

  /** `tell` is called when something in the folder has changed, no matter who did it. */
  static async open(data: string, tell: (where: Where) => void): Promise<RecordFolder> {
    const settings = join(data, 'settings.json');
    const chosen: unknown = await readFile(settings, 'utf8').then((text) => JSON.parse(text)?.folder).catch(() => null);
    return new RecordFolder(settings, join(data, 'Cars'), typeof chosen === 'string' ? chosen : null, tell);
  }

  private constructor(settings: string, usual: string, chosen: string | null, tell: (where: Where) => void) {
    this.#settings = settings;
    this.#usual = usual;
    this.#path = chosen ?? usual;
    this.#tell = tell;
  }

  get path(): string {
    return this.#path;
  }

  load(): Promise<Contents> {
    return this.inTurn(async () => {
      // A chosen folder that is gone was moved or unplugged. An empty one in its place would look as if everything was lost.
      if (this.#path === this.#usual) await mkdir(this.#path, { recursive: true });
      // First, so that nothing slips through while the files are being read.
      this.#watch();
      try {
        return await readFolder(this.#path);
      } catch (error) {
        // Whatever is in this place the next time has to be watched anew.
        this.close();
        throw error;
      }
    });
  }

  /**
   * Puts changes on top of what is in the files by now, because Claude can have
   * written something in the meantime. Gives back the ids of what it had to leave
   * out: nobody writes over a file that can't be read.
   */
  save(changes: Change[]): Promise<string[]> {
    return this.inTurn(async () => {
      const refused: string[] = [];
      let failure: unknown;
      for (const change of changes) {
        try {
          if (!(await this.#put(change))) refused.push(change.after.id);
        } catch (error) {
          // The others still get their turn. All of them come again, and what is in its file by then stays as it is.
          failure ??= error;
        }
      }
      if (failure) throw failure;
      return refused;
    });
  }

  async #put({ before, after }: Change): Promise<boolean> {
    const path = join(this.#path, ...filePath(after));
    const content = await readJson(path);
    const there = parseRecord(content);
    if (content !== undefined && !there) return false;
    if (there && !before && isAnother(there, after)) {
      const at = new Date(Date.parse(after.at) + 1000);
      return this.#put({ before, after: { ...after, id: recordId(after.car, after.kind, at), at: at.toISOString() } });
    }
    if (after.kind === 'paper') await this.#bringBack(after);
    // Claude can have written one at this very moment.
    if (!there) return (await isCreated(path, textOf(after))) || this.#put({ before, after });
    const next = onTop(there, { before, after });
    if (!isSame(there, next)) await replaceFile(path, textOf(next));
    return true;
  }

  /** Removes every file they are in, and a car's folder once it is empty. Other files in there are left alone. */
  remove(ids: string[]): Promise<void> {
    return this.inTurn(async () => {
      const { files, records } = await readFolder(this.#path);
      const papers = new Map(records.filter((record) => record.kind === 'paper').map((paper) => [paper.id, paper]));
      for (const id of ids) {
        const paper = papers.get(id);
        for (const file of new Set([filePath({ id }).join('/'), ...(files.get(id) ?? [])])) {
          // First, because only the record tells what kind of file it is.
          if (paper) await this.#putAside(besides(file, paper.type));
          await patiently(() => rm(join(this.#path, file), { force: true }));
          await rmdir(join(this.#path, dirname(file))).catch(() => {});
        }
      }
    });
  }

  /** Where the file of a paper is. */
  pathOf(paper: Paper): string {
    return join(this.#path, ...paperPath(paper));
  }

  /** The file of a paper, or `null` if it isn't there. */
  file(paper: Paper): Promise<Uint8Array | null> {
    return readFile(this.pathOf(paper)).catch(nullIfGone);
  }

  /**
   * Keeps the file of a new paper. Its record comes after that, so there is never one without a file. `false` if another
   * paper came in at the same second, for example through Claude, even if it was deleted and can only come back. A paper
   * that has lost its file gets it again.
   */
  keep(paper: Paper, content: Uint8Array): Promise<boolean> {
    return this.inTurn(async () => {
      const [folder, record] = filePath(paper);
      if (!isCarFolder(folder) || !/^\d{8}T\d{6}Z-paper\.json$/.test(record) || `${paper.id}.json` !== `${folder}/${record}`) throw new Error('A paper was expected.');
      const places = [folder, join(REMOVED, folder)].map((place) => readdir(join(this.#path, place)).catch(noneIfGone));
      const [first, ...others] = (await Promise.all(places)).flat().filter((file) => file.startsWith(record.replace(/json$/, '')));
      if (first !== undefined) {
        const known = first === record && others.length === 0 ? parseRecord(await readJson(join(this.#path, folder, record))) : null;
        if (known?.kind !== 'paper' || known.hash !== paper.hash) return false;
      }
      return isCreated(this.pathOf(paper), content);
    });
  }

  /** The file of a deleted paper waits here, in case the owner takes it back. */
  async #putAside(file: string): Promise<void> {
    const aside = join(this.#path, REMOVED, file);
    if (!(await exists(join(this.#path, file)))) return;
    await mkdir(dirname(aside), { recursive: true });
    await patiently(() => rename(join(this.#path, file), aside));
  }

  async #bringBack(paper: Paper): Promise<void> {
    const [aside, path] = [join(this.#path, REMOVED, ...paperPath(paper)), this.pathOf(paper)];
    if ((await exists(path)) || !(await exists(aside))) return;
    await mkdir(dirname(path), { recursive: true });
    await patiently(() => rename(aside, path));
  }

  /** What was deleted more than a day ago goes into the Recycle Bin. */
  emptyRemoved(toBin: (path: string) => Promise<void>): Promise<void> {
    return this.inTurn(async () => {
      const root = join(this.#path, REMOVED);
      for (const folder of await readdir(root).catch(() => [])) {
        for (const file of await readdir(join(root, folder)).catch(() => [])) {
          const path = join(root, folder, file);
          const since = await stat(path).then(({ ctimeMs, mtimeMs }) => Math.max(ctimeMs, mtimeMs), () => Infinity);
          // Not every drive has one. Then it stays where it is.
          if (Date.now() - since > DAY) await toBin(path).catch(() => {});
        }
        await rmdir(join(root, folder)).catch(() => {});
      }
      await rmdir(root).catch(() => {});
    });
  }

  /**
   * Works in another folder from now on and takes everything along. The old
   * folder stays as it is, and the new one keeps what it has.
   */
  moveTo(chosen: string): Promise<void> {
    return this.inTurn(async () => {
      if (dirname(chosen) === chosen) {
        // A whole drive. Windows keeps folders there that nobody may read, so this gets one of its own.
        chosen = join(chosen, 'Glovebox');
        await mkdir(chosen, { recursive: true });
      }
      if (relative(this.#path, chosen) === '') return;
      // Fails here, before anything is written, if something in the new folder can't be read.
      const { unreadable } = await readFolder(chosen);
      const files = await filesIn(this.#path);
      const blocked = unreadable.find((file) => files.includes(file));
      if (blocked) throw new Error(`The file ${blocked} in that folder can’t be read, so nothing was moved there.`);
      for (const file of files) {
        const mine = await readFile(join(this.#path, file), 'utf8');
        const theirs = await readFile(join(chosen, file), 'utf8').catch(nullIfGone);
        const paper = recordIn(mine);
        if (paper?.kind === 'paper') await copyTo(this.#path, chosen, besides(file, paper.type));
        const text = theirs === null ? mine : bothIn(mine, theirs);
        if (text !== theirs) await replaceFile(join(chosen, file), text);
      }
      for (const { name } of await filesOf(join(this.#path, INBOX))) await addTo(join(chosen, INBOX), name, await readFile(join(this.#path, INBOX, name)));
      // What was deleted a moment ago can still come back.
      for (const folder of await readdir(join(this.#path, REMOVED)).catch(noneIfGone)) {
        for (const { name } of await filesOf(join(this.#path, REMOVED, folder))) {
          await mkdir(join(chosen, REMOVED, folder), { recursive: true });
          await copyTo(this.#path, chosen, join(REMOVED, folder, name));
        }
      }
      await replaceFile(this.#settings, `${JSON.stringify({ folder: chosen }, null, 2)}\n`);
      this.close();
      this.#path = chosen;
    });
  }

  /** Done with everything that was asked for so far. */
  async settled(): Promise<void> {
    await this.#busy;
  }

  /** One thing at a time, so that nothing gets in the way of a move. */
  inTurn<T>(action: () => Promise<T>): Promise<T> {
    const turn = this.#busy.then(action);
    this.#busy = turn.catch(() => {});
    return turn;
  }

  #watch(): void {
    try {
      this.#watcher ??= watch(this.#path, { recursive: true }, (_, name) => {
        if (name === null) for (const where of ['records', 'inbox'] as const) this.#tellSoon(where);
        else if (isInbox(name.split(/[\\/]/)[0]!)) this.#tellSoon('inbox');
        // Only cars and their records. Somebody may have chosen a folder with a lot more in it.
        else if (/^[^.\\/][^\\/]*([\\/][^\\/]+\.json)?$/.test(name)) this.#tellSoon('records');
      }).on('error', () => {
        this.close();
        this.#tell('records');
      });
    } catch {
      // The folder is gone, or its drive can't be watched. Reading tells which, and the next time tries again.
    }
  }

  #tellSoon(where: Where): void {
    clearTimeout(this.#timers.get(where));
    this.#timers.set(where, setTimeout(() => this.#tell(where), 150));
  }

  /** Stops watching. */
  close(): void {
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#watcher?.close();
    this.#watcher = null;
  }
}

const textOf = (record: GloveboxRecord): string => `${JSON.stringify(record, null, 2)}\n`;

/** `false` if there is a file already. */
const isCreated = (path: string, content: string | Uint8Array): Promise<boolean> =>
  createFile(path, content).then(() => true, (error: unknown) => {
    if (isTaken(error)) return false;
    throw error;
  });

/** The owner and Claude can both write an entry in the same second. Then the two have one id, although they are not the same. */
const isAnother = <R extends GloveboxRecord>(there: GloveboxRecord, after: R): after is Extract<R, { by: unknown }> => 'by' in there && 'by' in after && there.by !== after.by;

function nullIfGone(error: NodeJS.ErrnoException): null {
  if (error.code !== 'ENOENT') throw error;
  return null;
}

const exists = (path: string): Promise<boolean> => stat(path).then(() => true, nullIfGone).then(Boolean);

/** None if the folder can't be opened, because then there is nothing to take along. */
const filesOf = async (folder: string) => (await readdir(folder, { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isFile());

/** The records, such as '2008-pontiac-torrent/plan.json'. None if the folder can't be opened any more. */
async function filesIn(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const cars = entries.filter((entry) => entry.isDirectory() && isCarFolder(entry.name)).map(({ name }) => name);
  const files = await Promise.all(cars.map(async (car) => (await readdir(join(root, car))).filter((file) => file.endsWith('.json')).map((file) => `${car}/${file}`)));
  return files.flat();
}

/** The file of a paper. One that is there already is the same one. */
async function copyTo(from: string, to: string, file: string): Promise<void> {
  if (await exists(join(to, file))) return;
  const content = await readFile(join(from, file)).catch(nullIfGone);
  if (content) await replaceFile(join(to, file), content);
}

function recordIn(text: string): GloveboxRecord | null {
  try {
    return parseRecord(JSON.parse(text));
  } catch {
    return null;
  }
}

/** What a file in the new folder has to hold after a move. If one of the two isn't a record, it stays as it is. */
function bothIn(mine: string, theirs: string): string {
  const [here, there] = [mine, theirs].map(recordIn);
  if (!here || !there) return theirs;
  const both = together(there, here);
  return isSame(both, there) ? theirs : textOf(both);
}
