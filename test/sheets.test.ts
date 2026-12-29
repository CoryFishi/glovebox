import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Piece } from '../src/core/records.ts';
import { framesOf } from '../src/web/papers/sheets.ts';

/** The frames around what was read on a receipt. */

const LINE = 0.02;
/** As tall as it is wide, so that both directions count in the same shares. */
const SQUARE = 1;
const word = (text: string, x: number, y: number, width = 0.1): Piece => ({ text, page: 0, x, y, width, height: LINE });

test('words of one line and lines right below each other share a frame', () => {
  const row = [word('Replace', 0.1, 0.3), word('brake', 0.22, 0.301), word('pads', 0.34, 0.299)];
  const [frame, ...others] = framesOf(row, SQUARE);
  assert.equal(others.length, 0);
  assert.ok(frame!.left < 0.1 && frame!.left + frame!.width > 0.44);
  assert.equal(framesOf([...row, word('and rotors', 0.1, 0.33)], SQUARE).length, 1, 'the text goes on in the next line');
});

test('what stands apart has a frame of its own, in whatever order it was read', () => {
  const day = word('12/21/2026', 0.8, 0.1);
  const total = word('$189.00', 0.8, 0.6);
  assert.equal(framesOf([day, total], SQUARE).length, 2);
  // The last word joins the two that had nothing to do with each other before.
  const [left, right, between] = [word('front', 0.1, 0.3), word('pads', 0.34, 0.3), word('brake', 0.22, 0.3)] as const;
  assert.equal(framesOf([left, right], SQUARE).length, 2);
  assert.equal(framesOf([left, right, between], SQUARE).length, 1);
});

test('a frame doesn’t reach into the lines above and below', () => {
  const [{ top, height }] = framesOf([word('$189.00', 0.8, 0.6)], SQUARE) as [ReturnType<typeof framesOf>[number]];
  assert.ok(top > 0.6 - 0.1 * LINE && top + height < 0.6 + 1.1 * LINE);
});
