import { files as parts } from '../../core/files.ts';
import { zip } from '../../core/zip.ts';
import { isUsable } from '../scan/intake.ts';

interface Found {
  /** With the folders it lies in. */
  path: string;
  file: File;
}

/** Every file of what was dropped. Of a folder, only those Glovebox can read, because photos of the holidays may lie in between. */
export async function filesIn({ items, files }: DataTransfer): Promise<File[]> {
  // Once the drop is over, the browser no longer tells what it was. So all of this has to be asked for before the first `await`.
  const roots = [...items].flatMap((item) => (item.kind === 'file' ? [item.webkitGetAsEntry()] : []));
  const loose = [...files];
  if (!roots.some((root) => root?.isDirectory)) return loose;
  const found = (await Promise.all(roots.map((root) => (root ? within(root) : [])))).flat();
  // The folder with the cars itself, or one car out of it. The intake knows it as a copy.
  if (found.some(({ path }) => path.endsWith('/car.json'))) return [await packed(found)];
  return found.filter(({ path }) => !path.includes('/') || isUsable(path)).map(({ file }) => file);
}

async function within(entry: FileSystemEntry, above = ''): Promise<Found[]> {
  const path = `${above}${entry.name}`;
  if (isFile(entry)) return [{ path, file: await new Promise<File>((resolve, reject) => entry.file(resolve, reject)) }];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const inside: FileSystemEntry[] = [];
  // It hands them out in portions, and an empty one is the end.
  for (let some = await portion(reader); some.length > 0; some = await portion(reader)) inside.push(...some);
  return (await Promise.all(inside.map((one) => within(one, `${path}/`)))).flat();
}

const isFile = (entry: FileSystemEntry): entry is FileSystemFileEntry => entry.isFile;
const portion = (reader: FileSystemDirectoryReader) => new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));

async function packed(found: readonly Found[]): Promise<File> {
  const files = await Promise.all(found.map(async ({ path, file }) => [path, new Uint8Array(await file.arrayBuffer())] as const));
  await parts.load();
  return new File([zip(files)], 'Glovebox.zip', { type: 'application/zip' });
}
