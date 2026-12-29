import assert from 'node:assert/strict';
import { test } from 'node:test';
import { belongTogether, isRetake, Page, stripOf } from '../src/core/papers/pages.ts';
import { asSeen, isSamePage } from '../src/core/papers/same-page.ts';
import { onlyOnce } from '../src/core/papers/stack.ts';
import type { Piece } from '../src/core/records.ts';
import { about, beside, inTwo, piecesIn, receipt, SHOPS, type Told } from './papers-help.ts';

const visit: Told = {
  shop: 'lopez', on: '2026-02-18', number: '24464', car: '2008 Pontiac Torrent', miles: 149_584,
  lines: [['Replace front brake pads', 189.4], ['Coolant flush', 119], ['Replace wiper blades', 27.86], ['Rotate tires', 24.5]],
};
/** Seven weeks later at the same shop. */
const next: Told = { ...visit, on: '2026-04-09', number: '24531', miles: 151_020, lines: [['Conventional oil & filter change', 58.48], ['Replace battery', 189.2]] };

const photoOf = async (text: string, sure = 0.97, lying = (piece: Piece) => piece) => new Page(0, (await piecesIn(text)).map((piece) => lying({ ...piece, page: 0, sure: Math.min(piece.sure ?? 1, sure) })));
const isSame = (one: Page, other: Page) => isSamePage(one.placed, other.placed);
const fitTogether = async (one: string, other: string) => belongTogether(await photoOf(one), await photoOf(other), about) && belongTogether(await photoOf(other), await photoOf(one), about);

/** What a camera makes of small print: every so many letters another one. */
const misread = (text: string, every: number) => {
  let count = 0;
  return text.replace(/[aeolnst]/g, (letter) => ((count += 1) % every === 0 ? { a: 'o', e: 'c', o: '0', l: '1', n: 'm', s: '5', t: 'f' }[letter]! : letter));
};

/** Taken from below and a little from the side. */
const tilted = (piece: Piece): Piece => {
  const at = (x: number, y: number) => ({ x: (0.86 * x + 0.05 * y + 0.04) / (1 + 0.12 * y), y: (0.03 * x + 0.9 * y + 0.03) / (1 + 0.12 * y) });
  const [start, end] = [at(piece.x, piece.y), at(piece.x + piece.width, piece.y)];
  return { ...piece, ...start, width: end.x - start.x, height: piece.height * 0.85 };
};

test('another photo shows the same page, however it was taken', async () => {
  const first = await photoOf(receipt(visit));
  assert.ok(isSame(first, await photoOf(receipt(visit))));
  assert.ok(isSame(first, await photoOf(misread(receipt(visit), 6), 0.8)), 'with misread letters');
  assert.ok(isSame(first, await photoOf(receipt(visit), 0.9, tilted)), 'taken at an angle');
  assert.ok(isSame(first, await photoOf(receipt(visit), 0.97, (piece) => ({ ...piece, x: 0.2 + piece.x * 0.6, y: 0.1 + piece.y * 0.6, width: piece.width * 0.6, height: piece.height * 0.6 }))), 'from farther away');
});

test('what only looks alike is another page', async () => {
  const first = await photoOf(receipt(visit));
  assert.ok(!isSame(first, await photoOf(receipt(next))), 'the next visit to the same shop');
  assert.ok(!isSame(first, await photoOf(receipt({ ...visit, on: '2026-08-20', number: '24790', miles: 155_310 }))), 'even if the same was done for the same money');
  const [one, two] = await Promise.all(inTwo(visit).map((text) => photoOf(text)));
  assert.ok(!isSame(one!, two!), 'page 2 with the same head');
  const rows = [...receipt({ ...visit, lines: [...visit.lines, ...next.lines, ['Emissions test', 25], ['Replace cabin air filter', 32.6]] }).split('\n')];
  assert.ok(!isSame(await photoOf(rows.slice(0, 14).join('\n')), await photoOf(rows.slice(10).join('\n'))), 'the lower half of a long page');
});

test('a second try is told from the next receipt', async () => {
  const first = await photoOf(receipt(visit));
  const isAgain = async (text: string, sure?: number) => isRetake(first, await photoOf(text, sure), about);
  assert.ok(await isAgain(receipt(visit), 0.9));
  assert.ok(!(await isAgain(receipt({ ...visit, is: 'ESTIMATE' }))), 'an estimate and its invoice can have every line in common');
  assert.ok(!(await isAgain(receipt({ ...visit, number: '24465', lines: [['Replace front brake pads', 214.75], ...visit.lines.slice(1)] }))), 'two invoices of one day');
  assert.ok(!(await isAgain(receipt({ ...visit, number: '24465' }))), 'the same work on another car');

  const wash: Told = { on: '2026-05-02', lines: [['Car wash full service', 18]] };
  assert.ok(isRetake(await photoOf(receipt(wash)), await photoOf(receipt(wash)), about));
  assert.ok(!isRetake(await photoOf(receipt(wash)), await photoOf(receipt({ ...wash, on: '2026-05-09' })), about), 'a car wash prints nothing but the day');
});

test('page 1 of one invoice isn’t page 1 of another one from the same day', async () => {
  const [first] = inTwo(visit);
  const [other] = inTwo({ ...visit, number: '24468', lines: [['Four wheel alignment', 119.95], ['Replace battery', 189.2]] });
  assert.ok(!isRetake(await photoOf(first), await photoOf(other), about));
});

test('two receipts next to each other are no other photo of one of them', async () => {
  const [mine, theirs, third] = [visit, next, { ...visit, shop: 'rim', on: '2026-06-02', number: '1407791265', miles: 152_400 } as const].map(receipt) as [string, string, string];
  const both = await photoOf(beside(mine, theirs));
  assert.ok(isRetake(both, await photoOf(beside(mine, theirs), 0.9), about));
  for (const other of [mine, theirs, beside(theirs, third), beside(mine, third)]) {
    assert.ok(!isRetake(both, await photoOf(other), about));
    assert.ok(!belongTogether(both, await photoOf(other), about));
  }
  const long = receipt({ ...visit, lines: [...visit.lines, ...next.lines] });
  const withShort = await photoOf(beside(long, receipt({ shop: 'earl', on: '2026-05-20', number: '3318', lines: [['Car wash', 18]] })));
  assert.ok(!isRetake(withShort, await photoOf(long), about), 'not even if most of the words are those of the one');
});

test('a blurred photo isn’t taken for one of another visit that looks like it', async () => {
  const wash: Told = { on: '2026-05-02', miles: 153_000, lines: [['Car wash full service', 18]] };
  const blurred = await photoOf(receipt(wash), 0.5);
  assert.ok(isRetake(blurred, await photoOf(receipt(wash)), about));
  assert.ok(!isRetake(blurred, await photoOf(receipt({ on: '2026-08-14', miles: 157_300, lines: [['Car wash full service', 22.5]] })), about), 'nothing on it is the same');
  assert.ok(!isRetake(await photoOf(receipt(visit), 0.5), await photoOf(receipt({ ...visit, number: '24471', lines: [['Replace front brake pads', 214.75], ...visit.lines.slice(1)] })), about), 'only the day and the miles are');
});

test('pages of one invoice find each other', async () => {
  const [one, two] = inTwo(visit);
  assert.ok(await fitTogether(one, two));
  assert.ok(await fitTogether(one.replace('Page 1 of 2', 'Paqe l ot Z'), two), 'even if the first mark wasn’t read');
  assert.ok(await fitTogether(...inTwo({ ...visit, number: '3318' })), 'a small shop has short numbers');

  const long = receipt({ ...visit, lines: [...visit.lines, ...next.lines, ['Emissions test', 25], ['Replace cabin air filter', 32.6]] }).split('\n');
  assert.ok(await fitTogether(long.slice(0, 14).join('\n'), long.slice(10).join('\n')), 'a long one that was taken in two parts');
  assert.ok(stripOf((await photoOf(long.slice(0, 14).join('\n'))).rows, (await photoOf(long.slice(10).join('\n'))).rows) > 2);
});

const SMALL_PRINT = [
  'TERMS AND CONDITIONS', 'All parts and labor carry a limited warranty of twelve months or 12,000 miles.', 'The shop is not liable for loss or damage to the vehicle or for articles left in it.',
  'An express mechanic’s lien is hereby acknowledged to secure the amount of repairs.', 'The undersigned agrees that no other warranties, express or implied, are given.', 'Any incidental or consequential damages are excluded where the law allows it.',
].join('\n');

test('the back of an invoice belongs to its front, whichever was taken first', async () => {
  assert.ok(await fitTogether(receipt(visit), SMALL_PRINT));
  assert.ok(!(await fitTogether(SMALL_PRINT, SMALL_PRINT.replace('TERMS', 'WARRANTY TERMS'))), 'two backs say nothing about each other');
});

test('a page with a short number only goes to an invoice of the same shop', async () => {
  const small: Told = { ...visit, number: '3318' };
  const [, two] = inTwo(small);
  const elsewhere: Told = { ...next, shop: 'rim', number: '3318' };
  assert.ok(!(await fitTogether(inTwo(elsewhere)[0], two)));
  assert.ok(!(await fitTogether(receipt(elsewhere), two.replace(/^.*\n/, ''))), 'not even if nobody can tell whose page it is');
});

test('receipts that only have something in common stay apart', async () => {
  assert.ok(!(await fitTogether(receipt(visit), receipt(next))), 'two of one shop in a row');
  assert.ok(!(await fitTogether(receipt(visit), receipt({ ...visit, is: 'ESTIMATE', on: '2026-02-16', number: '8812' }))), 'an estimate and its invoice');
  const wash = receipt({ ...visit, number: '24471', lines: [['Car wash full service', 18]] });
  assert.ok(!(await fitTogether(wash, inTwo({ ...visit, lines: visit.lines.slice(0, 3) })[0])), 'two invoices of one day, although a page with a single line on it is hardly more than the head of both');

  // Another shop on the same day: the car, its miles, the town and the day are the same.
  const vin = (text: string) => text.replace('2008 Pontiac Torrent', 'VIN 2CKDL43F086000417');
  assert.ok(!(await fitTogether(vin(receipt(visit)), vin(receipt({ ...visit, shop: 'rim', number: '1407791265', lines: [['Rotate tires', 24.5]] })))));
  assert.ok(!(await fitTogether(receipt({ on: '2026-02-18', shop: 'lopez', lines: [['Rotate tires', 24.5]] }), receipt({ on: '2026-02-18', shop: 'dusty', miles: 149_584, lines: [['Car wash', 18]] }))));
});

const [shop, , phone] = SHOPS.lopez;
const historyOf = (page: number, ...rows: readonly string[]) => [`${shop}   ${phone}`, `SERVICE HISTORY REPORT    Page ${page} of 2`, 'VIN 2CKDL43F086000417', '', 'Date          Mileage     Invoice     Service                           Amount', ...rows].join('\n');
const OLDER = ['02/18/2026    149,584     24464       Replace front brake pads          360.76', '11/04/2025    146,020     24190       Coolant flush                     119.00', '08/12/2025    143,310     23911       Rotate tires                      24.50'];
const NEWER = ['12/01/2026    158,940     25210       Emissions test inspection         25.00', '09/15/2026    156,120     24998       Replace battery                   189.20', '04/09/2026    151,020     24531       Conventional oil & filter change  63.57'];

test('a printed history goes with its other page, and with no invoice that it names', async () => {
  assert.ok(await fitTogether(historyOf(1, ...NEWER), historyOf(2, ...OLDER)));
  assert.ok(!(await fitTogether(receipt(visit), historyOf(2, ...OLDER))));
  assert.ok(!(await fitTogether(inTwo(visit)[0], historyOf(2, ...OLDER))), 'not even one that goes on');
});

test('a letter that was taken for another one doesn’t change a number, but another digit does', () => {
  assert.equal(asSeen('GMCS301266'), asSeen('CMCS301266'));
  assert.equal(asSeen('RO-5518B'), asSeen('R0-55188'));
  assert.notEqual(asSeen('301266'), asSeen('301267'));
});

const file = (page: Page) => ({ pages: 1, pieces: page.pieces });

test('a poor photo that only looks like the second best shows the same page as the best', async () => {
  const [poor, usual, good] = [await photoOf(misread(receipt(visit), 1), 0.7), await photoOf(misread(receipt(visit), 2), 0.9), await photoOf(receipt(visit))];
  assert.deepEqual([isRetake(poor, good, about), isRetake(poor, usual, about), isRetake(usual, good, about)], [false, true, true]);
  assert.deepEqual([...onlyOnce([file(poor), file(usual), file(good)], about).again].sort(), [[0, 2], [1, 2]]);
});

test('what is there twice counts once, and comes from the better photo', async () => {
  const [bad, good] = [await photoOf(misread(receipt(visit), 5), 0.7), await photoOf(receipt(visit))];
  const { pieces, again } = onlyOnce([file(bad), file(good)], about);
  assert.deepEqual([...again], [[0, 1]]);
  assert.deepEqual(pieces.map(({ text }) => text), good.pieces.map(({ text }) => text));
  assert.ok(pieces.every(({ page }) => page === 1), 'the pages still count through all of the photos');

  const long = receipt({ ...visit, lines: [...visit.lines, ...next.lines, ['Emissions test', 25], ['Replace cabin air filter', 32.6]] }).split('\n');
  const [upper, lower] = [await photoOf(long.slice(0, 14).join('\n')), await photoOf(long.slice(10).join('\n'))];
  const all = onlyOnce([file(upper), file(lower)], about);
  assert.equal(all.again.size, 0);
  for (const [what] of visit.lines) assert.equal(all.pieces.filter(({ text }) => text.includes(what)).length, 1, what);
});
