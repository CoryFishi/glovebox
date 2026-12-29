// Makes the 3D cars in public/cars: node tools/cars/bake.mjs [body-suv inside-suv-six …]
// They are kept in the repository, so this only has to run after a change in tools/cars.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const root = resolve(import.meta.dirname, '../..');
const cache = join(root, 'node_modules/.cache/cars');
const COMMIT = '4318a5ba13409c5a5f23bef3261d5886ae7181c9';

/**
 * Caruspex measures the bed of a pickup for a look from far away. Close up its
 * paint showed waves, so here the points stand closer, and the lip over the
 * wheel runs into the side without an edge, like the lips in body/surface.ts.
 */
const finer = {
  name: 'finer-bed',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/parts/bodywork.ts')) return;
    for (const [from, to] of [
      ['0.046 : 0.0305', '0.046 : 0.0055'], ['0.042 : 0.027', '0.042 : 0.0045'], ['0.048 : 0.034', '0.048 : 0.014'],
      ['d < 0.036 ? 1 - 0.14 * (d / 0.036) : 0.86 * Math.exp(-(((d - 0.036) / 0.055) ** 2))', 'd < 0.04 ? smax(1 - 0.18 * (d / 0.032), 0.82 * Math.exp(-((Math.max(0, d - 0.032) / 0.06) ** 2)), 0.03) : 0.82 * Math.exp(-(((d - 0.032) / 0.06) ** 2))'],
      ['lip * Math.min(0.024, inset + 0.012)', 'lip * -smax(-0.024, -inset - 0.012, 0.012)'],
    ]) {
      if (!code.includes(from)) throw new Error(`Caruspex has changed: ${from} is gone`);
      code = code.replace(from, to);
    }
    return { code, map: null };
  },
};

if (isMainThread) await main();
else {
  const { make } = await import(pathToFileURL(workerData.job).href);
  parentPort.on('message', (name) => parentPort.postMessage(make(name, workerData.folder)));
  parentPort.postMessage(null);
}

/** The project the parts are built with, at a fixed state. CARUSPEX can name a copy that is already here. */
function caruspex() {
  if (process.env.CARUSPEX) return resolve(process.env.CARUSPEX);
  const folder = join(cache, `caruspex-${COMMIT.slice(0, 12)}`);
  if (!existsSync(join(folder, 'app/src'))) {
    mkdirSync(folder, { recursive: true });
    const git = (...args) => execFileSync('git', ['-C', folder, ...args], { stdio: 'inherit' });
    git('init', '--quiet');
    git('fetch', '--quiet', '--depth', '1', 'https://github.com/SenseiIssei/Caruspex.git', COMMIT);
    git('checkout', '--quiet', 'FETCH_HEAD');
  }
  return folder;
}

async function main() {
  const { build } = await import('vite');
  const source = join(caruspex(), 'app/src');
  const out = join(cache, `job-${process.pid}`);
  await build({
    configFile: false,
    root,
    logLevel: 'error',
    plugins: [finer],
    resolve: { alias: { '@caruspex': source } },
    ssr: { external: ['three', 'meshoptimizer'], noExternal: true },
    build: { ssr: join(import.meta.dirname, 'job.ts'), outDir: out, emptyOutDir: true, minify: false, target: 'node22', rolldownOptions: { external: [/^node:/, /^three($|\/)/, 'meshoptimizer'], output: { entryFileNames: 'job.mjs', format: 'es' } } },
  });
  const { all } = await import(pathToFileURL(join(out, 'job.mjs')).href);
  const wanted = process.argv.slice(2);
  const jobs = all().filter((name) => wanted.length === 0 || wanted.some((part) => name.includes(part)));
  const folder = process.env.CARS_OUT ? resolve(process.env.CARS_OUT) : join(root, 'public/cars');
  const count = Math.min(jobs.length, Math.max(1, availableParallelism() - 4), Number(process.env.CARS_JOBS ?? 8));
  await Promise.all(
    Array.from({ length: count }, () => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { job: join(out, 'job.mjs'), folder } });
      worker.on('error', fail);
      worker.on('message', (said) => {
        if (said) console.log(said);
        const next = jobs.shift();
        if (next) worker.postMessage(next);
        else void worker.terminate().then(done);
      });
    })),
  );
}
