// Asks the WebAssembly core the recorded questions, through the page's own bridge:
// `node tools/oracle/page.mjs [module, …]`. The oracle in `crates/core` checks the core itself, this one the way there.
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual } from 'node:util';
import { part } from '../../src/core/rust.ts';

const folder = process.env.ORACLE ?? '../../glovebox-oracle';
const core = part(new URL('../../target/page/wasm32-unknown-unknown/page/glovebox_page.wasm', import.meta.url));
await core.load();
const named = process.argv.slice(2);
const modules = named.length ? named : [...new Set(readdirSync(folder, { recursive: true }).flatMap((name) => /^(.+?)(?:\.jsonl|\.constants\.json)$/.exec(name.replaceAll('\\', '/'))?.[1] ?? []))];

function opened(value) {
  if (Array.isArray(value)) return value.map(opened);
  if (typeof value !== 'object' || value === null) return value;
  const [name] = Object.keys(value);
  const inside = value[name];
  if (name === '$undef') return undefined;
  if (name === '$num') return Number(inside);
  if (name === '$date') return new Date(inside ?? NaN);
  if (name === '$bytes') return new Uint8Array(Buffer.from(inside, 'base64'));
  if (name === '$set') return new Set(opened(inside));
  if (name === '$map') return new Map(opened(inside));
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, opened(one)]));
}
const realNow = Date.now;
let bad = 0;
for (const module of modules) {
  const file = `${folder}/${module}.jsonl`, constants = `${folder}/${module}.constants.json`;
  for (const [name, wanted] of existsSync(constants) ? Object.entries(JSON.parse(readFileSync(constants, 'utf8'))) : []) {
    let is;
    try { is = core.constant(module, name); } catch (error) { is = error; }
    if (is instanceof Error && / has no /.test(is.message)) continue;
    const isSame = isDeepStrictEqual(is, opened(wanted));
    if (!isSame) { bad++; console.log(module, name, '\n  is', is instanceof Error ? is.message : JSON.stringify(is)?.slice(0, 300), '\n  not', JSON.stringify(wanted).slice(0, 300)); }
    console.log(`${module}.${name}: ${+isSame} same, ${+!isSame} differ`);
  }
  if (!existsSync(file)) continue;
  const counts = new Map();
  for await (const line of createInterface({ input: createReadStream(file) })) {
    const call = JSON.parse(line);
    const count = counts.get(call.f) ?? { same: 0, differ: 0, missing: 0, time: 0 };
    counts.set(call.f, count);
    if (!Array.isArray(call.a)) continue;
    const given = call.a.map(opened);
    const ask = (tick) => {
      Date.now = () => call.now + tick;
      try { return core.of(module, call.f)(...given); } catch (error) { return error; } finally { Date.now = realNow; }
    };
    const from = performance.now();
    const answer = ask(0);
    count.time += performance.now() - from;
    if (answer instanceof Error && / has no /.test(answer.message)) { count.missing++; continue; }
    const wanted = opened(call.r);
    // The clock can have moved on between the recording and the call.
    if ((answer instanceof Error && call.r?.$throws === answer.message.slice(answer.message.indexOf(': ') + 2)) || isDeepStrictEqual(answer, wanted) || isDeepStrictEqual(ask(1), wanted)) count.same++;
    else if (count.differ++ === 0) console.log(module, call.f, JSON.stringify(call.a).slice(0, 300), '\n  is', answer instanceof Error ? answer.message : JSON.stringify(answer)?.slice(0, 300), '\n  not', JSON.stringify(call.r)?.slice(0, 300));
  }
  for (const [name, { same, differ, missing, time }] of counts) {
    bad += differ;
    if (!missing) console.log(`${module}.${name}: ${same} same, ${differ} differ, ${Math.round((time * 1000) / (same + differ || 1))} µs each`);
  }
}
process.exitCode = bad ? 1 : 0;
