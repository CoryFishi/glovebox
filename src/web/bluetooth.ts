import { CarError, type Link } from '../core/elm.ts';
import { desktop } from './desktop.ts';

/**
 * How adapters call themselves. Looking for their services instead would also
 * list lamps and printers, which use the same ones.
 */
const NAMES = [
  'VEEPEAK', 'Veepeak', 'OBD', 'Obd', 'obd', 'ELM327', 'V-LINK', 'VLINK', 'vLinker', 'IOS-V', 'Android-V', 'VGATE', 'Vgate',
  'iCar', 'Viecar', 'KONNWEI', 'LELink', 'Carista', 'WiC_', 'UniCarScan',
];

const uuid = (short: string) => `0000${short}-0000-1000-8000-00805f9b34fb`;

/** Where adapters take commands and give answers. Bluetooth LE has no standard for this, so there are several. */
const PORTS = [
  { service: uuid('fff0'), answers: uuid('fff1'), commands: uuid('fff2') },
  { service: uuid('18f0'), answers: uuid('2af0'), commands: uuid('2af1') },
  { service: uuid('ffe0'), answers: uuid('ffe1'), commands: uuid('ffe1') },
  { service: uuid('fee0'), answers: uuid('fee1'), commands: uuid('fee1') },
  {
    service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    answers: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
    commands: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  },
  {
    service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    answers: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
    commands: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  },
];

export const hasBluetooth = () => 'bluetooth' in navigator;

/**
 * Opens the browser's own list of devices. The desktop app has none, so there
 * the page shows what `desktop.bluetooth` tells it. Gives back `null` if the
 * list was closed without a choice.
 */
export async function chooseAdapter(everything = false): Promise<BluetoothDevice | null> {
  const optionalServices = PORTS.map(({ service }) => service);
  /** What the app has found. Not even an empty list if its search didn't begin. */
  let around: unknown[] | null = null;
  const stopListening = desktop?.bluetooth.onDevices((devices) => {
    around = devices;
  });
  // The app looks for one minute only, and somebody may still be on the way to the car with the adapter.
  let again = false;
  const minute = setTimeout(() => {
    again = around?.length === 0;
    if (again) desktop?.bluetooth.cancel();
  }, 61_000);
  try {
    return await navigator.bluetooth.requestDevice(
      everything ? { acceptAllDevices: true, optionalServices } : { filters: NAMES.map((namePrefix) => ({ namePrefix })), optionalServices },
    );
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
    if (again) return chooseAdapter(everything);
    // The same error stands for a closed list and for missing Bluetooth. The app says that Bluetooth is there
    // even when it is switched off, but then its search doesn't begin.
    const missing = desktop ? !around : (await navigator.bluetooth.getAvailability?.()) === false;
    if (missing) throw new CarError('no-bluetooth');
    return null;
  } finally {
    clearTimeout(minute);
    stopListening?.();
  }
}

/** Connects to the chosen adapter. `limit` is how long one attempt may take, in milliseconds. */
export async function connect(device: BluetoothDevice, signal?: AbortSignal, limit = 15_000): Promise<Link> {
  const { gatt } = device;
  if (!gatt) throw new CarError('not-an-adapter');
  const hangUp = () => gatt.disconnect();
  signal?.addEventListener('abort', hangUp, { once: true });
  try {
    signal?.throwIfAborted();
    await reach(gatt, limit, signal);
    const { answers, commands } = await findPort(gatt);
    await answers.startNotifications();
    return linkTo(device, gatt, answers, commands);
  } catch (error) {
    hangUp();
    if (signal?.aborted) throw new CarError('cancelled');
    throw error instanceof CarError ? error : new CarError('disconnected', String(error));
  } finally {
    signal?.removeEventListener('abort', hangUp);
  }
}

/** A first attempt can fail for no good reason, so there is a second one before anybody has to act. */
async function reach(gatt: BluetoothRemoteGATTServer, limit: number, signal?: AbortSignal): Promise<void> {
  for (const last of [false, true]) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`No connection after ${limit / 1000} seconds.`)), limit);
    });
    try {
      await Promise.race([gatt.connect(), tooLong]);
      return;
    } catch (error) {
      gatt.disconnect();
      if (last || signal?.aborted) throw error;
    } finally {
      clearTimeout(timer);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

async function findPort(gatt: BluetoothRemoteGATTServer) {
  const services = await gatt.getPrimaryServices().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'NotFoundError') return [];
    throw error;
  });
  for (const port of PORTS) {
    const all = (await services.find((service) => service.uuid === port.service)?.getCharacteristics()) ?? [];
    // Some copies swap the two, so what a characteristic can do counts more than its number.
    const answers = choose(all, port.answers, ({ notify, indicate }) => notify || indicate);
    const commands = choose(all, port.commands, ({ write, writeWithoutResponse }) => write || writeWithoutResponse);
    if (answers && commands) return { answers, commands };
  }
  throw new CarError('not-an-adapter');
}

function choose(
  all: BluetoothRemoteGATTCharacteristic[],
  usual: string,
  able: (properties: BluetoothCharacteristicProperties) => boolean,
): BluetoothRemoteGATTCharacteristic | undefined {
  const fitting = all.filter(({ properties }) => able(properties));
  return fitting.find((characteristic) => characteristic.uuid === usual) ?? fitting[0];
}

function linkTo(
  device: BluetoothDevice,
  gatt: BluetoothRemoteGATTServer,
  answers: BluetoothRemoteGATTCharacteristic,
  commands: BluetoothRemoteGATTCharacteristic,
): Link {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  return {
    // No command is longer than the 20 bytes every version of Bluetooth LE carries at once.
    async write(text) {
      const bytes = encoder.encode(text);
      // Browsers for iPhone may only know the older `writeValue`.
      if (!commands.properties.write && commands.writeValueWithoutResponse) await commands.writeValueWithoutResponse(bytes);
      else if (commands.writeValueWithResponse) await commands.writeValueWithResponse(bytes);
      else await commands.writeValue(bytes);
    },
    onText(listener) {
      answers.addEventListener('characteristicvaluechanged', () => {
        if (answers.value) listener(decoder.decode(answers.value));
      });
    },
    onClose(listener) {
      device.addEventListener('gattserverdisconnected', listener, { once: true });
    },
    async close() {
      gatt.disconnect();
    },
  };
}
