import assert from 'node:assert/strict';
import { test } from 'node:test';
import { costsOf } from '../src/core/costs.ts';
import { currencyFor, formatEconomy, formatMoney } from '../src/core/format.ts';
import { averageUse, legsOf, trendOf } from '../src/core/fuel.ts';
import { agoText, askedText, entryText, nameOf, onDay, placesIn, titleOf } from '../src/core/logbook.ts';
import { modelOf } from '../src/core/models/index.ts';
import { changed, entriesOf, happenedOn, merge, newEntry, parseRecord, recordId } from '../src/core/records.ts';
import { lower } from '../src/core/words.ts';
import { civic, entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const fill = (on: string, distance: number, gallons: number, full = true) => entry(torrent, 'fuel', on, { liters: gallons * 3.785411784, full, odometer: miles(distance), cost: { amount: 40, currency: 'USD' } });
const mpg = (...entries: Parameters<typeof newestFirst>) => legsOf(newestFirst(...entries)).map(({ use }) => formatEconomy(use, 'us'));

test('fuel economy goes from one full tank to the next', () => {
  assert.deepEqual(mpg(fill('2026-12-01', 1000, 10)), []);
  assert.deepEqual(mpg(fill('2026-12-01', 1000, 10), fill('2026-12-08', 1250, 12.5)), ['20.0 mpg']);
  assert.deepEqual(mpg(fill('2026-12-01', 1000, 10), fill('2026-12-04', 1100, 5, false), fill('2026-12-08', 1300, 10)), ['20.0 mpg'], 'half a tank in between counts');
  assert.deepEqual(mpg(fill('2026-12-01', 1000, 10), fill('2026-12-02', 1020, 0.5), fill('2026-12-08', 1300, 14.5)), ['20.0 mpg'], 'topping off right after is no leg of its own');
});

test('a forgotten fill-up is not told as a miracle', () => {
  assert.deepEqual(mpg(fill('2026-10-01', 1000, 10), fill('2026-12-01', 4000, 12), fill('2026-12-08', 4240, 12)), ['20.0 mpg']);
});

test('a trend needs enough tanks', () => {
  const legs = [20, 21, 20, 19].map((use, index) => ({ on: `2026-11-0${index + 1}`, km: 400, liters: 400 / use, use: 1 / use }));
  assert.equal(trendOf(legs), null);
  assert.equal(averageUse([]), null);
});

test('money of two currencies is never added up', () => {
  const work = (on: string, amount: number, currency = 'USD') => entry(torrent, 'work', on, { jobs: ['oil'], cost: { amount, currency } });
  const entries = newestFirst(work('2026-03-01', 48.2), work('2026-05-01', 100, 'CAD'), work('2025', 300), fill('2026-12-01', 1000, 10), entry(torrent, 'work', '2026-06-01', { jobs: ['wipers'] }));
  assert.deepEqual(costsOf(entries).map(({ year, currency, work: done, fuel }) => [year, currency, done, fuel]), [['2026', 'CAD', 100, 0], ['2026', 'USD', 48.2, 40], ['2025', 'USD', 300, 0]]);
  assert.deepEqual([48.2, 48].map((amount) => formatMoney({ amount, currency: 'USD' })), ['$48.20', '$48']);
  assert.deepEqual(['en-US', 'de-AT', 'en-CA', 'en'].map(currencyFor), ['USD', 'EUR', 'CAD', 'USD']);
});

test('entries read like sentences', () => {
  assert.equal(titleOf({ jobs: ['oil', 'tire-rotation'] }), 'Oil and filter changed, tires rotated');
  assert.equal(titleOf({ jobs: ['oil'], title: 'Annual service' }), 'Annual service, oil and filter changed');
  assert.equal(titleOf({ jobs: ['from-the-future'], text: 'Did a thing\nwith two lines' }), 'Did a thing');
  assert.equal(titleOf({ jobs: [] }), 'Work done');
  assert.equal(nameOf({ symptom: 'brake-squeal' }), 'Squeals when braking');
  assert.equal(nameOf({ symptom: 'from-the-future', text: 'Sings' }), 'Sings');
  assert.equal(askedText({ codes: ['B', '1'] }, modelOf(civic.name)), 'Asked for service: B and 1');
  assert.equal(askedText({ codes: ['oil'] }, modelOf(torrent.name)), 'Light came on: Change engine oil');
  assert.equal(entryText(fill('2026-12-01', 1000, 10.6), 'us', null), 'Filled up: 10.6 gal');
  assert.deepEqual(['A/C serviced', 'Tires rotated', 'ABS light', '12-volt battery replaced'].map(lower), ['A/C serviced', 'tires rotated', 'ABS light', '12-volt battery replaced']);
  assert.deepEqual([onDay('2026-08-28'), onDay('2019')], ['on Aug 28, 2026', 'in 2019']);
  assert.deepEqual(['2026-12-27', '2026-12-26', '2026-12-20', '2026-11-20', '2026-05-01', '2021'].map((day) => agoText(day, TODAY)), ['today', 'yesterday', '7 days ago', '5 weeks ago', '8 months ago', '6 years ago']);
});

test('an entry knows where in the car it was', () => {
  const work = entry(torrent, 'work', '2026-12-01', { jobs: ['oil', 'from-the-future'], places: ['intake-hose', 'from-the-future'] });
  assert.deepEqual(placesIn(work), ['intake-hose', 'oil', 'oil-filter']);
});

test('every kind of entry survives being saved and read', () => {
  const by = 'owner' as const;
  const at = new Date('2026-12-27T18:00:00Z');
  const entries = [
    newEntry('work', torrent.id, { by, on: '2019', jobs: ['oil'], title: 'Oil', doneBy: 'shop', shop: 'Joe’s', cost: { amount: 48.2, currency: 'USD' }, parts: 'PF47', fixes: ['x'] }, at),
    newEntry('noticed', torrent.id, { by, on: '2026-12', symptom: 'brake-squeal', over: { on: '2026-12-27', how: 'fixed' } }, at),
    newEntry('asked', civic.id, { by, on: '2026-12-27', codes: ['B', '1'] }, at),
    newEntry('fuel', torrent.id, { by, on: '2026-12-27', liters: 40.1, full: true }, at),
    newEntry('mileage', torrent.id, { by, on: '2026-12-27', odometer: 190_000 }, at),
    newEntry('to-do', torrent.id, { by, text: 'Order wipers', due: { on: '2027-01-15', odometer: 191_000 } }, at),
    newEntry('plan', torrent.id, { engine: '3.4', use: 'hard', jobs: { oil: { every: { km: 5000 } }, wipers: { off: true } }, later: { recall: { on: '2027-01-15' } } }, at),
  ];
  for (const made of entries) assert.deepEqual(parseRecord(JSON.parse(JSON.stringify(made))), made, made.kind);
  assert.equal(new Set(entries.map(({ id }) => id)).size, entries.length);
  assert.equal(recordId(torrent.id, 'plan', at), '2008-pontiac-torrent/plan');
});

test('nonsense days and amounts are not let in', () => {
  const made = newEntry('mileage', torrent.id, { by: 'owner', on: '2026-12-27', odometer: 190_000 });
  for (const broken of [{ on: '2026-13-01' }, { on: '12/27/2026' }, { odometer: -5 }]) assert.equal(parseRecord({ ...made, ...broken }), null, JSON.stringify(broken));
});

test('a changed entry wins over the old one, even if a clock runs behind', () => {
  const old = newEntry('mileage', torrent.id, { by: 'owner', on: '2026-12-01', odometer: 1 }, new Date('2026-12-27T18:00:00Z'));
  const corrected = changed(old, { odometer: 2 }, new Date('2020-01-01T00:00:00Z'));
  assert.deepEqual([merge([old], [corrected]), merge([corrected], [old])], [[corrected], [corrected]]);
  assert.equal(happenedOn(corrected), '2026-12-01');
});

test('the log is in the order things happened, not in which they were typed', () => {
  const typedLater = newEntry('work', torrent.id, { by: 'owner', on: '2019', jobs: ['coolant'] }, new Date('2026-12-27T19:00:00Z'));
  const recent = newEntry('mileage', torrent.id, { by: 'owner', on: '2026-12-01', odometer: 1 }, new Date('2026-12-01T19:00:00Z'));
  assert.deepEqual(entriesOf([typedLater, torrent, recent, civic], torrent.id), [recent, typedLater]);
});
