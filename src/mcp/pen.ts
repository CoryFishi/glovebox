import { INBOX, newEntry, newPaper, paperPath, type EntryKind, type EntryOf, type Filled, type Paper } from '../core/records.ts';
import { takenBack } from '../core/versions.ts';
import { withoutVin } from '../core/vin.ts';
import { changeRecord, createRecord, removeRecord, replaceRecord, type Saved } from './folder.ts';
import { asideOf, createPaper, moveFile, placeOf, removeFile, type NewFile } from './paper-files.ts';
import { withoutVins } from './vin.ts';

/** What a tool writes with. Everything it adds is signed by Claude, and every step can be taken back. */
export interface Pen {
  add: <K extends EntryKind>(kind: K, filled: Omit<Filled<K>, 'by'>) => Promise<EntryOf<K>>;
  change: <E extends Saved>(record: E, changes: Partial<E>) => Promise<E>;
  /** The file of a paper goes to where it can be taken back from. */
  remove: (record: Saved) => Promise<void>;
  /** Makes a paper from a file. `about` is what is known about it already. */
  keep: (file: NewFile, about?: Partial<Paper>) => Promise<Paper>;
  /** Puts a file from the inbox away without making a paper from it. */
  drop: (name: string) => Promise<void>;
}

/** One thing that was written. Without `before` the record is new, and without `after` it is gone. */
export interface Step {
  before: Saved | null;
  after: Saved | null;
  file?: Moved | undefined;
}

/** The file that went along. Without `from`, it was copied from somewhere else on the computer. */
interface Moved {
  from: string | null;
  to: string;
}

const LONGEST_NAME = 200;

export function penFor(root: string, car: string, steps: Step[]): Pen {
  return {
    add: async <K extends EntryKind>(kind: K, filled: Omit<Filled<K>, 'by'>) => {
      // Only the plan has no writer.
      const signed = withoutVins(kind === 'plan' ? filled : { by: 'claude', ...filled }) as unknown as Filled<K>;
      const after = await createRecord(root, (at) => newEntry(kind, car, signed, at));
      steps.push({ before: null, after });
      return after;
    },
    change: async (record, changes) => {
      const after = await changeRecord(root, record, withoutVins(changes));
      steps.push({ before: record, after });
      return after;
    },
    remove: async (record) => {
      const from = record.kind === 'paper' ? await placeOf(root, record) : null;
      const file = from ? { from, to: await moveFile(root, from, asideOf(from)) } : undefined;
      await withFile(root, file, () => removeRecord(root, record));
      steps.push({ before: record, after: null, file });
    },
    keep: async ({ name, content, type, hash, from }, about) => {
      const after = await createPaper(root, (at) => newPaper(car, { by: 'claude', name: withoutVin(name).slice(-LONGEST_NAME), type, hash, ...about }, at), content);
      const to = paperPath(after).join('/');
      const step: Step = { before: null, after, file: { from: null, to } };
      steps.push(step);
      // Whoever finds it gone has to give up the paper again.
      if (from) await removeFile(root, from);
      step.file = { from, to };
      return after;
    },
    drop: async (name) => {
      const from = `${INBOX}/${name}`;
      steps.push({ before: null, after: null, file: { from, to: await moveFile(root, from, asideOf(from)) } });
    },
  };
}

/** Takes one step back. What comes out is a step as well, so that this can be taken back too. */
export async function opposite(root: string, { before, after, file: moved }: Step): Promise<Step> {
  const file = moved && { from: moved.to, to: await moveFile(root, moved.to, moved.from ?? asideOf(moved.to)) };
  const restored = await withFile(root, file, async () => {
    if (before && after) return replaceRecord(root, after, takenBack(after, { before, after }));
    if (after) await removeRecord(root, after);
    return before && createRecord(root, () => before);
  });
  return { before: after, after: restored, file };
}

/** A file moves before its record is written. If that can't be done, the file goes back. */
async function withFile<T>(root: string, file: Moved | undefined, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (file?.from) await moveFile(root, file.to, file.from);
    throw error;
  }
}
