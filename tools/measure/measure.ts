import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { demoRecords } from '../../src/core/demo.ts';
import { filePath, INBOX, newCar } from '../../src/core/records.ts';

/**
 * Measures a finished app the way its owner meets it: how large the installer is, how soon the window can be used, what
 * it takes of the memory, how soon the connector answers and how long a receipt takes. For Windows.
 *
 *   node tools/measure/measure.ts --app <Glovebox.exe> --installer <Setup.exe> --connector '["node","glovebox-mcp.mjs"]'
 */

const { values: given } = parseArgs({ options: { app: { type: 'string' }, installer: { type: 'string' }, connector: { type: 'string' }, runs: { type: 'string', default: '5' }, 'no-receipts': { type: 'boolean' } } });
const runs = Number(given.runs);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const middle = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]!;

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
}

/** Megabytes that a program and all it has started keep for themselves. */
function memoryOf(pid: number): number {
  const script = `$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId; $ids = @(${pid}); do { $n = $ids.Count; $ids = @($ids + ($all | Where-Object { $ids -contains $_.ParentProcessId } | ForEach-Object { $_.ProcessId }) | Select-Object -Unique) } while ($ids.Count -gt $n); $sum = 0; Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids -contains $_.IDProcess } | ForEach-Object { $sum += $_.WorkingSetPrivate }; $sum`;
  return Math.round(Number(execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()) / 1048576);
}

const stop = async (program: ChildProcess) => {
  execFileSync('taskkill', ['/pid', String(program.pid), '/t', '/f'], { stdio: 'ignore' });
  await wait(700);
};

async function start(app: string, data: string) {
  const port = await freePort();
  const begun = performance.now();
  const program = spawn(app, [`--user-data-dir=${data}`, `--remote-debugging-port=${port}`], {
    env: { ...process.env, GLOVEBOX_DATA: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` },
    stdio: 'ignore',
  });
  while (!(await fetch(`http://127.0.0.1:${port}/json/version`).then(() => true, () => false))) await wait(10);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  let page = browser.contexts()[0]?.pages()[0];
  while (!page) {
    await wait(10);
    page = browser.contexts()[0]?.pages()[0];
  }
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  return { program, browser, page, took: performance.now() - begun };
}

if (given.installer) console.log(`installer: ${((await stat(given.installer)).size / 1e6).toFixed(1)} MB`);

if (given.app) {
  const app = resolve(given.app);
  const data = await mkdtemp(join(tmpdir(), 'glovebox-measure-'));
  const records = await demoRecords(new Date());
  for (const record of records) {
    const [folder, file] = filePath(record);
    await mkdir(join(data, 'Cars', folder), { recursive: true });
    await writeFile(join(data, 'Cars', folder, file), JSON.stringify(record));
  }
  const times: number[] = [];
  const memory: number[] = [];
  for (let run = 0; run <= runs; run += 1) {
    const { program, browser, took } = await start(app, data);
    // The first one fills the caches.
    if (run > 0) {
      times.push(took);
      if (run <= 3) {
        await wait(15_000);
        memory.push(memoryOf(program.pid!));
      }
    }
    await browser.close().catch(() => {});
    await stop(program);
  }
  console.log(`window can be used: ${Math.round(middle(times))} ms (${times.map(Math.round).join(', ')})`);
  console.log(`memory at rest: ${middle(memory)} MB (${memory.join(', ')})`);
  await rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

  for (const receipt of given['no-receipts'] ? [] : ['dealer-civic.pdf', 'quick-lube-torrent.jpg']) {
    const all: number[] = [];
    for (let run = 0; run < 3; run += 1) {
      const place = await mkdtemp(join(tmpdir(), 'glovebox-measure-'));
      for (const car of [newCar('2008 Pontiac Torrent', new Date('2026-12-01T12:00:00Z')), newCar('2026 Honda Civic Hybrid', new Date('2026-12-02T12:00:00Z'))]) {
        const [folder, file] = filePath(car);
        await mkdir(join(place, 'Cars', folder), { recursive: true });
        await writeFile(join(place, 'Cars', folder, file), JSON.stringify(car));
      }
      const { program, browser } = await start(app, place);
      await wait(2000);
      const begun = performance.now();
      await mkdir(join(place, 'Cars', INBOX), { recursive: true });
      await copyFile(join(import.meta.dirname, '../../test/papers', receipt), join(place, 'Cars', INBOX, receipt));
      for (;;) {
        const files = await readdir(join(place, 'Cars'), { recursive: true });
        if (files.some((file) => /-paper\.json$/.test(file))) break;
        if (performance.now() - begun > 120_000) throw new Error(`${receipt} was not filed.`);
        await wait(20);
      }
      all.push(performance.now() - begun);
      await browser.close().catch(() => {});
      await stop(program);
      await rm(place, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
    console.log(`${receipt} filed: ${Math.round(middle(all))} ms (${all.map(Math.round).join(', ')})`);
  }
}

if (given.connector) {
  const [command, ...args] = JSON.parse(given.connector) as [string, ...string[]];
  const folder = await mkdtemp(join(tmpdir(), 'glovebox-measure-'));
  for (const record of await demoRecords(new Date())) {
    const [car, file] = filePath(record);
    await mkdir(join(folder, car), { recursive: true });
    await writeFile(join(folder, car, file), JSON.stringify(record));
  }
  const [answers, lists, memory]: number[][] = [[], [], []];
  for (let run = 0; run <= runs; run += 1) {
    const begun = performance.now();
    const program = spawn(command, [...args, folder], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...(process.env.CONNECTOR_AS_NODE && { ELECTRON_RUN_AS_NODE: '1' }) } });
    let text = '';
    program.stdout.on('data', (part: Buffer) => (text += part.toString()));
    const say = (message: object) => program.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
    const answered = async (id: number) => {
      while (!new RegExp(`"id":${id}\\b`).test(text)) await wait(1);
      return performance.now() - begun;
    };
    say({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'measure', version: '1' } } });
    const first = await answered(1);
    say({ method: 'notifications/initialized' });
    say({ id: 2, method: 'tools/call', params: { name: 'list_cars', arguments: {} } });
    const second = await answered(2);
    if (run > 0) {
      answers!.push(first);
      lists!.push(second);
      if (run === 1) memory!.push(memoryOf(program.pid!));
    }
    await stop(program);
  }
  console.log(`connector answers: ${Math.round(middle(answers!))} ms, first question answered: ${Math.round(middle(lists!))} ms, memory: ${memory![0]} MB`);
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
