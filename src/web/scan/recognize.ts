import type { Piece } from '../../core/records.ts';

/** How far a page has to be turned clockwise to stand upright. */
export type Turn = 0 | 90 | 180 | 270;

export interface Read {
  /** Where they are on the upright page. Empty if there is nothing to read. */
  pieces: Piece[];
  turned: Turn;
}

/** The networks, as `tools/reading/fetch.mjs` names them. */
const NETWORKS = { glance: 'glance-e5032ec2.onnx', find: 'find-d70a130d.onnx', read: 'read-bd2e77de.onnx', readAgain: 'read-again-d283e982.onnx' };

/** `loading`: the reader itself isn't there, so no other photo can be read either. `picture`: this one can't be read. */
export class CantRead extends Error {
  readonly why: 'loading' | 'picture';

  constructor(why: 'loading' | 'picture', cause?: unknown) {
    super(`The reader failed: ${why}`, { cause });
    this.why = why;
  }
}

/** Where the reading happens. It takes up to 800 megabytes, so it only stays as long as somebody may need it. */
let reader: Worker | undefined;
let rest: ReturnType<typeof setTimeout> | undefined;
/** Ends when everything that was asked for so far is read. */
let line: Promise<unknown> = Promise.resolve();

/** Reads the print in a picture, on this device. `page` goes into the pieces. It leaves the picture open. Throws `CantRead`. */
export function recognize(picture: ImageBitmap, page: number, signal?: AbortSignal): Promise<Read> {
  const read = line.then(() => readNow(picture, page, signal));
  line = read.catch(() => {}).then(restLater);
  return read;
}

/** Gets everything ready while the owner is still choosing a file. */
export function wakeReader(): void {
  line = line.then(awake).then(restLater, () => {});
}

async function readNow(picture: ImageBitmap, page: number, signal?: AbortSignal): Promise<Read> {
  signal?.throwIfAborted();
  const worker = awake();
  const done = new AbortController();
  try {
    return await new Promise<Read>((resolve, reject) => {
      worker.addEventListener('message', ({ data }) => (data.failed ? reject(new CantRead(data.failed === 'loading' ? 'loading' : 'picture', data.why)) : resolve(data)), done);
      worker.addEventListener('error', ({ message }) => reject(new CantRead('loading', message)), done);
      signal?.addEventListener('abort', () => reject(signal.reason), done);
      worker.postMessage({ picture, page });
    });
  } catch (error) {
    // This stops it in the middle of its work, and what went wrong can't last. A new one is there in less than a second.
    sleep();
    throw error;
  } finally {
    done.abort();
  }
}

function awake(): Worker {
  clearTimeout(rest);
  if (reader) return reader;
  reader = new Worker(new URL('./recognize-worker.ts', import.meta.url), { type: 'module' });
  reader.addEventListener('error', sleep);
  reader.postMessage(Object.fromEntries(Object.entries(NETWORKS).map(([does, file]) => [does, new URL(`scan/ocr/${file}`, document.baseURI).href])));
  return reader;
}

function restLater(): void {
  clearTimeout(rest);
  rest = setTimeout(sleep, 60_000);
}

function sleep(): void {
  reader?.terminate();
  reader = undefined;
}
