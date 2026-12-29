import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { chmod, copyFile, cp, mkdir, mkdtemp, readdir, readFile, rename, rm, truncate, writeFile } from 'node:fs/promises';
import { request, type IncomingMessage } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { _electron, type ElectronApplication, type JSHandle, type Page } from 'playwright-core';
import { build } from 'vite';
import { buildApp } from '../desktop/build.ts';
import { changed, newCar, newEntry, newNote, newPaper, only, type GloveboxRecord, type Paper } from '../src/core/records.ts';
import type { Change } from '../src/core/versions.ts';
import { addNote } from '../src/mcp/folder.ts';
import type { DesktopShelf } from '../src/web/desktop-shelf.ts';
import { give, goTo, heading, isDrawn, openFirst, press, says, SLOW, soon } from './in-chrome.ts';

/**
 * The finished desktop app, always with a data folder of its own. Most of it
 * happens on an empty page inside the app, because this is about the app and
 * not about what the page looks like.
 */

const torrent = newCar('2008 Pontiac Torrent', new Date('2026-12-01T12:00:00Z'));
const civic = newCar('2026 Honda Civic Hybrid', new Date('2026-12-02T12:00:00Z'));

/** Whoever is working on this computer can name a script here that keeps the windows off the screen. */
const ASIDE = process.env.GLOVEBOX_ASIDE ? ['-r', process.env.GLOVEBOX_ASIDE] : [];

/** Nothing here looks at the 3D cars, and without a graphics card they take longer to draw than everything else together. */
const FLAT = SLOW > 1 ? ['--disable-3d-apis'] : [];

/** Nothing of a test belongs in somebody's Recycle Bin. It lands in the folder "Bin" next to the cars instead. */
const BIN = `
  const { app, shell } = require('electron');
  const { mkdirSync, renameSync } = require('node:fs');
  const { basename, join } = require('node:path');
  shell.trashItem = async (path) => {
    const bin = join(app.getPath('userData'), 'Bin');
    mkdirSync(bin, { recursive: true });
    renameSync(path, join(bin, basename(path)));
  };
`;

describe('the desktop app', () => {
  let made = '';
  let program = '';

  before(async () => {
    made = await mkdtemp(join(tmpdir(), 'glovebox-app-'));
    program = await buildApp(made);
    // The parts of the page that use the bridge, so that a test can call them inside the page.
    await build({
      configFile: false,
      publicDir: false,
      logLevel: 'error',
      build: { outDir: join(program, 'page', 'parts'), lib: { entry: ['src/web/desktop-shelf.ts', 'src/web/bluetooth.ts'], formats: ['es'] } },
    });
    await writeFile(join(program, 'page', 'parts', 'empty.html'), '<!doctype html><title>Test</title>');
    await writeFile(join(made, 'bin.cjs'), BIN);
  });

  after(() => rm(made, { recursive: true, force: true }));

  test('the page and the 3D cars load without a web server', async () => {
    await using glovebox = await start();
    const { page } = glovebox;
    await page.goto('app://glovebox/');
    await page.waitForFunction(() => document.getElementById('root')?.hasChildNodes());
    const cars = join(program, 'page', 'cars');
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

    await choose(app, null);
    await shelf.evaluate((shelf) => shelf.chooseFolder());
    assert.equal((await shelf.evaluate((shelf) => shelf.state())).folder?.path, mine);

    await choose(app, theirs);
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
    const { app, data, page } = glovebox;
    await mkdir(join(data, 'Elsewhere'));
    await choose(app, join(data, 'Elsewhere'));
    await page.goto('app://glovebox/#/data');
    await page.getByRole('button', { name: 'Choose another folder' }).click();
    await page.getByText('The old one keeps its files.').waitFor();
    assert.match((await page.locator('.path').textContent()) ?? '', /Elsewhere$/);
  });

  test('says when something can’t be saved, and makes up for it later', async () => {
    await using glovebox = await start();
    const { app, data, shelf } = glovebox;
    const stick = join(data, 'Stick');
    await mkdir(stick);
    await choose(app, stick);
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
    const save = (...changes: Change[]) => page.evaluate((changes) => window.glovebox?.records.save(changes), changes);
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
      const { phone, inbox } = window.glovebox!;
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

    await page.evaluate(() => window.glovebox!.phone.say('Photo 1.jpg', 'Oil and filter changed, March 14.'));
    const { papers } = (await (await fetch(`${address}news/visit-of-a-phone/`)).json()) as { papers: { text: string }[] };
    assert.deepEqual(papers.map(({ text }) => text), ['Oil and filter changed, March 14.']);

    await page.evaluate(() => window.glovebox!.phone.close());
    await assert.rejects(fetch(address));
    const [another = ''] = await page.evaluate(() => window.glovebox!.phone.open());
    await page.reload();
    await assert.rejects(fetch(another), 'the page that showed this code is gone');
    // What is on its way when the owner closes the window still arrives.
    const [next = ''] = await page.evaluate(() => window.glovebox!.phone.open());
    const upload = request(`${next}papers/visit-of-a-phone/next-of-a-phone?name=Photo%202.jpg`, { method: 'POST', headers: { origin: new URL(next).origin, 'content-length': photo.length } });
    upload.write(photo.subarray(0, 20));
    // Once this has its answer, the app also has the beginning.
    await fetch(`${next}news/visit-of-a-phone/`);
    await glovebox.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    upload.end(photo.subarray(20));
    const [answer] = (await once(upload, 'response')) as [IncomingMessage];
    assert.equal(answer.statusCode, 200);
    assert.ok(photo.equals(await readFile(join(data, 'Cars', 'Inbox', 'Photo 2.jpg'))));
  });

  test('the page has the bridge and no other way out', async () => {
    await using glovebox = await start();
    const { app, page } = glovebox;
    const known = await page.evaluate(() => ({
      node: ['require', 'process', 'module', 'Buffer', 'global'].filter((name) => name in window),
      bridge: Object.entries(window.glovebox ?? {}).map(([name, part]) => (typeof part === 'object' ? `${name}: ${Object.keys(part)}` : name)),
      frozen: Object.isFrozen(window.glovebox),
    }));
    assert.deepEqual(known, {
      node: [],
      bridge: [
        'version', 'records: load,save,remove,onChange', 'papers: file,keep,open', 'inbox: list,file,put,done,show,onChange', 'phone: open,close,say,firewall,onVisit,onClose',
        'folder: path,show,choose', 'bluetooth: onDevices,pick,cancel', 'claude: isHere,isReady,ask', 'connector',
      ],
      frozen: true,
    });

    const reach = (address: string) => page.evaluate((address) => fetch(address).then(({ status }) => status, () => 'no'), address);
    assert.equal(await reach('/icon.svg'), 200);
    for (const address of ['/../main.js', '/%2e%2e/main.js', '/..%5Cmain.js', 'file:///', 'https://example.com/']) assert.equal(await reach(address), 'no', address);

    await assert.rejects(page.evaluate(() => window.glovebox?.records.save([{ kind: 'car', id: '../../outside' }] as never)), /isn’t what it should be/);
    await assert.rejects(page.evaluate(() => window.glovebox?.records.remove([7] as never)), /isn’t what it should be/);

    // Links open in the owner's browser. Here they are only written down.
    await app.evaluate(({ shell }) => {
      const opened: string[] = [];
      Object.assign(globalThis, { opened });
      shell.openExternal = async (address) => void opened.push(address);
    });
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
    assert.deepEqual(await app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened), ['https://example.com/', 'https://example.com/']);
    assert.match(page.url(), /^app:\/\/glovebox\//);
    assert.equal(app.windows().length, 1);
  });

  test('names and papers that lead out of the folder are turned away', async () => {
    await using glovebox = await start();
    const { data, page, shelf } = glovebox;
    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    const before = await contentOf(data, /^(Cars|settings)/);

    const windows = process.platform === 'win32' ? ['..\\settings.json', 'C:\\Windows\\win.ini', 'C:win.ini', 'a\\b.pdf'] : [];
    for (const name of [...windows, '../settings.json', '/etc/hosts', join(data, 'settings.json'), 'a/b.pdf', '..', '.', '', 'paper.pdf:stream', 'paper\0.pdf', 7, null]) {
      for (const ask of ['file', 'done', 'put'] as const) {
        const answer = page.evaluate(async ([ask, name]): Promise<unknown> => window.glovebox?.inbox[ask](name as string, new Uint8Array([1])), [ask, name] as const);
        await assert.rejects(answer, /The name of a file was expected/, `${ask} ${name}`);
      }
    }
    for (const id of ['../../outside', '../x/20261228T080000Z-paper', join(data, 'x-paper'), '/etc/20261228T080000Z-paper', 'inbox/20261228T080000Z-paper', '.removed/20261228T080000Z-paper', `${torrent.id}/plan`, torrent.id, '']) {
      await assert.rejects(keepIn(page, { ...paperOf('application/pdf'), id }, [1]), /A paper was expected/, id);
    }
    await assert.rejects(keepIn(page, torrent as never, [1]), /A paper was expected/);
    await assert.rejects(page.evaluate((paper) => window.glovebox?.papers.keep(paper, 'text' as never), paperOf('application/pdf')), /The content of a file was expected/);
    assert.deepEqual(marksOf(await contentOf(data, /^(Cars|settings)/)), marksOf(before));

    // Windows keeps this name for itself.
    assert.equal(await page.evaluate(() => window.glovebox?.inbox.file('CON')), null);
    assert.equal(await page.evaluate(() => window.glovebox?.inbox.put('CON', new Uint8Array([1]))), 'CON paper');
  });

  test('an original opens in the program that is there for it, and never in Glovebox', async () => {
    await using glovebox = await start();
    const { app, data, page } = glovebox;
    await app.evaluate(({ shell }) => {
      const opened: string[] = [];
      Object.assign(globalThis, { opened });
      shell.openPath = async (path) => (opened.push(path), path.endsWith('.bin') ? 'Nothing opens such a file.' : '');
    });
    const types = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv', 'text/plain', 'text/html', 'message/rfc822', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    for (const type of types) await page.evaluate((paper) => window.glovebox?.papers.open(paper), paperOf(type));
    // Whatever a paper says it is, a program is not among it.
    for (const type of ['application/x-msdownload', '../../run.exe', 'exe']) await assert.rejects(page.evaluate((paper) => window.glovebox?.papers.open(paper), paperOf(type)), /Nothing opens such a file/);
    const paths = await opened(app, types.length + 3);
    const endings = ['jpg', 'png', 'webp', 'pdf', 'csv', 'txt', 'html', 'eml', 'xlsx', 'bin', 'bin', 'bin'];
    assert.deepEqual(paths.map((path) => relative(join(data, 'Cars', torrent.id), path)), endings.map((ending) => `20261228T080000Z-paper.${ending}`));
    assert.equal(app.windows().length, 1);
    assert.match(page.url(), /^app:\/\/glovebox\/parts\//);
  });

  test('Claude’s connector runs with the app’s own program', async () => {
    await using glovebox = await start();
    const { page, shelf } = glovebox;
    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    const connector = await page.evaluate(() => window.glovebox?.connector());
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
    const { app, data, page, shelf } = glovebox;
    const folder = join(data, 'Cars');
    await shelf.evaluate((shelf, car) => shelf.save(car), torrent);
    await writeFile(join(folder, '.mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'other' } }, more: 1 }));
    const openCar = async () => {
      await page.goto('app://glovebox/parts/empty.html');
      await page.goto(`app://glovebox/#/car/${torrent.id}`);
      await page.getByRole('button', { name: 'Copy for Claude' }).waitFor();
    };

    await isInstalled(app, false);
    await openCar();
    assert.equal(await page.getByRole('button', { name: 'Ask Claude' }).count(), 0);

    await isInstalled(app, true);
    await openCar();
    await page.getByRole('button', { name: 'Ask Claude' }).click();
    await page.getByText('Claude Code asks two questions').waitFor();
    assert.deepEqual(await opened(app, 0), []);
    await page.keyboard.press('Enter');
    const [first, ...more] = await opened(app, 1);
    assert.equal(more.length, 0);
    const address = new URL(first ?? '');
    assert.equal(address.protocol + address.host, 'claude-cli:open');
    assert.deepEqual(Object.fromEntries(address.searchParams), { q: 'Look in Glovebox. What should I do next on my 2008 Pontiac Torrent?', cwd: folder });

    const { mcpServers, more: rest } = JSON.parse(await readFile(join(folder, '.mcp.json'), 'utf8'));
    assert.deepEqual([Object.keys(mcpServers), rest], [['other', 'glovebox'], 1]);
    assert.deepEqual(mcpServers.glovebox, await page.evaluate(() => window.glovebox?.connector()));

    // What Claude Code leaves there after a no to the connector. Then it wouldn't ask about it again.
    await assert.rejects(readdir(join(folder, '.claude')), /ENOENT/);
    await mkdir(join(folder, '.claude'));
    const answers = join(folder, '.claude', 'settings.local.json');
    await writeFile(answers, JSON.stringify({ disabledMcpjsonServers: ['glovebox', 'other'], more: 2 }));
    await page.evaluate(() => window.glovebox?.claude.ask('What now?'));
    assert.deepEqual(JSON.parse(await readFile(answers, 'utf8')), { disabledMcpjsonServers: ['other'], more: 2 });

    // And after a yes.
    await writeFile(answers, JSON.stringify({ enabledMcpjsonServers: ['glovebox'] }));
    await page.getByRole('button', { name: 'Ask Claude' }).click();
    await page.getByText('Press Enter there to send your question.').waitFor();
    assert.equal(await page.getByText('Claude Code asks two questions').count(), 0);
    assert.equal((await opened(app, 3)).length, 3);

    await assert.rejects(page.evaluate(() => window.glovebox?.claude.ask('?'.repeat(500))), /short question/);
  });

  test('a second start brings back the window that is open', async () => {
    await using glovebox = await start();
    const { app, data } = glovebox;
    const noticed = app.evaluate(({ app }) => new Promise<void>((done) => app.once('second-instance', () => done())));
    const electron: string = createRequire(import.meta.url)('electron');
    await promisify(execFile)(electron, [`--user-data-dir=${data}`, program], { timeout: 10_000 });
    await noticed;
    assert.equal(app.windows().length, 1);
  });

  test('finds adapters, takes a choice and notices missing Bluetooth', async () => {
    await using glovebox = await start();
    const { page } = glovebox;
    await using bluetooth = await simulateBluetooth(glovebox.data);
    const { search, listed } = await searchIn(page);

    await bluetooth('enable', { state: 'powered-off', leSupported: true });
    assert.equal(await search(), 'no-bluetooth');
    await bluetooth('disable');

    await bluetooth('enable', { state: 'powered-on', leSupported: true });
    await bluetooth('simulatePreconnectedPeripheral', adapter);
    let answer = search();
    assert.deepEqual(await listed(1), [adapter.address]);
    await page.evaluate(() => window.glovebox?.bluetooth.cancel());
    assert.equal(await answer, null);

    answer = search();
    await listed(1);
    await page.evaluate((id) => {
      window.glovebox?.bluetooth.pick('something else');
      window.glovebox?.bluetooth.pick(id);
    }, adapter.address);
    assert.equal(await answer, 'an adapter');
  });

  test('looks on after its minute, for an adapter that is plugged in later', async () => {
    await using glovebox = await start();
    const { page } = glovebox;
    await using bluetooth = await simulateBluetooth(glovebox.data);
    const { search, listed } = await searchIn(page);
    await bluetooth('enable', { state: 'powered-on', leSupported: true });
    // Its minute only takes six seconds here. Less wouldn't do, because the click that began the search counts for five.
    await page.evaluate(() => {
      const { setTimeout } = window;
      Object.assign(window, { setTimeout: (run: () => void, time: number) => setTimeout(run, time > 60_000 ? time / 10 : time) });
    });
    const answer = search();
    await listed(0);
    await bluetooth('simulatePreconnectedPeripheral', adapter);
    assert.deepEqual(await listed(1), [adapter.address]);
    await page.evaluate((id) => window.glovebox?.bluetooth.pick(id), adapter.address);
    assert.equal(await answer, 'an adapter');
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
    const shown = await page.evaluate(async (paper) => [...((await window.glovebox?.papers.file(paper)) ?? [])], paper);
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
      assert.deepEqual(marksOf(await contentOf(cars, /^20/)), marksOf(before));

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
    await look();
    await press(page, 'It’s for the Torrent');
    await says(page, 'Moved to the Torrent.');
    await look();
    const original = await readFile('test/papers/dealer-civic.pdf');
    const whose = async () => Object.entries(await contentOf(cars)).filter(([, content]) => content.equals(original)).map(([path]) => timeless(path));
    await soon(async () => assert.deepEqual(await whose(), [`.removed/${civic.id}/paper.pdf`, `${torrent.id}/paper.pdf`]));
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(await whose(), [`.removed/${torrent.id}/paper.pdf`, `${civic.id}/paper.pdf`]));
    assert.deepEqual(namesIn(await contentOf(cars)).filter((path) => !path.startsWith('.removed')), namesIn(before));
    await goTo(page, '#/papers');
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
    assert.ok((await readFile(join(data, 'Bin', 'scan 1.pdf'))).equals(await readFile('test/papers/dealer-civic.pdf')));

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
    await here.app.evaluate(({ session }, copy) => void session.defaultSession.on('will-download', (_, item) => item.setSavePath(copy)), copy);
    await goTo(here.page, '#/data');
    await press(here.page, 'Save a copy');
    const content = await here.app.evaluate(async ({ session }, copy) => {
      void session;
      const { existsSync } = process.getBuiltinModule('node:fs');
      for (let tries = 0; !existsSync(copy) && tries < 200; tries += 1) await new Promise((next) => setTimeout(next, 25));
      return existsSync(copy);
    }, copy);
    assert.ok(content, 'The copy never got to the disk.');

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
    const { app, data, page, shelf } = glovebox;
    const paper = paperOf('application/pdf');
    await keepIn(page, paper, [1, 2, 3]);
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, paper]);
    await shelf.evaluate((shelf, records) => shelf.remove(...records), [torrent, paper]);
    const chosen = join(data, 'Elsewhere');
    await mkdir(chosen);
    await choose(app, chosen);
    await shelf.evaluate((shelf) => shelf.chooseFolder());
    await shelf.evaluate((shelf, records) => shelf.save(...records), [torrent, paper]);
    assert.deepEqual([...((await contentOf(chosen))[`${paper.id}.pdf`] ?? [])], [1, 2, 3]);
  });

  interface Running extends AsyncDisposable {
    app: ElectronApplication;
    page: Page;
    data: string;
  }

  /** On an empty page. `shelf` is inside of it, like the one the page has itself. */
  async function start(given?: string): Promise<Running & { shelf: JSHandle<DesktopShelf> }> {
    const running = await launch(given);
    const { page } = running;
    page.setDefaultTimeout(10_000 * SLOW);
    await page.goto('app://glovebox/parts/empty.html');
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
    const { app, data, page } = running;
    // Reading a photo takes a few seconds, and in a window that nobody sees even longer.
    page.setDefaultTimeout(30_000 * SLOW);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.setBackgroundThrottling(false));
    await page.getByRole('heading', { level: 1 }).waitFor();
    await goTo(page, '#/papers');
    await heading(page, 'Receipts');
    return { ...running, cars: join(data, 'Cars') };
  }

  async function launch(given?: string): Promise<Running> {
    const data = given ?? (await mkdtemp(join(tmpdir(), 'glovebox-data-')));
    // Chromium still hides Bluetooth on Linux.
    const args = [...ASIDE, ...FLAT, '-r', join(made, 'bin.cjs'), `--user-data-dir=${data}`, '--enable-blink-features=WebBluetooth', '--phone-host=127.0.0.1', program];
    const app = await _electron.launch({ args, chromiumSandbox: true, timeout: 20_000 * SLOW });
    return {
      app,
      page: await app.firstWindow(),
      data,
      async [Symbol.asyncDispose]() {
        await app.close();
        await rm(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      },
    };
  }
});

/** A paper of the Torrent. All of them come in at the same second. */
const paperOf = (type: string, hash = 'hash'): Paper => newPaper(torrent.id, { by: 'owner', type, hash }, new Date('2026-12-28T08:00:00Z'));
const keepIn = (page: Page, paper: Paper, content: number[]) => page.evaluate(([paper, content]) => window.glovebox?.papers.keep(paper, new Uint8Array(content)), [paper, content] as const);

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
const choose = (app: ElectronApplication, path: string | null) =>
  app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: path === null, filePaths: path === null ? [] : [path] });
  }, path);

/** Whether Claude Code is on this computer. It never really opens here: its address is only written down. */
const isInstalled = (app: ElectronApplication, here: boolean) =>
  app.evaluate(({ app, shell }, here) => {
    const opened: string[] = [];
    Object.assign(globalThis, { opened });
    app.getApplicationNameForProtocol = () => (here ? 'Claude Code' : '');
    shell.openExternal = async (address) => void opened.push(address);
  }, here);

/** The addresses that were opened, as soon as there are so many, or after five seconds. */
const opened = (app: ElectronApplication, count: number) =>
  app.evaluate(async (_, count) => {
    const { opened } = globalThis as unknown as { opened: string[] };
    for (let tries = 0; opened.length < count && tries < 200; tries += 1) await new Promise((next) => setTimeout(next, 25));
    return opened;
  }, count);

const adapter = { address: '09:09:09:09:09:09', name: 'VEEPEAK', manufacturerData: [], knownServiceUuids: [] };

/** Searches the way the page does, and tells what is in its list. */
async function searchIn(page: Page) {
  const list = await page.evaluateHandle(() => {
    const list: { ids: string[] | null } = { ids: null };
    window.glovebox?.bluetooth.onDevices((devices) => {
      list.ids = devices.map(({ id }) => id);
    });
    return list;
  });
  return {
    search: () =>
      page.evaluate(async (part) => {
        const { chooseAdapter } = await import(part);
        const answer: Promise<string | null> = chooseAdapter(true).then(
          (device: BluetoothDevice | null) => device && 'an adapter',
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

/** Gives the app pretend Bluetooth instead of the computer's own. */
async function simulateBluetooth(data: string) {
  const [port, path] = (await readFile(join(data, 'DevToolsActivePort'), 'utf8')).split('\n');
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let last = 0;
  const waiting = new Map<number, (answer: { error?: { message: string } }) => void>();
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(data);
    waiting.get(answer.id)?.(answer);
  };
  const ask = (method: string, params = {}) =>
    new Promise<void>((resolve, reject) => {
      waiting.set(++last, ({ error }) => (error ? reject(new Error(error.message)) : resolve()));
      socket.send(JSON.stringify({ id: last, method: `BluetoothEmulation.${method}`, params }));
    });
  return Object.assign(ask, { [Symbol.asyncDispose]: async () => socket.close() });
}
