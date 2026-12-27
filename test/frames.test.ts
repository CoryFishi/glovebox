import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCode } from '../src/core/codes.ts';
import { parseReply, toBytes, toHex } from '../src/core/frames.ts';

/*
 * Many of these adapter replies come from the test suites of obdscope
 * (https://github.com/PaulJulius/obdscope) and Caruspex
 * (https://github.com/SenseiIssei/Caruspex), both under the MIT license.
 */

/** Messages as 'computer: bytes', which is easier to compare. */
function read(protocol: string, ...lines: string[]) {
  const { answers, damaged } = parseReply(lines, protocol);
  return { messages: answers.map(({ computer, data }) => `${computer}: ${data.map(toHex).join(' ')}`), damaged };
}

test('older cars: header and checksum are cut off', () => {
  assert.deepEqual(read('1', '41 6B 10 41 0C 1A F8 E5'), { messages: ['10: 41 0C 1A F8'], damaged: false });
  assert.deepEqual(read('3', '48 6B 10 41 0C 1A F8 C2', '48 6B 18 41 0C 00 00 00').messages, ['10: 41 0C 1A F8', '18: 41 0C 00 00']);
  assert.deepEqual(read('5', '83F110410D32E6', '80F11803410D32F0').messages, ['10: 41 0D 32', '18: 41 0D 32']);
});

test('CAN: padding is cut off, spaces are optional', () => {
  assert.deepEqual(read('6', '7E8 06 41 00 BE 3F A8 13 00', '7E9064100981800 01AA'), {
    messages: ['7E8: 41 00 BE 3F A8 13', '7E9: 41 00 98 18 00 01'],
    damaged: false,
  });
  assert.deepEqual(read('7', '18 DA F1 10 03 41 0D 32').messages, ['10: 41 0D 32']);
  assert.deepEqual(read('7', '18DAF11004410C1AF8AAAA', '18DAF118037F0112').messages, ['10: 41 0C 1A F8', '18: 7F 01 12']);
});

test('CAN: long messages are put back together', () => {
  assert.deepEqual(read('7', '18DAF110 10 0A 43 04 01 33 03 01', '18DAF110 21 04 20 07 00 AA AA AA'), {
    messages: ['10: 43 04 01 33 03 01 04 20 07 00'],
    damaged: false,
  });
});

test('CAN: two long messages at once stay apart', () => {
  const { messages, damaged } = read(
    '6',
    '7E8 10 14 49 02 01 57 56 57',
    '7E9 10 14 49 02 01 57 56 57',
    '7E8 21 5A 5A 5A 31 4B 5A 41',
    '7E9 21 5A 5A 5A 31 4B 5A 41',
    '7E9 22 57 30 30 30 30 30 32',
    '7E8 22 57 30 30 30 30 30 31',
  );
  assert.equal(damaged, false);
  assert.deepEqual(messages.map((message) => message.slice(0, 3) + message.at(-1)), ['7E92', '7E81']);
});

test('CAN: the frame number starts over after 15', () => {
  const lines = ['7E8 10 7D 62 F1 90 00 00 00'];
  for (let i = 1; i <= 17; i++) lines.push(`7E8 2${(i % 16).toString(16)} ${toHex(i).repeat(7)}`.toUpperCase());
  const { answers, damaged } = parseReply(lines, '6');
  assert.equal(damaged, false);
  assert.equal(answers[0]?.data.length, 0x7d);
  assert.equal(answers[0]?.data.at(-1), 17);
});

test('a lost frame is noticed, and nothing after it is used', () => {
  const lost = ['7E8 10 1A 59 02 FF 01 01 01', '7E8 21 11 02 02 02 22 03 03', '7E8 23 05 05 55 06 06 06 66'];
  assert.deepEqual(read('6', ...lost), { messages: [], damaged: true });
  assert.equal(read('6', '7E8 10 0A 43 04 01 33 01 34').damaged, true);
  assert.equal(read('6', '7E8 21 01 35 01 36 00 00 00').damaged, true);
  assert.deepEqual(read('6', '7E8 04 43 01 01 33', '7E9 10 0A 43 04 01 33 01 34'), { messages: ['7E8: 43 01 01 33'], damaged: true });
});

test('a frame that arrives twice counts once', () => {
  const start = '7E8 10 0A 43 04 01 33 01 34';
  const end = '7E8 21 01 35 01 36 00 00 00';
  assert.deepEqual(read('6', start, end, end), { messages: ['7E8: 43 04 01 33 01 34 01 35 01 36'], damaged: false });
});

test('garbled lines are damage, never silence', () => {
  assert.equal(read('6', '7E8 04 43 01 0~ 33', '7E9 02 43 00').damaged, true);
  assert.equal(read('6', '7E8 04 43 01 01').damaged, true);
  assert.equal(read('6', '7E8 10 0A 43 04 01', '7E8 21 01 35 01 36 00 00 00').damaged, true);
  assert.equal(read('1', '48 6B 10 43 01 33 00 00 00 00 1C <RX ERROR').damaged, true);
  assert.equal(read('6', 'CAN ERROR').damaged, true);
  assert.equal(read('6', 'BUFFER FULL').damaged, true);
});

test('what the adapter says on its own is not damage', () => {
  assert.deepEqual(read('6', 'NO DATA'), { messages: [], damaged: false });
  assert.deepEqual(read('6', '?'), { messages: [], damaged: false });
  assert.deepEqual(read('6', 'SEARCHING...', '7E8 02 43 00'), { messages: ['7E8: 43 00'], damaged: false });
  assert.deepEqual(read('6', 'SEARCHING...7E8 02 43 00'), { messages: ['7E8: 43 00'], damaged: false });
  assert.deepEqual(read('3', 'BUS INIT: ...OK', '48 6B 10 41 0D 32 00').messages, ['10: 41 0D 32']);
});

test('codes are read for every area of the car', () => {
  const codes = ['0300', '4123', '8456', 'C789', '0A80'].map((hex) => toCode(...(toBytes(hex) as [number, number])));
  assert.deepEqual(codes, ['P0300', 'C0123', 'B0456', 'U0789', 'P0A80']);
});
