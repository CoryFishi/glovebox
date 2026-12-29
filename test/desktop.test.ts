import assert from 'node:assert/strict';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { chmod, copyFile, cp, mkdir, mkdtemp, readdir, readFile, rename, rm, truncate, writeFile } from 'node:fs/promises';
import { request, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium, type JSHandle, type Page } from 'playwright-core';
import { build } from 'vite';
import { changed, filePath, newCar, newEntry, newNote, newPaper, only, type GloveboxRecord, type Paper } from '../src/core/records.ts';
import { isReadOnly } from '../src/core/guard.ts';
import type { Change } from '../src/core/versions.ts';
import type { DesktopShelf } from '../src/web/desktop-shelf.ts';
import type { Desktop } from '../src/web/desktop.ts';
import { follow, give, goTo, heading, isDrawn, openFirst, press, says, SLOW, soon, takesFrom } from './in-chrome.ts';

/**
 * The finished desktop app, always with a data folder of its own. Most of it
 * happens on an empty page inside the app, because this is about the app and
 * not about what the page looks like.
 */

const torrent = newCar('2008 Pontiac Torrent', new Date('2026-12-01T12:00:00Z'));
const civic = newCar('2026 Honda Civic Hybrid', new Date('2026-12-02T12:00:00Z'));

declare global {
  interface Window {
    /** On the empty page: what the page gets from the app. */
    glovebox: Desktop;
    __TAURI_INTERNALS__: { invoke: (command: string, given: unknown, how?: unknown) => Promise<unknown> };
  }
}

const PAGE = 'http://tauri.localhost/';
const BUILT = join('target', 'debug');

/** Whoever is working on this computer can name a program here that starts another one where nobody sees its windows. */
const ASIDE = process.env.GLOVEBOX_ASIDE;

const SWITCHES = [
  // The tests look into the page through this. The system picks the port.
  '--remote-debugging-port=0',
  // What the app has without a test. The switches of a test take the place of its own.
  '--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection',
  // Nobody sees this window, and it still has to go on at full speed.
  '--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows',
  // Nothing here looks at the 3D cars, and without a graphics card they take longer to draw than everything else together.
  ...(SLOW > 1 ? ['--disable-gpu --disable-software-rasterizer'] : []),
].join(' ');

const run = promisify(execFile);

/** The folder with the page as the app gets it, made before the first test. */
let pages = '';

describe('the desktop app', { skip: process.platform !== 'win32' && 'the app is for Windows' }, () => {
  let made = '';

  before(async () => {
    made = await mkdtemp(join(tmpdir(), 'glovebox-app-'));
    pages = join(made, 'page');
    // With files instead of the dialogs of Windows, the programs it opens and Bluetooth: crates/app/src/stand_in.rs
    const app = run('cargo', ['build', '--quiet', '-p', 'glovebox', '-p', 'glovebox-connector', '--features', 'glovebox/stand-in'], { maxBuffer: 2 ** 26 });
    await build({ mode: 'app', logLevel: 'error', build: { outDir: pages, emptyOutDir: true } });
    // The parts of the page that use the app, so that a test can call them inside the page.
    const entry = ['desktop', 'desktop-shelf', 'bluetooth'].map((part) => `src/web/${part}.ts`);
    await build({ configFile: false, publicDir: false, logLevel: 'error', plugins: [takesFrom(join(pages, 'assets'))], build: { outDir: join(pages, 'parts'), lib: { entry, formats: ['es'] } } });
    await writeFile(join(pages, 'parts', 'test.js'), "import { desktop } from './desktop.js';\nwindow.glovebox = desktop;\n");
    await writeFile(join(pages, 'parts', 'empty.html'), '<!doctype html><title>Test</title><script type="module" src="test.js"></script>');
    await app;
  });

  after(() => rm(made, { recursive: true, force: true }));

  test('the page and the 3D cars load without a web server', async () => {
    await using glovebox = await start();
    const { page } = glovebox;
    await page.goto(PAGE);
    await page.waitForFunction(() => document.getElementById('root')?.hasChildNodes());
    const cars = join(pages, 'cars');
    const name = (await readdir(cars)).find((name) => name.endsWith('.bin')) ?? '';
    const size = await page.evaluate(async (address) => {
      const { body } = await fetch(address);
      return body && (await new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).byteLength;
    }, `cars/${name}`);
    assert.equal(size, gunzipSync(await readFile(join(cars, name))).byteLength);
  });

  test('a car becomes a file, and a note from elsewhere shows up by itself', async () => {
    await using glovebox = await start();
    const { page, shelf } = glovebox;
    const { folder } = await shelf.evaluate((shelf) => shelf.state());
    assert.deepEqual(folder, { name: 'Cars', path: join(glovebox.data, 'Cars'), state: 'connected' });
    const path = folder?.path ?? '';

    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    assert.deepEqual(await everythingIn(path), [torrent]);

    await addNote(path, torrent.id, 'Tires rotated.');
    await page.waitForFunction((shelf) => shelf.state().records?.some((record) => record.kind === 'note' && record.text === 'Tires rotated.'), shelf);

    await shelf.evaluate((shelf) => shelf.remove(...(shelf.state().records ?? [])));
    assert.deepEqual(await readdir(path), []);
  });

  test('in another folder nothing gets lost or overwritten', async () => {
    await using glovebox = await start();
    const { app, data, shelf } = glovebox;
    const [mine, theirs] = [join(data, 'Cars'), join(data, 'Elsewhere')];
    const older = { ...torrent, at: '2026-11-01T12:00:00.000Z', name: 'Pontiac' };
    const newer = { ...civic, at: '2026-12-24T12:00:00.000Z', vinEnd: '1234' };
    const [before, there] = [newNote(torrent.id, 'New battery.', 'owner', new Date('2026-12-03T12:00:00Z')), newCar('2015 Mazda 3')];
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, civic, before] as GloveboxRecord[]);
    await mkdir(theirs);
    await write(theirs, older, newer, there);
    await writeFile(join(theirs, civic.id, 'plan.txt'), 'Not from Glovebox.');

    await choose(data, null);
    await shelf.evaluate((shelf) => shelf.chooseFolder());
    assert.equal((await shelf.evaluate((shelf) => shelf.state())).folder?.path, mine);

    await choose(data, theirs);
    await shelf.evaluate((shelf) => shelf.chooseFolder());
    const { records, folder } = await shelf.evaluate((shelf) => shelf.state());
    const all = [before, newer, there, torrent].sort(byId);
    assert.deepEqual(folder, { name: 'Elsewhere', path: theirs, state: 'connected' });
    assert.deepEqual(records?.sort(byId), all);
    assert.deepEqual(await everythingIn(theirs), all);
    assert.equal(await readFile(join(theirs, civic.id, 'plan.txt'), 'utf8'), 'Not from Glovebox.');
    // The old folder is still there as it was, in case somebody chose the wrong one.
    assert.deepEqual(await everythingIn(mine), [before, civic, torrent].sort(byId));

    await app.close();
    await using again = await start(data);
    assert.deepEqual((await again.shelf.evaluate((shelf) => shelf.state())).folder, folder);
  });

  test('the page tells what becomes of the old folder', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    await mkdir(join(data, 'Elsewhere'));
    await choose(data, join(data, 'Elsewhere'));
    await page.goto(`${PAGE}#/data`);
    await page.getByRole('button', { name: 'Choose another folder' }).click();
    await page.getByText('The old one keeps its files.').waitFor();
    assert.match((await page.locator('.path').textContent()) ?? '', /Elsewhere$/);
  });

  test('says when something can’t be saved, and makes up for it later', async () => {
    await using glovebox = await start();
    const { data, shelf } = glovebox;
    const stick = join(data, 'Stick');
    await mkdir(stick);
    await choose(data, stick);
    await shelf.evaluate((shelf) => shelf.chooseFolder());
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, civic]);

    // As if somebody had unplugged it.
    await rename(stick, `${stick} in a pocket`);
    const note = newNote(torrent.id, 'New battery.', 'owner');
    await shelf.evaluate((shelf, car) => shelf.remove(car), civic);
    await shelf.evaluate((shelf, note) => shelf.save(note), note);
    const without = await shelf.evaluate((shelf) => shelf.state());
    assert.deepEqual(without.folder, { name: 'Stick', path: stick, state: 'failed', reason: 'The folder isn’t there any more.' });
    assert.equal(without.forgetful, true);
    assert.deepEqual(without.records, [torrent, note]);
    assert.deepEqual((await readdir(data)).filter((name) => name.startsWith('Stick')), ['Stick in a pocket']);

    await rename(`${stick} in a pocket`, stick);
    await shelf.evaluate((shelf) => shelf.load());
    const back = await shelf.evaluate((shelf) => shelf.state());
    assert.equal(back.folder?.state, 'connected');
    assert.equal(back.forgetful, false);
    assert.deepEqual(await everythingIn(stick), [note, torrent].sort(byId));
  });

  test('never writes over a file it can’t read, and makes up for it once it can', async () => {
    await using glovebox = await start();
    const { data, page, shelf } = glovebox;
    const plan = newEntry('plan', torrent.id, { jobs: { oil: { every: { km: 8000 } } } }, new Date('2026-12-03T12:00:00Z'));
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, plan] as GloveboxRecord[]);
    const path = join(data, 'Cars', torrent.id, 'plan.json');
    const half = (await readFile(path, 'utf8')).slice(0, 60);
    await writeFile(path, half);
    await page.waitForFunction((shelf) => shelf.state().folder?.unreadable, shelf);

    await shelf.evaluate((shelf, plan) => shelf.save(plan), changed(plan, { use: 'hard' }));
    const { folder, forgetful, records } = await shelf.evaluate((shelf) => shelf.state());
    assert.deepEqual([folder?.unreadable, forgetful], [[`${torrent.id}/plan.json`], true]);
    assert.equal(only(records ?? [], 'plan')[0]?.use, 'hard');
    assert.equal(await readFile(path, 'utf8'), half);

    // It is whole again, and Claude has changed it in the meantime.
    await writeFile(path, JSON.stringify(changed(plan, { engine: '3.4' })));
    await page.waitForFunction((shelf) => !shelf.state().forgetful, shelf);
    const { use, engine, jobs } = JSON.parse(await readFile(path, 'utf8'));
    assert.deepEqual({ use, engine, jobs }, { use: 'hard', engine: '3.4', jobs: plan.jobs });
  });

  test('a change goes on top of what is in the file by now, and one that doesn’t fit holds up no other', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    const cars = join(data, 'Cars');
    const save = (...changes: Change[]) => page.evaluate((changes) => window.glovebox.records.save(changes), changes);
    const work = newEntry('work', torrent.id, { by: 'owner', on: '2026-12-03', jobs: ['oil'] }, new Date('2026-12-03T12:00:00Z'));
    await save({ before: null, after: work });
    await writeFile(join(cars, `${work.id}.json`), JSON.stringify(changed(work, { parts: 'Added by Claude' })));

    const long = newNote(torrent.id, 'Shop report. '.repeat(200), 'owner');
    const refused = await save({ before: null, after: long }, { before: work, after: changed(work, { cost: { amount: 48, currency: 'USD' } }) });
    assert.deepEqual(refused, [long.id]);
    const [now, ...others] = only(await everythingIn(cars), 'work');
    assert.deepEqual([now?.parts, now?.cost, others], ['Added by Claude', { amount: 48, currency: 'USD' }, []]);

    // Claude and the owner write a note in the same second.
    const second = new Date('2026-12-04T12:00:00Z');
    for (const by of ['claude', 'owner'] as const) await save({ before: null, after: newNote(torrent.id, 'Smells of gas', by, second) });
    assert.deepEqual(only(await everythingIn(cars), 'note').map(({ by }) => by).sort(), ['claude', 'owner']);
  });

  test('a copy of a car’s folder brings back nothing that was changed or deleted', async () => {
    await using glovebox = await start();
    const { data, shelf } = glovebox;
    const cars = join(data, 'Cars');
    const note = newNote(torrent.id, 'Wrong car', 'owner', new Date('2026-12-03T12:00:00Z'));
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, note] as GloveboxRecord[]);
    await cp(join(cars, torrent.id), join(cars, `${torrent.id} - Copy`), { recursive: true });
    const shown = () => shelf.evaluate(async (shelf) => {
      await shelf.load();
      return shelf.state().records ?? [];
    });

    const right = changed(note, { text: 'Right car' });
    await shelf.evaluate((shelf, note) => shelf.save(note), right);
    assert.deepEqual(only(await shown(), 'note'), [right]);
    await shelf.evaluate((shelf, note) => shelf.remove(note), right);
    assert.deepEqual(await shown(), [torrent]);
    assert.deepEqual(await everythingIn(cars), [torrent, torrent]);
  });

  test('a photo from the owner’s phone waits in the Inbox, and the phone hears what became of it', async () => {
    await using glovebox = await start();
    const { page, data } = glovebox;
    const [address = ''] = await page.evaluate(() => {
      const { phone, inbox } = window.glovebox;
      const heard: string[] = [];
      Object.assign(window, { heard });
      phone.onVisit(() => heard.push('visit'));
      inbox.onChange(() => heard.push('inbox'));
      return phone.open();
    });
    const hears = (news: string) => page.waitForFunction((news) => (window as unknown as { heard: string[] }).heard.includes(news), news);
    assert.match(address, /^http:\/\/127\.0\.0\.1:\d+\//);
    assert.match(await (await fetch(address)).text(), /Take a photo/);
    await hears('visit');

    const photo = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.from('Not much of a photo, but it starts like one.')]);
    const sent = await fetch(`${address}papers/visit-of-a-phone/photo-of-a-phone?name=Photo%201.jpg`, { method: 'POST', headers: { origin: new URL(address).origin }, body: photo });
    assert.equal(sent.status, 200);
    assert.ok(photo.equals(await readFile(join(data, 'Cars', 'Inbox', 'Photo 1.jpg'))));
    await hears('inbox');

    await page.evaluate(() => window.glovebox.phone.say('Photo 1.jpg', 'Oil and filter changed, March 14.'));
    const { papers } = (await (await fetch(`${address}news/visit-of-a-phone/`)).json()) as { papers: { text: string }[] };
    assert.deepEqual(papers.map(({ text }) => text), ['Oil and filter changed, March 14.']);

    await page.evaluate(() => window.glovebox.phone.close());
    await assert.rejects(fetch(address));
    const [another = ''] = await page.evaluate(() => window.glovebox.phone.open());
    await page.reload();
    await assert.rejects(fetch(another), 'the page that showed this code is gone');
    // What is on its way when the owner closes the window still arrives.
    const [next = ''] = await page.evaluate(() => window.glovebox.phone.open());
    const upload = request(`${next}papers/visit-of-a-phone/next-of-a-phone?name=Photo%202.jpg`, { method: 'POST', headers: { origin: new URL(next).origin, 'content-length': photo.length } });
    upload.write(photo.subarray(0, 20));
    // Once this has its answer, the app also has the beginning.
    await fetch(`${next}news/visit-of-a-phone/`);
    const closed = glovebox.app.close();
    upload.end(photo.subarray(20));
    const [answer] = (await once(upload, 'response')) as [IncomingMessage];
    assert.equal(answer.statusCode, 200);
    assert.ok(photo.equals(await readFile(join(data, 'Cars', 'Inbox', 'Photo 2.jpg'))));
    await closed;
  });

  test('the page has the bridge and no other way out', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    const known = await page.evaluate(() => Object.entries(window.glovebox).map(([name, part]) => (typeof part === 'object' ? `${name}: ${Object.keys(part)}` : name)));
    assert.deepEqual(known, [
      'version', 'records: load,save,remove,onChange', 'papers: file,keep,open', 'inbox: list,file,put,done,show,onChange', 'phone: open,close,say,firewall,onVisit,onClose',
      'folder: path,show,choose', 'saveCopy', 'bluetooth: search,onDevices,pick,cancel,connect', 'claude: isHere,isReady,ask', 'connector',
      'window: minimize,maximize,close,isMaximized,onResize',
    ]);
    assert.equal(await page.evaluate(() => Object.isFrozen(window.glovebox)), true);
    // Tauri itself has more to offer, but not to this page.
    for (const command of ['plugin:window|set_title', 'plugin:webview|create_webview_window', 'plugin:path|resolve_directory', 'plugin:event|emit', 'plugin:resources|close', 'plugin:app|version', 'open']) {
      await assert.rejects(page.evaluate((command) => window.__TAURI_INTERNALS__.invoke(command, {}), command), /not (allowed|found)/, command);
    }
    await assert.rejects(asked(page, 'files.read', 'C:\\Windows\\win.ini'), /doesn’t know this question/);

    const reach = (address: string) => page.evaluate((address) => fetch(address).then(({ status }) => status, () => 'no'), address);
    assert.equal(await reach('/icon.svg'), 200);
    for (const address of ['file:///', 'https://example.com/']) assert.equal(await reach(address), 'no', address);
    // Whatever isn't among the files of the page is answered with the page itself.
    await writeFile(join(made, 'outside.js'), 'outside');
    for (const address of ['/../outside.js', '/%2e%2e/outside.js', '/..%5Coutside.js', '/parts/..%2F..%2Foutside.js', `/${encodeURIComponent(join(made, 'outside.js'))}`]) {
      const text = await page.evaluate(async (address) => (await fetch(address)).text(), address);
      assert.ok(text.includes('<div id="root">') || text === '', address);
      assert.ok(!text.includes('outside'), address);
    }

    await assert.rejects(page.evaluate(() => window.glovebox.records.save([{ kind: 'car', id: '../../outside' }] as never)), /isn’t what it should be/);
    await assert.rejects(page.evaluate(() => window.glovebox.records.remove([7] as never)), /isn’t what it should be/);

    // Links open in the owner's browser. Here they are only written down.
    for (const address of ['https://example.com/', 'http://example.com/', 'file:///C:/Windows', 'ms-settings:bluetooth']) {
      await page.evaluate((address) => void window.open(address), address);
      await page.evaluate((address) => {
        const link = document.createElement('a');
        link.href = address;
        document.body.append(link);
        link.click();
      }, address);
    }
    await page.waitForTimeout(300);
    assert.deepEqual(await opened(data, 2), ['https://example.com/', 'https://example.com/']);
    assert.ok(page.url().startsWith(PAGE));
    assert.equal(page.context().pages().length, 1);
  });

  test('names and papers that lead out of the folder are turned away', async () => {
    await using glovebox = await start();
    const { data, page, shelf } = glovebox;
    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    const before = await contentOf(data, /^(Cars|settings)/);

    const windows = process.platform === 'win32' ? ['..\\settings.json', 'C:\\Windows\\win.ini', 'C:win.ini', 'a\\b.pdf'] : [];
    for (const name of [...windows, '../settings.json', '/etc/hosts', join(data, 'settings.json'), 'a/b.pdf', '..', '.', '', 'paper.pdf:stream', 'paper\0.pdf', 7, null]) {
      for (const ask of ['file', 'done', 'put'] as const) {
        const answer = page.evaluate(async ([ask, name]): Promise<unknown> => window.glovebox.inbox[ask](name as string, new Uint8Array([1])), [ask, name] as const);
        await assert.rejects(answer, /The name of a file was expected/, `${ask} ${name}`);
      }
    }
    for (const id of ['../../outside', '../x/20261228T080000Z-paper', join(data, 'x-paper'), '/etc/20261228T080000Z-paper', 'inbox/20261228T080000Z-paper', '.removed/20261228T080000Z-paper', `${torrent.id}/plan`, torrent.id, '']) {
      await assert.rejects(keepIn(page, { ...paperOf('application/pdf'), id }, [1]), /A paper was expected/, id);
    }
    await assert.rejects(keepIn(page, torrent as never, [1]), /A paper was expected/);
    await assert.rejects(page.evaluate((paper) => window.glovebox.papers.keep(paper, 'text' as never), paperOf('application/pdf')), /The content of a file was expected/);
    assert.deepEqual(marksOf(await contentOf(data, /^(Cars|settings)/)), marksOf(before));

    // Windows keeps this name for itself.
    assert.equal(await page.evaluate(() => window.glovebox.inbox.file('CON')), null);
    assert.equal(await page.evaluate(() => window.glovebox.inbox.put('CON', new Uint8Array([1]))), 'CON paper');
  });

  test('an original opens in the program that is there for it, and never in Glovebox', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    const types = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv', 'text/plain', 'text/html', 'message/rfc822', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    for (const type of types) await page.evaluate((paper) => window.glovebox.papers.open(paper), paperOf(type));
    // Whatever a paper says it is, a program is not among it.
    for (const type of ['application/x-msdownload', '../../run.exe', 'exe']) await assert.rejects(page.evaluate((paper) => window.glovebox.papers.open(paper), paperOf(type)), /Nothing opens such a file/);
    const paths = await opened(data, types.length + 3);
    const endings = ['jpg', 'png', 'webp', 'pdf', 'csv', 'txt', 'html', 'eml', 'xlsx', 'bin', 'bin', 'bin'];
    assert.deepEqual(paths.map((path) => relative(join(data, 'Cars', torrent.id), path)), endings.map((ending) => `20261228T080000Z-paper.${ending}`));
    assert.equal(page.context().pages().length, 1);
    assert.ok(page.url().startsWith(`${PAGE}parts/`));
  });

  test('Claude’s connector runs with the app’s own program', async () => {
    await using glovebox = await start();
    const { page, shelf } = glovebox;
    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    const connector = await page.evaluate(() => window.glovebox.connector());
    assert.ok(connector);
    const client = new Client({ name: 'glovebox-test', version: '1.0.0' });
    await client.connect(new StdioClientTransport({ ...connector, stderr: 'inherit' }));
    try {
      await client.callTool({ name: 'add_note', arguments: { car: 'torrent', text: 'Tires rotated.' } });
      await page.waitForFunction((shelf) => shelf.state().records?.some((record) => record.kind === 'note' && record.by === 'claude'), shelf);
    } finally {
      await client.close();
    }
  });

  test('Claude Code opens in the folder, with the question typed in and the connector at hand', async () => {
    await using glovebox = await start();
    const { data, page, shelf } = glovebox;
    const folder = join(data, 'Cars');
    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    await writeFile(join(folder, '.mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'other' } }, more: 1 }));
    const openCar = async () => {
      await page.goto(`${PAGE}parts/empty.html`);
      await page.goto(`${PAGE}#/car/${torrent.id}`);
      await page.getByRole('button', { name: 'Copy for Claude' }).waitFor();
    };

    await isInstalled(data, false);
    await openCar();
    assert.equal(await page.getByRole('button', { name: 'Ask Claude' }).count(), 0);

    await isInstalled(data, true);
    await openCar();
    await page.getByRole('button', { name: 'Ask Claude' }).click();
    await page.getByText('Claude Code asks two questions').waitFor();
    assert.deepEqual(await opened(data, 0), []);
    await page.keyboard.press('Enter');
    const [first, ...more] = await opened(data, 1);
    assert.equal(more.length, 0);
    const address = new URL(first ?? '');
    assert.equal(address.protocol + address.host, 'claude-cli:open');
    assert.deepEqual(Object.fromEntries(address.searchParams), { q: 'Look in Glovebox. What should I do next on my 2008 Pontiac Torrent?', cwd: folder });

    const { mcpServers, more: rest } = JSON.parse(await readFile(join(folder, '.mcp.json'), 'utf8'));
    assert.deepEqual([Object.keys(mcpServers), rest], [['other', 'glovebox'], 1]);
    assert.deepEqual(mcpServers.glovebox, await asked(page, 'connector'));

    // What Claude Code leaves there after a no to the connector. Then it wouldn't ask about it again.
    await assert.rejects(readdir(join(folder, '.claude')), /ENOENT/);
    await mkdir(join(folder, '.claude'));
    const answers = join(folder, '.claude', 'settings.local.json');
    await writeFile(answers, JSON.stringify({ disabledMcpjsonServers: ['glovebox', 'other'], more: 2 }));
    await asked(page, 'claude.ask', 'What now?');
    assert.deepEqual(JSON.parse(await readFile(answers, 'utf8')), { disabledMcpjsonServers: ['other'], more: 2 });

    // And after a yes.
    await writeFile(answers, JSON.stringify({ enabledMcpjsonServers: ['glovebox'] }));
    await page.getByRole('button', { name: 'Ask Claude' }).click();
    await page.getByText('Press Enter there to send your question.').waitFor();
    assert.equal(await page.getByText('Claude Code asks two questions').count(), 0);
    assert.equal((await opened(data, 3)).length, 3);

    await assert.rejects(asked(page, 'claude.ask', '?'.repeat(500)), /short question/);
  });

  test('a second start brings back the window that is open', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    const top = () => page.evaluate(() => window.screenY);
    const before = await top();
    await page.evaluate(() => window.glovebox.window.minimize());
    await soon(async () => assert.notEqual(await top(), before));
    const second = begin(data);
    await once(second, 'exit', { signal: AbortSignal.timeout(10_000 * SLOW) });
    assert.equal(second.exitCode, 0);
    await soon(async () => assert.equal(await top(), before));
    assert.equal(page.context().pages().length, 1);
  });

  test('a start right after the end waits until the last browser has let go of its folder', async () => {
    const data = await mkdtemp(join(tmpdir(), 'glovebox-data-'));
    const browser = join(data, 'WebView', 'EBWebView');
    await mkdir(browser, { recursive: true });
    await writeFile(join(browser, 'lockfile'), '');
    const held = await hold(join(browser, 'lockfile'));
    await using _ = held;
    const starting = start(data);
    await new Promise((next) => setTimeout(next, 1500));
    assert.deepEqual(await readdir(browser), ['lockfile']);
    await held.letGo();
    await using glovebox = await starting;
    assert.equal((await glovebox.shelf.evaluate((shelf) => shelf.state())).folder?.state, 'connected');
  });

  test('finds adapters, takes a choice and notices missing Bluetooth', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    const { search, listed } = await searchIn(page);

    await bluetooth(data, { on: false });
    assert.equal(await search(), 'no-bluetooth');

    await bluetooth(data, { on: true, around: [adapter] });
    let answer = search();
    assert.deepEqual(await listed(1), [adapter.id]);
    await page.evaluate(() => window.glovebox.bluetooth.cancel());
    assert.equal(await answer, null);

    answer = search();
    await listed(1);
    await page.evaluate((id) => {
      window.glovebox.bluetooth.pick('something else');
      window.glovebox.bluetooth.pick(id);
    }, adapter.id);
    assert.equal(await answer, 'an adapter');
  });

  test('looks on, for an adapter that is plugged in later', async () => {
    await using glovebox = await start();
    const { data, page } = glovebox;
    const { search, listed } = await searchIn(page);
    await bluetooth(data, { on: true });
    const answer = search();
    await listed(0);
    await bluetooth(data, { on: true, around: [adapter] });
    assert.deepEqual(await listed(1), [adapter.id]);
    await page.evaluate((id) => window.glovebox.bluetooth.pick(id), adapter.id);
    assert.equal(await answer, 'an adapter');
  });

  test('a check-up reads the car over Bluetooth, and sends it nothing but questions', async () => {
    await using glovebox = await open();
    const { data, page, cars } = glovebox;
    await mkdir(join(cars, torrent.id), { recursive: true });
    await writeFile(join(cars, torrent.id, 'car.json'), JSON.stringify(torrent));
    await bluetooth(data, { on: true, around: [adapter, { id: 'lamp', name: 'Lamp' }] });
    await goTo(page, `#/car/${torrent.id}`);
    await follow(page, 'Run a check-up');
    await press(page, 'Find the adapter');
    await page.getByRole('button', { name: adapter.name }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Lamp' }).count(), 0);
    await press(page, adapter.name);
    await soon(async () => assert.equal(recordsIn(await contentOf(cars), 'check-up').length, 1));
    await heading(page, torrent.name);
    const [checkup] = recordsIn(await contentOf(cars), 'check-up');
    assert.deepEqual(checkup?.codes.stored?.length, 1, JSON.stringify(checkup));
    // Nothing but questions went to the car.
    const sent = (await opened(data, 1)).filter((line) => line.startsWith('> ')).map((line) => line.slice(2));
    assert.ok(sent.length > 20);
    assert.deepEqual(sent.filter((line) => !isReadOnly(line)), []);
  });

  test('a photo becomes an entry with its original beside it, and both come back after they were deleted', async () => {
    await using glovebox = await open();
    const { page, cars } = glovebox;
    await give(page, 'quick-lube-torrent.jpg');
    await says(page, 'Filed: Oil and filter changed');
    const before = await contentOf(cars);
    assert.deepEqual(namesIn(before), ['car.json', 'paper.jpg', 'paper.json', 'to-do.json', 'work.json'].map((file) => `${torrent.id}/${file}`));
    const [paper] = recordsIn(before, 'paper');
    assert.ok(paper);
    assert.ok(hashOf(await readFile('test/papers/quick-lube-torrent.jpg')).startsWith(paper.hash));
    const shown = await asked<ArrayBuffer>(page, 'papers.file', paper);
    assert.ok(before[`${paper.id}.jpg`]?.equals(Buffer.from(shown)));

    await openFirst(page);
    await isDrawn(page);
    await press(page, 'Delete photo and 2 entries');
    await says(page, 'Deleted the photo and 2 entries.');
    await soon(async () => assert.deepEqual(namesIn(await contentOf(cars)), [`.removed/${torrent.id}/paper.jpg`, `${torrent.id}/car.json`]));
    await press(page, 'Undo');
    await isAgain(cars, before);
    await openFirst(page);
    await isDrawn(page);
  });

  test('a receipt goes with its entry and comes back with it, and a restart changes nothing', async () => {
    await using glovebox = await open();
    const { app, data, page, cars } = glovebox;
    await give(page, 'two-receipts.pdf');
    await says(page, 'Filed 2 receipts.');
    const before = await contentOf(cars);
    // A file about two cars is kept with each of them.
    const original = await readFile('test/papers/two-receipts.pdf');
    assert.deepEqual(Object.keys(before).filter((path) => before[path]?.equals(original)).map(timeless), [civic, torrent].map(({ id }) => `${id}/paper.pdf`).sort());

    await page.getByRole('link', { name: /^Wiper blades replaced/ }).click();
    await page.getByRole('heading', { name: 'In the log' }).waitFor();
    await page.locator('main').getByRole('link', { name: /^Wiper blades replaced/ }).click();
    await press(page, 'Delete it');
    await says(page, 'Deleted the work and its receipt.');
    const others = namesIn(before).filter((path) => path.startsWith(torrent.id));
    await soon(async () => assert.deepEqual(namesIn(await contentOf(cars)), [`.removed/${civic.id}/paper.pdf`, ...others, `${civic.id}/car.json`]));
    await press(page, 'Undo');
    await isAgain(cars, before);

    await app.close();
    await using again = await open(data);
    await openFirst(again.page);
    await isDrawn(again.page);
    await isAgain(cars, before);
  });

  test('what was changed by hand stays in the log when its receipt goes', async () => {
    await using glovebox = await open();
    const { page, cars } = glovebox;
    await give(page, 'dealer-civic.pdf');
    await says(page, 'Filed: Oil and filter changed');
    await openFirst(page);
    await page.locator('main').getByRole('link', { name: /^Oil and filter changed/ }).click();
    await page.getByLabel('Cost').fill('110');
    await press(page, 'Save changes');
    await says(page, 'Saved');
    const before = await contentOf(cars);
    const [work] = recordsIn(before, 'work');
    const [paper] = recordsIn(before, 'paper');
    assert.deepEqual([work?.cost?.amount, work?.papers], [110, [paper?.id]]);

    await press(page, 'Delete the file');
    await says(page, 'Deleted the file.');
    await soon(async () => {
      const after = await contentOf(cars);
      assert.deepEqual(namesIn(after), [`.removed/${civic.id}/paper.pdf`, `${civic.id}/car.json`, `${civic.id}/work.json`]);
      const [left] = recordsIn(after, 'work');
      assert.deepEqual([left?.id, left?.cost?.amount, left && 'papers' in left], [work?.id, 110, false]);
    });
    await press(page, 'Undo');
    await soon(async () => {
      const after = await contentOf(cars);
      assert.deepEqual(namesIn(after), namesIn(before));
      assert.deepEqual(recordsIn(after, 'work')[0]?.papers, [paper?.id]);
      assert.ok(after[`${paper?.id}.pdf`]?.equals(await readFile('test/papers/dealer-civic.pdf')));
    });
  });

  test('whoever has named the wrong car gets the question back, also after a restart', async () => {
    const text = ['EARL’S GARAGE', '88 Depot Street, Benson, AZ 85602', '', 'Invoice 3318                 Date 12/21/2026', '', 'Replace front brake pads            189.00', '', 'TOTAL                              $189.00'].join('\n');
    for (const isDropped of [false, true]) {
      await using glovebox = await open();
      const { app, data, page, cars } = glovebox;
      await give(page, 'two-receipts.pdf');
      await says(page, 'Filed 2 receipts.');
      const before = await contentOf(cars);
      if (isDropped) await mkdir(join(cars, 'Inbox'), { recursive: true });
      if (isDropped) await writeFile(join(cars, 'Inbox', 'earl.txt'), text);
      else await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'earl.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
      const question = 'Which car is the receipt from Earl’s Garage for?';
      await page.getByText(question).first().waitFor();
      await press(page, 'The Civic Hybrid');
      await says(page, 'Filed for the Civic Hybrid');
      const earls = async () => Object.entries(await contentOf(cars)).filter(([, content]) => content.equals(Buffer.from(text))).map(([path]) => timeless(path));
      await soon(async () => assert.deepEqual(await earls(), [`${civic.id}/paper.txt`]));
      await press(page, 'Undo');
      await page.getByText(question).first().waitFor();
      await soon(async () => assert.deepEqual(await earls(), [`.removed/${civic.id}/paper.txt`, 'Inbox/earl.txt']));
      await soon(async () => assert.deepEqual(marksOf(await contentOf(cars, /^20/)), marksOf(before)));

      await app.close();
      await using again = await open(data);
      await again.page.getByText(question).first().waitFor();
      await press(again.page, 'The Torrent');
      await says(again.page, 'Filed for the Torrent');
      await soon(async () => assert.deepEqual(await earls(), [`.removed/${civic.id}/paper.txt`, `${torrent.id}/paper.txt`]));
      const records = recordsIn(await contentOf(cars, /^20/), 'work').filter(({ jobs }) => jobs.includes('front-pads'));
      assert.deepEqual(records.map(({ car }) => car), [torrent.id]);
    }
  });

  test('a paper that goes to the other car and back again still shows its picture', async () => {
    await using glovebox = await open();
    const { page, cars } = glovebox;
    await give(page, 'two-receipts.pdf');
    await says(page, 'Filed 2 receipts.');
    await give(page, 'dealer-civic.pdf');
    await says(page, 'Filed for the Civic Hybrid');
    const before = await contentOf(cars);
    const look = async () => {
      await page.getByRole('link', { name: /^Oil and filter changed/ }).click();
      await isDrawn(page);
    };
    const move = async () => {
      await press(page, 'It’s for the Torrent');
      await says(page, 'Moved to the Torrent.');
    };
    await look();
    await move();
    const original = await readFile('test/papers/dealer-civic.pdf');
    const whose = async () => Object.entries(await contentOf(cars)).filter(([, content]) => content.equals(original)).map(([path]) => timeless(path));
    await soon(async () => assert.deepEqual(await whose(), [`.removed/${civic.id}/paper.pdf`, `${torrent.id}/paper.pdf`]));
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(await whose(), [`.removed/${torrent.id}/paper.pdf`, `${civic.id}/paper.pdf`]));
    await soon(async () => assert.deepEqual(namesIn(await contentOf(cars)).filter((path) => !path.startsWith('.removed')), namesIn(before)));
    await goTo(page, '#/papers');
    await look();
    await move();
    await look();
  });

  test('what comes in while the app is closed is filed at the next start, and what another program holds is waited for', async () => {
    const data = await mkdtemp(join(tmpdir(), 'glovebox-data-'));
    const inbox = join(data, 'Cars', 'Inbox');
    await mkdir(inbox, { recursive: true });
    await copyFile('test/papers/dealer-civic.pdf', join(inbox, 'scan 1.pdf'));
    await copyFile('test/papers/estimate-torrent.pdf', join(inbox, 'scan 2.pdf'));
    const held = await hold(join(inbox, 'scan 2.pdf'));

    await using glovebox = await open(data);
    await using _ = held;
    const { page, cars } = glovebox;
    await says(page, 'Added the 2026 Honda Civic Hybrid. Filed: Oil and filter changed');
    assert.deepEqual(await readdir(inbox), ['scan 2.pdf']);
    // Somebody else has put it there, so it may be the only one.
    assert.ok((await readFile(join(standIn(data), 'Bin', 'scan 1.pdf'))).equals(await readFile('test/papers/dealer-civic.pdf')));

    await held.letGo();
    await says(page, 'The estimate from Lopez & Daughter Auto Repair is for a 2008 Pontiac Torrent, which isn’t in your Glovebox yet.');
    assert.deepEqual(await readdir(inbox), ['scan 2.pdf']);
    await press(page, 'Add the Torrent');
    await says(page, 'is over a year old, so it’s only kept.');
    await soon(async () => assert.deepEqual(await readdir(inbox), []));
    const after = await contentOf(cars);
    const kept = recordsIn(after, 'paper').find(({ car }) => car === torrent.id);
    assert.ok(after[`${kept?.id}.pdf`]?.equals(await readFile('test/papers/estimate-torrent.pdf')));
  });

  test('what was still being read when the app was closed is filed at the next start', async () => {
    await using glovebox = await open();
    const { app, data, page, cars } = glovebox;
    await give(page, 'quick-lube-torrent.jpg', 'dealer-civic.pdf');
    await soon(async () => assert.deepEqual((await readdir(join(cars, 'Inbox'))).sort(), ['dealer-civic.pdf', 'quick-lube-torrent.jpg']));
    await app.close();
    const left = await contentOf(cars);
    for (const name of ['dealer-civic.pdf', 'quick-lube-torrent.jpg']) assert.ok(left[`Inbox/${name}`]?.equals(await readFile(`test/papers/${name}`)));

    await using again = await open(data);
    await again.page.getByRole('link', { name: /^Oil and filter changed/ }).nth(1).waitFor();
    await soon(async () => {
      const after = await contentOf(cars);
      assert.deepEqual(namesIn(after).filter((path) => /Inbox|paper/.test(path)), [`${torrent.id}/paper.jpg`, `${torrent.id}/paper.json`, `${civic.id}/paper.json`, `${civic.id}/paper.pdf`]);
    });
  });

  test('a copy takes the log and the originals to another computer', async () => {
    await using here = await open();
    await give(here.page, 'two-receipts.pdf');
    await says(here.page, 'Filed 2 receipts.');
    const copy = join(here.data, 'copy.zip');
    await answer(here.data, 'copy', copy);
    await goTo(here.page, '#/data');
    await press(here.page, 'Save a copy');
    await soon(async () => void (await readFile(copy)));

    await using there = await open();
    await goTo(there.page, '#/data');
    const add = (path: string) => there.page.locator('input[type=file][accept*=zip]').setInputFiles(path);
    const damaged = join(there.data, 'damaged.zip');
    await copyFile(copy, damaged);
    await truncate(damaged, 30_000);
    await add(damaged);
    await there.page.getByRole('alert').getByText('That didn’t work.').waitFor();
    assert.deepEqual(namesIn(await contentOf(there.cars)), []);

    await add(copy);
    await says(there.page, 'Added 2 cars, 3 log entries, 2 receipts.');
    const all = await contentOf(here.cars);
    await isAgain(there.cars, all);
    await goTo(there.page, '#/papers');
    await openFirst(there.page);
    await isDrawn(there.page);

    await goTo(there.page, '#/data');
    await add(copy);
    await says(there.page, 'Everything in this file is already here.');
    await isAgain(there.cars, all);

    // The other way round it is a backup: somebody has cleaned up in the folder and thrown away the originals.
    for (const path of Object.keys(all).filter((path) => path.endsWith('.pdf'))) await rm(join(there.cars, path));
    await add(copy);
    await says(there.page, 'The originals of 2 receipts are back.');
    await isAgain(there.cars, all);
  });

  test('a paper that comes back is there as soon as the page shows it', async () => {
    await using glovebox = await start();
    const { page, shelf } = glovebox;
    const paper = paperOf('application/pdf');
    await keepIn(page, paper, [1, 2, 3]);
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, paper]);
    await shelf.evaluate((shelf, paper) => shelf.remove(paper), paper);
    const found = await shelf.evaluate(async (shelf, paper) => {
      const asked: Promise<Blob | null>[] = [];
      // The page asks for the file at the very moment when it hears about the record.
      const stop = shelf.subscribe(() => void asked.push(shelf.file(paper)));
      await Promise.all([shelf.save(paper), shelf.file(paper).then(async (file) => void asked.push(Promise.resolve(file)))]);
      stop();
      return Promise.all(asked.map(async (file) => (await file)?.size));
    }, paper);
    assert.ok(found.length > 1);
    assert.deepEqual(found.filter((size) => size !== 3), []);
  });

  test('a new paper never takes the place of one that can still come back', async () => {
    await using glovebox = await start();
    const { data, page, shelf } = glovebox;
    const first = paperOf('application/pdf', 'first');
    assert.equal(await keepIn(page, first, [1, 1, 1]), true);
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, first]);
    await shelf.evaluate((shelf, paper) => shelf.remove(paper), first);
    // It came in at the same second.
    assert.equal(await keepIn(page, paperOf('application/pdf', 'second'), [2, 2, 2]), false);
    assert.equal(await keepIn(page, paperOf('image/jpeg', 'third'), [3, 3, 3]), false);
    await shelf.evaluate((shelf, paper) => shelf.save(paper), first);
    assert.deepEqual([...((await contentOf(join(data, 'Cars')))[`${first.id}.pdf`] ?? [])], [1, 1, 1]);
  });

  test('a deleted paper can still come back after everything has moved to another folder', async () => {
    await using glovebox = await start();
    const { data, page, shelf } = glovebox;
    const paper = paperOf('application/pdf');
    await keepIn(page, paper, [1, 2, 3]);
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, paper]);
    await shelf.evaluate((shelf, records) => shelf.remove(...records), [torrent, paper]);
    const chosen = join(data, 'Elsewhere');
    await mkdir(chosen);
    await choose(data, chosen);
    await shelf.evaluate((shelf) => shelf.chooseFolder());
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, paper]);
    assert.deepEqual([...((await contentOf(chosen))[`${paper.id}.pdf`] ?? [])], [1, 2, 3]);
  });

  interface Running extends AsyncDisposable {
    app: { close: () => Promise<void> };
    page: Page;
    data: string;
  }

  /** On an empty page. `shelf` is inside of it, like the one the page has itself. */
  async function start(given?: string): Promise<Running & { shelf: JSHandle<DesktopShelf> }> {
    const running = await launch(given);
    const { page } = running;
    page.setDefaultTimeout(10_000 * SLOW);
    await page.goto(`${PAGE}parts/empty.html`);
    const shelf = await page.evaluateHandle(async (part) => {
      const { DesktopShelf } = await import(part);
      const shelf = new DesktopShelf(window.glovebox);
      await shelf.load();
      return shelf as DesktopShelf;
    }, '/parts/desktop-shelf.js');
    return { ...running, shelf };
  }

  /** As its owner has it, with the page for receipts open. `cars` is the folder with everything. */
  async function open(given?: string): Promise<Running & { cars: string }> {
    const running = await launch(given);
    const { data, page } = running;
    // Reading a photo takes a few seconds, and in a window that nobody sees even longer.
    page.setDefaultTimeout(30_000 * SLOW);
    await page.getByRole('heading', { level: 1 }).waitFor();
    await goTo(page, '#/papers');
    await heading(page, 'Receipts');
    return { ...running, cars: join(data, 'Cars') };
  }

  async function launch(given?: string): Promise<Running> {
    const data = given ?? (await mkdtemp(join(tmpdir(), 'glovebox-data-')));
    await mkdir(standIn(data), { recursive: true });
    // The one of the last start. On some computers the browser doesn’t always write over it, and then nobody finds the page.
    await rm(portOf(data), { force: true });
    const program = begin(data);
    const ended = once(program, 'exit');
    const page = await firstPage(data, program);
    const app = {
      async close() {
        if (program.exitCode !== null) return;
        await asked(page, 'window.close').catch(() => {});
        await ended;
      },
    };
    return {
      app,
      page,
      data,
      async [Symbol.asyncDispose]() {
        await app.close();
        await rm(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      },
    };
  }
});

/** Where the test and its app leave files for each other. */
const standIn = (data: string) => join(data, 'Stand-in');
const answer = (data: string, question: string, answer: unknown) => writeFile(join(standIn(data), `${question}.json`), JSON.stringify(answer));

/** Starts the app with this folder. */
function begin(data: string): ChildProcess {
  const program = join(BUILT, 'glovebox.exe');
  const env = { ...process.env, GLOVEBOX_DATA: data, GLOVEBOX_STAND_IN: standIn(data), GLOVEBOX_PAGE: pages, GLOVEBOX_SWITCHES: SWITCHES };
  return ASIDE ? spawn(ASIDE, [program], { env, stdio: 'inherit' }) : spawn(program, { env, stdio: 'inherit' });
}

/** Where the browser inside the app writes down how to look into it. */
const portOf = (data: string) => join(data, 'WebView', 'EBWebView', 'DevToolsActivePort');

/** Its page, once the window is there. */
async function firstPage(data: string, program: ChildProcess): Promise<Page> {
  for (let tries = 0; tries < 400 * SLOW && program.exitCode === null; tries += 1) {
    const port = await readFile(portOf(data), 'utf8').then((text) => text.split('\n')[0], () => null);
    const pages = port && (await fetch(`http://127.0.0.1:${port}/json/list`).then((answer) => answer.json() as Promise<{ url: string }[]>, () => []));
    if (pages && pages.some(({ url }) => url.startsWith(PAGE))) {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
      const page = browser.contexts()[0]?.pages()[0];
      if (page) {
        await page.waitForURL(`${PAGE}**`);
        return page;
      }
      await browser.close();
    }
    await new Promise((next) => setTimeout(next, 50));
  }
  program.kill();
  throw new Error('The app did not start');
}

/** Asks the app past the page, which listens to it by itself. */
const asked = <T>(page: Page, question: string, given: unknown = null): Promise<T> =>
  page.evaluate(async ([question, given]) => {
    const answer = await window.__TAURI_INTERNALS__.invoke('ask', { given }, { headers: { 'glovebox-question': question } });
    return answer instanceof ArrayBuffer ? [...new Uint8Array(answer)] : answer;
  }, [question, given] as const) as Promise<T>;

/** A paper of the Torrent. All of them come in at the same second. */
const paperOf = (type: string, hash = 'hash'): Paper => newPaper(torrent.id, { by: 'owner', type, hash }, new Date('2026-12-28T08:00:00Z'));
const keepIn = (page: Page, paper: Paper, content: number[]) => page.evaluate(([paper, content]) => window.glovebox.papers.keep(paper, new Uint8Array(content)), [paper, content] as const);

const hashOf = (content: Buffer) => createHash('sha256').update(content).digest('hex');

/** Every file in a folder, by its path in there. */
async function contentOf(root: string, only = /./): Promise<Record<string, Buffer>> {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  const paths = files.map(({ parentPath, name }) => relative(root, join(parentPath, name)).replaceAll('\\', '/')).filter((path) => only.test(path)).sort();
  return Object.fromEntries(await Promise.all(paths.map(async (path) => [path, await readFile(join(root, path))] as const)));
}

/** Two receipts that differ would take Node minutes to describe. */
const marksOf = (files: Record<string, Buffer>) => Object.fromEntries(Object.entries(files).map(([path, content]) => [path, hashOf(content).slice(0, 16)]));

/** Waits until every file is as it was, and no other is there. */
const isAgain = (cars: string, before: Record<string, Buffer>) => soon(async () => assert.deepEqual(marksOf(await contentOf(cars)), marksOf(before)));

/** '2008-pontiac-torrent/20261228T080000Z-paper.pdf' becomes '2008-pontiac-torrent/paper.pdf'. */
const timeless = (path: string) => path.replace(/\d{8}T\d{6}Z-/, '');
const namesIn = (files: Record<string, Buffer>) => Object.keys(files).map(timeless).sort();
const recordsIn = <K extends GloveboxRecord['kind']>(files: Record<string, Buffer>, kind: K) =>
  only(Object.entries(files).flatMap(([path, content]): GloveboxRecord[] => (path.endsWith('.json') ? [JSON.parse(content.toString())] : [])), kind);

/** As if a scanner was still writing the file. It lets go at the end of the test at the latest. */
async function hold(path: string): Promise<AsyncDisposable & { letGo: () => Promise<void> }> {
  if (process.platform !== 'win32') {
    await chmod(path, 0);
    const letGo = () => chmod(path, 0o644).catch(() => {});
    return { letGo, [Symbol.asyncDispose]: letGo };
  }
  const script = "$file = [IO.File]::Open($env:HELD, 'Open', 'ReadWrite', 'None'); 'held'; [Console]::In.ReadLine()";
  const holder = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, HELD: path }, windowsHide: true });
  const ended = once(holder, 'exit');
  await once(holder.stdout, 'data');
  const letGo = async () => {
    holder.kill();
    await ended;
  };
  return { letGo, [Symbol.asyncDispose]: letGo };
}

/** What the owner does in the window of Windows. `null` closes it. */
const choose = (data: string, path: string | null) => answer(data, 'folder', path);

/** Whether Claude Code is on this computer. It never really opens here: its address is only written down. */
const isInstalled = (data: string, here: boolean) => answer(data, 'claude', here);

/** What there is around the computer. */
const bluetooth = (data: string, around: { on: boolean; around?: { id: string; name: string }[] }) => answer(data, 'bluetooth', around);

/** The files and addresses that were opened, as soon as there are so many, or after five seconds. */
async function opened(data: string, count: number): Promise<string[]> {
  for (let tries = 0; ; tries += 1) {
    const lines = await readFile(join(standIn(data), 'opened.txt'), 'utf8').then((text) => text.split('\n').slice(0, -1), () => []);
    if (lines.length >= count || tries === 200) return lines;
    await new Promise((next) => setTimeout(next, 25));
  }
}

const adapter = { id: '09:09:09:09:09:09', name: 'VEEPEAK' };

/** Searches the way the page does, and tells what is in its list. */
async function searchIn(page: Page) {
  const list = await page.evaluateHandle(() => {
    const list: { ids: string[] | null } = { ids: null };
    window.glovebox.bluetooth.onDevices((devices) => {
      list.ids = devices.map(({ id }) => id);
    });
    return list;
  });
  return {
    search: () =>
      page.evaluate(async (part) => {
        const { chooseAdapter } = await import(part);
        const answer: Promise<string | null> = chooseAdapter(true).then(
          (device: string | null) => device && 'an adapter',
          (error: { trouble?: string }) => error.trouble ?? String(error),
        );
        return Promise.race([answer, new Promise<string>((resolve) => setTimeout(resolve, 12_000, 'still searching'))]);
      }, '/parts/bluetooth.js'),
    /** Waits for so many devices. */
    async listed(count: number) {
      await page.waitForFunction(([list, count]) => list.ids?.length === count, [list, count] as const);
      const { ids } = await list.jsonValue();
      await list.evaluate((list) => void (list.ids = null));
      return ids;
    },
  };
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);

async function addNote(root: string, car: string, text: string): Promise<void> {
  const note = newNote(car, text, 'claude');
  await writeFile(join(root, ...filePath(note)), JSON.stringify(note), { flag: 'wx' });
}

async function write(root: string, ...records: GloveboxRecord[]): Promise<void> {
  for (const record of records) {
    await mkdir(join(root, record.id), { recursive: true });
    await writeFile(join(root, record.id, 'car.json'), JSON.stringify(record));
  }
}

/** Every file has to be a whole record, so this also notices leftovers. */
async function everythingIn(root: string): Promise<GloveboxRecord[]> {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile() && !entry.name.endsWith('.txt'));
  const records = await Promise.all(files.map(async ({ parentPath, name }) => JSON.parse(await readFile(join(parentPath, name), 'utf8'))));
  return records.sort(byId);
}
