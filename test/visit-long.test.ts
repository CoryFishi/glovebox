import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, visitsOn } from './visit-text.ts';

/** Rules that can read the same words in two ways need twice as long for every further word, and then the page stands still. */
const REPEATED: readonly [before: string, word: string, times: number, after: string][] = [
  ['', '1234 ', 22, '– Window regulator replaced'],
  ['', '1234 5 ', 22, '– Window regulator replaced'],
  ['Tires ', '12 ', 22, 'x'],
  ['New ', 'tire-', 60, ''],
  ['', 'pads ', 22, ''],
  ['', 'brake ', 22, ''],
  ['', 'safety ', 26, ''],
  ['Service B ', '1 ', 26, 'x'],
  ['Courtesy ', 'multi point ', 26, ''],
  ['', 'semi metallic ', 26, ''],
  ['Door lock ', ', ', 26, 'replaced'],
  ['Labor ', '.', 300, ''],
  ['', 'A ', 40, ''],
  ['', 'x4 ', 40, ''],
  ['', 'and ', 40, ''],
];

test('a long line of numbers, marks or the same word is read at once', () => {
  visitsOn(invoice('Oil change  60.00'));
  for (const [before, word, times, after] of REPEATED) {
    const timed = () => {
      const start = performance.now();
      visitsOn(invoice(`${before}${word.repeat(times)}${after}  150.00`));
      return performance.now() - start;
    };
    // A computer that is busy with other things is slow now and then, and such a rule always.
    const took = [1, 2, 3, 4].reduce((best) => (best < 250 ? best : timed()), Infinity);
    assert.ok(took < 250, `${took.toFixed(0)} ms for ${times} times “${word}”`);
  }
});
