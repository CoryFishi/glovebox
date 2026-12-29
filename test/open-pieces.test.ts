import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasGaps, makesSense, piecesOf, type Line, type Run } from '../src/web/scan/open-pieces.ts';

/** Words 10 units high on a page of 100 × 100. Every letter is 5 wide. */
const run = (text: string, x: number, more: Partial<Run> = {}): Run => ({ text, x, y: 50, width: text.length * 5, size: 10, font: 'F', ...more });
const texts = (runs: Run[], lines: Line[] = []) => piecesOf(runs, lines, 0, 100, 100).map(({ text }) => text);

test('words next to each other are one piece, and columns are not', () => {
  assert.deepEqual(texts([run('filter', 18), run('Oil', 0), run('$9', 80)]), ['Oil filter', '$9']);
  assert.deepEqual(texts([run('Pa', 0), run('id', 10)]), ['Paid'], 'some programs write a word in parts');
  assert.deepEqual(texts([run('Oil', 0), run('Tire', 18, { y: 62 })]), ['Oil', 'Tire']);
  assert.deepEqual(texts([run('Oil', 0), run('$9', 18)], [{ x: 16, top: 40, bottom: 60 }]), ['Oil', '$9'], 'a line is between them');
});

test('a bold name and what is filled in behind it are two pieces', () => {
  assert.deepEqual(texts([run('Miles', 0, { font: 'Bold' }), run('184210', 30)]), ['Miles', '184210']);
  assert.deepEqual(texts([run('Miles', 0), run('184210', 30)]), ['Miles 184210']);
});

test('a word that is printed twice to look bold counts once', () => {
  assert.deepEqual(texts([run('TOTAL', 10), run('TOTAL', 10.4)]), ['TOTAL']);
});

test('where letters are set wide, words are further apart too', () => {
  assert.deepEqual(texts([run('BILL', 0, { gap: 0.3 }), run('TO', 30, { gap: 0.3 })]), ['BILL TO']);
  assert.deepEqual(texts([run('BILL', 0, { gap: 0.3 }), run('TO', 30)]), ['BILL', 'TO']);
});

test('a piece says where it is in shares of its page', () => {
  assert.deepEqual(piecesOf([run('Oil', 10)], [], 2, 100, 200), [{ text: 'Oil', page: 2, x: 0.1, y: 0.211, width: 0.15, height: 0.05 }]);
});

test('a word that misses a letter is told from a bullet in front of one', () => {
  assert.equal(hasGaps([run('Oil and \ufffdlter changed', 0)]), true);
  assert.equal(hasGaps([run('Oil and', 0), run('\ufffd', 40, { font: 'G' }), run('lter changed', 45)]), true, 'the letter has a font of its own');
  assert.equal(hasGaps([run('\uf0b7', 0, { font: 'Symbol' }), run('oil changed', 10)]), false);
  assert.equal(hasGaps([run('\uf0b7\tOil changed', 0)]), false);
});

test('letters that a font has mixed up are told from real words', () => {
  const real = 'SYN BLND OIL FLTR WIPER BLADES CABIN AIR FILTER ROTATE TIRES BRAKE INSPECTION COOLANT FLUSH LABOR PARTS';
  const mixed = real.replace(/[A-Z]/g, (letter) => String.fromCharCode(65 + ((letter.charCodeAt(0) - 65 + 29) % 26)));
  assert.equal(makesSense(real), true);
  assert.equal(makesSense(mixed), false);
  assert.equal(makesSense('$49.99 03/14/2026 184,210'), true, 'numbers alone say nothing');
  assert.equal(makesSense('\ue001\ue002\ue003 \ue004'), false);
});
