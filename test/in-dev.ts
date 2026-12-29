import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type Plugin } from 'vite';

/** For what needs a module of `src/web` in a real Chrome, but not the finished page. */

/** What the page and the desktop app allow. Here it goes for workers too, as it does in the app. */
const POLICY =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; worker-src 'self' blob:; base-uri 'none'; form-action 'none'";

const emptyPage: Plugin = {
  name: 'empty-page',
  configureServer: ({ middlewares }) =>
    void middlewares.use((request, response, next) => {
      response.setHeader('Content-Security-Policy', POLICY);
      if (request.url !== '/') return next();
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      // Without an icon of its own, Chrome asks for one and reports that there is none.
      response.end('<!doctype html><link rel="icon" href="data:,"><title>Test</title>');
    }),
};

export interface Dev extends AsyncDisposable {
  browser: Browser;
  /** An empty page of its own. `problems` collects what it reports. */
  visit: (problems?: string[]) => Promise<Page>;
}

/**
 * Chrome and a server for the modules as they are, also for measurements outside of the tests. The page can fetch the
 * files of the project from `/test/papers/…`, and those in `folders` from `/@fs/C:/…`. Throws without Chrome.
 */
export async function openDev(...folders: string[]): Promise<Dev> {
  await using started = new AsyncDisposableStack();
  const root = join(import.meta.dirname, '..');
  const cacheDir = await mkdtemp(join(tmpdir(), 'glovebox-dev-'));
  started.defer(() => rm(cacheDir, { recursive: true, force: true, maxRetries: 5 }));
  const server = await createServer({
    root,
    cacheDir,
    logLevel: 'error',
    plugins: [emptyPage],
    // Packages come as they are. Finding and packing them first would load a page again in the middle of a test.
    optimizeDeps: { noDiscovery: true },
    // Other people's changes to the files must not touch a test that is running.
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [root, ...folders] } },
  });
  started.defer(() => server.close());
  await server.listen();
  const { port } = server.httpServer!.address() as AddressInfo;
  // The system may hand out a port that Chrome keeps websites away from.
  const browser = await chromium.launch({ channel: 'chrome', args: [`--explicitly-allowed-ports=${port}`] });
  started.defer(() => browser.close());

  const visit = async (problems: string[] = []) => {
    const page = await browser.newPage({ locale: 'en-US' });
    page.on('pageerror', (error) => problems.push(String(error)));
    page.on('console', (message) => void (message.type() === 'error' && problems.push(message.text())));
    await page.goto(`http://127.0.0.1:${port}/`);
    return page;
  };
  const running = started.move();
  return { browser, visit, [Symbol.asyncDispose]: () => running.disposeAsync() };
}

/**
 * A module inside the page, to call it there:
 * `const open = await load<typeof import('../src/web/scan/open.ts')>(page, 'src/web/scan/open.ts')`
 * `await open.evaluate(({ openFile }) => …)`
 * Until the first `await` of such a call Chrome lets `eval` pass, whatever the policy says.
 */
export const load = <Module>(page: Page, path: string) => page.evaluateHandle((path): Promise<Module> => import(path), `/${path}`);

type Scenario = (name: string, run: (page: Page) => Promise<void>) => void;

/** Tests on empty pages. Each has a page of its own, and also fails if that reports an error. */
export function inDev(about: string, tests: (scenario: Scenario) => void): void {
  describe(about, { concurrency: Math.max(2, Math.floor(availableParallelism() / 2)) }, () => {
    let dev: Dev | null = null;

    before(async () => {
      dev = await openDev().catch((error: unknown) => {
        if (process.env.CI || !String(error).includes('is not found')) throw error;
        return null;
      });
    });
    after(() => dev?.[Symbol.asyncDispose]());

    tests((name, run) =>
      void test(name, { timeout: 120_000 }, async (context) => {
        if (!dev) return context.skip('Google Chrome is not installed');
        const problems: string[] = [];
        const page = await dev.visit(problems);
        try {
          await run(page);
        } catch (error) {
          throw new Error(`The page reported: ${problems.join('\n') || 'nothing'}`, { cause: error });
        } finally {
          await page.close();
        }
        assert.deepEqual(problems, []);
      }),
    );
  });
}
