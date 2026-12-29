import { fakeDevice, type FakeAdapter } from './fake-bluetooth.ts';

/** Takes the place of what a test can't use in a browser. Loaded into the page before everything else. */
export interface StandIns {
  plugIn(adapter: FakeAdapter): void;
  /** What the page has copied. The real clipboard belongs to whoever runs the tests. */
  copied: string;
  /** Everything in the chosen folder, by path. */
  files(): Promise<Record<string, string>>;
  /** The same for files that aren't texts. */
  bytes(): Promise<Record<string, Uint8Array>>;
  write(path: string, content: string | Uint8Array<ArrayBuffer>): Promise<void>;
  remove(path: string): Promise<void>;
}

declare global {
  interface Window {
    standIns: StandIns;
  }
}

/** A folder inside the browser, because the real picker is a window of the operating system. */
const pick = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Cars', { create: true });

async function* walk(folder: FileSystemDirectoryHandle, path = ''): AsyncGenerator<[path: string, file: File]> {
  for await (const [name, entry] of folder.entries()) {
    if (entry.kind === 'directory') yield* walk(entry as FileSystemDirectoryHandle, `${path}${name}/`);
    else yield [path + name, await (entry as FileSystemFileHandle).getFile()];
  }
}

/** While a file is written, Chrome keeps a draft next to it and then swaps the two. The folder has to be read again if that happens in between. */
async function readAll<Content>(read: (file: File) => Promise<Content>): Promise<Record<string, Content>> {
  for (;;) {
    try {
      const found: Record<string, Content> = {};
      for await (const [path, file] of walk(await pick())) found[path] = await read(file);
      return found;
    } catch (error) {
      if (!(error instanceof DOMException && ['NotFoundError', 'NotReadableError'].includes(error.name))) throw error;
    }
  }
}

// The browser's own empty start page gets this script too, but can't do any of it.
if (isSecureContext) {
  window.standIns = {
    plugIn(adapter) {
      const device = fakeDevice(adapter);
      const bluetooth = { requestDevice: async () => device, getAvailability: async () => true };
      Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: bluetooth });
    },
    copied: '',
    files: () => readAll((file) => file.text()),
    bytes: () => readAll(async (file) => new Uint8Array(await file.arrayBuffer())),
    async write(path, content) {
      const [folder = '', file = ''] = path.split('/');
      const handle = await (await (await pick()).getDirectoryHandle(folder, { create: true })).getFileHandle(file, { create: true });
      const writer = await handle.createWritable();
      await writer.write(content);
      await writer.close();
    },
    async remove(path) {
      const [folder = '', file = ''] = path.split('/');
      await (await (await pick()).getDirectoryHandle(folder)).removeEntry(file);
    },
  };

  window.showDirectoryPicker = pick;
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void (window.standIns.copied = text) } });

  // Browsers forget the permission for a folder when they are closed. Setting "locked" does the same.
  Object.assign(FileSystemHandle.prototype, {
    queryPermission: async () => (localStorage.getItem('locked') ? 'prompt' : 'granted'),
    requestPermission: async () => {
      localStorage.removeItem('locked');
      return 'granted';
    },
  });
}
