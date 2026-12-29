import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountOf, clearFit, fitsOf, fitText, isNone, needsEngine, othersText, saidOf, sharedCars, type Fit } from '../src/core/finder/fits.ts';
import { historyOf, piecesOf } from '../src/core/finder/last.ts';
import { NUMBERS } from '../src/core/finder/numbers.ts';
import { ALL_SUPPLIES, suppliesFor, supplyOf, type SupplyId } from '../src/core/finder/supplies.ts';
import { dueTakes, isPart, noneFor, takesOf } from '../src/core/finder/takes.ts';
import { jobsFor, type JobId } from '../src/core/jobs.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import { newCar, type CarRecord, type Entry } from '../src/core/records.ts';
import { civic, entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const pickup = newCar('2015 Ford F-150');
const now = (car: CarRecord, ...entries: Entry[]): CarNow => carNow(car, [car, ...newestFirst(...entries)], 'us', TODAY);
const engine = (id: string) => entry(torrent, 'plan', '2026-01-01', { engine: id });
const part = (id: SupplyId) => supplyOf(id)!;
const says = (id: SupplyId, { care }: CarNow, job?: JobId) => fitText(part(id), fitsOf(part(id), care, job), 'us');
const last = (id: SupplyId, car: CarNow) => historyOf(part(id), car).last?.text ?? null;
/** Made up, so that no test depends on what a brand sells this year. */
const made = (value: string, more: Partial<Fit> = {}): Fit => ({ value, source: { is: 'catalog', name: 'a catalog', url: 'https://example.com/' }, ...more });

test('as long as nobody said which engine it has, the numbers for both are named', () => {
  const open = now(torrent);
  assert.equal(says('oil-filter', open), 'ACDelco PF47 with the 3.4-liter V6 or ACDelco PF48 with the 3.6-liter V6 (GXP)');
  assert.equal(says('engine-oil', open), 'SAE 5W-30 that meets GM6094M, 4.0 qt with the 3.4-liter V6 or 5.5 qt with the 3.6-liter V6 (GXP)');
  assert.equal(needsEngine(fitsOf(part('oil-filter'), open.care), open.care), true);
  assert.equal(needsEngine(fitsOf(part('air-filter'), open.care), open.care), false);
});

test('once the engine is known, only its own number is left', () => {
  assert.equal(says('oil-filter', now(torrent, engine('3.4'))), 'ACDelco PF47');
  assert.equal(says('engine-oil', now(torrent, engine('3.6'))), '5.5 qt of SAE 5W-30 that meets GM6094M');
  assert.equal(says('spark-plugs', now(torrent, engine('3.4'))), '6 × ACDelco 41-101');
});

test('if only one of several places depends on the engine or the drive, none of them counts as clear', () => {
  const outer = made('MOOG ES1', { name: 'Outer' });
  for (const need of ['the 3.4-liter V6', 'all-wheel drive']) {
    const fits = [outer, made('MOOG EV2', { name: 'Inner', only: [need] })];
    assert.equal(clearFit(part('tie-rod-end'), fits), null);
    assert.equal(fitText(part('tie-rod-end'), fits, 'us'), `MOOG ES1 (outer) or MOOG EV2 (inner) with ${need}`);
    assert.deepEqual(saidOf(part('tie-rod-end'), fits, 'us'), [{ large: 'MOOG ES1', small: 'outer' }, { large: 'MOOG EV2', small: `inner, with ${need}` }]);
    assert.equal(needsEngine(fits, now(torrent).care), need !== 'all-wheel drive');
  }
  assert.equal(clearFit(part('tie-rod-end'), [outer]), 'MOOG ES1');
});

test('what is clear while the engine is open holds for each of the engines', () => {
  const open = now(torrent);
  const known = open.care.model!.engines.map(({ id }) => now(torrent, engine(id)));
  for (const supply of ALL_SUPPLIES) {
    const clear = clearFit(supply, fitsOf(supply, open.care));
    if (clear) for (const { care } of known) assert.equal(clearFit(supply, fitsOf(supply, care)), clear, `${supply.name} with ${care.plan?.engine}`);
  }
});

test('what another brand has for it stands under what it replaces, not as one more thing to buy', () => {
  for (const [name, numbers] of Object.entries(NUMBERS)) {
    const { care } = now(newCar(name));
    for (const { supply, value, insteadOf, amount } of numbers) {
      if (!insteadOf) continue;
      const fits = fitsOf(part(supply), care);
      const own = fits.find((fit) => fit.value === insteadOf && fit.or?.some((other) => other.value === value));
      assert.ok(own, `${value} in place of ${insteadOf}`);
      assert.ok(!fits.some((fit) => fit.value === value), value);
      if (amount) assert.ok(own.amount ?? fits.some(({ tells }) => tells === 'amount'), `${insteadOf} says how many as well`);
    }
  }
});

test('other brands are only told as complete sets', () => {
  const blades = [made('24 in', { name: 'Driver', or: [made('Bosch 24A'), made('Trico 24')] }), made('19 in', { name: 'Passenger', or: [made('Bosch 19A')] })];
  assert.equal(othersText(part('wiper-blades'), blades), 'Bosch 24A (driver) and Bosch 19A (passenger)');
  assert.equal(othersText(part('oil-filter'), [made('ACDelco PF1', { or: [made('ACDelco PF1E'), made('WIX 5')] })]), 'PF1E or WIX 5');
  assert.equal(othersText(part('oil-filter'), [made('ACDelco PF1', { only: ['the 3.4-liter V6'], or: [made('WIX 5')] })]), null, 'nobody knows yet what it would replace');
});

test('a set is bought whole', () => {
  const plugs = [made('NGK 1', { amount: '6' })];
  assert.equal(amountOf(plugs), '6');
  assert.equal(fitText(part('spark-plugs'), plugs, 'us'), '6 × NGK 1');
  assert.deepEqual(saidOf(part('spark-plugs'), plugs, 'us'), [{ large: '6 × NGK 1', small: '' }]);
});

test('what to read out at the counter stands apart from what belongs to it', () => {
  const car = now(torrent, engine('3.4'));
  const said = (id: SupplyId) => saidOf(part(id), fitsOf(part(id), car.care), 'us').map(({ large, small }) => [large, small]);
  assert.deepEqual(said('engine-oil'), [['4.0 qt of SAE 5W-30', 'that meets GM6094M']]);
  assert.deepEqual(said('wiper-blades'), [['24 in', 'driver'], ['19 in', 'passenger']]);
  assert.deepEqual(said('steering-fluid'), [['', 'None. This one has electric steering.']]);
  assert.deepEqual(saidOf(part('oil-filter'), [], 'us'), []);
});

test('the other cars with the same part are told apart only where the places differ', () => {
  const car = (model: string) => [{ make: 'Saturn', model, from: 2008, to: 2010 }];
  assert.deepEqual(sharedCars([made('A', { name: 'Front', sharedWith: car('Vue') }), made('B', { name: 'Rear', sharedWith: car('Vue') })]).map(({ labels }) => labels), [['Front', 'Rear']]);
  const inner = made('C', { name: 'Inner', only: ['the 3.4-liter V6'], sharedWith: car('Ion') });
  assert.deepEqual(sharedCars([made('A', { name: 'Outer', sharedWith: car('Vue') }), inner, made('D')]).map(({ labels }) => labels), [['Outer'], ['Inner, with the 3.4-liter V6']]);
});

test('everything that fits says where that stands', () => {
  for (const car of [now(torrent), now(civic)]) {
    for (const id of ['engine-oil', 'coolant', 'brake-fluid', 'tires'] as const) {
      const fits = fitsOf(part(id), car.care);
      assert.ok(fits.length > 0, id);
      for (const { source } of fits) assert.deepEqual([source.name, source.url.startsWith('https://')], [`the owner’s manual of the ${car.car.name}`, true], id);
    }
  }
});

test('nobody makes up a number for a car whose manual isn’t in Glovebox', () => {
  assert.deepEqual(fitsOf(part('oil-filter'), now(pickup).care), []);
  assert.equal(says('oil-filter', now(pickup)), null);
});

test('a part that this car doesn’t have isn’t looked for', () => {
  const electric = now(torrent, engine('3.4'));
  assert.equal(isNone(fitsOf(part('steering-fluid'), electric.care)), true);
  assert.equal(says('steering-fluid', electric), 'None. This one has electric steering.');
  assert.equal(isNone(fitsOf(part('steering-fluid'), now(torrent).care)), false, 'the other engine has it');
});

test('a job about something that this car doesn’t have is no job for it', () => {
  const electric = now(torrent, engine('3.4'));
  assert.equal(noneFor('steering-fluid', electric)?.supply.id, 'steering-fluid');
  for (const job of jobsFor(electric.looks)) if (job.id !== 'steering-fluid') assert.equal(noneFor(job.id, electric), null, job.id);
  assert.equal(noneFor('steering-fluid', now(torrent)), null, 'the other engine has it');
  assert.equal(noneFor('bulb', now(civic)), null, 'a bulb that only a dealer changes is still there');
});

test('the log knows what was put in last time', () => {
  const car = now(torrent,
    entry(torrent, 'work', '2026-06-20', { jobs: ['oil'], parts: 'Mobil 1 5W-30, 5 qt; oil filter PF47', odometer: miles(113_000) }),
    entry(torrent, 'work', '2026-08-26', { jobs: ['air-filter'], parts: 'STP SA9876' }),
    entry(torrent, 'work', '2026-10-01', { jobs: [], title: 'New alternator' }),
  );
  assert.deepEqual((['engine-oil', 'oil-filter', 'air-filter', 'alternator', 'cabin-filter'] as const).map((id) => last(id, car)), ['Mobil 1 5W-30, 5 qt', 'oil filter PF47', 'STP SA9876', 'New alternator', null]);
});

test('what can’t be told apart is shown whole', () => {
  const car = now(torrent, entry(torrent, 'work', '2026-06-20', { jobs: ['oil'], parts: 'STP S2, Bosch 3323' }));
  assert.deepEqual([historyOf(part('oil-filter'), car).last?.text, historyOf(part('oil-filter'), car).last?.isWhole], ['STP S2, Bosch 3323', true]);
});

test('newer work that doesn’t say what went in is told next to the older one that does', () => {
  const car = now(torrent, entry(torrent, 'work', '2025-06-20', { jobs: ['oil'], parts: 'filter PF47' }), entry(torrent, 'work', '2026-06-20', { jobs: ['oil'] }));
  const { last: older, silent } = historyOf(part('oil-filter'), car);
  assert.deepEqual([older?.text, older?.work.on, silent?.on], ['filter PF47', '2025-06-20', '2026-06-20']);
});

test('a long log doesn’t hold up the page', () => {
  const works = Array.from({ length: 400 }, (_, index) => {
    const day = new Date(Date.UTC(2006, 0, 1 + index * 18)).toISOString().slice(0, 10);
    return entry(pickup, 'work', day, { jobs: ['oil', 'tire-rotation'], parts: `Motorcraft 5W-20, 6 qt; filter lot ${index}; shop supplies` });
  });
  const car = now(pickup, ...works);
  const start = performance.now();
  for (const supply of suppliesFor(car.looks)) historyOf(supply, car);
  // Far more than it needs, and far less than reading every entry anew for each part.
  assert.ok(performance.now() - start < 1500);
});

test('what only says more about a thing isn’t another one', () => {
  assert.deepEqual(piecesOf('Mobil 1 0W-20, 5 qt; oil filter PF47'), ['Mobil 1 0W-20, 5 qt', 'oil filter PF47']);
  assert.deepEqual(piecesOf('2 cans of throttle cleaner\nair filter'), ['2 cans of throttle cleaner', 'air filter']);
  assert.deepEqual(piecesOf('Mobil 1 5W-30, 5 qt 383921, FRAM Oil Filter PH3614'), ['Mobil 1 5W-30, 5 qt 383921', 'FRAM Oil Filter PH3614'], 'with the store’s own number behind it');
  assert.deepEqual(piecesOf('Wiper blade, 24 in, Brake pad set, front, Brake fluid DOT 3, 2 qt'), ['Wiper blade, 24 in', 'Brake pad set, front', 'Brake fluid DOT 3, 2 qt']);
  assert.deepEqual(piecesOf('Front brake pads, ceramic, ATK 1160C; Brake rotor, front BD126153, 2'), ['Front brake pads, ceramic, ATK 1160C', 'Brake rotor, front BD126153, 2'], 'between semicolons, commas are part of it');
});

test('a job names what it takes, with how much of it', () => {
  const car = now(torrent, engine('3.4'));
  const takes = takesOf('oil', car);
  assert.deepEqual(takes.filter(({ when }) => !when).map(({ supply, fits }) => [supply.id, fitText(supply, fits, 'us')]), [['engine-oil', '4.0 qt of SAE 5W-30 that meets GM6094M'], ['oil-filter', 'ACDelco PF47']]);
  assert.deepEqual(takesOf('oil', now(civic)).filter(({ when }) => !when).map(({ supply }) => supply.id), ['engine-oil', 'oil-filter', 'drain-washer'], 'its manual wants a new washer');
});

test('what only some cars of this model have is not taken for granted', () => {
  assert.deepEqual(takesOf('axle-fluid', now(torrent)).map(({ when }) => when), ['Only with all-wheel drive', 'Only with all-wheel drive']);
});

test('the parts for everything that is due stand there by themselves, each once', () => {
  const car = now(torrent, engine('3.4'),
    entry(torrent, 'work', '2025-06-20', { jobs: ['oil'], odometer: miles(105_000) }), entry(torrent, 'mileage', '2026-12-20', { odometer: miles(116_000) }),
  );
  const due = dueTakes(car);
  assert.deepEqual(due.find(({ item }) => item.job.id === 'oil')?.takes.map(({ supply }) => supply.id), ['engine-oil', 'oil-filter']);
  const all = due.flatMap(({ takes }) => takes.map(({ supply }) => supply.id));
  assert.equal(new Set(all).size, all.length);
});

test('a job for the shop asks nobody to buy its parts', () => {
  const car = now(torrent, entry(torrent, 'plan', '2026-12-26', { jobs: { 'brake-fluid': { unknown: true } } }));
  assert.equal(dueTakes(car).some(({ item }) => item.job.id === 'brake-fluid'), false);
});

test('of everything a job needs, only what gets used up is a part', () => {
  const lines = [torrent, civic, pickup].flatMap((car) => jobsFor(now(car).looks)).flatMap(({ needs }) => needs);
  const parts = lines.filter(isPart);
  for (const line of parts) assert.doesNotMatch(line, /wrench|jack|pan|gloves|gauge|rags|screwdriver|funnel/i);
  for (const line of lines.filter((one) => !isPart(one))) assert.doesNotMatch(line, /filter$|^oil|blades$|^new /i);
});
