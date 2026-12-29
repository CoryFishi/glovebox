import { filePath, merge, parseRecord, type GloveboxRecord, type Paper } from '../core/records.ts';
import type { Desktop } from './desktop.ts';
import { Pending } from './pending.ts';
import { OutOfReach, Shelf } from './shelf.ts';

/** Keeps the records as files, the way the desktop app does. Its folder is the only place they are in. */
export class DesktopShelf extends Shelf {
  readonly #desktop: Desktop;
  readonly #pending = new Pending();
  #busy: Promise<void> = Promise.resolve();

  constructor(desktop: Desktop) {
    super();
    this.#desktop = desktop;
    desktop.records.onChange(() => void this.load());
  }

  /** Reads the folder, and first tries again to save what didn't get there before. */
  load(): Promise<void> {
    this.#busy = this.#busy.then(() => this.#sync());
    return this.#busy;
  }

  /** Never fails. If the folder can't take the records, the state says so. */
  override async save(...records: GloveboxRecord[]): Promise<void> {
    this.#pending.save(records, this.state().records ?? []);
    const loaded = this.load();
    await super.save(...records);
    await loaded;
  }

  override async remove(...records: GloveboxRecord[]): Promise<void> {
    this.#pending.remove(records);
    const loaded = this.load();
    await super.remove(...records);
    await loaded;
  }

  override async file(paper: Paper): Promise<Blob | null> {
    // If it was deleted and is wanted back, it only comes to its place with its record.
    await this.#busy;
    const content = await this.#desktop.papers.file(paper).catch((error: unknown) => {
      throw new OutOfReach(error);
    });
    return content && new Blob([content], { type: paper.type });
  }

  override async keepFile(paper: Paper, file: Blob): Promise<boolean> {
    return this.#desktop.papers.keep(paper, new Uint8Array(await file.arrayBuffer()));
  }

  /** Asks for another folder. The check-ups come along, and what is in the new folder already is added to them. */
  async chooseFolder(): Promise<void> {
    const shown = this.state().records ?? [];
    if ((await this.#desktop.folder.choose()) === null) return;
    await this.load();
    // If the old folder couldn't be read any more, what is on the screen is all there is.
    const there = new Set(this.state().records?.map(({ id }) => id));
    const missing = shown.filter(({ id }) => !there.has(id));
    if (missing.length > 0) await this.save(...missing);
  }

  showFolder(): Promise<void> {
    return this.#desktop.folder.show();
  }

  async #sync(): Promise<void> {
    const { records, folder } = this.#desktop;
    let place = { name: '', path: '' };
    try {
      const path = await folder.path();
      place = { name: path.split(/[\\/]/).findLast((part) => part !== '') ?? path, path };

      const waiting = this.#pending.list();
      const changes = waiting.flatMap(([, change]) => change ?? []);
      const removed = waiting.flatMap(([id, change]) => (change ? [] : id));
      const refused = changes.length > 0 ? await records.save(changes) : [];
      for (const change of changes) if (!refused.includes(change.after.id)) this.#pending.done(change.after.id, change);
      if (removed.length > 0) await records.remove(removed);

      const found = await records.load();
      // Only now is it certain that the folder was there at all. From one that is unplugged, nothing was removed.
      for (const id of removed) this.#pending.done(id, null);
      const read = found.records.map((record) => parseRecord(record)).filter((record) => record !== null);
      // What can't be read at the moment is still there. It is shown as it was known until now.
      const hidden = (this.state().records ?? []).filter((record) => found.unreadable.includes(filePath(record).join('/')));
      this.change({
        records: this.keepSame(this.#pending.on(merge(hidden, read))),
        forgetful: refused.length > 0,
        folder: { ...place, state: 'connected', ...(found.unreadable.length > 0 && { unreadable: found.unreadable }) },
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.change({ records: this.state().records ?? [], forgetful: this.#pending.size > 0, folder: { ...place, state: 'failed', reason } });
    }
  }
}
