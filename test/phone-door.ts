import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';
import { after } from 'node:test';
import type { RecordFolder } from './folder.ts';
import { example, startExample } from './rust-example.ts';

export interface Arrival {
  id: string;
  name: string;
  type: string;
  bytes: Uint8Array;
}

export interface DoorOptions {
  take(arrival: Arrival): Promise<void>;
  onVisit?: () => void;
  onClose?: () => void;
  host: '127.0.0.1';
}

export interface PhoneNews {
  seen: number;
  isOver: boolean;
  papers: { id: string; name: string; text: string | null }[];
}

export type Door = Awaited<ReturnType<typeof openDoor>>;
type Firewall = 'asks' | 'open' | 'private only' | 'closed';
type Notice =
  | { event: 'visit'; id?: string }
  | { event: 'closed' }
  | { event: 'part'; id: string; data: string }
  | { event: 'take'; id: string; name: string; type: string };

const program = example('glovebox-phone', 'door');
const phones: (() => Promise<void>)[] = [];
after(async () => { await Promise.all(phones.map((finish) => finish())); });

function check(command: object) {
  return JSON.parse(execFileSync(program, [], { windowsHide: true, encoding: 'utf8', input: JSON.stringify(command) + '\n' })).reply;
}

export const readRules = (text: string, name: string): Firewall => check({ do: 'rules', text, name });
export const waysOutIn = (text: string): string[] => check({ do: 'ways', text });
export function pickAddresses(networks: ReturnType<typeof import('node:os').networkInterfaces>, ways: readonly string[]): string[] {
  const cards = Object.entries(networks).flatMap(([name, all = []]) => all.filter((a) => a.family === 'IPv4').map((a) => ({ ...a, name })));
  return check({ do: 'pick', cards, ways });
}

function start(options: Partial<DoorOptions>, folder?: Pick<RecordFolder, 'path'>) {
  if (options.host !== '127.0.0.1') throw new Error('Phone tests only listen on loopback.');
  const parts = new Map<string, Buffer[]>();
  const closed = Promise.withResolvers<void>();
  const { ask, send, finish } = startExample<Notice>(program, folder ? [dirname(folder.path)] : [], async (notice) => {
    switch (notice.event) {
      case 'visit':
        options.onVisit?.();
        if (notice.id) send({ do: 'answer', name: notice.id, safe: true });
        return;
      case 'closed':
        options.onClose?.();
        return closed.resolve();
      case 'part': {
        const { id, data } = notice;
        const chunks = parts.get(id) ?? [];
        chunks.push(Buffer.from(data, 'base64'));
        parts.set(id, chunks);
        return;
      }
      case 'take': {
        const { id, name, type } = notice;
        const bytes = Buffer.concat(parts.get(id) ?? []);
        parts.delete(id);
        try {
          await options.take!({ id, name, type, bytes });
          send({ do: 'answer', name: id, safe: true });
        } catch {
          send({ do: 'answer', name: id, safe: false });
        }
        return;
      }
    }
  });
  // A Phone can open again after close and still knows what it put in the Inbox.
  if (folder) phones.push(finish);

  let closing: Promise<void> | undefined;
  return {
    open: () => ask<string[]>({ do: 'open' }),
    async advance(ms: number) {
      if (await ask<boolean>({ do: 'advance', ms })) await closed.promise;
    },
    say: (name: string, text: string) => closing ?? ask({ do: 'say', name, text }),
    forget: (name: string) => void ask({ do: 'forget', name }),
    close: () => folder ? ask({ do: 'close' }) : (closing ??= ask({ do: 'close' }).then(finish)),
  };
}

export async function openDoor(options: DoorOptions) {
  const door = start(options);
  const [address = '', ...others] = await door.open();
  return { address, others, say: door.say, close: door.close, advance: door.advance };
}

export function offerPhone(folder: Pick<RecordFolder, 'path'>, options: Omit<DoorOptions, 'take'>) {
  return start(options, folder);
}
