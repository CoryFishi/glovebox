import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, plain, read, typed, visitsOn, type Plain } from './visit-text.ts';

const LUBE = `
DUSTY'S 10-MINUTE LUBE
1420 Mission Road, Tucson, AZ 85713
(520) 555-0142
INVOICE 0118-226093                   03/14/2026  4:12 PM
2008 Pontiac Torrent                  Odometer 151,204
VIN 2CKDL43F3U6040417

SIGNATURE SERVICE OIL CHANGE                      54.99
  HIGH MILEAGE 5W-30, UP TO 5 QT
  OIL FILTER DL-3980
TIRE ROTATION                                     14.00
Subtotal                                          68.99
Tax                                                4.81
TOTAL                                            $73.80
VISA ************4417                             73.80

CABIN AIR FILTER: DIRTY, DECLINED
NEXT SERVICE DUE 06/14/2026 OR 156,204 MILES
THANK YOU!`;

const COUNTER = `
PARTS BARN #4483
REG 02  TRN 118204        02/07/2026 17:36
DURALIFE GOLD BATTERY H6 AGM 760 CCA     219.99
SUBTOTAL                                 219.99
TAX                                       19.14
TOTAL                                   $239.13
CASH                                     240.00
CHANGE                                     0.87`;

test('a receipt says when, where, at which mileage, what was done and what it cost', () => {
  assert.deepEqual(read(LUBE), {
    pages: [0], is: 'work', on: '2026-03-14', miles: '151204', cost: '73.80', shop: 'Dusty’s 10-Minute Lube', number: '0118-226093', vinEnd: '0417', car: '2008 Pontiac Torrent',
    jobs: ['oil', 'tire-rotation'], others: [], parts: ['High mileage 5W-30, up to 5 qt', 'Oil filter DL-3980'],
    advice: ['Cabin air filter: dirty, declined [cabin-filter]', 'Next service due 06/14/2026 or 156,204 miles [oil]'],
  });
});

test('every value names the pieces it was read from', () => {
  const [visit] = visitsOn(LUBE);
  const textOf = (from: readonly { text: string }[] = []) => from.map(({ text }) => text).join(' ');
  assert.equal(textOf(visit?.on?.from), '03/14/2026');
  assert.match(textOf(visit?.odometer?.from), /151,204/);
  assert.equal(textOf(visit?.cost?.from), '$73.80');
  assert.equal(textOf(visit?.shop?.from), 'DUSTY\'S 10-MINUTE LUBE');
  assert.match(textOf(visit?.jobs[1]?.from), /TIRE ROTATION/);
  assert.match(textOf(visit?.advice[0]?.from), /CABIN AIR FILTER/);
});

test('nothing about the customer leaves the paper, and of the VIN only its end', () => {
  const visits = visitsOn(invoice('BILL TO: PAT EXAMPLE, 77 Ocotillo Lane, Benson AZ', 'Phone (520) 555-0199   Plate ABC1234   VIN 2CKDL43F3U6040417', '', 'OIL CHANGE   49.99', 'TOTAL        49.99', 'VISA 4417'));
  const values = JSON.stringify(visits.map((visit) => plain(visit)));
  assert.doesNotMatch(values, /pat|example|ocotillo|0199|ABC1234|2CKDL|4417/i);
  assert.match(values, /"vinEnd":"0417"/);
});

test('every visit names each page it is on, also if two share one', () => {
  const beside = LUBE.split('\n').map((line, at) => line.padEnd(70) + (COUNTER.split('\n')[at] ?? '')).join('\n');
  const [work, parts, ...more] = visitsOn(beside).map(plain);
  assert.deepEqual([work?.pages, parts?.pages, more.length], [[0], [0], 0]);
  assert.deepEqual([work?.is, work?.cost, work?.on, parts?.is, parts?.cost, parts?.on], ['work', '73.80', '2026-03-14', 'parts', '239.13', '2026-02-07']);
  for (const text of [LUBE, `${LUBE}\f${COUNTER}`, beside, 'Hello']) for (const { pages } of visitsOn(text)) assert.ok(pages.length > 0);
  assert.deepEqual(visitsOn(''), []);
});

test('a stack of receipts is several visits', () => {
  const visits = visitsOn(`${LUBE}\f${COUNTER}`).map(plain);
  assert.deepEqual(visits.map(({ pages, is, shop }) => [pages, is, shop]), [[[0], 'work', 'Dusty’s 10-Minute Lube'], [[1], 'parts', 'Parts Barn']]);
});

test('two receipts of one shop are two visits', () => {
  const later = LUBE.replace('0118-226093', '0118-229310').replace('03/14/2026  4:12', '09/20/2026  4:12').replace('151,204', '156,310');
  assert.deepEqual(visitsOn(`${LUBE}\f${later}`).map(plain).map(({ on, miles, number }) => [on, miles, number]), [['2026-03-14', '151204', '0118-226093'], ['2026-09-20', '156310', '0118-229310']]);
});

test('the pages of a long invoice are one visit', () => {
  const first = `${invoice('REPLACE FRONT BRAKE PADS AND ROTORS          412.00', 'BRAKE FLUID FLUSH                            89.00')}\n\nPage 1 of 2          Continued on next page`;
  const last = `
SADDLE ROAD GARAGE
INVOICE 4471                          Page 2 of 2

FOUR WHEEL ALIGNMENT                         99.00
SUBTOTAL                                    600.00
TAX                                          42.00
TOTAL                                      $642.00`;
  const { pages, jobs, cost, on } = read(`${first}\f${last}`);
  assert.deepEqual([pages, jobs, cost, on], [[0, 1], ['front-pads', 'brake-fluid', 'alignment'], '642.00', '2026-03-14']);
});

test('a page that goes on in the middle of a table belongs to the one before', () => {
  const first = invoice('DESCRIPTION                          QTY     PRICE    AMOUNT', 'Oil and filter change                  1     59.99     59.99', 'Tire rotation                          1     20.00     20.00');
  const last = `
DESCRIPTION                          QTY     PRICE    AMOUNT
Cabin air filter replaced              1     45.00     45.00
TOTAL                                                 124.99`;
  const { pages, jobs, cost } = read(`${first}\f${last}`);
  assert.deepEqual([pages, jobs, cost], [[0, 1], ['oil', 'tire-rotation', 'cabin-filter'], '124.99']);
});

test('two pages with the same head are one visit, also without page numbers', () => {
  const [first, last] = [invoice('REPLACE FRONT BRAKE PADS AND ROTORS          412.00', 'BRAKE FLUID FLUSH                            89.00'), invoice('FOUR WHEEL ALIGNMENT                         99.00', 'TOTAL                                      $600.00')];
  const { pages, jobs, cost } = read(`${first}\f${last}`);
  assert.deepEqual([pages, jobs, cost], [[0, 1], ['front-pads', 'brake-fluid', 'alignment'], '600.00']);
  assert.equal(visitsOn(`${first}\f${last.replace('03/14/2026', '09/20/2026').replace('4471', '4602').replace('151,204', '156,310')}`).length, 2);
});

test('a page with nothing but notes belongs to the order before it', () => {
  const { pages, jobs, advice } = read(`${invoice('OIL CHANGE    49.99', 'TOTAL         49.99')}\f\nWe also rotated the tires.\nThe battery should be replaced before the winter.`);
  assert.deepEqual([pages, jobs, advice], [[0, 1], ['oil', 'tire-rotation'], ['The battery should be replaced before the winter. [battery]']]);
});

test('a page that mentions another invoice still belongs to its own', () => {
  const head = 'SADDLE ROAD GARAGE\nREPAIR ORDER # 4471                   03/14/2026';
  const { pages, number } = read(`${head}\nPage 1 of 2\nOIL CHANGE    49.99\f${head}\nPage 2 of 2\nRechecked our work from invoice #4410, all good.\nTOTAL         49.99`);
  assert.deepEqual([pages, number], [[0, 1], '4471']);
});

test('the small print on the back of an invoice belongs to it, but not a page that nobody could read', () => {
  const front = invoice('OIL CHANGE    49.99', 'TAX            3.50', 'TOTAL         53.49');
  const back = '¿WE ARE NOT RESPONSIBLE FOR ANYTHING THAT IS LEFT IN YOUR CAR.\nPARTS THAT WERE TAKEN OUT ARE THROWN AWAY AFTER THREE DAYS.';
  assert.deepEqual(visitsOn(`${front}\f${back}`, { photo: 0.9 }).map(({ pages }) => pages), [[0, 1]]);
  assert.deepEqual(visitsOn(`${front}\f${back}\n¿Dete ¿O3I`, { photo: 0.9 }).map(({ pages }) => pages), [[0], [1]]);
});

test('one misread letter in its number doesn’t make two visits of an invoice', () => {
  const first = invoice('REPLACE WHEEL HUB                    412.00').replace('INVOICE 4471 ', 'INVOICE GMCS301266');
  const last = `
SADDLE ROAD GARAGE
INVOICE CMCS301266

EVACUATE AND RECHARGE A/C            189.00
TOTAL                               $601.00`;
  const { pages, cost } = read(`${first}\f${last}`, { photo: 0.9 });
  assert.deepEqual([pages, cost], [[0, 1], '601.00']);
  for (const lost of ['MCS301266', 'GMS301266', 'GMC301266']) assert.equal(visitsOn(`${first}\f${last.replace('CMCS301266', lost)}`, { photo: 0.9 }).length, 1, lost);
  assert.equal(visitsOn(`${first}\n\nTOTAL    $412.00\f${last.replace('301266', '301299').replace('601.00', '189.00')}`).length, 2, 'another number is another invoice');
});

test('what was hard to read is only sure if something else on the paper proves it', () => {
  const text = invoice('OIL CHANGE    49.99', 'TAX            3.50', 'TOTAL         53.49');
  const of = ({ on, miles, cost }: Plain) => [on, miles, cost];
  assert.deepEqual(of(read(text, { photo: 0.97 })), ['2026-03-14', '151204', '53.49']);
  assert.deepEqual(of(read(text, { photo: 0.6 })), ['2026-03-14?', '151204?', '53.49'], 'the sum proves the total');
  assert.deepEqual(of(read(text, { photo: 0.2 })), ['2026-03-14?', '151204?', '53.49?']);
});

test('nothing on a paper is no reason to make something up', () => {
  const { is, jobs, others, parts, advice, ...rest } = read('BUY MILK\nCALL THE PLUMBER');
  assert.deepEqual([is, jobs, others, parts, advice, rest], ['other', [], [], [], [], { pages: [0] }]);
});

test('a page takes less than 50 milliseconds', () => {
  const pages = Array.from({ length: 40 }, (_, at) => LUBE.replace('03/14/2026', `03/${String((at % 28) + 1).padStart(2, '0')}/2026`).replace('0118-226093', `0118-22${6100 + at}`));
  const text = pages.join('\f');
  typed(text);
  const start = performance.now();
  assert.equal(visitsOn(text).length, 40);
  const took = (performance.now() - start) / 40;
  assert.ok(took < 50, `${took.toFixed(1)} ms`);
});
