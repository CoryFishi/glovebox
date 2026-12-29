import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rowsOf } from '../src/core/papers/rows.ts';
import { vinsOn } from '../src/core/papers/visit-vin.ts';
import { read, typed, type Given } from './visit-text.ts';

const bill = (...lines: string[]): string => `
CHOLLA CAR CARE
INVOICE 3003        04/02/2026
${lines.join('\n')}
OIL CHANGE                 49.99
TOTAL                      49.99`;

const carOf = (...lines: string[]) => read(bill(...lines)).car;
const vinOf = (line: string, given?: Given) => read(bill(line), given).vinEnd;
const numberOn = (text: string, given?: Given) => read(`${text}\nOIL CHANGE                 49.99\nTOTAL                      49.99`, given).number;

test('a car has a year, a make and a model, in any order and under any name', () => {
  assert.equal(carOf('2008 Pontiac Torrent'), '2008 Pontiac Torrent');
  assert.equal(carOf('VEHICLE: PONTIAC TORRENT 2008'), '2008 Pontiac Torrent');
  assert.equal(carOf('Year: 2015   Make: TOYOTA   Model: COROLLA LE'), '2015 Toyota Corolla');
  assert.equal(carOf('YR 14   MAK TOYOTA   MOD HIGHLANDER'), '2014 Toyota Highlander');
  assert.equal(carOf('YEAR     MAKE        MODEL        COLOR', '2019     FORD        ESCAPE       WHITE'), '2019 Ford Escape');
});

test('“Model” belongs to the name of a Tesla, and is the title of a column everywhere else', () => {
  assert.equal(carOf('2023 Tesla Model 3'), '2023 Tesla Model 3');
  assert.equal(carOf('Year: 2023  Make: Tesla  Model: Model Y'), '2023 Tesla Model Y');
  assert.equal(carOf('Year: 2023  Make: Ford  Model: Escape'), '2023 Ford Escape');
  assert.equal(carOf('YEAR/MAKE/MODEL   23/FOPD/EXPLORER XLT'), undefined);
});

test('names that only look alike are two cars', () => {
  assert.equal(carOf('2014 CADILLAC XTS'), '2014 Cadillac XTS');
  assert.equal(carOf('2018 CADILLAC XT5'), '2018 Cadillac XT5');
  assert.equal(carOf('2016 VOLVO XC90 T6'), '2016 Volvo XC90');
  assert.equal(carOf('2023 MAZDA CX-60'), '2023 Mazda CX-60', 'nobody here sells it, and it’s still no CX-90');
  assert.equal(carOf('2012 VOLKSWAGEN GLI'), '2012 Volkswagen GLI', 'no 911');
  assert.equal(carOf('MAZDA CX-9 2018'), '2018 Mazda CX-9');
});

test('a model that is only a number needs its make', () => {
  assert.equal(carOf('Year: 2019', 'Make: Porsche', 'Model: 911'), '2019 Porsche 911');
  assert.equal(carOf('Year: 2009', 'Make: Dodge', 'Model: 1500'), '2009 Dodge 1500');
  assert.equal(carOf('Vehicle: 1500 Silverado'), 'Silverado', 'no Ram');
  assert.equal(carOf('Vehicle: 2500 HD'), undefined);
  assert.equal(carOf('Vehicle: 95'), undefined, 'no Saab 9-5');
});

test('behind a car can stand what was done to it', () => {
  for (const line of ['2008 Torrent - oil change', '2008 Torrent oil change', '2008 Torrent, tires']) assert.equal(carOf(line), '2008 Torrent', line);
  for (const line of ['2012 KIA FRONT BRAKES', '2012 Kia - rotate tires', '2012 KIA REPLACED BATTERY']) assert.equal(carOf(line), '2012 Kia', line);
  assert.equal(carOf('2015 Escape: brakes'), '2015 Escape');
  assert.equal(carOf('Jetta - black'), 'Jetta');
});

test('in print, a model that isn’t so common is no other one that was hard to read', () => {
  assert.equal(carOf('2012 Mercedes GLK350'), '2012 Mercedes-Benz GLK350');
  assert.equal(carOf('2014 INFINITI QX70'), '2014 Infiniti QX70');
  assert.equal(carOf('2008 PONTIAC TORREN'), '2008 Pontiac Torrent', 'this one was cut off');
});

const HOME = 'SADDLE ROAD GARAGE\n412 Saddle Road, Benson, AZ 85602\nINVOICE 4471       03/14/2026';

test('the work on two cars is a question, because it can’t go into the log of one', () => {
  const column = `${HOME}\n\nVEHICLE                  DESCRIPTION             AMOUNT\n2008 Pontiac Torrent     Oil change               52.00\n2015 Ford Escape         Front brake pads        168.00\nTOTAL                                            220.00`;
  const headings = `${HOME}\n\n2008 Pontiac Torrent\nOil change                                       52.00\n\n2026 Honda Civic Hybrid\nCabin filter                                     31.00\n\nTOTAL                                            83.00`;
  const units = `${HOME}\n\nUnit 12  2015 Ford Transit    Oil change         52.00\nUnit 14  2017 Ford F-150      Front brake pads  160.00\nTOTAL                                           212.00`;
  for (const text of [column, headings, units]) for (const given of [{}, { photo: 0.97 }]) {
    const { jobs, cost } = read(text, given);
    assert.equal(jobs.length, 2);
    assert.ok([...jobs, cost!].every((value) => value.endsWith('?')), jobs.join(' '));
  }
});

test('the same car in other words, a loaner and the car that a used part comes from are no second one', () => {
  const lines = ['08 Pontiac - rotate tires               20.00', 'Loaner car: 2023 Nissan Rogue            0.00', 'Used mirror from 2007 Chevrolet Equinox 20.00', '2008 PONTIAC TORRENT AWD, rotate tires  20.00'];
  for (const line of lines) assert.deepEqual(read(`${HOME}\n2008 Pontiac Torrent\n\nOil change                              52.00\n${line}\nTOTAL                                   ${line.endsWith(' 0.00') ? 52 : 72}.00`).jobs[0], 'oil', line);
});

test('some printouts leave out the make, and the space behind the year', () => {
  assert.equal(carOf('2008TORRENT'), '2008 Torrent');
  assert.equal(carOf('2026 CIVIC'), '2026 Civic');
});

test('what the paper doesn’t say about the car stays open', () => {
  assert.equal(carOf('Civic, gray'), 'Civic');
  assert.equal(carOf('’08 Torrent'), '2008 Torrent');
  assert.equal(carOf('Customer waiting'), undefined);
});

test('a word on a photo that is no model of this make was misread', () => {
  const onPhoto = (line: string) => read(bill(line), { photo: 0.97 }).car;
  assert.equal(onPhoto('2020 FORD FUSO N'), '2020 Ford');
  assert.equal(onPhoto('2015 RAM 200'), '2015 Ram');
  assert.equal(onPhoto('2020 FORD FUSI0N'), '2020 Ford Fusion');
  assert.equal(carOf('1994 TOYOTA PASEO'), '1994 Toyota Paseo', 'in a file it is a rare one');
});

test('towns, streets, shops and other words that sound like a car are none', () => {
  assert.equal(read('MIRAGE TRUCK STOP\nPUMP 07    REGULAR\nGALLONS    10.412\nPRICE/GAL  $3.299\nFUEL TOTAL $34.35\n11/02/2026 14:10').car, undefined);
  assert.equal(carOf('5 Civic Center Drive, Pontiac, IL 61764'), undefined);
  assert.equal(carOf('220 Main St, Tucson, AZ 85701'), undefined);
  assert.equal(carOf('Status: closed     Escape hatch'), undefined);
  assert.equal(carOf('© 2026 Honda. All rights reserved.'), undefined);
});

test('a part that fits another car says nothing about this one', () => {
  assert.equal(carOf('2008 Pontiac Torrent', 'OIL FILTER fits 2005-2009 Chevrolet Equinox    9.99'), '2008 Pontiac Torrent');
});

test('the end of a VIN is read from a box for each letter, a hidden one and the last eight', () => {
  assert.equal(vinOf('VIN 2CKDL43F3U6040417'), '0417');
  assert.equal(vinOf('VIN  2 C K D L 4 3 F 3 U 6 0 4 0 4 1 7'), '0417');
  assert.equal(vinOf('VIN (LAST 8)   U6040417'), '0417');
  assert.equal(vinOf('VIN ending in 0417'), '0417');
  assert.equal(vinOf('VIN …301294'), '1294');
  assert.equal(vinOf('VIN: *************0417'), '0417');
  assert.equal(vinOf('VIN                  PLATE\n2CKDL43F3U6040417    CGR2217'), '0417');
});

test('letters in the end of a VIN are misread digits, and its ninth sign proves it', () => {
  assert.equal(vinOf('VIN 2CKDL43F3U6O4O4I7', { photo: 0.5 }), '0417');
  assert.equal(vinOf('VIN 2CKDL43E3U6040417', { photo: 0.5 }), '0417?', 'one mistake, and nobody knows where');
  assert.equal(vinOf('VIN 2CKDL43F3U6040411', { photo: 0.5 }), '0411?');
});

test('a year, a card, a battery and a long number are no VIN', () => {
  assert.equal(vinOf('VIN: 2008 PONTIAC'), undefined);
  assert.equal(vinOf('VISA XXXXXXXXXXXX8830'), undefined);
  assert.equal(vinOf('Battery serial 8830417'), undefined);
  assert.equal(vinOf('Transaction 40012345678901234'), undefined);
  assert.equal(vinOf('C ustomer5095550117'), undefined);
  assert.equal(vinOf('VIN      MILEAGE IN/OUT\n         14020/14021'), undefined);
});

/** What is left to read once the VINs are gone. */
function masked(text: string, photo?: number): string {
  const pieces = typed(text, photo);
  const parts = vinsOn(rowsOf(pieces));
  return pieces.map((piece) => parts.filter((part) => part.piece === piece).reduce((words, { from, to }) => words.slice(0, from) + '•'.repeat(to - from) + words.slice(to), piece.text)).join('   ');
}

test('all of a VIN but its end can be taken out of the words, wherever it stands', () => {
  assert.equal(masked('VIN 2CKDL43F3U6040417'), 'VIN •••••••••••••0417');
  assert.equal(masked('VIN   2CKDL43F3   U6040417'), 'VIN   •••••••••   ••••0417', 'in two pieces');
  assert.equal(masked('V.I.N.\n2 C K D L 4 3 F 3 U 6 0 4 0 4 1 7'), 'V.I.N.   ••••••••••••••••••••••••••0 4 1 7', 'in boxes');
  assert.equal(masked('VIN 2CKDI43F3U604O417', 0.6), 'VIN •••••••••••••O417', 'with mistakes');
  assert.equal(masked('2CKDL/43F3U6040417', 0.6), '••••••••••••••0417', 'with a speck in it');
  assert.equal(masked('VIN WVWZZZAUZUW000417'), 'VIN •••••••••••••0417', 'nearly all letters, as in Europe');
});

test('everything else stays when the VINs are taken out', () => {
  for (const text of ['see you on 03/08, 2027or101614miles', 'HOME: 480-555-0163   CELL: 480-555-0164', 'VIN   HECTOR LUNA 418 1187 05/21/25', '4 08798-9163 0W20 FULL SYNTHETIC', 'Ocotillo Flats, AZ 85999   Plate CGR2217 AZ', 'on 05/21/2025 with a 2008 PONTIAC TORRENT', 'INVOICE 0118-226093   $1,249.99'])
    assert.equal(masked(text), text);
});

test('the number of an invoice stands behind its name or below it', () => {
  assert.equal(numberOn('CHOLLA CAR CARE\nW.O. 1190        04/02/2026'), '1190');
  assert.equal(numberOn('CHOLLA CAR CARE\nRECEIPT #        DATE           CASHIER\n1002-77          04/02/2026     14'), '1002-77');
  assert.equal(numberOn('CHOLLA CAR CARE\nRO / TAG         DATE\n66120 / T418     04/02/2026'), '66120');
  assert.equal(numberOn('CHOLLA CAR CARE                 No. 70331\n04/02/2026'), '70331');
  assert.equal(numberOn('CHOLLA CAR CARE\n04/02/2026 3:12 PM   #QX7e'), 'QX7e');
  assert.equal(numberOn('CHOLLA CAR CARE\nINVOICE -448210      04/02/2026', { photo: 0.97 }), '448210?', 'a letter in front of it may be lost');
});

test('customers, orders, towns, phones and parts have numbers too, but not the one of the invoice', () => {
  assert.equal(numberOn('CHOLLA CAR CARE\nCUSTOMER NO. 44120\nINVOICE NO. 8123       04/02/2026'), '8123');
  assert.equal(numberOn('CHOLLA CAR CARE\nP.O. NUMBER 5520     INVOICE NUMBER A-20418     04/02/2026'), 'A-20418');
  assert.equal(numberOn('CHOLLA CAR CARE                 REPAIR ORDER\n220 Main St, Tucson, AZ         85701\n04/02/2026                      RO# 66120'), '66120');
  assert.equal(numberOn('CHOLLA CAR CARE\nCUSTOMER NO. 44120\nPHONE NO. 520-555-0171\n04/02/2026\nFILTER PART NO. 25010792'), undefined);
  assert.equal(numberOn('CHOLLA CAR CARE           04/02/2026\nM O BIL1 5W305Q 007192405321    27.97'), undefined);
  assert.equal(numberOn('CHOLLA CAR CARE\nINVOICE NO 000009       04/02/2026'), undefined, 'a new register begins at 1 in every shop');
  assert.equal(numberOn('CHOLLA CAR CARE\n04/02/2026\nJOB #  4   1   12740011'), undefined, 'the third column is a part');
  assert.equal(numberOn('CHOLLA CAR CARE\n04/02/2026\nVENDOR INVOICE NO. 88120\nWORK ORDER 4471'), '4471');
  assert.equal(numberOn('CHOLLA CAR CARE\nREPAIR ORDER # 4471       04/02/2026\nRechecked our work from invoice #4410, all good.'), '4471', 'the other one is an earlier visit');
});

test('the year of a day isn’t the year of the car', () => {
  const carIn = (when: string) => read(`${when}\nOil change 60,120 mi`).car;
  assert.equal(carIn('3/14/2026 Honda Civic'), 'Honda Civic');
  assert.equal(carIn('March 14, 2026 Pontiac Torrent'), 'Pontiac Torrent');
  assert.equal(carIn('3/14/2026 2008 Pontiac Torrent'), '2008 Pontiac Torrent');
});

test('the model alone names the car if it stands beside the day or the mileage', () => {
  assert.equal(read('6/7/2026 Torrent\nChanged the oil at 151,102 miles').car, 'Torrent');
  assert.equal(read('Torrent, 151,102 miles\n6/7/2026 changed the oil').car, 'Torrent');
});
