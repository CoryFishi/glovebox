import assert from 'node:assert/strict';
import { test } from 'node:test';
import { otherTimes, workBefore, workSince } from '../src/core/clues.ts';
import { looksOf } from '../src/core/looks.ts';
import { carNow } from '../src/core/now.ts';
import type { PlaceId } from '../src/core/places.ts';
import { SYMPTOMS } from '../src/core/symptom-list.ts';
import { checkUpFor, symptomOf } from '../src/core/symptoms.ts';
import { numbersText, suspectMarks, suspectsIn } from '../src/web/wrong/suspects.ts';
import { headingText, saidText, shopText } from '../src/web/wrong/words.ts';
import { addCar, checkUp, follow, goTo, hasFocus, heading, inChrome, openCar, openTab, press, saved, says, SCREENS, TORRENT } from './in-chrome.ts';
import { entry, newestFirst, TODAY, torrent } from './log.ts';

const looks = looksOf(torrent);

test('the car shows the numbers of the list, and one sign for suspects in the same place', () => {
  const signs = (amber: number | null, ...places: (PlaceId | null)[]) =>
    suspectMarks(suspectsIn(places.map((place, index) => ({ text: `Cause ${index}`, place })), looks), amber).map(({ label, number, tone }) => [label, number, tone]);
  assert.deepEqual(signs(1, 'air-conditioning', null, 'intake-manifold'), [
    ['Air conditioning', '1', 'look'],
    ['3 Intake manifold', undefined, 'neutral'],
  ]);
  assert.deepEqual(signs(1, 'front-brakes', 'front-brakes', 'rear-brakes'), [
    ['1–2 Front brakes', undefined, 'look'],
    ['3 Rear brakes', undefined, 'neutral'],
  ]);
  // The places of a problem come from the core, each as an object of its own.
  const same = suspectsIn([{ text: 'One', place: 'front-brakes' }, { text: 'Two', place: null }, { text: 'Three', place: 'front-brakes' }], looks);
  assert.deepEqual(suspectMarks(same.map((one) => ({ ...one, place: structuredClone(one.place) })), null).map(({ label }) => label), ['1, 3 Front brakes']);
  // Not '1 12-volt battery', which reads as 112 volts.
  assert.deepEqual(signs(null, 'battery'), [['1: 12-volt battery', undefined, 'neutral']]);
  assert.equal(numbersText([1, 2, 3, 5]), '1–3, 5');
});

test('next to “stop”, a check-up is only offered where the engine may run', () => {
  const stops = Object.keys(SYMPTOMS).flatMap((id) => symptomOf(id) ?? []).filter(({ driving, checkUp }) => driving?.advice === 'stop' && checkUp === 'helps');
  // A new one ends up in `yes`. Think it through first.
  assert.deepEqual(Object.fromEntries(Object.entries(Object.groupBy(stops, checkUpFor)).map(([answer, symptoms]) => [answer, symptoms.map(({ id }) => id)])), {
    yes: ['stalls-driving', 'battery-light', 'hybrid-warning'],
    standing: ['check-engine-flashing'],
    later: ['oil-light', 'temperature-light', 'smoke-white', 'steam', 'smell-fuel'],
  });
});

test('work close by counts as a reason if it was shortly before, and as a cure if it was later', () => {
  const filter = entry(torrent, 'work', '2026-12-01', { jobs: ['air-filter'] });
  const hiss = entry(torrent, 'noticed', '2026-12-20', { symptom: 'hood-hiss' });
  const hose = entry(torrent, 'work', '2026-12-22', { jobs: [], title: 'Vacuum hose', places: ['intake-manifold'] });
  const entries = newestFirst(
    filter,
    hiss,
    hose,
    entry(torrent, 'work', '2026-10-20', { jobs: ['air-filter'] }),
    entry(torrent, 'work', '2026', { jobs: ['air-filter'] }),
    entry(torrent, 'work', '2026-12-10', { jobs: ['tire-rotation'] }),
    // Nobody takes anything apart for it.
    entry(torrent, 'work', '2026-12-12', { jobs: ['cooling-check'] }),
  );
  const places = ['intake-manifold'];
  assert.deepEqual(workBefore(hiss, places, entries, looks), [filter]);
  assert.deepEqual(workSince(hiss, places, entries), [hose]);
});

test('what to tell a shop has everything that helps them, also that it was there before', () => {
  const first = entry(torrent, 'noticed', '2025-06-09', { symptom: 'brake-squeal', over: { on: '2025-06-26', how: 'fixed' } });
  const pads = entry(torrent, 'work', '2025-06-26', { jobs: ['front-pads'], fixes: [first.id] });
  const again = entry(torrent, 'noticed', '2026-12-20', { symptom: 'brake-squeal', text: 'Only in the rain', ruledOut: ['Moisture or rust after the car stood outside'] });
  const now = carNow(torrent, [again, pads, first], 'us', TODAY);
  assert.deepEqual(otherTimes(again, now.entries), { before: [first], after: [] });
  assert.equal(
    shopText(again, now, []),
    'My 2008 Pontiac Torrent squeals when braking. Only in the rain. It started on Dec 20, 2026. I’ve had this before. It was fixed on Jun 26, 2025: front brake pads replaced. I’ve already ruled out: moisture or rust after the car stood outside.',
  );
  const pedal = entry(torrent, 'noticed', TODAY, { symptom: 'gas-pedal-sticks' });
  assert.equal(shopText(pedal, now, []), 'My 2008 Pontiac Torrent has this problem: gas pedal sticks. It started today.');
});

test('a long story in the owner’s words gets a short heading and is told below', () => {
  const text = 'it whooshes somewhere behind the dashboard, but only on cold mornings and never for long';
  const long = entry(torrent, 'noticed', TODAY, { text });
  assert.equal(headingText(long), 'It whooshes somewhere behind the dashboard, but only on cold…');
  assert.equal(saidText(long), text);
  const short = entry(torrent, 'noticed', TODAY, { text: 'whooshes' });
  assert.deepEqual([headingText(short), saidText(short)], ['Whooshes', undefined]);
});

inChrome('following a problem in Chrome', ({ scenario }) => {
  for (const [name, screen] of SCREENS) {
    scenario(`from the owner’s words until it is over, on ${name}`, async (visit) => {
      const page = await visit(screen);
      const fine = (cause: string) => page.getByRole('button', { name: `Checked, it’s fine: ${cause}`, exact: true });
      const back = (cause: string) => page.getByRole('button', { name: `Take it back: ${cause}`, exact: true });
      const [, again = '', ...others] = SYMPTOMS['brake-squeal'].causes.map(({ text }) => text);
      await addCar(page, TORRENT);
      await goTo(page, '#/car/2008-pontiac-torrent/symptom/hood-hiss');
      await heading(page, 'Hisses under the hood');
      await page.getByText('Look for something else').click();
      await page.getByLabel('What does it do?').fill('squeeking brakes');
      await press(page, 'Squeals when braking');
      await heading(page, 'Squeals when braking');
      await hasFocus(page.getByRole('heading', { level: 1 }));

      await follow(page, 'Log it for my car');
      await press(page, 'Save problem');
      await page.getByText('Began today').waitFor();
      // One right after the other, as somebody does who comes back from the car.
      for (const cause of [again, ...others]) await fine(cause).click();
      await page.getByText('Only this one is left.').waitFor();
      await saved(page);
      await page.reload();
      await back(again).click();
      await hasFocus(fine(again));
      for (const cause of others) await back(cause).waitFor();

      await press(page, 'It went away');
      await page.getByText('Went away today').waitFor();
      await hasFocus(page.getByRole('heading', { level: 1 }));
      await openCar(page, TORRENT);
      await openTab(page, 'Log');
      await page.getByRole('link', { name: 'Squeals when braking' }).getByText('went away').waitFor();
    });
  }

  scenario('what was checked at a fault stays checked, and leads to the next suspect', async (visit) => {
    const page = await visit();
    const fine = (cause: RegExp) => page.getByRole('button', { name: cause });
    await addCar(page, TORRENT);
    await checkUp(page);
    await page.getByRole('link', { name: 'Engine runs lean' }).click();
    await heading(page, 'Engine runs lean');
    await fine(/^Checked, it’s fine: Loose or cracked hose/).click();
    await says(page, 'Ruled out: Loose or cracked hose between air filter and engine');
    await hasFocus(fine(/^Checked, it’s fine: Vacuum hose/));
    await saved(page);
    await page.reload();
    await page.getByRole('heading', { name: 'Ruled out' }).waitFor();
    await openCar(page, TORRENT);
    const row = page.getByRole('link', { name: 'Engine runs lean' });
    await row.getByText('Check next: vacuum hose that slipped off').waitFor();
    await row.click();
    await press(page, 'Take it back: Loose or cracked hose between air filter and engine');
    await hasFocus(fine(/^Checked, it’s fine: Loose or cracked hose/));
  });

  scenario('a repair ends it, and its return is a clue', async (visit) => {
    const page = await visit();
    await goTo(page, '#/demo/car/2008-pontiac-torrent');
    await page.getByRole('link', { name: 'Hisses under the hood' }).click();
    await follow(page, 'It’s fixed');
    await page.getByRole('searchbox').fill('new vacuum hose');
    await page.getByRole('button', { name: '“new vacuum hose”' }).click();
    await press(page, 'Save work');
    await page.getByText('Fixed today').waitFor();
    await page.getByRole('link', { name: 'New vacuum hose' }).waitFor();

    await follow(page, 'It’s back');
    await press(page, 'Save problem');
    await page.getByText('Began today').waitFor();
    await page.getByRole('link', { name: 'Back after it was fixed' }).click();
    await page.getByText('It came back today.').waitFor();
  });

  scenario('own words are enough, and can find their way into the list later', async (visit) => {
    const page = await visit();
    await goTo(page, '#/demo/car/2026-honda-civic-hybrid/new/noticed');
    await page.getByLabel('What does it do?').fill('the radio plays only polka');
    await page.getByRole('button', { name: 'Log “the radio plays only polka” as it is' }).click();
    await press(page, 'Save problem');
    await heading(page, 'The radio plays only polka');

    const field = page.getByLabel('What does it do?');
    await field.fill('');
    await press(page, 'A noise');
    await press(page, 'Squeals when braking');
    await heading(page, 'Squeals when braking');
    await page.getByRole('heading', { name: 'Usual suspects' }).waitFor();
    await press(page, 'Undo');
    await heading(page, 'The radio plays only polka');
    await field.waitFor();
  });

  scenario('the advice to stop comes first, and nobody is sent to start the car', async (visit) => {
    const page = await visit();
    const advice = page.locator('h1 + section');
    await goTo(page, '#/demo/car/2008-pontiac-torrent/symptom/soft-pedal');
    await advice.getByRole('heading', { name: /^Don’t drive/ }).waitFor();
    // Its first sentence is the heading, so it isn't said twice.
    assert.doesNotMatch(await advice.locator('p').innerText(), /^Don’t drive/);
    await goTo(page, '#/demo/car/2008-pontiac-torrent/symptom/oil-light');
    await heading(page, 'Oil light is on');
    await advice.getByRole('heading', { name: /^Don’t drive/ }).waitFor();
    await page.getByText('Leave the check-up for later').waitFor();
    assert.equal(await page.locator('.column').getByRole('link', { name: 'Run a check-up' }).count(), 0);
  });
});
