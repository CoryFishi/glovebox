import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutVin } from '../src/core/vin.ts';

test('only the end of a VIN is kept', () => {
  for (const [said, kept] of [
    ['VIN 2CKDL43F086000417', 'VIN …0417'],
    ['VIN: 2CKDL43F086000417, 116,800 mi', 'VIN: …0417, 116,800 mi'],
    ['vin 2ckdl43f086000417', 'vin …0417'],
    ['VIN 2 C K D L 4 3 F 0 8 6 0 0 0 4 1 7', 'VIN …0417'],
    // Up to eight letters come first.
    ['SALLMAMH45A000417', '…0417'],
    ['WVWZZZ1KZ6W000417', '…0417'],
    // The way text recognition misreads it.
    ['2CKDL43FO86OOO417', '…O417'],
    ['2CKDL43F0860OOIIO', '…OIIO'],
    ['2CKDL43F0860004H7', '…04H7'],
  ]) assert.equal(withoutVin(said!), kept);
});

test('words without the spaces between them are no VIN', () => {
  for (const words of [
    'Recommend next service on Oct 08, 2003or106417miles.', '2003OR106417MILES', 'ODOMETEROUT103417', 'NEXTSERVICE106417', 'INVOICENO00556688',
    'WORKORDER12345678', '20031008123456789', 'Invoice 00556688', '103417 miles on Oct 08, 2003',
  ]) assert.equal(withoutVin(words), words);
});
