import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECKS } from '../src/core/checks.ts';
import { clearFit, fitsOf } from '../src/core/finder/fits.ts';
import { ALL_SUPPLIES, supplyOf, type SupplyId } from '../src/core/finder/supplies.ts';
import { partBehind, TOLD_BY_WORDS } from '../src/core/finder/suspects.ts';
import { storeCar, storesFor, wordsFor } from '../src/core/finder/where.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import type { PlaceId } from '../src/core/places.ts';
import { newCar, type CarRecord, type Entry } from '../src/core/records.ts';
import { SYMPTOMS } from '../src/core/symptom-list.ts';
import { civic, entry, newestFirst, TODAY, torrent } from './log.ts';

const now = (car: CarRecord, ...entries: Entry[]): CarNow => carNow(car, [car, ...newestFirst(...entries)], 'us', TODAY);
const part = (id: SupplyId) => supplyOf(id)!;
const known = now(torrent, entry(torrent, 'plan', '2026-01-01', { engine: '3.4' }));
const nickname = newCar('Grandpa’s truck');

test('a store gets the car as far as anybody knows it, and what is open is said', () => {
  assert.deepEqual(storeCar(now(torrent)), { year: '2008', make: 'Pontiac', model: 'Torrent', engine: null });
  assert.deepEqual(storeCar(known), { year: '2008', make: 'Pontiac', model: 'Torrent', engine: '3.4-liter V6' });
  assert.deepEqual(storeCar(now(civic)), { year: '2026', make: 'Honda', model: 'Civic Hybrid' }, 'there is only one engine to choose');
  assert.deepEqual(storeCar(now(nickname)), { year: null, make: null, model: null, engine: null });
  assert.deepEqual(storeCar(now(newCar('2023 Toyota Camry …9852'))), { year: '2023', make: 'Toyota', model: 'Camry', engine: null }, 'no store knows the end of its VIN');
});

test('nothing of the log or of a nickname gets into an address', () => {
  const car = now(nickname, entry(nickname, 'work', '2026-06-20', { jobs: ['oil'], parts: 'Kendall 10W-40; filter PH3614', shop: 'Riverside Garage', cost: { amount: 41, currency: 'USD' } }), entry(nickname, 'note', '2026-07-01', { text: 'Sold by Harper' }));
  for (const wanted of [...ALL_SUPPLIES, 'roof rack']) {
    for (const { link } of storesFor(wanted, car)) assert.doesNotMatch(decodeURIComponent(link), /grandpa|truck|kendall|PH3614|riverside|harper|null|undefined/i);
  }
});

test('the store of a carmaker is only for its own cars', () => {
  const names = (car: CarNow) => storesFor(part('oil-filter'), car).map(({ store }) => store.id);
  assert.ok(names(known).includes('gm-parts') && !names(known).includes('honda-parts'));
  assert.ok(names(now(civic)).includes('honda-parts') && !names(now(civic)).includes('gm-parts'));
  assert.ok(!names(now(nickname)).some((id) => id === 'gm-parts' || id === 'honda-parts'));
});

test('the number of another brand only goes to stores that look for words', () => {
  let count = 0;
  for (const supply of ALL_SUPPLIES) {
    const fits = fitsOf(supply, known.care);
    const clear = clearFit(supply, fits);
    const [brand = '', number] = clear?.split(' ') ?? [];
    if (!number || fits[0]!.source.is === 'manual' || ['ACDelco', 'GM'].includes(brand)) continue;
    count += 1;
    const by = storesFor(supply, known).filter(({ link }) => decodeURIComponent(link).includes(number)).map(({ store }) => store.id);
    assert.ok(by.every((id) => id === 'amazon' || id === 'ebay'), `${clear} at ${by.join()}`);
  }
  assert.ok(count > 0);
});

test('what to type in by hand is what every store knows', () => {
  assert.equal(wordsFor(part('oil-filter'), known), 'ACDelco PF47');
  assert.equal(wordsFor(part('oil-filter'), now(torrent)), 'oil filter', 'as long as nobody knows which of the two');
  assert.equal(wordsFor(part('side-marker-bulb'), known), '194 side marker bulb', 'a bare 194 finds anything');
  assert.equal(wordsFor(part('wiper-blades'), known), 'wiper blades', 'two lengths are two searches');
  assert.equal(wordsFor('roof rack', known), 'roof rack');
});

const behind = (text: string, place: PlaceId | null = null) => partBehind({ text, place }, now(torrent).looks)?.id ?? null;

test('only a cause that calls the part itself bad leads to one', () => {
  assert.equal(behind('The ignition coil itself'), 'ignition-coil');
  assert.equal(behind('The sensor itself', 'cam-sensor'), 'cam-sensor');
  assert.equal(behind('The sensor itself'), null, 'nobody can tell which one');
  for (const text of [...Object.keys(CHECKS), ...TOLD_BY_WORDS].filter((one) => /connector|wire|wiring|fuse|dirt\b|^low\b/i.test(one))) assert.equal(behind(text), null, text);
  assert.equal(partBehind({ text: 'The ignition coil itself', place: null, job: 'spark-plugs' }, now(torrent).looks), null, 'the job leads there already');
});

test('every cause that leads to a part is one that the owner can read', () => {
  const texts = new Set([...Object.keys(CHECKS), ...Object.values(SYMPTOMS).flatMap(({ causes }) => causes.map(({ text }) => text))]);
  for (const text of TOLD_BY_WORDS) assert.ok(texts.has(text), text);
});
