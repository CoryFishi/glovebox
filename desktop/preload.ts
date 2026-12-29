import { contextBridge, ipcRenderer } from 'electron';
import { version } from '../package.json';
import type { Desktop } from '../src/web/desktop.ts';
import type { News, Question, Request } from './channels.ts';

/** The page gets exactly this and nothing else of Electron or Node.js. */
const bridge: Desktop = {
  version,
  records: {
    load: () => ask('records.load'),
    save: (changes) => ask('records.save', changes),
    remove: (ids) => ask('records.remove', ids),
    onChange: (listener) => listen('records.changed', () => listener()),
  },
  papers: {
    file: (paper) => ask('papers.file', paper),
    keep: (paper, content) => ask('papers.keep', { paper, content }),
    open: (paper) => ask('papers.open', paper),
  },
  inbox: {
    list: () => ask('inbox.list'),
    file: (name) => ask('inbox.file', name),
    put: (name, content) => ask('inbox.put', { name, content }),
    done: (name) => ask('inbox.done', name),
    show: () => ask('inbox.show'),
    onChange: (listener) => listen('inbox.changed', () => listener()),
  },
  phone: {
    open: () => ask('phone.open'),
    close: () => ask('phone.close'),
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
  bluetooth: {
    onDevices: (listener) => listen('bluetooth.devices', listener),
    pick: (id) => tell('bluetooth.pick', id),
    cancel: () => tell('bluetooth.cancel'),
  },
  claude: {
    isHere: () => ask('claude.here'),
    isReady: () => ask('claude.ready'),
    ask: (question) => ask('claude.ask', question),
  },
  connector: () => ask('connector'),
};

contextBridge.exposeInMainWorld('glovebox', bridge);

async function ask<T>(question: Question, given?: unknown): Promise<T> {
  try {
    return await ipcRenderer.invoke(question, given);
  } catch (error) {
    // Electron puts a line for programmers in front of the reason.
    throw new Error((error as Error).message.replace(/^Error invoking remote method '.*?': (\w*Error: )?/, ''));
  }
}

function tell(request: Request, given?: unknown): void {
  ipcRenderer.send(request, given);
}

function listen<T>(news: News, listener: (value: T) => void): () => void {
  const pass = (_: unknown, value: T) => listener(value);
  ipcRenderer.on(news, pass);
  return () => void ipcRenderer.off(news, pass);
}
