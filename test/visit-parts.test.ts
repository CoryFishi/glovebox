import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read } from './visit-text.ts';

const split = (lines: string) => lines.replace(/^\n/, '').split('\n');
const parts = (lines: string) => read(invoice(...split(lines))).parts;
/** What was bought at a store that doesn't work on cars, and what it is for. */
const bought = (lines: string) => {
  const { is, jobs, parts, meant } = read(['PARTS BARN #4483', '2100 E Main St, Benson, AZ 85602', '02/07/2026', ...split(lines)].join('\n'));
  assert.deepEqual([is, jobs], ['parts', []]);
  return { parts, meant };
};

test('a part keeps its brand and the maker’s number, but not the number under its bar code', () => {
  assert.deepEqual(bought(`
OIL FILTER S6607 007555540733            7.97
PENNZOIL PLATINUM 5W30 5QT 071611008235  27.98
SUBTOTAL                                35.95
TAX                                      3.13
TOTAL                                   39.08`), { parts: ['Oil filter S6607', 'Pennzoil platinum 5W-30, 5 qt'], meant: ['oil'] });
});

test('a number with a dash is a part number, and quarts are written as such', () => {
  assert.deepEqual(parts(`
OIL CHANGE LABOR                        25.00
26300-35505 OIL FILTER                   9.50
5 QTS 5W30                              29.95
TOTAL                                   64.45`), ['Oil filter 26300-35505', 'Oil 5W-30, 5 qt']);
  assert.deepEqual(bought(`
SPARK PLUG ACDELCO     41-101     6     71.94
SHOP TOWELS            50-100     1      4.99
TOTAL                                   76.93`).parts, ['Spark plug ACDelco 41-101, 6', 'Shop towels'], 'and a range is none');
});

test('a part is told by its name, its number and how many there are, however a dealer writes it', () => {
  assert.deepEqual(parts(`
OIL CHANGE LABOR                        25.00
OIL 0W16 QT              5              30.00
OIL FILTER - Part# DL-3980               8.00
40871-9010 - GREASE, BRAKE     1         6.00
N/C WIPER BLADES                         0.00
TOTAL                                   69.00`), ['Oil 0W-16, 5 qt', 'Oil filter DL-3980', 'Brake grease 40871-9010', 'Wiper blades']);
  assert.deepEqual(parts('OIL CHANGE LABOR                        25.00\nSPIN-ON OIL FILTER 24417                 8.00\nTOTAL                                   33.00'), ['Spin-on oil filter 24417']);
});

test('headings, fees and core charges are no parts', () => {
  assert.deepEqual(parts(`
PARTS DESCRIPTION             QTY       PRICE
OIL FILTER                      1        9.50
5W30 OIL                        5       29.95
LABOR DESCRIPTION
CHANGE OIL AND FILTER                   25.00
TIRE DISPOSAL FEE                        3.00
SHOP SUPPLIES                            4.00
TOTAL                                   71.45`), ['Oil filter', '5W-30 oil, 5']);
  assert.deepEqual(bought(`
DURALAST BATTERY 48-DLG                199.99
CORE CHARGE                             22.00
CORE RETURN                            -22.00
SUBTOTAL                               199.99
TAX                                     17.40
TOTAL                                  217.39
WARRANTY 3 YR`), { parts: ['Duralast battery 48-DLG'], meant: ['battery'] });
});

test('a fee, a deposit or the shipping in the line of a part only comes along with it', () => {
  assert.deepEqual(bought(`
BATTERY 94R INCL. RECYCLING FEE        189.99
WIPER BLADES, FREE SHIPPING             24.00
CORE PLUG KIT                           12.00
CORE CHARGE                             22.00
TOTAL                                  247.99`), { parts: ['Battery 94R', 'Wiper blades', 'Core plug kit'], meant: ['battery', 'wipers'] });
});

test('what a mechanic takes from the shelf is a part, also by the pack', () => {
  for (const line of ['Shop towel 6PK', 'Shop towels, 1 box', 'RTV black, 3 oz', 'Hose clamp 2 pk', 'Lug nut 12x1.5', 'Wire ties (10)']) {
    const { jobs, others, parts } = read(invoice('Oil change                      52.00', `${line.padEnd(32)} 8.00`, 'TOTAL                           60.00'));
    assert.deepEqual([jobs, others, parts], [['oil'], [], [line]], line);
  }
  assert.deepEqual(read(invoice('Oil change                      52.00', 'Torque lug nuts 80               8.00', 'TOTAL                           60.00')).parts, []);
});

test('a catalog’s order of words is turned around', () => {
  assert.deepEqual(parts(`
ELEMENT, CABIN AIR                      24.00
LABOR                                   15.00
TOTAL                                   39.00`), ['Cabin air element']);
});

test('a title whose price is the sum of the rows below it is no part', () => {
  assert.deepEqual(parts(`
FRONT BRAKES                           454.00
  Labor                                252.00
  Brake pads, ceramic                   78.00
  Brake rotor, front x2                124.00
TOTAL                                  454.00`), ['Ceramic brake pads', 'Front brake rotor']);
});

test('the oil in the name of a service is told as a part', () => {
  assert.deepEqual(parts('SYN BLEND 5W20 UP TO 5 QTS OIL CHANGE     59.99\nTOTAL                                   59.99'), ['Synthetic blend 5W-20, up to 5 qt']);
  assert.deepEqual(parts('OIL CHANGE 5W-30                        59.99\nTOTAL                                   59.99'), ['5W-30 oil']);
});

test('pads without a side are for the wheels of the rotors bought with them', () => {
  assert.deepEqual(bought(`
DURALAST GOLD BRAKE PADS DG1089         49.99
DURALAST FRONT ROTOR 53022   2 @ 64.99 129.98
SUBTOTAL                               179.97
TAX                                     15.66
TOTAL                                  195.63`).meant, ['front-pads']);
  assert.deepEqual(bought(`
DURALAST GOLD BRAKE PADS DG1089         49.99
TAX                                      4.35
TOTAL                                   54.34`).meant ?? [], [], 'nobody knows which ones');
});

test('a little of a fluid is for no job, enough of it is', () => {
  assert.deepEqual(bought('BRAKE FLUID DOT 3 12 OZ                  6.99\nTOTAL                                    6.99').meant ?? [], []);
  assert.deepEqual(bought('BRAKE FLUID DOT 3 32 OZ                 11.99\nTOTAL                                   11.99').meant, ['brake-fluid']);
  assert.deepEqual(bought('MOBIL 1 5W-30 1 QT                      11.99\nTOTAL                                   11.99').meant ?? [], []);
});

test('what an estimate offers is what it is meant for, and not what it only recommends', () => {
  const { is, jobs, meant, advice } = read(`
LOPEZ & DAUGHTER AUTO REPAIR
410 W Fourth St, Benson, AZ 85602
ESTIMATE 12874     11/19/2025
2008 PONTIAC TORRENT
FRONT BRAKES
  PADS                                  78.00
  ROTORS                               124.00
  LABOR                                180.00
ESTIMATE TOTAL                         382.00
We also recommend a new cabin air filter.`);
  assert.deepEqual({ is, jobs, meant, advice }, { is: 'estimate', jobs: [], meant: ['front-pads'], advice: [] });
});
