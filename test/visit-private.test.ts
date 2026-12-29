import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPrivate } from '../src/core/papers/visit-private.ts';
import { invoice, read, type Given } from './visit-text.ts';

const PHOTO: Given = { photo: 0.97 };

type Line = string | [text: string, price: string];
const bill = (lines: Line[], given?: Given) => {
  const { jobs, others, parts, advice } = read(invoice(...lines.map((line) => (typeof line === 'string' ? line : line[0].padEnd(60) + line[1].padStart(8)))), given);
  return { jobs, others, parts, advice };
};

/** On a crooked photo a price can end up beside any line. The total doesn't need this one, so it belongs somewhere else. */
const slippedTo = (line: string, given?: Given) => bill([[line, '44.99'], '', ['Replaced drive belt', '120.00'], ['Labor', '80.00'], ['TOTAL', '200.00']], given);
const NOTHING_MORE = { jobs: ['drive-belt'], others: [], parts: [], advice: [] };

/** Nothing else on the paper, so the total can't say whether something is missing. */
const paidFor = (line: string) => bill([[line, '84.99'], ['TOTAL', '84.99']]);
const withLabor = (line: string) => bill([[line, '84.99'], ['Labor', '80.00'], ['TOTAL', '164.99']]);

test('a price that slipped into a line about the customer sells nothing', () => {
  const lines = [
    'VANCE, ROBIN', 'Robin Vance', 'Customer: Robin Vance', '88 Elm Street', 'Benson, AZ 85602', '(520) 555-0144', 'robin@example.com', 'VISA ending ****0119',
    'Plate GBX2217', 'Tag# 118', 'Tag: 6GB 441   Color: Gray', 'VIN 1G2XX00X08F000000', 'Mileage 103,944   Tag   GBX-2210', 'Hi Robin,', 'Hi this is Kim from Saddle Road Garage',
  ];
  for (const line of lines) for (const given of [undefined, PHOTO]) assert.deepEqual(slippedTo(line, given), NOTHING_MORE, `${line}${given ? ', on a photo' : ''}`);
});

test('nor does one in a line about the car, the shop or the people who work there', () => {
  const lines = [
    '2008 Pontiac Torrent AWD', '2008 Pontiac Torrent AWD, 3.4L V6, white', '08/PONTIAC/TORRENT/4DR AWD', '2008 Pontiac Torrent 3.4L, 151,204 miles', 'SADDLE ROAD GARAGE',
    'Advisor: Kim', 'Cashier TAMMY', 'Service advisor Robin', 'Robin Vance, Service Manager', 'Installed in lot by Robin', 'Greeter: ROBIN  Lower bay: KIM  Tires: SAM', 'STORE TXK 14',
  ];
  for (const line of lines) for (const given of [undefined, PHOTO]) assert.deepEqual(slippedTo(line, given), NOTHING_MORE, `${line}${given ? ', on a photo' : ''}`);
});

test('nor does one beside a label or a heading', () => {
  const lines = [
    'Promised date: 03/07/2026', 'COLOR   MILEAGE IN / OUT   TAG', 'QTY   DESCRIPTION   PRICE', 'Customer states:', 'Recommended services', 'DECLINED JOBS', 'Payment type', 'Status: closed',
    'Description', 'Service performed', 'Work completed', 'Vehicle inspection report', 'Customer copy',
  ];
  for (const line of lines) for (const given of [undefined, PHOTO]) assert.deepEqual(slippedTo(line, given), NOTHING_MORE, `${line}${given ? ', on a photo' : ''}`);
});

test('small print and what a shop tells everybody are neither work nor parts', () => {
  const lines = [
    'We guarantee parts and labor for 24 months', 'You agree that we have a lien on this car until it is paid', 'Thank you for trusting us with your car', 'Please check your lug nuts again after 50 miles',
    'We are not responsible for things left in the car', 'Your car is ready for pickup',
  ];
  for (const line of lines) for (const given of [undefined, PHOTO]) {
    const { jobs, others, parts } = slippedTo(line, given);
    assert.deepEqual([jobs, others, parts], [['drive-belt'], [], []], `${line}${given ? ', on a photo' : ''}`);
  }
});

test('a story that begins with the car gives no part with the name of the car', () => {
  const { others, parts } = paidFor('2008 Pontiac Torrent 3.4L. Reman alternator, tested and charging at 14.2 volts');
  assert.deepEqual([others, parts], [['Reman alternator, tested and charging at 14.2 volts'], []]);
});

test('the name of a car or of a seat in it doesn’t keep a part from being one', () => {
  assert.deepEqual(withLabor('Wiper blade set 2008 Pontiac Torrent').parts, ['Wiper blade set 2008 Pontiac Torrent']);
  assert.deepEqual(withLabor('Driver seat cover').parts, ['Driver seat cover'], 'somebody has paid for it');
  assert.deepEqual(slippedTo('Driver seat cover').parts, [], 'nobody has');
});

test('the number of a part is no town and no phone', () => {
  assert.deepEqual(withLabor('Air filter CA11476').parts, ['Air filter CA11476']);
  assert.deepEqual(withLabor('Alternator 104210-3410').parts, ['Alternator 104210-3410']);
  assert.deepEqual(['Alternator 104210-3410', 'Air filter CA11476', 'License plate lamp 194', 'Radiator cap 16 PSI'].filter(isPrivate), []);
  assert.deepEqual(['Call 520-555-0144', 'robin@example.com', 'VISA ****0119', 'Plate GBX2217'].filter((text) => !isPrivate(text)), []);
});

test('on a photo a part has to be known as a thing, or stand between the others and their total', () => {
  const one = (line: string) => bill([['Oil change', '52.00'], [line, '12.00'], ['Labor', '20.00'], ['TOTAL', '84.00']], PHOTO).parts;
  for (const thing of ['R134A   1.8 LB', 'Shop towel 6PK', 'Bosch ICON 26A driver side', 'Filter PF61']) assert.equal(one(thing).length, 1, thing);
  assert.deepEqual(bill([['Belt tensioner', '61.00'], ['Zerk 1/4-28', '3.00'], ['Belt, 6PK', '38.00'], ['Labor', '80.00'], ['TOTAL', '182.00']], PHOTO).parts.length, 3, 'nobody has to know a zerk');
  assert.deepEqual(bill([['Cottonwood Crossing', '12.00'], '', '', '', ['Oil change', '52.00'], ['TOTAL', '64.00']], PHOTO).parts, [], 'above everything it is the name of a place');
});

test('a heading of what was declined stays one if a price stands beside it', () => {
  for (const given of [undefined, PHOTO]) {
    const { jobs } = bill([['Oil change', '52.00'], ['TOTAL', '52.00'], '', ['DECLINED JOBS', '44.99'], 'Front brake pads', 'Coolant flush'], given);
    assert.deepEqual(jobs, ['oil']);
  }
});

test('what was offered and refused in the same breath wasn’t done, also beside a price', () => {
  const { jobs } = bill([['Oil change', '52.00'], ['New wiper blades, set. Offered, customer said no', '34.00'], ['TOTAL', '86.00']], PHOTO);
  assert.deepEqual(jobs.filter((job) => job.startsWith('wipers') && !job.endsWith('?')), []);
  assert.ok(jobs.includes('oil'));
});

test('a battery that took a beating wasn’t replaced for nothing', () => {
  assert.deepEqual(bill([['Oil change', '52.00'], ['Your battery took a beating this winter', '0.00'], ['TOTAL', '52.00']]).jobs, ['oil']);
});

test('how full a tire and how thick a pad is, is no part', () => {
  for (const line of ['LF 35 PSI RF 35 PSI', 'Set to 35 PSI', 'LF 7/32 RF 7/32', 'Front brake pads 7 mm']) assert.deepEqual(slippedTo(line, PHOTO).parts, [], line);
});
