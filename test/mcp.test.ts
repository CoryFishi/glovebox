import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { demoRecords } from '../src/core/demo.ts';
import { filePath } from '../src/core/records.ts';

/** The published one-file server can be tested the same way as the source. */
const server = process.env.GLOVEBOX_MCP ?? 'src/mcp/server.ts';
const node = process.env.GLOVEBOX_NODE ?? process.execPath;

let root = '';
const client = new Client({ name: 'glovebox-test', version: '1.0.0' });

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'glovebox-'));
  for (const record of await demoRecords(new Date('2026-12-27T12:00:00'))) {
    const [folder, file] = filePath(record);
    await mkdir(join(root, folder), { recursive: true });
    await writeFile(join(root, folder, file), JSON.stringify(record));
  }
  await writeFile(join(root, '2008-pontiac-torrent', 'broken.json'), '{"kind":');
  await client.connect(new StdioClientTransport({ command: node, args: [server, root], stderr: 'inherit' }));
});

after(async () => {
  await client.close();
  await rm(root, { recursive: true, force: true });
});

async function call(name: string, input: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: input });
  const [first] = result.content as { type: string; text: string }[];
  return { text: first?.text ?? '', failed: result.isError === true };
}

test('only the note tool can change anything', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(({ name }) => name).sort(), ['add_note', 'compare_check_ups', 'get_car_history', 'get_check_up', 'list_cars']);
  assert.deepEqual(tools.filter(({ annotations }) => !annotations?.readOnlyHint).map(({ name }) => name), ['add_note']);
});

test('lists the cars and mentions unreadable files', async () => {
  const { text } = await call('list_cars');
  assert.match(text, /2008 Pontiac Torrent \(pretend car\): 4 check-ups, .*1 stored code, warning light on/);
  assert.match(text, /2026 Honda Civic Hybrid \(pretend car\): 3 check-ups/);
  assert.match(text, /1 file could not be read/);
});

test('a car is found by part of its name', async () => {
  const { text } = await call('get_car_history', { car: 'Torrent' });
  assert.match(text, /^# 2008 Pontiac Torrent/);
  assert.match(text, /\| 1: Dec 23, 2026 \| 2: Nov 12, 2026 \|/);
  assert.doesNotMatch(text, /1234/);

  const unknown = await call('get_car_history', { car: 'Mustang' });
  assert.equal(unknown.failed, true);
  assert.match(unknown.text, /no car called "Mustang".*2008 Pontiac Torrent/);
  assert.match((await call('get_car_history', { car: '20' })).text, /fits several cars/);
});

test('one check-up, with the raw conversation only when asked for', async () => {
  const pending = await call('get_check_up', { car: 'torrent', number: 2 });
  assert.match(pending.text, /1 pending code/);
  assert.doesNotMatch(pending.text, /> 0100/);
  const raw = await call('get_check_up', { car: 'torrent', include_raw: true });
  assert.match(raw.text, /Raw conversation:\n> ATZ/);
  assert.match(raw.text, /hidden: contains the VIN/);
  assert.equal((await call('get_check_up', { car: 'torrent', number: 9 })).failed, true);
});

test('compares two check-ups in either order', async () => {
  const { text } = await call('compare_check_ups', { car: 'torrent', newer: 1, older: 4 });
  assert.match(text, /Long-term fuel trim, bank 1 went from \+1\.6% on Aug 1, 2026 to \+17\.2%\./);
  assert.equal((await call('compare_check_ups', { car: 'torrent', newer: 4, older: 1 })).text, text);
  assert.equal((await call('compare_check_ups', { car: 'torrent', newer: 1, older: 1 })).failed, true);
});

test('notes are added as new files and show up in the history', async () => {
  const folder = join(root, '2026-honda-civic-hybrid');
  const before = await readdir(folder);
  await Promise.all([call('add_note', { car: 'civic', text: 'Tires rotated.' }), call('add_note', { car: 'civic', text: 'New wipers.' })]);
  const added = (await readdir(folder)).filter((file) => !before.includes(file));
  assert.equal(added.length, 2);
  assert.equal(JSON.parse(await readFile(join(folder, added[0] ?? ''), 'utf8')).by, 'claude');
  const { text } = await call('get_car_history', { car: 'civic' });
  assert.match(text, /Claude: Tires rotated\./);
  assert.match(text, /Claude: New wipers\./);
  assert.equal((await call('add_note', { car: 'civic', text: '  ' })).failed, true);
});
