/** ZIP files of up to 4 GB and 65,534 files. Beyond that they are built differently, which is called ZIP64. */

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const LENGTHS = { local: 30, central: 46, end: 22 };
/** What a field says if its value only fits into ZIP64. */
const ELSEWHERE = { short: 0xffff, long: 0xffffffff };
const LOCKED = 1;
const NAMES_IN_UTF_8 = 0x800;

/** `packed` means that it may be fine, but is too large or built in a way that isn’t read here. */
export class CantUnzip extends Error {
  readonly why: 'damaged' | 'locked' | 'packed';
  constructor(why: CantUnzip['why'], about: string) {
    super(about);
    this.why = why;
  }
}

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/**
 * What is in a ZIP file, by path. Throws if it is damaged, locked or unpacks to more than `most` bytes. Folders and
 * paths that lead out of the archive are left out.
 */
export async function unzip(bytes: Uint8Array, most = 500_000_000): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let left = most;
  for (const { path, isPacked, inside, size, sum } of partsOf(bytes)) {
    left -= size;
    if (left < 0) throw new CantUnzip('packed', `This ZIP file unpacks to more than ${most} bytes`);
    const content = isPacked ? await inflated(inside, size) : new Uint8Array(inside);
    if (content.length !== size || checksum(content) !== sum) throw new CantUnzip('damaged', `Damaged ZIP file: ${path}`);
    files.set(path, content);
  }
  return files;
}

/** What a ZIP file says it has in it. Throws like `unzip`. */
export const pathsIn = (bytes: Uint8Array): string[] => Array.from(partsOf(bytes), ({ path }) => path);

interface Part {
  path: string;
  isPacked: boolean;
  /** As it is in the archive. */
  inside: Uint8Array;
  /** What it says it unpacks to. */
  size: number;
  sum: number;
}

function* partsOf(bytes: Uint8Array): Generator<Part> {
  const view = viewOf(bytes);
  const end = endOf(view);
  const count = view.getUint16(end + 10, true);
  const start = view.getUint32(end + 16, true);
  if (count === ELSEWHERE.short || start === ELSEWHERE.long) throw new CantUnzip('packed', 'This is a ZIP64 file');
  // Whatever stands in front of a ZIP file moves everything in it. Some programs correct the positions, some don't.
  const shift = count === 0 || view.getUint32(start, true) === CENTRAL ? 0 : end - view.getUint32(end + 12, true) - start;
  let at = start + shift;
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== CENTRAL) throw new CantUnzip('damaged', 'Damaged ZIP file');
    const [flags, method] = [view.getUint16(at + 8, true), view.getUint16(at + 10, true)];
    const [sum, length, size] = [view.getUint32(at + 16, true), view.getUint32(at + 20, true), view.getUint32(at + 24, true)];
    const local = view.getUint32(at + 42, true) + shift;
    const names = at + LENGTHS.central;
    const path = pathOf(bytes.subarray(names, names + view.getUint16(at + 28, true)));
    at = names + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (path === null) continue;

    if (flags & LOCKED) throw new CantUnzip('locked', 'This ZIP file is locked');
    if (method !== 0 && method !== 8) throw new CantUnzip('packed', `This ZIP file is packed in an unusual way: ${method}`);
    if (length === ELSEWHERE.long || size === ELSEWHERE.long) throw new CantUnzip('packed', 'This is a ZIP64 file');
    if (view.getUint32(local, true) !== LOCAL) throw new CantUnzip('damaged', `Damaged ZIP file: ${path}`);
    const from = local + LENGTHS.local + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    yield { path, isPacked: method === 8, inside: bytes.subarray(from, from + length), size, sum };
  }
}

/** Its last part tells where everything is. Only a comment can come after it. */
function endOf(view: DataView): number {
  const last = view.byteLength - LENGTHS.end;
  for (let at = last; at >= Math.max(0, last - 0xffff); at -= 1) {
    if (view.getUint32(at, true) === END && at + view.getUint16(at + 20, true) <= last) return at;
  }
  throw new CantUnzip('damaged', 'Not a ZIP file, or a damaged one');
}

function pathOf(name: Uint8Array): string | null {
  const text = new TextDecoder().decode(name).replaceAll('\\', '/');
  const steps = text.split('/').filter((step) => step !== '' && step !== '.');
  return text.endsWith('/') || steps.includes('..') || /^[a-z]:/i.test(text) ? null : steps.join('/') || null;
}

async function inflated(packed: Uint8Array, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([new Uint8Array(packed)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const content = new Uint8Array(size);
  let filled = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return content.subarray(0, filled);
    if (filled + value.length > size) {
      await reader.cancel();
      throw new CantUnzip('damaged', 'Damaged ZIP file: there is more in it than it says');
    }
    content.set(value, filled);
    filled += value.length;
  }
}

/** A ZIP file with these files in it. They aren't made smaller, because photos and PDFs already are. */
export function zip(files: Iterable<readonly [path: string, bytes: Uint8Array]>): Uint8Array<ArrayBuffer> {
  const [time, day] = clockOf(new Date());
  const parts = Array.from(files, ([path, bytes]) => ({ name: new TextEncoder().encode(path), bytes, sum: checksum(bytes) }));
  const localLength = parts.reduce((sum, { name, bytes }) => sum + LENGTHS.local + name.length + bytes.length, 0);
  const centralLength = parts.reduce((sum, { name }) => sum + LENGTHS.central + name.length, 0);
  const length = localLength + centralLength + LENGTHS.end;
  if (parts.length >= ELSEWHERE.short || length >= ELSEWHERE.long) throw new Error('That’s too much for one ZIP file');

  const file = new Uint8Array(length);
  const view = viewOf(file);
  let local = 0;
  let central = localLength;
  for (const { name, bytes, sum } of parts) {
    view.setUint32(local, LOCAL, true);
    view.setUint32(central, CENTRAL, true);
    view.setUint16(central + 4, 20, true);
    // Both say the same about a file, only two bytes apart.
    for (const at of [local + 4, central + 6]) {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, NAMES_IN_UTF_8, true);
      view.setUint16(at + 6, time, true);
      view.setUint16(at + 8, day, true);
      view.setUint32(at + 10, sum, true);
      view.setUint32(at + 14, bytes.length, true);
      view.setUint32(at + 18, bytes.length, true);
      view.setUint16(at + 22, name.length, true);
    }
    view.setUint32(central + 42, local, true);
    file.set(name, local + LENGTHS.local);
    file.set(bytes, local + LENGTHS.local + name.length);
    file.set(name, central + LENGTHS.central);
    local += LENGTHS.local + name.length + bytes.length;
    central += LENGTHS.central + name.length;
  }
  view.setUint32(central, END, true);
  view.setUint16(central + 8, parts.length, true);
  view.setUint16(central + 10, parts.length, true);
  view.setUint32(central + 12, centralLength, true);
  view.setUint32(central + 16, localLength, true);
  return file;
}

/** A moment as ZIP files have it: where the owner is, in steps of two seconds. */
const clockOf = (at: Date): [time: number, day: number] => [
  (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1),
  ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate(),
];

const SUMS = Uint32Array.from({ length: 256 }, (_, byte) => {
  let sum = byte;
  for (let bit = 0; bit < 8; bit += 1) sum = sum & 1 ? 0xedb88320 ^ (sum >>> 1) : sum >>> 1;
  return sum;
});

/** CRC-32 */
function checksum(bytes: Uint8Array): number {
  let sum = -1;
  for (let index = 0; index < bytes.length; index += 1) sum = SUMS[(sum ^ bytes[index]!) & 0xff]! ^ (sum >>> 8);
  return ~sum >>> 0;
}
