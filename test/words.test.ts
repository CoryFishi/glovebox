import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carNow } from '../src/core/now.ts';
import type { Listed, Written } from '../src/core/papers/paper.ts';
import { unbroken } from '../src/core/words.ts';
import { leftOutTexts, partWords } from '../src/web/papers/in-words.ts';
import { entry, miles, TODAY, torrent } from './log.ts';

/** How the page writes what a receipt or a manual says. */

test('a number and its unit stay on one line', () => {
  assert.equal(unbroken('Tighten them again after 50 miles (80 km).'), 'Tighten them again after 50\u00a0miles (80\u00a0km).');
  assert.equal(unbroken('Wait 15 minutes. 2 bolts hold it, 10 °C is enough.'), 'Wait 15\u00a0minutes. 2 bolts hold it, 10\u00a0°C is enough.');
});

test('a part on a receipt is told as people say it, with its number apart', () => {
  const parts: [text: string, what: string, number?: string][] = [
    ['Oil 5W-30 12345616, 5', '5 × Oil 5W-30', '12345616'],
    ['Oil filter ACD PF47', 'Oil filter', 'ACD PF47'],
    ['Mobil 1 high mileage 5W-30, 5 qt', 'Mobil 1 high mileage 5W-30, 5 qt'],
    ['0W-20 full synthetic 08798-9163, 4', '4 × 0W-20 full synthetic', '08798-9163'],
    ['Washer, drain 14 mm 94109-14000', 'Washer, drain 14 mm', '94109-14000'],
    ['Thermostat, 1', 'Thermostat'],
    // The grade of an oil, a size and a lone number are no numbers of a part.
    ['SAE 5W-30', 'SAE 5W-30'],
    ['Tires 235/60R17, 4', '4 × Tires', '235/60R17'],
    ['PF47', 'PF47'],
  ];
  for (const [text, what, number] of parts) assert.deepEqual({ ...partWords(text) }, { what, number }, text);
});

test('the page of a history says what has no entry, and why', () => {
  const log = carNow(torrent, [torrent, entry(torrent, 'mileage', '2025-01-10', { odometer: miles(140_020) }), entry(torrent, 'mileage', '2025-03-10', { odometer: miles(140_620) })], 'us', TODAY);
  const reading = (line: number, on: string, distance: number): Listed => ({ kind: 'mileage', line, filled: { on, odometer: miles(distance) } });
  const told = (listed: Listed[], ...left: Written[]) => leftOutTexts([{ is: 'list', listed, name: undefined, left }], log, 'us');

  assert.deepEqual(told([reading(0, '2025-02-01', 140_300)]), []);
  assert.deepEqual(told([reading(0, '2025-02-01', 140_300), reading(1, '2025-02-02', 144_904)]), ['144,904 mi on Feb 2, 2025 is left out, because it doesn’t fit the others.']);
  assert.deepEqual(told([reading(0, '2025-02-01', 144_300), reading(1, '2025-02-02', 144_904)]), ['144,300 mi on Feb 1, 2025 and 144,904 mi on Feb 2, 2025 are left out, because they don’t fit the others.']);
  assert.deepEqual(told([1, 2, 3, 4].map((day) => reading(day, `2025-02-0${day}`, 144_000 - 100 * day))), ['4 readings of the mileage are left out, because they don’t fit the others.']);
  assert.deepEqual(told([{ kind: 'work', line: 0, filled: { on: '2031-03-04', jobs: ['oil'] } }], { text: 'Coolant flush 129.00' }), ['1 line is left out, because Mar 4, 2031 can’t be right.', '1 line wasn’t clear, so it isn’t in the log: “Coolant flush 129.00”.']);

  const early: Listed = { kind: 'work', line: 6, filled: { on: '2031-03-04', jobs: ['oil'] }, written: { text: '3/4/2031, Oil', row: 7 } };
  const row = (number: number, sheet?: string): Written => ({ text: `13/45/2024, Coolant flush ${number}`, row: number, ...(sheet && { sheet }) });
  assert.deepEqual(told([early], row(8)), ['Row 7 is left out, because Mar 4, 2031 can’t be right.', 'Row 8 wasn’t clear, so it isn’t in the log: “13/45/2024, Coolant flush 8”. Put it right there, then add the file again.']);
  assert.deepEqual(told([], row(8, 'Repairs'), row(9, 'Repairs')), ['Rows 8 and 9 of “Repairs” weren’t clear, so they aren’t in the log: “13/45/2024, Coolant flush 8” and “13/45/2024, Coolant flush 9”. Put them right there, then add the file again.']);
  assert.deepEqual(told([], row(8), row(9), row(12), row(20)), ['Rows 8, 9, 12 and 20 weren’t clear, so they aren’t in the log. Put them right there, then add the file again.']);
  assert.deepEqual(told([], ...Array.from({ length: 30 }, (_, index) => row(index))), ['30 rows weren’t clear, so they aren’t in the log. Put them right there, then add the file again.']);
  assert.match(told([], { text: 'Noise '.repeat(60), row: 3 })[0]!, /^Row 3 wasn’t clear, so it isn’t in the log: “(?:Noise ){23}N…”\. Put it right there, then add the file again\.$/);
});
