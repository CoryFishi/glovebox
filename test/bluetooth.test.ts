import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runCheckUp } from '../src/core/checkup.ts';
import { CarError } from '../src/core/elm.ts';
import { chooseAdapter, connect } from '../src/web/bluetooth.ts';
import { fakeDevice, full, type FakeAdapter } from './fake-bluetooth.ts';
import { someCar } from './help.ts';

const car = someCar({ codes: { stored: ['P0171'], pending: [], permanent: [] } });
const trouble = (wanted: string) => (error: unknown) => error instanceof CarError && error.trouble === wanted;

async function checkUpWith(adapter: Omit<FakeAdapter, 'car'>) {
  const device = fakeDevice({ car, ...adapter });
  const checkUp = await runCheckUp(await connect(device), { car: 'my-car', pretend: false, watch: 0 });
  assert.deepEqual(checkUp.codes.stored, [{ code: 'P0171', computer: '7E8' }]);
  return { device, ways: [...new Set(device.used)] };
}

test('a whole check-up over Bluetooth, the way a Veepeak works', async () => {
  const { ways, device } = await checkUpWith({});
  assert.deepEqual(ways, ['listen fff1', 'write fff2']);
  assert.equal(device.attempts, 1);
});

test('one failed attempt to connect goes unnoticed', async () => {
  const { device } = await checkUpWith({ failures: 1 });
  assert.equal(device.attempts, 2);
});

test('adapters that are wired differently', async () => {
  const swapped = await checkUpWith({
    characteristics: [
      { uuid: full('fff1'), properties: { writeWithoutResponse: true } },
      { uuid: full('fff2'), properties: { notify: true } },
    ],
  });
  assert.deepEqual(swapped.ways, ['listen fff2', 'quick write fff1']);

  const single = await checkUpWith({
    service: full('ffe0'),
    characteristics: [{ uuid: full('ffe1'), properties: { notify: true, write: true } }],
  });
  assert.deepEqual(single.ways, ['listen ffe1', 'write ffe1']);
});

test('a browser that only knows the older way to write', async () => {
  const { ways } = await checkUpWith({ old: true });
  assert.deepEqual(ways, ['listen fff1', 'old write fff2']);
});

test('what goes wrong has a name', async () => {
  await assert.rejects(connect(fakeDevice({ car, failures: 2 })), trouble('disconnected'));
  await assert.rejects(connect(fakeDevice({ car, service: full('180f') })), trouble('not-an-adapter'));
  await assert.rejects(connect(fakeDevice({ car, characteristics: [{ uuid: full('fff1'), properties: { notify: true } }] })), trouble('not-an-adapter'));
});

test('an adapter that never picks up is given up on', async () => {
  const device = fakeDevice({ car });
  device.gatt!.connect = () => new Promise(() => {});
  await assert.rejects(connect(device, undefined, 20), trouble('disconnected'));
});

test('cancelling while it connects doesn’t try again', async () => {
  const device = fakeDevice({ car, failures: 1 });
  await assert.rejects(connect(device, AbortSignal.abort()), trouble('cancelled'));
  assert.equal(device.attempts, 0);

  const stop = new AbortController();
  const slow = fakeDevice({ car });
  let hangUp = () => {};
  slow.gatt!.connect = () => new Promise((_, reject) => void (hangUp = () => reject(new DOMException('Cancelled.', 'AbortError'))));
  slow.gatt!.disconnect = () => hangUp();
  const connecting = connect(slow, stop.signal);
  stop.abort();
  await assert.rejects(connecting, trouble('cancelled'));
});

test('pulling the adapter out ends the check-up', async () => {
  const device = fakeDevice({ car, delay: 5 });
  const running = runCheckUp(await connect(device), { car: 'my-car', pretend: false });
  setTimeout(() => device.unplug(), 60);
  await assert.rejects(running, trouble('disconnected'));
});

test('the list of devices: closed, no Bluetooth, blocked', async () => {
  const answers = { choice: new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError') as unknown, available: true };
  const asked: RequestDeviceOptions[] = [];
  Object.defineProperty(navigator, 'bluetooth', {
    configurable: true,
    value: {
      requestDevice: async (options: RequestDeviceOptions) => {
        asked.push(options);
        if (answers.choice instanceof Error) throw answers.choice;
        return answers.choice;
      },
      getAvailability: async () => answers.available,
    },
  });

  assert.equal(await chooseAdapter(), null);
  answers.available = false;
  await assert.rejects(chooseAdapter(), trouble('no-bluetooth'));
  answers.choice = new DOMException('Blocked.', 'SecurityError');
  await assert.rejects(chooseAdapter(), { name: 'SecurityError' });

  const device = fakeDevice({ car });
  answers.choice = device;
  assert.equal(await chooseAdapter(true), device);
  assert.ok(asked[0] && 'filters' in asked[0] && asked[0].filters?.some((filter) => 'VEEPEAK'.startsWith(filter.namePrefix ?? '-')));
  assert.ok(asked.at(-1) && 'acceptAllDevices' in asked.at(-1)!);
  for (const { optionalServices } of asked) assert.ok(Array.from(optionalServices as string[]).includes(full('fff0')));
});
