import { join } from 'node:path';
import { INBOX } from '../src/core/records.ts';
import type { RecordFolder } from './folder.ts';
import { addTo } from './inbox.ts';
import { openDoor, type Arrival, type Door, type DoorOptions } from './phone.ts';

/** Lets the owner's phone put photos into the Inbox, for as long as the page shows the code. */
export function offerPhone(folder: Pick<RecordFolder, 'path' | 'inTurn'>, options: Omit<DoorOptions, 'take'>) {
  let door: Promise<Door> | null = null;
  /** What came from a phone and is still in the Inbox, with the ids for `say`. The same photo can have been sent twice. */
  const sent = new Map<string, string[]>();

  // The owner could be moving the folder somewhere else, so this waits for its turn.
  const take = ({ id, name, type, bytes }: Arrival) =>
    folder.inTurn(async () => {
      // With another ending the Inbox could take it for something that is only passing through, such as a .tmp file.
      const whole = /\.(jpe?g|png|webp|gif|bmp|avif|pdf)$/i.test(name) ? name : `${name}.${type.split('/')[1]}`;
      // Not with `put` of the Inbox, which takes it for a copy. Phones don't keep a photo that was taken on a page.
      const given = await addTo(join(folder.path, INBOX), whole, bytes);
      sent.set(given, [...(sent.get(given) ?? []), id]);
    });

  async function close(): Promise<void> {
    const last = door;
    door = null;
    await last?.then((it) => it.close(), () => {});
  }

  return {
    /** Gives back the addresses for the code, the most likely one first. A code from before is no longer good. */
    async open(): Promise<string[]> {
      void close();
      door = openDoor({ ...options, take });
      const { address, others } = await door;
      return [address, ...others];
    },
    close,
    /** Tells the phone what became of a paper in the Inbox. If it didn't come from a phone, nothing happens. */
    async say(name: string, text: string): Promise<void> {
      const ids = sent.get(name) ?? [];
      const open = await door?.catch(() => null);
      for (const id of ids) open?.say(id, text);
    },
    /** It isn't in the Inbox any more, and the next one can have the same name. */
    forget(name: string): void {
      sent.delete(name);
    },
  };
}
