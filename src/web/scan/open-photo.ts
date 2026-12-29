import { CantOpen, type Opened } from './open-kind.ts';

/** What the worker of a photo can be asked for. */
export type Ask =
  | { do: 'open'; photo: Blob; type: string; heic: string }
  | { do: 'draw'; longest: number }
  | { do: 'keep'; turned: number };

const notLoaded = (why: string) => new Error(`A part of Glovebox didn’t load: ${why}`);

/** Everything about a photo happens in a worker, because each step works through millions of pixels. */
export async function openPhoto(photo: Blob, type: string): Promise<Opened> {
  const worker = new Worker(new URL('./open-photo-worker.ts', import.meta.url), { type: 'module' });
  const close = () => worker.terminate();
  const ask = <Answer>(what: Ask) =>
    new Promise<Answer>((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = ({ data }) => ('answer' in data ? resolve(data.answer) : reject(data.isMissing ? notLoaded(data.error) : new CantOpen('damaged')));
      worker.addEventListener('error', ({ message }) => reject(notLoaded(message)), { once: true });
      worker.postMessage({ ...what, port: port2 }, [port2]);
    });
  try {
    await ask({ do: 'open', photo, type, heic: new URL('scan/heic/libheif.js', document.baseURI).href });
  } catch (error) {
    close();
    throw error;
  }
  return {
    pages: [{ words: async () => null, draw: (longest) => ask({ do: 'draw', longest }) }],
    keep: (turned) => ask({ do: 'keep', turned }),
    close,
  };
}
