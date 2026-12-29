import type { CheckUpOptions } from './checkup.ts';
import { CarError, type Link, type Trouble } from './elm.ts';
import type { PretendCar } from './pretend.ts';
import type { CheckUp } from './records.ts';
import type { Part } from './rust.ts';

/** Check-ups with the Rust core. It asks and understands, this side carries the texts to the adapter and back. See `crates/page/src/live.rs`. */

/** What the core wants to have done or tells about a run. */
type Told = [run: number, what: string, number: number, value: unknown];

export function liveOf(more: Part) {
  const begin = more.of<(options: object) => number>('live', 'begin');
  const told = more.of<(run: number, what: string, number: number, value: string | null) => void>('live', 'told');
  const saidTo = more.of<(adapter: number, text: string) => string[]>('live', 'saidTo');
  const away = more.of<(adapter: number) => void>('live', 'away');
  const runs = new Map<number, (what: string, number: number, value: unknown) => void>();
  more.onTell((text) => {
    const [run, what, number, value] = JSON.parse(text) as Told;
    // The core is in the middle of a call here. The first words of a run also come before anybody knows its number.
    queueMicrotask(() => runs.get(run)?.(what, number, value));
  });

  /** Reads everything once and gives back the record to keep. Sends nothing that changes the car. */
  async function runCheckUp(link: Link, { onProgress, signal, ...options }: CheckUpOptions): Promise<CheckUp> {
    try {
      await more.load();
    } catch (error) {
      await link.close().catch(() => {});
      throw error;
    }
    if (signal?.aborted) {
      await link.close().catch(() => {});
      throw new CarError('cancelled');
    }
    let run = 0;
    const waits = new Map<number, ReturnType<typeof setTimeout>>();
    const tell = (what: string, number = 0, value: string | null = null) => runs.has(run) && told(run, what, number, value);
    const doing = (number: number, action: Promise<void>) => void action.then(() => tell('done', number), (error: unknown) => tell('done', number, error instanceof Error ? error.message : String(error)));
    const stop = () => {
      // First, or it would look as if the connection had dropped.
      tell('stop');
      void link.close();
    };
    link.onText((text) => void tell('text', 0, text));
    link.onClose(() => void tell('closed'));
    try {
      return await new Promise((resolve, reject) => {
        run = begin(options);
        runs.set(run, (what, number, value) => {
          if (what === 'write') doing(number, link.write(value as string));
          else if (what === 'close') doing(number, link.close());
          else if (what === 'wait') waits.set(number, setTimeout(() => (waits.delete(number), tell('done', number)), value as number));
          else if (what === 'never mind') clearTimeout(waits.get(number)), waits.delete(number);
          else if (what === 'progress') onProgress?.(...(value as Parameters<NonNullable<CheckUpOptions['onProgress']>>));
          else if (what === 'finished') resolve(value as CheckUp);
          else {
            const { trouble, message, log } = value as { trouble: Trouble; message: string; log: string[] };
            reject(Object.assign(new CarError(trouble, message), { log }));
          }
        });
        signal?.addEventListener('abort', stop, { once: true });
      });
    } finally {
      signal?.removeEventListener('abort', stop);
      runs.delete(run);
      for (const wait of waits.values()) clearTimeout(wait);
    }
  }

  function adapter(number: number, delay: number): Link {
    let onText: (text: string) => void = () => {};
    let onClose = () => {};
    let isOpen = true;
    const later = (run: () => void) => (delay > 0 ? void setTimeout(run, delay) : queueMicrotask(run));
    return {
      async write(text) {
        if (!isOpen) throw new Error('The pretend adapter is not connected.');
        const pieces = saidTo(number, text);
        later(() => {
          for (const piece of pieces) if (isOpen) onText(piece);
        });
      },
      onText: (listener) => void (onText = listener),
      onClose: (listener) => void (onClose = listener),
      async close() {
        if (!isOpen) return;
        isOpen = false;
        away(number);
        onClose();
      },
    };
  }
  const pretend = more.of<(car: PretendCar) => number>('live', 'pretend');
  const demo = more.of<(id: string) => number>('live', 'demo');
  return {
    runCheckUp,
    /** An adapter with a car on the other end, which exists only in memory. */
    pretendLink: (car: PretendCar, { delay = 0 } = {}): Link => adapter(pretend(car), delay),
    /** The car as it was at its last visit, slow enough to watch. */
    demoLink: (id: string): Link => adapter(demo(id), 45),
  };
}
