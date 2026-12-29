import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type BrowserContext, type BrowserContextOptions, type Locator, type Page } from 'playwright-core';
import { build, preview, type Plugin, type PreviewServer } from 'vite';
import { readName } from '../src/core/name.ts';
import type { GloveboxRecord } from '../src/core/records.ts';
import type { FakeAdapter } from './fake-bluetooth.ts';
import { someCar } from './help.ts';

/**
 * What a visitor does, on the finished page in a real Chrome. Only the adapter,
 * the clipboard and the folder picker are stand-ins.
 */

/** How much longer everything may take. The computers of GitHub have few processors and no graphics card. */
export const SLOW = process.env.CI ? 4 : 1;

/** The system may hand out one of these for the page, and Chrome keeps websites away from them. */
const REFUSED = [1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080];

const CHROME = { channel: 'chrome', args: [`--explicitly-allowed-ports=${REFUSED}`] };

const openChrome = () =>
  chromium.launch(CHROME).catch((error: unknown) => {
    if (process.env.CI) throw error;
    return null;
  });

/** Another Chrome, which keeps everything on the disk as that of a visitor does. Only there it knows how full it is. */
async function openOnDisk(options: BrowserContextOptions, leftovers: AsyncDisposableStack): Promise<BrowserContext> {
  const profile = await mkdtemp(join(tmpdir(), 'glovebox-profile-'));
  leftovers.defer(() => rm(profile, { recursive: true, force: true, maxRetries: 10 }));
  return chromium.launchPersistentContext(profile, { ...CHROME, ...options });
}

/**
 * Without a graphics card the processor draws the car, which takes longer than everything else on the page.
 * That is how it is on GitHub, so there only the tests that need the picture get it.
 */
async function hasGraphicsCard(browser: Browser): Promise<boolean> {
  const page = await browser.newPage();
  const card = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'no software for it either';
  });
  await page.close();
  return !/swiftshader|llvmpipe|software|basic render/i.test(card);
}

interface Setting {
  /** What the clock says when the page opens. Set any later, it stands at 1970 for a moment, and the page may be looking just then. */
  at?: string;
  from?: PreviewServer;
  /** Whether it draws the car. A receipt is drawn in any case, because that costs little even without a graphics card. */
  picture?: boolean;
  onDisk?: boolean;
}

/** The pretend car needs the core too, and takes it from the page it is in. */
export const takesFrom = (assets: string): Plugin => ({
  name: 'takes-from-page',
  enforce: 'pre',
  async transform(code) {
    const names = await readdir(assets);
    return code.replace(/new URL\('\.\/wasm\/(\w+)\.wasm', import\.meta\.url\)/g, (_, part: string) => {
      const file = names.find((name) => name.startsWith(`${part}-`) && name.endsWith('.wasm'));
      assert.ok(file, `The page has no ${part}.wasm`);
      // The stand-ins also run in the empty page that is there before, which has no address.
      return `new URL('/assets/${file}', location.origin === 'null' ? 'http://localhost' : location.origin)`;
    });
  },
});

export type Visit = (options?: BrowserContextOptions & Setting) => Promise<Page>;
type Run = (visit: Visit, cleanUp: (undo: () => Promise<void>) => void) => Promise<void>;

interface Tools {
  /** One test, with as many visitors as it needs. It also fails if the page reports an error, unless that one is `expected`. */
  scenario: (name: string, run: Run, expected?: RegExp) => void;
  /** Another server for the same page. */
  serve: () => Promise<PreviewServer>;
}

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } satisfies BrowserContextOptions;
export const SCREENS = [['a wide screen', {}], ['a phone', PHONE]] as const;

export const TORRENT = '2008 Pontiac Torrent';
export const CIVIC = '2026 Honda Civic Hybrid';
export const lean = someCar({ light: true, codes: { stored: ['P0171'], pending: [], permanent: [] } });

const usual = SLOW > 1 ? 1 : Math.max(2, Math.floor(availableParallelism() / 2));

/** `atOnce` is how many tests run at the same time, at most. Reading a photo takes every core there is, so tests that do it need a lower number. */
export function inChrome(about: string, tests: (tools: Tools) => void, atOnce = usual): void {
  describe(about, { concurrency: Math.min(atOnce, usual) }, () => {
    let browser: Browser | null = null;
    let draws = false;
    let made = '';
    let standIns = '';
    let server: PreviewServer;

    // Not before somebody runs one of these tests, because an open Chrome keeps the run from ending.
    before(async () => {
      browser = await openChrome();
      if (!browser) return;
      draws = await hasGraphicsCard(browser);
      made = await mkdtemp(join(tmpdir(), 'glovebox-page-'));
      const quiet = { logLevel: 'error' } as const;
      await build({ ...quiet, build: { outDir: made, emptyOutDir: true } });
      const packed = await build({
        ...quiet,
        configFile: false,
        plugins: [takesFrom(join(made, 'assets'))],
        build: { write: false, lib: { entry: 'test/stand-ins.ts', formats: ['iife'], name: 'unused' } },
      });
      standIns = [packed].flat().flatMap((result) => ('output' in result ? result.output : [])).map((file) => ('code' in file ? file.code : '')).join('');
      server = await serve();
    });

    after(async () => {
      await browser?.close();
      await server?.close();
      if (made) await rm(made, { recursive: true, force: true });
    });

    const serve = () => preview({ logLevel: 'error', build: { outDir: made }, preview: { port: 0, host: 'localhost' } });

    const scenario = (name: string, run: Run, expected?: RegExp) =>
      void test(name, { timeout: 120_000 * SLOW }, async (context) => {
        const chrome = browser;
        if (!chrome) return context.skip('Google Chrome is not installed');
        const problems: string[] = [];
        const pages: Page[] = [];
        await using leftovers = new AsyncDisposableStack();
        const visit: Visit = async ({ from = server, picture = draws, onDisk = false, at, ...options } = {}) => {
          // Movement costs a lot of frames, so it has a test of its own.
          const given: BrowserContextOptions = { locale: 'en-US', reducedMotion: 'reduce', ...options };
          const context = onDisk ? await openOnDisk(given, leftovers) : await chrome.newContext(given);
          leftovers.defer(() => context.close());
          context.setDefaultTimeout(20_000 * SLOW);
          context.on('weberror', (error) => problems.push(String(error.error())));
          context.on('console', (message) => {
            const isExpected = (!picture && message.text().includes('Error creating WebGL context')) || expected?.test(message.text());
            if (message.type() === 'error' && !isExpected) problems.push(message.text());
          });
          if (at) await context.clock.setSystemTime(at);
          await context.addInitScript(standIns);
          // Then the page says that this browser can’t draw the car, and everything else has to work without it.
          if (!picture) {
            await context.addInitScript(() => {
              const its = HTMLCanvasElement.prototype.getContext;
              const flat = function (this: HTMLCanvasElement, kind: string, how?: unknown) {
                return kind === '2d' ? its.call(this, kind, how) : null;
              };
              HTMLCanvasElement.prototype.getContext = flat as typeof its;
            });
          }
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

    tests({ scenario, serve });
  });
}

export const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 }).waitFor();
export const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
export const follow = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
export const openCar = (page: Page, name: string) => page.getByRole('navigation', { name: 'Cars' }).getByRole('link', { name }).click();
export const openTab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
/** Another address of the same visit, such as '#/demo/car/2008-pontiac-torrent/log'. */
export const goTo = (page: Page, hash: string) => page.evaluate((hash) => void (location.hash = hash), hash);
export const says = (page: Page, text: string) => page.getByRole('status').getByText(text).waitFor();
/** Holds before long. The page doesn't wait for the disk, so nobody can tell when. */
export async function soon(check: () => Promise<void>): Promise<void> {
  for (const end = Date.now() + 10_000 * SLOW; ; await new Promise((next) => setTimeout(next, 50))) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

/** Chooses pretend receipts out of test/papers, as if somebody had pressed “Choose files”. */
export const give = (page: Page, ...names: string[]) => page.locator('input[type=file][multiple]').first().setInputFiles(names.map((name) => join('test', 'papers', name)));

/** The receipt on top of the list. */
export async function openFirst(page: Page) {
  await page.locator('.paper-row').first().click();
  await page.getByRole('heading', { name: 'The original' }).waitFor();
}

/** Waits until the receipt shows: light paper with dark print on it. */
export const isDrawn = (page: Page) =>
  page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-state=drawn] canvas');
    if (!canvas?.width) return false;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let [light, dark] = [0, 0];
    for (let at = 0; at < data.length; at += 4) if (data[at]! > 190) light += 1; else if (data[at]! < 90) dark += 1;
    return light > data.length / 40 && dark > 500;
  });

export const plugIn = (page: Page, adapter: FakeAdapter) => page.evaluate((adapter) => window.standIns.plugIn(adapter), adapter);
export const files = (page: Page) => page.evaluate(() => window.standIns.files());
/** As if the visitor had been in another window for a moment. */
export const comeBack = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
/** Waits until the keyboard is there. */
export const hasFocus = (locator: Locator) => locator.and(locator.page().locator(':focus')).waitFor();

/** Whether its middle can be seen, neither scrolled away nor under something else. */
export const isInSight = (locator: Locator) =>
  locator.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });

/** Goes there as somebody without a mouse would. */
export async function tabTo(target: Locator) {
  const page = target.page();
  const passed: string[] = [];
  while (!(await target.and(page.locator(':focus')).count())) {
    assert.ok(passed.length < 40, `Tab never gets there, only to ${passed.join(', ')}`);
    await page.keyboard.press('Tab');
    passed.push(await page.evaluate(() => document.activeElement?.textContent.trim() || document.activeElement?.tagName || 'nothing'));
  }
}

/** Everything the browser has stored. What the page is still writing has to be on the disk before a test may reload it, and reading waits for that. */
export const saved = (page: Page): Promise<GloveboxRecord[]> =>
  page.evaluate(async () => {
    const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
    const database = await done(indexedDB.open('glovebox'));
    const records = await done<GloveboxRecord[]>(database.transaction('records').objectStore('records').getAll());
    database.close();
    return records;
  });

/** The page of a car or of all cars, with the sentence that says how things are. */
export async function carIs(page: Page, name: string, verdict: string) {
  await heading(page, name);
  await page.locator('.verdict').filter({ hasText: verdict }).waitFor();
}

/** Fills in what a car is: '2008 Pontiac Torrent' */
export async function sayWhich(page: Page, name: string) {
  const { year, make, model } = readName(name);
  await page.getByLabel('Year').selectOption(year);
  await page.getByLabel('Make').fill(make!);
  await page.getByLabel('Model').fill(model);
}

export async function addCar(page: Page, name: string) {
  const first = page.getByRole('link', { name: 'Add your first car' });
  const field = page.getByLabel('Year');
  await first.or(field).waitFor();
  if (await first.isVisible()) await first.click();
  await sayWhich(page, name);
  await press(page, 'Add this car');
  await carIs(page, name, 'Nothing logged yet');
}

export async function checkUp(page: Page, adapter: FakeAdapter = { car: lean }) {
  await plugIn(page, adapter);
  await follow(page, 'Run a check-up');
  await press(page, 'Choose the adapter');
}
