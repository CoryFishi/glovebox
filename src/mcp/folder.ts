import { mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { changed, filePath, isCarFolder, isRecordFile, newNote, parseRecord, type Entry, type GloveboxRecord, type Paper } from '../core/records.ts';

/**
 * The files in the Glovebox folder. The app and a sync program may read or
 * write in there at the same moment.
 */

export interface Contents {
  records: GloveboxRecord[];
  /** Where each record is, by its id. A sync program or a copied folder can leave one in several files. */
  files: Map<string, string[]>;
  /** Files of Glovebox that can't be read, such as '2008-pontiac-torrent/plan.json'. A newer version may have written them, so nobody may replace them. */
  unreadable: string[];
}

/** What the tools may write: everything but the car itself. */
export type Saved = Entry | Paper;

/** Reads every car's folder. Whatever else is in there is left alone. */
export async function readFolder(root: string): Promise<Contents> {
  const folders = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory() && isCarFolder(entry.name));
  const found: Contents = { records: [], files: new Map(), unreadable: [] };
  for (const { name } of folders) {
    const files = (await readdir(join(root, name)).catch(noneIfGone)).filter((file) => file.endsWith('.json'));
    const contents = await Promise.all(files.map((file) => readJson(join(root, name, file))));
    for (const [index, file] of files.entries()) {
      const content = contents[index];
      const record = parseRecord(content);
      if (record) {
        found.records.push(record);
        found.files.set(record.id, [...(found.files.get(record.id) ?? []), `${name}/${file}`]);
      } else if (content !== undefined && isRecordFile(file)) found.unreadable.push(`${name}/${file}`);
    }
  }
  return found;
}

export const isGone = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';

export function noneIfGone(error: unknown): never[] {
  if (isGone(error)) return [];
  throw error;
}

/** `null` if it can't be read, and `undefined` if it is gone. Looks twice, because somebody may be in the middle of writing it. */
export async function readJson(path: string): Promise<unknown> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      if (isGone(error)) return undefined;
      if (attempt === 2) return null;
      await pause(100);
    }
  }
}

export const isTaken = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'EEXIST';

/** Saves a new entry as a new file. Never replaces one: a second entry in the same second counts as one second later. */
export async function createRecord<E extends Saved>(root: string, make: (at: Date) => E): Promise<E> {
  let taken = '';
  for (let at = Date.now(); ; at += 1000) {
    const record = make(new Date(at));
    const path = join(root, ...filePath(record));
    if (path === taken) throw new Error(parseRecord(await readJson(path)) ? JUST_CHANGED : unreadableText(record));
    try {
      await createFile(path, textOf(record));
      return record;
    } catch (error) {
      if (!isTaken(error)) throw error;
      taken = path;
    }
  }
}

export async function addNote(root: string, car: string, text: string): Promise<void> {
  await createRecord(root, (at) => newNote(car, text, 'claude', at));
}

const JUST_CHANGED = 'This entry was changed or deleted in the meantime, by the owner or by another tool, so nothing was saved. Look at it again and see if this is still right.';

/** Why a file stays as it is, although something had to go into it. */
const unreadableText = (record: Pick<GloveboxRecord, 'id'>): string =>
  `The file ${filePath(record).join('/')} can’t be read, so Glovebox left it as it is. Another program may be holding on to it, or a newer Glovebox wrote it.`;

export const changeRecord = <E extends Saved>(root: string, record: E, changes: Partial<E>): Promise<E> => replaceRecord(root, record, changed(record, changes));

/** Puts another version of an entry in its place. Fails if it isn't there as it is known here. */
export async function replaceRecord<E extends Saved>(root: string, record: E, after: E): Promise<E> {
  await expectKnown(root, record);
  await replaceFile(join(root, ...filePath(record)), textOf(after));
  return after;
}

/** Removes every file it is in, or an older version of it would come back. */
export async function removeRecord(root: string, record: Saved): Promise<void> {
  await expectKnown(root, record);
  const { files } = await readFolder(root);
  for (const file of files.get(record.id) ?? []) await patiently(() => rm(join(root, file), { force: true }));
}

async function expectKnown(root: string, record: Saved): Promise<void> {
  const content = await readJson(join(root, ...filePath(record)));
  // It can still be in a file with another name.
  if (content === undefined && (await readFolder(root)).files.has(record.id)) return;
  const there = parseRecord(content);
  if (content !== undefined && !there) throw new Error(unreadableText(record));
  if (!there || there.at > record.at) throw new Error(JUST_CHANGED);
}

/** What nobody could read again must not get into the folder. */
export function textOf(record: GloveboxRecord): string {
  if (!parseRecord(JSON.parse(JSON.stringify(record)))) throw new Error('This doesn’t fit into the log, so nothing was saved. Please check the values.');
  return `${JSON.stringify(record, null, 2)}\n`;
}

/** Fails if there is a file already. */
export async function createFile(path: string, content: string | Uint8Array): Promise<void> {
  // Only the car's folder. If the one above it is missing, an empty one in its place would look as if everything was lost.
  await mkdir(dirname(path)).catch((error: unknown) => {
    if (!isTaken(error)) throw error;
  });
  const file = await open(path, 'wx');
  try {
    await file.writeFile(content);
    await file.sync();
    await file.close();
  } catch (error) {
    await file.close().catch(() => {});
    await rm(path, { force: true }).catch(() => {});
    throw error;
  }
}

/** Writes a second file and swaps it in, so a crash leaves the old one or the new one, but never half of one. */
export async function replaceFile(path: string, content: string | Uint8Array): Promise<void> {
  const draft = `${path}.${process.pid}.tmp`;
  await rm(draft, { force: true });
  await createFile(draft, content);
  await patiently(() => rename(draft, path)).catch(async (error: unknown) => {
    await rm(draft, { force: true }).catch(() => {});
    throw error;
  });
}

/** Windows refuses for a moment while a virus scanner or a sync program holds on to a file. */
export async function patiently<T>(action: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await action();
    } catch (error) {
      if (attempt === 6 || !['EPERM', 'EACCES', 'EBUSY'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      await pause(attempt * 40);
    }
  }
}
