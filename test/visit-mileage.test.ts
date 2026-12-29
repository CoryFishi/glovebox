import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read, visitsOn, type Given } from './visit-text.ts';

const PHOTO: Given = { photo: 0.97 };

/** The mileage on an invoice with these lines. */
const miles = (lines: string, given?: Given) => read(`SADDLE ROAD GARAGE\nINVOICE 4471                          03/14/2026\n${lines}\n\nOIL CHANGE                              49.99\nTAX                                      3.50\nTOTAL                                   53.49`, given).miles;

test('a mileage has many names', () => {
  for (const text of ['Odometer 151,204', 'MILEAGE: 151204', 'ODO 151204 MI', 'Miles 151,204', 'Mileage In: 151,204', 'CURRENT MILEAGE 151,204', 'MLG 151204', '151,204 miles • RO 4471']) assert.equal(miles(text), '151204', text);
  assert.equal(miles('  YEAR   MAKE      MODEL      MILEAGE\n  2008   PONTIAC   TORRENT    151,204'), '151204', 'in a table');
  assert.equal(miles('Kilometers: 243,339'), '151204');
  assert.equal(miles('Mileage 243,339', { units: 'metric' }), '151204');
});

test('the mileage is the one when the car came in', () => {
  assert.equal(miles('Mileage In: 151,204     Mileage Out: 151,207'), '151204');
  assert.equal(miles('MILEAGE IN/OUT  151204 / 151207'), '151204');
  assert.equal(miles('Mileage In: 151,204 Out: 151,207'), '151204');
  assert.equal(miles('ODOMETER\n151,204 miles in / 151,207 out'), '151204');
  // Also if a photo has damaged the words between them.
  for (const words of ['151,204.miles in / 151,207 out', '151,204 mil es in / 151,207 out', '151,204 milesin / 151,207 out', '151,204 miles in./ 151,207 out']) assert.equal(miles(`ODOMETER\n${words}`, PHOTO), '151204', words);
  assert.match(miles('2008 PONTIAC TORRENT     0do.151204 / 151207', PHOTO) ?? '?', /^151204$|\?$/, 'never the second one for sure');
});

test('the word before a mileage can be stuck to it', () => {
  for (const text of ['Odometer.151,204', 'Note: odometer.151,204. Belt was loose.', 'Odometer151,204', 'MILEAGE151204']) assert.equal(miles(text, PHOTO), '151204', text);
});

test('in and out prove each other, and so does the next service', () => {
  const blurred: Given = { photo: 0.6 };
  assert.equal(miles('Mileage In:   151,204', blurred), '151204?');
  assert.equal(miles('Mileage In:   151,204     Mileage Out:   151,207', blurred), '151204');
  assert.equal(miles('Mileage:   151,204\nNEXT SERVICE DUE AT 156,204 MILES', blurred), '151204');
});

test('other distances are not where the odometer stands', () => {
  const others = ['NEXT SERVICE DUE AT 156,204 MILES', '36 MONTH / 36,000 MILE WARRANTY', 'RETORQUE LUG NUTS AFTER 50 MILES', 'RECOMMENDED EVERY 5,000 MILES', 'LAST SERVICE AT 146,010 MILES', 'See you again at 156,204 miles', 'CAR WAS TOWED 12 MILES', '12 mi @ 4.00'];
  for (const other of others) {
    assert.equal(miles(`Odometer 151,204\n${other}`), '151204', other);
    assert.equal(miles(other), undefined, other);
  }
});

test('numbers that are no distance at all are left alone', () => {
  for (const other of ['Service call\n12 miles', 'Phone (520) 555-0171', 'Hollow Bend, MO 63999', 'ODOMETER\nPUMP 11', 'MILES Example, 77 Ocotillo Lane', 'Torrent, 72,918 on Dec 14, 2024']) assert.equal(miles(other), undefined, other);
});

test('a form can call it by a letter, or write it above the name', () => {
  assert.equal(miles('METER 1 - M: 151204'), '151204');
  assert.equal(miles('151,204 Mi In /\n151,211 Mi Out'), '151204');
});

test('neither a test drive nor the list of earlier visits contradicts it', () => {
  assert.equal(miles('TEST DRIVE VEHICLE 104 MILES'), undefined);
  assert.equal(miles('DATE  03/14/2026     MILEAGE  151204\nSERVICE HISTORY\nDATE         MILEAGE    SERVICES\n11/02/2025   146010     OIL\n06/18/2025   140870     OIL'), '151204');
});

test('two mileages that contradict each other are a question', () => {
  const [visit] = visitsOn('SADDLE ROAD GARAGE\n03/14/2026   Odometer 151,204\nOIL CHANGE  49.99\nTOTAL  49.99\nMileage: 157,204');
  assert.equal(visit?.odometer?.sure, false);
  assert.equal(visit.odometer.or?.length, 1);
});

test('a comma that was read as a point needs another number to prove it', () => {
  assert.equal(miles('Odometer 107.742', PHOTO), '107742?');
  assert.equal(miles('Odometer 107.742\nNEXT SERVICE DUE AT 112.742 MILES', PHOTO), '107742?', 'the other one lost its comma too');
  assert.equal(miles('Odometer 107.742\nNEXT SERVICE DUE AT 112,742 MILES', PHOTO), '107742');
  assert.equal(miles('Odometer 107.742'), '107742', 'a file isn’t read wrong');
});

test('digits that look like letters are put right', () => {
  assert.equal(miles('Odometer l5I,2O4', PHOTO), '151204');
  assert.equal(miles('0dometer 151 ,204', PHOTO), '151204');
});

test('a gap in a number may hide a part of it', () => {
  for (const text of ['Odometer 1 51,204', 'Odometer 15 1,204', 'Odometer 1512 04']) assert.match(miles(text, PHOTO)!, /\?$/, text);
  assert.equal(miles('Odometer 1 51,204     Mileage Out: 51,207', PHOTO), '51204', 'the other one proves that there was nothing before it');
  assert.equal(miles('Kilometers 243 339 km'), '151204', 'some write it with a gap');
});

test('next to the car a number is its mileage, but without a unit that is only a guess', () => {
  assert.equal(miles('2008 Pontiac Torrent, 151,204 miles'), '151204');
  assert.equal(miles("'08 TORRENT          151,204 mi"), '151204');
  assert.equal(miles("'08 TORRENT          151,204"), '151204?');
  assert.equal(miles('2008 PONTIAC TORRENT     UNIT NO:     41075'), undefined, 'and not if it has another name');
});

test('letters and notes say it in a sentence', () => {
  assert.equal(miles('Here is what we did at 151,204 miles:'), '151204');
  assert.equal(miles('We looked at your 2022 Hyundai Tucson today (36,410 miles).'), '36410');
  assert.equal(miles('Your 2017 Buick was last here on 05/21/2025 with 143,581 miles.'), undefined);
  assert.equal(miles('Transmission fluid changed 60,000 miles ago.'), undefined);
});
