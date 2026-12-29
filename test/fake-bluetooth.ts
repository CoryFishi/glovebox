import type { Link } from '../src/core/elm.ts';
import { more } from '../src/core/more.ts';
import { pretendLink, type PretendCar } from '../src/core/pretend.ts';
import { tamper } from './help.ts';

/**
 * A Bluetooth device as the browser presents it, with a pretend car behind it.
 * Runs in Node and in a real browser, where no adapter is within reach.
 */
export interface FakeAdapter {
  car: PretendCar;
  name?: string;
  service?: string;
  characteristics?: { uuid: string; properties: Partial<BluetoothCharacteristicProperties> }[];
  /** How many attempts to connect go wrong before one works. */
  failures?: number;
  /** Milliseconds per reply. */
  delay?: number;
  /** Questions the car leaves without an answer, such as '03' for its stored codes. */
  unanswered?: string[];
  /** Lacks the newer ways to write, like some browsers do. */
  old?: boolean;
}

export const full = (short: string) => `0000${short}-0000-1000-8000-00805f9b34fb`;

/** As the Veepeak OBDCheck BLE has them. */
const VEEPEAK = [
  { uuid: full('fff1'), properties: { notify: true } },
  { uuid: full('fff2'), properties: { write: true, writeWithoutResponse: true } },
];

export function fakeDevice(adapter: FakeAdapter): BluetoothDevice & { attempts: number; used: string[]; unplug(): void } {
  const { car, name = 'VEEPEAK', service = full('fff0'), characteristics = VEEPEAK, delay = 0, unanswered, old = false } = adapter;
  const plugIn = async () => {
    await more.load();
    const link = pretendLink(car, { delay });
    return unanswered ? tamper(link, (reply, command) => (unanswered.includes(command) ? 'NO DATA\r\r>' : reply)) : link;
  };
  let connected = false;
  let link: Link;

  const uses: string[] = [];
  const all = characteristics.map(({ uuid, properties }) => {
    const write = (way: string) => async (bytes: Uint8Array) => {
      if (!connected) throw new DOMException('GATT Server is disconnected.', 'NetworkError');
      if (bytes.length > 20) throw new DOMException('Too long for one packet.', 'NetworkError');
      uses.push(`${way} ${uuid.slice(4, 8)}`);
      await link.write(new TextDecoder().decode(bytes));
    };
    const characteristic = Object.assign(new EventTarget(), {
      uuid,
      properties,
      value: undefined as DataView | undefined,
      async startNotifications() {
        uses.push(`listen ${uuid.slice(4, 8)}`);
        link.onText((text) => {
          characteristic.value = new DataView(new TextEncoder().encode(text).buffer);
          characteristic.dispatchEvent(new Event('characteristicvaluechanged'));
        });
      },
      writeValue: write('old write'),
      ...(!old && { writeValueWithResponse: write('write'), writeValueWithoutResponse: write('quick write') }),
    });
    return characteristic;
  });

  const device = Object.assign(new EventTarget(), {
    name,
    attempts: 0,
    used: uses,
    unplug() {
      connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
    },
    gatt: {
      async connect() {
        device.attempts += 1;
        if (device.attempts <= (adapter.failures ?? 0)) throw new DOMException('Connection attempt failed.', 'NetworkError');
        link = await plugIn();
        connected = true;
      },
      disconnect() {
        if (connected) device.unplug();
      },
      async getPrimaryServices() {
        if (!connected) throw new DOMException('GATT Server is disconnected.', 'NetworkError');
        return [{ uuid: service, getCharacteristics: async () => all }];
      },
    },
  });
  return device as unknown as ReturnType<typeof fakeDevice>;
}
