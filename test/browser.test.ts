import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core';
import { build, preview, type PreviewServer } from 'vite';
import type { FakeAdapter } from './fake-bluetooth.ts';
import { someCar } from './help.ts';

/**
 * What a visitor does, on the finished page in a real Chrome. Only the adapter,
 * the clipboard and the folder picker are stand-ins.
 */

const browser = await chromium.launch({ channel: 'chrome' }).catch((error: unknown) => {
  if (process.env.CI) throw error;
  return null;
});

type Visit = (options?: BrowserContextOptions & { from?: PreviewServer }) => Promise<Page>;

const TORRENT = '2008 Pontiac Torrent';
const CIVIC = '2026 Honda Civic Hybrid';
const lean = someCar({ light: true, codes: { stored: ['P0171'], pending: [], permanent: [] } });

describe('the page in Chrome', { skip: !browser && 'Google Chrome is not installed', concurrency: true }, () => {
  let made = '';
  let standIns = '';
  let server: PreviewServer;

  before(async () => {
    made = await mkdtemp(join(tmpdir(), 'glovebox-page-'));
    const quiet = { logLevel: 'error' } as const;
    await build({ ...quiet, build: { outDir: made, emptyOutDir: true } });
    await build({ ...quiet, configFile: 'mcp.config.ts', build: { outDir: made } });
    const packed = await build({
      ...quiet,
      configFile: false,
      build: { write: false, lib: { entry: 'test/stand-ins.ts', formats: ['iife'], name: 'unused' } },
    });
    standIns = [packed].flat().flatMap((result) => ('output' in result ? result.output : [])).map((file) => ('code' in file ? file.code : '')).join('');
    server = await serve();
  });

  after(async () => {
    await browser?.close();
    await server?.close();
    await rm(made, { recursive: true, force: true });
  });

  const serve = () => preview({ logLevel: 'error', build: { outDir: made }, preview: { port: 0, host: 'localhost' } });

  /** One test, with as many visitors as it needs. It also fails if the page reports an error. */
  function scenario(name: string, run: (visit: Visit, cleanUp: (undo: () => Promise<void>) => void) => Promise<void>) {
    test(name, { timeout: 30_000 }, async () => {
      const problems: string[] = [];
      const pages: Page[] = [];
      await using leftovers = new AsyncDisposableStack();
      const visit: Visit = async ({ from = server, ...options } = {}) => {
        const context = await browser!.newContext({ locale: 'en-US', ...options });
        leftovers.defer(() => context.close());
        context.setDefaultTimeout(8000);
        context.on('weberror', (error) => problems.push(String(error.error())));
        context.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
        await context.addInitScript(standIns);
        const page = await context.newPage();
        pages.push(page);
        await page.goto(from.resolvedUrls?.local[0] ?? '');
        return page;
      };
      try {
        await run(visit, (undo) => leftovers.defer(undo));
      } catch (error) {
        const shown = await Promise.all(pages.map((page) => page.evaluate(() => `${location.href}\n${document.body.innerText}`).catch(String)));
        throw new Error(`The page showed: ${shown.join('\n---\n')}\nErrors: ${problems.join('\n') || 'none'}`, { cause: error });
      }
      assert.deepEqual(problems, []);
    });
  }

  const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 }).waitFor();
  const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
  const follow = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
  const openCar = (page: Page, name: string) => page.getByRole('navigation', { name: 'Cars' }).getByRole('link', { name }).click();
  const says = (page: Page, text: string) => page.getByRole('status').getByText(text).waitFor();
  const plugIn = (page: Page, adapter: FakeAdapter) => page.evaluate((adapter) => window.standIns.plugIn(adapter), adapter);
  const files = (page: Page) => page.evaluate(() => window.standIns.files());
  /** As if the visitor had been in another window for a moment. */
  const comeBack = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));

  async function addCar(page: Page, name: string) {
    await page.getByLabel('Which car is it?').fill(name);
    await press(page, 'Add this car');
    await heading(page, 'No check-up yet');
    // The page shows the car at once, but only moves to its address when the car is stored.
    await page.waitForURL(/#\/car\//);
  }

  async function checkUp(page: Page, adapter: FakeAdapter = { car: lean }) {
    await plugIn(page, adapter);
    await follow(page, 'Run a check-up');
    await press(page, 'Choose the adapter');
  }

  scenario('add a car, check it and find it again later', async (visit) => {
    const page = await visit();
    await heading(page, 'Check your car, keep the results, ask Claude');
    await press(page, 'Add this car');
    await page.getByRole('alert').getByText('Type a name for the car first.').waitFor();

    await addCar(page, TORRENT);
    await checkUp(page);
    await heading(page, '1 stored code, warning light on');
    await says(page, 'Check-up saved. You can unplug the adapter now.');
    await page.reload();
    await heading(page, '1 stored code, warning light on');
    await page.getByRole('heading', { name: 'P0171 Engine runs lean' }).waitFor();

    await follow(page, 'Add a car');
    await page.getByLabel('Which car is it?').fill('2008 pontiac TORRENT');
    await press(page, 'Add this car');
    await page.getByRole('alert').getByText(`You already have this car: ${TORRENT}.`).waitFor();
  });

  scenario('cancel a check-up', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page, { car: lean, delay: 40 });
    await heading(page, `Checking the ${TORRENT}`);
    await press(page, 'Cancel');
    await heading(page, `Check the ${TORRENT}`);
    await openCar(page, TORRENT);
    await heading(page, 'No check-up yet');
  });

  scenario('when the adapter can’t be reached', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page, { car: lean, failures: 2 });
    await heading(page, 'No connection to the adapter');
    await press(page, 'Copy the details');
    assert.match(await page.evaluate(() => window.standIns.copied), /Connection attempt failed[\s\S]*Chrome/);
    await press(page, 'Try again');
    await heading(page, '1 stored code, warning light on');
  });

  scenario('a check-up that was started for the wrong car', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await follow(page, 'Add a car');
    await addCar(page, CIVIC);
    await checkUp(page, { car: someCar() });
    await heading(page, `Is this the ${CIVIC}?`);
    await page.getByText(`The car says its VIN ends in 1234. That is the ${TORRENT}.`).waitFor();
    await press(page, `Save to the ${TORRENT}`);
    await heading(page, 'No codes, nothing unusual');
    await openCar(page, CIVIC);
    await heading(page, 'No check-up yet');
  });

  scenario('notes and check-ups can be deleted and brought back', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await page.getByLabel('Repairs, noises, anything worth remembering').fill('New spark plugs.');
    await press(page, 'Save note');
    const note = page.getByRole('listitem').filter({ hasText: 'New spark plugs.' });
    await note.getByRole('button').click();
    await note.waitFor({ state: 'detached' });
    await press(page, 'Undo');
    await note.waitFor();

    await page.getByRole('button', { name: 'Delete the check-up from' }).click();
    await heading(page, 'No check-up yet');
    await press(page, 'Undo');
    await heading(page, '1 stored code, warning light on');
    await page.reload();
    await note.waitFor();
    await heading(page, '1 stored code, warning light on');
  });

  scenario('copy a report for Claude', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await press(page, 'Copy for Claude');
    await says(page, 'Copied. Paste it into a chat with Claude.');
    const report = await page.evaluate(() => window.standIns.copied);
    assert.match(report, /^This is my car.*\n\n# 2008 Pontiac Torrent\n[\s\S]*P0171 \(stored/);
    assert.doesNotMatch(report, /1234/);

    await page.evaluate(() => void (navigator.clipboard.writeText = () => Promise.reject(new Error('Not allowed.'))));
    await press(page, 'Copy for Claude');
    assert.equal(await page.getByLabel('This browser won’t copy by itself.').inputValue(), report);
  });

  scenario('take everything to another device', async (visit) => {
    const [here, there] = await Promise.all([visit(), visit()]);
    await addCar(here, TORRENT);
    await checkUp(here);
    await follow(here, 'Your data');
    const [download] = await Promise.all([here.waitForEvent('download'), press(here, 'Save a copy')]);
    const copy = { name: download.suggestedFilename(), mimeType: 'application/json', buffer: await readFile(await download.path()) };
    assert.match(copy.name, /^glovebox-\d{4}-\d\d-\d\d\.json$/);
    assert.doesNotMatch(copy.buffer.toString(), new RegExp(lean.vin));

    await follow(there, 'Bring your data');
    const picker = there.locator('input[type=file]');
    await picker.setInputFiles({ ...copy, buffer: Buffer.from('{"some":"file"}') });
    await says(there, 'This isn’t a copy made by Glovebox.');
    await picker.setInputFiles(copy);
    await says(there, 'Added 1 car, 1 check-up.');
    await picker.setInputFiles(copy);
    await says(there, 'Everything in this file is already here.');
    await openCar(there, TORRENT);
    await heading(there, '1 stored code, warning light on');
  });

  scenario('rename and delete a car', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await follow(page, 'Your data');
    await page.getByLabel(`Name of the ${TORRENT}`).fill('The old Pontiac');
    await press(page, 'Rename');
    await page.getByRole('navigation').getByRole('link', { name: 'The old Pontiac' }).waitFor();
    await press(page, 'Delete the The old Pontiac');
    await page.getByRole('navigation').getByRole('link', { name: 'The old Pontiac' }).waitFor({ state: 'detached' });
    await press(page, 'Undo');
    await page.getByRole('navigation').getByRole('link', { name: 'The old Pontiac' }).click();
    await heading(page, '1 stored code, warning light on');
  });

  scenario('Claude reads the folder and leaves a note there', async (visit, cleanUp) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await follow(page, 'Your data');
    await press(page, 'Choose a folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
    await press(page, 'Save the connector');
    await says(page, 'Saved glovebox-mcp.mjs to the folder.');

    const disk = await mkdtemp(join(tmpdir(), 'glovebox-folder-'));
    cleanUp(() => rm(disk, { recursive: true, force: true }));
    for (const [path, text] of Object.entries(await files(page))) {
      assert.doesNotMatch(text, new RegExp(lean.vin));
      await mkdir(dirname(join(disk, path)), { recursive: true });
      await writeFile(join(disk, path), text);
    }
    const claude = new Client({ name: 'glovebox-test', version: '1.0.0' });
    cleanUp(() => claude.close());
    await claude.connect(new StdioClientTransport({ command: process.execPath, args: [join(disk, 'glovebox-mcp.mjs')] }));
    assert.match(JSON.stringify(await claude.callTool({ name: 'list_cars' })), /2008 Pontiac Torrent: 1 check-up, latest .*: 1 stored code, warning light on/);
    await claude.callTool({ name: 'add_note', arguments: { car: 'torrent', text: 'Check the intake hose first.' } });

    const path = `2008-pontiac-torrent/${(await readdir(join(disk, '2008-pontiac-torrent'))).find((name) => name.endsWith('-note.json'))}`;
    await page.evaluate(([path, text]) => window.standIns.write(path, text), [path, await readFile(join(disk, path), 'utf8')] as const);
    await openCar(page, TORRENT);
    await comeBack(page);
    const note = page.getByRole('listitem').filter({ hasText: 'Check the intake hose first.' }).filter({ hasText: 'by Claude' });
    await note.getByRole('button').click();
    await note.waitFor({ state: 'detached' });
    await comeBack(page);
    await assert.rejects(note.waitFor({ timeout: 300 }));
    assert.ok(!(path in (await files(page))));
  });

  scenario('a folder the browser has locked', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await follow(page, 'Your data');
    await press(page, 'Choose a folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();

    await page.evaluate(() => localStorage.setItem('locked', 'yes'));
    await openCar(page, TORRENT);
    await page.reload();
    await page.getByText('New check-ups don’t reach the folder “Cars” right now.').waitFor();
    await checkUp(page);
    await heading(page, '1 stored code, warning light on');
    assert.deepEqual(Object.keys(await files(page)), ['2008-pontiac-torrent/car.json']);

    await follow(page, 'Reconnect it');
    await press(page, 'Reconnect the folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
    assert.equal(Object.keys(await files(page)).length, 2);
    await press(page, 'Stop using this folder');
    await page.getByRole('button', { name: 'Choose a folder' }).waitFor();
    assert.equal(Object.keys(await files(page)).length, 2);
  });

  scenario('units are remembered, and switching them doesn’t move the page', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    const coolant = page.getByRole('row', { name: 'Coolant temperature' });
    await coolant.getByText('194 °F').waitFor();
    const metric = page.getByLabel('°C and km');
    await metric.scrollIntoViewIfNeeded();
    const place = await page.evaluate(() => scrollY);
    assert.ok(place > 0);
    await metric.check();
    await coolant.getByText('90 °C').waitFor();
    assert.equal(await page.evaluate(() => scrollY), place);
    await page.reload();
    await coolant.getByText('90 °C').waitFor();
  });

  scenario('try it with pretend cars', async (visit) => {
    const page = await visit();
    // The pretend adapter takes its time, so there is something to watch. A test doesn't have to.
    await page.evaluate(() => {
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((run: () => void, time = 0) => wait(run, time < 100 ? 0 : time)) as typeof setTimeout;
    });
    await follow(page, 'Try it with pretend cars');
    await heading(page, '1 stored code, warning light on');
    await openCar(page, CIVIC);
    await heading(page, 'No codes, nothing unusual');
    await follow(page, 'Run a check-up');
    await press(page, 'Start the check-up');
    await says(page, 'Check-up saved.');
    assert.equal(await page.getByRole('button', { name: 'Delete the check-up from' }).count(), 4);
    await follow(page, 'Use your own car');
    await heading(page, 'Check your car, keep the results, ask Claude');
  });

  scenario('a browser without Bluetooth says where to go', async (visit) => {
    for (const [userAgent, advice] of [
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Open this page in Chrome or Edge'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 'Bluefy'],
    ] as const) {
      const page = await visit({ userAgent });
      await page.evaluate(() => void Reflect.deleteProperty(Navigator.prototype, 'bluetooth'));
      await addCar(page, TORRENT);
      await follow(page, 'Run a check-up');
      await page.getByRole('heading', { name: 'This browser can’t use Bluetooth' }).waitFor();
      await page.getByText(advice).waitFor();
    }
  });

  scenario('opens without reception', async (visit) => {
    const own = await serve();
    const page = await visit({ from: own });
    await addCar(page, TORRENT);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      while (!navigator.serviceWorker.controller) await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await own.close();
    await page.reload();
    await heading(page, 'No check-up yet');
    await checkUp(page);
    await heading(page, '1 stored code, warning light on');
    assert.ok(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px "Figtree Variable"', 'Glovebox'))));
  });
});
