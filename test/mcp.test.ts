import assert from 'node:assert/strict';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { demoRecords } from '../src/core/demo.ts';
import { toKm, toLiters } from '../src/core/format.ts';
import { looksOf } from '../src/core/looks.ts';
import { openNoticed } from '../src/core/logbook.ts';
import { carsIn, checkUpsOf, entriesOf, newCar, recordId } from '../src/core/records.ts';
import { causesFor, symptomOf } from '../src/core/symptoms.ts';
import { connectTo, keyOf, newFolder, removeFolder, save, saved as savedIn, without, type Connector } from './mcp-client.ts';

const TORRENT = '2008-pontiac-torrent';
const CIVIC = '2026-honda-civic-hybrid';
const records = await demoRecords(new Date('2026-12-27T12:00:00'));

/** Noticed and written down by the owner, and still open. */
const [hiss] = openNoticed(entriesOf(records, TORRENT));
assert.ok(hiss);
const HISS = keyOf(hiss);

let root = '';
let client: Connector['client'];
let call: Connector['call'];
const saved = (car: string, key: string) => savedIn(root, car, key);

before(async () => {
  root = await newFolder();
  await save(root, records);
  await writeFile(join(root, TORRENT, '20261101T090000Z-note.json'), '{"kind":');
  await writeFile(join(root, TORRENT, 'export.json'), '{"from": "another program"}');
  ({ client, call } = await connectTo(root));
});

after(async () => {
  await client.close();
  await removeFolder(root);
});

test('says which version it is', async () => {
  const { version } = JSON.parse(await readFile('package.json', 'utf8')) as { version: string };
  assert.equal(client.getServerVersion()?.version, version);
});

test('every tool says whether it only looks, adds something or replaces it', async () => {
  const { tools } = await client.listTools();
  const named = (readOnlyHint: boolean, destructiveHint?: boolean) =>
    tools.filter(({ annotations }) => annotations?.readOnlyHint === readOnlyHint && annotations.destructiveHint === destructiveHint).map(({ name }) => name).sort();
  assert.deepEqual(named(true), ['compare_check_ups', 'find_symptoms', 'get_car', 'get_care_plan', 'get_check_up', 'get_log', 'get_papers', 'get_parts', 'list_cars']);
  assert.deepEqual(named(false, false), ['add_note', 'add_to_do', 'add_to_shopping_list', 'change_paper', 'close_problem', 'finish_to_do', 'log_fuel', 'log_mileage', 'log_problem', 'log_service_message', 'log_work', 'rule_out']);
  assert.deepEqual(named(false, true), ['change_entry', 'delete_entry', 'describe_car', 'plan_job', 'undo']);
  // Claude Code cuts off everything after 4,096 characters.
  for (const { name, title, description = '' } of tools) assert.ok(title && description && description.length < 4096, name);
  assert.ok((client.getInstructions() ?? '').length < 4096);
});

test('lists the cars and mentions unreadable files', async () => {
  const { text } = await call('list_cars');
  assert.match(text, /2008 Pontiac Torrent \(pretend car\): 4 check-ups, .*1 stored code, warning light on.* Still open: “Hisses under the hood”\. Due: oil change, /);
  assert.match(text, /2026 Honda Civic Hybrid \(pretend car\): 3 check-ups/);
  assert.match(text, /1 file in the folder could not be read, .*: 2008-pontiac-torrent\/20261101T090000Z-note\.json\./);
});

test('a car is found by part of its name', async () => {
  const { text } = await call('get_car', { car: 'Torrent' });
  assert.match(text, /^# 2008 Pontiac Torrent/);
  assert.match(text, /\| 1: Dec 23, 2026 \| 2: Nov 12, 2026 \|/);
  assert.ok(text.includes(`“Hisses under the hood”: ${HISS}`), 'the key for the other tools');
  assert.doesNotMatch(text, /1234/);

  const unknown = await call('get_car', { car: 'Mustang' });
  assert.equal(unknown.failed, true);
  assert.match(unknown.text, /no car called “Mustang”.*2008 Pontiac Torrent/);
  assert.match((await call('get_car', { car: '20' })).text, /fits several cars/);
  assert.match((await call('add_note', { text: 'Which one?' })).text, /several cars, so say which one/);
});

test('the log never passes a near miss for a match', async () => {
  assert.match((await call('get_log', { car: 'torrent', search: 'air filter' })).text, /^\d+ entr.*in the log.*\n\n- Aug 28, 2026.*Engine air filter replaced/);
  assert.match((await call('get_log', { car: 'torrent', search: 'timing belt' })).text, /^Nothing in the log of the 2008 Pontiac Torrent has all of “timing belt”/);
  assert.match((await call('get_log', { car: 'civic', kind: 'problem' })).text, /Nobody logged this, but it may still have happened/);
});

test('partial matches stay in log order and the limit takes the newest ones', async () => {
  const entries = [];
  for (const text of ['Spanner spanner spanner', 'New spanner', 'A cloth']) {
    entries.push((await call('add_note', { car: 'civic', text })).key);
  }
  const { text } = await call('get_log', { car: 'civic', kind: 'note', search: 'spanner sunflower', limit: 1 });
  assert.match(text, /2 entries have a part of it.*newest first/);
  assert.match(text, /New spanner/);
  assert.doesNotMatch(text, /Spanner spanner|A cloth/);
  for (const key of entries.reverse()) await call('undo', { key });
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

test('goes by the kind of car the owner chose, not by its name', async () => {
  const [sample] = checkUpsOf(records, TORRENT);
  assert.ok(sample);
  const betsy = { ...newCar('Betsy'), looks: { body: 'sedan', engine: 'hybrid', paint: '#b4b8bb' } };
  const codes = { stored: [{ code: 'P0621', computer: '7E8' }], pending: [], permanent: [] };
  await save(root, [betsy, { ...sample, car: betsy.id, id: recordId(betsy.id, 'check-up', new Date(sample.at)), codes }]);
  for (const tool of ['get_check_up', 'get_car']) assert.match((await call(tool, { car: 'Betsy' })).text, /\(P0621\): inverter/, tool);
});

test('compares two check-ups in either order', async () => {
  const { text } = await call('compare_check_ups', { car: 'torrent', newer: 1, older: 4 });
  assert.match(text, /Long-term fuel trim, bank 1 went from \+1\.6% on Aug 1, 2026 to \+17\.2%\./);
  assert.match(text, /Logged between them, newest first:\n(- .*\n)*- Aug 28, 2026.*Engine air filter replaced/);
  assert.equal((await call('compare_check_ups', { car: 'torrent', newer: 4, older: 1 })).text, text);
  assert.equal((await call('compare_check_ups', { car: 'torrent', newer: 1, older: 1 })).failed, true);
});

test('a receipt becomes one entry, and only once', async () => {
  const receipt = { car: 'torrent', on: '2026-08-03', jobs: ['oil', 'tire-rotation'], shop: 'Main Street Auto', cost: { amount: 118.4, currency: 'USD' } };
  const odd = await call('log_work', { ...receipt, miles: 116_020 });
  assert.equal(odd.failed, true);
  assert.match(odd.text, /^Nothing was saved, because .* on Aug 3, 2026 doesn’t fit the log/);

  const { text, key } = await call('log_work', { ...receipt, miles: 113_020 });
  assert.match(text, /Oil and filter changed, tires rotated\. Done at Main Street Auto\. \$118\.40\. \(logged by Claude\)/);
  assert.match(text, /the car has asked since Dec 18, 2026/, 'the light came on after that day');
  const { on, jobs, shop, cost } = receipt;
  const record = { version: 1, kind: 'work', id: `${TORRENT}/${key}`, car: TORRENT, by: 'claude', on, odometer: toKm(113_020, 'us'), jobs, doneBy: 'shop', shop, cost };
  assert.deepEqual(await saved(TORRENT, key), record);

  assert.match((await call('log_work', { ...receipt, miles: 113_020 })).text, /^Nothing was saved, because the log already has this/);

  const named = await call('log_work', { car: 'torrent', on: '2026-12-26', miles: 116_760, title: 'Oil change' });
  assert.match(named.text, /only counts work by the ids of its jobs. If this was “Change the oil and filter” \(oil\)/);
  const counted = await call('change_entry', { car: 'torrent', key: named.key, jobs: ['oil'], clear: ['title'] });
  assert.match(counted.text, /Change the oil and filter: .* \(before: the car has asked since Dec 18, 2026\)/);
});

test('a problem goes from the owner’s first words to its end', async () => {
  const words = 'It squeaks when I brake, mostly in the morning';
  assert.match((await call('find_symptoms', { car: 'torrent', words })).text, /\n## Squeals when braking \(brake-squeal\)\n/);
  const { text, key } = await call('log_problem', { car: 'torrent', text: words, symptom: 'brake-squeal', since: '2026-12-13' });
  assert.match(text, /\nDriving: .+\nUsual causes, the easiest to check first:\n1\. /);

  const [torrent] = carsIn(records).filter(({ id }) => id === TORRENT);
  const pads = causesFor(symptomOf('brake-squeal')!, looksOf(torrent!)).map((cause) => cause.text).filter((cause) => cause.includes('pads'));
  assert.match((await call('rule_out', { car: 'torrent', problem: 'squeals', causes: ['pads'] })).text, /^“pads” fits several causes/);
  const checked = await call('rule_out', { car: 'torrent', problem: 'squeals', causes: pads });
  assert.match(checked.text, /Checked, and not the cause: worn front brake pads; worn rear brake pads/);
  assert.doesNotMatch(checked.text, /\d\. Worn/, 'what was checked is no longer among the causes');

  assert.match((await call('close_problem', { car: 'torrent', problem: key, how: 'went_away', on: '2026-12-01' })).text, /^Nothing was saved, .* began on Dec 13, 2026/);
  await call('close_problem', { car: 'torrent', problem: key, how: 'went_away', on: '2026-12-20', text: 'Gone since last week' });
  const closed = await saved(TORRENT, key);
  assert.deepEqual([closed.text, closed.ruledOut, closed.over], [words, pads, { on: '2026-12-20', how: 'went away', text: 'Gone since last week' }]);

  // One step back each time, down to nothing.
  await call('undo', { key });
  assert.deepEqual(await saved(TORRENT, key), without(closed, 'over'));
  await call('undo', { key });
  assert.deepEqual(await saved(TORRENT, key), without(closed, 'over', 'ruledOut'));
  await call('undo', { key });
  await assert.rejects(saved(TORRENT, key));
});

test('work closes what it fixed, and opens it again once it is deleted', async () => {
  const open = await saved(TORRENT, HISS);
  const { text, key } = await call('log_work', { car: 'torrent', on: '2026-12-26', title: 'Intake hose put back on', places: ['intake-hose'], done_by: 'owner', fixes: ['hisses'] });
  assert.match(text, /Closed as fixed: “Hisses under the hood”\./);
  assert.deepEqual((await saved(TORRENT, key)).fixes, [hiss.id]);
  assert.deepEqual(await saved(TORRENT, HISS), { ...open, over: { on: '2026-12-26', how: 'fixed' } });

  assert.match((await call('delete_entry', { car: 'torrent', key })).text, /Open again: “Hisses under the hood”\./);
  await assert.rejects(saved(TORRENT, key));
  assert.deepEqual(await saved(TORRENT, HISS), open);
});

test('what the owner wrote can’t be changed or deleted', async () => {
  const mine = await saved(TORRENT, HISS);
  for (const [tool, more] of [['change_entry', { text: 'It is fine' }], ['delete_entry', {}]] as const) {
    const { text, failed } = await call(tool, { car: 'torrent', key: HISS, ...more });
    assert.equal(failed, true, tool);
    assert.match(text, /^The owner wrote this entry/);
  }
  assert.deepEqual(await saved(TORRENT, HISS), mine);

  const { key } = await call('add_note', { car: 'torrent', text: 'The winter tires are in the garage' });
  await call('change_entry', { car: 'torrent', key, text: 'The winter tires are in the basement' });
  assert.equal((await saved(TORRENT, key)).text, 'The winter tires are in the basement');
});

test('what was changed or deleted in the meantime is never put back or written over', async () => {
  const { key } = await call('log_problem', { car: 'torrent', text: 'The horn is hoarse', since: '2026-12-20' });
  const { key: work } = await call('log_work', { car: 'torrent', on: '2026-12-26', title: 'Horn cleaned', fixes: ['horn'] });
  const path = join(root, TORRENT, `${key}.json`);
  // The owner adds something, after Claude has closed it.
  const closed = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
  const mine = { ...closed, places: ['front-lights'], at: new Date(Date.parse(String(closed.at)) + 1000).toISOString() };
  await writeFile(path, JSON.stringify(mine));
  const refused = await call('undo', { key: work });
  assert.match(refused.text, /changed or deleted since then.* nothing was taken back/);
  await saved(TORRENT, work);
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), mine);

  await rm(path);
  assert.match((await call('undo', { key: work })).text, /nothing was taken back/);
  assert.match((await call('change_entry', { car: 'torrent', key, text: 'The horn is fine' })).text, /^No entry of this car has the key/);
  await assert.rejects(readFile(path));
  assert.equal((await call('delete_entry', { car: 'torrent', key: work })).failed, false);
});

test('a note that is changed and changed back stays on its day', async () => {
  const { key } = await call('add_note', { car: 'civic', text: 'Smells of gas' });
  const path = join(root, CIVIC, `${key}.json`);
  const written = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
  await call('change_entry', { car: 'civic', key, text: 'Smells of oil' });
  await call('undo', { key });
  const [year, month, day] = [new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()].map((part) => String(part).padStart(2, '0'));
  assert.deepEqual(await saved(CIVIC, key), { ...without(written, 'at'), on: `${year}-${month}-${day}` });
  await call('undo', { key });
  await assert.rejects(readFile(path));
});

test('the connector keeps the order of fields when writing, changing and restoring a record', async () => {
  const { key } = await call('log_problem', { car: 'civic', text: 'Quiet squeal', places: ['engine'], symptom: 'brake-squeal' });
  const path = join(root, CIVIC, `${key}.json`);
  const original = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual(Object.keys(original), ['version', 'kind', 'id', 'at', 'car', 'by', 'on', 'places', 'symptom', 'text']);
  const other = { ...original, future: { words: 'Révision 🔧' } };
  await writeFile(path, JSON.stringify(other));
  assert.equal((await call('change_entry', { car: 'civic', key, km: 321, owner_confirmed: true })).failed, false);
  const written = await readFile(path, 'utf8');
  assert.deepEqual(Object.keys(JSON.parse(written)), [...Object.keys(other), 'odometer']);
  assert.equal((await call('delete_entry', { car: 'civic', key })).failed, false);
  assert.equal((await call('undo', { key })).failed, false);
  assert.equal(await readFile(path, 'utf8'), written);
  await call('delete_entry', { car: 'civic', key });
});

test('a correction removes a whole VIN even from words already in the entry', async () => {
  const { key } = await call('log_work', { car: 'civic', on: '2026-12-22', title: 'Cleaned the glass' });
  const path = join(root, CIVIC, `${key}.json`);
  const record = JSON.parse(await readFile(path, 'utf8'));
  await writeFile(path, JSON.stringify({ ...record, shop: 'Blue Quill 1FAKE234567890123' }));
  const changed = await call('change_entry', { car: 'civic', key, text: 'Both mirrors too' });
  assert.equal(changed.failed, false, changed.text);
  assert.equal((await saved(CIVIC, key)).shop, 'Blue Quill …0123');
  await call('delete_entry', { car: 'civic', key });
});

test('a plan that can’t be read is left as it is', async () => {
  const path = join(root, TORRENT, 'plan.json');
  const whole = await readFile(path, 'utf8');
  for (const text of [whole.slice(0, 60), JSON.stringify({ ...JSON.parse(whole), use: 'track days' })]) {
    await writeFile(path, text);
    const { failed, text: told } = await call('plan_job', { car: 'torrent', job: 'oil', decision: 'own_interval', every_miles: 5000 });
    assert.equal(failed, true);
    assert.match(told, /plan\.json can’t be read, so Glovebox left it as it is/);
    assert.equal(await readFile(path, 'utf8'), text);
  }
  await writeFile(path, whole);
});

test('an entry in two files goes away for good', async () => {
  const { key } = await call('log_mileage', { car: 'civic', on: '2026-12-26', miles: 3650 });
  const [file, copy] = [`${key}.json`, `${key}.sync-conflict-20261227-181500-ABCDEFG.json`].map((name) => join(root, CIVIC, name)) as [string, string];
  const text = await readFile(file, 'utf8');
  await writeFile(copy, text);
  await call('change_entry', { car: 'civic', key, miles: 3660 });
  assert.equal(await readFile(copy, 'utf8'), text);
  await call('delete_entry', { car: 'civic', key });
  for (const path of [file, copy]) await assert.rejects(readFile(path));
});

test('everything else an owner says has its place', async () => {
  const said: [tool: string, input: Record<string, unknown>, record: Record<string, unknown>][] = [
    ['log_fuel', { on: '2026-12-26', gallons: 10.5, full: true, miles: 116_790 }, { kind: 'fuel', liters: toLiters(10.5, 'us'), full: true, odometer: toKm(116_790, 'us') }],
    ['log_mileage', { on: '2026-12-27', km: 188_000 }, { kind: 'mileage', odometer: 188_000 }],
    ['log_service_message', { car: 'civic', shows: ['B1'], on: '2026-12-26' }, { kind: 'asked', codes: ['B', '1'] }],
    ['add_to_do', { text: 'New rear pads', job: 'rear-pads', due_miles: 200_000 }, { kind: 'to-do', job: 'rear-pads', due: { odometer: toKm(200_000, 'us') } }],
    ['finish_to_do', { to_do: 'registration', on: '2026-12-27' }, { kind: 'to-do', by: 'owner', text: 'Renew the registration', done: '2026-12-27' }],
    ['plan_job', { job: 'oil', decision: 'own_interval', every_miles: 5000, every_months: 6 }, { kind: 'plan', jobs: { oil: { every: { km: toKm(5000, 'us'), months: 6 } } } }],
    ['describe_car', { use: 'hard' }, { kind: 'plan', use: 'hard' }],
  ];
  for (const [tool, input, record] of said) {
    const { text, key } = await call(tool, { car: 'torrent', ...input });
    const file = await saved(input.car === 'civic' ? CIVIC : TORRENT, key).catch(() => assert.fail(`${tool}: ${text}`));
    for (const [name, value] of Object.entries(record)) assert.deepEqual(file[name], value, `${tool}, ${name}`);
  }
});

test('notes from the same moment all get a file of their own', async () => {
  const before = await readdir(join(root, CIVIC));
  const notes = await Promise.all(['Tires rotated.', 'New wipers.', 'Washed.'].map((text) => call('add_note', { car: 'civic', text })));
  const added = (await readdir(join(root, CIVIC))).filter((file) => !before.includes(file));
  assert.deepEqual(added.sort(), notes.map(({ key }) => `${key}.json`).sort());
  assert.equal((await saved(CIVIC, notes[0]!.key)).by, 'claude');
  const { text } = await call('get_car', { car: 'civic' });
  for (const note of ['Tires rotated.', 'New wipers.', 'Washed.']) assert.ok(text.includes(`Note: ${note} (logged by Claude)`), note);
  assert.equal((await call('add_note', { car: 'civic', text: '  ' })).failed, true);
});

test('five prompts help an owner to begin', async () => {
  const { prompts } = await client.listPrompts();
  assert.deepEqual(prompts.map(({ title }) => title), ['What should I do next?', 'Log a receipt', 'Go through my papers', 'Compare prices for parts', 'Find out what’s wrong']);
  const { messages } = await client.getPrompt({ name: 'next', arguments: { car: 'Torrent' } });
  assert.match(JSON.stringify(messages), /What should I do next on my Torrent\?/);
  assert.match(JSON.stringify((await client.getPrompt({ name: 'papers' })).messages), /Go through my papers in Glovebox: everything that waits/);
});
