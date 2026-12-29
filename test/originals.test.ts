import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { packCopy } from '../src/core/copy.ts';
import { only, paperPath } from '../src/core/records.ts';
import { addCar, carIs, comeBack, follow, give, goTo, heading, inChrome, isDrawn, openFirst, press, saved, says, soon, TORRENT, type Visit } from './in-chrome.ts';

/**
 * The originals of receipts in a browser. Somebody may throw away the paper because Glovebox has it, so none may get
 * lost: not with an Undo, not on a full disk, not in the folder and not on the way to another device.
 */

const NO_ROOM = /QuotaExceededError/;
/** What a shop has advised is an entry of its own. */
const DELETE = /^Delete file and (?:entry|2 entries)$/;

inChrome('the originals in Chrome', ({ scenario }) => {
  scenario('an original stays as it came, and is gone a day after it was deleted', async (visit) => {
    const page = await receipts(visit);
    await give(page, 'two-receipts.pdf');
    await says(page, 'Filed 2 receipts.');
    const mark = await markOf('two-receipts.pdf');
    const [one = '', two = ''] = await papersIn(page);
    assert.deepEqual((await kept(page)).files, { [one]: mark, [two]: mark });

    await page.reload();
    await openFirst(page);
    await isDrawn(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'two-receipts.pdf' }).click()]);
    assert.equal(download.suggestedFilename(), 'two-receipts.pdf');
    assert.equal(hashOf(await readFile(await download.path())), mark);

    await press(page, 'Delete file and entry');
    await says(page, 'Deleted the file and the entry.');
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(await papersIn(page), [one, two]));
    for (const left of [1, 0]) {
      await openFirst(page);
      await isDrawn(page);
      await page.getByRole('button', { name: DELETE }).click();
      await soon(async () => assert.equal((await papersIn(page)).length, left));
    }
    await page.reload();
    await soon(async () => assert.deepEqual((await kept(page)).loose, [one, two]));
    assert.deepEqual((await kept(page)).files, { [one]: mark, [two]: mark });
    await setLoose(page, { [one]: 25, [two]: 23 });
    await comeBack(page);
    await soon(async () => assert.deepEqual(await kept(page), { files: { [two]: mark }, loose: [two], waiting: [] }));
  });

  scenario('a paper that a newer Glovebox has stored keeps its original', async (visit) => {
    const page = await receipts(visit);
    await give(page, 'two-receipts.pdf');
    await says(page, 'Filed 2 receipts.');
    await openFirst(page);
    await press(page, 'Delete file and entry');
    await soon(async () => assert.equal((await papersIn(page)).length, 1));
    const [newer = ''] = await papersIn(page);
    await page.evaluate(async (id) => {
      const opening = indexedDB.open('glovebox');
      await new Promise((resolve) => (opening.onsuccess = resolve));
      const store = opening.result.transaction('records', 'readwrite').objectStore('records');
      const asking = store.get(id);
      await new Promise((resolve) => (asking.onsuccess = resolve));
      store.put({ ...asking.result, pages: 'one of each' });
      await new Promise((resolve) => (store.transaction.oncomplete = resolve));
      opening.result.close();
    }, newer);
    await page.reload();
    await soon(async () => assert.equal((await kept(page)).loose.length, 1));
    assert.ok(!(await kept(page)).loose.includes(newer), 'It would be thrown away tomorrow.');
  });

  scenario('without room a receipt waits, even when the page is closed, and is filed once there is some', async (visit) => {
    // Enough for the receipt while it waits, but not for a second one next to it.
    const { page, makeRoom } = await nearlyFull(visit, 220_000);
    await give(page, 'dealer-civic.pdf');
    const question = 'There is no room left to keep “dealer-civic.pdf”. Make some, then try again.';
    await says(page, question);
    assert.deepEqual(await kept(page), { files: {}, loose: [], waiting: ['dealer-civic.pdf'] });

    await page.reload();
    await page.locator('main').getByText(question).waitFor();
    assert.deepEqual((await kept(page)).waiting, ['dealer-civic.pdf']);
    await makeRoom();
    await press(page, 'Try again');
    await says(page, 'Filed: Oil and filter changed');
    const [paper = ''] = await papersIn(page);
    assert.deepEqual(await kept(page), { files: { [paper]: await markOf('dealer-civic.pdf') }, loose: [], waiting: [] });
  }, NO_ROOM);

  scenario('on a full disk, too, what was deleted yesterday is thrown away, but nothing that was taken back', async (visit) => {
    const { page } = await nearlyFull(visit, 1_000_000);
    await give(page, 'two-receipts.pdf', 'dealer-civic.pdf');
    await says(page, 'Filed 3 receipts.');
    const deleteFirst = async () => {
      const before = await papersIn(page);
      await openFirst(page);
      await isDrawn(page);
      await page.getByRole('button', { name: DELETE }).click();
      await soon(async () => assert.equal((await papersIn(page)).length, before.length - 1));
      const left = await papersIn(page);
      return before.find((id) => !left.includes(id))!;
    };
    const yesterday = await deleteFirst();
    await comeBack(page);
    await soon(async () => assert.deepEqual((await kept(page)).loose, [yesterday]));
    const [today, back] = [await deleteFirst(), await deleteFirst()];
    await setLoose(page, { [yesterday]: 25, [back]: 25 });
    // From now on nothing can be noted down, neither that one was deleted nor that one is back.
    await fillUp(page);
    await press(page, 'Undo');
    await page.locator('.paper-row').waitFor();
    await comeBack(page);
    await soon(async () => assert.deepEqual(Object.keys((await kept(page)).files), [today, back].sort()));
  }, NO_ROOM);

  scenario('two files with the same name stay apart when only one of them fits', async (visit) => {
    const { page, makeRoom } = await nearlyFull(visit, 110_000);
    // An iPhone calls every photo the same.
    const scans = await Promise.all(['two-receipts.pdf', 'dealer-civic.pdf'].map(async (name) => ({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: await original(name) })));
    await page.locator('input[type=file][multiple]').first().setInputFiles(scans);
    // The first is about two cars, and each has a question.
    for (const name of ['scan.pdf', 'scan (2).pdf']) await page.locator('main').getByText(`There is no room left to keep “${name}”`).first().waitFor();
    assert.deepEqual((await kept(page)).waiting, ['scan.pdf']);
    await makeRoom();
    await page.getByRole('button', { name: 'Try again' }).first().click();
    await soon(async () => assert.equal((await papersIn(page)).length, 3));
    const marks = await Promise.all(['dealer-civic.pdf', 'two-receipts.pdf', 'two-receipts.pdf'].map(markOf));
    assert.deepEqual(Object.values((await kept(page)).files).sort(), marks.sort());
    await soon(async () => assert.deepEqual((await kept(page)).waiting, []));
  }, NO_ROOM);

  scenario('originals land in the folder, leave it with their entry and come back with it', async (visit) => {
    const page = await receipts(visit);
    await give(page, 'two-receipts.pdf');
    await says(page, 'Filed 2 receipts.');
    await linkFolder(page);
    await goTo(page, '#/papers');
    await give(page, 'dealer-civic.pdf');
    await says(page, 'Filed for the Civic Hybrid');
    // Those from before the folder was chosen are there too.
    const all = await expected(page);
    await soon(async () => assert.deepEqual(await originalsIn(page), all));

    await page.getByRole('link', { name: /^Oil and filter changed/ }).click();
    await press(page, 'Delete file and entry');
    await soon(async () => assert.deepEqual(await originalsIn(page), await expected(page)));
    assert.equal(Object.keys(await originalsIn(page)).length, Object.keys(all).length - 1);
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(await originalsIn(page), all));

    // A page that was closed in the middle of writing leaves this.
    const [half = ''] = Object.keys(all);
    await page.evaluate((path) => window.standIns.write(path, ''), half);
    await comeBack(page);
    await soon(async () => assert.deepEqual(await originalsIn(page), all));
  });

  scenario('what another device put into the folder shows up here, once all of it has arrived', async (visit) => {
    const [there, here] = await Promise.all([receipts(visit), receipts(visit)]);
    await Promise.all([linkFolder(there), linkFolder(here)]);
    await goTo(there, '#/papers');
    await give(there, 'dealer-civic.pdf');
    await says(there, 'Filed: Oil and filter changed');
    const all = await expected(there);
    await soon(async () => assert.deepEqual(await originalsIn(there), all));

    const [path = ''] = Object.keys(all);
    await carry(there, here, (one) => !one.endsWith('.pdf'));
    await here.evaluate((path) => window.standIns.write(path, ''), path);
    await comeBack(here);
    await goTo(here, '#/papers');
    await openFirst(here);
    await here.getByText('The file isn’t on this device, so there is no picture of it.').waitFor();
    assert.deepEqual((await kept(here)).files, {});

    await carry(there, here);
    await comeBack(here);
    const [paper = ''] = await papersIn(here);
    await soon(async () => assert.deepEqual((await kept(here)).files, { [paper]: await markOf('dealer-civic.pdf') }));
    await here.reload();
    await isDrawn(here);
  });

  scenario('a browser without room draws the original from the folder', async (visit) => {
    const { page } = await onlyInFolder(visit);
    await openFirst(page);
    await isDrawn(page);
    await page.reload();
    await isDrawn(page);
    assert.deepEqual((await kept(page)).files, {});
  }, NO_ROOM);

  scenario('a browser without room can take back that it deleted a receipt', async (visit) => {
    const { page, all, makeRoom } = await onlyInFolder(visit);
    const deleteAndUndo = async () => {
      await openFirst(page);
      await press(page, 'Delete file and entry');
      await says(page, 'Deleted the file and the entry.');
      await soon(async () => assert.deepEqual(await papersInFolder(page), []));
      await press(page, 'Undo');
      await openFirst(page);
      await isDrawn(page);
    };
    await deleteAndUndo();
    await soon(async () => assert.equal((await papersInFolder(page)).length, 1));
    assert.deepEqual(await originalsIn(page), all);

    // Now it can't even remember what it did. This folder is in the same browser, so nothing fits there either until there is room.
    await goTo(page, '#/papers');
    await fillUp(page);
    await deleteAndUndo();
    await makeRoom();
    await comeBack(page);
    await soon(async () => assert.equal((await papersInFolder(page)).length, 1));
    assert.deepEqual(await originalsIn(page), all);
    await page.reload();
    await isDrawn(page);
  }, NO_ROOM);

  scenario('a browser that is completely full still shows everything it has', async (visit) => {
    const { page, makeRoom } = await nearlyFull(visit, 100_000);
    await goTo(page, '#/');
    await addCar(page, TORRENT);
    await fillUp(page);
    await page.reload();
    const warning = page.getByRole('alert').getByText('This browser isn’t keeping what you log.');
    await warning.waitFor();
    await carIs(page, TORRENT, 'Nothing logged yet');
    await makeRoom();
    await comeBack(page);
    await warning.waitFor({ state: 'detached' });
  }, NO_ROOM);

  scenario('a receipt stays with its car as long as nobody can get at its original', async (visit) => {
    const { page, all } = await onlyInFolder(visit);
    const papers = await papersIn(page);
    // After a restart the browser wants to be asked again before it opens the folder.
    await page.evaluate(() => localStorage.setItem('locked', 'yes'));
    await page.reload();
    await openFirst(page);
    await press(page, 'It’s for the Torrent');
    await says(page, 'nothing was moved.');
    await goTo(page, '#/data');
    await press(page, 'Reconnect the folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
    assert.deepEqual([await papersIn(page), await originalsIn(page)], [papers, all]);

    // Its drive was unplugged, and nothing has looked there since.
    await goTo(page, '#/papers');
    await page.reload();
    await openFirst(page);
    await isDrawn(page);
    await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('Cars', { recursive: true }));
    await press(page, 'It’s for the Torrent');
    await says(page, 'nothing was moved.');
    assert.deepEqual(await papersIn(page), papers);
  }, /QuotaExceededError|only in your folder/);

  scenario('a copy takes the originals to another device and brings back those that are lost', async (visit) => {
    const [here, there, elsewhere] = await Promise.all([receipts(visit), receipts(visit), receipts(visit)]);
    await give(here, 'two-receipts.pdf');
    await says(here, 'Filed 2 receipts.');
    await goTo(here, '#/data');
    const [download] = await Promise.all([here.waitForEvent('download'), press(here, 'Save a copy')]);
    assert.match(download.suggestedFilename(), /^glovebox-\d{4}-\d\d-\d\d\.zip$/);
    const copy = { name: download.suggestedFilename(), mimeType: 'application/zip', buffer: await readFile(await download.path()) };
    const [log, originals] = [await saved(here), (await kept(here)).files];

    await goTo(there, '#/data');
    const add = (page: Page, file: typeof copy) => page.locator('input[type=file][accept*=zip]').first().setInputFiles(file);
    await add(there, { ...copy, buffer: copy.buffer.subarray(0, 30_000) });
    await there.getByRole('alert').getByText('That didn’t work.').waitFor();
    assert.deepEqual([await saved(there), (await kept(there)).files], [[], {}]);
    await add(there, copy);
    await says(there, 'Added 2 cars, 3 log entries, 2 receipts.');
    assert.deepEqual([await saved(there), (await kept(there)).files], [log, originals]);
    await add(there, copy);
    await says(there, 'Everything in this file is already here.');
    assert.deepEqual([await saved(there), (await kept(there)).files], [log, originals]);
    await goTo(there, '#/papers');
    await openFirst(there);
    await isDrawn(there);

    // Copies from before there were originals are texts.
    const { content } = packCopy({ records: log, files: new Map() });
    await goTo(elsewhere, '#/data');
    await add(elsewhere, { name: 'glovebox-2026-11-30.json', mimeType: 'application/json', buffer: Buffer.from(content) });
    await says(elsewhere, 'Added 2 cars, 3 log entries, 2 receipts.');
    await goTo(elsewhere, '#/papers');
    await openFirst(elsewhere);
    await elsewhere.getByText('The file isn’t on this device, so there is no picture of it.').waitFor();
    await goTo(elsewhere, '#/papers');
    await elsewhere.locator('input[type=file][multiple]').first().setInputFiles(copy);
    await says(elsewhere, 'The originals of 2 receipts are back.');
    assert.deepEqual([await saved(elsewhere), (await kept(elsewhere)).files], [log, originals]);
    await elsewhere.reload();
    await openFirst(elsewhere);
    await isDrawn(elsewhere);
  });
}, 3);

const original = (name: string) => readFile(join('test', 'papers', name));
const hashOf = (content: Uint8Array) => createHash('sha256').update(content).digest('hex').slice(0, 16);
const markOf = async (name: string) => hashOf(await original(name));

async function receipts(visit: Visit, options: Parameters<Visit>[0] = {}): Promise<Page> {
  const page = await visit({ picture: 'receipts', ...options });
  await goTo(page, '#/papers');
  await heading(page, 'Receipts');
  return page;
}

/** A browser in which only so many more bytes fit, and how to make room. `before` that, everything still does. */
async function nearlyFull(visit: Visit, bytes: number, before = async (_: Page) => {}) {
  // What the service worker stores would count too, and nobody knows when.
  const page = await receipts(visit, { onDisk: true, serviceWorkers: 'block' });
  await before(page);
  const session = await page.context().newCDPSession(page);
  const { origin } = new URL(page.url());
  // Chrome remembers for a while how much was left, but not for a new database.
  await session.send('Storage.clearDataForOrigin', { origin, storageTypes: 'indexeddb' });
  const { usage = 0 } = await page.evaluate(() => navigator.storage.estimate());
  await session.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: usage + bytes });
  await page.reload();
  return { page, makeRoom: () => session.send('Storage.overrideQuotaForOrigin', { origin }) };
}

/** The Civic with a receipt whose original is in the folder and doesn’t fit into this browser. The Torrent has none. */
async function onlyInFolder(visit: Visit) {
  const there = await receipts(visit);
  await linkFolder(there);
  await goTo(there, '#/papers');
  await give(there, 'dealer-civic.pdf');
  await says(there, 'Filed: Oil and filter changed');
  await follow(there, 'Add a car');
  await addCar(there, TORRENT);
  const all = await expected(there);
  await soon(async () => assert.deepEqual(await originalsIn(there), all));
  const { page, makeRoom } = await nearlyFull(visit, 100_000, (page) => carry(there, page));
  await linkFolder(page);
  await goTo(page, '#/papers');
  return { page, all, makeRoom };
}

async function linkFolder(page: Page) {
  await goTo(page, '#/data');
  await press(page, 'Choose a folder');
  await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
}

const papersIn = async (page: Page) => only(await saved(page), 'paper').map(({ id }) => id).sort();

/** What this browser has of the originals: each by the id of its paper, those that nobody needs any more, and what isn't filed yet. */
async function kept(page: Page) {
  const { files, loose, waiting } = await page.evaluate(async () => {
    const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
    const database = await done(indexedDB.open('glovebox-papers'));
    const all = database.transaction(['files', 'loose', 'inbox']);
    const [files, loose, waiting] = await Promise.all([
      done<{ id: string; bytes: ArrayBuffer }[]>(all.objectStore('files').getAll()),
      done(all.objectStore('loose').getAllKeys()),
      done(all.objectStore('inbox').getAllKeys()),
    ]);
    database.close();
    return { files: files.map(({ id, bytes }) => [id, new Uint8Array(bytes)] as const), loose: loose.map(String), waiting: waiting.map(String) };
  });
  return { files: Object.fromEntries(files.map(([id, bytes]) => [id, hashOf(bytes)])), loose, waiting };
}

/** As if the papers had been deleted so many hours ago. */
const setLoose = (page: Page, hours: Record<string, number>) =>
  page.evaluate(async (hours) => {
    const opening = indexedDB.open('glovebox-papers');
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const loose = opening.result.transaction('loose', 'readwrite').objectStore('loose');
    for (const [id, ago] of Object.entries(hours)) loose.put(Date.now() - ago * 3_600_000, id);
    await new Promise((resolve) => (loose.transaction.oncomplete = resolve));
    opening.result.close();
  }, hours);

/** Until not even a few bytes fit. */
const fillUp = (page: Page) =>
  page.evaluate(async () => {
    const opening = indexedDB.open('filler');
    opening.onupgradeneeded = () => opening.result.createObjectStore('all', { autoIncrement: true });
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const fits = (size: number) =>
      new Promise<boolean>((resolve) => {
        const transaction = opening.result.transaction('all', 'readwrite');
        transaction.objectStore('all').add(crypto.getRandomValues(new Uint8Array(size)));
        transaction.oncomplete = () => resolve(true);
        transaction.onabort = () => resolve(false);
      });
    for (const size of [50_000, 5000, 500, 50]) while (await fits(size));
    opening.result.close();
  });

/** The originals in the folder, by their path. */
async function originalsIn(page: Page) {
  const all = await page.evaluate(() => window.standIns.bytes());
  return Object.fromEntries(Object.entries(all).filter(([path]) => !path.endsWith('.json')).map(([path, bytes]) => [path, hashOf(bytes)]));
}

const papersInFolder = async (page: Page) => Object.keys(await page.evaluate(() => window.standIns.files())).filter((path) => path.endsWith('-paper.json'));

/** What the folder has to hold: one original for each paper in the log. */
async function expected(page: Page) {
  const papers = only(await saved(page), 'paper').sort((a, b) => a.id.localeCompare(b.id));
  return Object.fromEntries(await Promise.all(papers.map(async (paper) => [paperPath(paper).join('/'), await markOf(paper.name!)] as const)));
}

/** As a cloud service does it: what is in the folder of one device gets into that of another. */
async function carry(from: Page, to: Page, fits = (_: string) => true) {
  for (const [path, bytes] of Object.entries(await from.evaluate(() => window.standIns.bytes()))) {
    if (fits(path)) await to.evaluate(([path, bytes]) => window.standIns.write(path, bytes as Uint8Array<ArrayBuffer>), [path, bytes] as const);
  }
}
