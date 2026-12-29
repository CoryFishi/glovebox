import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currencyFor, formatAbout, formatMoney, fromKm, parseNumber, toKm } from '../src/core/format.ts';

test('mileage is understood however its thousands are written', () => {
  for (const typed of ['118900', '118,900', '118.900', '118 900', '118’900', ' 118,900 mi', '118,900.0']) assert.equal(parseNumber(typed, true), 118_900, typed);
  assert.equal(parseNumber('1,118,900', true), 1_118_900);
  assert.equal(parseNumber('118900.4', true), 118_900.4);
  for (const typed of ['118900mi', '118,900 miles', '118900 km']) assert.equal(parseNumber(typed, true), 118_900, typed);
});

test('a mileage that could mean two things is refused instead of saved a thousand times too low', () => {
  for (const typed of ['62k', '116,8', '116.8k', '12.4', '118,90']) assert.equal(parseNumber(typed, true), null, typed);
});

test('gallons and money keep their decimals', () => {
  const typed = { '10.612': 10.612, '10,6': 10.6, '48.20': 48.2, '48,20 €': 48.2, '$1,234.50': 1234.5, '1.234,50': 1234.5, '1,250': 1250, '12.': 12, '7': 7 };
  for (const [text, number] of Object.entries(typed)) assert.equal(parseNumber(text), number, text);
});

test('what isn’t one number is refused', () => {
  for (const typed of ['', ' ', 'a lot', '-5', '12 or 13', '1/2']) assert.equal(parseNumber(typed), null, typed);
  assert.equal(parseNumber('about 100'), 100);
});

test('miles come back as they were typed', () => {
  for (let miles = 0; miles < 250_000; miles += 997) assert.equal(fromKm(toKm(miles, 'us'), 'us'), miles);
});

test('estimates and prices read like people say them', () => {
  assert.equal(formatAbout(toKm(118_437, 'us'), 'us'), '118,000 mi');
  assert.equal(formatAbout(toKm(1342, 'us'), 'us'), '1,300 mi');
  assert.equal(formatAbout(3, 'metric'), '10 km');
  assert.equal(formatMoney({ amount: 48, currency: 'USD' }), '$48');
  assert.equal(formatMoney({ amount: 48.2, currency: 'USD' }), '$48.20');
  assert.equal(currencyFor('de-DE'), 'EUR');
  assert.equal(currencyFor('en-CA'), 'CAD');
});
