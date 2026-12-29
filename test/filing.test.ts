import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDay, lastDayOf } from '../src/core/days.ts';
import type { JobId } from '../src/core/jobs.ts';
import { nameFrom } from '../src/core/name.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import { fileVisit, maybeFixed, type Answers, type Filed } from '../src/core/papers/filing.ts';
import type { Said, Visit } from '../src/core/papers/paper.ts';
import { packed } from '../src/core/papers/pieces.ts';
import { carFor, tracesOf } from '../src/core/papers/which-car.ts';
import { newCar, newPaper, only, parseRecord, type CarRecord, type Entry, type GloveboxRecord } from '../src/core/records.ts';
import { civic, entry, miles, TODAY, torrent } from './log.ts';

const AT = new Date('2026-12-27T18:00:00Z');
const PAPER = `${torrent.id}/20261227T180000Z-paper`;

const clear = <T>(value: T, ...or: T[]): Said<T> => ({ value, from: [], sure: true, ...(or.length > 0 && { or }) });
const dim = <T>(value: T, ...or: T[]): Said<T> => ({ ...clear(value, ...or), sure: false });
const usd = (amount: number) => ({ amount, currency: 'USD' });
const jobs = (...ids: JobId[]) => ids.map((id) => clear(id));

/** A receipt that is easy to read, unless something else is said about it. */
const visit = (filled: Partial<Visit> = {}): Visit => ({
  pages: [0], is: 'work', on: clear('2026-03-14'), odometer: clear(miles(151_204)), shop: clear('Dusty’s 10-Minute Lube'), cost: clear(usd(68.8)), jobs: jobs('oil'), others: [], parts: [], advice: [], ...filled,
});

const now = (car: CarRecord, ...entries: GloveboxRecord[]): CarNow => carNow(car, [car, ...entries], 'us', TODAY);

function filed(paper: Visit, log: CarNow, answers?: Answers): Filed {
  const result = fileVisit(paper, [PAPER], log, AT, answers);
  assert.ok('entries' in result, `asked: ${JSON.stringify(result)}`);
  for (const one of result.entries) assert.ok(parseRecord(one), JSON.stringify(one));
  assert.ok(result.entries.includes(result.entry));
  assert.equal(new Set(result.entries.map(({ id }) => id)).size, result.entries.length, 'every entry has an id of its own');
  return result;
}
const asked = (paper: Visit, log: CarNow, answers?: Answers) => fileVisit(paper, [PAPER], log, AT, answers);
/** What was written, without what every record has. */
function written(one: Entry) {
  const { version: _, id: __, at: ___, car: ____, by: _____, ...rest } = one as Entry & { by?: string };
  return rest;
}

test('days are looked up in the calendar', () => {
  assert.deepEqual(['2026-02-28', '2026-02-29', '2024-02-29', '2026-04-31', '2026-12', '2026-13', '2026', '26-1-1'].map(isDay), [true, false, true, false, true, false, true, false]);
  assert.deepEqual(['2026-02', '2026', '2026-05-04'].map(lastDayOf), ['2026-02-28', '2026-12-31', '2026-05-04']);
});

test('a clear receipt becomes an entry without a question', () => {
  const { entry: work, known, entries } = filed(visit({ jobs: jobs('oil', 'washer-fluid'), parts: [clear('5W-30, 5 qt'), dim('F1lter DL-398O')], advice: [{ text: 'Cabin air filter: dirty, declined', job: 'cabin-filter', from: [] }] }), now(torrent));
  assert.equal(known, false);
  assert.deepEqual(written(work), {
    kind: 'work', on: '2026-03-14', odometer: miles(151_204), jobs: ['oil', 'washer-fluid'], doneBy: 'shop', shop: 'Dusty’s 10-Minute Lube', cost: usd(68.8), parts: '5W-30, 5 qt',
    text: 'The shop said: Cabin air filter: dirty, declined.', papers: [PAPER], auto: {},
  });
  assert.deepEqual(entries.map(({ kind }) => kind), ['work', 'to-do']);
});

test('what wasn’t clear stays out and is named', () => {
  const { entry: work } = filed(visit({ odometer: dim(miles(151_204)), cost: dim(usd(63.8)), shop: dim('Dusly’s 1O-Minute'), jobs: [clear('oil'), dim('front-pads', 'rear-pads')] }), now(torrent));
  assert.deepEqual(written(work), { kind: 'work', on: '2026-03-14', jobs: ['oil'], doneBy: 'shop', shop: 'Dusly’s 1O-Minute', papers: [PAPER], auto: { unsure: ['jobs', 'odometer', 'shop', 'cost'] } });
});

test('a day that isn’t clear is asked for, with what it can be', () => {
  const misread = { ...dim('2026-03-04', '2026-04-03'), from: [{ text: 'O3/04/26', page: 0, x: 0.6, y: 0.1, width: 0.1, height: 0.02, sure: 0.55 }] };
  assert.deepEqual(asked(visit({ on: misread }), now(torrent)), { ask: 'day', choices: ['2026-03-04', '2026-04-03'] });
  const { on: _, ...undated } = visit();
  assert.deepEqual(asked(undated, now(torrent)), { ask: 'day', choices: [] });
  assert.deepEqual(asked(visit({ on: clear('2027-03-14') }), now(torrent)), { ask: 'day', choices: [] }, 'nothing is logged for the future');
  assert.deepEqual(asked(visit({ on: clear('2005-03-14') }), now(torrent)), { ask: 'day', choices: [] }, 'the car wasn’t built yet');
  const { entry: work } = filed(visit({ on: dim('2026-02-30', '2026-02-20') }), now(torrent));
  assert.ok(work.kind === 'work' && work.on === '2026-02-20' && work.auto?.unsure?.includes('on'), 'only one of them is in the calendar');
  assert.ok(filed(undated, now(torrent), { on: '2026-03-15' }).entry.kind === 'work');
});

test('a day that is likely enough is filed and named', () => {
  const read = (sure: number, ...or: string[]) => ({ ...dim('2026-03-04', ...or), from: [{ text: '03/04/26', page: 0, x: 0.6, y: 0.1, width: 0.1, height: 0.02, sure }] });
  for (const on of [read(0.97, '2026-02-28'), read(0.55)]) {
    const { entry: work } = filed(visit({ on }), now(torrent));
    assert.ok(work.kind === 'work');
    assert.deepEqual([work.on, work.auto], ['2026-03-04', { unsure: ['on'] }]);
  }
  assert.deepEqual(asked(visit({ on: read(0.2) }), now(torrent)), { ask: 'day', choices: ['2026-03-04'] });
});

test('a receipt that is mostly unclear isn’t filed on a day that is only likely', () => {
  const on = { ...dim('2026-03-04', '2026-02-28'), from: [{ text: '03/04/26', page: 0, x: 0.6, y: 0.1, width: 0.1, height: 0.02, sure: 0.97 }] };
  const blurred = visit({ on, cost: dim(usd(63.8)), jobs: [clear('oil'), dim('front-pads', 'rear-pads')] });
  assert.deepEqual(asked(blurred, now(torrent)), { ask: 'day', choices: ['2026-03-04', '2026-02-28'] });
  const { entry: work } = filed(blurred, now(torrent), { on: '2026-02-28' });
  assert.ok(work.kind === 'work');
  assert.deepEqual([work.on, work.auto], ['2026-02-28', { unsure: ['jobs', 'cost'] }]);

  const log = entry(torrent, 'work', '2026-03-04', { jobs: ['oil'], shop: 'Dusty’s 10-Minute Lube' });
  assert.equal(filed(blurred, now(torrent, log)).entry.id, log.id, 'the log knows the visit');
});

test('a mileage has to fit the log', () => {
  const log = now(torrent, entry(torrent, 'mileage', '2026-01-10', { odometer: miles(150_000) }), entry(torrent, 'mileage', '2026-06-10', { odometer: miles(153_500) }));
  const read = (odometer: Said<number>) => {
    const { entry: work } = filed(visit({ odometer }), log);
    return work.kind === 'work' && [work.odometer, work.auto?.unsure?.includes('odometer') ?? false];
  };
  assert.deepEqual(read(clear(miles(151_204))), [miles(151_204), false]);
  assert.deepEqual(read(clear(miles(15_120))), [undefined, true], 'a digit is missing');
  assert.deepEqual(read(dim(miles(151_204))), [miles(151_204), false], 'the log expects just that');
  assert.deepEqual(read(dim(miles(161_204), miles(151_204))), [miles(151_204), false], 'only one of the two fits');
  assert.deepEqual(read(dim(miles(151_204), miles(151_804))), [undefined, true], 'both fit');
});

test('work that no job stands for is named in the words of the paper', () => {
  const { entry: work } = filed(visit({ jobs: jobs('air-conditioning', 'spark-plugs'), others: [clear('Left front wheel hub and bearing assembly replaced'), dim('Sh0p supp1ies')] }), now(torrent));
  assert.ok(work.kind === 'work');
  assert.equal(work.title, 'Left front wheel hub and bearing assembly replaced');
  assert.deepEqual([work.jobs, work.auto], [['air-conditioning', 'spark-plugs'], { unsure: ['jobs'] }]);

  const many = Array.from({ length: 5 }, (_, index) => clear(`Part number ${index} of the rear suspension replaced`));
  const { entry: long } = filed(visit({ jobs: [], others: many }), now(torrent));
  assert.ok(long.kind === 'work' && long.title!.length <= 120 && long.text?.includes('Part number 4'), JSON.stringify(long));
});

test('a paper that says nothing for sure is asked about', () => {
  assert.deepEqual(asked(visit({ jobs: [dim('front-pads', 'rear-pads')] }), now(torrent)), { ask: 'work', choices: ['front-pads', 'rear-pads'] });
  const { entry: work } = filed(visit({ jobs: [dim('front-pads', 'rear-pads')] }), now(torrent), { jobs: ['rear-pads'] });
  assert.ok(work.kind === 'work');
  assert.deepEqual([work.jobs, work.auto], [['rear-pads'], {}]);
  assert.deepEqual(asked(visit({ is: 'other', jobs: [] }), now(torrent)), { ask: 'what' });
  assert.equal(filed(visit({ is: 'other', jobs: [] }), now(torrent), { title: 'Window tinted' }).entry.kind, 'work');
});

test('a title from its owner isn’t followed by the same words from the paper', () => {
  const read = visit({ jobs: [], others: [clear('Repair door handle'), clear('A/C')] });
  const titled = (title: string) => {
    const { entry: work } = filed(read, now(torrent), { title });
    return work.kind === 'work' ? [work.title, work.text] : null;
  };
  assert.deepEqual(titled('Repair door handle, A/C'), ['Repair door handle, A/C', undefined]);
  assert.deepEqual(titled('repair door-handle'), ['repair door-handle, A/C', undefined]);
  assert.deepEqual(titled('Machine shop'), ['Machine shop, Repair door handle, A/C', undefined]);
});

test('a job this car can’t have is told, but doesn’t count in its plan', () => {
  const electric = { ...newCar('2023 Tesla Model 3'), looks: { body: 'sedan', engine: 'four', paint: '#888888', electric: true } };
  const { entry: work } = filed(visit({ on: clear('2026-03-14'), jobs: jobs('tire-rotation', 'oil') }), now(electric));
  assert.ok(work.kind === 'work');
  assert.deepEqual([work.jobs, work.title], [['tire-rotation'], 'Oil and filter changed']);
});

test('a receipt for work that is in the log already goes to it and fills its gaps', () => {
  const own = entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], title: 'Oil at Dusty’s', cost: usd(70) });
  const { entry: work, known, entries } = filed(visit({ jobs: jobs('oil', 'tire-pressure') }), now(torrent, own));
  assert.equal(known, true);
  assert.equal(entries.length, 1);
  assert.deepEqual(written(work), {
    kind: 'work', on: '2026-03-14', jobs: ['oil', 'tire-pressure'], title: 'Oil at Dusty’s', cost: usd(70), odometer: miles(151_204), doneBy: 'shop', shop: 'Dusty’s 10-Minute Lube', papers: [PAPER],
  }, 'the owner’s words stay, and an entry of the owner’s isn’t marked');
  assert.equal(work.id, own.id);
});

test('doubles are told from visits that only look alike', () => {
  const isKnown = (own: Entry, paper: Partial<Visit> = {}) => filed(visit(paper), now(torrent, own)).known;
  const work = (on: string, filled: object = {}) => entry(torrent, 'work', on, { jobs: ['oil'], ...filled });
  assert.equal(isKnown(work('2026-03')), true, 'only the month was known');
  assert.equal(isKnown(work('2026')), true, 'or the year');
  assert.equal(isKnown(work('2026', { cost: usd(41) })), false, 'but another sum is another visit');
  assert.equal(isKnown(work('2026-03-16', { cost: usd(68.8) })), true, 'the bill came later');
  assert.equal(isKnown(work('2026-03-16')), true);
  assert.equal(isKnown(work('2026-03-16', { cost: usd(41) })), false);
  assert.equal(isKnown(work('2026-03-25', { cost: usd(68.8) })), false, 'the same price again');
  assert.equal(isKnown(work('2026-03-14', { jobs: ['front-pads'], shop: 'Dustys 10 Minute Lube', cost: usd(300) })), false, 'two invoices from one day');
  assert.equal(isKnown(work('2026-03-14', { jobs: ['front-pads'], shop: 'Dustys 10 Minute Lube' })), true);
  assert.equal(isKnown(work('2026-03-14', { jobs: ['wipers'] })), false, 'done at home on the same day');
});

test('another photo of the same invoice is known by its number', () => {
  const read = packed([{ text: 'Invoice # 0118-226093', page: 0, x: 0, y: 0, width: 0.3, height: 0.02 }]);
  const paper = newPaper(torrent.id, { by: 'owner', type: 'image/webp', hash: 'a', read }, new Date('2026-12-01T10:00:00Z'));
  const first = { ...entry(torrent, 'work', '2026-02-20', { jobs: ['washer-fluid'] }), papers: [paper.id] };
  const { entry: work, known } = filed(visit({ number: clear('0118-226093') }), now(torrent, paper, first));
  assert.equal(known, true);
  assert.ok(work.kind === 'work');
  assert.deepEqual(work.papers, [paper.id, PAPER]);
  assert.equal(filed(visit({ number: clear('0118-22609') }), now(torrent, paper, first)).known, false);
});

test('a receipt whose day can’t be read is known by its number, or by the mileage and the sum', () => {
  const read = packed([{ text: 'Invoice # 0118-226093', page: 0, x: 0, y: 0, width: 0.3, height: 0.02 }]);
  const paper = newPaper(torrent.id, { by: 'owner', type: 'image/webp', hash: 'a', read }, new Date('2026-12-01T10:00:00Z'));
  const work = (filled: object = {}) => entry(torrent, 'work', '2026-02-20', { jobs: ['oil'], ...filled });
  const onIt = (filled: object = {}) => ({ ...work(filled), papers: [paper.id] });
  const { on: _, number: __, ...bare } = visit();
  const numbered = { ...bare, number: clear('0118-226093') };
  const dayIn = (receipt: Visit, ...log: GloveboxRecord[]) => {
    const result = asked(receipt, now(torrent, paper, ...log));
    return 'entry' in result ? [result.known, 'on' in result.entry && result.entry.on] : 'ask' in result && result.ask;
  };
  const isKnown = [true, '2026-02-20'];

  assert.deepEqual(dayIn(numbered, onIt()), isKnown);
  for (const heading of ['Invoice', 'Invoice #', 'Invoice No', 'Invoice No.', 'RO #', 'Invoice / Receipt #']) {
    assert.deepEqual(dayIn(numbered, work({ text: `${heading}: 0118-226093` })), isKnown, `a line of a list with “${heading}”`);
  }
  assert.deepEqual(dayIn(numbered, onIt({ jobs: ['wipers'], cost: usd(68.8), shop: 'Rim' })), isKnown);
  assert.deepEqual(dayIn({ ...numbered, on: { ...dim('2026-08-20'), from: [{ text: '08/20/26', page: 0, x: 0.6, y: 0.1, width: 0.1, height: 0.02, sure: 0.55 }] } }, onIt()), isKnown, 'it counts more than a day that is only likely');
  assert.equal(dayIn(numbered, onIt({ cost: usd(41) })), 'day', 'another sum is another visit');
  assert.equal(dayIn(numbered, onIt({ shop: 'Rim' })), 'day', 'another shop can have the same number');
  assert.equal(dayIn(numbered, onIt(), { ...entry(torrent, 'work', '2026-05-02', { jobs: ['oil'], text: 'Invoice: 0118-226093' }) }), 'day', 'nobody knows which of the two');
  assert.equal(dayIn({ ...bare, number: dim('0118-226093') }, onIt()), 'day');
  assert.equal(dayIn({ ...bare, number: clear('226') }, work({ text: 'Invoice: 226' })), 'day');

  const same = { odometer: miles(151_204), cost: usd(68.8) };
  assert.deepEqual(dayIn(bare, work(same)), isKnown);
  assert.equal(dayIn(bare, work({ ...same, odometer: miles(148_000) })), 'day', 'the same price again');
  assert.equal(dayIn({ ...bare, odometer: dim(miles(151_204)) }, work(same)), 'day');
});

test('a better photo settles what the first one left open', () => {
  const first = { ...entry(torrent, 'work', '2026-03-14', { jobs: ['oil'] }), papers: ['x/1'], auto: { unsure: ['cost', 'odometer'] } };
  const { entry: work } = filed(visit({ odometer: dim(1) }), now(torrent, first));
  assert.ok(work.kind === 'work');
  assert.deepEqual([work.cost, work.auto], [usd(68.8), { unsure: ['odometer'] }]);
});

test('what the shop advised goes on the list, unless it is settled or known', () => {
  const advice: Visit['advice'] = [
    { text: 'Rear struts leaking, replace both, $892.40', from: [] },
    { text: 'Serpentine belt cracked', job: 'drive-belt', from: [] },
    { text: 'Tires 4/32, plan on new tires this fall', job: 'new-tires', from: [] },
    { text: 'Next service due 06/14/2026 or 156,204 miles', job: 'oil', from: [] },
    { text: 'Tra1ler h1tch l00se', from: [{ text: '', page: 0, x: 0, y: 0, width: 0, height: 0, sure: 0.4 }] },
  ];
  const texts = (log: CarNow, paper: Partial<Visit> = {}) => filed(visit({ advice, ...paper }), log).entries.flatMap((one) => (one.kind === 'to-do' ? one.text : []));
  const struts = 'Rear struts leaking, replace both, $892.40\nThe shop said so on Mar 14, 2026.';
  assert.deepEqual(texts(now(torrent)), [struts, 'Replace the drive belt\nThe shop said on Mar 14, 2026: Serpentine belt cracked.', 'Put on new tires\nThe shop said on Mar 14, 2026: Tires 4/32, plan on new tires this fall.']);
  assert.deepEqual(texts(now(torrent, entry(torrent, 'work', '2026-08-01', { jobs: ['new-tires'] }), entry(torrent, 'to-do', '2026-05-01', { text: 'New belt', job: 'drive-belt' }))), [struts]);
  assert.deepEqual(texts(now(torrent), { on: clear('2025-05-02') }).map((text) => text.split('\n')[0]), ['Replace the drive belt', 'Put on new tires'], 'the log would show that a job was done since');
  assert.deepEqual(texts(now(torrent), { on: clear('2023-05-02') }), [], 'old advice is history');
});

/** The reminders of a visit on March 14, 2026, at 151,204 miles. */
const reminders = (advice: Visit['advice'], log = now(torrent), paper: Partial<Visit> = {}) =>
  filed(visit({ advice, ...paper }), log).entries.flatMap((one) => (one.kind === 'to-do' ? { text: one.text.split('\n')[0], ...(one.due?.on && { on: one.due.on }), ...(one.due?.odometer && { miles: Math.round(one.due.odometer / 1.609344) }) } : []));

test('a reminder says when, counted from the visit', () => {
  const cases: [advised: string, job: JobId | undefined, ...reminders: ReturnType<typeof reminders>][] = [
    ['Recommended, not done today: Rear brake shoes at 3 mm, replace within 5,000 miles.', 'rear-pads', { text: 'Replace the rear brake pads or shoes', miles: 156_204 }],
    ['Rear brakes due in 3-5k miles', 'rear-pads', { text: 'Replace the rear brake pads or shoes', miles: 154_204 }],
    ['Next wax in about 4 months.', undefined, { text: 'Next wax', on: '2026-07-14' }],
    ['Check fluid again at 194,000 or in 3 years.', undefined, { text: 'Check fluid again', on: '2029-03-14', miles: 194_000 }],
    ['Battery weak, replace before winter, in 6 months or 5,000 mi', 'battery', { text: 'Replace the 12-volt battery', on: '2026-09-14', miles: 156_204 }],
    ['Hub bearing noisy, good for another 2,000 miles', undefined, { text: 'Hub bearing noisy', miles: 153_204 }],
    ['Timing cover seeps, look at it at 160K', undefined, { text: 'Timing cover seeps, look at it', miles: 160_000 }],
    ['Left front CV axle boot starting to crack.', undefined, { text: 'Left front CV axle boot starting to crack' }],
    ['The front pads have about 40% left', 'front-pads', { text: 'The front pads have about 40% left' }],
    ['Left rear tire at 3/32', 'new-tires', { text: 'Put on new tires' }],
    ['Balance the wheels every 6,000 mi, declined, $54.99', 'wheel-balance', { text: 'Have the wheels balanced' }],
    ['Registration 01/31/2027', 'registration', { text: 'Renew the registration', on: '2027-01-31' }],
    ['Inspection expires: 02/2027', 'inspection', { text: 'Get the inspection or emissions test', on: '2027-02' }],
    ['Expires 04/30/2026', 'insurance'],
    ['Renew your insurance', 'insurance'],
    ['Lug nuts must be retightened after 50 miles', undefined],
  ];
  for (const [text, job, ...expected] of cases) assert.deepEqual(reminders([{ text, job, from: [] }]), expected, text);
});

test('a day on a paper is read the way the paper writes its own', () => {
  const advice = [{ text: 'Registration 03/02/2027', job: 'registration' as const, from: [] }];
  const printed = (text: string) => ({ ...clear('2026-03-14'), from: [{ text, page: 0, x: 0, y: 0, width: 0, height: 0 }] });
  assert.deepEqual(reminders(advice, now(torrent), { on: printed('Date 03/14/2026') }).map(({ on }) => on), ['2027-03-02']);
  assert.deepEqual(reminders(advice, now(torrent), { on: printed('Date 14/03/2026') }).map(({ on }) => on), ['2027-02-03']);
});

test('the newest word of a shop counts', () => {
  const [first, last] = ['Rear shoes at 4 mm, replace within 10,000 miles', 'Rear shoes at 2 mm, replace now'].map((text) => [{ text, job: 'rear-pads' as const, from: [] }]);
  const before = filed(visit({ advice: first!, on: clear('2025-09-01'), odometer: clear(miles(147_000)) }), now(torrent)).entries;
  const [reminder] = only(before, 'to-do');
  const { entries } = fileVisit(visit({ advice: last! }), ['x/2'], now(torrent, ...before), AT) as Filed;
  assert.deepEqual(only(entries, 'to-do'), [{ ...reminder, text: 'Replace the rear brake pads or shoes\nThe shop said on Mar 14, 2026: Rear shoes at 2 mm, replace now.', papers: ['x/2'], at: entries[1]!.at }]);
  const log = now(torrent, ...entries);
  assert.deepEqual(only((fileVisit(visit({ advice: first!, on: clear('2025-10-01'), odometer: clear(miles(148_000)) }), ['x/3'], log, AT) as Filed).entries, 'to-do'), [], 'an older receipt has nothing to add');
  const own = { ...reminder!, auto: { touched: true } };
  assert.deepEqual(reminders(last!, now(torrent, ...before.map((one) => (one.id === own.id ? own : one)))), [], 'its owner has written it');
});

test('work ticks off what was on the list for it', () => {
  const todo = (on: string, filled: object = {}) => entry(torrent, 'to-do', on, { text: 'Oil', job: 'oil', ...filled });
  const ticked = (one: Entry, paper: Partial<Visit> = {}, ...others: GloveboxRecord[]) => filed(visit(paper), now(torrent, one, ...others)).entries.flatMap((made) => (made.kind === 'to-do' ? made.done : []));
  assert.deepEqual(ticked(todo('2026-03-01')), ['2026-03-14']);
  assert.deepEqual(ticked(todo('2026-05-01')), [], 'it was put on the list later');
  assert.deepEqual(ticked(todo('2026-03-01', { due: { on: '2026-09' } })), [], 'it is meant for the next time');
  assert.deepEqual(ticked(todo('2026-03-01', { due: { odometer: miles(156_000) } })), []);
  assert.deepEqual(ticked(todo('2026-03-01', { job: 'wipers' })), []);
  const older = { ...entry(torrent, 'work', '2026-02-02', { jobs: ['tire-rotation'] }), papers: ['x/old'] };
  assert.deepEqual(ticked({ ...todo('2026-12-27'), papers: ['x/old'] }, {}, older), ['2026-03-14'], 'an older receipt put it there today');
});

test('an estimate never counts as done', () => {
  const offer = visit({ is: 'estimate', on: clear('2026-11-02'), jobs: [], meant: ['front-pads', 'brake-fluid'], cost: clear(usd(412)) });
  assert.deepEqual(asked(offer, now(torrent)), { ask: 'done' });
  const done = entry(torrent, 'work', '2026-11-20', { jobs: ['front-pads'], cost: usd(390) });
  const known = filed(offer, now(torrent, done));
  assert.deepEqual([known.known, known.entry.id, known.entry.kind === 'work' && known.entry.cost], [true, done.id, usd(390)]);

  const listed = filed(offer, now(torrent), { done: false }).entries;
  assert.deepEqual(listed.map((one) => one.kind === 'to-do' && [one.job, one.text]), [
    ['front-pads', 'Replace the front brake pads\nEstimate from Dusty’s 10-Minute Lube: $412.'], ['brake-fluid', 'Change the brake fluid\nEstimate from Dusty’s 10-Minute Lube: $412.'],
  ]);
  assert.deepEqual(asked(offer, now(torrent), { done: true }), { ask: 'day', choices: ['2026-11-02'] }, 'the day of the offer isn’t the day of the work');
  const { entry: work } = filed(offer, now(torrent), { done: true, on: '2026-11-20' });
  assert.ok(work.kind === 'work');
  assert.deepEqual([work.jobs, work.cost, work.on], [['front-pads', 'brake-fluid'], undefined, '2026-11-20']);
  assert.deepEqual(asked({ ...offer, on: clear('2024-11-02') }, now(torrent)), { kept: true });
});

test('an estimate goes to the work that it became, and not to what another shop has done', () => {
  const others = [clear('Front struts replaced')];
  const offer = visit({ is: 'estimate', on: clear('2026-11-02'), jobs: [], meant: ['alignment'], others, cost: clear(usd(912)), number: clear('6618') });
  const done = (filled: object) => entry(torrent, 'work', '2026-11-20', { jobs: ['alignment'], ...filled });
  assert.deepEqual(asked(offer, now(torrent, done({ shop: 'True Track Alignment' }))), { ask: 'done' });
  const known = (paper: Visit, work: Entry) => filed(paper, now(torrent, work)).entry.id === work.id;
  assert.ok(known(offer, done({ shop: 'Dusty’s' })));
  assert.ok(known({ ...offer, others: [] }, done({ shop: 'True Track Alignment' })), 'somebody else has done all of it');
  assert.ok(known(offer, entry(torrent, 'work', '2026-11-20', { jobs: [], title: 'Struts', shop: 'Dusty’s 10-Minute Lube', text: 'Invoice 6618' })), 'the shop has given both the same number');
});

test('new tires settle the reminder to rotate or balance them', () => {
  const todo = entry(torrent, 'to-do', '2026-02-01', { text: 'Rotate the tires', job: 'tire-rotation' });
  const { entries } = filed(visit({ jobs: jobs('new-tires') }), now(torrent, todo));
  assert.deepEqual(only(entries, 'to-do').map(({ id, done }) => [id, done]), [[todo.id, '2026-03-14']]);
  assert.deepEqual(reminders([{ text: 'Rotate the tires', job: 'tire-rotation', from: [] }], now(torrent), { jobs: jobs('new-tires') }), []);
});

test('bought parts belong to the work they were for', () => {
  const bill = visit({ is: 'parts', on: clear('2026-02-07'), shop: clear('Parts Barn'), cost: clear(usd(217.82)), jobs: [], meant: ['battery'], parts: [clear('Duralife Gold battery H6 AGM')] });
  const own = entry(torrent, 'work', '2026-02-08', { jobs: ['battery'], doneBy: 'owner' });
  const known = filed(bill, now(torrent, own));
  assert.deepEqual(written(known.entry), { kind: 'work', on: '2026-02-08', jobs: ['battery'], doneBy: 'owner', parts: 'Duralife Gold battery H6 AGM', cost: usd(217.82), papers: [PAPER] });
  assert.deepEqual(asked(bill, now(torrent)), { ask: 'fitted' });
  assert.deepEqual(written(filed(bill, now(torrent), { done: true }).entry), {
    kind: 'work', on: '2026-02-07', jobs: ['battery'], doneBy: 'owner', cost: usd(217.82), parts: 'Duralife Gold battery H6 AGM', text: 'Parts from Parts Barn.', papers: [PAPER], auto: {},
  });
  const later = filed(bill, now(torrent), { done: false }).entry;
  assert.deepEqual([later.kind, later.kind === 'to-do' && later.job], ['to-do', 'battery']);
  assert.deepEqual(asked({ ...bill, meant: [] }, now(torrent)), { ask: 'work', choices: [] });
});

test('a fuel receipt becomes a fill-up', () => {
  const bill = visit({ is: 'fuel', jobs: [], liters: clear(38.2), cost: clear(usd(31.4)), shop: clear('Prairie Fuel') });
  assert.deepEqual(written(filed(bill, now(torrent)).entry), {
    kind: 'fuel', on: '2026-03-14', odometer: miles(151_204), liters: 38.2, full: false, cost: usd(31.4), text: 'Prairie Fuel', papers: [PAPER], auto: { unsure: ['full'] },
  });
  const fill = (on: string) => entry(torrent, 'fuel', on, { liters: 40, full: true });
  const { entry: usual } = filed(bill, now(torrent, fill('2026-01-01'), fill('2026-01-20')));
  assert.ok(usual.kind === 'fuel' && usual.full, 'this owner always fills it up');
  const same = entry(torrent, 'fuel', '2026-03-14', { liters: 38.1, full: true });
  const known = filed(bill, now(torrent, same));
  assert.ok(known.known && known.entry.kind === 'fuel' && known.entry.full && known.entry.auto === undefined);
  const { liters: _, ...unread } = bill;
  assert.deepEqual(asked(unread, now(torrent)), { ask: 'fuel' });
});

test('work may be what an open problem was waiting for', () => {
  const squeal = entry(torrent, 'noticed', '2026-02-20', { symptom: 'brake-squeal' });
  const later = entry(torrent, 'noticed', '2026-08-20', { symptom: 'brake-squeal' });
  const log = now(torrent, squeal, later);
  const { entry: work } = filed(visit({ jobs: jobs('front-pads') }), log);
  assert.ok(work.kind === 'work');
  assert.deepEqual(maybeFixed(work, log).map(({ id }) => id), [squeal.id]);
  assert.equal(work.fixes, undefined, 'only the owner can say so');
});

test('the car on the paper is found', () => {
  const cars = [now(torrent, entry(torrent, 'mileage', '2026-12-01', { odometer: miles(154_000) })), now(civic, entry(civic, 'mileage', '2026-12-01', { odometer: miles(3000) }))];
  const which = (filled: Partial<Visit>, inView?: string, garage = cars) => {
    const { odometer: _, ...bare } = visit();
    const found = carFor(tracesOf({ ...bare, ...filled }), garage, inView);
    return 'car' in found ? found.car.car.name : [found.other, ...found.choices];
  };
  const named = (year: string | undefined, make: string | undefined, model: string | undefined) => ({ car: { ...(year && { year }), ...(make && { make }), ...(model && { model }), from: [] } });
  assert.equal(which(named('2008', 'PONTIAC', 'TORRENT AWD')), torrent.name);
  assert.equal(which(named(undefined, 'HONDA', 'CIVIC'), torrent.id), civic.name, 'whatever was in view');
  assert.equal(which(named('2027', 'Honda', 'Civic Sport')), civic.name, 'a digit is misread');
  assert.equal(which(named(undefined, 'PONT', undefined)), torrent.name);
  assert.deepEqual(which(named('2012', 'HONDA', 'CR-V EX'), civic.id), ['2012 Honda CR-V EX', civic.id, torrent.id]);
  assert.deepEqual(which(named('2015', 'HONDA', 'CIVIC'), civic.id)[0], '2015 Honda Civic', 'an earlier car of the same model');

  assert.deepEqual(which({}), [undefined, torrent.id, civic.id], 'nothing tells them apart');
  assert.equal(which({}, civic.id), civic.name);
  assert.equal(which({ on: clear('2019-05-01') }), torrent.name, 'the Civic wasn’t built yet');
  assert.equal(which({ on: clear('2026-12-10'), odometer: clear(miles(154_300)) }, civic.id), torrent.name, 'by its mileage');
  assert.equal(which({ on: clear('2026-12-10'), odometer: clear(miles(3400)) }), civic.name);
  assert.deepEqual(which({ on: clear('2026-12-10'), odometer: clear(miles(80_000)) }, torrent.id), [undefined, torrent.id, civic.id], 'it fits neither');

  const [first] = cars;
  assert.equal(which({}, undefined, [first!]), torrent.name, 'it is the only one');
  assert.deepEqual(which(named('2019', 'Honda', 'Odyssey'), undefined, [first!]), ['2019 Honda Odyssey', torrent.id]);
  const withVin = cars.map((one) => ({ ...one, car: { ...one.car, vinEnd: one.car.id === civic.id ? '0417' : '1234' } }));
  assert.equal(which({ vinEnd: clear('0417') }, torrent.id, withVin), civic.name);
  assert.deepEqual(which({ vinEnd: clear('9999') }, torrent.id, withVin), [undefined, torrent.id, civic.id], 'neither of them');
});

test('two cars of the same model are told apart by their papers', () => {
  const [mine, hers] = [newCar('2023 Toyota Camry'), newCar('2023 Toyota Camry …9852')];
  const saying = (car: CarRecord, ...texts: string[]) =>
    newPaper(car.id, { by: 'owner', type: 'image/jpeg', hash: texts.join(), pages: 1, read: packed(texts.map((text, line) => ({ text, page: 0, x: 0.1, y: 0.1 + line / 10, width: 0.4, height: 0.02 }))) }, AT);
  const which = (garage: CarNow[], vinEnd?: string, year = '2023') => {
    const { odometer: _, ...bare } = visit({ on: clear('2026-03-14'), car: { year, make: 'TOYOTA', model: 'CAMRY LE', from: [] }, ...(vinEnd && { vinEnd: clear(vinEnd) }) });
    const found = carFor(tracesOf(bare), garage);
    return 'car' in found ? found.car.car.name : (found.other ?? 'asks');
  };
  const known = now(mine, saying(mine, 'VIN ending in 4731', 'VISA …1180'));
  assert.equal(which([known], '4731'), mine.name);
  assert.equal(which([known]), mine.name, 'nothing says that it is another one');
  for (const end of ['9852', '1180']) assert.equal(which([known], end), `2023 Toyota Camry LE`, 'the name is still free');
  const { car: _, ...unnamed } = visit({ vinEnd: clear('9852') });
  assert.ok('ask' in carFor(tracesOf(unnamed), [known]), 'even if it is the only car');
  assert.equal(which([now(mine, saying(mine, 'Serial number …4731'))], '4731'), mine.name);
  assert.equal(which([now(mine, saying(mine, 'Payment …5643'))], '4731'), mine.name, 'only a paper that names a VIN has one');

  const both = [known, now(hers)];
  assert.deepEqual([which(both, '4731'), which(both, '9852'), which(both)], [mine.name, hers.name, 'asks']);
  const moved = saying(hers, 'VIN ending in 4731');
  assert.equal(which([now(mine), now(hers, moved)], '4731'), hers.name, 'its owner has said so');

  const older = newCar('2022 Toyota Camry');
  assert.equal(which([now(mine), now(older)], undefined, '2022'), older.name);
  assert.equal(which([now(mine)], undefined, '2022'), mine.name, 'a digit is misread');
});

test('a car gets a name out of capitals', () => {
  assert.deepEqual([nameFrom({ year: '2012', make: 'HONDA', model: 'CR-V EX' }), nameFrom({ make: 'CHEVROLET', model: 'SILVERADO 1500 LT' }), nameFrom({ model: 'Torrent' }), nameFrom({ year: '2019', make: 'TOYOTA', model: 'RAV4 HYBRID' })], [
    '2012 Honda CR-V EX', 'Chevrolet Silverado 1500 LT', 'Torrent', '2019 Toyota RAV4 Hybrid',
  ]);
});
