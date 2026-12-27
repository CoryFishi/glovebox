import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { filePath, newNote, parseRecord, type GloveboxRecord } from '../core/records.ts';

/** Reads every car's folder. Files that aren't Glovebox records are left alone and counted. */
export async function readFolder(root: string): Promise<{ records: GloveboxRecord[]; unreadable: number }> {
  const folders = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'));
  const records: GloveboxRecord[] = [];
  let unreadable = 0;
  for (const { name } of folders) {
    const files = (await readdir(join(root, name))).filter((file) => file.endsWith('.json'));
    const contents = await Promise.all(files.map((file) => readFile(join(root, name, file), 'utf8').then(JSON.parse).catch(() => null)));
    for (const content of contents) {
      const record = parseRecord(content);
      if (record) records.push(record);
      else unreadable += 1;
    }
  }
  return { records, unreadable };
}

/** Saves a note as a new file. Never replaces one: a second note in the same second counts as one second later. */
export async function addNote(root: string, car: string, text: string): Promise<void> {
  for (let at = Date.now(); ; at += 1000) {
    const note = newNote(car, text, 'claude', new Date(at));
    const [folder, file] = filePath(note);
    try {
      return await writeFile(join(root, folder, file), `${JSON.stringify(note, null, 2)}\n`, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}
