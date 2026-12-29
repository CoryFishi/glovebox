import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readName } from '../src/core/name.ts';
import { asksOn, carNow, type CarNow } from '../src/core/now.ts';
import { filePaper, madeFrom, withoutOpen } from '../src/core/papers/file-paper.ts';
import { aboutFor, carsOf, type Matter } from '../src/core/papers/matters.ts';
import type { Listed, Said, Visit } from '../src/core/papers/paper.ts';
import { inOneRow, stackOf } from '../src/core/papers/stack.ts';
import { merge, newPaper, only, papersIn, parseRecord, type CarRecord, type Entry, type GloveboxRecord, type Paper } from '../src/core/records.ts';
import { civic, entry, miles, TODAY, torrent } from './log.ts';

const AT = new Date('2026-12-27T18:00:00Z');
const usd = (amount: number) => ({ amount, currency: 'USD' });
const clear = <T>(value: T): Said<T> => ({ value, from: [], sure: true });
const about = aboutFor([], 'us', TODAY, 'en-US');

const visit = (filled: Partial<Visit> = {}): Matter => ({
  is: 'visit', visit: { pages: [0], is: 'work', on: clear('2026-03-14'), odometer: clear(miles(151_204)), shop: clear('Dusty’s'), cost: clear(usd(68.8)), jobs: [clear('oil')], others: [], parts: [], advice: [], ...filled },
});
/** With another sum, because the same sum at the same mileage would be the same visit. */
const undated = (filled: Partial<Visit> = {}): Matter => {
  const matter = visit({ cost: clear(usd(41.2)), ...filled });
  if (matter.is === 'visit') delete matter.visit.on;
  return matter;
};
const list = (name: string | undefined, ...listed: Listed[]): Matter => ({ is: 'list', name, listed, left: [] });
const fuel = (line: number, on: string, distance: number): Listed => ({ kind: 'fuel', line, filled: { on, odometer: miles(distance), liters: 40, full: true } });

/** As `waitingOn` gives it. */
const waits = { matter: visit(), question: null, fits: null, sharesPage: false };

let second = 0;
const paper = (car: CarRecord, filled: Partial<Paper> = {}): Paper => {
  second += 1;
  return newPaper(car.id, { by: 'owner', type: 'image/webp', hash: String(second), pages: 1, ...filled }, new Date(AT.getTime() + second * 1000));
};
const now = (car: CarRecord, ...records: GloveboxRecord[]): CarNow => carNow(car, [car, ...records], 'us', TODAY);

function file(matters: Matter[], papers: Paper[], log: CarNow, isAll = true) {
  const filing = filePaper(matters, papers, log, about, AT, isAll);
  for (const one of [...filing.entries, ...filing.papers]) assert.ok(parseRecord(one), JSON.stringify(one));
  return { ...filing, after: now(log.car, ...merge([...log.entries, ...log.papers], [...filing.entries, ...filing.papers])) };
}

test('a clear receipt is filed, and nothing about it waits', () => {
  const receipt = paper(torrent);
  const { entries, papers, outcomes, after } = file([visit()], [receipt], now(torrent));
  assert.deepEqual(outcomes.map(({ is }) => is), ['filed']);
  assert.deepEqual(entries.map(papersIn), [[receipt.id]]);
  assert.deepEqual(papers, [receipt]);
  assert.deepEqual(after.waiting, []);
});

test('of several receipts in one file only the unclear ones wait', () => {
  const scan = paper(torrent, { type: 'application/pdf', pages: 3 });
  const { entries, papers: [saved], outcomes, after } = file([visit(), undated({ pages: [1] }), visit({ pages: [2], on: clear('2025-10-02'), jobs: [clear('battery')], odometer: clear(miles(147_000)) })], [scan], now(torrent));
  assert.deepEqual(outcomes.map(({ is }) => is), ['filed', 'filed', 'asks']);
  assert.deepEqual(only(entries, 'work').map(({ on }) => on), ['2025-10-02', '2026-03-14']);
  assert.deepEqual(saved?.open, [1]);
  assert.deepEqual(after.waiting.map(({ id }) => id), [scan.id]);
  assert.equal(asksOn(after.waiting), 1);
  assert.equal(asksOn([paper(torrent, { open: [1, 2] }), paper(torrent)]), 3, 'each receipt counts, not each file');

  const [done] = withoutOpen({ ...waits, matter: undated({ pages: [1] }), papers: [saved!] }, AT);
  assert.equal(done?.open, undefined);
  assert.ok(done!.at > saved!.at, 'it is the newer one');
  assert.deepEqual(withoutOpen({ ...waits, papers: [saved!] }, AT), [], 'the first page didn’t wait');
});

test('filing one part of a paper leaves the rest of it waiting', () => {
  const scan = paper(torrent, { type: 'application/pdf', pages: 3, open: [1, 2] });
  const { papers: [saved], unfiled: [back] } = file([visit({ pages: [2] })], [scan], now(torrent, scan), false);
  assert.deepEqual(saved?.open, [1]);
  assert.deepEqual(back?.open, [1, 2], 'and taking that back leaves both of them waiting');
});

test('two receipts on one page don’t speak for each other', () => {
  const scan = paper(torrent);
  const { papers: [saved], after } = file([visit(), { ...undated(), nth: [1] } as Matter], [scan], now(torrent));
  assert.deepEqual(saved?.open, [0.1]);
  assert.deepEqual(after.waiting.map(({ id }) => id), [scan.id]);
  assert.deepEqual(withoutOpen({ ...waits, papers: [saved!] }, AT), [], 'the other one still waits');
});

test('a receipt that waits alone says so only once', () => {
  const [one, two] = [paper(torrent), paper(torrent)];
  const { papers, outcomes, after } = file([undated({ pages: [0, 1] })], [one, two], now(torrent));
  assert.deepEqual(outcomes, [{ is: 'asks', papers: [one.id, two.id], question: { ask: 'day', choices: [] }, matter: undated({ pages: [0, 1] }) }]);
  assert.deepEqual(papers.map(({ open, with: first }) => [open, first]), [[undefined, undefined], [undefined, one.id]]);
  assert.deepEqual(after.waiting.map(({ id }) => id), [one.id], 'the first page speaks for the other');
});

test('the photos of one invoice are one entry', () => {
  const [one, two] = [paper(torrent), paper(torrent)];
  const { entries, papers, after } = file([visit({ pages: [0, 1] })], [one, two], now(torrent));
  assert.deepEqual(entries.map(papersIn), [[one.id, two.id]]);
  assert.deepEqual(stackOf(papers[1]!, papers).map(({ id }) => id), [one.id, two.id]);
  assert.deepEqual(stackOf(papers[0]!, papers).map(({ id }) => id), [one.id, two.id]);
  assert.deepEqual(after.waiting, []);
});

test('an estimate and its work can be in one file', () => {
  const scan = paper(torrent, { pages: 2 });
  const estimate = visit({ pages: [0], is: 'estimate', on: clear('2026-03-10'), jobs: [], meant: ['front-pads'] });
  const { entries, outcomes, papers } = file([visit({ pages: [1], on: clear('2026-03-14'), jobs: [clear('front-pads')] }), estimate], [scan], now(torrent));
  assert.deepEqual(outcomes.map((outcome) => outcome.is === 'filed' && outcome.known), [true, false], 'the estimate went to the work that came after it');
  assert.deepEqual(entries.map(papersIn), [[scan.id]]);
  assert.equal(papers[0]?.open, undefined);
});

test('an old estimate and a history without news are only kept', () => {
  const old = file([visit({ is: 'estimate', on: clear('2024-03-10'), jobs: [], meant: ['front-pads'] })], [paper(torrent)], now(torrent));
  assert.deepEqual([old.outcomes[0]?.is, old.papers[0]?.kept, old.after.waiting.length], ['kept', true, 0]);

  const lines = [fuel(0, '2025-01-04', 140_000), fuel(1, '2025-02-01', 140_300)];
  const first = file([list(undefined, ...lines)], [paper(torrent, { type: 'text/csv' })], now(torrent));
  assert.deepEqual(first.outcomes.map((outcome) => outcome.is === 'list' && [outcome.added, outcome.known]), [[2, 0]]);
  assert.equal(first.papers[0]?.kept, undefined);
  const again = file([list(undefined, ...lines)], [paper(torrent, { type: 'text/csv' })], first.after);
  assert.deepEqual(again.outcomes.map((outcome) => outcome.is === 'list' && [outcome.added, outcome.known]), [[0, 2]]);
  assert.equal(again.papers[0]?.kept, true);
});

test('a file about two cars says on each copy what waits there', () => {
  const copy = paper(torrent, { pages: 2 });
  const { papers } = file([undated({ pages: [1] })], [copy], now(torrent), false);
  assert.deepEqual(papers[0]?.open, [1]);
});

test('a paper that the log has already is only saved anew if something changed', () => {
  const scan = paper(torrent);
  const known = now(torrent, scan);
  assert.equal(file([visit()], [scan], known).papers[0], scan);
  const next = paper(torrent);
  const { papers } = file([visit({ pages: [0, 1] })], [next, scan], known);
  assert.equal(papers[0], next);
  assert.equal(papers[1]?.with, next.id);
  assert.ok(papers[1]!.at > scan.at);
});

test('what Glovebox made from a photo can be made anew with the next one', () => {
  const [one, two] = [paper(torrent), paper(torrent)];
  const { entries } = file([visit({ advice: [{ text: 'Rear brake pads at 3 mm', job: 'rear-pads', from: [] }] })], [one], now(torrent));
  assert.deepEqual(entries.map(({ kind }) => kind), ['work', 'to-do']);
  assert.deepEqual(madeFrom([one, two], entries), entries);
  assert.deepEqual(madeFrom([two], entries), []);

  const own = entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], papers: [one.id] });
  const both = entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], papers: [one.id, 'another'], auto: {} });
  assert.deepEqual(madeFrom([one], [own, both] satisfies Entry[]), [], 'the owner wrote one, and the other has more papers');
});

test('pages are counted through all photos of an invoice', () => {
  const piece = { text: 'Total', page: 0, x: 0, y: 0, width: 1, height: 1 };
  assert.deepEqual(inOneRow([{ pages: 2, pieces: [piece, { ...piece, page: 1 }] }, { pages: 1, pieces: [piece] }]).map(({ page }) => page), [0, 1, 2]);
});

test('each part of a file finds its car', () => {
  const cars = [now(torrent, entry(torrent, 'mileage', '2026-03-01', { odometer: miles(151_000) })), now(civic, entry(civic, 'mileage', '2026-03-01', { odometer: miles(1200) }))];
  const names = (...given: Parameters<typeof carsOf>) => carsOf(...given).map((one) => ('ask' in one ? (one.other ?? 'ask') : one.car.name));
  const plain = undated({ pages: [1] });
  if (plain.is === 'visit') delete plain.visit.odometer;
  const honda = visit({ pages: [1], car: { make: 'Honda', model: 'Civic', from: [] }, odometer: clear(miles(1300)) });

  assert.deepEqual(names([visit()], cars), [torrent.name], 'by its mileage');
  assert.deepEqual(names([plain], cars), ['ask']);
  assert.deepEqual(names([visit(), plain], cars), [torrent.name, torrent.name], 'the rest of the file is about it too');
  assert.deepEqual(names([visit(), honda], cars), [torrent.name, civic.name]);
  assert.deepEqual(names([visit(), honda, plain], cars), [torrent.name, civic.name, 'ask']);
  assert.deepEqual(names([plain], cars, { inView: civic.id }), [civic.name]);
  assert.deepEqual(names([plain], cars, { inView: civic.id, name: 'Torrent oil change.pdf' }), [torrent.name], 'its name says more than the page it was dropped on');
  const crv = visit({ car: { year: '2012', make: 'Honda', model: 'CR-V', from: [] }, odometer: clear(miles(84_000)) });
  assert.deepEqual(names([crv, plain], cars), ['2012 Honda CR-V', '2012 Honda CR-V'], 'also if that car isn’t in the log yet');
  assert.deepEqual(names([visit(), crv, plain], cars), [torrent.name, '2012 Honda CR-V', 'ask']);
  assert.deepEqual(names([list('Pontiac Torrent', fuel(0, '2026-03-02', 151_100)), list('Civic', fuel(1, '2026-03-02', 1250))], cars), [torrent.name, civic.name]);
});

test('what names no car is about one that the rest of the file names, and not about the only one in the log', () => {
  const at = (car: CarRecord, distance: number) => now(car, entry(car, 'mileage', '2026-03-01', { odometer: miles(distance) }));
  const [both, one] = [[at(torrent, 151_000), at(civic, 1200)], [at(civic, 1200)]];
  /** '2015 Ford F-150 @84000', with only what the paper says. */
  const read = (text: string): Matter => {
    const [name = '', distance] = text.split('@');
    const { year, make, model } = readName(name.trim());
    const matter = visit({ ...(name && { car: { ...(year && { year }), ...(make && { make }), ...(model && { model }), from: [] } }), ...(distance && { odometer: clear(miles(Number(distance))) }) });
    if (!distance && matter.is === 'visit') delete matter.visit.odometer;
    return matter;
  };
  const which = (cars: readonly CarNow[], receipts: string[], hints = {}) => carsOf(receipts.map(read), cars, hints);
  const names = (...given: Parameters<typeof which>) => which(...given).map((found) => ('ask' in found ? (found.other ?? 'ask') : found.car.name));
  const [ford, honda, pontiac] = ['2015 Ford F-150', civic.name, torrent.name];

  assert.deepEqual(names(one, [`${ford} @84000`, '@84900', '']), [ford, ford, ford]);
  assert.deepEqual(names(one, [ford, '@84900']), [ford, ford]);
  assert.deepEqual(names(one, [`${ford} @84000`, '@1250']), [ford, honda], 'its mileage says more');
  assert.deepEqual(names(one, [ford, '@1250']), [ford, 'ask'], 'nobody knows the mileage of the other one');
  assert.deepEqual(names(one, [`${ford} @84000`, '@52000']), [ford, 'ask'], 'it fits neither of them');
  assert.deepEqual(names(both, [honda, '']), [honda, honda]);
  assert.deepEqual(names(both, [honda, ''], { inView: torrent.id }), [honda, 'ask'], 'its owner says one thing, and the file another');
  assert.deepEqual(names(both, [honda, pontiac, ''], { inView: torrent.id }), [honda, pontiac, pontiac]);
  assert.deepEqual(names(both, [`${honda} @1250`, '@151300', '@60000']), [honda, pontiac, 'ask']);
  assert.deepEqual(names([now(torrent), now(civic)], [`${honda} @1250`, `${pontiac} @151000`, '@1300', '@150800', '']), [honda, pontiac, honda, pontiac, 'ask'], 'by what the file itself says about their mileage');
  assert.deepEqual(which(both, [honda, ''], { inView: torrent.id })[1], { ask: 'car', choices: [torrent.id, civic.id] });
  assert.deepEqual(names([at(torrent, 151_000), now(civic)], ['@60000'], { inView: torrent.id }), ['ask'], 'only because it can’t be the one in view, it isn’t the other one’s');
  assert.deepEqual(names(one, [ford, ''], { name: 'Civic.pdf' }), [ford, honda], 'the name of the file says it');

  const [first, second] = carsOf([visit({ car: { make: 'Ford', from: [] } }), read('')], one);
  assert.deepEqual([first, second], [{ ask: 'car', choices: [civic.id] }, first], 'both are one question');
});

test('money and days are read the way the log and the owner’s language have them', () => {
  const paid = entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], cost: { amount: 90, currency: 'CAD' }, shop: 'Dusty’s' });
  assert.deepEqual(aboutFor([torrent, paid], 'metric', TODAY, 'en-CA').currency, 'CAD');
  assert.deepEqual(aboutFor([torrent, paid], 'metric', TODAY, 'en-CA').shops, ['Dusty’s']);
  assert.deepEqual([aboutFor([], 'us', TODAY, 'en-US').dayFirst, aboutFor([], 'metric', TODAY, 'en-GB').dayFirst, aboutFor([], 'metric', TODAY, 'de-DE').dayFirst], [false, true, true]);
});
