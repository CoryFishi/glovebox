/**
 * The way into the Rust core. `crates/page` is the other side: values travel as JSON through the memory of the
 * WebAssembly, and what JSON has no word for is an object with one field, such as `{ $date: … }`.
 */

type Call = (...given: never[]) => unknown;
interface Exports {
  memory: WebAssembly.Memory;
  start(): void;
  room(length: number): number;
  hand(length: number): number;
  call(): number;
  answer(): number;
  keep(): void;
  forget(number: number): void;
}

const encoder = new TextEncoder();
// It would swallow a mark at the start of a text otherwise.
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
const isRecord = (value: object) => 'kind' in value && 'id' in value && 'at' in value && typeof value.kind === 'string' && typeof value.id === 'string';

/** Tests run in Node, which fetches no files. There one file has everything. */
const isNode = (file: URL) => file.protocol === 'file:';
const compiled = new Map<string, WebAssembly.Module>();
function moduleInNode(file: URL): WebAssembly.Module {
  const all = new URL('all.wasm', file).href;
  const module = compiled.get(all) ?? new WebAssembly.Module(process.getBuiltinModule('node:fs').readFileSync(new URL(all)));
  compiled.set(all, module);
  return module;
}

/** What the Rust side asks for, see `js/host.rs`. */
function asked(memory: () => WebAssembly.Memory, onTell: (text: string) => void) {
  const patterns: { first: RegExp; all: RegExp; groups: RegExp | null }[] = [];
  // One that is empty is never handed over.
  const texts: string[] = Array(257).fill('');
  let answer: Uint8Array = new Uint8Array();
  const read = (at: number, length: number) => decoder.decode(new Uint8Array(memory().buffer, at, length));
  function placesOf(found: RegExpExecArray, groups: RegExp | null): number[] {
    if (!groups) return [found.index, found.index + found[0].length];
    groups.lastIndex = found.index;
    return groups.exec(found.input)!.indices!.flatMap((ends) => ends ?? [-1, -1]);
  }
  return {
    now: () => Date.now(),
    offset: (moment: number) => new Date(moment).getTimezoneOffset() * -60_000,
    from_local(moment: number) {
      const day = new Date(moment);
      return new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), day.getUTCHours(), day.getUTCMinutes(), day.getUTCSeconds(), day.getUTCMilliseconds()).getTime();
    },
    pow: Math.pow,
    ln: Math.log,
    sin: Math.sin,
    hypot: Math.hypot,
    compare: (a: number, aLength: number, b: number, bLength: number) => read(a, aLength).localeCompare(read(b, bLength), 'en-US'),
    normalize(at: number, length: number, form: number, withoutMarks: number) {
      const text = read(at, length).normalize(['NFC', 'NFD', 'NFKC', 'NFKD'][form]);
      answer = encoder.encode(withoutMarks ? text.replace(/\p{M}/gu, '') : text);
      return answer.length;
    },
    decode(at: number, length: number, charset: number, charsetLength: number, fatal: number) {
      try {
        answer = encoder.encode(new TextDecoder(read(charset, charsetLength), { fatal: fatal !== 0 }).decode(new Uint8Array(memory().buffer, at, length)));
        return answer.length;
      } catch {
        // An unknown charset, or bytes that don't fit it.
        return -1;
      }
    },
    take: (at: number) => new Uint8Array(memory().buffer, at, answer.length).set(answer),
    pattern(number: number, at: number, length: number, flagsAt: number, flagsLength: number) {
      const source = read(at, length), flags = read(flagsAt, flagsLength);
      const groups = new RegExp(`${source}|`, flags).exec('')!.length;
      // One that tells the places of its groups is slow, so it only looks where another one has found something.
      patterns[number] = { first: new RegExp(source, flags), all: new RegExp(source, `${flags}g`), groups: groups > 1 ? new RegExp(source, `${flags}gd`) : null };
      return groups;
    },
    text: (place: number, at: number, length: number) => void (texts[place] = read(at, length)),
    test: (pattern: number, place: number) => Number(patterns[pattern]!.first.test(texts[place]!)),
    find(pattern: number, place: number, from: number, all: number) {
      const { all: exact, groups } = patterns[pattern]!, text = texts[place]!;
      exact.lastIndex = from;
      const places: number[] = [];
      // `matchAll` would copy the pattern each time, and a copy has to be compiled anew.
      for (let found = exact.exec(text); found; found = all ? exact.exec(text) : null) {
        places.push(...placesOf(found, groups));
        // After an empty find it would stay where it is.
        if (found[0] === '') exact.lastIndex += exact.unicode && text.codePointAt(found.index)! > 0xffff ? 2 : 1;
      }
      answer = new Uint8Array(Int32Array.from(places).buffer);
      return answer.length;
    },
    tell: (at: number, length: number) => onTell(read(at, length)),
    failed(at: number, length: number): never {
      throw new Error(read(at, length));
    },
  };
}

/** One WebAssembly file with a part of the core. */
export interface Part {
  /** Loads it. Nothing can be called before that is done, except in Node. */
  load(): Promise<void>;
  isLoaded(): boolean;
  /** The function `name` of `src/core/{module}`. */
  of<F extends Call>(module: string, name: string): F;
  /** The same for one that may take its time. It loads what it needs by itself. */
  later<F extends (...given: never[]) => Promise<unknown>>(module: string, name: string): F;
  /** The constant `name`. */
  constant<T>(module: string, name: string): T;
  /** Hears what a check-up wants to have done, see `live.ts`. */
  onTell(listener: (text: string) => void): void;
}

/** With `once`, each call gets a memory of its own, which is gone afterwards. WebAssembly never gives any back otherwise. */
export function part(file: URL, { once = false } = {}): Part {
  let rust: Exports | undefined;
  let module: Promise<WebAssembly.Module> | undefined;
  let ready: WebAssembly.Module | undefined;
  let tell: (text: string) => void = () => {};

  let numbers = new WeakMap<object, number>();
  const kept = new Map<number, WeakRef<object>>();
  const gone = new FinalizationRegistry((number: number) => {
    kept.delete(number);
    // With `once` it can be gone already.
    rust?.forget(number);
  });
  let last = 0;
  let toKeep: string[] = [];

  /** Every record goes over once. After that its number says it, see `same.rs`. */
  function numberOf(record: object): number {
    const known = numbers.get(record);
    if (known) return known;
    const number = ++last;
    numbers.set(record, number);
    kept.set(number, new WeakRef(record));
    gone.register(record, number);
    toKeep.push(`[${number},${plain(record)}]`);
    return number;
  }
  /** What is in a record is the owner's, and maybe from a newer version. Nothing in it means anything here, whatever it looks like. */
  const plain = (record: object) => JSON.stringify(record, (_, one: unknown) => (typeof one === 'string' ? one.toWellFormed() : one));
  function fieldsOf(value: object): string {
    let out = '';
    for (const [name, one] of Object.entries(value)) if (one !== undefined && typeof one !== 'function') out += `${out && ','}${JSON.stringify(name)}:${written(one)}`;
    return `{${out}}`;
  }
  function written(value: unknown): string {
    if (value === undefined) return '{"$undef":true}';
    if (typeof value === 'number' && !Number.isFinite(value)) return `{"$num":"${value}"}`;
    // Half of a character has no place in UTF-8.
    if (typeof value === 'string') return JSON.stringify(value.toWellFormed());
    if (typeof value !== 'object' || value === null) return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(written).join()}]`;
    if (value instanceof Date) return `{"$date":${JSON.stringify(value.getTime())}}`;
    if (value instanceof Uint8Array) return `{"$bytes":${handed(value)}}`;
    if (value instanceof Map) return `{"$map":${written([...value])}}`;
    if (value instanceof Set) return `{"$set":${written([...value])}}`;
    return isRecord(value) ? `{"$ref":${numberOf(value)},"kind":${JSON.stringify((value as { kind: string }).kind)}}` : fieldsOf(value);
  }
  /** Bytes go over as they are, and the question only says which ones it means. */
  let isHanded = 0;
  function handed(bytes: Uint8Array): number {
    const at = rust!.hand(bytes.length);
    new Uint8Array(rust!.memory.buffer, at, bytes.length).set(bytes);
    return isHanded++;
  }
  /** A new record can be in an answer in several places. There it is one object, as it was before it became text. */
  const isNew = new Map<string, object>();
  function opened(value: unknown): unknown {
    if (typeof value !== 'object' || value === null) return value;
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) value[i] = opened(value[i]);
      return value;
    }
    const fields = value as Record<string, unknown>;
    if ('$ref' in fields) return kept.get(fields.$ref as number)!.deref();
    if ('$undef' in fields) return undefined;
    if ('$num' in fields) return Number(fields.$num);
    if ('$date' in fields) return new Date((fields.$date as number | null) ?? NaN);
    if ('$bytes' in fields) return new Uint8Array(rust!.memory.buffer, ...(fields.$bytes as [number, number])).slice();
    if ('$set' in fields) return new Set(opened(fields.$set) as unknown[]);
    if ('$map' in fields) return new Map(opened(fields.$map) as [unknown, unknown][]);
    if (isRecord(value)) {
      const text = JSON.stringify(value);
      const same = isNew.get(text) ?? value;
      isNew.set(text, same);
      return same;
    }
    for (const name in fields) fields[name] = opened(fields[name]);
    return value;
  }

  function hand(text: string): Exports {
    const bytes = encoder.encode(text);
    const at = rust!.room(bytes.length);
    new Uint8Array(rust!.memory.buffer, at, bytes.length).set(bytes);
    return rust!;
  }
  function call(module: string, name: string, given: unknown[]): unknown {
    if (!rust) {
      ready ??= isNode(file) ? moduleInNode(file) : undefined;
      if (!ready) throw new Error(`${file.pathname} is not loaded yet`);
      begin(new WebAssembly.Instance(ready, imports));
    }
    let isDone = false;
    try {
      isHanded = 0;
      // The records stay alive until the answer is here, because `given` holds them.
      const question = `["${module}","${name}"${given.map((one) => `,${written(one)}`).join('')}]`;
      if (toKeep.length > 0) {
        const all = `[${toKeep.join()}]`;
        toKeep = [];
        hand(all).keep();
      }
      const answering = hand(question);
      const length = answering.call();
      isDone = true;
      const answer = decoder.decode(new Uint8Array(answering.memory.buffer, answering.answer(), length));
      if (answer.startsWith('n')) throw new Error(answer.slice(1));
      const value: unknown = JSON.parse(answer.slice(1));
      // In a text the quotation mark would have a backslash before it.
      return answer.includes('{"$') || answer.includes('"kind":"') ? opened(value) : value;
    } finally {
      isNew.clear();
      // One that has given up in the middle of something can't go on, so the next question starts afresh.
      if (once || !isDone) end();
    }
  }

  const imports = { page: asked(() => rust!.memory, (text) => tell(text)) };
  function begin(instance: WebAssembly.Instance) {
    rust = instance.exports as unknown as Exports;
    rust.start();
  }
  function end() {
    rust = undefined;
    toKeep = [];
    kept.clear();
    numbers = new WeakMap();
  }
  async function load() {
    if (ready || isNode(file)) return;
    module ??= WebAssembly.compileStreaming(fetch(file)).catch((error: unknown) => {
      module = undefined;
      throw error;
    });
    ready = await module;
  }
  return {
    load,
    isLoaded: () => ready !== undefined || isNode(file),
    later: <F extends (...given: never[]) => Promise<unknown>>(module: string, name: string) =>
      (async (...given: unknown[]) => {
        await load();
        return call(module, name, given);
      }) as unknown as F,
    of: <F extends Call>(module: string, name: string) => ((...given: unknown[]) => call(module, name, given)) as unknown as F,
    onTell: (listener) => void (tell = listener),
    constant: <T>(module: string, name: string) => call(module, name, []) as T,
  };
}
