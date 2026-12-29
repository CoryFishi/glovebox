import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partsBought, settledItems } from '../src/core/finder/bought.ts';
import { boughtSince, listText, newItems, onList, openItems, shoppingList } from '../src/core/finder/list.ts';
import { supplyOf, type SupplyId } from '../src/core/finder/supplies.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import { parseRecord, type CarRecord, type Entry, type Todo } from '../src/core/records.ts';
import { entry, newestFirst, TODAY, torrent } from './log.ts';

const now = (car: CarRecord, ...entries: Entry[]): CarNow => carNow(car, [car, ...newestFirst(...entries)], 'us', TODAY);
const engine = (id: string, on = '2026-01-01') => entry(torrent, 'plan', on, { engine: id });
const part = (id: SupplyId) => supplyOf(id)!;
const buys = (on: string, supply: SupplyId, more: Partial<Todo> = {}) => entry(torrent, 'to-do', on, { text: `Buy ${supply}`, buy: { supply }, ...more });
const texts = (car: CarNow) => shoppingList(car, 'us').map(({ name, fits }) => (fits ? `${name}: ${fits}` : name));

test('the list says what to ask for, also in a version that only shows its text', () => {
  const car = now(torrent, engine('3.4'));
  const made = newItems([{ wanted: part('engine-oil'), job: 'oil' }, { wanted: part('oil-filter') }, { wanted: '  roof   rack ' }], car, 'us');
  assert.deepEqual(made.map(({ text, job, buy }) => [text, job, buy]), [
    ['Buy engine oil (4.0 qt of SAE 5W-30 that meets GM6094M)', 'oil', { supply: 'engine-oil', fits: 'SAE 5W-30 that meets GM6094M' }],
    ['Buy oil filter (ACDelco PF47)', 'oil', { supply: 'oil-filter', fits: 'ACDelco PF47' }],
    ['Buy roof rack', undefined, {}],
  ]);
  for (const item of made) assert.deepEqual(parseRecord(JSON.parse(JSON.stringify(item))), item);
  assert.equal(new Set(made.map(({ id }) => id)).size, 3);
});

test('nothing gets on the list twice', () => {
  const car = now(torrent, buys('2026-12-20', 'oil-filter'), entry(torrent, 'to-do', '2026-12-20', { text: 'Buy roof rack', buy: {} }));
  assert.deepEqual(newItems([{ wanted: part('oil-filter') }, { wanted: 'Roof rack' }, { wanted: 'OIL FILTER' }, { wanted: 'shop towels' }, { wanted: 'Shop towels' }], car, 'us').map(({ text }) => text), ['Buy shop towels']);
  assert.ok(onList('oil filter', car));
});

test('while the engine is open, the list names both, and it corrects itself once somebody says it', () => {
  const filter = newItems([{ wanted: part('oil-filter') }], now(torrent), 'us', new Date('2026-12-01T12:00:00Z'));
  assert.deepEqual([filter[0]!.text, filter[0]!.buy?.fits], ['Buy oil filter', undefined]);
  assert.deepEqual(texts(now(torrent, ...filter)), ['Oil filter: ACDelco PF47 with the 3.4-liter V6 or ACDelco PF48 with the 3.6-liter V6 (GXP)']);
  assert.deepEqual(texts(now(torrent, ...filter, engine('3.6'))), ['Oil filter: ACDelco PF48']);
  const wrong = newItems([{ wanted: part('oil-filter') }], now(torrent, engine('3.4')), 'us', new Date('2026-12-01T12:00:00Z'));
  assert.deepEqual(texts(now(torrent, ...wrong, engine('3.6'))), ['Oil filter: ACDelco PF48'], 'the wrong number doesn’t stay');
});

test('what the owner noted stays as they wrote it', () => {
  assert.deepEqual(texts(now(torrent, engine('3.4'), buys('2026-12-20', 'battery', { buy: { supply: 'battery', fits: 'Interstate MTP-75DT' } }))), ['12-volt battery: Interstate MTP-75DT']);
});

test('a part that only a newer version knows is shown by its text', () => {
  assert.deepEqual(texts(now(torrent, entry(torrent, 'to-do', '2026-12-20', { text: 'Buy flux capacitor (1.21 GW)', buy: { supply: 'flux-capacitor' } }))), ['Flux capacitor (1.21 GW)']);
});

test('the copied list begins with what everybody at the counter asks for', () => {
  const car = now(torrent, engine('3.4'), buys('2026-12-19', 'oil-filter'), buys('2026-12-20', 'wiper-blades'));
  const [first, filter, wipers] = listText(shoppingList(car, 'us'), car).split('\n');
  assert.equal(first, 'For my 2008 Pontiac Torrent (3.4-liter V6):');
  assert.match(filter!, /^- Oil filter: ACDelco PF47 or .*WIX \d+$/, 'with what other brands have for it');
  assert.equal(wipers, '- Wiper blades: 24 in (driver) and 19 in (passenger)');
});

const receipt = (lines: string[], jobs: string[] = [], on = '2026-12-27') => ({ lines, jobs, on, done: false });
const settled = (car: CarNow, lines: string[], jobs: string[] = []) => settledItems(receipt(lines, jobs), car).map(({ buy, text }) => buy?.supply ?? text);

test('a receipt ticks off what stands on it, with its day', () => {
  const car = now(torrent, engine('3.4'), buys('2026-12-20', 'engine-oil'), buys('2026-12-20', 'oil-filter'), buys('2026-12-20', 'cabin-filter'));
  const done = settledItems(receipt(['MOBIL 1 FULL SYN 5W-30 5QT', 'ACDELCO PF47 OIL FLTR']), car);
  assert.deepEqual(done.map(({ buy, done: on }) => [buy?.supply, on]), [['engine-oil', '2026-12-27'], ['oil-filter', '2026-12-27']]);
});

test('what isn’t clear stays on the list', () => {
  const car = now(torrent, engine('3.4'), ...(['engine-oil', 'oil-filter', 'battery', 'wiper-blades', 'cabin-filter', 'front-pads', 'rear-pads', 'spark-plugs'] as const).map((id) => buys('2026-12-20', id)));
  const open: Record<string, string> = {
    'MOBIL 1 0W-20 5QT': 'oil of another grade', 'PENNZOIL 5W-30 1 QT': 'one quart for topping up', 'ACDELCO PF48 OIL FILTER': 'the filter of the other engine', 'CORE DEPOSIT BATTERY': 'a deposit',
    'OIL FILTER RETURN': 'brought back', 'OIL FILTER -8.49': 'brought back as well', 'BOSCH WIPER BLADE 24 IN': 'one of two', 'FILTER 57047': 'any filter', 'BRAKE PADS D1047': 'front or rear', 'RECOMMENDED: CABIN FILTER': 'only advice', 'SPARK PLUG QTY 1': 'one of six',
    'PENNZOIL 5W-30 QT': 'a quart, not thirty', 'ACDELCO 41-101 SPARK PLUG': 'one of six as well', 'Spark plug 41-101, 2': 'two of six', 'SPARK PLUG 41-101 4-PACK': 'four of six',
  };
  for (const [line, why] of Object.entries(open)) assert.deepEqual(settled(car, [line]), [], `${line}: ${why}`);
});

test('several lines together can be enough', () => {
  const car = now(torrent, engine('3.4'), buys('2026-12-20', 'engine-oil'), buys('2026-12-20', 'wiper-blades'), buys('2026-12-20', 'spark-plugs'));
  assert.deepEqual(settled(car, ['PENNZOIL 5W-30 1 QT', 'PENNZOIL 5W-30 1 QT', 'PENNZOIL 5W-30 1 QT', 'PENNZOIL 5W-30 1 QT']), ['engine-oil']);
  assert.deepEqual(settled(car, ['PENNZOIL 5W-30 1 QT 4 @ 6.99']), ['engine-oil']);
  assert.deepEqual(settled(car, ['RAIN-X WIPER BLADE 24', 'RAIN-X WIPER BLADE 19']), ['wiper-blades']);
  assert.deepEqual(settled(car, ['PENNZOIL 5W-30 QT 4 @ 6.99']), ['engine-oil']);
  assert.deepEqual(settled(car, ['Pennzoil 5W-30, 1 qt, 4']), ['engine-oil'], 'as papers/visit-parts.ts writes it');
  assert.deepEqual(settled(car, ['ACDELCO 41-101 SPARK PLUG QTY 6']), ['spark-plugs']);
  assert.deepEqual(settled(car, ['SPARK PLUG SET 41-101']), ['spark-plugs']);
});

test('while the engine is open, it has to be enough for the one that takes more', () => {
  const car = now(torrent, buys('2026-12-20', 'engine-oil'));
  assert.deepEqual(settled(car, ['MOBIL 1 5W-30 1QT']), []);
  assert.deepEqual(settled(car, ['MOBIL 1 5W-30 4 QT']), [], 'enough for the 3.4-liter V6 alone');
  assert.deepEqual(settled(car, ['MOBIL 1 5W-30 5QT']), ['engine-oil']);
});

test('what the owner typed is ticked off if all its words are there', () => {
  const car = now(torrent, entry(torrent, 'to-do', '2026-12-20', { text: 'Buy shop towels', buy: {} }));
  assert.deepEqual(settled(car, ['SHOP TOWELS BLUE 200CT']), ['Buy shop towels']);
  assert.deepEqual(settled(car, ['MICROFIBER TOWELS']), []);
});

test('a receipt from before the list was written ticks nothing off', () => {
  const car = now(torrent, buys('2026-12-20', 'cabin-filter'));
  assert.deepEqual(settledItems(receipt(['CABIN AIR FILTER CF137'], [], '2026-12-19'), car), []);
});

test('once a job is done, nobody has to buy its parts any more', () => {
  const car = now(torrent, buys('2026-12-20', 'engine-oil'), buys('2026-12-20', 'oil-filter', { job: 'oil' }), buys('2026-12-20', 'cabin-filter'), entry(torrent, 'to-do', '2026-12-20', { text: 'Renew the registration' }));
  assert.deepEqual(settledItems({ lines: [], jobs: ['oil'], on: '2026-12-27', done: true }, car).map(({ buy }) => buy?.supply), ['engine-oil', 'oil-filter']);
  assert.deepEqual(settledItems({ lines: [], jobs: ['oil-top-up'], on: '2026-12-27', done: true }, car), [], 'topping up is no oil change');
});

test('work that is logged takes along what was bought for it', () => {
  const car = now(torrent, engine('3.4'), buys('2026-12-10', 'engine-oil', { job: 'oil', done: '2026-12-20' }), buys('2026-12-10', 'oil-filter', { job: 'oil', done: '2026-12-20' }), buys('2026-12-10', 'cabin-filter', { done: '2026-12-20' }));
  assert.equal(partsBought(['oil'], '2026-12-27', car), 'Engine oil SAE 5W-30; oil filter ACDelco PF47');
  assert.equal(partsBought(['cabin-filter'], '2026-12-27', car), 'Cabin air filter ACDelco CF137');
  assert.equal(partsBought(['battery'], '2026-12-27', car), '');
});

test('the log gets what was bought, even if the list asked for another brand', () => {
  const [oil, filter] = [buys('2026-12-10', 'engine-oil', { job: 'oil' }), buys('2026-12-10', 'oil-filter', { job: 'oil', buy: { supply: 'oil-filter', fits: 'ACDelco PF47' } })];
  const bought = (lines: string[], ...items: Todo[]) => settledItems(receipt(lines), now(torrent, engine('3.4'), ...items));
  const parts = (...items: Todo[]) => partsBought(['oil'], '2026-12-28', now(torrent, engine('3.4'), ...items));
  assert.equal(parts(...bought(['Mobil 1 5W-30, 5 qt', 'STP oil filter S3614'], oil, filter)), 'Mobil 1 5W-30, 5 qt; STP oil filter S3614');
  assert.equal(parts(...bought(['WIX 51040'], filter)), 'Oil filter WIX 51040', 'a number alone says too little');
  for (const item of bought([`STP oil filter ${'S3614 '.repeat(50)}`], filter)) assert.ok(parseRecord(item), 'however long the line is');

  const ticked = { ...filter, done: '2026-12-26' };
  const [again, ...others] = bought(['STP oil filter S3614'], ticked);
  assert.deepEqual([again?.done, again && parts(again), others.length], ['2026-12-26', 'STP oil filter S3614', 0], 'who ticks it off in the store scans the receipt at home');
  assert.deepEqual(bought(['STP oil filter S3614'], again!), [], 'nothing new');
  assert.deepEqual(bought(['STP oil filter S3614'], { ...filter, done: '2026-12-12' }), [], 'that was another one');
});

test('what an earlier job used up doesn’t come back for the next one', () => {
  const bought = buys('2026-11-10', 'oil-filter', { job: 'oil', done: '2026-11-12' });
  assert.equal(partsBought(['oil'], '2026-12-27', now(torrent, bought, entry(torrent, 'work', '2026-11-20', { jobs: ['oil'] }))), '');
  assert.equal(partsBought(['oil'], '2027-06-27', now(torrent, bought)), '', 'bought half a year ago');
});

test('what lies in the garage doesn’t have to be bought again', () => {
  const bought = buys('2026-11-10', 'oil-filter', { job: 'oil', done: '2026-11-12' });
  assert.equal(boughtSince(part('oil-filter'), now(torrent, bought)), '2026-11-12');
  assert.equal(boughtSince(part('oil-filter'), now(torrent, bought, entry(torrent, 'work', '2026-11-20', { jobs: ['oil'] }))), null);
  assert.deepEqual(openItems(now(torrent, bought)), []);
});

const next = (car: CarNow) => car.suggestions.map(({ title }) => title);
const five = (['engine-oil', 'oil-filter', 'cabin-filter', 'wiper-blades', 'battery'] as const).map((id) => buys('2026-12-20', id));

test('five parts to buy are one thing to do, and it waits behind everything the car needs', () => {
  const car = now(torrent, ...five, entry(torrent, 'to-do', '2026-12-01', { text: 'Renew the registration', due: { on: '2026-12-26' } }));
  const titles = next(car);
  assert.deepEqual(titles.filter((title) => title.startsWith('Buy')), ['Buy 5 things']);
  assert.ok(titles.indexOf('Buy 5 things') > titles.indexOf('Renew the registration'));
  assert.equal(car.suggestions.find(({ title }) => title === 'Buy 5 things')!.why, 'On your shopping list: engine oil, oil filter, cabin air filter and 2 more.');
});

test('a single part is named, with what to ask for', () => {
  const car = now(torrent, engine('3.4'), buys('2026-12-20', 'oil-filter'));
  const [one] = car.suggestions.filter(({ about }) => about.is === 'shopping');
  assert.deepEqual([one!.title, one!.why, one!.look], ['Buy oil filter', 'On your shopping list: ACDelco PF47.', false]);
});

test('"Not now" holds the list back until something new is on it', () => {
  const { id } = now(torrent, ...five).suggestions.find(({ about }) => about.is === 'shopping')!;
  const later = entry(torrent, 'plan', '2026-12-21', { later: { [id]: { on: '2027-02-01' } } });
  assert.ok(!next(now(torrent, ...five, later)).some((title) => title.startsWith('Buy')));
  assert.ok(next(now(torrent, ...five, later, buys('2026-12-22', 'air-filter'))).includes('Buy 6 things'));
});

test('something with a day of its own takes the list along to the front', () => {
  const place = (...items: Todo[]) => now(torrent, engine('3.4'), entry(torrent, 'work', '2019-06-01', { jobs: ['battery'] }), ...items).suggestions.map(({ about }) => about.is).indexOf('shopping');
  const [battery, filter] = [buys('2026-12-20', 'battery'), buys('2026-12-20', 'oil-filter')];
  assert.ok(place(filter, { ...battery, due: { on: '2026-12-24' } }) < place(filter, battery));
});

test('what is bought asks for nothing more', () => {
  assert.deepEqual(next(now(torrent, buys('2026-12-20', 'oil-filter', { done: '2026-12-22' }))).filter((title) => title.startsWith('Buy')), []);
});
