import { filePath, parseRecord, type GloveboxRecord } from '../core/records.ts';

/** A folder on this device, laid out the way the MCP server reads it: one folder per car, one file per record. */

export const canUseFolders = () => 'showDirectoryPicker' in window;

export async function readFolder(root: FileSystemDirectoryHandle): Promise<GloveboxRecord[]> {
  const files: Promise<GloveboxRecord | null>[] = [];
  for await (const folder of root.values()) {
    if (folder.kind !== 'directory' || folder.name.startsWith('.')) continue;
    for await (const file of (folder as FileSystemDirectoryHandle).values()) {
      if (file.kind === 'file' && file.name.endsWith('.json')) files.push(readRecord(file as FileSystemFileHandle));
    }
  }
  return (await Promise.all(files)).filter((record) => record !== null);
}

async function readRecord(handle: FileSystemFileHandle): Promise<GloveboxRecord | null> {
  const text = await (await handle.getFile()).text();
  try {
    return parseRecord(JSON.parse(text));
  } catch {
    return null;
  }
}

export async function writeRecord(root: FileSystemDirectoryHandle, record: GloveboxRecord): Promise<void> {
  const [folder, file] = filePath(record);
  await writeText(await root.getDirectoryHandle(folder, { create: true }), file, `${JSON.stringify(record, null, 2)}\n`);
}

export async function writeText(folder: FileSystemDirectoryHandle, name: string, text: string): Promise<void> {
  const file = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await file.write(text);
  await file.close();
}

/** Removes the file, and the car's folder once it is empty. Other files in there are left alone. */
export async function removeRecord(root: FileSystemDirectoryHandle, id: string): Promise<void> {
  const [folder, file] = filePath({ id });
  try {
    const car = await root.getDirectoryHandle(folder);
    await car.removeEntry(file);
    for await (const _ of car.values()) return;
    await root.removeEntry(folder);
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
  }
}
