import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { dirname, join, parse } from 'node:path';
import { INBOX, isPassing, REMOVED } from '../src/core/records.ts';
import type { Arrived } from '../src/web/scan/inbox.ts';
import { createFile, isGone, patiently } from '../src/mcp/folder.ts';

/** How long a file has to lie still before it is read, because a scanner may be in the middle of writing it. */
const STILL = 700;

/**
 * Papers that came in and aren't filed yet: plain files in a folder next to the cars, so that a scanner, a phone or a
 * cloud service can put them there too.
 */
export class Inbox {
  readonly #path: () => string;
  readonly #tell: () => void;
  readonly #toBin: (path: string) => Promise<void>;
  /** What Glovebox put here itself. The owner has the original somewhere else. */
  readonly #copies = new Set<string>();

  constructor(path: () => string, tell: () => void, toBin: (path: string) => Promise<void>) {
    this.#path = path;
    this.#tell = tell;
    this.#toBin = toBin;
  }

  /** The first that came in comes first. */
  async list(): Promise<Arrived[]> {
    const files = (await readdir(this.#path(), { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isFile() && !isPassing(entry.name));
    const found = await Promise.all(
      files.map(({ name }) =>
        // A copied file keeps its old time, but not the one when it was put here.
        stat(join(this.#path(), name)).then(({ size, mtimeMs, ctimeMs }) => ({ name, size, at: Math.round(Math.max(mtimeMs, ctimeMs)) }), () => []),
      ),
    );
    const all = found.flat();
    const still = all.filter(({ name, at }) => this.#copies.has(name) || Math.abs(Date.now() - at) > STILL);
    if (still.length < all.length) setTimeout(this.#tell, STILL);
    return still.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
  }

  /** `null` if it is gone, or if another program is still holding on to it. */
  async file(name: string): Promise<Uint8Array | null> {
    return readFile(join(this.#path(), name)).catch(() => null);
  }

  /** Gives back the name it got. */
  async put(name: string, content: Uint8Array): Promise<string> {
    const given = await addTo(this.#path(), name, content);
    this.#copies.add(given);
    return given;
  }

  /** It is filed, or the owner doesn't want it. What somebody else put here can still be the only one, so it goes into the Recycle Bin. */
  async done(name: string): Promise<void> {
    const path = join(this.#path(), name);
    if (!this.#copies.delete(name) && !(await this.#toBin(path).then(() => true, () => false))) {
      // Not every drive has one.
      const content = await readFile(path).catch((error: unknown) => {
        if (!isGone(error)) throw error;
        return null;
      });
      const root = join(dirname(this.#path()), REMOVED);
      await mkdir(root, { recursive: true });
      if (content) await addTo(join(root, INBOX), name, content);
    }
    await patiently(() => rm(path, { force: true }));
  }

  /** The folder. It isn't there before somebody needs it. */
  async made(): Promise<string> {
    await mkdir(this.#path(), { recursive: true });
    return this.#path();
  }
}

/** Saves a file under its name, or as 'invoice (2).pdf' if there is another one. Gives back the name it got. */
export async function addTo(folder: string, name: string, content: Uint8Array): Promise<string> {
  const { name: stem, ext } = parse(fitting(name));
  for (let number = 1; ; number += 1) {
    const given = number === 1 ? `${stem}${ext}` : `${stem} (${number})${ext}`;
    try {
      await createFile(join(folder, given), content);
      return given;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if ((await readFile(join(folder, given)).catch(() => null))?.equals(content)) return given;
    }
  }
}

/** A name that Windows takes. */
function fitting(name: string): string {
  const { name: stem, ext } = parse(name.replace(/[<>:"/\\|?*\s\p{Cc}]+/gu, ' ').trim());
  const short = stem.slice(0, 100).replace(/^[.~\s]+|[.\s]+$/g, '') || 'Paper';
  return `${/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(short) ? `${short} paper` : short}${ext.slice(0, 10).trimEnd()}`;
}
