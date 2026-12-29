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
