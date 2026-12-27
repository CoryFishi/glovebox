/** What one of the car's computers said, put back together from its lines. */
export interface Answer {
  /** '7E8' on 11-bit cars, the last two digits of the address ('10') on all others. */
  computer: string;
  data: number[];
}

export interface Reply {
  answers: Answer[];
  /** Part of a message was lost or garbled, so asking again is worthwhile. */
  damaged: boolean;
}

export const isCan = (protocol: string) => /^[6-9]$/.test(protocol);

/** What the adapter says when the car has nothing to say. Anything else unreadable is damage. */
const NOTHING = /^(NODATA|OK|\?)?$/;

/**
 * Turns the adapter's lines into messages. Expects headers to be switched on.
 * `protocol` is the adapter's own number for it: 6 and 8 are CAN with short
 * addresses, 7 and 9 CAN with long ones, 1 to 5 are the older systems.
 */
export function parseReply(lines: string[], protocol: string): Reply {
  const answers: Answer[] = [];
  let damaged = false;
  const long = new Map<string, { data: number[]; missing: number; last: number }>();

  for (const line of lines) {
    const hex = line.replace(/^SEARCHING\.*|^BUS INIT: *\.*(OK)?/, '').replaceAll(' ', '');
    if (NOTHING.test(hex)) continue;
    const frame = readFrame(hex, protocol);
    if (!frame) {
      damaged = true;
      continue;
    }
    const { computer, bytes } = frame;
    if (!isCan(protocol)) {
      answers.push({ computer, data: bytes });
      continue;
    }

    // ISO-TP: the first byte says whether this is a whole message (0), the
    // start of a long one (1) or a numbered continuation (2).
    const [first = 0, second = 0] = bytes;
    const type = first >> 4;
    const low = first & 0x0f;
    if (type === 0) {
      if (low === 0 || bytes.length <= low) damaged = true;
      else answers.push({ computer, data: bytes.slice(1, 1 + low) });
    } else if (type === 1) {
      if (bytes.length < 8) damaged = true;
      else long.set(computer, { data: bytes.slice(2), missing: ((low << 8) | second) - 6, last: 0 });
    } else if (type === 2) {
      const message = long.get(computer);
      if (message && low === message.last) continue; // The same frame again.
      const more = bytes.slice(1, 1 + (message?.missing ?? 0));
      if (!message || low !== (message.last + 1) % 16 || more.length < Math.min(7, message.missing)) {
        long.delete(computer);
        damaged = true;
        continue;
      }
      message.data.push(...more);
      message.missing -= more.length;
      message.last = low;
      if (message.missing === 0) answers.push({ computer, data: message.data });
    }
  }
  return { answers, damaged: damaged || [...long.values()].some(({ missing }) => missing > 0) };
}

function readFrame(hex: string, protocol: string): { computer: string; bytes: number[] } | null {
  if (!/^[0-9A-F]+$/.test(hex)) return null;
  if (protocol === '6' || protocol === '8') {
    if (hex.length < 5) return null;
    return { computer: hex.slice(0, 3), bytes: toBytes(hex.slice(3)) };
  }
  if (protocol === '7' || protocol === '9') {
    if (hex.length < 10) return null;
    return { computer: hex.slice(6, 8), bytes: toBytes(hex.slice(8)) };
  }
  const bytes = toBytes(hex);
  if (bytes.length < 5) return null;
  // KWP (4 and 5) puts the length in a fourth header byte if it isn't in the first.
  const kwp = protocol === '4' || protocol === '5';
  const header = kwp && ((bytes[0] ?? 0) & 0x3f) === 0 ? 4 : 3;
  return { computer: hex.slice(4, 6), bytes: bytes.slice(header, -1) };
}

export function toBytes(hex: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
  return bytes;
}

export const toHex = (byte: number) => byte.toString(16).toUpperCase().padStart(2, '0');
