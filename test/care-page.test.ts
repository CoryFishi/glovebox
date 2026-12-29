import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from 'playwright-core';
import { careOf } from '../src/core/care.ts';
import { demoRecords } from '../src/core/demo.ts';
import { carNow } from '../src/core/now.ts';
import { newCar, only, type CarRecord, type Entry } from '../src/core/records.ts';
import { answersOf, dayFrom, foresee, isNews, readAnswers, whenAt, wrongWith, type Answers, type ReadKm } from '../src/web/care/answers.ts';
import { factParts } from '../src/core/models/value.ts';
import { written } from '../src/web/log/changes.ts';
import { endText, groupsOf, leftText, passedOf, rhythmText, timesOf, usualOf } from '../src/web/care/visits.ts';
import { addCar, carIs, CIVIC, follow, goTo, hasFocus, heading, inChrome, openTab, PHONE, press, saved, says, tabTo, TORRENT } from './in-chrome.ts';
import { civic, entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const nowOf = (car: CarRecord, ...entries: Entry[]) => carNow(car, newestFirst(...entries), 'us', TODAY);
const planOf = (car: CarRecord, ...entries: Entry[]) => careOf(car, newestFirst(...entries), TODAY);
/** The setup form as it opens, with some of it filled in. */
const answered = (now: ReturnType<typeof nowOf>, { past, ...given }: Partial<Answers<ReadKm>>): Answers<ReadKm> => {
  const open = readAnswers(answersOf(now), () => undefined);
  return { ...open, ...given, past: { ...open.past, ...past } };
};

test('what the owner remembers goes into the log, and what nobody knows into the plan', () => {
  const now = nowOf(torrent);
  const { plan, added, gaps, care } = foresee(
    now,
    answered(now, {
      engine: '3.4',
      mileage: miles(116_800),
      past: { oil: { on: '2026-08', mileage: miles(113_900) }, 'spark-plugs': { on: '', mileage: miles(62_000) }, 'tire-rotation': { on: '', mileage: null }, coolant: 'unknown' },
    }),
  );
  assert.deepEqual(
    added.map((one) => [one.kind, 'on' in one && one.on, 'jobs' in one && one.jobs, 'odometer' in one && one.odometer]),
    [['mileage', TODAY, false, miles(116_800)], ['work', '2026-08', ['oil'], miles(113_900)], ['work', '2018', ['spark-plugs'], miles(62_000)]],
  );
  assert.equal(new Set(added.map(({ id }) => id)).size, added.length);
  assert.equal(only(added, 'work')[1]?.text, 'Nobody knew the day, so it was worked out from the mileage.');
  // The year is in the name of the car already.
  assert.deepEqual([plan.engine, plan.since, plan.jobs], ['3.4', undefined, { coolant: { unknown: true } }]);
  // What was answered stays in the form, and what matters most comes first.
  assert.deepEqual(gaps.slice(0, 2).map(({ job }) => job.id), ['oil', 'tire-rotation']);
  assert.deepEqual(gaps.filter(({ job }) => ['coolant', 'spark-plugs'].includes(job.id)).length, 2);
  assert.equal(care.items.find(({ job }) => job.id === 'coolant')?.state, 'due');
});

test('work that is logged right after the setup takes the place of nothing in it', () => {
  const now = nowOf(torrent);
  const past = Object.fromEntries(['oil', 'tire-rotation', 'coolant', 'spark-plugs'].map((job) => [job, { on: '2025-06', mileage: undefined }]));
  const { added } = foresee(now, answered(now, { past }));
  assert.equal(new Set(added.map(({ id }) => id)).size, 4);
  const battery = written('work', nowOf(torrent, ...added), undefined, { on: TODAY, jobs: ['battery'] });
  assert.ok(!added.some(({ id }) => id === battery.id));
});

test('the setup opens with what was said before, and a better answer replaces it', () => {
  const said = entry(torrent, 'plan', '2026-12-01', { engine: '3.6', since: '2007-11', use: 'hard', jobs: { coolant: { unknown: true, every: { months: 24 } }, wipers: { off: true } } });
  const now = nowOf(torrent, said);
  const open = answered(now, {});
  assert.deepEqual(open, { engine: '3.6', since: '2007-11', mileage: undefined, use: 'hard', past: { coolant: 'unknown' } });
  assert.equal(isNews(now, foresee(now, open).plan), false);

  const { plan, added } = foresee(now, answered(now, { past: { coolant: { on: '2024', mileage: undefined } } }));
  assert.deepEqual(plan.jobs, { coolant: { every: { months: 24 } }, wipers: { off: true } });
  assert.equal(only(added, 'work')[0]?.on, '2024');
  const { coolant: _, ...none } = open.past;
  assert.deepEqual(foresee(now, { ...open, past: none }).plan.jobs, plan.jobs, 'taken back without another answer');
});

test('a mileage says when it was, as exactly as the readings around it allow', () => {
  const read = (on: string, distance: number) => entry(torrent, 'mileage', on, { odometer: miles(distance) });
  const often = planOf(torrent, read('2026-01-10', 100_000), read('2026-12-20', 112_000));
  assert.equal(whenAt(miles(106_000), often), '2026-07');
  assert.equal(whenAt(miles(50_000), often), '2017');
  assert.equal(whenAt(miles(200_000), often), null);
  assert.equal(whenAt(miles(50_000), planOf(torrent)), null);

  const wrong = (on: string, mileage: ReadKm) => wrongWith({ on, mileage }, { before: often });
  assert.match(wrong('', null)!, /^Type the mileage as a number/);
  assert.match(wrong('', miles(200_000))!, /^That’s more than it has today/);
  assert.match(wrongWith({ on: '', mileage: miles(50_000) }, { before: planOf(torrent) })!, /^Pick a year too/);
  assert.deepEqual([wrong('2020', miles(50_000)), wrong('', miles(50_000)), wrong('2020', undefined)], [null, null, null]);
});

test('a day is as exact as it was picked, and never one that can’t have been', () => {
  const picked = [['2024', '05', '11'], ['2024', '05', ''], ['2024', '', '11'], ['', '05', '11'], ['2023', '02', '29'], ['2026', '12', '28'], ['2027', '', '']];
  assert.deepEqual(picked.map((parts) => dayFrom(parts, TODAY)), ['2024-05-11', '2024-05', '2024', '', '2023-02', '2026-12', '2027']);
});

test('every job of the plan stands somewhere on the page, and only once', async () => {
  const pretend = await demoRecords(new Date(`${TODAY}T12:00:00`));
  const volvo = newCar('1994 Volvo 940');
  const giveUp = (car: CarRecord) => entry(car, 'plan', '2026-12-01', { jobs: Object.fromEntries(planOf(car).items.map(({ job }) => [job.id, { unknown: true }])) });
  const cars = {
    ...Object.fromEntries(pretend.flatMap((record) => (record.kind === 'car' ? [[`the pretend ${record.name}`, carNow(record, pretend, 'us', TODAY).care]] : []))),
    'an empty car': planOf(torrent),
    'an empty car without a manual': planOf(volvo),
    'a car nobody knows anything about': planOf(torrent, giveUp(torrent)),
    'a new car': planOf(civic, entry(civic, 'plan', '2026-12-01', { since: '2026-12-01' })),
    'a car that asks for what no manual explains': planOf(civic, entry(civic, 'asked', '2026-12-01', { codes: ['6'] })),
    'a car that asks for what its owner turned off': planOf(civic, entry(civic, 'asked', '2026-12-01', { codes: ['A', '2'] }), entry(civic, 'plan', '2026-12-01', { jobs: { oil: { off: true }, 'cabin-filter': { off: true } } })),
  };
  for (const [name, care] of Object.entries(cars)) {
    const { now, catchUp, soon, later } = groupsOf(care);
    const shown = [...now, ...catchUp, ...soon, ...later].flatMap(({ items }) => items).map(({ job }) => job.id);
    const elsewhere = care.items.filter(({ state }) => ['when-asked', 'no-record', 'off'].includes(state)).map(({ job }) => job.id);
    assert.deepEqual([...shown, ...elsewhere].sort(), care.items.map(({ job }) => job.id).sort(), name);
  }
  assert.equal(groupsOf(cars['a car nobody knows anything about']).now.length, 0);
});

test('one job says how much is left, how far along it is and what it goes by', () => {
  const care = planOf(
    torrent,
    entry(torrent, 'work', '2026-05-14', { jobs: ['oil', 'tire-rotation'], odometer: miles(113_100) }),
    entry(torrent, 'work', '2025-06-10', { jobs: ['oil'], odometer: miles(105_000) }),
    entry(torrent, 'work', '2023-02-11', { jobs: ['coolant'], odometer: miles(88_000) }),
    entry(torrent, 'work', '2020', { jobs: ['brake-fluid'] }),
    entry(torrent, 'mileage', '2026-12-12', { odometer: miles(118_900) }),
  );
  const told = (job: string) => {
    const item = care.items.find((one) => one.job.id === job)!;
    const passed = passedOf(item, care);
    return [leftText(item, care, 'us'), passed && Math.round(passed * 100), endText(item, care, 'us'), rhythmText(item, usualOf(item, care), care, 'us')];
  };
  assert.deepEqual(told('tire-rotation'), ['About 1,800 mi to go', 78, 'Mar 2027, at about 121,000 mi', 'With every oil change, and at least every 8,000 mi']);
  assert.deepEqual(told('oil'), ['5 months to go', 62, 'May 2027, or when the car asks', 'When the car shows “Change engine oil”, and at least every year']);
  // Its five years are over long before its miles, so nothing may say that the car has 238,000 of them by then.
  assert.deepEqual(told('coolant'), ['14 months to go', 77, 'Feb 2028', 'Every 150,000 mi or 5 years']);
  assert.deepEqual(told('brake-fluid').slice(0, 3), ['Due since 2023', 100, null]);
  assert.deepEqual(told('spark-plugs').slice(0, 2), ['Not in the log yet', null]);
  const works = newestFirst(...[['2026-05-14', 113_100], ['2025-06-10', 105_000]].map(([on, distance]) => entry(torrent, 'work', String(on), { jobs: ['oil'], odometer: miles(Number(distance)) })));
  assert.deepEqual(timesOf('oil', works, care, 'us').map(({ apart }) => apart), ['11 months and 8,100 mi after the one before', null]);
});

test('a value from the manual begins with what one looks up', () => {
  assert.deepEqual(factParts('4.0 qt (3.8 L)', 'us'), { head: '4.0', unit: 'qt', rest: '3.8 L' });
  assert.deepEqual(factParts('4.0 qt (3.8 L)', 'metric'), { head: '3.8', unit: 'L', rest: '4.0 qt' });
  assert.deepEqual(factParts('SAE 5W-30 that meets GM6094M', 'us'), { head: 'SAE 5W-30', unit: '', rest: 'that meets GM6094M' });
  assert.equal(factParts('Look at the label on the driver’s door. It has both.', 'us').head, '');
});

const TORRENT_AT = '#/demo/car/2008-pontiac-torrent';
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^${name}`) }) });

inChrome('the care plan in Chrome', ({ scenario }) => {
  scenario('tell the plan about a car with a past', async (visit) => {
    const page = await visit();
    await page.clock.setSystemTime('2026-12-27T12:00:00');
    await addCar(page, TORRENT);
    await openTab(page, 'Care');
    await page.getByText('To say when something is due, it needs the mileage, the engine and what was done before.').waitFor();
    await follow(page, 'Set up the plan');
    await heading(page, 'Set up the care plan');
    await page.getByLabel('3.4-liter V6').check();
    await page.getByLabel('Mileage today').fill('116,800');

    await press(page, 'Oil and filter changed');
    const oil = row(page, 'Oil and filter changed');
    await oil.getByLabel('When?').selectOption('2026');
    await oil.getByLabel('Month').selectOption('August');
    await oil.getByLabel('Mileage then').fill('113,900');
    await oil.getByRole('status').getByText('Next: Aug 2027, or when the car asks').waitFor();
    // Enter goes on to the next job instead of saving a half-filled form.
    await page.keyboard.press('Enter');
    await hasFocus(page.getByRole('button', { name: 'Tires rotated' }));
    await oil.getByText('Aug 2026 at 113,900 mi').waitFor();

    await press(page, 'Spark plugs replaced');
    const plugs = row(page, 'Spark plugs replaced');
    await plugs.getByLabel('Mileage then').fill('sixty');
    await page.getByLabel('I don’t know the others').check();
    await press(page, 'Save the setup');
    await page.getByRole('alert').getByText('Type the mileage as a number, such as 118,900.').waitFor();
    await hasFocus(plugs.getByLabel('Mileage then'));
    await plugs.getByLabel('Mileage then').fill('62,000');
    await press(page, 'Save the setup');

    await says(page, 'Saved the setup and logged 2 jobs.');
    await page.getByRole('heading', { name: 'Catch up' }).waitFor();
    await page.getByRole('link', { name: /^Change the oil and filter/ }).getByText('Aug 2027, or when the car asks').waitFor();
    await saved(page);
    await page.reload();

    await follow(page, 'Change the setup');
    await heading(page, 'Set up the care plan');
    assert.ok(await page.getByLabel('3.4-liter V6').isChecked());
    assert.ok(await page.getByLabel('I don’t know the others').isChecked());
    await row(page, 'Coolant changed').getByText('Not known').waitFor();
    assert.equal(await row(page, 'Oil and filter changed').count(), 0);
    await press(page, 'Cancel');
    await carIs(page, TORRENT, '');
  });

  scenario('take the whole setup back, on a phone', async (visit) => {
    const page = await visit(PHONE);
    await addCar(page, '1994 Volvo 940');
    await openTab(page, 'Care');
    await page.getByText('It goes by common rules, because Glovebox doesn’t have the manual of this car.').waitFor();
    await follow(page, 'Set up the plan');
    await page.getByLabel('Mileage today').fill('205,000');
    await page.getByLabel('I don’t know the others').check();
    await press(page, 'Save the setup');
    await says(page, 'Saved the setup.');
    await page.getByRole('heading', { name: 'Catch up' }).waitFor();
    await press(page, 'Undo');
    await follow(page, 'Set up the plan');
    assert.equal(await page.getByText('Not known').count(), 0);
  });

  scenario('change how often a job is due, turn it off and on again', async (visit) => {
    const page = await visit(PHONE);
    await goTo(page, `${TORRENT_AT}/job/oil`);
    await heading(page, 'Change the oil and filter');
    const usual = page.getByText('When the car shows “Change engine oil”, and at least every year');
    await usual.waitFor();
    await press(page, 'Change the interval');
    await page.getByLabel('Distance').fill('3,000');
    await page.getByLabel('Time').fill('six');
    await press(page, 'Save the interval');
    await page.getByRole('alert').getByText('Type it in months, such as 12.').waitFor();
    await page.getByLabel('Time').fill('6');
    await press(page, 'Save the interval');
    await page.getByText('Every 3,000 mi or 6 months', { exact: true }).waitFor();
    await hasFocus(page.getByRole('button', { name: 'Change the interval' }));
    await page.keyboard.press('Enter');
    await press(page, 'Back to the manual’s');
    await page.getByText('Every 3,000 mi or 6 months').waitFor({ state: 'detached' });
    await usual.waitFor();
    assert.equal(await page.getByText('Set by you').count(), 0);

    await press(page, 'This car doesn’t need it');
    await page.getByText('It’s out of the plan, because you said that this car doesn’t need it.').waitFor();
    await goTo(page, `${TORRENT_AT}/care`);
    await page.getByText('1 turned off').click();
    await press(page, 'Turn it on: Change the oil and filter');
    await says(page, '“Change the oil and filter” is back in the plan.');
    await page.getByRole('button', { name: /^Change the oil and filter, with \d more/ }).waitFor();
  });

  scenario('put a job off, bring it back and log it', async (visit) => {
    const page = await visit();
    await goTo(page, `${TORRENT_AT}/care`);
    const oil = page.getByRole('button', { name: /^Change the oil and filter, with \d more/ });
    await tabTo(oil);
    await page.keyboard.press('Enter');
    await press(page, 'Remind me later');
    await page.getByText(/^Put off until /).waitFor();
    await page.getByRole('button', { name: /^Bring it back/ }).click();
    await page.getByRole('button', { name: 'Remind me later' }).waitFor();
    await page.getByRole('link', { name: /^Change the oil and filter/ }).click();
    await heading(page, 'Change the oil and filter');
    await follow(page, 'Log it as done');
    await heading(page, 'Log work');
    await page.getByText('Oil and filter changed').waitFor();
    await press(page, 'Save work');
    await heading(page, 'Change the oil and filter');
    await page.getByText(/ to go$/).waitFor();
  });

  scenario('the way through a job shows in the car', async (visit) => {
    const page = await visit({ ...PHONE, picture: true });
    await goTo(page, `${TORRENT_AT}/job/oil`);
    const step = page.getByRole('button', { name: /Oil filter$/ }).first();
    await step.click();
    assert.equal(await step.getAttribute('aria-pressed'), 'true');
    await page.locator('.stage').getByRole('button', { name: 'Oil filter' }).waitFor();
  });

  scenario('a new car counts from the day it was bought', async (visit) => {
    const page = await visit();
    await page.clock.setSystemTime('2026-12-27T12:00:00');
    await addCar(page, CIVIC);
    await openTab(page, 'Care');
    await follow(page, 'Set up the plan');
    await page.getByText('First, say when it was bought. Most jobs of a young car count from that day.').waitFor();
    await page.getByLabel('When was it bought new?').selectOption('2026');
    await page.getByLabel('Month').selectOption('September');
    await page.getByText('Nothing is missing.').waitFor();
    await press(page, 'Save the setup');
    await says(page, 'Saved the setup.');
    await page.getByRole('link', { name: /^Change the oil and filter/ }).getByText('Sep 2027, or when the car asks').waitFor();
  });
});
