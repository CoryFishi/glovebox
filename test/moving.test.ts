import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundTo, goingAlong, movedAlong, type Move } from '../src/core/papers/moving.ts';
import { cameIn, changed, freeMoment, newEntry, newPaper, papersIn, type Entry, type GloveboxRecord, type Paper, type Todo, type Work } from '../src/core/records.ts';
import { civic, entry, miles, torrent } from './log.ts';
import { about, beside, inTwo, openBox, paperOf, pdf, photo, receipt, sumOf, today, type Box, type Told } from './papers-help.ts';

/** A paper that is about the other car goes there, with everything that was made from it. */

const pads: Told = { shop: 'earl', on: '2026-05-20', number: '3318', lines: [['Replace front brake pads', 189]] };
const oil: Told = { on: '2026-03-14', number: '0118-226093', car: '2008 Pontiac Torrent', miles: 151_204, lines: [['Conventional oil & filter change', 58.48]] };
const tires: Told = { shop: 'rim', on: '2026-12-05', number: '1407791206', car: '2026 Honda Civic Hybrid', miles: 11_046, lines: [['Rotate tires', 25]] };

/** As Glovebox makes it from a paper. */
const madeFrom = (paper: Paper, filled: Partial<Work> & Pick<Work, 'on' | 'jobs'>, after = 0): Work =>
  newEntry('work', paper.car, { by: 'owner', doneBy: 'shop', ...filled, papers: [paper.id], auto: {} } as never, new Date(cameIn(paper) + after * 1000)) as Work;

/** Moves a paper of the Torrent to the Civic, and gives back both logs. */
function moved(paper: Paper, here: readonly GloveboxRecord[], there: readonly GloveboxRecord[] = []) {
  const [from, to] = [today(torrent, ...here), today(civic, ...there)];
  const along = goingAlong(paper, from);
  const papers: Move['papers'] = new Map(along.papers.map((one) => [one.id, copyOf(one, along.papers)]));
  const { saved, gone } = movedAlong(along, { from, to, papers, about });
  const left = new Map([...here, ...there].filter(({ id }) => !gone.some((one) => one.id === id)).map((record) => [record.id, record]));
  for (const record of saved) left.set(record.id, record);
  const all = [...left.values()];
  assert.equal(all.length, new Set(all.map(({ id }) => id)).size);
  for (const record of all) if (record.kind !== 'car' && record.kind !== 'paper') assert.ok(papersIn(record).every((id) => all.some((one) => one.id === id && one.kind === 'paper' && one.car === record.car)), 'its papers are at the same car');
  const of = (car: string) => all.filter((record): record is Entry | Paper => record.kind !== 'car' && record.car === car);
  return { here: of(torrent.id), there: of(civic.id) };
}

/** Its record at the other car. */
function copyOf(paper: Paper, all: readonly Paper[]): Paper {
  const { version: _, kind: __, id: ___, at: ____, car: _____, with: first, ...told } = paper;
  const others = all.slice(0, all.indexOf(paper)).map(({ id }) => ({ id: id.replace(torrent.id, civic.id) }) as Paper);
  return newPaper(civic.id, { ...told, ...(first && { with: first.replace(torrent.id, civic.id) }) }, freeMoment(others, 'paper', civic.id, new Date(cameIn(paper))));
}

const worksIn = (records: readonly GloveboxRecord[]) => records.filter((record): record is Work => record.kind === 'work');
const todosIn = (records: readonly GloveboxRecord[]) => records.filter((record): record is Todo => record.kind === 'to-do');

test('what its owner has changed goes along as they left it', async () => {
  const paper = await paperOf(torrent, receipt(pads));
  const made = madeFrom(paper, { on: pads.on, jobs: ['front-pads'], cost: { amount: 205.44, currency: 'USD' } });
  const mine = changed(made, { jobs: ['front-pads', 'brake-fluid'], text: 'Squeaks are gone', auto: undefined } as unknown as Partial<Work>, new Date(cameIn(made) + 60_000));
  const { here, there } = moved(paper, [paper, mine]);
  assert.deepEqual(here, []);
  const [work] = worksIn(there);
  assert.deepEqual([work!.jobs, work!.text, work!.cost?.amount, work!.on], [['front-pads', 'brake-fluid'], 'Squeaks are gone', 205.44, pads.on]);
  assert.ok(Date.parse(work!.at) >= cameIn(work!) + 1000, 'and it still counts as theirs');
});

test('it stays a visit of its own beside another invoice of that day', async () => {
  const first = await paperOf(torrent, receipt({ ...pads, number: '3345', lines: [['Replace battery', 189]] }));
  const work = madeFrom(first, { on: pads.on, jobs: ['battery'], shop: 'Earl’s Garage', cost: { amount: 205.44, currency: 'USD' } });
  const page = await paperOf(civic, inTwo(pads)[0]);
  const { there } = moved(first, [first, work], [page, madeFrom(page, { on: pads.on, jobs: ['front-pads'], shop: 'Earl’s Garage' })]);
  assert.deepEqual(worksIn(there).map(({ jobs, cost }) => [jobs.join('+'), cost?.amount]).sort(), [['battery', 205.44], ['front-pads', undefined]]);
});

test('a problem that it had fixed is open again, and stays with its car', async () => {
  const paper = await paperOf(torrent, receipt(pads));
  const noise = entry(torrent, 'noticed', '2026-05-01', { text: 'Squeaks', over: { on: pads.on, how: 'fixed' } });
  const work = { ...madeFrom(paper, { on: pads.on, jobs: ['front-pads'] }), fixes: [noise.id] } as Work;
  const { here, there } = moved(paper, [paper, work, noise]);
  assert.deepEqual(here.map((record) => [record.kind, 'over' in record]), [['noticed', false]]);
  assert.deepEqual(worksIn(there).map((one) => one.fixes), [undefined]);
});

test('reminders follow the work', async () => {
  const paper = await paperOf(torrent, receipt(pads));
  const work = madeFrom(paper, { on: pads.on, jobs: ['front-pads'] });
  const due = entry(torrent, 'to-do', '2026-01-10', { text: 'Front brake pads', job: 'front-pads' });
  const ticked = changed(due, { done: pads.on }, new Date(work.at));
  const own = changed(entry(torrent, 'to-do', '2026-01-11', { text: 'Pads, says Robin', job: 'front-pads' }), { done: '2026-06-02' });
  const theirs = entry(civic, 'to-do', '2026-01-12', { text: 'Brakes of the Civic', job: 'front-pads' });
  const advice = newEntry('to-do', torrent.id, { by: 'owner', text: 'Rear pads soon', job: 'rear-pads', papers: [paper.id], auto: {} }, new Date(cameIn(paper)));
  const { here, there } = moved(paper, [paper, work, ticked, own, advice], [theirs]);
  assert.deepEqual(todosIn(here).map(({ text, done }) => [text, done]), [['Front brake pads', undefined], ['Pads, says Robin', '2026-06-02']], 'what its owner ticked stays ticked');
  assert.deepEqual(todosIn(there).map(({ text, done }) => [text, done]).sort(), [['Brakes of the Civic', pads.on], ['Rear pads soon', undefined]]);
});

test('a reminder is open again too if more papers came to its work since', async () => {
  const [list, paper, more] = [await paperOf(torrent, 'x', { read: undefined, type: 'text/csv' }), await paperOf(torrent, receipt(pads)), await paperOf(torrent, `${receipt(pads)} `)];
  const from = newEntry('work', torrent.id, { by: 'owner', on: pads.on, jobs: ['front-pads'], papers: [list!.id, paper!.id, more!.id] }, new Date(cameIn(list!) - 1000));
  const work = changed(from, {}, new Date(cameIn(more!) + 500));
  const ticked = changed(entry(torrent, 'to-do', '2026-01-10', { text: 'Front brake pads', job: 'front-pads' }), { done: pads.on }, new Date(cameIn(paper!) + 200));
  assert.deepEqual(todosIn(moved(paper!, [list!, paper!, more!, work, ticked]).here).map(({ done }) => done), [undefined]);
});

test('a list with 60 lines goes along completely', async () => {
  const list = await paperOf(torrent, 'x', { type: 'text/csv', read: undefined });
  const days = Array.from({ length: 60 }, (_, index) => `20${20 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-08`);
  const lines = days.map((on, index) => newEntry(index % 3 === 0 ? 'mileage' : 'work', torrent.id, { by: 'owner', on, odometer: 1000 * index, ...(index % 3 > 0 && { jobs: ['oil'] }), papers: [list.id] } as never, new Date(cameIn(list) - (60 - index) * 1000)));
  const { here, there } = moved(list, [list, ...lines]);
  assert.deepEqual([here.length, there.length], [0, 61]);
  const said = (records: readonly GloveboxRecord[]) => records.filter((record) => record.kind !== 'paper').map((record) => [record.kind, 'on' in record && record.on, 'odometer' in record && record.odometer]);
  assert.deepEqual(said(there).sort(), said(lines).sort());
  assert.deepEqual(there.filter((record) => record.kind !== 'paper').sort((a, b) => a.id.localeCompare(b.id)).map((record) => 'on' in record && record.on), days, 'in the same order');
});

test('two papers of one entry go together, and so does what else is on them', async () => {
  const [first, second, third] = [await paperOf(torrent, inTwo(oil)[0]), await paperOf(torrent, receipt(oil)), await paperOf(torrent, 'x', { type: 'text/csv', read: undefined })];
  const page = { ...second!, with: first!.id };
  const work = { ...madeFrom(first!, { on: oil.on, jobs: ['oil'] }), papers: [first!.id, page.id, third!.id] };
  const other = madeFrom(third!, { on: '2025-10-02', jobs: ['battery'] });
  const alone = madeFrom(await paperOf(torrent, receipt(pads)), { on: pads.on, jobs: ['front-pads'] });
  const log = { papers: [first!, page, third!], entries: [work, other, alone] };
  assert.deepEqual(boundTo(page, log).papers.map(({ id }) => id), [first!.id, page.id, third!.id]);
  assert.deepEqual(boundTo(page, log).entries, [work, other]);
  const { here, there } = moved(page, [first!, page, third!, work, other]);
  assert.deepEqual([here, worksIn(there).map(({ on }) => on)], [[], [oil.on, '2025-10-02']]);
  assert.equal(there.filter((record) => record.kind === 'paper' && record.with).length, 1);
});

/** A printed list of visits to one shop: the day, what was done, and the sum. */
const history = (...rows: (readonly [on: string, what: string, sum?: string])[]) => [
  'Dusty Lube   402 Ranger St, Tucson, AZ 85701', 'SERVICE HISTORY REPORT', '2008 Pontiac Torrent       VIN 2CKDL43F086000417', '',
  'Date          Service                          Amount', ...rows.map(([on, what, sum = '']) => `${on.padEnd(14)}${what.padEnd(33)}${sum}`),
].join('\n');
const three = history(['03/14/2026', 'Oil change'], ['01/08/2026', 'Tire rotation', '25.00'], ['11/21/2025', 'Front brake pads replaced', '575.20']);
const worksAt = (box: Box, car: typeof torrent) => box.entries('work', car).map(({ on, jobs, cost, papers }) => [on, jobs.join('+'), cost?.amount, papers?.length]).sort();

test('a list stays when one receipt goes that seemed to be on it, and says only what it had said', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(pdf('history.pdf', three));
  const listed = [['2025-11-21', 'front-pads', 575.2, 1], ['2026-01-08', 'tire-rotation', 25, 1], ['2026-03-14', 'oil', undefined, 1]];
  assert.deepEqual(worksAt(box, torrent), listed);
  // Both cars were at the shop that day, and the receipt doesn't say which one it is for.
  const theirs: Told = { on: '2026-03-14', number: '0118-226093', lines: [['Conventional oil & filter change', 58.48], ['Replace cabin air filter', 40]], advice: 'We recommend: replace engine air filter, dirty' };
  await box.add(photo('1.jpg', receipt(theirs)), { car: torrent.id });
  assert.deepEqual(worksAt(box, torrent).at(-1), ['2026-03-14', 'oil+cabin-filter', sumOf(theirs), 2]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual([worksAt(box, torrent), box.entries('to-do', torrent)], [listed, []]);
  assert.deepEqual([worksAt(box, civic), box.entries('to-do', civic).map(({ job }) => job)], [[['2026-03-14', 'oil+cabin-filter', sumOf(theirs), 1]], ['air-filter']]);
  await box.undo();
  assert.deepEqual([worksAt(box, torrent).at(-1), worksAt(box, civic), box.papers().map(({ car }) => car)], [['2026-03-14', 'oil+cabin-filter', sumOf(theirs), 2], [], [torrent.id, torrent.id]]);
});

test('what its owner has said about a receipt isn’t asked again at the other car', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(pdf('history.pdf', three));
  const listed = worksAt(box, torrent);
  const theirs: Told = { on: '2026-03-14', number: '0118-226093', lines: [['Conventional oil & filter change', 58.48]] };
  await box.add(photo('1.jpg', receipt(theirs).replace('Date ', 'Date ¿')), { car: torrent.id });
  await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
  assert.deepEqual(worksAt(box, torrent).at(-1), ['2026-03-14', 'oil', sumOf(theirs), 2]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual([worksAt(box, torrent), worksAt(box, civic), box.waiting(civic)], [listed, [['2026-03-14', 'oil', sumOf(theirs), 1]], []]);
  await box.undo();
  assert.deepEqual([worksAt(box, torrent).at(-1), worksAt(box, civic), box.waiting(torrent)], [['2026-03-14', 'oil', sumOf(theirs), 2], [], []]);
});

test('a reminder is open again if only the receipt that goes had said that it was done', async (t) => {
  const [filter, change] = [entry(torrent, 'to-do', '2026-03-01', { text: 'Smells musty, new cabin filter', job: 'cabin-filter' }), entry(torrent, 'to-do', '2026-03-02', { text: 'Oil', job: 'oil' })];
  const box = await openBox(t, [torrent, civic, filter, change]);
  const ticked = () => box.entries('to-do', torrent).map(({ job, done }) => [job, done]).sort();
  await box.add(pdf('history.pdf', three));
  await box.add(photo('1.jpg', receipt({ on: '2026-03-14', number: '0118-226093', lines: [['Conventional oil & filter change', 58.48], ['Replace cabin air filter', 40]] })), { car: torrent.id });
  assert.deepEqual(ticked(), [['cabin-filter', '2026-03-14'], ['oil', '2026-03-14']]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual(ticked(), [['cabin-filter', undefined], ['oil', '2026-03-14']], 'the list says that the oil was changed');
  await box.undo();
  assert.deepEqual(ticked(), [['cabin-filter', '2026-03-14'], ['oil', '2026-03-14']]);
});

test('an entry that a spreadsheet has as well keeps everything, because the file is not read again', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(new File(['Date,Odometer,Service,Cost\n2026-05-20,152700,Front brake pads replaced,205.44\n2026-03-14,151204,Oil change,63.57\n2026-01-08,150100,Tire rotation,25.00\n'], 'log.csv'), { car: torrent.id });
  const listed = worksAt(box, torrent);
  await box.add(photo('1.jpg', receipt(pads)), { car: torrent.id });
  assert.deepEqual(worksAt(box, torrent).at(-1), ['2026-05-20', 'front-pads', 205.44, 2]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual([worksAt(box, torrent), worksAt(box, civic)], [listed, [['2026-05-20', 'front-pads', sumOf(pads), 1]]]);
});

test('a list stays even if a scan goes too that has half of its visits', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(pdf('history.pdf', history(['05/20/2026', 'Front brake pads replaced', '205.44'], ['03/14/2026', 'Oil change', '63.57'], ['01/08/2026', 'Tire rotation', '25.00'], ['11/21/2025', 'Cabin air filter replaced', '40.00'])));
  const listed = worksAt(box, torrent);
  const theirs = { ...oil, car: undefined, miles: undefined };
  await box.add(photo('1.jpg', receipt(theirs)), { car: torrent.id });
  await box.add(pdf('two.pdf', receipt(theirs), receipt(pads)), { car: torrent.id });
  assert.deepEqual(worksAt(box, torrent).map(([on, , , papers]) => [on, papers]), [['2025-11-21', 1], ['2026-01-08', 1], ['2026-03-14', 3], ['2026-05-20', 2]]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual([worksAt(box, torrent), box.papers().filter(({ car }) => car === torrent.id).map(({ name }) => name)], [listed, ['history.pdf']]);
  assert.deepEqual(worksAt(box, civic), [['2026-03-14', 'oil', sumOf(oil), 2], ['2026-05-20', 'front-pads', sumOf(pads), 1]]);
});

test('what its owner wrote before stays as it is, even if the receipt that goes says the same', async (t) => {
  const told: Told = { on: '2026-03-14', number: '0118-226093', lines: [['Conventional oil & filter change', 58.48], ['Replace cabin air filter', 40]] };
  const mine = entry(torrent, 'work', told.on, { jobs: ['oil', 'cabin-filter'], cost: { amount: sumOf(told), currency: 'USD' } });
  const box = await openBox(t, [torrent, civic, mine]);
  await box.add(pdf('history.pdf', three));
  await box.add(photo('1.jpg', receipt(told)), { car: torrent.id });
  assert.deepEqual(worksAt(box, torrent).at(-1), [told.on, 'oil+cabin-filter', sumOf(told), 2]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual([worksAt(box, torrent).at(-1), worksAt(box, civic)], [[told.on, 'oil+cabin-filter', sumOf(told), 1], [[told.on, 'oil+cabin-filter', sumOf(told), 1]]]);
});

test('what its owner wrote a minute before stays as well', async (t) => {
  const told: Told = { on: '2026-03-14', number: '0118-226093', lines: [['Conventional oil & filter change', 58.48], ['Replace cabin air filter', 40]] };
  const box = await openBox(t, [torrent, civic]);
  await box.write(torrent, 'work', { on: told.on, jobs: ['oil', 'cabin-filter'], doneBy: 'shop' });
  await box.later(60_000);
  await box.add(pdf('history.pdf', three));
  await box.add(photo('1.jpg', receipt(told)), { car: torrent.id });
  assert.deepEqual(worksAt(box, torrent).at(-1), [told.on, 'oil+cabin-filter', sumOf(told), 2]);
  await box.move(box.papers().find(({ name }) => name === '1.jpg')!, civic);
  assert.deepEqual([worksAt(box, torrent).at(-1)?.slice(0, 2), worksAt(box, civic)], [[told.on, 'oil+cabin-filter'], [[told.on, 'oil+cabin-filter', sumOf(told), 1]]]);
});

test('a photo of two receipts isn’t mixed up with a PDF of the first that goes along', async (t) => {
  const told: Told = { on: '2026-03-14', number: '0118-226093', lines: [['Conventional oil & filter change', 58.48], ['Replace cabin air filter', 40]] };
  const box = await openBox(t, [torrent, civic]);
  await box.add(pdf('history.pdf', three));
  await box.add(pdf('1.pdf', ...inTwo(told)), { car: torrent.id });
  await box.add(photo('2.jpg', beside(receipt(told), receipt(tires).replace('Date ', 'Date ¿'))));
  const waits = () => box.waiting(civic).map(({ matter, question }) => [matter.is === 'visit' && matter.visit.number?.value, question?.ask]);
  assert.deepEqual([worksAt(box, torrent).at(-1), waits()], [[told.on, 'oil+cabin-filter', sumOf(told), 3], [[tires.number, 'day']]]);
  await box.move(box.papers().find(({ name, car }) => name === '2.jpg' && car === torrent.id)!, civic);
  assert.deepEqual([worksAt(box, civic), waits()], [[[told.on, 'oil+cabin-filter', sumOf(told), 2]], [[tires.number, 'day']]]);
  await box.undo();
  assert.deepEqual([worksAt(box, torrent).at(-1), worksAt(box, civic), waits()], [[told.on, 'oil+cabin-filter', sumOf(told), 3], [], [[tires.number, 'day']]]);
});

test('of several receipts in one file, those on a list go too', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(pdf('history.pdf', history(['03/14/2026', 'Oil change', '63.57'], ['01/08/2026', 'Tire rotation', '25.00'], ['11/21/2025', 'Front brake pads replaced', '575.20'])));
  await box.add(pdf('two.pdf', receipt({ ...oil, car: undefined, miles: undefined }), receipt(pads)), { car: torrent.id });
  assert.equal(worksAt(box, torrent).length, 4);
  await box.move(box.papers().find(({ name }) => name === 'two.pdf')!, civic);
  assert.deepEqual(worksAt(box, torrent).map(([on, jobs]) => [on, jobs]), [['2025-11-21', 'front-pads'], ['2026-01-08', 'tire-rotation'], ['2026-03-14', 'oil']]);
  assert.deepEqual([worksAt(box, civic), box.waiting(civic)], [[['2026-03-14', 'oil', sumOf(oil), 1], ['2026-05-20', 'front-pads', sumOf(pads), 1]], []]);
});

test('a visit that the other car has already only gets the paper', async () => {
  const paper = await paperOf(torrent, receipt(pads));
  const work = madeFrom(paper, { on: pads.on, jobs: ['front-pads'], cost: { amount: 205.44, currency: 'USD' } });
  const theirs = entry(civic, 'work', pads.on, { jobs: ['front-pads'], doneBy: 'shop', text: 'Squeaks are gone' });
  const { here, there } = moved(paper, [paper, work], [theirs]);
  assert.deepEqual([here, worksIn(there).map(({ id, text, cost }) => [id, text, cost?.amount])], [[], [[theirs.id, 'Squeaks are gone', 205.44]]]);
  // What somebody has written into both isn't mixed.
  const mine = changed(work, { text: 'Robin drove' }, new Date(cameIn(work) + 60_000));
  assert.deepEqual(worksIn(moved(paper, [paper, mine], [theirs]).there).map(({ text }) => text).sort(), ['Robin drove', 'Squeaks are gone']);
});

test('what its owner has taken out at the other car doesn’t come back with the paper', async (t) => {
  const two: Told = { ...pads, lines: [...pads.lines, ['Rotate tires', 25]] };
  const box = await openBox(t, [torrent, civic]);
  await box.add(photo('1.jpg', receipt(two)), { car: civic.id });
  await box.edit(box.entries('work', civic)[0]!, { jobs: ['front-pads'], cost: undefined } as unknown as Partial<Work>);
  await box.add(new File([`Date,Car,Service,Cost\n2026-05-20,2008 Pontiac Torrent,Front brake pads and tire rotation,${sumOf(two)}\n2025-04-11,2008 Pontiac Torrent,Tire rotation,25.00\n`], 'log.csv'));
  await box.move(box.papers().find(({ car }) => car === torrent.id)!, civic);
  assert.deepEqual(box.entries('work', civic).map(({ on, jobs, cost }) => [on, jobs.join('+'), cost?.amount]), [['2026-05-20', 'front-pads', undefined], ['2025-04-11', 'tire-rotation', 25]]);
});

test('what the log had long before the paper stays, and the other car gets an entry of its own', async () => {
  const paper = await paperOf(torrent, receipt(pads));
  const mine = changed(entry(torrent, 'work', pads.on, { jobs: ['front-pads'], doneBy: 'shop', text: 'Squeaks are gone' }), { papers: [paper.id] });
  const { here, there } = moved(paper, [paper, mine]);
  assert.deepEqual(worksIn(here).map(({ id, text, papers }) => [id, text, papers]), [[mine.id, 'Squeaks are gone', undefined]]);
  assert.deepEqual(worksIn(there).map(({ jobs, text, cost }) => [jobs, text, cost?.amount]), [[['front-pads'], undefined, 205.44]]);
});

const worksOf = (box: Box, car = civic) => box.entries('work', car).map(({ on, jobs, text }) => [on, jobs.join('+'), text]);

test('a correction in a list survives the way to the other car and back', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(new File(['Date,Odometer,Service,Cost\n2026-03-14,151204,Oil change,63.57\n2025-04-11,143100,Tire rotation,25.00\n'], 'log.csv'), { car: torrent.id });
  await box.edit(box.entries('work', torrent).find(({ on }) => on === '2026-03-14')!, { cost: { amount: 36.57, currency: 'USD' }, text: 'Paid less' });
  await box.move(box.papers()[0]!, civic);
  await box.move(box.papers()[0]!, torrent);
  assert.deepEqual([box.entries('work', civic).length, box.entries('work', torrent).map(({ on, cost, text }) => [on, cost?.amount, text])], [0, [['2026-03-14', 36.57, 'Paid less'], ['2025-04-11', 25, undefined]]]);
});

test('a file that both cars have isn’t there twice after that', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(pdf('all.pdf', receipt(oil), receipt(tires)));
  assert.equal(box.papers().length, 2);
  await box.move(box.papers().find(({ car }) => car === torrent.id)!, civic);
  assert.deepEqual([box.papers().map(({ car }) => car), worksOf(box)], [[civic.id], [[tires.on, 'tire-rotation', undefined], [oil.on, 'oil', undefined]]]);
  await box.undo();
  assert.deepEqual([box.papers().length, worksOf(box), worksOf(box, torrent)], [2, [[tires.on, 'tire-rotation', undefined]], [[oil.on, 'oil', undefined]]]);
});

test('what still waited here waits at the other car too if that has the same file', async (t) => {
  const undated = (told: Told) => receipt(told).replace('Date ', 'Date ¿');
  const both = photo('1.jpg', beside(undated(oil), undated(tires)));
  const paperAt = (box: Box, car = torrent) => box.papers().find((paper) => paper.car === car.id)!;
  const box = await openBox(t, [torrent, civic]);
  await box.add(both);
  assert.deepEqual([paperAt(box).open, paperAt(box, civic).open], [[0], [0.1]]);
  await box.move(paperAt(box), civic);
  assert.deepEqual([box.waiting(torrent), box.waiting(civic).length, box.papers().length], [[], 2, 1]);
  await box.settle(box.waiting(civic)[0]!, { on: oil.on });
  await box.settle(box.waiting(civic)[0]!, { on: tires.on });
  assert.deepEqual([worksOf(box), box.waiting(civic)], [[[tires.on, 'tire-rotation', undefined], [oil.on, 'oil', undefined]], []]);

  const kept = await openBox(t, [torrent, civic]);
  await kept.add(both);
  await kept.justKeep(kept.waiting(civic)[0]!);
  await kept.move(paperAt(kept), civic);
  assert.deepEqual(kept.waiting(civic).map(({ matter }) => matter.is === 'visit' && matter.visit.number?.value), [oil.number]);
  await kept.undo();
  assert.deepEqual([paperAt(kept).open, paperAt(kept, civic).kept, kept.waiting(civic)], [[0], true, []]);
});

test('two that each waited at their own car both wait where the photo is moved to', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(photo('1.jpg', beside(receipt(oil), receipt(tires))));
  await box.undo();
  const numbers = (car = civic) => box.waiting(car).map(({ matter }) => matter.is === 'visit' && matter.visit.number?.value);
  assert.deepEqual([numbers(torrent), numbers()], [[oil.number], [tires.number]]);
  await box.move(box.papers().find(({ car }) => car === torrent.id)!, civic);
  assert.deepEqual([numbers(torrent), numbers()], [[], [oil.number, tires.number]]);
});

test('what Claude has added and nobody has filed waits there too', async (t) => {
  const both = beside(receipt(oil).replace('Date ', 'Date ¿'), receipt(tires));
  const [theirs, claude] = [await paperOf(civic, both, { hash: 'same' }), await paperOf(torrent, both, { hash: 'same', by: 'claude' })];
  const work = madeFrom(theirs, { on: tires.on, jobs: ['tire-rotation'], cost: { amount: sumOf(tires), currency: 'USD' } });
  const box = await openBox(t, [torrent, civic, theirs, work, claude]);
  await box.move(claude, civic);
  assert.deepEqual([box.papers().length, worksOf(box), box.waiting(civic).map(({ question }) => question?.ask)], [1, [[tires.on, 'tire-rotation', undefined]], ['day']]);
});

test('what was put aside as a whole stays aside when the same file comes from the other car', async (t) => {
  const undated = (told: Told) => receipt(told).replace('Date ', 'Date ¿');
  const both = beside(undated(oil), undated(tires));
  const [aside, waiting] = [await paperOf(civic, both, { hash: 'same', open: [0, 0.1], kept: true }), await paperOf(torrent, both, { hash: 'same', open: [0] })];
  const box = await openBox(t, [torrent, civic, aside, waiting]);
  await box.move(waiting, civic);
  assert.deepEqual([box.papers().length, box.waiting(civic).map(({ matter }) => matter.is === 'visit' && matter.visit.number?.value)], [1, [oil.number]]);
});

test('another photo goes to where its owner has put the first one', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(photo('1.jpg', receipt(oil)));
  await box.move(box.papers()[0]!, civic);
  await box.add(photo('2.jpg', `${receipt(oil)} `));
  assert.deepEqual([worksOf(box), worksOf(box, torrent), box.papers().map(({ car }) => car)], [[[oil.on, 'oil', undefined]], [], [civic.id, civic.id]]);
});

test('a move that settles something else as well tells both', async (t) => {
  const box = await openBox(t, [torrent, civic]);
  await box.add(photo('1.jpg', receipt({ ...pads, on: '2026-05-10', number: '3301', car: '2026 Honda Civic Hybrid', is: 'ESTIMATE' })));
  assert.equal(box.waiting(civic)[0]?.question?.ask, 'done');
  await box.add(photo('2.jpg', receipt(pads)), { car: torrent.id });
  await box.move(box.papers().find(({ car }) => car === torrent.id)!, civic);
  assert.deepEqual([box.last(), box.waiting(civic)], ['Moved to the Civic Hybrid. 1 receipt that waited is filed now too.', []]);
});

test('miles are kept in kilometers on the way', async () => {
  const paper = await paperOf(torrent, receipt(oil));
  const { there } = moved(paper, [paper, madeFrom(paper, { on: oil.on, jobs: ['oil'], odometer: miles(151_204) })]);
  assert.deepEqual(worksIn(there).map(({ odometer }) => odometer), [miles(151_204)]);
});
