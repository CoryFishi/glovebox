import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileNext, filePaper } from '../src/core/papers/file-paper.ts';
import { mattersIn } from '../src/core/papers/matters.ts';
import { readIn } from '../src/core/papers/stack.ts';
import { cameIn, newEntry, newPaper, papersIn, type CarRecord, type Entry, type Paper, type Work } from '../src/core/records.ts';
import { entry, torrent } from './log.ts';
import { about, beside, inTwo, openBox, paperOf, pdf, photo, receipt, SHOPS, sumOf, today, type Box, type Told } from './papers-help.ts';

/** Another photo, the PDF, page 2 or a list of something that the log has already. What its owner has said or done stays. */

const car = '2008 Pontiac Torrent';
const brakes: Told = {
  shop: 'lopez', on: '2026-11-21', number: '24417', car, miles: 158_356, advice: 'We recommend: replace engine air filter, dirty',
  lines: [['Replace front brake pads', 310], ['Brake pad set, front', 92.4], ['Flush brake fluid', 119], ['Brake fluid DOT 3, 2 qt', 17.98]],
};
const oil: Told = { on: '2026-03-14', number: '0118-226093', car, miles: 151_204, lines: [['Conventional oil & filter change', 58.48]] };
const tires: Told = { shop: 'rim', on: '2026-05-02', number: '1407791206', car, miles: 153_000, lines: [['Rotate tires', 25]] };

/** Nobody can read its day. */
const dayless = (told: Told) => receipt(told).replace('Date ', 'Date ¿');
/** No two photos are the same file. */
const again = (text: string) => `${text} `;
const worksOf = (box: Box) => box.entries('work', torrent).map(({ on, jobs, cost, title }) => [on, jobs.join('+') || title, cost?.amount]).sort();
const isWith = (work: Entry | undefined, box: Box, ...names: string[]) => assert.deepEqual(papersIn(work!).map((id) => box.papers().find((paper) => paper.id === id)?.name).sort(), names);
const jobsOf = ({ jobs }: Work) => [...jobs];

/** A printed list of visits. Each row is the day, the miles, the number, what was done and the sum. */
const history = (page: string, ...rows: (readonly [string, string, string, string, string])[]) => [
  `${SHOPS.lopez[0]}   ${SHOPS.lopez[2]}`, `SERVICE HISTORY REPORT                     ${page}`, `${car}       VIN 2CKDL43F086000417`, '',
  'Date          Mileage     Invoice     Service                          Amount',
  ...rows.map(([on, miles, number, what, sum]) => `${on.padEnd(14)}${miles.padEnd(12)}${number.padEnd(12)}${what.padEnd(33)}${sum}`),
].join('\n');
const pageOne = history('Page 1 of 2', ['03/14/2026', '151,204', '226093', 'Oil change', '63.57'], ['01/08/2026', '149,310', '225871', 'Tire rotation', '25.00'], ['11/21/2025', '148,356', '24017', 'Front brake pads replaced', '575.09']);
const pageTwo = history('Page 2 of 2', ['08/02/2025', '144,020', '221204', 'Oil change', '58.10'], ['05/19/2025', '141,775', '220118', 'Battery replaced', '189.99'], ['02/03/2025', '138,400', '219002', 'Coolant flush', '129.00']);
const sheet = (name: string, ...rows: string[]) => new File([['Date,Odometer,Service,Cost', ...rows, ''].join('\n')], name);

test('an answer survives another photo, also one that would ask again', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', dayless(oil)));
  assert.equal(box.waiting(torrent)[0]?.question?.ask, 'day');
  await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
  await box.add(photo('2.jpg', again(dayless(oil))));
  assert.deepEqual([worksOf(box), box.waiting(torrent)], [[['2026-03-14', 'oil', 63.57]], []]);
  isWith(box.entries('work')[0], box, '1.jpg', '2.jpg');
});

test('a paper of last month and its PDF of today are one visit', async (t) => {
  const [first] = inTwo(brakes);
  const old = await paperOf(torrent, first);
  const { papers, entries } = filePaper(mattersIn([readIn(old)], about, [today(torrent)]), [old], today(torrent), about, new Date(cameIn(old)));
  const box = await openBox(t, [torrent, ...papers, ...entries]);
  assert.deepEqual(worksOf(box), [['2026-11-21', 'front-pads', undefined]]);
  await box.add(pdf('24417.pdf', receipt(brakes)));
  assert.deepEqual(worksOf(box), [['2026-11-21', 'front-pads+brake-fluid', 586.31]], 'the PDF says more');
  assert.equal(papersIn(box.entries('work')[0]!).length, 2);
  await box.undo();
  assert.deepEqual(worksOf(box), [['2026-11-21', 'front-pads', undefined]]);
});

test('what its owner took out doesn’t come back with the PDF, nor with page 2', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt(brakes)));
  await box.edit(box.entries('work')[0]!, { jobs: ['front-pads'], cost: undefined, text: undefined } as unknown as Partial<Work>);
  await box.add(pdf('2.pdf', receipt(brakes)));
  const [work] = box.entries('work');
  assert.deepEqual([work!.jobs, work!.cost, work!.text], [['front-pads'], undefined, undefined]);
  isWith(work, box, '1.jpg', '2.pdf');

  const next = await openBox(t, [torrent]);
  const [first, second] = inTwo(brakes);
  await next.add(photo('1.jpg', first));
  await next.edit(next.entries('work')[0]!, { jobs: ['rear-pads'] });
  await next.add(photo('2.jpg', second));
  assert.deepEqual(next.entries('work').map(jobsOf), [['rear-pads', 'brake-fluid']], 'page 2 only brings what it says itself');

  const asked = await openBox(t, [torrent]);
  await asked.add(photo('1.jpg', dayless(brakes)));
  await asked.settle(asked.waiting(torrent)[0]!, { on: brakes.on });
  await asked.edit(asked.entries('work')[0]!, { jobs: ['front-pads'], cost: undefined } as unknown as Partial<Work>);
  await asked.add(pdf('2.pdf', receipt(brakes)));
  assert.deepEqual(worksOf(asked), [[brakes.on, 'front-pads', undefined]], 'also if the first photo had a question');
  isWith(asked.entries('work')[0], asked, '1.jpg', '2.pdf');
});

test('the same goes for a receipt that somebody had to answer for', async (t) => {
  const handle: Told = { shop: 'earl', on: '2026-04-09', number: '3381', car, miles: 151_234, lines: [['Repair door handle', 85.48]] };
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', beside(receipt(tires), dayless(handle))));
  await box.settle(box.waiting(torrent)[0]!, { on: handle.on });
  assert.deepEqual(worksOf(box), [['2026-04-09', 'Repair door handle', sumOf(handle)], ['2026-05-02', 'tire-rotation', sumOf(tires)]]);
  await box.edit(box.entries('work').find(({ on }) => on === handle.on)!, { cost: undefined } as unknown as Partial<Work>);
  await box.add(photo('2.jpg', again(receipt(handle))));
  assert.deepEqual(worksOf(box), [['2026-04-09', 'Repair door handle', undefined], ['2026-05-02', 'tire-rotation', sumOf(tires)]]);
});

test('it stays out whichever of its papers has said it', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', inTwo(brakes)[0]));
  await box.add(pdf('history.pdf', history('', ['11/21/2026', '158,356', '24417', 'Brake fluid flush', '586.31'], ['03/14/2026', '151,204', '226093', 'Oil change', '63.57'])));
  const work = () => box.entries('work').find(({ on }) => on === brakes.on)!;
  assert.deepEqual([work().jobs, work().cost?.amount], [['front-pads', 'brake-fluid'], 586.31], 'its first page has no sum');
  await box.edit(work(), { jobs: ['front-pads'], cost: undefined } as unknown as Partial<Work>);
  await box.add(pdf('2.pdf', receipt(brakes)));
  assert.deepEqual(worksOf(box), [['2026-03-14', 'oil', 63.57], [brakes.on, 'front-pads', undefined]]);
  isWith(work(), box, '1.jpg', '2.pdf', 'history.pdf');
});

test('the same goes for a list, and a sum that was put right makes no second entry', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add([photo('1.jpg', receipt(brakes)), photo('2.jpg', receipt(oil))]);
  const [pads, change] = [box.entries('work').find(({ on }) => on === brakes.on)!, box.entries('work').find(({ on }) => on === oil.on)!];
  await box.edit(pads, { jobs: ['front-pads'], cost: undefined } as unknown as Partial<Work>);
  await box.edit(change, { cost: { amount: 36.57, currency: 'USD' } });
  await box.add(sheet('log.csv', '2026-11-21,158356,Front brake pads and brake fluid flush,586.31', '2026-03-14,151204,Lube service,63.57', '2025-04-11,143100,Tire rotation,25.00'));
  assert.deepEqual(worksOf(box), [['2025-04-11', 'tire-rotation', 25], ['2026-03-14', 'oil', 36.57], ['2026-11-21', 'front-pads', undefined]]);
  assert.equal(box.last(), 'Added 1 entry from “log.csv”. 2 were there already.');
  await box.add(pdf('history.pdf', history('', ['11/21/2026', '158,356', '24417', 'Front brake pads replaced', '586.31'], ['05/02/2026', '153,000', '24290', 'Battery replaced', '189.99'], ['03/14/2026', '151,204', '226093', 'Lube service', '63.57'])));
  assert.deepEqual(worksOf(box).filter(([on]) => on !== '2026-05-02'), [['2025-04-11', 'tire-rotation', 25], ['2026-03-14', 'oil', 36.57], ['2026-11-21', 'front-pads', undefined]]);
});

test('a list with the day that its owner has put right makes no second entry', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt(oil)));
  await box.edit(box.entries('work')[0]!, { on: '2026-03-04' });
  await box.add(sheet('log.csv', '2026-03-14,151204,Oil change,63.57', '2025-04-11,143100,Tire rotation,25.00'));
  assert.deepEqual(worksOf(box), [['2025-04-11', 'tire-rotation', 25], ['2026-03-04', 'oil', 63.57]]);

  const next = await openBox(t, [torrent]);
  await next.add(photo('1.jpg', receipt({ ...oil, miles: undefined })));
  await next.edit(next.entries('work')[0]!, { on: '2026-03-04' });
  await next.add(sheet('log.csv', '2026-03-14,,Oil change,63.57', '2025-04-11,143100,Tire rotation,25.00'));
  assert.deepEqual(worksOf(next), [['2025-04-11', 'tire-rotation', 25], ['2026-03-04', 'oil', 63.57]], 'also if only the sum is the same');

  const last = await openBox(t, [torrent]);
  await last.add(photo('1.jpg', receipt({ ...oil, lines: [['Replace thermostat', 58.48]] })));
  await last.edit(last.entries('work')[0]!, { on: '2026-03-04', cost: undefined } as unknown as Partial<Work>);
  await last.add(sheet('log.csv', '2026-03-14,151204,Thermostat replaced,63.57', '2025-04-11,143100,Tire rotation,25.00'));
  assert.deepEqual(worksOf(last), [['2025-04-11', 'tire-rotation', 25], ['2026-03-04', 'Replace thermostat', undefined]], 'or only the mileage');
});

test('what poor photos got wrong is put right once each page has a clear one, unless its owner has changed something', async (t) => {
  const customer = 'Customer 301266';
  const [head, rest] = inTwo(brakes);
  const [first, second] = [`${head}\n${customer}`, rest.replace(SHOPS.lopez[0], [...SHOPS.lopez, customer].join('\n'))];
  const poorOnes = async (box: Box) => {
    await box.add(photo('1.jpg', first.replace('Page 1 of 2', 'Paqe l ot Z').replace('11/21', '11/19').replace('158,356', '158,856'), 0.7));
    await box.add(photo('2.jpg', second.replace('Invoice 24417', 'lnvo1ce'), 0.7));
    assert.deepEqual(worksOf(box), [['2026-11-19', 'front-pads+brake-fluid', 586.31]]);
  };

  const box = await openBox(t, [torrent]);
  await poorOnes(box);
  await box.add(photo('3.jpg', first));
  assert.deepEqual(worksOf(box), [['2026-11-19', 'front-pads+brake-fluid', 586.31]], 'nobody can tell yet that the poor second page belongs to this one');
  await box.undo();
  await box.add(photo('3.jpg', first));
  await box.add(photo('4.jpg', second));
  assert.deepEqual(worksOf(box), [['2026-11-21', 'front-pads+brake-fluid', 586.31]]);
  isWith(box.entries('work')[0], box, '1.jpg', '2.jpg', '3.jpg', '4.jpg');

  const changed = await openBox(t, [torrent]);
  await poorOnes(changed);
  await changed.edit(changed.entries('work')[0]!, { cost: { amount: 500, currency: 'USD' } });
  await changed.add(photo('3.jpg', first));
  await changed.add(photo('4.jpg', second));
  assert.deepEqual(worksOf(changed), [['2026-11-19', 'front-pads+brake-fluid', 500]]);
  isWith(changed.entries('work')[0], changed, '1.jpg', '2.jpg', '3.jpg', '4.jpg');
});

test('a deleted visit stays away as long as something else has its paper', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt(brakes)));
  assert.equal(box.entries('to-do').length, 1, 'the shop’s advice');
  await box.remove(box.entries('work')[0]!);
  assert.equal(box.papers().length, 1);
  await box.add(photo('2.jpg', again(receipt(brakes))));
  assert.deepEqual(box.entries('work'), []);

  // Here another receipt has it.
  const [first, second]: Told[] = [{ ...brakes, advice: undefined }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99]] }];
  const scan = await openBox(t, [torrent]);
  await scan.add(pdf('1.pdf', receipt(first!), receipt(second!)));
  await scan.remove(scan.entries('work').find(({ jobs }) => jobs.includes('battery'))!);
  await scan.add([photo('2.jpg', again(receipt(second!))), photo('3.jpg', receipt(tires))]);
  assert.deepEqual([scan.entries('work').length, scan.last(), scan.waiting(torrent)], [2, 'Filed 1 receipt. 1 is only kept, like the rest of it.', []]);
  await scan.undo();
  assert.deepEqual(scan.papers().map(({ name }) => name).sort(), ['1.pdf', '2.jpg', '3.jpg'], 'and Undo throws no photo away');
  await scan.add(pdf('4.pdf', again(receipt(second!)), receipt(oil)));
  assert.deepEqual([scan.entries('work').some(({ jobs }) => jobs.includes('battery')), scan.last()], [false, 'Filed 1 receipt. 1 is only kept, like the rest of it.'], 'nor does it go without a word');
});

test('“Put it into the log” does that, also with a visit that was deleted before', async (t) => {
  const [first, second]: Told[] = [{ ...brakes, advice: undefined }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99]] }];
  const box = await openBox(t, [torrent]);
  await box.add(pdf('1.pdf', receipt(first!), receipt(second!)));
  await box.remove(box.entries('work').find(({ jobs }) => jobs.includes('battery'))!);
  await box.add(photo('2.jpg', again(receipt(second!))));
  assert.equal(box.last(), '“2.jpg” is only kept, like the rest of it.');
  await box.undo();
  await box.settle(box.waiting(torrent)[0]!, {});
  assert.deepEqual([worksOf(box), box.waiting(torrent)], [[['2026-11-21', 'battery', sumOf(second!)], ['2026-11-21', 'front-pads+brake-fluid', sumOf(first!)]], []]);
  assert.match(box.last(), /^Filed: 12-volt battery replaced/);
});

test('a clear photo of a deleted visit ends the question that a poor one has asked', async (t) => {
  const [first, second]: Told[] = [{ ...brakes, advice: undefined }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99]] }];
  const box = await openBox(t, [torrent]);
  await box.add(pdf('1.pdf', receipt(first!), receipt(second!)));
  await box.remove(box.entries('work').find(({ jobs }) => jobs.includes('battery'))!);
  await box.add(photo('2.jpg', dayless(second!)));
  const poor = box.papers().find(({ name }) => name === '2.jpg')!;
  assert.equal(box.waiting(torrent).length, 1);
  await box.add(photo('3.jpg', receipt(second!)));
  assert.deepEqual([box.waiting(torrent), box.entries('work').length], [[], 1]);
  assert.ok(box.papers().find(({ id }) => id === poor.id)!.at > poor.at, 'or another window would go on asking');
});

test('a receipt that still waits on a scan isn’t taken for one that its owner has deleted', async (t) => {
  const [first, second]: Told[] = [{ ...brakes, advice: undefined }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99]] }];
  const box = await openBox(t, [torrent]);
  await box.add(pdf('1.pdf', receipt(first!), receipt(second!)));
  await box.undo();
  await box.settle(box.waiting(torrent)[0]!, {});
  assert.deepEqual([worksOf(box), box.waiting(torrent).length], [[['2026-11-21', 'front-pads+brake-fluid', sumOf(first!)]], 1]);
  await box.add(pdf('2.pdf', again(receipt(second!))));
  assert.deepEqual([worksOf(box), box.waiting(torrent)], [[['2026-11-21', 'battery', sumOf(second!)], ['2026-11-21', 'front-pads+brake-fluid', sumOf(first!)]], []]);
});

test('a reminder that its owner has ticked, changed or deleted stays as it is', async (t) => {
  // The PDF of a shop looks different from what it prints.
  const other = [SHOPS.lopez[0], 'Thank you for your visit!  Ask for our winter check.', '', 'INVOICE NO   24417', 'DATE         11/21/2026', `VEHICLE      ${car}`, 'MILEAGE      158,356', '', brakes.advice, '', ...brakes.lines.map(([what, price]) => what.padEnd(50) + price.toFixed(2)), '', `TOTAL${' '.repeat(45)}$${sumOf(brakes)}`].join('\n');
  const after = async (change: (box: Box) => Promise<void>) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(brakes)));
    await change(box);
    await box.add(pdf('2.pdf', other));
    isWith(box.entries('work')[0], box, '1.jpg', '2.pdf');
    return box.entries('to-do').map(({ text, done }) => [text, done]);
  };
  assert.deepEqual(await after((box) => box.remove(box.entries('to-do')[0]!)), []);
  assert.deepEqual(await after((box) => box.edit(box.entries('to-do')[0]!, { text: 'Ask Robin about the filter' })), [['Ask Robin about the filter', undefined]]);
  const [[, done] = []] = await after((box) => box.tick(box.entries('to-do')[0]!));
  assert.equal(done, '2026-12-27');
});

test('a reminder follows what is known about the work', async (t) => {
  const mine = entry(torrent, 'to-do', '2026-01-10', { text: 'Replace the engine air filter', job: 'air-filter' });
  const isDone = (box: Box) => box.entries('to-do').find(({ id }) => id === mine.id)!.done;
  const wrong: Told = { ...brakes, advice: undefined, lines: [['Replace front brake pads', 310], ['Replace engine air filter', 40]] };
  const right: Told = { ...wrong, lines: [['Replace front brake pads', 310], ['Replace cabin air filter', 40]] };
  const box = await openBox(t, [torrent, mine]);
  await box.add(photo('1.jpg', receipt(wrong), 0.8));
  assert.equal(isDone(box), '2026-11-21');
  await box.add(photo('2.jpg', receipt(right)));
  assert.deepEqual([box.entries('work').map(jobsOf), isDone(box)], [[['front-pads', 'cabin-filter']], undefined], 'the first photo was misread');

  const next = await openBox(t, [torrent, { ...mine, text: 'Again' }]);
  await next.add(photo('1.jpg', inTwo(wrong)[0]));
  await next.add(photo('2.jpg', inTwo(wrong)[1]));
  assert.equal(isDone(next), '2026-11-21', 'page 2 has it');
  await next.edit(next.entries('to-do').find(({ id }) => id === mine.id)!, { done: undefined } as never);
  await next.edit(next.entries('work')[0]!, { jobs: ['front-pads'] });
  await next.add(pdf('3.pdf', receipt(wrong)));
  assert.deepEqual([next.entries('work').map(jobsOf), isDone(next)], [[['front-pads']], undefined], 'work that its owner has taken out ticks nothing off');
});

test('what is only kept isn’t asked about again, but another photo that says it all is filed', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt({ ...brakes, is: 'ESTIMATE' })));
  await box.justKeep(box.waiting(torrent)[0]!);
  await box.add(photo('2.jpg', again(receipt({ ...brakes, is: 'ESTIMATE' }))));
  assert.deepEqual([box.papers().length, box.waiting(torrent), box.last()], [2, [], '“2.jpg” is only kept, like the rest of it.']);

  const next = await openBox(t, [torrent]);
  await next.add(photo('1.jpg', dayless(oil), 0.8));
  await next.justKeep(next.waiting(torrent)[0]!);
  await next.add(photo('2.jpg', receipt(oil)));
  assert.deepEqual(worksOf(next), [['2026-03-14', 'oil', 63.57]], next.last());
  assert.match(next.last(), /^Filed/);
});

test('a photo goes to its own visit, although another one is on the same paper', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(pdf('1.pdf', receipt(oil), receipt(tires)));
  await box.add(photo('2.jpg', receipt(tires)));
  isWith(box.entries('work').find(({ on }) => on === tires.on), box, '1.pdf', '2.jpg');
  isWith(box.entries('work').find(({ on }) => on === oil.on), box, '1.pdf');

  const next = await openBox(t, [torrent]);
  await next.add(photo('1.jpg', receipt(tires)));
  await next.add(pdf('2.pdf', receipt(oil), receipt(tires)));
  assert.deepEqual(next.papers().map((paper) => paper.with), [undefined, undefined], 'several receipts aren’t the PDF of one of them');
  assert.equal(next.entries('work').length, 2);

  const third = await openBox(t, [torrent]);
  await third.add(photo('1.jpg', beside(receipt(oil), receipt(tires))));
  await third.add(photo('2.jpg', receipt(tires)));
  isWith(third.entries('work').find(({ on }) => on === oil.on), third, '1.jpg');
  assert.deepEqual([third.entries('work').length, third.waiting(torrent)], [2, []]);
});

test('two invoices of one day stay two, and what has no sum isn’t put with the wrong one', async (t) => {
  const [first, second]: Told[] = [{ ...brakes, advice: undefined, lines: [['Replace front brake pads', 310], ['Coolant flush', 119]] }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99]] }];
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt(first!)));
  await box.add(photo('2.jpg', receipt(second!)));
  await box.add(photo('3.jpg', inTwo(first!)[0]));
  assert.deepEqual(worksOf(box), [['2026-11-21', 'battery', sumOf(second!)], ['2026-11-21', 'front-pads+coolant', sumOf(first!)]]);
  isWith(box.entries('work').find(({ jobs }) => jobs.includes('battery')), box, '2.jpg');

  const next = await openBox(t, [torrent]);
  await next.add(photo('1.jpg', receipt(second!)));
  await next.edit(next.entries('work')[0]!, { cost: undefined } as unknown as Partial<Work>);
  await next.add(photo('2.jpg', receipt(first!)));
  assert.equal(next.entries('work').length, 2, 'also once its owner has cleared the sum of one');

  const scan = await openBox(t, [torrent]);
  const more: Told = { ...second!, lines: [...second!.lines, ['Rotate tires', 25]] };
  await scan.add(pdf('1.pdf', receipt(first!), dayless(more)));
  await scan.add(photo('2.jpg', inTwo(more)[0]));
  assert.deepEqual(worksOf(scan), [['2026-11-21', 'battery+tire-rotation', sumOf(more)], ['2026-11-21', 'front-pads+coolant', sumOf(first!)]], 'and the second one of a scan gets its day from it');
  assert.deepEqual(scan.waiting(torrent), []);
});

test('a receipt on a scan doesn’t go to the line of a list that has another sum, only because its neighbor is on that list', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(sheet('log.csv', '2026-11-21,158356,Repair door handle,83.89', '2026-03-14,151204,Oil change,63.57'));
  await box.add(pdf('1.pdf', receipt(oil), receipt(brakes)));
  assert.deepEqual(worksOf(box), [['2026-03-14', 'oil', 63.57], ['2026-11-21', 'Door handle repaired', 83.89], ['2026-11-21', 'front-pads+brake-fluid', sumOf(brakes)]]);
  isWith(box.entries('work').find(({ jobs }) => jobs.includes('oil')), box, '1.pdf', 'log.csv');
});

test('page 1 of an invoice that was deleted doesn’t go to the other one of that day, which only a printed history has', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(pdf('history.pdf', history('Page 1 of 1', ['11/21/2026', '158,356', '24417', 'Front brake pads replaced', '586.31'], ['11/21/2026', '158,356', '24431', 'Battery replaced', '206.52'], ['03/14/2026', '151,204', '24093', 'Oil change', '63.57'])));
  assert.equal(box.entries('work').length, 3);
  await box.remove(box.entries('work').find(({ jobs }) => jobs.includes('front-pads'))!);
  await box.add(photo('1.jpg', inTwo(brakes)[0]));
  assert.deepEqual(worksOf(box).filter(([on]) => on === '2026-11-21').map(([, jobs, cost]) => [jobs, cost]), [['battery', 206.52], ['front-pads', undefined]]);
  isWith(box.entries('work').find(({ jobs }) => jobs.includes('battery')), box, 'history.pdf');
});

test('an invoice that names the one before it is another visit', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt({ ...brakes, advice: 'Previous invoice: 24290 from 10/14/2026' })));
  await box.add(photo('2.jpg', receipt({ ...brakes, on: '2026-10-14', number: '24290', miles: 157_100, advice: undefined, lines: [['Replace battery', 189.99]] })));
  assert.deepEqual(worksOf(box).map(([on]) => on), ['2026-10-14', '2026-11-21']);

  // A printed history has all the numbers, even of what its owner has thrown away since.
  const next = await openBox(t, [torrent]);
  await next.add(pdf('history.pdf', history('', ['03/14/2026', '151,204', '226093', 'Oil change', '63.57'], ['02/08/2026', '150,310', '225871', 'Tire rotation', '25.00'], ['11/21/2025', '148,356', '24017', 'Front brake pads replaced', '575.09'])));
  for (const line of next.entries('work')) if (line.on !== '2026-02-08') await next.remove(line);
  await next.add(pdf('1.pdf', receipt({ ...oil, number: '226093' })));
  assert.deepEqual(worksOf(next), [['2026-02-08', 'tire-rotation', 25], ['2026-03-14', 'oil', 63.57]]);
});

test('page 2 of a printed history only brings its own lines', async (t) => {
  const after = async (change: (box: Box, line: Work) => Promise<void> | void) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', pageOne));
    assert.equal(box.entries('work').length, 3);
    await change(box, box.entries('work').find(({ on }) => on === '2026-01-08')!);
    await box.add(photo('2.jpg', pageTwo));
    assert.equal(box.papers().filter((paper) => paper.with).length, 1, 'they belong together');
    assert.match(box.last(), /^Added 3 entries/);
    assert.equal(new Set(box.all().map(({ id }) => id)).size, box.all().length, 'no two share an id');
    return worksOf(box).map(([on]) => on);
  };
  const others = ['2025-02-03', '2025-05-19', '2025-08-02', '2025-11-21'];
  assert.deepEqual(await after(() => {}), [...others, '2026-01-08', '2026-03-14']);
  assert.deepEqual(await after((box, line) => box.edit(line, { on: '2026-01-19' })), [...others, '2026-01-19', '2026-03-14']);
  assert.deepEqual(await after((box, line) => box.remove(line)), [...others, '2026-03-14']);
});

test('the same spreadsheet again brings nothing back', async (t) => {
  const list = () => sheet('log.csv', '2025-10-02,147000,Oil change,52.10', '2025-04-11,143100,Tire rotation,25.00', '2024-10-20,139800,Oil change,48.75');
  const box = await openBox(t, [torrent]);
  await box.add(list());
  await box.remove(box.entries('work').find(({ on }) => on === '2025-04-11')!);
  await box.edit(box.entries('work').find(({ on }) => on === '2024-10-20')!, { on: '2024-10-28', cost: undefined } as unknown as Partial<Work>);
  await box.add(list());
  assert.deepEqual([worksOf(box), box.last()], [[['2024-10-28', 'oil', undefined], ['2025-10-02', 'oil', 52.1]], 'You have “log.csv” already.']);
});

test('of two entries for one visit, the one with the paper gets the next one', async (t) => {
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt(oil)));
  await box.edit(box.entries('work')[0]!, { cost: undefined } as unknown as Partial<Work>);
  await box.write(torrent, 'work', { on: oil.on, jobs: ['oil'], cost: { amount: 63.57, currency: 'USD' }, doneBy: 'shop', text: 'I like to have it twice' });
  await box.add(pdf('2.pdf', receipt(oil)));
  assert.deepEqual(box.entries('work').map(({ cost, text }) => [text, cost?.amount]).sort(), [['I like to have it twice', 63.57], [undefined, undefined]].sort());
});

test('photos that were put together by mistake are taken apart, and nothing gets lost or doubled', async (t) => {
  const wrong = receipt({ shop: 'lopez', on: brakes.on, number: '24417    Page 2 of 2', lines: [['Replace battery', 180]] }).replace(/Date .*/, '');
  const box = await openBox(t, [torrent]);
  await box.add([photo('1.jpg', inTwo(brakes)[0]), photo('2.jpg', wrong)]);
  assert.equal(box.entries('work').length, 1);
  await box.edit(box.entries('work')[0]!, { jobs: ['front-pads'], text: 'Squeaks are gone' });
  await box.takeApart(box.papers()[0]!);
  isWith(box.entries('work').find(({ text }) => text === 'Squeaks are gone'), box, '1.jpg');
  assert.ok(box.papers().every((paper) => !paper.with));
  assert.equal(box.entries('work').length + box.waiting(torrent).length, 2, 'the other one is filed or asks');
  await box.settle(box.waiting(torrent)[0]!, { on: '2026-08-04' });
  isWith(box.entries('work').find(({ jobs }) => jobs.includes('battery')), box, '2.jpg');

  // The log had it before any of these photos came in.
  const mine = entry(torrent, 'work', brakes.on, { jobs: ['front-pads'], cost: { amount: sumOf(brakes), currency: 'USD' }, doneBy: 'shop' });
  const next = await openBox(t, [torrent, mine]);
  await next.add(photo('1.jpg', receipt(brakes)));
  await next.add(photo('2.jpg', inTwo(brakes)[0]));
  assert.ok(next.papers().some((paper) => paper.with));
  await next.takeApart(next.papers()[0]!);
  assert.deepEqual(next.entries('work').map(({ id }) => id), [mine.id]);
  isWith(next.entries('work')[0], next, '1.jpg', '2.jpg');
});

test('two invoices of one day that were put together keep their own photos', async (t) => {
  const [one, two]: [Told, Told] = [{ ...brakes, advice: undefined }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99], ['Rotate tires', 25]] }];
  const first = await paperOf(torrent, receipt(one), { name: '1.jpg' });
  const second = await paperOf(torrent, inTwo(two)[0].replace('Date ', 'Date ¿'), { name: '2.jpg', with: first.id });
  const of = (told: Told, paper: Paper, ...jobs: string[]) => newEntry('work', torrent.id, { by: 'owner', on: told.on, jobs, cost: { amount: sumOf(told), currency: 'USD' }, doneBy: 'shop', papers: [paper.id] }, new Date(cameIn(paper)));
  const open = () => openBox(t, [torrent, first, second, of(one, first, 'front-pads', 'brake-fluid'), of(two, second, 'battery', 'tire-rotation')]);
  const ofJob = (box: Box, job: string) => box.entries('work').find(({ jobs }) => jobs.includes(job));

  const box = await open();
  await box.takeApart(first);
  assert.deepEqual(worksOf(box), [['2026-11-21', 'battery+tire-rotation', sumOf(two)], ['2026-11-21', 'front-pads+brake-fluid', sumOf(one)]]);
  isWith(ofJob(box, 'front-pads'), box, '1.jpg');
  isWith(ofJob(box, 'battery'), box, '2.jpg');

  const next = await open();
  await next.add(photo('3.jpg', again(receipt(one))));
  assert.equal(next.entries('work').length, 2);
  assert.ok(!papersIn(ofJob(next, 'front-pads')!).includes(second.id) && !papersIn(ofJob(next, 'battery')!).includes(first.id), 'also with one more');
});

test('a photo without a sum doesn’t go to another invoice of that day', async (t) => {
  const [first, second]: [Told, Told] = [{ ...brakes, advice: undefined }, { ...brakes, advice: undefined, number: '24431', lines: [['Replace battery', 189.99]] }];
  const own = (box: Box) => box.entries('work').map((work) => [jobsOf(work).join('+'), papersIn(work).map((id) => box.papers().find((paper) => paper.id === id)?.name).sort().join('+')]).sort();

  const box = await openBox(t, [torrent]);
  await box.add(pdf('1.pdf', receipt(second)));
  await box.add(photo('2.jpg', inTwo(first)[0]));
  await box.add(pdf('3.pdf', receipt(first)));
  assert.deepEqual(own(box), [['battery', '1.pdf'], ['front-pads+brake-fluid', '2.jpg+3.pdf']]);
  await box.takeApart(box.papers().find(({ name }) => name === '2.jpg')!);
  assert.deepEqual(own(box), [['battery', '1.pdf'], ['front-pads+brake-fluid', '2.jpg+3.pdf']], 'even after it was taken apart from its own');

  const next = await openBox(t, [torrent]);
  await next.add(photo('1.jpg', beside(dayless({ ...first, on: '2026-10-02', number: '24398', lines: [['Coolant flush', 119]] }), receipt(second))));
  assert.deepEqual([own(next), next.waiting(torrent).length], [[['battery', '1.jpg']], 1]);
  await next.add(photo('2.jpg', inTwo(first)[0]));
  assert.deepEqual(own(next), [['battery', '1.jpg'], ['front-pads', '2.jpg']], 'even if something else on that photo still waits');
  await next.add(photo('3.jpg', inTwo(second)[0]));
  assert.deepEqual(own(next), [['battery', '1.jpg+3.jpg'], ['front-pads', '2.jpg']], 'but its own page does');

  const last = await openBox(t, [torrent]);
  await last.add(photo('1.jpg', beside(dayless(first), receipt(second))));
  await last.add(photo('2.jpg', inTwo(first)[0]));
  assert.deepEqual(own(last).filter(([jobs]) => jobs === 'battery'), [['battery', '1.jpg']], 'nor if it is the one beside it that waits');
  await last.add(photo('3.jpg', inTwo(second)[0]));
  assert.deepEqual(own(last).filter(([jobs]) => jobs === 'battery'), [['battery', '1.jpg+3.jpg']]);

  const washed: Told = { ...second, lines: [['Car wash full service', 18], ['Replace battery', 189.99]] };
  const both = await openBox(t, [torrent]);
  await both.add(photo('1.jpg', beside(receipt(washed), dayless(first))));
  await both.add(photo('2.jpg', inTwo(washed)[0]));
  assert.deepEqual(own(both), [['battery', '1.jpg+2.jpg']], 'while a page that shows none of its jobs is known by its number');
});

test('a page that is taken apart stays with its visit, whatever else a printed history of it tells', async (t) => {
  const told = { ...brakes, advice: undefined };
  const box = await openBox(t, [torrent]);
  await box.add(photo('1.jpg', receipt(told), 0.8));
  await box.add(pdf('2.pdf', history('', ['11/28/2026', '158,900', '24431', 'Battery replaced', '206.52'], ['11/21/2026', '158,356', '24417', 'Front brake pads replaced', '586.31'], ['11/14/2026', '158,010', '24398', 'Tire rotation', '25.00'])));
  await box.add(photo('3.jpg', inTwo(told)[0]));
  assert.deepEqual([box.entries('work').length, box.papers().filter((paper) => paper.with).length], [3, 1]);
  await box.takeApart(box.papers().find(({ name }) => name === '1.jpg')!);
  assert.equal(box.entries('work').length, 3);
  isWith(box.entries('work').find(({ on }) => on === brakes.on), box, '1.jpg', '2.pdf', '3.jpg');
});

test('a photo that is taken apart brings nothing back that its owner took out of its visit', async (t) => {
  const first = await paperOf(torrent, receipt(tires), { name: '1.jpg' });
  const second = await paperOf(torrent, again(receipt(brakes)), { name: '2.jpg', with: first.id });
  const other = await paperOf(torrent, receipt(brakes), { name: '3.jpg' });
  const made = newEntry('work', torrent.id, { by: 'owner', on: tires.on, jobs: ['tire-rotation'], doneBy: 'shop', papers: [first.id, second.id] }, new Date(cameIn(first)));
  const corrected = newEntry('work', torrent.id, { by: 'owner', on: brakes.on, jobs: ['brake-fluid'], doneBy: 'shop', papers: [other.id] }, new Date(cameIn(other)));
  const planned = entry(torrent, 'to-do', '2026-10-01', { text: 'Replace front brake pads', job: 'front-pads' });

  const box = await openBox(t, [torrent, first, second, other, made, corrected, planned]);
  await box.takeApart(first);
  const work = box.entries('work').find(({ on }) => on === brakes.on)!;
  assert.deepEqual([work.jobs, work.cost], [['brake-fluid'], undefined]);
  isWith(work, box, '2.jpg', '3.jpg');
  assert.ok(!box.entries('to-do').find(({ job }) => job === 'front-pads')!.done, 'and it ticks nothing off either');
});

test('a paper whose receipts begin on no page that it has can be looked through', async () => {
  // Another program can have written that, or a version that reads differently.
  const paper = await paperOf(torrent, [receipt(oil), ''], { open: [1, 7] });
  const now = today(torrent as CarRecord, paper);
  const filing = fileNext(mattersIn([readIn(paper)], about, [now]), [paper], now, about, new Date(cameIn(paper)));
  assert.equal(filing.entries.length, 1);
  assert.equal(newPaper(torrent.id, { by: 'owner', type: 'image/jpeg', hash: 'one' }).open, undefined);
});
