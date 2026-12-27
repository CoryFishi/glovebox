import type { Link } from '../src/core/elm.ts';
import type { PretendCar } from '../src/core/pretend.ts';

/** A healthy, warm, idling car to change as a test needs. */
export function someCar(changes: Partial<PretendCar> = {}): PretendCar {
  return {
    protocol: '6',
    standard: 'classic',
    vin: 'PRETENDCAR0001234',
    software: ['PRETEND-ENGINE-1'],
    light: false,
    codes: { stored: [], pending: [], permanent: [] },
    tests: [0x07, 0x65, 0x00],
    volts: 14,
    ...changes,
    values: { 0x05: 90, 0x06: 0, 0x07: 2, 0x0c: 700, 0x0d: 0, 0x10: 4, 0x30: 40, 0x31: 900, 0x42: 14.1, ...changes.values },
  };
}

/** Changes what the adapter replies on its way back. `null` swallows the reply. */
export function tamper(link: Link, change: (reply: string, command: string) => string | null): Link {
  let command = '';
  return {
    ...link,
    write(text) {
      command = text.trim();
      return link.write(text);
    },
    onText(listener) {
      let reply = '';
      link.onText((piece) => {
        reply += piece;
        if (!reply.includes('>')) return;
        const changed = change(reply, command);
        reply = '';
        if (changed !== null) listener(changed);
      });
    },
  };
}
