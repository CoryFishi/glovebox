import { filePath, isCarFolder, isRecordFile, parseRecord, type GloveboxRecord } from '../core/records.ts';

/** A folder on this device, laid out the way the MCP server reads it: one folder per car, one file per record. */

export const canUseFolders = () => 'showDirectoryPicker' in window;

export interface Contents {
  records: GloveboxRecord[];
  /** Where each record is, by its id. A sync program or a copied folder can leave one in several files. */
  files: Map<string, string[]>;
  /** Files of Glovebox that can't be read, such as '2008-pontiac-torrent/plan.json'. Another program holds on to them, or a newer Glovebox wrote them. */
  locked: string[];
  /** Files of Glovebox that end in the middle, for example because a disk was full. */
  broken: string[];
  /** What else is in the folders of the cars, such as the files of papers. Not what is empty, because that is all a page leaves that was closed before it had written it. */
  others: Set<string>;
}

export async function readFolder(root: FileSystemDirectoryHandle): Promise<Contents> {
  const found: Contents = { records: [], files: new Map(), locked: [], broken: [], others: new Set() };
  const reading: Promise<void>[] = [];
  const read = async (path: string, handle: FileSystemFileHandle) => {
    const { json, problem } = await readJson(handle);
    const record = parseRecord(json);
    if (record) {
      found.records.push(record);
      found.files.set(record.id, [...(found.files.get(record.id) ?? []), path]);
    } else if (problem !== 'gone' && isRecordFile(handle.name)) found[problem ?? 'locked'].push(path);
  };
  const look = async (path: string, handle: FileSystemFileHandle) => {
    // One that can't be read right now is there.
    const isThere = await handle.getFile().then(({ size }) => size > 0, (error: unknown) => !isNamed(error, 'NotFoundError'));
    if (isThere) found.others.add(path);
  };
  for await (const folder of root.values()) {
    if (folder.kind !== 'directory' || !isCarFolder(folder.name)) continue;
    for await (const file of (folder as FileSystemDirectoryHandle).values()) {
      if (file.kind !== 'file') continue;
      reading.push((file.name.endsWith('.json') ? read : look)(`${folder.name}/${file.name}`, file as FileSystemFileHandle));
    }
  }
  await Promise.all(reading);
  return found;
}

/** Looks twice, because somebody may be in the middle of writing it. */
async function readJson(handle: FileSystemFileHandle): Promise<{ json?: unknown; problem?: 'gone' | 'locked' | 'broken' }> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return { json: JSON.parse(await (await handle.getFile()).text()) };
    } catch (error) {
      if (isNamed(error, 'NotFoundError')) return { problem: 'gone' };
      if (attempt === 2) {
        if (error instanceof SyntaxError) return { problem: 'broken' };
        if (isNamed(error, 'NotReadableError')) return { problem: 'locked' };
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

export async function writeRecord(root: FileSystemDirectoryHandle, record: GloveboxRecord): Promise<void> {
  const [folder, file] = filePath(record);
  await writeText(await root.getDirectoryHandle(folder, { create: true }), file, `${JSON.stringify(record, null, 2)}\n`);
}

export async function writeText(folder: FileSystemDirectoryHandle, name: string, text: string | Blob): Promise<void> {
  const file = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await file.write(text);
  await file.close();
}

export const writeFile = async (root: FileSystemDirectoryHandle, [folder, file]: [string, string], content: Blob): Promise<void> =>
  writeText(await root.getDirectoryHandle(folder, { create: true }), file, content);

/** `null` if it is gone. Throws if it may be there, because another program holds on to it or the whole folder is out of reach. */
export async function readFile(root: FileSystemDirectoryHandle, [folder, file]: [string, string]): Promise<Blob | null> {
  try {
    const found = await (await (await root.getDirectoryHandle(folder)).getFileHandle(file)).getFile();
    return found.size > 0 ? found : null;
  } catch (error) {
    if (!isNamed(error, 'NotFoundError')) throw error;
    // On a drive that was unplugged nothing can be found either, but this throws.
    await root.keys().next();
    return null;
  }
}

/** Whether its file is gone. One that can't be read right now is still there. */
export async function isGone(root: FileSystemDirectoryHandle, id: string): Promise<boolean> {
  const [folder, file] = filePath({ id });
  try {
    await (await root.getDirectoryHandle(folder)).getFileHandle(file);
    return false;
  } catch (error) {
    if (!isNamed(error, 'NotFoundError')) throw error;
    return true;
  }
}

/** Removes every file it is in, and a car's folder once it is empty. Other files in there are left alone. */
export async function removeRecord(root: FileSystemDirectoryHandle, id: string, files: string[] = []): Promise<void> {
  for (const path of new Set([filePath({ id }).join('/'), ...files])) {
    const [folder = '', file = ''] = path.split('/');
    try {
      const car = await root.getDirectoryHandle(folder);
      await car.removeEntry(file);
      if ((await car.keys().next()).done) await root.removeEntry(folder);
    } catch (error) {
      if (!isNamed(error, 'NotFoundError')) throw error;
    }
  }
}

const isNamed = (error: unknown, name: string) => error instanceof DOMException && error.name === name;
