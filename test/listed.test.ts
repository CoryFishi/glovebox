import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../src/core/days.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import { byCar, fileListed } from '../src/core/papers/listed.ts';
import type { Listed } from '../src/core/papers/paper.ts';
import { twinOf } from '../src/core/papers/twins.ts';
import { carFor, tracesIn } from '../src/core/papers/which-car.ts';
import { happenedOn, newPaper, only, parseRecord, type CarRecord, type GloveboxRecord } from '../src/core/records.ts';
import { civic, entry, miles, TODAY, torrent } from './log.ts';

const AT = new Date('2026-12-27T18:00:00Z');
const FILE = `${torrent.id}/20261227T180000Z-paper`;
const usd = (amount: number) => ({ amount, currency: 'USD' });
const now = (car: CarRecord, ...entries: GloveboxRecord[]): CarNow => carNow(car, [car, ...entries], 'us', TODAY);

const fuel = (line: number, on: string, distance: number, filled: object = {}): Listed => ({ kind: 'fuel', line, filled: { on, odometer: miles(distance), liters: 40, full: true, ...filled } });
const work = (line: number, on: string, filled: object = {}): Listed => ({ kind: 'work', line, filled: { on, jobs: ['oil'], ...filled } });
const file = (listed: Listed[], log: CarNow) => {
  const filed = fileListed(listed, [FILE], log, AT);
  for (const one of filed.entries) assert.ok(parseRecord(one), JSON.stringify(one));
  assert.equal(new Set(filed.entries.map(({ id }) => id)).size, filed.entries.length, 'every entry has an id of its own');
  return { ...filed, left: filed.left.map(({ line }) => line) };
};

test('a whole history goes into the log at once, in the order it happened', () => {
  const { entries, added, known, left } = file([fuel(0, '2025-01-04', 140_000), fuel(1, '2025-02-01', 140_300), work(2, '2025-02-01'), fuel(3, '2025-03-01', 140_620)], now(torrent));
  assert.deepEqual([added, known, left], [4, 0, []]);
  assert.ok(entries.every((one) => 'papers' in one && one.papers?.[0] === FILE && !('auto' in one)), 'nobody has to look over hundreds of lines');
  const inOrder = only(entries, 'fuel').sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(inOrder.map(happenedOn), ['2025-01-04', '2025-02-01', '2025-03-01']);
});

test('the same export can be read in again', () => {
  const lines = [fuel(0, '2025-01-04', 140_000), work(1, '2025-02-01', { cost: usd(80) }), { kind: 'note', line: 2, filled: { text: 'New owner', on: '2025-02-02' } }, { kind: 'mileage', line: 3, filled: { on: '2025-02-05', odometer: miles(141_000) } }] satisfies Listed[];
  const first = file(lines, now(torrent)).entries;
  const again = file([...lines, fuel(4, '2025-03-01', 141_620)], now(torrent, ...first));
  assert.deepEqual([again.added, again.known, again.entries.length], [1, 4, 1]);
});

test('entries of the log only get what they lack', () => {
  const own = entry(torrent, 'work', '2025-02-01', { jobs: ['oil'], title: 'Oil at Dusty’s' });
  const { entries, known } = file([work(0, '2025-02-01', { jobs: ['oil'], cost: usd(80), title: 'LOF' })], now(torrent, own));
  assert.equal(known, 1);
  const [filled] = only(entries, 'work');
  assert.deepEqual([filled?.id, filled?.title, filled?.cost, filled?.papers], [own.id, 'Oil at Dusty’s', usd(80), [FILE]]);
});

test('a line that was typed in rounded, or a day off, is the visit of the receipt', () => {
  const own = entry(torrent, 'work', '2025-11-21', { jobs: ['front-pads'], shop: 'Lopez Auto Repair', cost: usd(575.09), auto: { unsure: ['odometer'] } });
  const added = (filled: object, on = '2025-11-22') => file([work(0, on, { jobs: ['front-pads'], shop: 'Lopez', ...filled })], now(torrent, own)).added;
  assert.deepEqual([575, 576, 580, 600].map((amount) => added({ cost: usd(amount) })), [0, 0, 0, 0]);
  assert.deepEqual([575.9, 582, 700].map((amount) => added({ cost: usd(amount) })), [1, 1, 1], 'nobody rounds like that');
  assert.deepEqual([added({ cost: usd(575), jobs: [] }), added({ cost: usd(600), jobs: [] }), added({ cost: usd(575) }, '2025-12-02')], [0, 1, 1]);
  // Two receipts of one day have their cents, so a round sum is another one.
  const paper = newPaper(torrent.id, { by: 'owner', type: 'image/jpeg', hash: 'a' }, AT);
  const onPaper = { ...own, papers: [paper.id] };
  assert.equal(twinOf({ on: '2025-11-21', jobs: ['rear-pads'], shop: own.shop, cost: usd(575) }, undefined, now(torrent, paper, onPaper)), null);

  const [filled] = only(file([work(0, '2025-11-22', { jobs: ['front-pads'], cost: usd(575), odometer: miles(148_356) })], now(torrent, own)).entries, 'work');
  assert.deepEqual([filled?.id, filled?.odometer, filled?.cost, filled?.auto], [own.id, miles(148_356), usd(575.09), {}], 'the list knows what the photo didn’t show');
});

test('a slip of the keys doesn’t bend the mileage', () => {
  const lines = [fuel(0, '2025-01-04', 140_000), fuel(1, '2025-02-01', 1_403_000), fuel(2, '2025-03-01', 140_620), fuel(3, '2025-04-01', 14_090), fuel(4, '2025-05-01', 141_300), fuel(5, '2025-06-01', 1_416_000)];
  const { entries, left } = file([...lines, { kind: 'mileage', line: 6, filled: { on: '2025-05-10', odometer: miles(13_000) } }], now(torrent));
  const wrong = only(entries, 'fuel').filter(({ auto }) => auto?.unsure?.includes('odometer'));
  assert.deepEqual(wrong.map(({ on, odometer }) => [on, odometer]).sort(), [['2025-02-01', undefined], ['2025-04-01', undefined], ['2025-06-01', undefined]]);
  assert.deepEqual(left, [6], 'a mileage alone that can’t be right says nothing');

  const reading = entry(torrent, 'mileage', '2025-03-15', { odometer: miles(120_000) });
  const kept = only(file(lines, now(torrent, reading)).entries, 'fuel').filter(({ odometer }) => odometer !== undefined);
  assert.ok(kept.length > 0);
});

test('days that can’t be are left out', () => {
  const { left, added } = file([work(0, '1926-02-01'), work(1, '2027-02-01'), work(2, '2025-02-30'), work(3, '2025-02')], now(torrent));
  assert.deepEqual([left, added], [[0, 1, 2], 1]);
});

test('ten years of fill-ups take no time', () => {
  const lines = Array.from({ length: 3000 }, (_, index) => fuel(index, addDays('2016-01-01', index), 60_000 + index * 30));
  const start = performance.now();
  assert.equal(file(lines, now(torrent)).added, 3000);
  assert.ok(performance.now() - start < 3000, `${performance.now() - start} ms`);
});

test('each car of a file is found', () => {
  const cars = [now(torrent, entry(torrent, 'mileage', '2026-12-01', { odometer: miles(154_000) })), now(civic)];
  const which = (listed: Listed[], name?: string, inView?: string) => {
    const found = carFor(tracesIn(listed, name), cars, inView);
    return 'car' in found ? found.car.car.id : found.other;
  };
  const lines = [{ ...fuel(0, '2026-10-01', 151_000), car: 'Torrent' }, { ...fuel(1, '2026-10-03', 2000), car: 'My Civic' }, { ...fuel(2, '2026-10-03', 2000), car: 'Honda Civic' }];
  assert.deepEqual([...byCar(lines)].map(([name, own]) => [name, own.length]), [['Torrent', 1], ['My Civic', 1], ['Honda Civic', 1]]);
  assert.equal(which([lines[0]!], 'Torrent', civic.id), torrent.id);
  assert.equal(which([lines[2]!], 'Honda Civic', torrent.id), civic.id);
  assert.equal(which([fuel(0, '2019-10-01', 101_000), fuel(1, '2026-10-01', 151_000)], undefined, civic.id), torrent.id, 'the Civic wasn’t built yet');
  assert.equal(which([fuel(0, '2026-10-01', 151_000)], 'Miata'), 'Miata');
});
