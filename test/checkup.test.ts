import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { runCheckUp, type Stage } from '../src/core/checkup.ts';
import { CarError, type Link } from '../src/core/elm.ts';
import { toHex } from '../src/core/frames.ts';
import { isReadOnly } from '../src/core/guard.ts';
import { pretendLink, type PretendCar } from '../src/core/pretend.ts';
import { parseRecord, type CheckUp } from '../src/core/records.ts';
import { someCar, tamper } from './help.ts';

const check = (link: Link, signal?: AbortSignal) => runCheckUp(link, { car: 'my-car', pretend: true, watch: 0, ...(signal && { signal }) });
const checkCar = (changes: Partial<PretendCar> = {}) => check(pretendLink(someCar(changes)));
const codes = (checkUp: CheckUp) =>
  Object.fromEntries(Object.entries(checkUp.codes).map(([list, found]) => [list, found?.map(({ code, computer }) => `${code} ${computer}`) ?? null]));

const FAULTY = {
  light: true,
  codes: { stored: ['P0171', 'P0420', 'P0300', 'U0101'], pending: ['P0171', 'P0455'], permanent: ['P0171'] },
};

test('a classic car with short addresses, like most from 2008 on', async () => {
  const checkUp = await checkCar({ ...FAULTY, freezeFrame: { code: 'P0171', values: { 0x05: 88, 0x07: 16.4, 0x0c: 702 } } });
  assert.deepEqual([checkUp.protocol, checkUp.standard, checkUp.adapter], ['6', 'classic', 'ELM327 V1.5']);
  assert.deepEqual(codes(checkUp), {
    stored: ['P0171 7E8', 'P0420 7E8', 'P0300 7E8', 'U0101 7E8'],
    pending: ['P0171 7E8', 'P0455 7E8'],
    permanent: ['P0171 7E8'],
  });
  assert.equal(checkUp.warningLight, true);
  assert.equal(checkUp.codeCount, 4);
  assert.deepEqual(checkUp.freezeFrame, { code: 'P0171', readings: { long_trim_1: 16.406, coolant: 88, rpm: 702 } });
  assert.deepEqual([checkUp.engine, checkUp.warm], ['idling', true]);
  assert.equal(checkUp.readings.rpm?.average, 700);
  assert.equal(checkUp.readings.plug_voltage?.average, 14);
  assert.deepEqual(checkUp.software, ['PRETEND-ENGINE-1']);
  assert.equal(checkUp.vinEnd, '1234');
});

test('a car with the newer standard and long addresses', async () => {
  const checkUp = await checkCar({ ...FAULTY, protocol: '7', standard: 'newer', values: { 0x5b: 57, 0xa6: 12345.6 } });
  assert.deepEqual([checkUp.protocol, checkUp.standard], ['7', 'newer']);
  assert.deepEqual(codes(checkUp), {
    stored: ['P0171 10', 'P0420 10', 'P0300 10', 'U0101 10'],
    pending: ['P0171 10', 'P0455 10'],
    permanent: ['P0171 10'],
  });
  assert.deepEqual([checkUp.warningLight, checkUp.codeCount, checkUp.vinEnd], [true, 4, '1234']);
  assert.equal(checkUp.readings.odometer?.average, 12345.6);
  assert.equal(checkUp.readings.rpm?.average, 700);
  assert.deepEqual(checkUp.software, ['PRETEND-ENGINE-1']);
});

test('an older car that only the search of the adapter finds', async () => {
  const checkUp = await checkCar({ ...FAULTY, protocol: '1', codes: { stored: ['P0171', 'P0174'], pending: [], permanent: [] } });
  assert.deepEqual([checkUp.protocol, checkUp.standard], ['1', 'classic']);
  // Older computers stay silent if they have no pending codes. Permanent ones didn't exist yet.
  assert.deepEqual(codes(checkUp), { stored: ['P0171 10', 'P0174 10'], pending: [], permanent: null });
  assert.deepEqual([checkUp.vinEnd, checkUp.software], ['1234', ['PRETEND-ENGINE-1']]);
});

test('the kind of failure is added to a code of the newer standard', async () => {
  const link = tamper(pretendLink(someCar({ protocol: '7', standard: 'newer' })), (reply, command) =>
    command === '19423308FF' ? '18 DA F1 10 10 10 59 42 33 FF E0 04\r18 DA F1 10 21 20 01 71 00 08 40 04\r18 DA F1 10 22 20 2F 08 00 00 00 00\r\r>' : reply,
  );
  assert.deepEqual(codes(await check(link)).stored, ['P0171 10', 'P0420-2F 10']);
});

test('a strict computer is asked again for emission codes only', async () => {
  const link = tamper(pretendLink(someCar({ ...FAULTY, protocol: '7', standard: 'newer' })), (reply, command) =>
    command.endsWith('FF') ? '18 DA F1 10 03 7F 19 31 00 00 00 00\r\r>' : reply,
  );
  assert.deepEqual(codes(await check(link)).pending, ['P0171 10', 'P0455 10']);
});

test('no answer about codes is never taken for "no codes"', async () => {
  const link = tamper(pretendLink(someCar(FAULTY)), (reply, command) => (['03', '0A'].includes(command) ? 'NO DATA\r\r>' : reply));
  assert.deepEqual(codes(await check(link)), { stored: null, pending: ['P0171 7E8', 'P0455 7E8'], permanent: null });
});

test('a healthy car has empty lists', async () => {
  const checkUp = await checkCar();
  assert.deepEqual(codes(checkUp), { stored: [], pending: [], permanent: [] });
  assert.equal(checkUp.freezeFrame, null);
});

test('garbled and unfinished replies are asked for again', async () => {
  const tries = new Map<string, number>();
  const link = tamper(pretendLink(someCar(FAULTY)), (reply, command) => {
    const count = (tries.get(command) ?? 0) + 1;
    tries.set(command, count);
    if (command === '03' && count === 1) return reply.replace('01 71', '0~ 71');
    if (command === '03' && count === 2) return '7E8 10 0A 43 04 01 71 04 20\r\r>';
    if (command === '010C' && count === 1) return '7E8 03 7F 01 78 00 00 00 00\r\r>';
    return reply;
  });
  const checkUp = await check(link);
  assert.equal(tries.get('03'), 3);
  assert.equal(codes(checkUp).stored?.length, 4);
  assert.equal(checkUp.readings.rpm?.average, 700);
});

test('what the engine was doing', async () => {
  const engine = async (values: PretendCar['values']) => {
    const { engine, warm } = await checkCar({ values });
    return `${engine}, ${warm ? 'warm' : 'cold'}`;
  };
  assert.equal(await engine({ 0x0c: 0, 0x05: 20 }), 'off, cold');
  assert.equal(await engine({ 0x0c: 2500 }), 'running, warm');
  assert.equal(await engine({ 0x0c: 2500, 0x0d: 60 }), 'driving, warm');
  assert.equal(await engine({ 0x0c: [300, 900] }), 'on and off, warm');
});

test('the full VIN is neither saved nor logged, on any kind of car', async () => {
  for (const kind of [{}, { protocol: '7', standard: 'newer' }, { protocol: '1' }] as Partial<PretendCar>[]) {
    const vin = 'PRETENDCAR0001234';
    const saved = JSON.stringify(await checkCar({ ...kind, vin })).replaceAll(' ', '');
    assert.ok(saved.includes('"vinEnd":"1234"'));
    for (const part of [vin, 'CAR0', '0001234']) {
      const hex = [...part].map((letter) => toHex(letter.charCodeAt(0))).join('');
      assert.ok(!saved.includes(part) && !saved.includes(hex), part);
    }
  }
});

test('a check-up only sends questions, and its record is valid', async () => {
  for (const kind of [{}, { protocol: '7', standard: 'newer' }, { protocol: '1' }] as Partial<PretendCar>[]) {
    const checkUp = await checkCar({ ...FAULTY, ...kind, codes: { ...FAULTY.codes, stored: ['P0171'] } });
    const sent = checkUp.log.filter((line) => line.startsWith('> ')).map((line) => line.slice(2));
    assert.ok(sent.length > 20);
    assert.deepEqual(sent.filter((command) => !isReadOnly(command)), []);
    assert.deepEqual(parseRecord(JSON.parse(JSON.stringify(checkUp))), checkUp);
  }
});

test('progress goes through every stage in order', async () => {
  const seen: Stage[] = [];
  let last = 0;
  await runCheckUp(pretendLink(someCar()), {
    car: 'my-car',
    pretend: true,
    watch: 0,
    onProgress(stage, part) {
      if (seen.at(-1) !== stage) [last] = [0, seen.push(stage)];
      assert.ok(part >= last && part <= 1, `${stage} ${part}`);
      last = part;
    },
  });
  assert.deepEqual(seen, ['adapter', 'car', 'codes', 'readings']);
});

const trouble = async (run: Promise<unknown>): Promise<CarError> => {
  const error = await run.then(() => null, (reason: unknown) => reason);
  assert.ok(error instanceof CarError, String(error));
  return error;
};

test('no car behind the adapter', async () => {
  const link = tamper(pretendLink(someCar()), (reply, command) => (/^AT/.test(command) ? reply : 'SEARCHING...\rUNABLE TO CONNECT\r\r>'));
  assert.equal((await trouble(check(link))).trouble, 'no-car');
});

test('the ignition is switched off halfway', async () => {
  let off = false;
  const link = tamper(pretendLink(someCar()), (reply, command) => {
    off ||= command === '0A';
    return off && !/^AT/.test(command) ? 'NO DATA\r\r>' : reply;
  });
  assert.equal((await trouble(check(link))).trouble, 'no-car');
});

test('the connection drops halfway', async () => {
  const pretend = pretendLink(someCar());
  const link = tamper(pretend, (reply, command) => {
    if (command !== '07') return reply;
    void pretend.close();
    return null;
  });
  const error = await trouble(check(link));
  assert.equal(error.trouble, 'disconnected');
  assert.ok(error.log.includes('> 03'), 'the log is kept for a bug report');
});

test('cancelling closes the connection', async () => {
  const stop = new AbortController();
  let closed = false;
  const pretend = pretendLink(someCar());
  const link = tamper({ ...pretend, close: async () => ((closed = true), pretend.close()) }, (reply, command) => {
    if (command === '03') stop.abort();
    return reply;
  });
  assert.equal((await trouble(check(link, stop.signal))).trouble, 'cancelled');
  assert.equal(closed, true);
});

test('nothing is sent once it was cancelled', async () => {
  const sent: string[] = [];
  let closed = false;
  const pretend = pretendLink(someCar());
  const link = { ...pretend, write: async (text: string) => (sent.push(text), pretend.write(text)), close: async () => ((closed = true), pretend.close()) };
  assert.equal((await trouble(check(link, AbortSignal.abort()))).trouble, 'cancelled');
  assert.deepEqual([sent, closed], [[], true]);
});

test('an adapter that never replies', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const link: Link = { write: async () => {}, onText() {}, onClose() {}, close: async () => {} };
    let done = false;
    const result = trouble(check(link)).finally(() => (done = true));
    while (!done) {
      mock.timers.tick(500);
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.equal((await result).trouble, 'silent');
  } finally {
    mock.timers.reset();
  }
});
