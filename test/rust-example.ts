import { execFileSync, spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const hidden = { windowsHide: true, encoding: 'utf8' } as const;
const target: string = JSON.parse(execFileSync('cargo', ['metadata', '--format-version=1', '--no-deps'], hidden)).target_directory;

/** Once when the test file loads, however many times it starts the program. */
export function example(crate: string, name: string) {
  execFileSync('cargo', ['build', '--quiet', '--jobs', '6', '-p', crate, '--example', name], { ...hidden, stdio: 'inherit' });
  return join(target, 'debug', 'examples', process.platform === 'win32' ? name + '.exe' : name);
}

/** Replies in order, with news from the program in between. */
export function startExample<Event>(program: string, args: string[], onEvent: (event: Event) => void) {
  const child = spawn(program, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  const pending: PromiseWithResolvers<unknown>[] = [];
  const send = (command: object | boolean) => child.stdin.write(JSON.stringify(command) + '\n');
  const ask = <T = void>(command: object): Promise<T> => {
    if (child.exitCode !== null || child.signalCode) return Promise.reject(new Error(`${program} has already stopped.`));
    const answer = Promise.withResolvers<unknown>();
    pending.push(answer);
    send(command);
    return answer.promise as Promise<T>;
  };
  const exit = new Promise<number | null>((resolve) => {
    child.once('close', (code) => {
      for (const answer of pending) answer.reject(new Error(`${program} ended early (${code}).`));
      resolve(code);
    });
  });
  createInterface({ input: child.stdout }).on('line', (line) => {
    const message = JSON.parse(line);
    if (message.event) return onEvent(message);
    const answer = pending.shift();
    if (message.error) answer?.reject(new Error(message.error));
    else answer?.resolve(message.reply);
  });
  async function finish() {
    child.stdin.end();
    const code = await exit;
    if (code !== 0) throw new Error(`${program} ended early (${code}).`);
  }
  return { ask, send, finish };
}
