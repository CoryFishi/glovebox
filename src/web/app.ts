import { Channel, invoke } from '@tauri-apps/api/core';
import { version } from '../../package.json';
import { CarError, type Link } from '../core/elm.ts';
import type { Desktop, Device } from './desktop.ts';

/** How the page talks to the desktop app. The other side is `crates/app/src/answers.rs`. */

type News =
  | 'records.changed'
  | 'inbox.changed'
  | 'phone.here'
  | 'phone.closed'
  | 'bluetooth.devices'
  | 'bluetooth.text'
  | 'bluetooth.closed'
  | 'window.resized';

export function desktopApp(): Desktop {
  const listeners = new Map<News, Set<(value: never) => void>>();
  /** Gives back how to stop listening. */
  function listen<T>(news: News, listener: (value: T) => void): () => void {
    const all = listeners.get(news) ?? new Set();
    listeners.set(news, all.add(listener));
    return () => void all.delete(listener);
  }
  void invoke('listen', { page: new Channel(([news, value]: [News, never]) => listeners.get(news)?.forEach((listener) => listener(value))) });

  let around: Device[] = [];
  let cancelled = false;
  listen<Device[]>('bluetooth.devices', (devices) => {
    // Cancel may have reached a worker before the search did. The first list confirms it has started.
    if (cancelled) void ask('bluetooth.cancel');
    else around = devices;
  });
  // Workers may pick up two consecutive requests in either order. Finish opening before closing that same code.
  let phone = Promise.resolve();
  function inOrder<T>(question: string) {
    const answer = phone.then(() => ask<T>(question));
    phone = answer.then(() => {}, () => {});
    return answer;
  }
  // A late answer to the previous page must not match a new connection.
  let connections = crypto.getRandomValues(new Uint32Array(1))[0]!;

  async function connect(id: string, signal?: AbortSignal): Promise<Link> {
    const number = (connections = (connections + 1) >>> 0);
    const close = () => ask<void>('bluetooth.close', { number });
    const hangUp = () => void close();
    signal?.addEventListener('abort', hangUp, { once: true });
    /** Only what is meant for this connection. */
    const hear = <T extends { number: number }>(news: News, listener: (value: T) => void) => listen<T>(news, (value) => value.number === number && listener(value));
    try {
      signal?.throwIfAborted();
      await ask('bluetooth.connect', { number, id });
      if (signal?.aborted) {
        await close();
        throw new CarError('cancelled');
      }
    } catch (error) {
      if (signal?.aborted) throw new CarError('cancelled');
      const { message } = error as Error;
      throw message === 'not-an-adapter' ? new CarError(message) : new CarError('disconnected', message);
    } finally {
      signal?.removeEventListener('abort', hangUp);
    }
    const stop = new Set<() => void>();
    const gone = () => {
      for (const off of stop) off();
      stop.clear();
    };
    stop.add(hear('bluetooth.closed', gone));
    return {
      write: (text) => ask('bluetooth.write', { number, text }),
      onText: (listener) => void stop.add(hear<{ number: number; text: string }>('bluetooth.text', ({ text }) => listener(text))),
      onClose: (listener) => {
        const off = hear('bluetooth.closed', () => {
          off();
          listener();
        });
      },
      close,
    };
  }

  return Object.freeze<Desktop>({
    version,
    records: {
      load: () => ask('records.load'),
      save: (changes) => ask('records.save', changes),
      remove: (ids) => ask('records.remove', ids),
      onChange: (listener) => listen('records.changed', () => listener()),
    },
    papers: {
      file: (paper) => askForFile('papers.file', paper),
      keep: (paper, content) => ask('papers.keep', { paper }, content),
      open: (paper) => ask('papers.open', paper),
    },
    inbox: {
      list: () => ask('inbox.list'),
      file: (name) => askForFile('inbox.file', name),
      put: (name, content) => ask('inbox.put', { name }, content),
      done: (name) => ask('inbox.done', name),
      show: () => ask('inbox.show'),
      onChange: (listener) => listen('inbox.changed', () => listener()),
    },
    phone: {
      open: () => inOrder<string[]>('phone.open'),
      close: () => inOrder<void>('phone.close'),
      say: (name, text) => ask('phone.say', { name, text }),
      firewall: () => ask('phone.firewall'),
      onVisit: (listener) => listen('phone.here', () => listener()),
      onClose: (listener) => listen('phone.closed', () => listener()),
    },
    folder: {
      path: () => ask('folder.path'),
      show: () => ask('folder.show'),
      choose: () => ask('folder.choose'),
    },
    saveCopy: (name, content) => ask('copy.save', { name }, content),
    bluetooth: {
      async search(everything) {
        around = [];
        cancelled = false;
        return ask<string | null>('bluetooth.search', everything).catch((error: Error) => {
          throw error.message === 'no-bluetooth' ? new CarError(error.message) : error;
        });
      },
      onDevices(listener) {
        // Something can have been found before there was a list to show it.
        listener(around);
        return listen('bluetooth.devices', listener);
      },
      pick: (id) => void ask('bluetooth.pick', id),
      cancel() {
        cancelled = true;
        void ask('bluetooth.cancel');
      },
      connect,
    },
    claude: {
      isHere: () => ask('claude.here'),
      isReady: () => ask('claude.ready'),
      ask: (question) => ask('claude.ask', question),
    },
    connector: () => ask('connector'),
    window: {
      minimize: () => void ask('window.minimize'),
      maximize: () => void ask('window.maximize'),
      close: () => void ask('window.close'),
      isMaximized: () => ask('window.is maximized'),
      onResize: (listener) => listen('window.resized', listener),
    },
  });
}

/** The question goes into the head of the message, so that the content of a file can be all of the rest. */
async function ask<T>(question: string, given?: unknown, content?: Uint8Array): Promise<T> {
  const headers = { 'glovebox-question': question, ...(content instanceof Uint8Array && { 'glovebox-given': encodeURIComponent(JSON.stringify(given)) }) };
  return invoke<T>('ask', content instanceof Uint8Array ? content : { given: given ?? null }, { headers }).catch((reason: unknown) => {
    throw new Error(String(reason));
  });
}

async function askForFile(question: string, given: unknown): Promise<Uint8Array<ArrayBuffer> | null> {
  const content = await ask<ArrayBuffer | null>(question, given);
  return content && new Uint8Array(content);
}
