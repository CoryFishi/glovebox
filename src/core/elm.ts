import { assertReadOnly } from './guard.ts';

/** A connection to an adapter: a real one over Bluetooth, or a pretend one. */
export interface Link {
  write(text: string): Promise<void>;
  onText(listener: (text: string) => void): void;
  onClose(listener: () => void): void;
  close(): Promise<void>;
}

export type Trouble =
  /** This device has no Bluetooth, or it is switched off. */
  | 'no-bluetooth'
  /** No connection to the adapter, or it dropped. */
  | 'disconnected'
  /** The adapter is connected but doesn't reply. */
  | 'silent'
  /** The adapter works, the car doesn't answer. */
  | 'no-car'
  /** The chosen Bluetooth device isn't an adapter Glovebox can talk to. */
  | 'not-an-adapter'
  | 'cancelled';

export class CarError extends Error {
  readonly trouble: Trouble;
  /** The conversation up to the error, for a bug report. */
  log: string[] = [];
  constructor(trouble: Trouble, message: string = trouble) {
    super(message);
    this.name = 'CarError';
    this.trouble = trouble;
  }
}

const MAX_SILENCES = 3;

/** Speaks to an ELM327-style adapter, one command at a time. */
export class Elm {
  /** The conversation so far, for bug reports. Never contains a full VIN. */
  readonly log: string[] = [];
  /** Set to stop logging, once the rest would only be repetition. */
  quiet = false;
  readonly #link: Link;
  #text = '';
  #open = true;
  #silences = 0;
  #settle: ((reply: string | null) => void) | null = null;

  constructor(link: Link) {
    this.#link = link;
    link.onText((text) => {
      this.#text += text;
      const end = this.#text.indexOf('>');
      if (end >= 0) this.#settle?.(this.#text.slice(0, end));
    });
    link.onClose(() => {
      this.#open = false;
      this.#settle?.(null);
    });
  }

  /**
   * Sends one command and returns the lines of the reply. No reply gives an
   * empty list, until it has happened three times in a row.
   */
  async send(command: string, options: { timeout?: number; hide?: boolean } = {}): Promise<string[]> {
    assertReadOnly(command);
    const reply = await this.#exchange(`${command}\r`, options.timeout ?? 4000);
    if (!this.quiet || reply === null) this.log.push(`> ${command}`);
    if (reply === null) {
      this.log.push('< (no reply)');
      this.#silences += 1;
      if (this.#silences >= MAX_SILENCES) throw new CarError('silent');
      // A space stops whatever the adapter is still busy with. A bare return
      // would make it repeat the last command.
      await this.#exchange(' ', 1000);
      return [];
    }
    this.#silences = 0;
    const lines = reply
      .replaceAll('\0', '')
      .split(/[\r\n]+/)
      .map((line) => line.trim().toUpperCase())
      .filter((line) => line !== '' && line !== command);
    if (options.hide) this.log.push('< (hidden: contains the VIN)');
    else if (!this.quiet) this.log.push(...lines.map((line) => `< ${line}`));
    return lines;
  }

  close(): Promise<void> {
    return this.#link.close();
  }

  async #exchange(text: string, timeout: number): Promise<string | null> {
    if (!this.#open) throw new CarError('disconnected');
    this.#text = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reply = await new Promise<string | null>((resolve, reject) => {
      this.#settle = resolve;
      timer = setTimeout(() => resolve(null), timeout);
      this.#link.write(text).catch((error: unknown) => {
        this.log.push(`! ${error instanceof Error ? error.message : String(error)}`);
        reject(new CarError('disconnected'));
      });
    }).finally(() => {
      clearTimeout(timer);
      this.#settle = null;
    });
    if (!this.#open) throw new CarError('disconnected');
    return reply;
  }
}
