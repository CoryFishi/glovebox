// Makes pretend papers with the truth about each: node tools/papers/make.ts <folder with papers> <target folder> [names…]
// It needs Chrome, and Python with numpy, scipy and Pillow. The same papers come out every time. What lies around them
// in the photos is fetched once, into the folder THINGS or into `.things` next to the target folder.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, constants, setPriority } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import type { Piece } from '../../src/core/records.ts';
import type { PretendPaper, Shot } from './kit.ts';
import { BASE } from './look.css.ts';
import { piecesOn } from './pieces.ts';
import { bringThings } from './things.ts';

const [from, to, ...names] = process.argv.slice(2);
if (!from || !to) throw new Error('Say which papers and where to: node tools/papers/make.ts tools/papers/dev <target folder> [names…]');

const ABOUT = { today: '2026-12-27', units: 'us', currency: 'USD' };
/** Pixels on the longest side of a page, enough for a photo of 12 megapixels. */
const LONGEST = 3600;
const PER_INCH = 96;
const target = resolve(to);
const making = join(dirname(target), `.making-${basename(target)}`);
const things = resolve(process.env.THINGS ?? join(dirname(target), '.things'));

// Whoever works on this computer comes first.
setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
const papers = (await papersIn(resolve(from))).filter(({ name }) => names.length === 0 || names.includes(name));
const twice = papers.find(({ name }, index) => papers.findIndex((other) => other.name === name) !== index);
if (twice) throw new Error(`Two papers are called ${twice.name}`);

mkdirSync(making, { recursive: true });
mkdirSync(target, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
await bringThings(browser, things);
const waiting = [...papers];
const jobs: object[] = [];
await Promise.all(
  Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
    for (let paper = waiting.shift(); paper; paper = waiting.shift()) jobs.push(...(await print(browser, paper)));
  }),
);
await browser.close();

await photograph(jobs);
for (const { name } of papers) moveIn(name);
console.log(`${papers.length} papers in ${target}`);

async function papersIn(folder: string): Promise<PretendPaper[]> {
  const files = readdirSync(folder).filter((file) => file.endsWith('.ts'));
  const all = await Promise.all(files.map((file) => import(pathToFileURL(join(folder, file)).href) as Promise<{ papers?: PretendPaper[] }>));
  return all.flatMap(({ papers = [] }) => papers);
}

/** Everything but the photos. Gives back what the photos are made from. */
async function print(browser: Browser, paper: PretendPaper): Promise<object[]> {
  const folder = join(making, paper.name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  const [width, height] = paper.size;
  const page = await browser.newPage({ viewport: { width: Math.round(width * PER_INCH), height: Math.round((height ?? 8) * PER_INCH) } });
  const fixed = height ? `height: ${height}in;` : '';
  const sections = paper.pages.map((html) => `<section class="page" style="width: ${width}in; ${fixed}">${html}</section>`).join('');
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>${BASE}${paper.css}</style><body>${sections}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  const { pieces, heights, cut } = await page.evaluate(piecesOn);
  if (cut.length > 0) console.warn(`${paper.name}: doesn’t fit on its page: ${cut.join(' | ')}`);

  const long = height ?? Math.max(...heights) / PER_INCH;
  await page.pdf({ path: join(folder, 'paper.pdf'), width: `${width}in`, height: `${long + 0.01}in`, printBackground: true });
  await page.close();
  withoutDates(join(folder, 'paper.pdf'));

  const sharp = LONGEST / (Math.max(width, long) * PER_INCH);
  const picture = await browser.newPage({ viewport: { width: Math.ceil(width * PER_INCH), height: Math.ceil(long * PER_INCH) }, deviceScaleFactor: sharp });
  await picture.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>${BASE}${paper.css}</style><body>${sections}</body></html>`);
  await picture.evaluate(() => document.fonts.ready);
  const each = await picture.locator('.page').all();
  for (const [index, section] of each.entries()) await section.screenshot({ path: join(folder, `page-${index}.png`) });
  await picture.close();

  save(folder, 'pieces.json', pieces satisfies Piece[]);
  const unreadable = (['good', 'usual', 'bad'] as const).filter((kind) => paper.shots?.[kind]?.unreadable).map((kind) => `photo-${kind}`);
  save(folder, 'truth.json', { about: ABOUT, ...paper.truth, ...(unreadable.length > 0 && { unreadable }) });
  return [...scanOf(paper, folder, [width, long]), ...shotsOf(paper, folder, [width, long])];
}

/** The day on which a PDF was made would make it a different file every time. */
function withoutDates(path: string): void {
  const text = readFileSync(path, 'latin1').replace(/(\/(?:Creation|Mod)Date \(D:)\d{14}/g, '$120260101000000');
  writeFileSync(path, text, 'latin1');
}

function scanOf(paper: PretendPaper, folder: string, size: [number, number]): object[] {
  if (!paper.scanned) return [];
  const pages = paper.pages.map((_, index) => join(folder, `page-${index}.png`));
  return [{ kind: 'scan', seed: `${paper.name} scan`, pages, pdf: join(folder, 'paper.pdf'), pieces: join(folder, 'pieces.json'), size, sheet: paper.sheet ?? {} }];
}

function shotsOf(paper: PretendPaper, folder: string, size: [number, number]): object[] {
  return (paper.photos ?? (['good', 'usual', 'bad'] as const)).flatMap((kind) => {
    const { parts, ...shot }: Shot = paper.shots?.[kind] ?? {};
    const sections = parts ? [[0, 0.57], [0.43, 1]] : [[0, 1]];
    const all = paper.pages.flatMap((_, page) => sections.map((section) => ({ page, section })));
    return all.map(({ page, section }, index) => ({
      page: join(folder, `page-${page}.png`),
      photo: join(folder, `photo-${kind}${all.length > 1 ? `-${index}` : ''}`),
      seed: `${paper.name} ${kind} ${index}`,
      kind, size, sheet: paper.sheet ?? {}, shot, section, things,
    }));
  });
}

async function photograph(jobs: object[]): Promise<void> {
  if (jobs.length === 0) return;
  const list = join(making, 'jobs.json');
  writeFileSync(list, JSON.stringify(jobs));
  const python = process.env.PYTHON ?? 'python';
  execFileSync(python, ['-I', '-c', 'import numpy, scipy, PIL']);
  await new Promise<void>((done, failed) => {
    const run = spawn(python, ['-I', '-X', 'utf8', join(import.meta.dirname, 'photo.py'), list], { stdio: 'inherit' });
    run.on('error', failed);
    run.on('exit', (code) => (code === 0 ? done() : failed(new Error(`photo.py stopped with ${code}`))));
  });
}

/** A folder only gets its final name once everything is in it, because others may already be reading them. */
function moveIn(name: string): void {
  const [ready, place] = [join(making, name), join(target, name)];
  if (existsSync(place)) keepReadings(place, ready);
  if (existsSync(place)) rmSync(place, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  renameSync(ready, place);
}

/** What our own code has read in a file that didn't change is still right. Reading it again takes long. */
function keepReadings(before: string, now: string): void {
  const same = (file: string) => existsSync(join(before, file)) && existsSync(join(now, file)) && readFileSync(join(before, file)).equals(readFileSync(join(now, file)));
  for (const reading of readdirSync(before).filter((file) => file.endsWith('.read.json'))) {
    const read = reading.replace('.read.json', '');
    if ([read, `${read}.jpg`, `${read}.pdf`].some(same)) copyFileSync(join(before, reading), join(now, reading));
  }
}

function save(folder: string, file: string, content: object): void {
  writeFileSync(join(folder, file), `${JSON.stringify(content, null, 1)}\n`);
}
