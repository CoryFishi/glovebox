import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read, visitsOn, type Given } from './visit-text.ts';

const PHOTO: Given = { photo: 0.97 };

/** The day of an invoice with these lines on top. */
const day = (lines: string, given?: Given) => read(`SADDLE ROAD GARAGE\n412 Saddle Road, Benson, AZ 85602\n${lines}\n\nOIL CHANGE                              49.99\nTAX                                      3.50\nTOTAL                                   53.49`, given).on;

test('a day is read in all the ways people write it', () => {
  for (const text of ['03/14/2026', '3-14-26', '3.14.2026', '2026-03-14', '14 Mar 2026', 'March 14, 2026', 'MAR 14 26', '14MAR26', '14-MAR-2026', 'Mar. 14th, 2026', '3 / 14 / 2026']) assert.equal(day(`DATE: ${text}`), '2026-03-14', text);
  assert.equal(day('INVOICE 4471 3/14/2026 4:12 PM'), '2026-03-14', 'between other numbers');
  assert.equal(day('DATE: 02/30/2026'), undefined, 'there is no such day');
});

test('a day after the twelfth tells how the paper writes all of them', () => {
  assert.equal(day('Date: 25/03/2026'), '2026-03-25');
  assert.equal(day('Opened 25/03/2026     Closed 04/05/2026'), '2026-05-04');
  assert.equal(day('Date: 04/05/2026'), '2026-04-05');
  assert.equal(day('Date: 04/05/2026', { dayFirst: true }), '2026-05-04');
});

test('where nobody knows if the day or the month comes first, both are given', () => {
  const [visit] = visitsOn('Werkstatt Example\nDatum 04/05/2026\nOil change  49,99 €\nTotal  49,99 €', { dayFirst: undefined, units: 'metric', currency: 'EUR' });
  assert.deepEqual([visit?.on?.value, visit?.on?.sure, visit?.on?.or], ['2026-04-05', false, ['2026-05-04']]);
});

test('the day the work was finished counts, not the one it began or was printed', () => {
  assert.equal(day('Opened: 03/12/2026     Closed: 03/14/2026\nPrinted: 04/02/2026'), '2026-03-14');
  assert.equal(day('DATE IN 03/12/2026     DATE OUT 03/14/2026'), '2026-03-14');
  assert.equal(day('Arrived 10/19/2026     Delivered 10/23/2026'), '2026-10-23');
  assert.equal(day('Invoice date: 03/14/2026     Promised: 03/13/2026'), '2026-03-14');
});

test('a day can stand right behind its name', () => {
  assert.equal(day('DATE03/14/26'), '2026-03-14');
  assert.equal(day('DATE:03/14/26 10:12AM'), '2026-03-14');
});

test('the day an order was opened counts more than the one somebody made the appointment', () => {
  assert.equal(day('REPAIR ORDER 4471\nCreated: 03/02/2026     Opened: 03/10/2026'), '2026-03-10?');
});

test('the day an old invoice was printed again says nothing', () => {
  assert.equal(day('INVOICE 4471     03/14/2021\nPage 1, Created: 06/09/2026 04:32:15 PM'), '2021-03-14');
});

test('a day about something else isn’t the day of the visit', () => {
  const others = ['NEXT SERVICE DUE: 09/14/2026', 'EXPIRES 12/01/2026', 'DOB 07/22/1981', 'WARRANTY UNTIL 03/14/2025', 'LAST VISIT: 08/02/2025', 'DATE OF LOSS: 10/09/2025', 'IN SERVICE DATE 06/30/2008', 'ORIGINAL INVOICE 01/09/2026', 'SHIPPED 02/28/2026', 'REV. 06/2024 01/01/2025', 'MEMBER SINCE 05/05/2019'];
  for (const other of others) {
    assert.equal(day(`DATE 03/14/2026\n${other}`), '2026-03-14', other);
    assert.equal(day(other), undefined, other);
  }
});

test('the day in a note about the work only counts if there is no other', () => {
  assert.equal(day('INVOICE 4471     03/14/2026\nTires were installed on 12/02/2025, rotated them today.'), '2026-03-14');
  assert.equal(day('INVOICE 4471     03/14/2026\nReplaced front pads 03/12/2026.'), '2026-03-14');
  assert.equal(day('Replaced battery 03/14/2026'), '2026-03-14');
});

test('a day that is still to come is impossible', () => {
  assert.equal(day('Date: 03/14/2027'), undefined);
  assert.equal(day('Date: 11/12/2026', { today: '2026-11-20' }), '2026-11-12');
  assert.equal(day('Date: 11/12/2026', { today: '2026-11-05', dayFirst: undefined }), undefined);
});

test('two days with the same right are a question', () => {
  const [visit] = visitsOn('SADDLE ROAD GARAGE\nDATE 03/14/2026\n\nOIL CHANGE  49.99\nTOTAL  49.99\n\nDATE 03/28/2026');
  assert.equal(visit?.on?.sure, false);
  assert.deepEqual([visit.on.value, ...(visit.on.or ?? [])].sort(), ['2026-03-14', '2026-03-28']);
});

test('letters and signs that a camera mixes up are put right', () => {
  assert.equal(day('DATE: O3/l4/2O26', PHOTO), '2026-03-14');
  assert.equal(day('DATE: DB/17/24', PHOTO), '2024-08-17');
  assert.equal(day('DATE: N0V 20, 2025', PHOTO), '2025-11-20');
});

test('a day that lost its slashes or has a gap in it is a guess', () => {
  assert.equal(day('DATE: 7129125', PHOTO), '2025-07-29?');
  assert.equal(day('DATE: 1 2/14/2025', PHOTO), '2025-02-14?', 'it was in December');
  assert.equal(day('DATE: 03/14/20 26', PHOTO), '2020-03-14?');
});

test('a day in worse print is sure if it stands there twice', () => {
  assert.equal(day('DATE: 03/14/2026', { photo: 0.6 }), '2026-03-14?');
  assert.equal(day('DATE: 03/14/2026\nCLOSED: 03/14/2026', { photo: 0.6 }), '2026-03-14');
});

test('a day in worse print is sure if the shop wants to see the car again months later to the day', () => {
  assert.equal(day('June 18, 2026\nCome back by 12/18/2026', { photo: 0.6 }), '2026-06-18');
  assert.equal(day('June 18, 2026\nWarranty until 06/18/2027', { photo: 0.6 }), '2026-06-18');
  assert.equal(day('June 18, 2026\nCome back by 12/16/2026', { photo: 0.6 }), '2026-06-18?');
  assert.equal(day('June 18, 2026', { photo: 0.6 }), '2026-06-18?');
});

test('an estimate is from the day it was written', () => {
  const { is, on } = read('CANYON COLLISION\nESTIMATE 2207          Date of Loss: 10/09/2026\nWritten By: R. Ortiz 10/12/2026\n\nReplace rear bumper     640.00\nESTIMATE TOTAL          640.00\nThis is not a bill. No work has been done.');
  assert.deepEqual([is, on], ['estimate', '2026-10-12']);
});

test('an insurance card counts from the day it takes effect', () => {
  const { jobs, on } = read('CHOLLA MUTUAL INSURANCE\nAUTO INSURANCE IDENTIFICATION CARD\nPolicy number CM-4471-0163\nEffective 10/30/2026     Expires 04/30/2027\n2026 HONDA CIVIC HYBRID');
  assert.deepEqual([jobs, on], [['insurance'], '2026-10-30']);
});

test('a page printed from a browser has its own day in the last line', () => {
  assert.equal(day('Order placed March 2, 2026\nhttps://shop.example/orders/4471          3/14/2026, 9:12 AM'), '2026-03-02');
});
