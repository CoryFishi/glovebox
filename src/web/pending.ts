import type { GloveboxRecord } from '../core/records.ts';
import { onTop, type Change } from '../core/versions.ts';

/** What happened to the records and isn't kept yet. After a failure it waits here for the next attempt. */
export class Pending {
  /** By the id of the record. `null` stands for one that was removed. */
  readonly #all = new Map<string, Change | null>();

  get size(): number {
    return this.#all.size;
  }

  /** `shown` is what they were until now. Of several changes to one record, only the first knows what it was before. */
  save(records: readonly GloveboxRecord[], shown: readonly GloveboxRecord[]): void {
    const known = new Map(shown.map((record) => [record.id, record]));
    for (const after of records) {
      const earlier = this.#all.get(after.id);
      this.#all.set(after.id, { before: earlier ? earlier.before : (known.get(after.id) ?? null), after });
    }
  }

  remove(records: readonly GloveboxRecord[]): void {
    for (const { id } of records) this.#all.set(id, null);
  }

  /** All of it as it is at this moment, for one attempt. */
  list(): [id: string, change: Change | null][] {
    return [...this.#all];
  }

  /** So much is kept by now. A record can have changed again while it was being written. */
  done(id: string, kept: Change | null): void {
    const now = this.#all.get(id);
    if (now === kept) this.#all.delete(id);
    else if (now) this.#all.set(id, { before: kept?.after ?? null, after: now.after });
  }

  /** The records with all of it. */
  on(records: readonly GloveboxRecord[]): GloveboxRecord[] {
    const all = new Map(records.map((record) => [record.id, record]));
    for (const [id, change] of this.#all) {
      const there = all.get(id);
      if (!change) all.delete(id);
      else all.set(id, there ? onTop(there, change) : change.after);
    }
    return [...all.values()];
  }
}
