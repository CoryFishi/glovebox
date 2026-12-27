import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Elm } from '../src/core/elm.ts';
import { isReadOnly } from '../src/core/guard.ts';

test('refuses everything that could change a car', () => {
  const dangerous = [
    '04', // clear codes
    '14FFFFFF', // clear codes, newer standard
    '0800', // start a test
    '1003', // open a special session
    '1101', // restart a computer
    '2701', // ask for access
    '2EF190', // write a value
    '2F1234', // move a part
    '3101FF00', // start a routine
    '3400', // start a software download
    '3E00',
    '8501',
  ];
  for (const command of dangerous) assert.equal(isReadOnly(command), false, command);
});

test('refuses adapter commands that send raw data or change the adapter for good', () => {
  for (const command of ['ATMA', 'ATSH7E0', 'ATPP2CSV01', 'ATPP2CON', 'AT@3ABC', 'ATBRD10', 'ATLP', 'ATCAF0', 'STP33', 'STPX']) {
    assert.equal(isReadOnly(command), false, command);
  }
});

test('refuses a second command hidden behind a first', () => {
  for (const command of ['03\r04', '010C\n04', '03 04', '0104 ', '', ' ', '01', '010', '010C0', '2204']) {
    assert.equal(isReadOnly(command), false, JSON.stringify(command));
  }
});

test('allows the questions a check-up needs', () => {
  for (const command of ['ATZ', 'ATSP6', '0100', '010C', '020200', '03', '07', '0A', '0902', '22F40C', '22F501', '22F802', '19423308FF', '1942330402', '195533']) {
    assert.equal(isReadOnly(command), true, command);
  }
});

test('a refused command never reaches the adapter', async () => {
  const sent: string[] = [];
  const elm = new Elm({ write: async (text) => void sent.push(text), onText() {}, onClose() {}, close: async () => {} });
  await assert.rejects(elm.send('04'), /only reads/);
  assert.deepEqual(sent, []);
});
