import type { Standard } from './car.ts';
import type { Link } from './elm.ts';
import { isCan, toBytes, toHex } from './frames.ts';

/** A car that exists only in memory, for the demo and the tests. */
export interface PretendCar {
  /** The adapter's number for the car's network: 6 is CAN with short addresses, 7 with long ones. */
  protocol: '1' | '6' | '7';
  standard: Standard;
  vin: string;
  software: string[];
  light: boolean;
  codes: { stored: string[]; pending: string[]; permanent: string[] };
  /** The self-tests as the car sends them: which it has, and which aren't finished. */
  tests: [number, number, number];
  freezeFrame?: { code: string; values: Values };
  /** At the plug, as the adapter measures it. */
  volts: number;
  values: Values;
}

/** Live values by their number, in metric units: steady, or an average and how far it swings. */
export type Values = Partial<Record<number, number | [average: number, swing: number]>>;

const byte = (value: number) => [Math.max(0, Math.min(255, Math.round(value)))];
const word = (value: number) => {
  const whole = Math.max(0, Math.min(65535, Math.round(value)));
  return [whole >> 8, whole & 0xff];
};
const percent = (value: number) => byte((value * 255) / 100);
const trim = (value: number) => byte(value * 1.28 + 128);
const celsius = (value: number) => byte(value + 40);

const ENCODE: Record<number, (value: number) => number[]> = {
  0x04: percent,
  0x05: celsius,
  0x06: trim,
  0x07: trim,
  0x0b: byte,
  0x0c: (rpm) => word(rpm * 4),
  0x0d: byte,
  0x0e: (degrees) => byte((degrees + 64) * 2),
  0x0f: celsius,
  0x10: (grams) => word(grams * 100),
  0x11: percent,
  0x13: byte,
  0x14: (volts) => [...byte(volts * 200), 0x80],
  0x15: (volts) => [...byte(volts * 200), 0xff],
  0x1f: word,
  0x21: word,
  0x23: (kpa) => word(kpa / 10),
  0x2e: percent,
  0x2f: percent,
  0x30: byte,
  0x31: word,
  0x33: byte,
  0x34: (ratio) => [...word(ratio * 32768), 0x80, 0x00],
  0x3c: (degrees) => word((degrees + 40) * 10),
  0x42: (volts) => word(volts * 1000),
  0x44: (ratio) => word(ratio * 32768),
  0x46: celsius,
  0x5b: percent,
  0x5c: celsius,
  0xa6: (km) => [...word(Math.floor((km * 10) / 65536)), ...word((km * 10) % 65536)],
};

interface Message {
  from: 'engine' | 'transmission';
  data: number[];
}

/**
 * An adapter with a car on the other end. It behaves like the real thing where
 * that matters: it repeats what it is told until asked not to, sends its text
 * in small pieces, and splits long messages the way cars do.
 */
export function pretendLink(car: PretendCar, { delay = 0 } = {}): Link {
  let onText: (text: string) => void = () => {};
  let onClose = () => {};
  let open = true;
  let echo = true;
  let newline = '\r\n';
  let chosen = '0';
  let searched = false;
  let turn = 0;
  const later = (run: () => void) => (delay > 0 ? void setTimeout(run, delay) : queueMicrotask(run));

  function reply(command: string): string[] {
    if (command === 'ATZ') {
      [echo, newline, chosen, searched] = [true, '\r\n', '0', false];
      return ['', 'ELM327 v1.5'];
    }
    if (command === 'ATE0') echo = false;
    if (command === 'ATL0') newline = '\r';
    if (command.startsWith('ATSP')) [chosen, searched] = [command.slice(4), false];
    if (command === 'ATRV') return [`${car.volts.toFixed(1)}V`];
    if (command === 'ATDPN') return [chosen === '0' ? `A${car.protocol}` : chosen];
    if (command.startsWith('AT')) return ['OK'];

    const messages = chosen === '0' || chosen === car.protocol ? respond(car, command, turn++) : [];
    const lines = messages.flatMap((message) => toLines(message, car.protocol));
    if (chosen !== '0' || searched) return lines.length > 0 ? lines : ['NO DATA'];
    searched = lines.length > 0;
    return ['SEARCHING...', ...(searched ? lines : ['UNABLE TO CONNECT'])];
  }

  return {
    async write(text) {
      if (!open) throw new Error('The pretend adapter is not connected.');
      const command = text.trim();
      if (command === '') return later(() => open && onText('>'));
      const answer = (echo ? text : '') + reply(command).join(newline) + newline + newline + '>';
      later(() => {
        for (const piece of answer.match(/[\s\S]{1,20}/g) ?? []) if (open) onText(piece);
      });
    },
    onText: (listener) => void (onText = listener),
    onClose: (listener) => void (onClose = listener),
    async close() {
      if (!open) return;
      open = false;
      onClose();
    },
  };
}

function respond(car: PretendCar, question: string, turn: number): Message[] {
  const bytes = toBytes(question);
  const [service = 0, second = 0, third = 0] = bytes;
  const engine = (data: number[]): Message[] => [{ from: 'engine', data }];
  const pairs = (codes: string[]) => codes.flatMap((code) => toBytes(fromCode(code)));

  if (car.standard === 'classic') {
    const counted = (codes: string[]) => (isCan(car.protocol) ? [codes.length, ...pairs(codes)] : pad(pairs(codes), 6));
    const lists = { 0x03: car.codes.stored, 0x07: car.codes.pending, 0x0a: car.codes.permanent };
    const list = lists[service as keyof typeof lists];
    if (list) {
      if (!isCan(car.protocol)) return list.length > 0 ? engine([service + 0x40, ...counted(list)]) : [];
      return [...engine([service + 0x40, ...counted(list)]), { from: 'transmission', data: [service + 0x40, 0] }];
    }
    if (service === 0x01) {
      const data = second === 0x01 ? status(car) : value(car.values, second, turn);
      if (!data) return [];
      const messages = engine([0x41, second, ...data]);
      if (second === 0x00) messages.push({ from: 'transmission', data: [0x41, 0x00, 0x80, 0x08, 0x00, 0x00] });
      if (second === 0x01) messages.push({ from: 'transmission', data: [0x41, 0x01, 0x00, 0x04, 0x00, 0x00] });
      return messages;
    }
    if (service === 0x02 && car.freezeFrame) {
      const data = second === 0x02 ? pairs([car.freezeFrame.code]) : value(car.freezeFrame.values, second, 0);
      return data ? engine([0x42, second, 0x00, ...data]) : [];
    }
    if (service === 0x09 && !isCan(car.protocol)) return second === 0x02 ? inPieces(0x02, ascii(car.vin)) : second === 0x04 ? inPieces(0x04, software(car)) : [];
    if (service === 0x09 && second === 0x02) return engine([0x49, 0x02, 0x01, ...ascii(car.vin)]);
    if (service === 0x09 && second === 0x04) return engine([0x49, 0x04, car.software.length, ...software(car)]);
    return [];
  }

  if (service === 0x22) {
    let data: number[] | null = null;
    if (second === 0xf4) data = value(car.values, third, turn);
    if (second === 0xf5 && third === 0x01) data = status(car);
    if (second === 0xf8 && third === 0x02) data = ascii(car.vin);
    if (second === 0xf8 && third === 0x04) data = software(car);
    if (second === 0xf8 && third === 0x10) data = [0x01];
    return engine(data ? [0x62, second, third, ...data] : [0x7f, 0x22, 0x31]);
  }
  if (service === 0x19 && second === 0x55) {
    return engine([0x59, 0x55, 0x33, 0xff, 0x04, ...car.codes.permanent.flatMap((code) => [...pairs([code]), 0x00, 0x08])]);
  }
  if (service === 0x19) {
    const asked = bytes[3] ?? 0;
    const codes = asked === 0x08 ? car.codes.stored : car.codes.pending;
    return engine([0x59, 0x42, 0x33, 0xff, 0xff, 0x04, ...codes.flatMap((code) => [0x20, ...pairs([code]), 0x00, asked])]);
  }
  // A car with only the newer standard doesn't react to the classic questions.
  return [];
}

const software = (car: PretendCar) => car.software.flatMap((text) => pad(ascii(text), 16));
const status = (car: PretendCar) => [(car.light ? 0x80 : 0) + car.codes.stored.length, ...car.tests];

function value(values: Values, item: number, turn: number): number[] | null {
  if (item % 0x20 === 0) {
    const has = (offered: number) => offered in values || offered === 0x01 || (offered % 0x20 === 0 && Object.keys(values).some((key) => Number(key) > offered));
    if (item > 0 && !has(item)) return null;
    return [0, 8, 16, 24].map((start) => Array.from({ length: 8 }, (_, bit) => (has(item + start + bit + 1) ? 0x80 >> bit : 0)).reduce((a, b) => a + b, 0));
  }
  const wanted = values[item];
  if (wanted === undefined) return null;
  const [average, swing] = Array.isArray(wanted) ? wanted : [wanted, 0];
  return ENCODE[item]?.(average + swing * Math.sin(turn * 2.4)) ?? null;
}

function toLines({ from, data }: Message, protocol: string): string[] {
  const address = {
    1: { engine: '48 6B 10', transmission: '48 6B 18' },
    6: { engine: '7E8', transmission: '7E9' },
    7: { engine: '18 DA F1 10', transmission: '18 DA F1 1D' },
  }[protocol]?.[from];
  const line = (bytes: number[]) => [address, ...bytes.map(toHex)].join(' ');
  if (!isCan(protocol)) return [line([...data, 0x00])];

  if (data.length <= 7) return [line(pad([data.length, ...data], 8))];
  const lines = [line([0x10 | (data.length >> 8), data.length & 0xff, ...data.slice(0, 6)])];
  for (let start = 6, number = 1; start < data.length; start += 7, number++) {
    lines.push(line(pad([0x20 | (number & 0x0f), ...data.slice(start, start + 7)], 8)));
  }
  return lines;
}

/** Older cars send text in numbered pieces of four, filled up with zeros in front. */
function inPieces(item: number, text: number[]): Message[] {
  const bytes = [...Array<number>((4 - (text.length % 4)) % 4).fill(0), ...text];
  return Array.from({ length: bytes.length / 4 }, (_, part) => ({
    from: 'engine',
    data: [0x49, item, part + 1, ...bytes.slice(part * 4, part * 4 + 4)],
  }));
}

const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
const pad = (bytes: number[], length: number) => [...bytes, ...Array<number>(Math.max(0, length - bytes.length)).fill(0)];

/** P0171 as the two bytes 0171, C0123 as 4123. */
const fromCode = (code: string) => ((('PCBU'.indexOf(code[0] ?? 'P') << 14) | Number.parseInt(code.slice(1), 16)) >>> 0).toString(16).toUpperCase().padStart(4, '0');
