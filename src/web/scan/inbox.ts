import type { Desktop } from '../desktop.ts';
import { papersHere } from '../paper-files.ts';

/** A file that came in and isn't filed yet. */
export interface Arrived {
  name: string;
  /** When it came in, in milliseconds. */
  at: number;
  size: number;
}

/** Where papers wait until Glovebox has filed them. Everything goes through here, so a closed window loses none. */
export interface Inbox {
  /** The first that came in comes first. */
  list(): Promise<Arrived[]>;
  /** `null` if it is gone, or if another program is still holding on to it. */
  file(name: string): Promise<File | null>;
  /** Gives back the name it got. Another file can have the same one. */
  put(file: File): Promise<string>;
  /** Tells the phone it came from, if it did, what became of it. Before `done`. */
  say(name: string, text: string): Promise<void>;
  /** It is filed, or nobody wants it. */
  done(name: string): Promise<void>;
  onChange(listener: () => void): () => void;
  /** Runs it in only one of several open pages, or two would file the same paper. */
  alone(action: () => Promise<void>): Promise<void>;
}

/** A folder next to the cars. A scanner or another program can put papers there too. */
export const inboxOfApp = ({ inbox, phone }: Desktop): Inbox => ({
  list: () => inbox.list(),
  file: async (name) => {
    const content = await inbox.file(name);
    return content && new File([content], name);
  },
  put: async (file) => inbox.put(file.name, new Uint8Array(await file.arrayBuffer())),
  say: (name, text) => phone.say(name, text),
  done: (name) => inbox.done(name),
  onChange: (listener) => inbox.onChange(listener),
  alone: (action) => action(),
});

/** For the demo, and for a browser that can't keep files. */
export class InboxInMemory implements Inbox {
  readonly #files = new Map<string, { file: File; at: number }>();
  readonly #listeners = new Set<() => void>();

  async list(): Promise<Arrived[]> {
    return [...this.#files].map(([name, { file, at }]) => ({ name, at, size: file.size }));
  }

  async file(name: string): Promise<File | null> {
    return this.#files.get(name)?.file ?? null;
  }

  async put(file: File, taken: readonly string[] = []): Promise<string> {
    const name = freeName(file.name, [...taken, ...this.#files.keys()]);
    this.#files.set(name, { file, at: Date.now() });
    this.#tell();
    return name;
  }

  async say(): Promise<void> {}

  async done(name: string): Promise<void> {
    if (this.#files.delete(name)) this.#tell();
  }

  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  async alone(action: () => Promise<void>): Promise<void> {
    await action();
  }

  #tell(): void {
    for (const listener of this.#listeners) listener();
  }
}

/** In this browser's own storage. */
export function inboxOfBrowser(): Inbox {
  const spare = new InboxInMemory();
  const news = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('glovebox-inbox');
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  news?.addEventListener('message', tell);
  const changed = () => {
    tell();
    news?.postMessage(null);
  };
  const waiting = () => papersHere.waiting().catch(() => []);
  const namesOf = (all: readonly Arrived[]) => all.map(({ name }) => name);
  return {
    list: async () => [...(await waiting()), ...(await spare.list())],
    file: async (name) => (await spare.file(name)) ?? papersHere.waitingFile(name).catch(() => null),
    put: async (file) => {
      try {
        const name = await papersHere.addWaiting(file, namesOf(await spare.list()));
        changed();
        return name;
      } catch {
        // A private window or a full disk. It can still be read, but not after the page is closed.
        return spare.put(file, namesOf(await waiting()));
      }
    },
    say: async () => {},
    done: async (name) => {
      // Another page can have put one of the same name there meanwhile, and that isn't filed yet.
      if (await spare.file(name)) await spare.done(name);
      else await papersHere.removeWaiting(name).catch(() => {});
      changed();
    },
    onChange: (listener) => {
      listeners.add(listener);
      const stop = spare.onChange(listener);
      return () => {
        listeners.delete(listener);
        stop();
      };
    },
    // Without waiting for the other page. It looks again when something changes.
    alone: async (action) => {
      // The page that its owner is looking at has to be the one that tells what became of it.
      if (document.visibilityState !== 'visible') return;
      if (!navigator.locks) return action();
      await navigator.locks.request('glovebox-inbox', { ifAvailable: true }, async (lock) => {
        if (lock) await action();
      });
    },
  };
}

/** 'invoice.pdf', or 'invoice (2).pdf' if that is taken. */
export function freeName(name: string, taken: Iterable<string>): string {
  const all = new Set(taken);
  const [, stem = name, ending = ''] = /^(.+?)(\.[^.]*)?$/s.exec(name || 'Paper') ?? [];
  let free = `${stem}${ending}`;
  for (let number = 2; all.has(free); number += 1) free = `${stem} (${number})${ending}`;
  return free;
}
