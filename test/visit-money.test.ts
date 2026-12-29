import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read, visitsOn, type Given } from './visit-text.ts';

/** What an invoice with these lines cost. */
const cost = (lines: string, given?: Given) => read(invoice(...lines.replace(/^\n/, '').split('\n')), given).cost;
const PHOTO: Given = { photo: 0.97 };

test('the cost is the total with tax, not what was paid with or saved', () => {
  const lines = `
OIL CHANGE, FULL SYNTHETIC              79.99
TIRE ROTATION                           20.00
PARTS TOTAL                             45.10
LABOR TOTAL                             54.89
SUBTOTAL                                99.99
SALES TAX 8.7%                           3.92
TOTAL                                  103.91
CASH TENDERED                          120.00
CHANGE DUE                              16.09
YOU SAVED                               15.00
CARD ENDING IN 4417`;
  assert.equal(cost(lines), '103.91');
  assert.equal(cost(lines, PHOTO), '103.91');
});

test('the total has many names', () => {
  for (const name of ['Total due', 'GRAND TOTAL', 'INVOICE AMOUNT', 'AMT DUE', 'NET DUE', 'BALANCE DUE', 'You paid', 'TOTAL SALE', 'TTL', 'T0TAL']) {
    assert.equal(cost(`OIL CHANGE                              43.95\n${name.padEnd(40)}47.25\nTERMS: NET DUE 30 DAYS`), '47.25', name);
  }
  assert.equal(cost(`
OIL CHANGE                              43.95
SUB                                     43.95
TAX                                      3.30
PLEASE PAY THES AMOUNT                  47.25`, PHOTO), '47.25', 'one that is hard to read is the sum of the others');
});

test('a total that nothing proves is only sure if it stood in the file as words', () => {
  const lines = `
WHEEL ALIGNMENT
OIL CHANGE                              49.99
TOTAL                                  148.35`;
  assert.equal(cost(lines), '148.35');
  assert.equal(cost(lines, { photo: 1 }), '148.35', 'also once the paper is saved, and every piece has a number for how sure it is');
  assert.equal(cost(lines, PHOTO), '148.35?');
  assert.equal(cost(`${lines}\nVISA                                   148.35`, PHOTO), '148.35', 'it stands there twice');
  assert.equal(cost('OIL CHANGE\nTOTAL                                   49.99', PHOTO), '49.99', 'there is no other amount it could be');
});

test('a balance of zero after a payment isn’t what it cost, but a warranty repair is free', () => {
  assert.equal(cost(`
FRONT BRAKE PADS AND ROTORS            389.00
TAX                                     27.23
TOTAL                                  416.23
PAID VISA                              416.23
BALANCE DUE                              0.00`), '416.23');
  assert.equal(cost(`
RECALL 24V-118: REPLACED FUEL PUMP       0.00
CUSTOMER TOTAL                           0.00`), '0.00');
  assert.equal(cost(`
REPLACED LEFT HEADLIGHT BULB            38.00
WARRANTY PAYS                          -38.00
CUSTOMER PAYS                            0.00`), '0.00');
});

test('what the insurance paid is not the owner’s', () => {
  assert.equal(cost(`
REPAIR REAR BUMPER                    1200.00
REFINISH                               609.43
TOTAL                                 1809.43
INSURANCE PAID                       -1309.43
DEDUCTIBLE, PAID BY CUSTOMER           500.00`), '500.00');
  // A photo can have a gap in the word that tells it.
  assert.equal(cost(`
WINDSHIELD                             389.00
LABOR                                  110.00
TOTAL                                  499.00
INSUR ANCE PAYMENT                    -499.00
CUSTOMER PAYS                            0.00`, PHOTO), '0.00');
  // If the word can't be read at all, the arithmetic still tells it.
  const damaged = (words: string, share: string) => cost(`
REPAIR REAR BUMPER                    1200.00
REFINISH                               609.43
TOTAL                                 1809.43
${words.padEnd(37)}-1309.43
${share.padEnd(38)} 500.00`, PHOTO);
  for (const words of ['NETISURANCEP-AY', 'Aid by nsurance, check 88120', 'COVERAG E A-1']) assert.equal(damaged(words, 'DEDUCTIBLE'), '500.00', words);
  assert.equal(cost(`
OIL CHANGE                              50.00
WIPER BLADES                            20.00
TOTAL                                   70.00
V1ZA 4471                               70.00
DEDUCTIBLE                               0.00`, PHOTO), '70.00', 'the owner has paid all of it');
  // If the point is gone from what the insurance paid, the paper has two answers.
  assert.equal(cost(`
WINDSHIELD                             389.00
LABOR                                  110.00
TOTAL                                  499.00
INSURANCE PAYMENT                       49900
CUSTOMER PAYS                            0.00`, PHOTO), '499.00?');
});

test('an amount that may have lost its point on a photo is never sure, until one with cents proves it', () => {
  const total = (lines: string) => cost(`
OIL CHANGE                               3.50
WIPER BLADES                             2.50
${lines}`, PHOTO);
  assert.equal(total('TOTAL                                    $600'), '600.00?', 'it was 6.00');
  assert.equal(total('TOTAL                                      $6'), '6.00');
  assert.equal(cost(`
OIL CHANGE
TOTAL                                    $600
CASH                                     $600`, PHOTO), '600.00?', 'all of them can have lost it');
  assert.equal(cost(`
OIL CHANGE
TOTAL                                    $600
CASH                                     $600`), '600.00', 'a file loses nothing');
});

test('whole dollars count if they add up', () => {
  const lines = `
Front struts                              220
Labor                                     180
Total                                     400`;
  assert.equal(cost(lines), '400.00');
  assert.equal(cost(lines.replace(' 400', '$400')), '400.00', 'also if only the total has a dollar sign');
  assert.equal(cost(lines, PHOTO), '400.00?', 'on a photo it could be 4.00');
});

test('spaces, commas, a wrong dollar sign and letters in an amount are put right', () => {
  assert.equal(cost(`
OIL CHANGE                              43.95
TAX                                      3.3O
TOTAL                                   47 .25`, PHOTO), '47.25');
  assert.equal(cost(`
OIL CHANGE                              43.95
TAX                                      3.30
TOTAL                                  S47.25`, PHOTO), '47.25');
  assert.equal(cost(`
OIL CHANGE                              43.95
TAX                                      3.30
TOTAL                                  547.25`, PHOTO), '47.25', 'the sum tells that the 5 is a $');
  assert.equal(cost(`
OIL CHANGE                              43,95
TAX                                      3.30
TOTAL                                   47,25`, PHOTO), '47.25');
});

test('a comma that was read as a point is one again', () => {
  assert.equal(cost('REBUILT TRANSMISSION INSTALLED         $3.610.00\nTAX                                      $240.00\nTOTAL                                  $3.850.00'), '3850.00');
});

test('the last number of a sentence is no part of the price behind it', () => {
  assert.equal(cost('REPLACED IGNITION COIL ON CYLINDER 3.     205.00\nTOTAL                                     205.00'), '205.00');
});

test('on some forms every amount stands below its name', () => {
  assert.equal(cost(`
REPLACED IGNITION COIL                        Total Parts:
                                              58.10
                                              Total Labor:
                                              90.00
                                              TOTAL:
                                              148.10`), '148.10');
});

test('a gap in an amount may hide a part of it', () => {
  assert.equal(cost('BRAKES                                1 249.99\nTOTAL                                 1 249.99', PHOTO), '249.99?');
  assert.equal(cost('BRAKES                                  210.00\nTAX                                      39.99\nTOTAL                                 1 249.99', PHOTO), '249.99', 'the sum proves that there was nothing before it');
});

test('a price for each, for an hour or for a day is no total', () => {
  assert.equal(cost(`
WIPER BLADES  2 @ 24.00                 48.00
TAX                                      3.36
TOTAL                                   51.36
STORAGE AFTER 3 DAYS IS $35 A DAY`), '51.36');
  assert.equal(cost(`
Diagnosis, 1.5 hr at $140/hr           210.00
Total                                  210.00`), '210.00');
});

test('a coupon is taken off, and a price in a sentence is not', () => {
  assert.equal(cost(`
OIL CHANGE                              79.99
COUPON SPRING10                        -10.00
TAX                                      4.90
TOTAL                                   74.89`, PHOTO), '74.89');
  assert.equal(cost(`
Oil change                              59.99
Total                                   59.99
We would also do the cabin air filter ($48) next time.`), '59.99');
});

test('the estimate on an invoice isn’t what it cost in the end', () => {
  assert.equal(cost(`
ORG. ESTIMATE                          350.00
REVISED ESTIMATE                       420.00
REPLACED ALTERNATOR                    389.00
TAX                                     27.23
TOTAL INVOICE                          416.23`), '416.23');
});

test('two totals that contradict each other are a question', () => {
  const [visit] = visitsOn(invoice('OIL CHANGE                              49.99', 'TOTAL                                   53.49', 'TOTAL                                   58.49'), PHOTO);
  assert.equal(visit?.cost?.sure, false);
  assert.deepEqual([visit.cost.value, ...(visit.cost.or ?? [])].map(({ amount }) => amount).sort(), [53.49, 58.49]);
});

test('the only amount on a short note is what it cost', () => {
  assert.equal(read('SMOG CHECK STATION 12\n05/21/2026\nPASSED EMISSIONS TEST\nFEE PAID  $17.00').cost, '17.00');
  assert.equal(read('May 3, 2026\nPut in a new battery at Rim Country Tire, $189.').cost, '189.00');
});

test('the currency is the one on the paper', () => {
  assert.equal(cost('Ölwechsel  79,90 €\nTotal  1.079,90 €'), '1079.90 EUR');
  assert.equal(cost('Oil change  £59.00\nTotal  £59.00'), '59.00 GBP');
  assert.equal(cost('OIL CHANGE  79.99\nTOTAL CAD  79.99'), '79.99 CAD');
  assert.equal(cost('Oil change  59.00\nTotal  59.00', { currency: 'EUR' }), '59.00 EUR', 'where it says nothing, it is what the owner pays with');
});
