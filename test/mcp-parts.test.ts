import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { dayOf } from '../src/core/days.ts';
import type { Todo } from '../src/core/records.ts';
import { entry, miles, torrent } from './log.ts';
import { connectTo, keyOf, newFolder, removeFolder, save, saved, type Connector } from './mcp-client.ts';

/** Which part fits, and the shopping list, as Claude gets to see and change them. */

let root: string;
let client: Connector['client'];
let call: Connector['call'];

const TORRENT = torrent.id;
const filter = entry(torrent, 'to-do', '2026-12-20', { text: 'Buy oil filter (ACDelco PF47)', job: 'oil', buy: { supply: 'oil-filter', fits: 'ACDelco PF47' } });
const pads = entry(torrent, 'to-do', '2026-12-20', { text: 'Buy front brake pads', job: 'front-pads', buy: { supply: 'front-pads' } });

before(async () => {
  root = await newFolder();
  await save(root, [
    torrent, filter, pads,
    entry(torrent, 'plan', '2026-01-01', { engine: '3.4' }),
    entry(torrent, 'work', '2025-06-20', { jobs: ['oil'], parts: 'Mobil 1 5W-30; oil filter PF47', odometer: miles(100_000) }),
    entry(torrent, 'mileage', '2026-12-19', { odometer: miles(116_000) }),
  ]);
  ({ client, call } = await connectTo(root));
});

after(async () => {
  await client.close();
  await removeFolder(root);
});

const item = async (key: string): Promise<Todo> => (await saved(root, TORRENT, key)) as unknown as Todo;

test('says what fits the car, and for one part where to get it', async () => {
  const { text } = await call('get_parts');
  assert.match(text, /^# Parts for the 2008 Pontiac Torrent.*\n\n\*\*Shopping list\*\*\n(?:- .+\n)*- Oil filter: ACDelco PF47/);
  assert.match(text, /\*\*What fits this car\*\*/);
  assert.match(text, /- Oil filter: “oil filter PF47” on Jun 20, 2025/);
  const one = await call('get_parts', { part: 'oil filter' });
  assert.match(one.text, /^\*\*Oil filter\*\*\n/);
  assert.match(one.text, /https:\/\/www\.rockauto\.com\S+/);
});

test('puts a part on the list with what fits, once', async () => {
  const first = await call('add_to_shopping_list', { part: 'engine oil', job: 'oil' });
  assert.equal(first.failed, false, first.text);
  const { text, buy, job, by } = await item(first.key);
  assert.deepEqual([text, buy, job, by], ['Buy engine oil (4.0 qt of SAE 5W-30 that meets GM6094M)', { supply: 'engine-oil', fits: 'SAE 5W-30 that meets GM6094M' }, 'oil', 'claude']);
  const again = await call('add_to_shopping_list', { part: 'Engine oil' });
  assert.match(again.text, /on the shopping list already, so nothing was saved/);
  assert.equal(again.key, first.key);
});

test('the words the owner uses find the part, and what Claude has found out goes with it', async () => {
  const belt = await call('add_to_shopping_list', { part: 'serpentine belt', fits: 'Gates K060923' });
  const { text, buy } = await item(belt.key);
  assert.deepEqual([text, buy], ['Buy drive belt (Gates K060923)', { supply: 'drive-belt', fits: 'Gates K060923' }]);
  const rack = await item((await call('add_to_shopping_list', { part: 'roof rack' })).key);
  assert.deepEqual([rack.text, rack.buy], ['Buy roof rack', {}]);
});

test('asks when words mean several parts, and doesn’t send anybody for what the car doesn’t have', async () => {
  const several = await call('add_to_shopping_list', { part: 'brake pads' });
  assert.equal(several.failed, true);
  assert.match(several.text, /can mean several parts.*front brake pads.*rear brake pads/);
  const none = await call('add_to_shopping_list', { part: 'power steering fluid' });
  assert.equal(none.failed, true);
  assert.match(none.text, /^This car doesn’t take that, so nothing was saved\.\n[^]*This one has electric steering/);
});

test('work in the log ticks off what was bought for it', async () => {
  const today = dayOf(new Date().toISOString());
  const { text, key } = await call('log_work', { jobs: ['oil'], on: today, parts: 'ACDelco PF47; Mobil 1 5W-30, 5 qt', odometer: 116_100 });
  assert.match(text, /Ticked off on the shopping list: (?:oil filter and engine oil|engine oil and oil filter)\./);
  const { done, buy, by } = await item(keyOf(filter));
  assert.deepEqual([done, buy?.supply, by], [today, 'oil-filter', 'owner']);
  assert.equal((await item(keyOf(pads))).done, undefined, 'the pads are still to buy');
  const undone = await call('undo', { key });
  assert.equal(undone.failed, false, undone.text);
  assert.equal((await item(keyOf(filter))).done, undefined, 'Undo takes both back');
});

test('buying isn’t doing the job', async () => {
  const { text } = await call('finish_to_do', { to_do: 'front brake pads', on: '2026-12-26' });
  assert.equal((await item(keyOf(pads))).done, '2026-12-26');
  assert.doesNotMatch(text, /log_work/);
});
