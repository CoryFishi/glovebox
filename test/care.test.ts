import assert from 'node:assert/strict';
import { test } from 'node:test';
import { careOf, dueText, everyText, lastDoneText, servicesOf, sourceText, unrecorded, wishesWith, type Care } from '../src/core/care.ts';
import { addDays, addMonths, daysBetween, formatOn } from '../src/core/days.ts';
import { fromKm, toKm } from '../src/core/format.ts';
import { jobOf, jobsFor } from '../src/core/jobs.ts';
import { looksOf } from '../src/core/looks.ts';
import { contradicts, kmOn, mileageOf } from '../src/core/mileage.ts';
import { factsOf, modelOf, MODELS, nearlyModelOf } from '../src/core/models/index.ts';
import { newCar, type CarRecord, type Entry } from '../src/core/records.ts';
import { checkUp, civic, entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const plan = (car: CarRecord, ...entries: Entry[]): Care => careOf(car, newestFirst(...entries), TODAY);
const item = ({ items }: Care, job: string) => items.find((one) => one.job.id === job)!;
const due = (care: Care, job: string) => dueText(item(care, job), care, 'us');
const state = (care: Care, job: string) => item(care, job).state;

test('days stay on the calendar, whatever the time zone', () => {
  assert.equal(addDays('2026-12-27', 5), '2027-01-01');
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2026-12', 12), '2027-12-01');
  assert.equal(daysBetween('2026-03-01', '2026-02-28'), -1);
  assert.deepEqual(['2026-12-27', '2026-12', '2026'].map(formatOn), ['Dec 27, 2026', 'Dec 2026', '2026']);
});

test('the mileage goes on from the last readings, at the pace of this car', () => {
  const now = mileageOf(newestFirst(entry(torrent, 'mileage', '2026-06-01', { odometer: 180_000 }), entry(torrent, 'mileage', '2026-11-28', { odometer: 187_200 })), TODAY);
  assert.deepEqual([now.pace, now.now, now.assumed], [40, 187_200 + 29 * 40, false]);
  assert.equal(kmOn(now, '2026-08-30'), 183_600);
  assert.equal(kmOn(now, '2026-05-22'), 179_600);
});

test('without two readings weeks apart, the pace is only assumed', () => {
  const once = mileageOf([entry(torrent, 'fuel', '2026-12-20', { liters: 40, full: true, odometer: 190_000 })], TODAY);
  assert.equal(once.assumed, true);
  assert.equal(Math.round(once.now!), 190_370);
  assert.equal(mileageOf([], TODAY).now, null);
});

test('a check-up tells the mileage too, and a slip of the keys does not spoil the plan', () => {
  const entries = newestFirst(
    entry(civic, 'mileage', '2026-10-01', { odometer: 25_000 }), checkUp(civic, '2026-10-05', [], { odometer: 2_600 }), checkUp(civic, '2026-12-21', [], { odometer: 5_400 }),
  );
  assert.deepEqual(mileageOf(entries, TODAY).stands.map(({ km }) => km), [5_400, 2_600]);
});

test('a reading that can’t be right is noticed while it is typed', () => {
  const now = mileageOf(newestFirst(entry(torrent, 'mileage', '2026-06-01', { odometer: 180_000 }), entry(torrent, 'mileage', '2026-11-28', { odometer: 187_200 })), TODAY);
  assert.equal(contradicts(now, { on: TODAY, km: 18_800 })?.km, 187_200, 'a digit too few');
  assert.equal(contradicts(now, { on: TODAY, km: 1_880_000 })?.km, 187_200, 'a digit too many');
  assert.equal(contradicts(now, { on: '2026-08-01', km: 188_000 })?.km, 187_200, 'more than later');
  assert.equal(contradicts(now, { on: '2026-08-01', km: 182_000 }), null);
  assert.equal(contradicts(now, { on: TODAY, km: 188_100 }), null);
});

test('miles survive being stored in kilometers', () => {
  for (let distance = 1; distance < 300_000; distance += 997) assert.equal(fromKm(toKm(distance, 'us'), 'us'), distance);
});

test('a used car without a log is not told that everything is due', () => {
  const care = plan(torrent);
  assert.equal(unrecorded(care).length, 18);
  assert.equal(due(care, 'oil'), 'Not in the log yet');
  // Nobody remembers this one, and it takes ten minutes.
  assert.equal(state(care, 'look-over'), 'due');
});

test('what the owner logged moves the plan', () => {
  const care = plan(
    torrent,
    entry(torrent, 'work', '2026-05-14', { jobs: ['oil', 'tire-rotation', 'brake-check', 'cabin-filter'], odometer: miles(113_100) }),
    entry(torrent, 'work', '2026-08-28', { jobs: ['air-filter'], odometer: miles(115_900) }),
    entry(torrent, 'work', '2019', { jobs: ['coolant'] }),
    entry(torrent, 'mileage', '2026-12-12', { odometer: miles(118_900) }),
  );
  assert.equal(due(care, 'coolant'), 'Due since 2024');
  assert.equal(due(care, 'tire-rotation'), 'Mar 2027, at about 121,000 mi');
  assert.equal(due(care, 'oil'), 'May 2027, or when the car asks');
  assert.equal(due(care, 'cabin-filter'), 'With the next oil change');
  assert.equal(due(care, 'air-filter'), 'At about 166,000 mi');
  assert.deepEqual(servicesOf(care).map(({ id }) => id), ['coolant/due', 'look-over/due']);
});

test('new tires don’t have to be rotated yet', () => {
  const rotation = (...entries: Entry[]) => {
    const care = plan(torrent, entry(torrent, 'work', '2026-10-05', { jobs: ['oil'], odometer: miles(116_000) }), entry(torrent, 'mileage', '2026-12-20', { odometer: miles(118_500) }), ...entries);
    return [state(care, 'tire-rotation'), lastDoneText(item(care, 'tire-rotation'), 'us')];
  };
  const old = entry(torrent, 'work', '2025-06-01', { jobs: ['tire-rotation'], odometer: miles(102_000) });
  assert.deepEqual(rotation(old), ['due', 'Last done Jun 1, 2025 at 102,000 mi']);
  assert.deepEqual(rotation(old, entry(torrent, 'work', '2026-12-14', { jobs: ['new-tires'], odometer: miles(118_300) })), ['later', 'New on Dec 14, 2026 at 118,300 mi']);
});

test('what belongs to the oil change is one service with it', () => {
  const care = plan(
    torrent,
    entry(torrent, 'work', '2025-06-10', { jobs: ['oil', 'cabin-filter', 'hinges', 'seat-belts'], odometer: miles(104_000) }),
    entry(torrent, 'work', '2026-01-08', { jobs: ['oil', 'tire-rotation', 'brake-check'], odometer: miles(109_500) }),
    entry(torrent, 'mileage', '2026-12-20', { odometer: miles(116_000) }),
  );
  const service = servicesOf(care).find(({ id }) => id === 'oil/soon');
  assert.deepEqual(service?.items.map(({ job }) => job.id).sort(), ['brake-check', 'cabin-filter', 'chassis-check', 'cooling-check', 'hinges', 'oil', 'seat-belts', 'tire-rotation']);
  assert.equal(due(care, 'oil'), 'Due in 2 weeks');
});

test('the owner’s own interval, a hard life and a job turned off count', () => {
  const done = entry(torrent, 'work', '2026-06-01', { jobs: ['oil', 'transmission-fluid', 'wipers'], odometer: miles(100_000) });
  const now = entry(torrent, 'mileage', '2026-12-20', { odometer: miles(105_100) });
  const care = plan(torrent, done, now, entry(torrent, 'plan', '2026-06-01', { use: 'hard', jobs: { oil: { every: { km: miles(5000) } }, wipers: { off: true } } }));
  assert.equal(state(care, 'oil'), 'due');
  assert.equal(sourceText(item(care, 'oil')), 'Set by you');
  assert.equal(everyText(item(care, 'oil').every!, 'us'), 'Every 5,000 mi');
  assert.equal(everyText(item(care, 'transmission-fluid').every!, 'us'), 'Every 50,000 mi');
  assert.equal(state(care, 'wipers'), 'off');
  assert.ok(!servicesOf(care).some(({ items }) => items.some(({ job }) => job.id === 'wipers')));
});

test('what nobody can date is due until it is logged', () => {
  const unknown = entry(torrent, 'plan', '2026-12-01', { jobs: { coolant: { unknown: true } } });
  assert.deepEqual([state(plan(torrent, unknown), 'coolant'), due(plan(torrent, unknown), 'coolant')], ['due', 'Never logged']);
  assert.equal(state(plan(torrent, unknown, entry(torrent, 'work', '2026-12-26', { jobs: ['coolant'] })), 'coolant'), 'later');
});

test('a new car counts from the day it was sold, not from its model year', () => {
  assert.equal(state(plan(civic), 'oil'), 'no-record');
  const care = plan(civic, entry(civic, 'plan', '2026-09-01', { since: '2026-08-29' }));
  assert.equal(due(care, 'oil'), 'Aug 2027, or when the car asks');
  assert.equal(due(care, 'brake-fluid'), 'Aug 2029, or when the car asks');
  assert.equal(due(care, 'spark-plugs'), 'When the car shows 4');
  assert.deepEqual(unrecorded(care), []);
});

test('what the display asks for stays open until it is logged', () => {
  const asked = entry(civic, 'asked', '2026-12-01', { codes: ['A', '1'] });
  const open = plan(civic, asked);
  assert.deepEqual(open.asked.map(({ open: jobs }) => jobs), [['oil', 'tire-rotation']]);
  assert.equal(servicesOf(open)[0]?.state, 'asked');

  const half = plan(civic, asked, entry(civic, 'work', '2026-12-07', { jobs: ['oil'] }));
  assert.deepEqual(half.asked.map(({ open: jobs, begun }) => [jobs, begun]), [[['tire-rotation'], true]]);
  assert.deepEqual(plan(civic, asked, entry(civic, 'work', '2026-12-07', { jobs: ['oil', 'tire-rotation'] })).asked, []);
  assert.deepEqual(plan(civic, entry(civic, 'asked', '2026-12-01', { codes: ['A', '1'], over: '2026-12-08' })).asked, []);
  // An oil change from before the car asked doesn't answer it.
  assert.equal(plan(civic, asked, entry(civic, 'work', '2026-11-20', { jobs: ['oil', 'tire-rotation'] })).asked.length, 1);
});

test('a job the owner turned off stays off, even if the display asks for it', () => {
  const entries = [entry(civic, 'asked', '2026-12-01', { codes: ['A', '1'] }), entry(civic, 'plan', '2026-10-01', { jobs: { 'tire-rotation': { off: true } } })];
  const open = plan(civic, ...entries);
  assert.deepEqual(open.asked.map(({ open: jobs, begun }) => [jobs, begun]), [[['oil'], false]]);
  assert.deepEqual([due(open, 'oil'), state(open, 'tire-rotation')], ['The car has asked since Dec 1, 2026', 'off']);
  assert.deepEqual(plan(civic, ...entries, entry(civic, 'work', '2026-12-07', { jobs: ['oil'] })).asked, []);
});

test('a wish changes one job of the plan, and can be taken back', () => {
  const first = entry(torrent, 'plan', '2026-10-01', { engine: '3.4', jobs: { oil: { every: { months: 6 } }, wipers: { off: true } } });
  assert.deepEqual(wishesWith(first, 'oil', { off: true }), { oil: { every: { months: 6 }, off: true }, wipers: { off: true } });
  assert.deepEqual(wishesWith(first, 'wipers', { off: false }), { oil: { every: { months: 6 } } });
  assert.deepEqual(wishesWith(first, 'oil', null), { wipers: { off: true } });
  assert.deepEqual(wishesWith(null, 'coolant', { unknown: true, off: undefined }), { coolant: { unknown: true } });
  assert.deepEqual(wishesWith(first, 'oil', { every: undefined }), { wipers: { off: true } });
});

test('an interval reads like people say it', () => {
  const said = [{ km: miles(5_000), months: 12 }, { months: 12 }, { months: 1 }, { months: 24 }, { km: miles(30_000) }].map((every) => everyText(every, 'us'));
  assert.deepEqual(said, ['Every 5,000 mi or 12 months', 'Every year', 'Every month', 'Every 2 years', 'Every 30,000 mi']);
});

test('a code the model does not know still shows up', () => {
  const care = plan(civic, entry(civic, 'asked', '2026-12-01', { codes: ['6'] }));
  assert.deepEqual(servicesOf(care).map(({ items, asked }) => [items.length, asked?.codes]).at(0), [0, ['6']]);
});

test('any other car gets a plan from rules of thumb, and says so', () => {
  const betsy = newCar('1999 Ford Ranger');
  const care = plan(betsy, entry(betsy, 'work', '2026-12-01', { jobs: ['oil'], odometer: 200_000 }));
  assert.equal(care.model, null);
  assert.equal(sourceText(item(care, 'oil')), 'A common rule, not from the manual');
  assert.ok(care.items.length > 10);
});

test('a model is only taken if the year fits', () => {
  assert.equal(modelOf('My 2008 PONTIAC Torrent (red)')?.name, '2008 Pontiac Torrent');
  assert.equal(modelOf('2026 Honda Civic Sport Hybrid')?.name, '2026 Honda Civic Hybrid');
  for (const other of ['2007 Pontiac Torrent', '2026 Honda Civic', '2019 Honda Civic Hybrid', 'Torrent']) assert.equal(modelOf(other), null, other);
  assert.equal(nearlyModelOf('Pontiac Torrent')?.name, '2008 Pontiac Torrent');
  assert.equal(nearlyModelOf('2007 Pontiac Torrent'), null);
});

test('the facts name the engine as long as nobody knows which one it has', () => {
  const amounts = (engine?: string) => factsOf(modelOf(torrent.name), 'oil', engine).filter(({ name }) => name.startsWith('Amount')).map(({ name, value }) => `${name}: ${value}`);
  assert.deepEqual(amounts(), ['Amount with a new filter, 3.4-liter V6: 4.0 qt (3.8 L)', 'Amount with a new filter, 3.6-liter V6 (GXP): 5.5 qt (5.2 L)']);
  assert.deepEqual(amounts('3.6'), ['Amount with a new filter: 5.5 qt (5.2 L)']);
});

test('every model only speaks of jobs, codes and engines that exist', () => {
  for (const { name, care, display, facts, engines, words, years } of MODELS) {
    const known = new Set(jobsFor(looksOf(newCar(name))).map(({ id }) => id));
    const codes = new Set(display.codes.map(({ id }) => id));
    assert.ok(modelOf(name)?.name === name && words.length > 0 && years.length > 0, name);
    for (const { job, codes: asks = [], every, hard, page } of care) {
      assert.ok(known.has(job), `${name}: a car like this has no job “${job}”`);
      for (const code of asks) assert.ok(display.codes.find(({ id }) => id === code)?.jobs.includes(job), `${name}: code ${code} doesn’t ask for “${job}”`);
      assert.ok(every || hard || asks.length > 0, `${name}: nothing says when “${job}” is due`);
      assert.ok(page !== '', name);
    }
    for (const { jobs } of display.codes) for (const job of jobs) assert.ok(care.some((line) => line.job === job), `${name}: “${job}” is asked for but not in the plan`);
    assert.equal(new Set(care.map(({ job }) => job)).size, care.length, `${name}: a job stands there twice`);
    assert.equal(codes.size, display.codes.length);
    for (const [job, list] of Object.entries(facts)) {
      assert.ok(jobOf(job), job);
      for (const { engine } of list) assert.ok(!engine || engines.some(({ id }) => id === engine), `${name}: no engine “${engine}”`);
    }
  }
});
