import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeCode, explainBank } from '../src/core/codes.ts';
import { formatChange, formatReading } from '../src/core/format.ts';
import { toBytes } from '../src/core/frames.ts';
import { decodeReading, decodeReadiness, READINGS, SHOWN } from '../src/core/readings.ts';

const decode = (pid: number, hex: string) => {
  const reading = READINGS.find((candidate) => candidate.pid === pid);
  assert.ok(reading);
  return decodeReading(reading, toBytes(hex));
};

// Worked examples from SAE J1979 and from the test suite of obdscope (MIT).
test('readings are calculated the way the standard says', () => {
  assert.equal(decode(0x0c, '1AF8'), 1726);
  assert.equal(decode(0x05, '7B'), 83);
  assert.equal(decode(0x05, '00'), -40);
  assert.equal(decode(0x0d, 'FF'), 255);
  assert.equal(decode(0x07, '80'), 0);
  assert.equal(decode(0x07, '00'), -100);
  assert.equal(decode(0x07, 'A3')?.toFixed(1), '27.3');
  assert.equal(decode(0x04, 'FF'), 100);
  assert.equal(decode(0x0e, '80'), 0);
  assert.equal(decode(0x10, '01AE'), 4.3);
  assert.equal(decode(0x0a, '64'), 300);
  assert.equal(decode(0x23, '03D4'), 9800);
  assert.equal(decode(0x14, '5AFF'), 0.45);
  assert.equal(decode(0x34, '80008000'), 1);
  assert.equal(decode(0x3c, '1F40'), 760);
  assert.equal(decode(0x42, '3714'), 14.1);
  assert.equal(decode(0xa6, '0001E240'), 12345.6);
});

test('a reply that is too short gives no reading', () => {
  assert.equal(decode(0x0c, '1A'), null);
  assert.equal(decode(0xa6, '0001E2'), null);
});

test('warning light, number of codes and self-tests', () => {
  assert.deepEqual(decodeReadiness(toBytes('81076504')), {
    light: true,
    count: 1,
    tests: {
      Misfires: true,
      'Fuel system': true,
      Components: true,
      'Catalytic converter': true,
      'Fuel vapor system': false,
      'Oxygen sensors': true,
      'Oxygen sensor heaters': true,
    },
  });
  assert.equal(decodeReadiness([0x81, 0x07]), null);
});

test('every reading is shown once, and has its own number', () => {
  assert.equal(new Set(SHOWN.map(({ id }) => id)).size, SHOWN.length);
  assert.equal(new Set(READINGS.map(({ pid }) => pid)).size, READINGS.length);
  for (const { id } of READINGS) assert.ok(SHOWN.some((shown) => shown.id === id), id);
});

test('US and metric units', () => {
  assert.equal(formatReading('coolant', 90, '°C', 'us'), '194 °F');
  assert.equal(formatReading('coolant', 90, '°C', 'metric'), '90 °C');
  assert.equal(formatReading('odometer', 12345.6, 'km', 'us'), '7,671 mi');
  assert.equal(formatReading('fuel_pressure', 300, 'fuel kPa', 'us'), '44 psi');
  assert.equal(formatReading('manifold_pressure', 33, 'kPa', 'us'), '33 kPa');
  assert.equal(formatReading('long_trim_1', 17.19, '%', 'us'), '+17.2%');
  assert.equal(formatReading('long_trim_1', -1.56, '%', 'us'), '−1.6%');
  assert.equal(formatReading('long_trim_1', -0.01, '%', 'us'), '0.0%');
  assert.equal(formatReading('intake_temperature', -0.2, '°C', 'metric'), '0 °C');
});

test('differences leave out the offset of a unit, and add up with the rounded values', () => {
  assert.equal(formatChange('coolant', 80, 90, '°C', 'us'), '+18 °F');
  assert.equal(formatChange('coolant', 90, 80, '°C', 'metric'), '−10 °C');
  assert.equal(formatChange('long_trim_1', 1.6, 12.5, '%', 'us'), '+10.9 points');
  assert.equal(formatChange('rpm', 650.1, 650.3, 'rpm', 'us'), 'same');
  assert.equal(formatChange('rpm', 679.4, 664.6, 'rpm', 'us'), '−14 rpm');
});

test('codes in plain words, without guessing', () => {
  assert.match(describeCode('P0171'), /lean/);
  assert.match(describeCode('P0420-2F'), /Catalytic converter/);
  assert.equal(describeCode('P0304'), 'Misfires on cylinder 4');
  assert.equal(describeCode('P0352'), 'Ignition coil circuit B');
  assert.match(describeCode('P1101'), /Maker-specific/);
  assert.match(describeCode('P0A7B'), /Hybrid/);
  assert.match(describeCode('U0999'), /Communication/);
  assert.match(explainBank(describeCode('P0174')) ?? '', /opposite cylinder 1/);
  assert.equal(explainBank(describeCode('P0304')), null);
});
