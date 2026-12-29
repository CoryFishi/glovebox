import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, open as openFile, readFile, rm } from 'node:fs/promises';
import { request as ask, type IncomingHttpHeaders } from 'node:http';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, before, describe, test, type TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type FileChooser, type Page } from 'playwright-core';
import { encode } from 'uqr';
import { build } from 'vite';
import { RecordFolder } from '../desktop/folder.ts';
import { Inbox } from '../desktop/inbox.ts';
import { pickAddresses, waysOutIn } from '../desktop/phone-address.ts';
import { readRules } from '../desktop/phone-firewall.ts';
import type { PhoneNews } from '../desktop/phone-papers.ts';
import type { Arrival, Door, DoorOptions } from '../desktop/phone.ts';
import { qrCode } from '../src/core/qr.ts';
import { PHONE } from './in-chrome.ts';

/** What the owner's phone can do with the desktop app. Everything here only listens on 127.0.0.1, so Windows asks nobody. */

let made = '';
let openDoor: typeof import('../desktop/phone.ts').openDoor;
let offerPhone: typeof import('../desktop/phone-inbox.ts').offerPhone;

before(async () => {
  made = await mkdtemp(join(tmpdir(), 'glovebox-phone-'));
  // As desktop/build.ts does it, because only Vite packs the page into the code.
  await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: { ssr: true, target: 'node24', outDir: made, rolldownOptions: { input: ['desktop/phone.ts', 'desktop/phone-inbox.ts'], output: { entryFileNames: '[name].mjs' } } },
    ssr: { noExternal: true },
  });
  ({ openDoor } = await import(pathToFileURL(join(made, 'phone.mjs')).href));
  ({ offerPhone } = await import(pathToFileURL(join(made, 'phone-inbox.mjs')).href));
});

after(() => rm(made, { recursive: true, force: true }));

/** A door, what came in through it, and whether it closed by itself. */
async function open(context: TestContext, options: Partial<DoorOptions> = {}) {
  const taken: Arrival[] = [];
  const seen = { visits: 0, closed: 0 };
  const door = await openDoor({
    take: async (arrival) => void taken.push(arrival),
    onVisit: () => (seen.visits += 1),
    onClose: () => (seen.closed += 1),
    host: '127.0.0.1',
    ...options,
  });
  context.after(() => door.close());
  return { door, taken, seen };
}

const JPEG = Buffer.from('ffd8ffe000104a464946', 'hex');
const photo = (size = 5000) => Buffer.concat([JPEG, randomBytes(size - JPEG.length)]);
const pdf = Buffer.from('%PDF-1.7\n%Not a real one, but it starts like one.');
const newId = () => randomBytes(12).toString('hex');
const VISIT = newId();
const MB = 1024 * 1024;

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

/** A request as any program in the network could make it. */
function call(address: string, { method = 'GET', headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: Buffer | string } = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const request = ask(address, { method, headers, agent: false }, (response) => {
      const parts: Buffer[] = [];
      response.on('data', (part: Buffer) => parts.push(part)).on('error', reject);
      response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(parts).toString() }));
    });
    request.on('error', reject).end(body);
  });
}

/** What the page does with a photo. */
const send = (door: Pick<Door, 'address'>, body: Buffer, { id = newId(), visit = VISIT, name = 'Photo 1.jpg' } = {}) =>
  call(`${door.address}papers/${visit}/${id}?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { origin: new URL(door.address).origin }, body });

const news = async (door: Pick<Door, 'address'>, visit = VISIT, seen: number | '' = ''): Promise<PhoneNews> => JSON.parse((await call(`${door.address}news/${visit}/${seen}`)).body);

/** The beginning of a photo on a connection of its own. Comes back once the door is waiting for the rest. */
async function begin(door: Door, size: number, id = newId()): Promise<Socket> {
  const { host, hostname, port, pathname, origin } = new URL(door.address);
  const socket = connect(Number(port), hostname);
  socket.write(`POST ${pathname}papers/${VISIT}/${id}?name=a.jpg HTTP/1.1\r\nHost: ${host}\r\nOrigin: ${origin}\r\nContent-Length: ${size}\r\nExpect: 100-continue\r\n\r\n`);
  const [answer] = (await once(socket, 'data')) as [Buffer];
  assert.match(answer.toString(), /^HTTP\/1\.1 100 /);
  return socket;
}

/** Everything that still comes on a connection until it ends, with or without a goodbye. */
async function rest(socket: Socket): Promise<string> {
  let text = '';
  socket.on('data', (part: Buffer) => (text += part.toString())).on('error', () => {});
  await new Promise((resolve) => socket.on('close', resolve));
  return text;
}

describe('the door for the phone', { concurrency: true, timeout: 60_000 }, () => {
  test('a photo arrives as it was sent', async (context) => {
    const { door, taken } = await open(context);
    const [first, second, id] = [photo(3 * MB), photo(), newId()];
    assert.equal((await send(door, first, { id, name: 'Ölwechsel März & Co.jpg' })).status, 200);
    assert.equal((await send(door, second)).status, 200);
    assert.deepEqual(taken.map(({ name, type }) => [name, type]), [['Ölwechsel März & Co.jpg', 'image/jpeg'], ['Photo 1.jpg', 'image/jpeg']]);
    assert.equal(taken[0]?.id, id);
    assert.ok(first.equals(taken[0]?.bytes ?? Buffer.alloc(0)));
    assert.ok(second.equals(taken[1]?.bytes ?? Buffer.alloc(0)));
  });

  test('the phone only hears that a photo arrived once it is safe', async (context) => {
    const [begun, safe] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const { door } = await open(context, { take: () => (begun.resolve(), safe.promise) });
    let answered = false;
    const answer = send(door, photo()).finally(() => (answered = true));
    await begun.promise;
    assert.deepEqual((await news(door)).papers, []);
    assert.equal(answered, false);
    safe.resolve();
    assert.equal((await answer).status, 200);
    assert.equal((await news(door)).papers.length, 1);
  });

  test('whoever doesn’t know the secret gets the same empty answer every time', async (context) => {
    const { door, taken, seen } = await open(context);
    const { origin, pathname } = new URL(door.address);
    const secret = pathname.slice(1, -1);
    const wrong = `${secret.slice(0, -1)}${secret.endsWith('A') ? 'B' : 'A'}`;
    const answers = await Promise.all([
      call(`${origin}/`),
      call(`${origin}/${secret.slice(0, -1)}/`),
      call(`${origin}/${wrong}/`),
      call(`${origin}/${wrong}/page.css`),
      call(`${origin}/${wrong}/news/${VISIT}/`),
      call(`${origin}/${wrong}/papers/${VISIT}/${newId()}?name=a.jpg`, { method: 'POST', headers: { origin }, body: photo() }),
      call(`${origin}/page.html`, { method: 'PUT', body: 'x' }),
      // What it has doesn't become a list for those who do know it.
      call(`${door.address}papers`),
      call(`${door.address}papers/${VISIT}/${newId()}`),
      call(`${door.address}../../package.json`),
    ]);
    for (const { status, body, headers } of answers) {
      assert.equal(status, 404);
      assert.equal(body, '');
      assert.deepEqual({ ...headers, date: '', connection: '', 'keep-alive': '' }, { ...answers[0]!.headers, date: '', connection: '', 'keep-alive': '' });
    }
    assert.deepEqual([taken.length, seen], [0, { visits: 0, closed: 0 }]);
  });

  test('a website that pretends to live at this address gets nothing', async (context) => {
    const { door, taken } = await open(context);
    const { port, origin } = new URL(door.address);
    for (const host of [`receipts.example:${port}`, `localhost:${port}`, '127.0.0.1', `127.0.0.1:${Number(port) - 1}`]) {
      assert.equal((await call(door.address, { headers: { host } })).status, 404, host);
    }
    for (const from of [undefined, 'null', 'http://receipts.example', origin.replace('http:', 'https:')]) {
      const { status } = await call(`${door.address}papers/${VISIT}/${newId()}?name=a.jpg`, { method: 'POST', headers: from ? { origin: from } : {}, body: photo() });
      assert.equal(status, 404, from);
    }
    assert.equal(taken.length, 0);
  });

  test('many wrong tries close it', async (context) => {
    const { door, seen } = await open(context);
    const { origin } = new URL(door.address);
    // Browsers ask for these by themselves.
    for (let n = 0; n < 60; n += 1) await call(`${origin}/favicon.ico`);
    assert.equal((await call(door.address)).status, 200);
    let tries = 0;
    while (tries < 200 && (await call(`${origin}/${newId()}/`).then(() => true, () => false))) tries += 1;
    assert.ok(tries > 40 && tries < 60, `${tries} tries`);
    assert.equal(seen.closed, 1);
    await assert.rejects(call(door.address), { code: 'ECONNREFUSED' });
  });

  test('it takes photos and PDFs and nothing else, whatever they are called', async (context) => {
    const { door, taken } = await open(context);
    const heic = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1');
    for (const [body, name] of [[Buffer.from('Oil change, $49.99'), 'receipt.jpg'], [Buffer.from('<script>alert(1)</script>'), 'receipt.pdf'], [Buffer.from('MZ\x90\0'), 'receipt.png'], [heic, 'IMG_0417.HEIC'], [Buffer.alloc(0), 'empty.jpg']] as const) {
      assert.equal((await send(door, body, { name })).status, 415, name);
    }
    assert.equal(taken.length, 0);
    assert.equal((await send(door, pdf, { name: 'invoice' })).status, 200);
    assert.deepEqual(taken.map(({ name, type }) => [name, type]), [['invoice', 'application/pdf']]);
  });

  test('a file that is too large stays outside', async (context) => {
    const { door, taken } = await open(context);
    assert.equal((await send(door, photo(50 * MB))).status, 200);
    assert.equal((await send(door, photo(50 * MB + 1))).status, 413);
    // One that doesn't say how large it is.
    const { origin } = new URL(door.address);
    const { status } = await call(`${door.address}papers/${VISIT}/${newId()}?name=a.jpg`, { method: 'POST', headers: { origin, 'transfer-encoding': 'chunked' }, body: photo() });
    assert.equal(status, 413);
    assert.equal(taken.length, 1);
  });

  test('after a hundred files it takes no more', async (context) => {
    const { door, taken } = await open(context);
    const last = newId();
    for (let n = 0; n < 99; n += 1) assert.equal((await send(door, photo(100))).status, 200);
    assert.equal((await send(door, photo(100), { id: last })).status, 200);
    assert.equal((await send(door, photo(100))).status, 507);
    // The answer to the last one could have got lost.
    assert.equal((await send(door, photo(100), { id: last })).status, 200);
    assert.equal(taken.length, 100);
  });

  test('together the files can have 500 MB, and what never came doesn’t count', async (context) => {
    const { door } = await open(context);
    const begun = await Promise.all(Array.from({ length: 10 }, () => begin(door, 50 * MB)));
    assert.equal((await send(door, photo())).status, 507);
    for (const socket of begun) socket.destroy();
    await until(async () => (await send(door, photo())).status === 200);
  });

  test('a connection that breaks halfway leaves nothing behind', async (context) => {
    const { door, taken } = await open(context);
    const [whole, id, next] = [photo(MB), newId(), newId()];
    const socket = await begin(door, whole.length, id);
    socket.write(whole.subarray(0, whole.length / 2));
    // Everything has its turn. Once this has its answer, the door also has the half, and later it knows that it broke.
    await news(door);
    socket.resetAndDestroy();
    assert.equal((await send(door, photo(), { id: next })).status, 200);
    assert.deepEqual(taken.map((arrival) => arrival.id), [next]);
    assert.equal((await send(door, whole, { id })).status, 200);
    assert.deepEqual(taken.map((arrival) => arrival.id), [next, id]);
    assert.ok(whole.equals(taken[1]?.bytes ?? Buffer.alloc(0)));
  });

  test('a photo that is sent twice is taken once', async (context) => {
    const { door, taken } = await open(context);
    const [body, id] = [photo(), newId()];
    // Both at the same time, as when the phone gives up on a connection that isn't broken after all.
    const both = await Promise.all([begin(door, body.length, id), begin(door, body.length, id)]);
    for (const socket of both) socket.write(body);
    for (const answer of await Promise.all(both.map(rest))) assert.match(answer, /^HTTP\/1\.1 200 /);
    assert.equal((await send(door, body, { id })).status, 200);
    assert.equal(taken.length, 1);
  });

  test('what couldn’t be saved can be sent again', async (context) => {
    let isFull = true;
    const { door } = await open(context, { take: async () => assert.ok(!isFull, 'C:\\Users\\Somebody is full') });
    const id = newId();
    const { status, body } = await send(door, photo(), { id });
    assert.deepEqual([status, body], [500, '']);
    assert.deepEqual((await news(door)).papers, []);
    isFull = false;
    assert.equal((await send(door, photo(), { id })).status, 200);
  });

  test('a phone hears what became of its photos, and nothing about those of others', async (context) => {
    const { door } = await open(context);
    const [mine, other, visit] = [newId(), newId(), newId()];
    await send(door, photo(), { id: mine });
    await send(door, pdf, { id: other, visit, name: 'invoice.pdf' });
    const first = await news(door);
    assert.deepEqual(first.papers, [{ id: mine, name: 'Photo 1.jpg', text: null }]);
    // Now it waits until there is something new. Once the second one has its answer, the door also has the first.
    const next = news(door, VISIT, first.seen);
    await news(door);
    door.say('nobody knows this one', 'Nothing.');
    door.say(mine, 'Oil and filter changed, March 14. In the log of your Torrent.');
    assert.deepEqual((await next).papers, [{ id: mine, name: 'Photo 1.jpg', text: 'Oil and filter changed, March 14. In the log of your Torrent.' }]);
    assert.deepEqual((await news(door, visit)).papers, [{ id: other, name: 'invoice.pdf', text: null }]);
  });

  test('what is on its way when it closes still arrives, and nothing after that', async (context) => {
    const { door, taken, seen } = await open(context);
    const whole = photo(MB);
    const socket = await begin(door, whole.length);
    const closed = door.close();
    socket.write(whole);
    assert.match(await rest(socket), /^HTTP\/1\.1 200 /);
    await closed;
    assert.ok(whole.equals(taken[0]?.bytes ?? Buffer.alloc(0)));
    await assert.rejects(send(door, photo()), { code: 'ECONNREFUSED' });
    // The owner did it, so nobody has to tell them.
    assert.equal(seen.closed, 0);
  });

  test('a phone that has gone doesn’t keep it from closing', async (context) => {
    const { door, taken } = await open(context);
    const socket = await begin(door, MB);
    const start = performance.now();
    await door.close();
    const took = performance.now() - start;
    assert.ok(took > 2500 && took < 9000, `${took} ms`);
    assert.equal(await rest(socket), '');
    assert.equal(taken.length, 0);
  });

  test('the page can use nothing but its own files, and nobody keeps them', async (context) => {
    const { door, seen } = await open(context);
    const { status, headers, body } = await call(door.address);
    assert.equal(status, 200);
    assert.equal(seen.visits, 1);
    assert.equal(headers['cache-control'], 'no-store');
    assert.equal(headers['referrer-policy'], 'no-referrer');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.match(String(headers['content-security-policy']), /^default-src 'none'; script-src 'self';.* frame-ancestors 'none'$/);
    for (const [, file] of [...body.matchAll(/(?:href|src)="([^"]+)"/g), ...(await call(`${door.address}page.css`)).body.matchAll(/url\('([^']+)'\)/g)]) {
      assert.equal((await call(`${door.address}${file}`)).status, 200, file);
    }
  });

  test('whatever isn’t HTTP gets no answer', async (context) => {
    const { door, seen } = await open(context);
    const { hostname, port } = new URL(door.address);
    for (let n = 0; n < 60; n += 1) {
      const socket = connect(Number(port), hostname);
      // How a browser starts when it tries https: first.
      socket.write(Buffer.from('16030100c8010000c40303', 'hex'));
      assert.equal(await rest(socket), '');
    }
    assert.equal(seen.closed, 0);
  });
});

test('after 15 minutes without use it closes, even while a page is open', { timeout: 60_000 }, async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const minutes = (count: number) => context.mock.timers.tick(count * 60_000);
  const { door, seen } = await open(context);
  minutes(14);
  await send(door, photo());
  minutes(14);
  assert.equal((await call(door.address)).status, 200);
  minutes(14);
  const waiting = news(door, VISIT, (await news(door)).seen);
  // A connection on which nobody ever says anything.
  const { hostname, port } = new URL(door.address);
  const quiet = connect(Number(port), hostname);
  await once(quiet, 'connect');
  const heard = rest(quiet);
  // Once this one has its answer, the door also has the one before.
  await news(door);
  assert.equal(seen.closed, 0);
  minutes(1);
  assert.equal(seen.closed, 1);
  assert.equal((await waiting).isOver, true);
  await door.close();
  assert.equal(await heard, '');
  await assert.rejects(call(door.address), { code: 'ECONNREFUSED' });
  assert.equal(seen.closed, 1);
});

/** A folder for the cars, its Inbox, and what the app does with the phone. */
async function atHome(context: TestContext) {
  const bin: string[] = [];
  const folder = await RecordFolder.open(await mkdtemp(join(made, 'data-')), () => {});
  await folder.load();
  const inbox = new Inbox(() => join(folder.path, 'Inbox'), () => {}, async (path) => void bin.push(basename(path)));
  const phone = offerPhone(folder, { host: '127.0.0.1' });
  context.after(() => folder.close());
  context.after(() => phone.close());
  return { folder, inbox, bin, phone };
}

test('what a phone sends waits in the Inbox, and whoever sent it hears what became of it', { timeout: 60_000 }, async (context) => {
  const { folder, inbox, bin, phone } = await atHome(context);
  const [address = ''] = await phone.open();
  const [mine, other, again, body] = [newId(), newId(), newId(), photo()];
  const texts = async (visit: string) => (await news({ address }, visit)).papers.map(({ text }) => text);
  await send({ address }, body, { visit: mine });
  await send({ address }, photo(), { visit: other });
  // The Inbox hides what ends like this, because other programs only put it down for a moment.
  await send({ address }, pdf, { visit: other, name: 'Tires.tmp' });
  // The same photo once more, for example after the page was opened a second time.
  await send({ address }, body, { visit: again });
  await until(async () => (await inbox.list()).length === 3);
  assert.deepEqual((await inbox.list()).map(({ name }) => name), ['Photo 1.jpg', 'Photo 1 (2).jpg', 'Tires.tmp.pdf']);
  assert.ok(body.equals(await readFile(join(folder.path, 'Inbox', 'Photo 1.jpg'))));

  await phone.say('Photo 1.jpg', 'Oil changed.');
  await phone.say('Photo 1 (2).jpg', 'Four new tires.');
  await phone.say('From the scanner.pdf', 'Nobody sent this.');
  assert.deepEqual([await texts(mine), await texts(other), await texts(again)], [['Oil changed.'], ['Four new tires.', null], ['Oil changed.']]);

  // A phone doesn't keep a photo that was taken on a page, so this one can be the only one.
  await inbox.done('Photo 1.jpg');
  phone.forget('Photo 1.jpg');
  assert.deepEqual(bin, ['Photo 1.jpg']);
  await send({ address }, photo(), { visit: other });
  await phone.say('Photo 1.jpg', 'New battery.');
  assert.deepEqual([await texts(mine), await texts(other)], [['Oil changed.'], ['Four new tires.', null, 'New battery.']]);
});

test('only the last code is good, and none after the owner has left', async (context) => {
  const { phone } = await atHome(context);
  const [first, second] = await Promise.all([phone.open(), phone.open()]);
  assert.equal((await call(second[0]!)).status, 200);
  await assert.rejects(call(first[0]!), { code: 'ECONNREFUSED' });
  const third = phone.open();
  await phone.close();
  await assert.rejects(call((await third)[0]!), { code: 'ECONNREFUSED' });
  await assert.rejects(call(second[0]!), { code: 'ECONNREFUSED' });
  await phone.say('Photo 1.jpg', 'Nobody is there to hear it.');
});

describe('the page on the phone', { concurrency: true }, () => {
  let browser: Browser | null = null;

  before(async () => {
    browser = await chromium.launch({ channel: 'chrome' }).catch((error: unknown) => {
      if (process.env.CI) throw error;
      return null;
    });
  });

  after(() => browser?.close());

  type Run = (page: Page, opened: Awaited<ReturnType<typeof open>>) => Promise<void>;

  /** Also fails if the page reports an error, asks anybody but the door for something, or is too wide for a small phone. */
  const scenario = (name: string, run: Run, options: Partial<DoorOptions> = {}) =>
    void test(name, { timeout: 60_000 }, async (context) => {
      if (!browser) return context.skip('Google Chrome is not installed');
      const opened = await open(context, options);
      const phone = await browser.newContext({ ...PHONE, locale: 'en-US' });
      context.after(() => phone.close());
      phone.setDefaultTimeout(20_000);
      const problems: string[] = [];
      phone.on('weberror', (error) => problems.push(String(error.error())));
      phone.on('console', (message) => {
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text());
      });
      phone.on('request', (request) => {
        if (!request.url().startsWith(opened.door.address) && !request.url().startsWith('blob:')) problems.push(`It asked for ${request.url()}`);
      });
      const page = await phone.newPage();
      await page.goto(opened.door.address);
      try {
        await run(page, opened);
      } catch (error) {
        throw new Error(`The page showed: ${await page.locator('body').innerText()}\nProblems: ${problems.join('\n') || 'none'}`, { cause: error });
      }
      await page.setViewportSize({ width: 320, height: 568 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
      assert.deepEqual(problems, []);
    });

  const says = (page: Page, text: string, timeout?: number) => page.getByRole('status').getByText(text, { exact: true }).waitFor({ timeout });
  const lists = (page: Page, text: string) => page.getByRole('listitem').getByText(text, { exact: true }).waitFor();

  /** Presses a button, and gives back what the phone would open. */
  async function press(page: Page, button: 'Take a photo' | 'Choose files'): Promise<FileChooser> {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: button }).tap();
    return chooser;
  }

  const file = (name: string, buffer: Buffer) => ({ name, buffer, mimeType: 'application/octet-stream' });
  const takePhoto = async (page: Page, buffer: Buffer) => (await press(page, 'Take a photo')).setFiles(file('image.jpg', buffer));
  const chooseFiles = async (page: Page, ...files: ReturnType<typeof file>[]) => (await press(page, 'Choose files')).setFiles(files);

  /** A photo that really is one. */
  const photoOf = async (page: Page, color: string): Promise<Buffer> => {
    const address = await page.evaluate((color) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 400 });
      const brush = canvas.getContext('2d')!;
      brush.fillStyle = color;
      brush.fillRect(0, 0, 300, 400);
      return canvas.toDataURL('image/jpeg');
    }, color);
    return Buffer.from(address.slice(address.indexOf(',') + 1), 'base64');
  };

  const OIL = 'Oil and filter changed, March 14. In the log of your Torrent.';

  scenario('it sends one photo after the other and shows what became of them', async (page, { door, taken, seen }) => {
    await says(page, 'They go straight to Glovebox on your computer.');
    assert.equal(seen.visits, 1);
    const [first, second] = [await photoOf(page, '#ff0000'), await photoOf(page, '#0000ff')];
    await takePhoto(page, first);
    await says(page, 'It’s on your computer.');
    await takePhoto(page, second);
    await says(page, 'Both are on your computer.');
    assert.deepEqual(taken.map(({ name, type }) => [name, type]), [['Photo 1.jpg', 'image/jpeg'], ['Photo 2.jpg', 'image/jpeg']]);
    assert.ok(first.equals(taken[0]!.bytes) && second.equals(taken[1]!.bytes));
    // The last one is at the top, with its picture.
    const [red = 0, , blue = 0] = await page.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => [...canvas.getContext('2d')!.getImageData(84, 108, 1, 1).data]);
    assert.ok(blue > 200 && red < 50);
    door.say(taken[0]!.id, OIL);
    await lists(page, OIL);
    assert.deepEqual(await page.locator('li .text').allInnerTexts(), ['Arrived', OIL.replace(' 14', '\u00a014')]);
  });

  scenario('it asks the phone for the camera, or for several photos and PDFs', async (page, { taken }) => {
    const camera = await press(page, 'Take a photo');
    assert.equal(camera.isMultiple(), false);
    // An iPhone turns its photos into JPEG for these two. With 'image/*' it would send HEIC.
    assert.deepEqual(await camera.element().evaluate((input: HTMLInputElement) => [input.accept, input.getAttribute('capture')]), ['image/jpeg,image/png', 'environment']);
    const files = await press(page, 'Choose files');
    assert.equal(files.isMultiple(), true);
    assert.deepEqual(await files.element().evaluate((input: HTMLInputElement) => [input.accept, input.getAttribute('capture')]), ['image/jpeg,image/png,application/pdf', null]);
    await files.setFiles([file('Page 1.jpg', photo()), file('Page 2.jpg', photo()), file('Tires.pdf', pdf)]);
    await says(page, 'All 3 are on your computer.');
    assert.deepEqual(taken.map(({ name }) => name), ['Page 1.jpg', 'Page 2.jpg', 'Tires.pdf']);
  });

  scenario('it sends a photo again by itself once the connection is back', async (page, { taken }) => {
    await page.context().setOffline(true);
    await takePhoto(page, photo());
    await lists(page, 'The connection broke. This goes out again by itself.');
    await says(page, 'Your phone can’t reach your computer. It keeps trying.');
    await page.context().setOffline(false);
    await says(page, 'It’s on your computer.');
    assert.equal(taken.length, 1);
  });

  scenario('it notices right away that the computer is back', async (page) => {
    await says(page, 'They go straight to Glovebox on your computer.');
    await page.context().setOffline(true);
    // As if the phone had been in a pocket.
    await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
    await says(page, 'Your phone can’t reach your computer. It keeps trying.');
    await page.context().setOffline(false);
    // There is no news, so a page that waited for some would take 25 seconds.
    await says(page, 'They go straight to Glovebox on your computer.', 10_000);
  });

  scenario('it still knows what has arrived after the phone had to load it again', async (page, { door, taken }) => {
    await chooseFiles(page, file('Battery & tires #2 <b>.pdf', pdf));
    await says(page, 'It’s on your computer.');
    assert.equal(taken[0]?.name, 'Battery & tires #2 <b>.pdf');
    door.say(taken[0]!.id, OIL);
    await page.reload();
    await says(page, 'It’s on your computer.');
    await lists(page, OIL);
    await lists(page, 'Battery & tires #2 <b>');
  });

  scenario('it says what to do about a file that doesn’t get through', async (page, { taken }) => {
    await chooseFiles(page, file('IMG_0417.HEIC', Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1')));
    await lists(page, 'Glovebox can’t read this kind of file. Take a photo of it instead.');
    await says(page, 'It hasn’t arrived.');
    await using large = await openFile(join(made, 'large.pdf'), 'w');
    await large.truncate(50 * MB + 1);
    await (await press(page, 'Choose files')).setFiles(join(made, 'large.pdf'));
    await lists(page, 'This file is too large. Take a photo of it instead.');
    await takePhoto(page, photo());
    await says(page, '1 of 3 has arrived.');
    assert.equal(taken.length, 1);
  });

  let isFull = true;
  scenario(
    'it sends again what the computer couldn’t save, when the owner says so',
    async (page) => {
      await takePhoto(page, photo());
      await lists(page, 'Your computer couldn’t save this. Look at Glovebox there, then send it again.');
      isFull = false;
      await page.getByRole('button', { name: 'Send again' }).tap();
      await says(page, 'It’s on your computer.');
      await page.getByRole('button', { name: 'Send again' }).waitFor({ state: 'hidden' });
    },
    { take: async () => assert.ok(!isFull) },
  );

  scenario('it says when Glovebox has closed it, and how to go on', async (page, { door }) => {
    await takePhoto(page, photo());
    await says(page, 'It’s on your computer.');
    await door.close();
    await says(page, 'Glovebox has closed this page.');
    await says(page, 'Everything has arrived. To send more, press “Use your phone” on your computer again and scan the new code.');
    assert.equal(await page.getByRole('button').count(), 0);
  });

  scenario('it knows another way when the camera doesn’t open', async (page) => {
    // What Chrome on Android does without the permission for the camera.
    await page.locator('#camera').evaluate((camera) =>
      camera.addEventListener('click', (event) => {
        event.preventDefault();
        camera.dispatchEvent(new Event('cancel'));
      }),
    );
    await page.getByRole('button', { name: 'Take a photo' }).tap();
    await says(page, 'Didn’t the camera open? Then take the photos with your camera app, and press “Choose files” here.');
  });
});

test('the phone gets an address in the home network, and none of the computer’s other ones', () => {
  const card = (address: string, mac = '3c:52:82:01:02:03', netmask = '255.255.255.0') => [{ address, mac, netmask, family: 'IPv4' as const, internal: false, cidr: null }];
  const wifi = { 'Wi-Fi': card('192.168.1.23') };
  const software = {
    'vEthernet (WSL (Hyper-V firewall))': card('172.22.80.1', '00:15:5d:01:02:03'),
    'VMware Network Adapter VMnet8': card('192.168.75.1', '00:50:56:c0:00:08'),
    'Ethernet 3': card('10.20.30.40', '00:ff:01:02:03:04'),
    Tailscale: card('100.101.102.103', '00:00:00:00:00:00', '255.255.255.255'),
  };
  assert.deepEqual(pickAddresses({ ...software, ...wifi }, ['10.20.30.40', '192.168.1.23']), ['192.168.1.23'], 'a VPN would like to be the best way');
  assert.deepEqual(pickAddresses({ ...wifi, Ethernet: card('192.168.1.50') }, ['192.168.1.50', '192.168.1.23']), ['192.168.1.50', '192.168.1.23'], 'with a cable too');
  assert.deepEqual(pickAddresses({ 'Local Area Connection* 10': card('192.168.137.1'), ...wifi }, ['192.168.1.23']), ['192.168.1.23', '192.168.137.1'], 'the computer is a hotspot too');
  assert.deepEqual(pickAddresses({ 'vEthernet (Home)': card('192.168.1.23', '00:15:5d:01:02:03') }, ['192.168.1.23']), ['192.168.1.23'], 'Hyper-V has taken over the card');
  assert.deepEqual(pickAddresses({ ...software, Ethernet: card('203.0.113.7') }, ['203.0.113.7']), [], 'right on the internet, or not connected at all');
});

test('Windows says where the router is in every language', () => {
  const table = [
    'Aktive Routen:',
    '     Netzwerkziel    Netzwerkmaske          Gateway    Schnittstelle Metrik',
    '          0.0.0.0          0.0.0.0      192.168.1.1     192.168.1.23     55',
    '          0.0.0.0          0.0.0.0      192.168.1.1     192.168.1.50     25',
    '          0.0.0.0          0.0.0.0   Auf Verbindung      10.20.30.40      5',
    '        127.0.0.0        255.0.0.0   Auf Verbindung         127.0.0.1    331',
    'Ständige Routen:',
    '  Netzwerkadresse          Netzmaske  Gatewayadresse  Metrik',
    '          0.0.0.0          0.0.0.0      192.168.1.1       1',
  ];
  assert.deepEqual(waysOutIn(table.join('\r\n')), ['192.168.1.50', '192.168.1.23']);
  assert.deepEqual(waysOutIn(''), []);
});

test('the rules of the firewall tell whether a phone gets in', () => {
  const program = 'C:\\Users\\Somebody\\AppData\\Local\\Programs\\Glovebox\\Glovebox.exe';
  const rule = (action: string, network = '', app = program) => `    {0A1B2C3D}    REG_SZ    v2.33|Action=${action}|Active=TRUE|Dir=In|Protocol=6|${network && `Profile=${network}|`}App=${app}|Name=Glovebox|`;
  const says = (...rules: string[]) => readRules(rules.join('\r\n'), program);
  assert.equal(says(), 'asks');
  assert.equal(says(rule('Allow', 'Private')), 'private only');
  assert.equal(says(rule('Allow', 'Private'), rule('Allow', 'Public')), 'open');
  assert.equal(says(rule('Allow')), 'open', 'a rule without a network is for all of them');
  assert.equal(says(rule('Block', 'Private'), rule('Block', 'Public')), 'closed');
  assert.equal(says(rule('Allow'), rule('Block', 'Public')), 'private only', 'the one that blocks wins');
  assert.equal(says(rule('Block', '', `${program}.old`)), 'asks', 'another program');
  assert.equal(says(rule('Allow').replace('TRUE', 'FALSE'), rule('Allow').replace('Protocol=6', 'Protocol=17')), 'asks', 'switched off, and not for this kind of connection');
});

test('the code has every square of the address, and a light edge around it', () => {
  const address = 'http://192.168.1.23:45678/abcdefghijklmnopqrstuv/';
  const { size, path } = qrCode(address);
  const squares = path.match(/M\d+ \d+h1v1h-1z/g) ?? [];
  assert.equal(squares.join(''), path);
  const code = encode(address, { ecc: 'M', border: 0 }).data;
  assert.equal(size, code.length + 8);
  assert.deepEqual(squares, code.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? `M${x + 4} ${y + 4}h1v1h-1z` : []))));
});

/** Tries until it is so, because the other side takes a moment to notice. */
async function until(isSo: () => Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await isSo()); tries += 1) {
    assert.ok(tries < 100, 'It never happened');
    await pause(20);
  }
}
