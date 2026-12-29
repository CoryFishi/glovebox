// Run from the checkout after cargo build --release -p glovebox-connector.
// GLOVEBOX_MCP can name a different native build. All data comes from the demo and pretend receipts.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { demoRecords } from '../../src/core/demo.ts';
import { unzip } from '../../src/core/zip.ts';
import { newFolder, paperOf, putIn, removeFolder, save, savePaper, keyOf } from '../../test/mcp-client.ts';
import { xlsx } from '../../test/help.ts';

const program = process.env.GLOVEBOX_MCP ?? resolve('target/release/glovebox-mcp' + (process.platform === 'win32' ? '.exe' : ''));
// The last revision of the TypeScript connector. It imports ../core and ../../package.json.
// In a shallow checkout, GLOVEBOX_MCP_SOURCE can point to the old src/mcp directory instead.
const reference = 'fbeb8697f912473a979650ee273ea09bf207785f:src/mcp';
const source = process.env.GLOVEBOX_MCP_SOURCE || undefined;
let grayOfPng;
const demo = await demoRecords(new Date('2026-12-27T12:00:00'));
const loose = paperOf(demo.find(r => r.kind === 'car' && r.name.includes('Torrent')).id, { name: 'manual.txt' });
const roots = await Promise.all([newFolder(), newFolder()]);
const failures = [];
let id = 0;
let pictures = 0;
let pixels = 0;
let changed = 0;
let maxDelta = 0;
const exercised = new Set();

function start(command, args) {
  const child = spawn(command, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  const closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const send = line => child.stdin.write(line + '\n');
  return {
    send,
    async answer(line) {
      send(line);
      const timer = setTimeout(() => child.kill(), 30000);
      try {
        const { value, done } = await lines.next();
        assert(!done, command + ' stopped before answering ' + line.slice(0, 160));
        const reply = JSON.parse(value);
        assert.equal(reply.id, id);
        return reply;
      } finally {
        clearTimeout(timer);
      }
    },
    async stop() {
      child.stdin.end();
      const [code] = await closed;
      assert.equal(code, 0);
    },
  };
}

// Compare real timestamps by shape. Keep demo keys unchanged and give each new key a
// stable name wherever it appears again, including in paths and links between entries.
const keyPattern = /\d{8}T\d{6}Z-[a-z-]+/g;
const known = new Set([...demo, loose].map(keyOf).concat('20261201T000000Z-note'));
const names = roots.map(() => new Map());
function normal(value, side) {
  if (typeof value === 'string') {
    return value.replaceAll(roots[side], '<root>')
      .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/g, '<instant>')
      .replace(keyPattern, key => {
        if (known.has(key)) return key;
        const map = names[side];
        if (!map.has(key)) map.set(key, '<' + map.size + '>' + key.slice(16));
        return map.get(key);
      });
  }
  if (Array.isArray(value)) return value.map(x => normal(x, side));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [normal(k, side), normal(v, side)]));
  return value;
}

function difference(a, b, where = '') {
  if (isDeepStrictEqual(a, b)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = difference(a[k], b[k], where + '.' + k);
      if (d) return d;
    }
  }
  const left = JSON.stringify(a) ?? 'missing', right = JSON.stringify(b) ?? 'missing';
  let at = 0;
  while (at < left.length && left[at] === right[at]) at++;
  const excerpt = s => s.slice(Math.max(0, at - 50), at + 125);
  return where + '\n  TS   ' + excerpt(left) + '\n  Rust ' + excerpt(right);
}

function compare(label, pair) {
  const d = difference(...pair.map(normal));
  if (d) failures.push(label + ' ' + d);
}

// The encoders needn't choose the same DEFLATE blocks. For a JPEG, two independent
// decoders can round brightness differently before it is reduced to 16 shades.
function images(pair, file) {
  const [a, b] = pair.map(reply => reply.result?.content?.find(item => item.type === 'image'));
  if (!a || !b) return;
  pictures++;
  if (a.mimeType !== 'image/png' || b.mimeType !== 'image/png') return;
  if (a.data === b.data && !/\.(jpg|pdf)$/.test(file)) return;
  const [x, y] = [a, b].map(im => grayOfPng(Buffer.from(im.data, 'base64')));
  if (!x || !y || x.width !== y.width || x.height !== y.height) return;
  const jpeg = /\.(jpg|pdf)$/.test(file);
  let delta = 0;
  for (let i = 0; i < x.pixels.length; i++) {
    const diff = Math.abs(x.pixels[i] - y.pixels[i]);
    if (jpeg && diff) changed++;
    delta = Math.max(delta, diff);
  }
  if (jpeg) {
    pixels += x.pixels.length;
    maxDelta = Math.max(maxDelta, delta);
  }
  if (delta > (jpeg ? 17 : 0)) failures.push(file + ' maximum pixel difference ' + delta);
  delete a.data;
  delete b.data;
}

async function files(root) {
  const result = {};
  for (const item of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const path = join(item.parentPath, item.name);
    const bytes = await readFile(path);
    let content = bytes.toString('base64');
    if (path.endsWith('.json')) {
      try { content = JSON.parse(bytes); } catch { /* Compare a damaged record byte for byte. */ }
    }
    result[relative(root, path)] = content;
  }
  return result;
}

function word(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(kind, data = Buffer.alloc(0)) {
  const block = Buffer.concat([Buffer.from(kind), data]);
  return Buffer.concat([word(data.length), block, word(crc32(block))]);
}
// Wider than the client's limit. Exercise every filter, a split stream and a partial last byte.
function png(color, depth, interlace = 0) {
  const width = 2011, height = 19;
  const header = Buffer.concat([word(width), word(height), Buffer.from([depth, color, 0, 0, interlace])]);
  const row = 1 + Math.ceil(width * depth * [1, 0, 3, 1, 2, 0, 4][color] / 8);
  const bytes = Buffer.alloc(row * height);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % row ? i * 31 + (i >> 5) : (i / row) % 5;
  const palette = Buffer.alloc(3 * 2 ** Math.min(8, depth));
  for (let i = 0; i < palette.length; i++) palette[i] = i * 41;
  const z = deflateSync(bytes);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    ...(color === 3 ? [chunk('PLTE', palette)] : []),
    chunk('IDAT', z.subarray(0, 9)), chunk('IDAT', z.subarray(9)), chunk('IEND')]);
}
async function receipts() {
  const jpg = await readFile('test/papers/quick-lube-torrent.jpg');
  const other = await readFile('test/papers/parts-store.jpg');
  const inbox = {
    'receipt.jpg': jpg, 'parts.jpg': other, 'locked.pdf': await readFile('test/papers/locked.pdf'),
    'scan.pdf': Buffer.concat([Buffer.from('%PDF-1.4\nstream\r\n'), jpg, Buffer.from('\nendstream\nstream\n'), other, Buffer.from('\nendstream\n%%EOF')]),
    'log.xlsx': xlsx({ Log: '<row><c t="inlineStr"><is><t>Air filter</t></is></c><c><v>17</v></c></row>' }),
    'log.csv': 'Date,Job\n2026-12-13,New tires\n', 'warranty.txt': 'Test garage. Keep until 2031.',
    'history.txt': 'Car 1FAKE234567890123\n' + 'Oil change at the pretend garage.\n'.repeat(800),
    'short.jpg': jpg.subarray(0, 14), 'short.png': png(2, 8).subarray(0, 40),
    'passes.png': png(0, 1, 1), 'damaged.xlsx': Buffer.from('PK\x03\x04broken'), 'bad.pdf': '%PDF-1.7\n',
  };
  for (const color of [0, 2, 3, 4, 6]) {
    for (const depth of color === 0 ? [1, 2, 4, 8, 16] : color === 3 ? [1, 2, 4, 8] : [8, 16]) {
      inbox['print-' + color + '-' + depth + '.png'] = png(color, depth);
    }
  }
  for (const tag of ['VP8X', 'VP8L', 'VP8 ']) {
    const webp = Buffer.alloc(40);
    webp.write('RIFF');
    webp.writeUInt32LE(32, 4);
    webp.write('WEBP' + tag, 8);
    if (tag === 'VP8 ') {
      webp.writeUInt16LE(1, 26);
      webp.writeUInt16LE(1, 28);
    }
    inbox[tag.trim() + '.webp'] = webp;
  }
  return inbox;
}

async function exercise(servers, inbox) {
  const ask = async (method, params) => {
    id++;
    const pair = await Promise.all(servers.map((server, side) => server.answer(JSON.stringify({
      jsonrpc: '2.0', id, method, params: typeof params === 'function' ? params(side) : params,
    }))));
    const info = typeof params === 'function' ? params(0) : params;
    if (info?.name === 'get_papers') images(pair, info.arguments?.paper ?? '');
    compare(id + ' ' + method + ' ' + (JSON.stringify(info) ?? '').slice(0, 135), pair);
    return pair;
  };
  const call = async (name, input = {}) => {
    const pair = await ask('tools/call', side => ({ name, arguments: typeof input === 'function' ? input(side) : input }));
    if (pair.every(r => r.result && !r.result.isError)) exercised.add(name);
    return pair.map(r => /^Key: (\S+)/m.exec(r.result?.content?.[0]?.text)?.[1] ?? 'missing');
  };
  for (const protocolVersion of ['1990-01-01', '2024-10-07', '2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']) {
    await ask('initialize', { protocolVersion, capabilities: {}, clientInfo: { name: 'oracle', version: '1' } });
  }
  for (const s of servers) {
    for (const line of ['{', 'null', '[]', '{"jsonrpc":"1.0","id":1,"method":"ping"}',
      '{"jsonrpc":"2.0","id":13,"method":"ping","extra":true}', '{"jsonrpc":"2.0","id":14,"method":"ping","params":{"_meta":42}}',
      '{"jsonrpc":"2.0","method":"notifications/initialized"}', '{"jsonrpc":"2.0","method":"unheard"}',
      '{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":99999}}']) s.send(line);
  }
  await ask('ping');
  await ask('unheard');
  await ask('tools/call');
  await ask('tools/call', { name: 3, arguments: [] });
  await ask('tools/call', { name: 'list_cars', task: {} });
  await ask('tools/call', { name: 'list_cars', task: { ttl: 'bad' } });
  await ask('initialize', { protocolVersion: 'x', capabilities: { roots: 4 }, clientInfo: { name: 'test', title: 2 } });
  await call('unheard');
  await ask('prompts/get', { name: 'unheard' });
  await ask('prompts/list', { cursor: 3 });
  const [{ result: { prompts } }] = await ask('prompts/list');
  for (const { name } of prompts) {
    for (const args of [{}, { car: 'Torrent' }, { car: '  ', extra: 'unknown' }, { car: 42 }]) {
      await ask('prompts/get', { name, arguments: args });
    }
  }
  const [{ result: { tools } }] = await ask('tools/list');
  for (const { name, inputSchema: schema } of tools) {
    await call(name);
    await call(name, { car: '20', surprise: true });
    await call(name, Object.fromEntries(Object.keys(schema.properties).map(k => [k, null])));
    await call(name, Object.fromEntries(Object.entries(schema.properties).map(([key, rule]) => {
      if (rule.type === 'array') return [key, [{}, 42]];
      if (rule.type === 'object') return [key, { currency: false, amount: '1.00' }];
      if (rule.type === 'integer' || rule.type === 'number') return [key, -1.5];
      return [key, rule.maxLength ? '🚗'.repeat(Math.floor(rule.maxLength / 2) + 1) : 'odd'];
    })));
    if (name === 'list_cars') await ask('tools/call', { name, arguments: false });
  }
  const car = 'torrent', on = '2026-12-26';
  await call('get_car', { car: 'Torr' });
  await call('get_car', { car: 'Missing car' });
  await call('get_car', { car: 'civic' });
  await call('get_log', { car, search: 'air filter', limit: 2 });
  await call('get_log', { car, kind: 'problem', since: '2026' });
  await call('get_log', { car, limit: 1.5 });
  await call('get_log', { car, limit: 1e20 });
  await call('get_log', { car, limit: 0 });
  await call('get_log', { car, limit: 201 });
  await call('get_log', { car, limit: 0.1 });
  await call('get_log', { car, search: '🚗'.repeat(201) });
  await call('get_care_plan', { car });
  await call('get_care_plan', { car: 'civic', job: 'oil' });
  await call('get_check_up', { car, include_raw: true });
  await call('get_check_up', { car, number: 9 });
  await call('compare_check_ups', { car, older: 4, newer: 1 });
  await call('compare_check_ups', { car, older: 1, newer: 1 });
  await call('find_symptoms', { car, words: 'Squeals when braking' });
  await call('find_symptoms', { car: 'civic', words: 'battery light' });
  await call('find_symptoms', { car, words: 'nothing like this' });
  await call('get_parts', { car });
  await call('get_parts', { car, part: 'oil filter' });
  await call('get_parts', { car: 'civic', part: 'brake pads' });
  await call('log_work', { car, on: 'yesterday', cost: { amount: -1, currency: 'usd' }, jobs: ['no'], places: [null] });
  await call('log_work', { car, on: '2026-02-31', title: 'Rotate' });
  await call('log_work', { car, on, km: 1, miles: 56 });
  await call('rule_out', { causes: Array(21).fill(false) });
  await call('rule_out', { causes: [false, ''] });
  await call('add_note', { car, text: '\uFEFF  ' });
  await call('log_fuel', { car, full: false, gallons: 0, liters: -1 });
  await call('log_mileage', { car, on, miles: 10 });
  await call('log_mileage', { car: 'civic', on, miles: 3650, owner_confirmed: true });
  await call('log_fuel', { car, on, full: true, gallons: 10.5, cost: { amount: 34.55, currency: 'USD' } });
  await call('log_service_message', { car: 'civic', on, shows: ['B', '1'] });
  await call('log_service_message', { car, shows: ['Check engine light'] });
  await call('describe_car', { car, use: 'hard' });
  await call('plan_job', { car, job: 'oil', decision: 'own_interval', every_miles: 5000 });
  await call('plan_job', { car, job: 'oil', decision: 'not_needed' });
  await call('undo', { key: 'plan' });
  await call('describe_car', { car, engine: 'unknown' });
  await call('describe_car', { car, on_the_road_since: '2007-12' });
  await call('add_to_shopping_list', { car, part: 'engine oil', job: 'oil' });
  await call('add_to_shopping_list', { car, part: 'Engine oil' });
  await call('add_to_do', { car, text: 'Clean windows', due_on: '2031' });
  await call('finish_to_do', { car, to_do: 'windows', on });
  const problem = await call('log_problem', { car, text: 'Squeals when braking', symptom: 'brake-squeal', since: '2026-12-13' });
  await call('rule_out', { car, problem: 'squeals', causes: ['pads'] });
  await call('rule_out', { car, problem: 'squeals', causes: ['Worn front brake pads'] });
  await call('close_problem', i => ({ car, problem: problem[i], how: 'went_away', on }));
  await call('undo', i => ({ key: problem[i] }));
  const hose = { car, on, title: 'Intake hose put back on', places: ['intake-hose'], done_by: 'owner', fixes: ['hisses'] };
  const work = await call('log_work', hose);
  await call('log_work', hose);
  await call('delete_entry', i => ({ car, key: work[i] }));
  await call('undo', i => ({ key: work[i] }));
  const note = await call('add_note', { car, text: '   Remember 1FAKE234567890123 at the test garage.  ', extra: 3 });
  await call('change_entry', i => ({ car, key: note[i], text: 'New note' }));
  await call('undo', i => ({ key: note[i] }));
  await call('get_papers', { car });
  for (const paper of Object.keys(inbox)) await call('get_papers', { car, paper });
  for (const paper of ['scan.pdf', 'history.txt', 'receipt.jpg', 'gone.txt']) await call('get_papers', { car, paper, page: 2 });
  await call('get_papers', { paper: keyOf(loose) });
  await call('change_paper', { paper: keyOf(loose), kept: true });
  await call('change_paper', { paper: 'warranty.txt', car, kept: true });
  await call('log_work', { car, on: '2026-12-13', title: 'New tires', papers: ['log.csv'] });
  await call('change_paper', { paper: keyOf(loose), car: 'civic' });
  await call('get_papers', { car: 'civic', paper: 'manual.txt' });
  await call('undo', { key: keyOf(loose) });
  await call('delete_entry', { car, key: 'history.txt' });
  await call('undo', { key: 'history.txt' });
  await call('get_papers', { car });
  await call('get_log', { car });
  for (const root of roots) await writeFile(join(root, loose.car, '20261201T000000Z-note.json'), '{broken');
  await call('list_cars');
  await call('get_car', { car });
  if (pictures < 22 || !pixels) failures.push('Missing picture coverage');
  for (const { name } of tools) if (!exercised.has(name)) failures.push('No successful call to ' + name);
}

const directory = source ?? await mkdtemp(resolve('src/connector-oracle-'));
try {
  if (!source) {
    const archive = execFileSync('git', ['archive', '--format=zip', reference], { windowsHide: true });
    for (const [file, bytes] of await unzip(archive)) {
      assert.match(file, /^[a-z.-]+\.ts$/);
      await writeFile(join(directory, file), bytes, { flag: 'wx' });
    }
  }
  ({ grayOfPng } = await import(pathToFileURL(join(directory, 'gray.ts'))));
  const inbox = await receipts();
  for (const root of roots) {
    await save(root, demo);
    await savePaper(root, loose);
    let second = 0;
    for (const [name, bytes] of Object.entries(inbox)) {
      const date = new Date(Date.UTC(2035, 0, 1, 0, 0, ++second));
      await utimes(await putIn(root, name, bytes), date, date);
    }
  }
  const servers = [start(process.execPath, [join(directory, 'server.ts'), roots[0]]), start(program, [roots[1]])];
  try {
    await exercise(servers, inbox);
  } finally {
    await Promise.all(servers.map(s => s.stop()));
  }
  const contents = await Promise.all(roots.map(files));
  compare('Files', contents);
  console.log({ answers: id, tools: exercised.size, files: contents.map(x => Object.keys(x).length), pictures, jpegPixels: pixels, changed, maxDelta, differences: failures.length });
  for (const failure of failures) console.error(failure);
  if (failures.length) process.exitCode = 1;
} finally {
  if (!source) await rm(directory, { recursive: true, force: true });
  await Promise.all(roots.map(removeFolder));
}
