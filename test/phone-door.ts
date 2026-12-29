import { execFileSync, spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { after } from 'node:test';
import type { RecordFolder } from '../desktop/folder.ts';
import type { DoorOptions } from '../desktop/phone.ts';
import type { Firewall } from '../desktop/phone-firewall.ts';

const hidden = { windowsHide: true, encoding: 'utf8' } as const;
execFileSync('cargo', ['build', '--quiet', '--jobs', '6', '-p', 'glovebox-phone', '--example', 'door'], hidden);
const target: string = JSON.parse(execFileSync('cargo', ['metadata', '--format-version=1', '--no-deps'], hidden)).target_directory;
const program = join(target, 'debug', 'examples', process.platform === 'win32' ? 'door.exe' : 'door');
const phones: (() => Promise<void>)[] = [];
after(async () => { await Promise.all(phones.map((finish) => finish())); });

function check(command: object) {
  return JSON.parse(execFileSync(program, [], { ...hidden, input: JSON.stringify(command) + '\n' })).reply;
}

export const readRules = (text: string, name: string): Firewall => check({ do: 'rules', text, name });
export const waysOutIn = (text: string): string[] => check({ do: 'ways', text });
export function pickAddresses(networks: ReturnType<typeof import('node:os').networkInterfaces>, ways: readonly string[]): string[] {
  const cards = Object.entries(networks).flatMap(([name, all = []]) => all.filter((a) => a.family === 'IPv4').map((a) => ({ ...a, name })));
  return check({ do: 'pick', cards, ways });
}

function start(options: Partial<DoorOptions>, folder?: Pick<RecordFolder, 'path'>) {
  if (options.host !== '127.0.0.1') throw new Error('Phone tests only listen on loopback.');
  const child = spawn(program, folder ? [dirname(folder.path)] : [], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  const parts = new Map<string, Buffer[]>();
  const closed = Promise.withResolvers<void>();
  const pending: PromiseWithResolvers<unknown>[] = [];
  const send = (command: object) => child.stdin.write(JSON.stringify(command) + '\n');
  const ask = <T = void>(command: object): Promise<T> => {
    const answer = Promise.withResolvers<unknown>();
    pending.push(answer);
    send(command);
    return answer.promise as Promise<T>;
  };
  const exit = new Promise<void>((resolve) => {
    child.once('close', (code) => {
      for (const answer of pending) answer.reject(new Error(`The door ended early (${code}).`));
      resolve();
    });
  });
  function finish() {
    child.stdin.end();
    return exit;
  }
  // A Phone can open again after close and still knows what it put in the Inbox.
  if (folder) phones.push(finish);
  createInterface({ input: child.stdout }).on('line', async (line) => {
    const { event, reply, name, type, id, data } = JSON.parse(line);
    switch (event) {
      case 'visit':
        options.onVisit?.();
        if (id) send({ do: 'answer', name: id, safe: true });
        return;
      case 'closed':
        options.onClose?.();
        return closed.resolve();
      case 'part': {
        const chunks = parts.get(id) ?? [];
        chunks.push(Buffer.from(data, 'base64'));
        parts.set(id, chunks);
        return;
      }
      case 'take': {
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
      default: pending.shift()?.resolve(reply);
    }
  });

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
