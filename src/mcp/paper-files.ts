import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, unlink } from 'node:fs/promises';
import { basename, dirname, join, parse } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { dayOf } from '../core/days.ts';
import { LARGEST, typeOf, XLSX } from '../core/papers/file-type.ts';
import { filePath, INBOX, isCarFolder, isPassing, paperPath, REMOVED, type Paper } from '../core/records.ts';
import { withoutVin } from '../core/vin.ts';
import { createFile, isGone, isTaken, noneIfGone, patiently, textOf } from './folder.ts';

/**
 * The files of papers: next to their records, in the inbox, and where deleted ones wait. A place inside the Glovebox
 * folder is written as 'Inbox/invoice.pdf' here.
 */

/** A file in the inbox. */
export interface Arrived {
  name: string;
  size: number;
  /** The day it came in. */
  on: string;
}

/** A copied file keeps its old time, but not the one when it was put here. */
const lastTouched = ({ mtimeMs, ctimeMs }: { mtimeMs: number; ctimeMs: number }) => Math.max(mtimeMs, ctimeMs);

/** Files that nobody has filed yet, the first that came in first. */
export async function readInbox(root: string): Promise<Arrived[]> {
  const files = (await readdir(join(root, INBOX), { withFileTypes: true }).catch(noneIfGone)).filter((entry) => entry.isFile() && !isPassing(entry.name));
  const found = await Promise.all(files.map(async ({ name }) => {
    const about = await stat(join(root, INBOX, name)).catch(() => null);
    return about ? [{ name, size: about.size, at: lastTouched(about) }] : [];
  }));
  return found.flat().sort((a, b) => a.at - b.at || a.name.localeCompare(b.name)).map(({ name, size, at }) => ({ name, size, on: dayOf(new Date(at)) }));
}

const namesIn = (folder: string): Promise<string[]> => readdir(folder).catch(noneIfGone);

/** '20261227T103000Z-paper.', which a record and its file share. */
const stemOf = (paper: Pick<Paper, 'id'>): string => filePath(paper)[1].replace(/json$/, '');

/** Where the file of a paper is, or `null` if it is gone. A newer version may have given it an ending that isn't known here. */
export async function placeOf(root: string, paper: Paper): Promise<string | null> {
  const [folder, usual] = paperPath(paper);
  const files = await namesIn(join(root, folder));
  const file = files.includes(usual) ? usual : files.find((name) => name.startsWith(stemOf(paper)) && !/\.(json|tmp)$/.test(name));
  return file ? `${folder}/${file}` : null;
}

/** Keeps a new paper: first its file and then its record, so that there is never one without a file. */
export async function createPaper(root: string, make: (at: Date) => Paper, content: Uint8Array): Promise<Paper> {
  for (let at = Date.now(); ; at += 1000) {
    const paper = make(new Date(at));
    const [record, file] = [filePath(paper), paperPath(paper)].map((place) => join(root, ...place)) as [string, string];
    const text = textOf(paper);
    if ((await namesIn(dirname(record))).some((name) => name.startsWith(stemOf(paper)))) continue;
    try {
      await createFile(file, content);
    } catch (error) {
      if (isTaken(error)) continue;
      throw error;
    }
    try {
      await createFile(record, text);
      return paper;
    } catch (error) {
      await patiently(() => rm(file, { force: true }));
      if (!isTaken(error)) throw error;
    }
  }
}

/** Milliseconds after which nothing more follows a new paper, and after which the app knows what was written here. It takes about 200, and 450 with 3,000 entries. */
export const SETTLED = 1000;

/** Whether one of these was written a moment ago. The time in a paper doesn't tell, because that can be the one when its file came into the inbox. */
export async function areNew(root: string, papers: readonly Paper[]): Promise<boolean> {
  const written = await Promise.all(papers.map((paper) => stat(join(root, ...filePath(paper))).then(({ mtimeMs }) => mtimeMs, () => 0)));
  return written.some((at) => Math.abs(Date.now() - at) < SETTLED);
}

/** Moves a file and gives back its new place. Never writes over another one: outside of the cars, a name that is taken gets a number. */
export async function moveFile(root: string, from: string, to: string): Promise<string> {
  const content = await patiently(() => readFile(join(root, from)));
  const { dir, name, ext } = parse(to);
  if (dir.startsWith(`${REMOVED}/`)) await mkdir(join(root, REMOVED), { recursive: true });
  for (let number = 1; ; number += 1) {
    const place = number === 1 ? to : `${dir}/${name} (${number})${ext}`;
    try {
      await createFile(join(root, place), content);
    } catch (error) {
      if (isTaken(error) && !isCarFolder(dir)) continue;
      throw error;
    }
    try {
      await removeFile(root, from);
    } catch (error) {
      await removeFile(root, place).catch(() => {});
      throw error;
    }
    return place;
  }
}

/** Fails if it is gone, because then somebody else was faster. If two do it at the very same moment, Windows can tell both that it worked. */
export const removeFile = (root: string, place: string): Promise<void> => patiently(() => unlink(join(root, place)));

/** Where a deleted file waits, so that it can be taken back. */
export const asideOf = (place: string): string => `${REMOVED}/${place}`;
export const isAside = (place: string): boolean => place.startsWith(`${REMOVED}/`);

export const isThere = (...path: string[]): Promise<boolean> => stat(join(...path)).then(() => true, () => false);

/** A file that can become a paper. */
export interface NewFile {
  name: string;
  content: Uint8Array;
  type: string;
  /** The start of its SHA-256, by which it is known again. */
  hash: string;
  /** Its place if it lies in the inbox. It is moved from there, and copied from anywhere else. */
  from: string | null;
}

/** How long a file has to lie still, because a scanner may be in the middle of writing it. */
const STILL = 700;

/** What can be kept, in words. */
const KINDS: Record<string, string> = {
  'image/jpeg': 'photo', 'image/png': 'picture', 'image/webp': 'photo', 'application/pdf': 'PDF', 'text/csv': 'table', 'text/plain': 'text', [XLSX]: 'spreadsheet',
};
export const kindOf = (type: string): string => KINDS[type] ?? 'file';

/** Reads a file and makes sure that it can be a paper, going by its content and not by its name. */
export async function readFileAt(path: string, from: string | null): Promise<NewFile> {
  const name = basename(path);
  try {
    const before = await stat(path);
    if (!before.isFile()) throw new Error(`“${name}” is a folder. Give the files in it one by one.`);
    if (before.size > LARGEST) throw new Error(`“${name}” is larger than 50 MB, and Glovebox can’t keep it. Ask the owner for a smaller copy.`);
    if (Math.abs(Date.now() - lastTouched(before)) < STILL) await pause(STILL);
    const content = await patiently(() => readFile(path));
    const { size, mtimeMs } = await stat(path);
    if (size !== before.size || mtimeMs !== before.mtimeMs) throw new Error(`Another program is still writing “${name}”. Try again in a moment.`);
    return { name, content, type: checkedType(content, name), hash: createHash('sha256').update(content).digest('hex').slice(0, 32), from };
  } catch (error) {
    throw inWords(error);
  }
}

/** The file of a paper as a new one, for another car. */
export async function fileOf(root: string, paper: Paper): Promise<NewFile> {
  const from = await placeOf(root, paper);
  if (!from) throw new Error(`The file of this paper isn’t in the folder any more (${paperPath(paper).join('/')}), so nothing was changed. Tell the owner.`);
  return { name: paper.name ?? basename(from), content: await patiently(() => readFile(join(root, from))), type: paper.type, hash: paper.hash, from };
}

function checkedType(content: Uint8Array, name: string): string {
  if (content.length === 0) throw new Error(`“${name}” is empty. If somebody is scanning it right now, try again in a moment. Otherwise, it has to be scanned or saved again.`);
  const type = typeOf(content, name);
  if (type === 'locked') throw new Error(`“${name}” is protected with a password. Ask the owner to save it without one.`);
  // Without this, a key or a settings file of another program would pass for a paper.
  if (KINDS[type] && (!type.startsWith('text/') || /\.(txt|csv|tsv)$/i.test(name))) return type;
  if (/^(image\/|text\/html|message\/)/.test(type)) throw new Error(`Only the app can open “${name}”. If the owner opens Glovebox, it files this by itself or asks them about it. Otherwise, ask them for a JPEG, a screenshot or a PDF of it.`);
  throw new Error(`Glovebox can’t keep “${name}”. It takes photos, PDFs, spreadsheets (XLSX, CSV) and texts (TXT). If it is a paper about the car, ask the owner to print it to a PDF or to take a photo of it.`);
}

/** What went wrong with a file, and what to do about it. */
export function inWords(error: unknown): Error {
  const { code = '', path = '' } = error as NodeJS.ErrnoException;
  const name = withoutVin(basename(path));
  if (isGone(error)) return new Error(`“${name}” isn’t there any more, so nothing was changed. The app or somebody else may have filed it just now. get_papers has what is there.`);
  if (['EBUSY', 'EPERM', 'EACCES'].includes(code)) return new Error(`Another program holds on to “${name}”, so nothing was changed. Ask the owner to close it there, and try again.`);
  if (code === 'ENOSPC') return new Error('The disk is full, so nothing was saved. Tell the owner.');
  return error instanceof Error ? error : new Error(String(error));
}

/** '2.4 MB' */
export const sizeText = (bytes: number): string => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);
