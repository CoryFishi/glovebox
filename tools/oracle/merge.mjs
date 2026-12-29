/**
 * Makes one file for each module out of what the tests have recorded, with every answer once and at most so many for each
 * function: node tools/oracle/merge.mjs <folder>
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const MOST = 600;
const MOST_BYTES = 12_000_000;

if (isMainThread) {
  const root = process.argv[2];
  const modules = new Map();
  for (const file of readdirSync(root, { recursive: true })) {
    const [, name] = /^(.*)\.\d+\.jsonl$/.exec(file) ?? [];
    if (name) modules.set(name, [...(modules.get(name) ?? []), join(root, file)]);
  }
  const waiting = [...modules].sort(([, a], [, b]) => b.length - a.length);
  const next = () => {
    const one = waiting.pop();
    if (!one) return;
    new Worker(new URL(import.meta.url), { workerData: { out: join(root, `${one[0]}.jsonl`), files: one[1] } }).on('exit', next).on('error', (error) => { throw error; });
  };
  for (let at = 0; at < Math.min(8, availableParallelism()); at += 1) next();
} else {
  const { out, files } = workerData;
  const by = new Map();
  // One line of each file in turn, so that every test has a say.
  const all = files.map((file) => readFileSync(file, 'utf8').split('\n').filter(Boolean));
  for (let row = 0; all.some((lines) => row < lines.length); row += 1) {
    for (const lines of all) {
      const line = lines[row];
      if (!line) continue;
      const [, name] = /^\{"f":"(\w+)"/.exec(line);
      let kept = by.get(name);
      if (!kept) by.set(name, (kept = { lines: new Map(), size: 0 }));
      const about = line.slice(line.indexOf('"a":'));
      if (kept.lines.size >= MOST || kept.size > MOST_BYTES || kept.lines.has(about)) continue;
      kept.lines.set(about, line);
      kept.size += line.length;
    }
  }
  writeFileSync(out, [...by.values()].flatMap(({ lines }) => [...lines.values()]).join('\n') + '\n');
  for (const file of files) rmSync(file);
  parentPort.postMessage('done');
}
