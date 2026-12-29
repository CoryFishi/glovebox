import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import { demoRecords } from '../src/core/demo.ts';
import { formatEconomy } from '../src/core/format.ts';
import { averageUse, economyOf, legsOf } from '../src/core/fuel.ts';
import { noticedAfter, withoutFix } from '../src/core/fixes.ts';
import { findJobs, thingIn } from '../src/core/jobs.ts';
import { looksOf } from '../src/core/looks.ts';
import { carNow } from '../src/core/now.ts';
import { packed } from '../src/core/papers/pieces.ts';
import { changed, newPaper, only, type Entry, type Fuel, type Work } from '../src/core/records.ts';
import { findSymptoms } from '../src/core/symptoms.ts';
import { drop, keep } from '../src/web/actions.ts';
import { written } from '../src/web/log/changes.ts';
import { economyIn, nearest, plotOf } from '../src/web/log/chart.ts';
import { amountIn, meantBy } from '../src/web/log/meant.ts';
import { lineWith, receiptsBy } from '../src/web/log/receipts.ts';
import { matcherOf } from '../src/web/log/search.ts';
import { contextOf, tell } from '../src/web/log/telling.ts';
import { foldText, groupsOf, isFold, legsBy, sumOf, type Logged } from '../src/web/log/timeline.ts';
import { likelyJobs } from '../src/web/log/work-draft.ts';
import type { Say } from '../src/web/parts.tsx';
import { keyOf, type Known } from '../src/web/route.ts';
import { Shelf } from '../src/web/shelf.ts';
import { addCar, follow, goTo, hasFocus, heading, inChrome, isInSight, openTab, PHONE, press, saved, says, SCREENS, TORRENT } from './in-chrome.ts';
import { entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const GALLON = 3.785411784;
const fill = (on: string, distance: number, gallons: number, more: Partial<Fuel> = {}) =>
  entry(torrent, 'fuel', on, { liters: gallons * GALLON, full: true, odometer: miles(distance), ...more }) as Fuel & { odometer: number };

test('what an owner types leads to the form that is meant', () => {
  const looks = looksOf(torrent);
  const first = (text: string) => {
    const [best] = meantBy(text, findJobs(text, looks), findSymptoms(thingIn(text), looks), ['fuel', 'mileage', 'asked', 'to-do', 'note']);
    return best?.is === 'work' ? best.jobs[0]?.id : best?.is === 'wrong' ? best.symptoms[0]?.id : best?.kind;
  };
  assert.deepEqual(
    ['changed the oil', 'changed the battery', 'new wipers', 'put on new tires', 'brakes squeal', 'filled the tank', 'remind me', 'the car', 'new zorblax'].map(first),
    ['oil', 'battery', 'wipers', 'new-tires', 'brake-squeal', 'fuel', 'to-do', undefined, undefined],
  );
  const amount = (text: string, units: 'us' | 'metric' = 'us') => Object.values(amountIn(text, units) ?? {}).join(' | ');
  assert.deepEqual(
    ['42 gallons', '42', '12.4 gal', '117,000', '118900 miles', '2 new tires', ''].map((text) => amount(text)),
    ['fuel | 42 | 42.0 gal', 'fuel | 42 | 42.0 gal', 'fuel | 12.4 | 12.4 gal', 'mileage | 117,000 | 117,000 mi', 'mileage | 118,900 | 118,900 mi', '', ''],
  );
  assert.deepEqual([amount('40 liters'), amount('10 gallons', 'metric')], ['fuel | 10.567 | 10.6 gal', 'fuel | 37.854 | 37.9 L']);
});

test('the usual work for a problem or a place is offered first, and a check is no repair', () => {
  const [squeal, hiss] = ['brake-squeal', 'hood-hiss'].map((symptom, index) => entry(torrent, 'noticed', `2026-11-0${index + 1}`, { symptom })) as [Entry, Entry];
  const now = carNow(torrent, [torrent, squeal, hiss], 'us', TODAY);
  const offered = (about: Known) => likelyJobs(about, now).map(({ id }) => id);
  assert.deepEqual(offered({ fixes: [keyOf(squeal)] }), ['front-pads', 'rear-pads']);
  assert.deepEqual(offered({ fixes: [keyOf(hiss)], places: ['front-suspension'] }), []);
  assert.deepEqual(offered({ places: ['front-suspension'] }), ['chassis-check']);
  assert.deepEqual(offered({ places: ['front-brakes'] }), ['front-pads', 'brake-check']);
});

test('a repair ends what it fixed, and without it that goes on again', () => {
  const squeal = entry(torrent, 'noticed', '2026-11-01', { symptom: 'brake-squeal' });
  const hiss = entry(torrent, 'noticed', '2026-11-02', { symptom: 'hood-hiss' });
  const pads = entry(torrent, 'work', '2026-12-01', { jobs: ['front-pads'], fixes: [squeal.id] });
  const over = (entries: Entry[], before: Work | null, after: Work | null) => noticedAfter(entries, before, after).map((one) => [one.symptom, one.over?.how, one.over?.on]);
  assert.deepEqual(over([squeal, hiss], null, pads), [['brake-squeal', 'fixed', '2026-12-01']]);

  const [fixed] = noticedAfter([squeal, hiss], null, pads);
  const log = [pads, hiss, fixed!];
  assert.deepEqual(over(log, pads, changed(pads, { on: '2026-12-03' })), [['brake-squeal', 'fixed', '2026-12-03']], 'its day moves along');
  assert.deepEqual(over(log, pads, changed(pads, { parts: 'New ones' })), [], 'nothing else touches it');
  assert.deepEqual(over(log, pads, withoutFix(pads, squeal.id)), [['brake-squeal', undefined, undefined]]);
  assert.deepEqual(over(log, pads, null), [['brake-squeal', undefined, undefined]]);
  const discs = entry(torrent, 'work', '2026-12-05', { jobs: ['front-discs'], fixes: [squeal.id] });
  assert.deepEqual(over([discs, ...log], pads, null), [], 'other work fixed it too');
  assert.deepEqual(over([pads, squeal], pads, changed(pads, { on: '2026-12-03' })), [], 'it came back since then');
});

test('a fill-up tells the fuel economy, or why it can’t', () => {
  const before = newestFirst(fill('2026-11-01', 1000, 10), fill('2026-11-08', 1250, 12.5), fill('2026-11-15', 1500, 12.5));
  const told = (entries: Entry[], one: Fuel & { odometer: number }) => {
    const { is, ...more } = economyOf(entries, one);
    return is === 'told' && 'leg' in more ? [is, formatEconomy(more.leg.use, 'us'), more.before && formatEconomy(more.before, 'us'), more.isFar] : is;
  };
  assert.deepEqual(told(before, fill('2026-11-22', 1750, 10)), ['told', '25.0 mpg', '20.0 mpg', false]);
  assert.deepEqual(told(before, fill('2026-11-22', 1750, 5)), ['told', '50.0 mpg', '20.0 mpg', true]);
  assert.deepEqual(told([fill('2026-11-18', 1600, 5, { full: false }), ...before], fill('2026-11-22', 1800, 10)), ['told', '20.0 mpg', '20.0 mpg', false], 'what was filled in between counts');
  assert.deepEqual(told([], fill('2026-11-22', 1750, 10)), 'first');
  assert.deepEqual(told(before, fill('2026-11-22', 1750, 10, { full: false })), 'not-full');
  assert.deepEqual(told(before, fill('2026-11-16', 1530, 1.5)), 'short');
  assert.deepEqual(told(before, fill('2026-11-22', 9000, 10)), 'odd');
  assert.deepEqual(told(before, fill('2026-11-22', 1400, 10)), 'backwards');

  const trip = newestFirst(fill('2026-11-22', 1000, 10), fill('2026-11-22', 1300, 10), fill('2026-11-22', 1500, 10), fill('2026-11-23', 1700, 5, { full: false }));
  assert.deepEqual(trip.map(({ id }) => legsBy(trip).get(id)).map((leg) => leg && formatEconomy(leg.use, 'us')), [undefined, '20.0 mpg', '30.0 mpg', undefined], 'each of one day has its own');
});

test('the log stands together by year or month, and what says little folds into one line', () => {
  const read = (on: string) => entry(torrent, 'mileage', on, { odometer: 190_000 });
  const cost = { amount: 40.05, currency: 'USD' };
  const few = newestFirst(...['2024', '2025', '2026-01-01'].map(read)) as Logged[];
  assert.deepEqual(groupsOf(few, false).map(({ of, lines }) => [of, lines.length]), [['', 3]]);
  const months = newestFirst(...Array.from({ length: 9 }, (_, index) => entry(torrent, 'note', `2026-0${index < 4 ? 3 : 4}-1${index}`, { text: 'Note' }))) as Logged[];
  assert.deepEqual(groupsOf(months, true).map(({ of, lines }) => [of, lines.length]), [['2026-04', 5], ['2026-03', 4]]);

  const fills = ['2025-12-01', '2025-12-08', '2025-12-15', '2026-01-05', '2026-01-12'].map((on, index) => fill(on, 1000 + 250 * index, 12.5, { cost }));
  const work = entry(torrent, 'work', '2026-01-20', { jobs: ['oil'] });
  const all: Logged[] = newestFirst(...fills, work, read('2026-01-21'), read('2026-01-22'), read('2026-01-23')) as Logged[];
  const groups = groupsOf(all, true);
  assert.deepEqual(groups.map(({ of, lines }) => [of, ...lines.map((line) => (isFold(line) ? foldText(line, legsBy(all), 'us') : line.kind))]), [
    // The newest stands alone, because its owner looks for it.
    ['2026', 'mileage', '2 mileage readings', 'work', '2 fill-ups, 20.0 mpg on average'],
    ['2025', '3 fill-ups, 20.0 mpg on average'],
  ]);

  const buys = (on: string) => entry(torrent, 'to-do', on, { text: 'Buy a part', buy: {} });
  const remind = entry(torrent, 'to-do', '2026-02-03', { text: 'Renew the registration' });
  const [shopping] = groupsOf([work, ...newestFirst(remind, ...['2026-02-01', '2026-02-02', '2026-02-04', '2026-02-05'].map(buys), fill('2026-01-30', 3000, 10), fill('2026-01-29', 2750, 10))] as Logged[], true);
  assert.deepEqual(shopping!.lines.slice(1, 5).map((line) => (isFold(line) ? foldText(line, new Map(), 'us') : line.kind)), ['2 things for the shopping list', 'to-do', '2 things for the shopping list', '2 fill-ups'], 'a list for the store is one line, a reminder isn’t');

  const fold = groups[1]!.lines.find(isFold)!;
  assert.deepEqual(sumOf(fold), { amount: 120.15, currency: 'USD' });
  assert.equal(sumOf({ ...fold, entries: [...fold.entries, fill('2025-11-01', 700, 10)] }), undefined, 'a sum with a gap would be wrong');
});

test('the chart shows the numbers that the text tells', () => {
  const legs = legsOf(newestFirst(...[0, 14, 13, 12, 11].map((gallons, index) => fill(`2026-0${index + 1}-01`, 1000 + 250 * index, gallons || 10))));
  for (const units of ['us', 'metric'] as const) for (const { use } of legs) assert.equal(economyIn(use, units).toFixed(1), formatEconomy(use, units).split(' ')[0]);
  const { points, lines, average } = plotOf(legs, averageUse(legs)!, 'us');
  assert.deepEqual([points.length, points[0]?.x, points.at(-1)?.x], [4, 0, 100]);
  assert.ok(points.every(({ y }, index) => y > 0 && y < 100 && y < (points[index - 1]?.y ?? 100)), 'more miles per gallon are higher up');
  assert.deepEqual(lines.map(({ value }) => value), [18, 20, 22]);
  assert.ok(average > points.at(-1)!.y && average < points[0]!.y);
  assert.deepEqual([-5, 40, 99].map((x) => nearest(points, x)), [0, 1, 3]);
});

test('the search wants all of the words, in any form', () => {
  const text = 'Brake pads replaced, Dec 11, 2026, Corner Garage, Café';
  const found = ['brakes', 'garage brake', 'replacing pads', 'cafe', '2026 brak', ''].map((typed) => matcherOf(typed)(text));
  assert.deepEqual(found, [true, true, true, true, true, true]);
  assert.deepEqual(['brake oil', '2025', 'age'].map((typed) => matcherOf(typed)(text)), [false, false, false]);
});

test('an entry shows the receipts that are about nothing else, and the line that was searched for', () => {
  const lines = (...texts: string[][]) =>
    packed(texts.flatMap((row, y) => row.map((text, x) => ({ text, page: 0, x: 0.1 + x * 0.6, y: 0.1 + y * 0.05, width: 0.2, height: 0.02 }))));
  const paper = (second: number, read?: string[]) =>
    newPaper(torrent.id, { by: 'owner', type: 'image/jpeg', hash: String(second), pages: 1, ...(read && { read }) }, new Date(2026, 5, 1, 12, 0, second));
  const [invoice, back, history, waiting] = [paper(1, lines(['Corner Garage'], ['Mobil 1 dexos 5W-30', '$41.98'], ['Dexos label'])), paper(2), paper(3), paper(4)] as const;
  const work = (on: string, ...papers: string[]) => entry(torrent, 'work', on, { jobs: ['oil'], papers }) as Work;
  const [oil, old, older] = [work('2026-06-01', invoice.id, back.id, 'paper that is gone'), work('2024-06-01', history.id), work('2023-06-01', history.id)] as const;
  const reminder = entry(torrent, 'to-do', '2026-06-01', { text: 'New brake pads', papers: [invoice.id] });
  const by = receiptsBy({ entries: newestFirst(oil, old, older, reminder), papers: [waiting, history, back, invoice] });
  assert.deepEqual([...by].map(([id, papers]) => [id, papers.map((one) => one.id)]), [[oil.id, [invoice.id, back.id]]]);
  assert.deepEqual([['5w-30', 'dexos'], ['corner', 'dexos'], ['tires']].map((words) => lineWith(words, by.get(oil.id)!)), ['Mobil 1 dexos 5W-30 $41.98', 'Corner Garage', undefined]);
});

test('a line says what happened, when, and what belongs to it', async () => {
  const pretend = await demoRecords(new Date(`${TODAY}T12:00:00`));
  const now = carNow(torrent, pretend, 'us', TODAY);
  const context = contextOf(now, 'us');
  const line = (text: string, of = '2026') => {
    const told = now.entries.filter((one): one is Logged => one.kind !== 'plan').map((one) => tell(one, of, context));
    return told.find(({ what }) => what.startsWith(text))!;
  };
  const visit = line('Oil and filter changed', '2025');
  assert.equal(line('Hisses').facts, 'Dec 3 at 116,203 mi, still open');
  assert.deepEqual([line('Hisses').needsLook, line('Squeals').needsLook], [true, false]);
  assert.deepEqual(line('Squeals', '').partners.map(({ says }) => says), ['Fixed by “Front brake pads replaced” and 2 more']);
  assert.equal(line('Squeals', '2025').facts, 'Jun 9 at 102,731 mi, fixed on Jun 26, 2025');
  assert.ok(visit.facts.length > 0 && visit.places.length > 0);

  const tellAlone = (one: Logged) => tell(one, '', contextOf(carNow(torrent, [torrent, one], 'us', TODAY), 'us'));
  const own = tellAlone(entry(torrent, 'noticed', '2026-12', { text: 'It whooshes.\nOnly on cold mornings.' }));
  assert.deepEqual([own.what, own.more, own.facts], ['It whooshes.', ['Only on cold mornings.'], 'Dec 2026, still open'], 'own words are not told twice');
  const [title, cable] = ['replaced the alternator', 'iPhone cable put in'].map((one) => tellAlone(entry(torrent, 'work', '2026-12-10', { jobs: [], title: one })).what);
  assert.deepEqual([title, cable], ['Replaced the alternator', 'iPhone cable put in']);
  const claude = tellAlone(changed(entry(torrent, 'work', '2026-12-11', { jobs: ['oil'], doneBy: 'owner' }), { by: 'claude' }));
  assert.equal(claude.facts, 'Dec 11, 2026, by you, logged by Claude');
});

test('undo takes back its own step, and nothing that came after it', async () => {
  const shelf = new Shelf();
  const pads = entry(torrent, 'work', '2026-12-01', { jobs: ['front-pads'] });
  const { on: _, ...note } = entry(torrent, 'note', '2026-12-02', { text: 'Smells of fuel' });
  await shelf.save(torrent, pads, note);
  const now = <E extends Entry>({ id }: E) => shelf.state().records?.find((one): one is E => one.id === id);
  const undoOf = (act: (say: Say) => void) => new Promise<() => void>((resolve) => act((_, undo) => undo && resolve(undo)));
  const change = (work: Work) => undoOf((say) => keep({ shelf, say }, 'Saved the changes.', work));

  const bringBack = await undoOf((say) => drop({ shelf, say }, 'Deleted the note.', note));
  assert.equal(now(note), undefined);
  bringBack();
  assert.deepEqual(now(note), note, 'its day is the one it was written on');

  const undo = await change(changed(pads, { cost: { amount: 60, currency: 'USD' } }));
  await shelf.save(changed(now(pads)!, { parts: 'Added by Claude' }));
  undo();
  assert.deepEqual([now(pads)?.cost, now(pads)?.parts], [undefined, 'Added by Claude']);

  const late = await change(changed(now(pads)!, { text: 'Quiet again' }));
  await shelf.remove(pads);
  late();
  assert.equal(now(pads), undefined, 'what was deleted in the meantime stays away');
});

test('if one entry doesn’t fit into the log, none is saved, and the page says so', () => {
  const shelf = new Shelf();
  const said: string[] = [];
  const [long, short] = ['Shop report. '.repeat(200), 'Short one'].map((text) => entry(torrent, 'note', '2026-12-01', { text })) as [Entry, Entry];
  assert.equal(keep({ shelf, say: (text) => void said.push(text) }, 'Saved.', short, long), false);
  assert.equal(shelf.state().records, null);
  assert.match(said.join('\n'), /^Nothing was saved, because .*$/);
});

test('a form changes what was changed in it, and leaves the rest as it is by now', () => {
  const opened = Object.assign(entry(torrent, 'work', '2026-12-01', { jobs: ['front-pads'], shop: 'Corner Garage' }), { warranty: 'From a newer Glovebox' });
  const meanwhile = changed(opened, { places: ['front-brakes'], cost: { amount: 60, currency: 'USD' } });
  const now = carNow(torrent, [meanwhile], 'us', TODAY);
  const { version, kind, id, at, car, ...after } = written('work', now, opened, { on: '2026-12-01', jobs: ['front-pads', 'brake-check'] });
  assert.deepEqual(after, {
    by: 'owner', on: '2026-12-01', jobs: ['front-pads', 'brake-check'], places: ['front-brakes'], cost: { amount: 60, currency: 'USD' }, warranty: 'From a newer Glovebox',
  });
  assert.equal(id, opened.id);

  const [first, second] = [written('note', now, undefined, { text: 'One' }), written('note', now, undefined, { text: 'Two' })];
  const third = written('note', { ...now, entries: [first, second] }, undefined, { text: 'Three' });
  assert.ok(![first.id, second.id].includes(third.id), 'two of the same second would be one');
});

const LOG = '#/demo/car/2008-pontiac-torrent/log';
const row = (page: Page, text: string) => page.locator('.log-timeline').getByRole('listitem').filter({ hasText: text }).first();
const type = (page: Page, label: string, text: string) => page.getByLabel(label).fill(text);
const choose = (page: Page, name: string) => page.locator('.log-found').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();

inChrome('the log in Chrome', ({ scenario }) => {
  scenario('log an oil change by typing it, and take it back', async (visit) => {
    const page = await visit();
    await goTo(page, LOG);
    await follow(page, 'Log something');
    await type(page, 'What happened?', 'changed the oil');
    // Enter goes to what fits best.
    await page.keyboard.press('Enter');
    await hasFocus(page.getByRole('button', { name: 'Oil and filter changed' }));
    await page.keyboard.press('Enter');
    await heading(page, 'Log work');
    const together = page.getByRole('group', { name: 'Done at the same time?' });
    assert.equal(await together.getByRole('checkbox', { checked: true }).count(), 0, 'nothing is assumed');
    await together.getByLabel('Tires rotated').check();
    await type(page, 'Mileage', '116,900');
    await page.getByLabel('I did it').check();
    await type(page, 'Cost', 'forty');
    await press(page, 'Save work');
    await page.getByRole('alert').getByText('Type the cost as a number, such as 48.20.').waitFor();
    await hasFocus(page.getByLabel('Cost'));
    await type(page, 'Cost', '38.50');
    await press(page, 'Save work');

    await says(page, 'Logged “Oil and filter changed, tires rotated”.');
    const logged = row(page, 'Oil and filter changed, tires rotated');
    await logged.getByText('at 116,900 mi, by you').waitFor();
    await logged.getByText('$38.50').waitFor();
    await openTab(page, 'Care');
    await page.getByRole('link', { name: /^Rotate the tires/ }).getByText(/^Last done .+ at 116,900 mi/).waitFor();
    await openTab(page, 'Log');
    await press(page, 'Undo');
    await logged.waitFor({ state: 'detached' });
  });

  for (const [name, screen] of SCREENS) {
    scenario(`a repair fixes a problem, and without it the problem is open again, on ${name}`, async (visit) => {
      const page = await visit(screen);
      await goTo(page, LOG);
      await follow(page, 'Log something');
      await type(page, 'What happened?', 'brakes squeal');
      await choose(page, 'Squeals when braking');
      await type(page, 'In your own words', 'Only when it’s cold');
      await press(page, 'Save problem');
      await says(page, 'Logged “Squeals when braking”.');

      await follow(page, 'It’s fixed');
      const due = page.getByRole('button', { name: /^Oil and filter changed/ });
      const pads = page.getByRole('group', { name: 'What fixed “Squeals when braking”?' }).getByRole('button', { name: 'Front brake pads replaced' });
      await pads.waitFor();
      assert.equal(await due.count(), 0, 'what is due didn’t fix it');
      await pads.click();
      await hasFocus(page.getByRole('button', { name: 'Add another job' }));
      assert.ok(await page.getByLabel('Squeals when braking').isChecked());
      await press(page, 'Save work');
      await says(page, 'Logged the work. “Squeals when braking” counts as fixed.');
      await page.getByText('Fixed today').waitFor();
      assert.ok(await isInSight(page.getByText('Fixed today')), 'the page begins at its top again');

      await goTo(page, LOG);
      await row(page, 'Only when it’s cold').getByRole('link', { name: 'Fixed by “Front brake pads replaced”' }).click();
      await heading(page, 'Edit the work');
      await press(page, 'Delete it');
      await says(page, 'Deleted the work. “Squeals when braking” is open again.');
      await row(page, 'Only when it’s cold').getByText('still open').waitFor();
      await hasFocus(page.getByRole('group', { name: 'Log' }));
      await press(page, 'Undo');
      await row(page, 'Only when it’s cold').getByText('fixed on').waitFor();

      await row(page, 'Only when it’s cold').getByRole('link').first().click();
      await follow(page, 'Change it');
      await press(page, 'Delete it');
      await row(page, 'Only when it’s cold').waitFor({ state: 'detached' });
      await hasFocus(page.getByRole('group', { name: 'Log' }));
    });
  }

  scenario('what was bought for a job stands in its form already, and saving the job settles the shopping list', async (visit) => {
    const page = await visit();
    await goTo(page, LOG);
    await page.getByRole('button', { name: /^3 things for the shopping list/ }).click();
    await row(page, 'Buy engine oil').getByText('Shopping list, ticked off on').waitFor();

    const parts = page.getByLabel('Parts used');
    await goTo(page, '#/demo/car/2008-pontiac-torrent/new/work?jobs=oil');
    await parts.waitFor();
    assert.equal(await parts.inputValue(), 'Engine oil SAE 5W-30');
    await page.getByLabel('A shop').check();
    await parts.waitFor({ state: 'hidden' });
    await page.getByLabel('I did it').check();
    await parts.fill('Mobil 1 5W-30, 5 qt; ');
    await parts.pressSequentially('filter PF47');
    assert.equal(await parts.inputValue(), 'Mobil 1 5W-30, 5 qt\nfilter PF47', 'what is typed wins, letter by letter');
    await press(page, 'Save work');
    await says(page, 'Logged “Oil and filter changed”.');

    const filter = page.getByRole('button', { name: 'Bought: Oil filter' });
    await goTo(page, '#/demo/car/2008-pontiac-torrent/parts');
    await page.getByRole('button', { name: 'Bought: Shop towels' }).waitFor();
    assert.equal(await filter.count(), 0);
    await press(page, 'Undo');
    await filter.waitFor();
  });

  scenario('two fill-ups at the pump tell the fuel economy', async (visit) => {
    const page = await visit(PHONE);
    await addCar(page, TORRENT);
    await openTab(page, 'Log');
    await page.getByText('The log remembers what was done to the car').waitFor();
    const economy = page.locator('.log-economy');
    for (const [distance, says] of [['100,000', 'This is the first full tank in the log.'], ['100,250', '20.0 mpg over 250 mi']] as const) {
      // The empty log leads there as well as the car's own button.
      await page.getByRole('link', { name: 'Log something', exact: true }).last().click();
      await choose(page, 'Fuel');
      await press(page, 'Save fuel');
      await page.getByRole('alert').getByText('Type how much went in.').waitFor();
      await type(page, 'How much?', '12.5');
      assert.equal(await page.getByRole('alert').count(), 0, 'what is right again is not called wrong');
      await type(page, 'Mileage', distance);
      await economy.getByText(says.split(' over ')[0]!).waitFor();
      assert.match((await economy.innerText()).replace(/\s+/g, ' '), new RegExp(says.replaceAll('.', '\\.')));
      await type(page, 'Total cost', '40');
      await page.getByText('$3.20 a gallon').waitFor();
      await press(page, 'Save fuel');
      await row(page, 'Filled up: 12.5 gal').waitFor();
    }
    await row(page, '20.0 mpg').waitFor();
    await page.getByText('$80').waitFor();
    await saved(page);
    await page.reload();
    await page.getByRole('term').getByText('Last tank').waitFor();
    assert.equal(await page.locator('.log-timeline').getByRole('listitem').count(), 2);
  });

  scenario('find an old entry, correct it and find everything as it was', async (visit) => {
    const page = await visit();
    await goTo(page, LOG);
    await press(page, 'Find an entry');
    await page.keyboard.type('mobil');
    await page.getByText('1 of 35 entries').waitFor();
    const oil = row(page, 'Mobil 1 5W-30');
    await oil.getByRole('link').click();
    await heading(page, 'Edit the work');
    await type(page, 'Cost', '51.20');
    await press(page, 'Save changes');
    await says(page, 'Saved the changes.');
    await oil.getByText('$51.20').waitFor();
    await hasFocus(oil.getByRole('link'));
    assert.equal(await page.getByLabel('Search the log').inputValue(), 'mobil');
    await page.keyboard.press('Control+Z');
    await oil.getByText('$41.20').waitFor();

    await type(page, 'Search the log', '');
    await page.getByLabel('Which entries').selectOption('Problems');
    await page.getByText('2 of 35 entries').waitFor();
    await type(page, 'Search the log', 'submarine');
    await page.getByText('Nothing in the log fits.').waitFor();
    await page.keyboard.press('Escape');
    await hasFocus(page.getByRole('button', { name: 'Find an entry' }));

    const chart = page.getByRole('slider', { name: 'Fuel economy by tank' });
    await chart.press('Home');
    assert.match((await chart.getAttribute('aria-valuetext')) ?? '', /^20\.8 mpg on .*, over 298 mi$/);
    await page.getByRole('button', { name: /^\d+ fill-ups, [\d.]+ mpg on average/ }).first().click();
    await page.locator('.log-folded').getByText('Filled up:').first().waitFor();
  });

  scenario('the owner’s own words stay, whatever is picked for them', async (visit) => {
    const page = await visit({ picture: false });
    await addCar(page, TORRENT);
    await follow(page, 'Log something');
    await type(page, 'What happened?', 'brakes squeal');
    await choose(page, 'Squeals when braking');
    const words = page.getByLabel('In your own words');
    await words.fill('Front left, only when it’s cold');
    await press(page, 'Save problem');
    await follow(page, 'Change it');
    await press(page, 'Change');
    await type(page, 'What does it do?', 'grinding');
    await press(page, 'Grinds when braking');
    assert.equal(await words.inputValue(), 'Front left, only when it’s cold');
    await press(page, 'Save changes');
    const [noticed] = only(await saved(page), 'noticed');
    assert.deepEqual([noticed?.symptom, noticed?.text], ['brake-grind', 'Front left, only when it’s cold']);
  });

  scenario('a year with a digit too few or too many is noticed', async (visit) => {
    const page = await visit({ picture: false });
    await page.clock.setSystemTime('2026-12-27T12:00:00');
    await addCar(page, TORRENT);
    await goTo(page, '#/car/2008-pontiac-torrent/new/mileage');
    const day = page.locator('input[type=date]');
    await day.focus();
    await page.keyboard.type('120126');
    await type(page, 'What does the dash show?', '116,900');
    assert.equal(await day.inputValue(), '2026-12-01');

    await goTo(page, '#/car/2008-pontiac-torrent/new/to-do');
    await type(page, 'What should be done?', 'Renew the registration');
    await page.getByLabel('On a day').check();
    await day.focus();
    await page.keyboard.type('021520270');
    await press(page, 'Save reminder');
    await page.getByRole('alert').getByText('Pick a day, or untick it.').waitFor();
  });

  scenario('every form says what is missing and leads back to where it was opened', async (visit) => {
    const page = await visit(PHONE);
    await goTo(page, LOG);
    const forms = [
      ['Work done', 'Log work', 'Save work', 'Pick a job, or type what was done.'],
      ['Something’s wrong', 'Something’s wrong', 'Save problem', 'Pick what fits, or log it in your own words.'],
      ['Fuel', 'Log fuel', 'Save fuel', 'Type how much went in.'],
      ['Mileage', 'Log the mileage', 'Save mileage', 'Type what the dash shows.'],
      ['A reminder', 'Set a reminder', 'Save reminder', 'Type what to remind you of.'],
      ['A note', 'Write a note', 'Save note', 'Type what you want to remember.'],
    ] as const;
    for (const [index, [kind, title, save, missing]] of forms.entries()) {
      await follow(page, 'Log something');
      await choose(page, kind);
      await heading(page, title);
      await press(page, save);
      await page.getByRole('alert').getByText(missing).waitFor();
      if (index % 2) await page.goBack();
      else await press(page, 'Cancel');
      await page.getByRole('group', { name: 'Log' }).waitFor();
    }

    await goTo(page, `${LOG.replace('/log', '')}/new/work?jobs=registration`);
    await page.getByLabel('Renew the registration').check();
    await press(page, 'Save work');
    await says(page, 'Logged “Registration renewed”.');
    await row(page, 'Renew the registration').getByText('Reminder, done on').waitFor();
  });
});
