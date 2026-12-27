import { CarError, type Elm } from './elm.ts';
import { isCan, parseReply, toHex, type Answer } from './frames.ts';

/**
 * 'classic' is the OBD-II of US cars since 1996. 'newer' is SAE J1979-2, also
 * called OBD on UDS, which takes its place from model year 2027 and is already
 * in some 2025 and 2026 cars.
 */
export type Standard = 'classic' | 'newer';

const BUSY = 0x21;
const STILL_WORKING = 0x78;
const TRIES = 3;

/** How many bytes at the start of an answer only repeat the question. */
const ECHO: Record<string, number> = { '01': 2, '02': 3, '03': 1, '07': 1, '0A': 1, '09': 2, '22': 3, '19': 2 };

export class Car {
  readonly elm: Elm;
  readonly adapter: string;
  protocol = '0';
  standard: Standard = 'classic';
  /** The readings each computer says it can give. */
  readonly #offers = new Map<string, Set<number>>();

  private constructor(elm: Elm, adapter: string) {
    this.elm = elm;
    this.adapter = adapter;
  }

  /** Wakes the adapter up. Doesn't touch the car yet. */
  static async open(elm: Elm): Promise<Car> {
    let hello: string[] = [];
    for (let i = 0; i < 2 && hello.length === 0; i++) hello = await elm.send('ATZ', { timeout: 5000 });
    if (hello.length === 0) throw new CarError('silent');
    for (const command of ['ATE0', 'ATL0', 'ATS1', 'ATH1', 'ATAT1']) await elm.send(command);
    return new Car(elm, hello.find((line) => /ELM|OBD|STN|V\d/.test(line)) ?? hello.at(-1) ?? 'unknown');
  }

  /**
   * Finds out how to talk to the car. US cars since 2008 use CAN with short (6)
   * or long (7) addresses, so those come first, in both standards. The adapter's
   * own search only knows the classic question, so a car that speaks just the
   * newer standard would never be found by it. It is still the way to find
   * anything older.
   */
  async find(): Promise<void> {
    for (const protocol of ['6', '7']) {
      await this.elm.send(`ATSP${protocol}`);
      this.protocol = protocol;
      for (const [standard, question] of [
        ['classic', '0100'],
        ['newer', '22F810'],
        ['newer', '22F400'],
      ] as const) {
        this.standard = standard;
        if ((await this.ask(question, 8000)).length > 0) return this.#listOffers();
      }
    }

    this.standard = 'classic';
    await this.elm.send('ATSP0');
    // The search can take a while. Until it is done the protocol is unknown, so
    // the answer itself can't be read yet.
    const found = await this.elm.send('0100', { timeout: 25_000 });
    if (found.some((line) => line.replaceAll(' ', '').includes('4100'))) {
      const [number = ''] = await this.elm.send('ATDPN');
      this.protocol = number.replace(/^A(?=.)/, '');
      return this.#listOffers();
    }
    throw new CarError('no-car');
  }

  /**
   * Asks one question and returns what each computer answered, without the
   * bytes that repeat the question. Refusals and silence give no answer.
   */
  async ask(question: string, timeout = 4000, hide = false): Promise<Answer[]> {
    const service = Number.parseInt(question.slice(0, 2), 16);
    const echoLength = ECHO[question.slice(0, 2)] ?? 1;
    const echo = toHex(service + 0x40) + question.slice(2, echoLength * 2);
    let best: Answer[] = [];

    for (let attempt = 1; attempt <= TRIES; attempt++) {
      const reply = parseReply(await this.elm.send(question, { timeout, hide }), this.protocol);
      const answers = reply.answers
        .filter(({ data }) => data.slice(0, echoLength).map(toHex).join('') === echo)
        .map(({ computer, data }) => ({ computer, data: data.slice(echoLength) }));
      if (answers.length > best.length) best = answers;
      const wait = reply.answers.some(
        ({ data }) => data[0] === 0x7f && (data[2] === BUSY || data[2] === STILL_WORKING),
      );
      if (!reply.damaged && !wait) return answers;
      // While looking for the car, an error only means that this isn't the way in.
      if (this.#offers.size === 0) return answers;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return best;
  }

  /** The computer that gives the most readings, which is the engine's. */
  get engine(): string {
    let engine = '';
    for (const [computer, pids] of this.#offers) {
      if (pids.size > (this.#offers.get(engine)?.size ?? 0)) engine = computer;
    }
    return engine;
  }

  offers(pid: number): boolean {
    return this.#offers.get(this.engine)?.has(pid) ?? false;
  }

  /** One live value from the engine's computer, as raw bytes. */
  async read(pid: number): Promise<number[] | null> {
    const answers = await this.ask(this.#question('01', '22F4', pid));
    return answers.find(({ computer }) => computer === this.engine)?.data ?? null;
  }

  /** The same value from every computer that has it. */
  readAll(pid: number): Promise<Answer[]> {
    // In the newer standard the status bytes (0101) moved to another block.
    return this.ask(pid === 0x01 ? this.#question('01', '22F5', pid) : this.#question('01', '22F4', pid));
  }

  /** Car information such as the VIN (02) or software numbers (04). */
  info(type: number, hide = false): Promise<Answer[]> {
    return this.ask(this.#question('09', '22F8', type), 6000, hide);
  }

  get isCan(): boolean {
    return isCan(this.protocol);
  }

  /** Leaves the adapter the way other apps expect to find it. */
  async close(): Promise<void> {
    try {
      await this.elm.send('ATSP0', { timeout: 1000 });
    } catch {
      // The connection may already be gone, and then there is nothing to tidy.
    }
    await this.elm.close();
  }

  #question(classic: string, newer: string, item: number): string {
    return (this.standard === 'classic' ? classic : newer) + toHex(item);
  }

  async #listOffers(): Promise<void> {
    for (let base = 0; base <= 0xe0; base += 0x20) {
      let more = false;
      for (const { computer, data } of await this.ask(this.#question('01', '22F4', base), 8000)) {
        const pids = this.#offers.get(computer) ?? new Set<number>();
        for (let bit = 0; bit < 32; bit++) {
          if (((data[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1) pids.add(base + bit + 1);
        }
        this.#offers.set(computer, pids);
        more ||= pids.has(base + 0x20);
      }
      if (!more) break;
    }
    if (this.engine === '') throw new CarError('no-car');
  }
}
