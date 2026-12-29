import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { addCar, follow, goTo, hasFocus, heading, inChrome, openTab, PHONE, press, saved, says, SCREENS, tabTo, TORRENT } from './in-chrome.ts';

const DEMO = '#/demo/car/2008-pontiac-torrent';

const find = (page: Page, words: string) => page.getByLabel('Find a part').fill(words);
const row = (page: Page, name: string) => page.locator('.part-rows > li').filter({ has: page.getByRole('link', { name: new RegExp(`^${name}`) }) });
/** The shopping list itself, without what the plan would put on it. */
const item = (page: Page, name: string) => row(page, name).filter({ has: page.getByRole('button', { name: `Bought: ${name}` }) });
/** What the browser has stored of it, with a check mark if it is bought. */
const listOf = async (page: Page) =>
  (await saved(page)).flatMap((record) => (record.kind === 'to-do' && record.buy ? [`${record.text}${record.done ? ' ✓' : ''}`] : [])).sort();

inChrome('the parts of a car', ({ scenario }) => {
  for (const [name, screen] of SCREENS) {
    scenario(`from what an owner calls a part to the stores, on ${name}`, async (visit) => {
      const page = await visit(screen);
      await goTo(page, `${DEMO}/parts`);
      await find(page, 'oil fliter');
      await row(page, 'Oil filter').first().getByText('On your list').waitFor();
      await find(page, 'new windshield wipers');
      await press(page, 'Add to list: Wiper blades');
      await says(page, 'On your list: wiper blades');
      await hasFocus(page.getByRole('link', { name: /^Wiper blades/ }).first());

      await find(page, 'roof rack');
      await page.getByRole('link', { name: /^Roof rack/ }).click();
      await heading(page, 'Roof rack');
      await press(page, 'Put it on the list');
      await hasFocus(page.getByRole('button', { name: 'I’ve bought it' }));
      const stores = page.locator('.stores a');
      assert.ok((await stores.count()) > 2);
      for (const store of await stores.all()) {
        assert.deepEqual([await store.getAttribute('target'), await store.getAttribute('rel')], ['_blank', 'noreferrer']);
        assert.match((await store.getAttribute('href')) ?? '', /^https:\/\/www\.|^https:\/\/parts\./);
      }
      await goTo(page, `${DEMO}/parts`);
      for (const part of ['Wiper blades', 'Roof rack']) await item(page, part).waitFor();
    });
  }

  scenario('an item is ticked off or removed, and both can be taken back', async (visit) => {
    const page = await visit(PHONE);
    await addCar(page, TORRENT);
    await openTab(page, 'Parts');
    for (const part of ['Cabin air filter', 'Tires', 'Rear wiper blade']) {
      await find(page, part);
      await press(page, `Add to list: ${part}`);
      await says(page, `On your list: ${part.toLowerCase()}`);
    }
    await find(page, '');
    const all = ['Buy cabin air filter (ACDelco CF137)', 'Buy rear wiper blade (15.2 in)', 'Buy tires'];
    assert.deepEqual(await listOf(page), all);

    await press(page, 'Bought: Tires');
    await says(page, 'Bought: tires');
    assert.equal(await item(page, 'Tires').count(), 0);
    assert.deepEqual(await listOf(page), [...all.slice(0, 2), 'Buy tires ✓']);
    await press(page, 'Undo');
    await item(page, 'Tires').waitFor();

    await press(page, 'Remove: Cabin air filter');
    await says(page, 'Off your list: cabin air filter');
    assert.deepEqual(await listOf(page), all.slice(1));
    await press(page, 'Undo');
    await item(page, 'Cabin air filter').waitFor();
    assert.deepEqual(await listOf(page), all);

    await press(page, 'Copy the list');
    await says(page, 'Copied. Paste it into a note or a message.');
    assert.match(await page.evaluate(() => window.standIns.copied), /^For my 2008 Pontiac Torrent:\n- Cabin air filter: ACDelco CF137.*\n- Tires: .+\n- Rear wiper blade: 15\.2 in$/);
  });

  scenario('what the jobs that are due take goes on the list with one press', async (visit) => {
    const page = await visit();
    await goTo(page, `${DEMO}/parts`);
    await page.getByText('The jobs that are due also take these:').waitFor();
    await page.getByText(/^You already have engine oil\./).waitFor();
    await press(page, 'Put both on the list');
    await says(page, '2 more on your list.');
    for (const part of ['Oil filter', 'Shop towels', 'White lithium grease', 'Cabin air filter']) await item(page, part).waitFor();
    await page.getByText('With it, you have everything for the jobs that are due.').waitFor();
    await hasFocus(page.getByRole('button', { name: 'Copy the list' }));
  });

  scenario('a job puts its parts on the list, and the keyboard is enough', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await goTo(page, `${await page.evaluate(() => location.hash)}/job/oil`);
    await heading(page, 'Change the oil and filter');
    for (const amount of ['4.0 qt', '5.5 qt']) await row(page, 'Engine oil').getByText(amount).waitFor();
    await row(page, 'Drain plug washer').getByText('If your drain plug has one').waitFor();
    await tabTo(page.getByRole('button', { name: 'Put both on the list' }));
    await page.keyboard.press('Enter');
    await says(page, '2 more on your list.');
    await hasFocus(page.getByRole('link', { name: 'See your shopping list' }));
    await page.keyboard.press('Enter');
    for (const part of ['Engine oil', 'Oil filter']) await item(page, part).getByText('For the oil change').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Bought: Drain plug washer' }).count(), 0);
  });

  scenario('as long as nobody said which engine it has, both numbers stand there', async (visit) => {
    const page = await visit(PHONE);
    await addCar(page, TORRENT);
    await openTab(page, 'Parts');
    await find(page, 'oil filter');
    await page.getByRole('link', { name: /^Oil filter/ }).first().click();
    await heading(page, 'Oil filter');
    const fits = page.locator('.part-fits');
    for (const text of ['With the 3.4-liter V6', 'ACDelco PF47', 'With the 3.6-liter V6 (GXP)', 'ACDelco PF48']) await fits.getByText(text, { exact: true }).waitFor();
    await press(page, 'Put it on the list');
    assert.deepEqual(await listOf(page), ['Buy oil filter'], 'the list doesn’t guess');

    await fits.getByRole('link', { name: 'Say which one it has' }).click();
    await page.getByLabel('3.6-liter V6 (GXP)').check();
    await press(page, 'Save the setup');
    await says(page, 'Saved the setup.');
    await heading(page, 'Oil filter');
    await fits.getByText('ACDelco PF48', { exact: true }).waitFor();
    assert.equal(await fits.getByText('ACDelco PF47', { exact: true }).count(), 0);
    await press(page, 'Back');
    await item(page, 'Oil filter').getByText('ACDelco PF48').waitFor();
  });

  scenario('without a manual, the log tells what went in last time', async (visit) => {
    const page = await visit();
    await addCar(page, '2015 Ford F-150');
    await openTab(page, 'Parts');
    await page.getByText(/^Glovebox doesn’t have the manual of this car\./).waitFor();
    const car = (await page.evaluate(() => location.hash)).replace(/\/parts$/, '');
    await goTo(page, `${car}/part/oil-filter`);
    await page.getByText('Nobody has written down which one fits this car. The store finds it by year, model and engine.').waitFor();
    await page.getByText(/Choose your car there: 2015 Ford F-150 and its engine\. The sticker under the hood names the size of the engine\./).waitFor();

    await goTo(page, `${car}/job/oil`);
    await follow(page, 'Log it as done');
    await press(page, 'Add parts or a note');
    await page.getByLabel('Parts used').fill('Motorcraft 5W-20, 6 qt; filter FL-500S');
    await press(page, 'Save work');
    await heading(page, 'Change the oil and filter');
    await row(page, 'Oil filter').getByText('Last time: filter FL-500S').waitFor();
    await row(page, 'Oil filter').getByRole('link').click();
    await heading(page, 'Oil filter');
    await page.locator('.part-fits').getByText('Filter FL-500S', { exact: true }).waitFor();
  });

  scenario('whoever has found the cause gets to the part, and nobody is told to buy it', async (visit) => {
    const page = await visit();
    await goTo(page, `${DEMO}/problem/P0171`);
    const suspects = page.getByRole('listitem').filter({ hasText: 'Loose or cracked hose between air filter and engine' });
    await suspects.getByText(/^Once you’re sure: /).waitFor();
    assert.doesNotMatch(await page.locator('main').innerText(), /\bbuy\b/i);
    await suspects.getByRole('link', { name: 'air intake hose for this car' }).click();
    await heading(page, 'Air intake hose');
    await goTo(page, `${DEMO}/place/front-suspension`);
    await page.getByRole('link', { name: 'Wheel bearing' }).click();
    await heading(page, 'Wheel bearing');
  });

  scenario('the shopping list is one thing to do, and leads to its tab', async (visit) => {
    const page = await visit();
    await goTo(page, DEMO);
    await page.getByRole('button', { name: /^Show \d more$/ }).click();
    const shopping = page.getByRole('link', { name: /^Buy / });
    assert.equal(await shopping.count(), 1);
    await shopping.click();
    await page.getByRole('tab', { name: 'Parts', exact: true, selected: true }).waitFor();
    await item(page, 'Oil filter').waitFor();
  });

  scenario('everything for the store stands in one list', async (visit) => {
    const page = await visit(PHONE);
    await goTo(page, `${DEMO}/care`);
    await follow(page, 'See what fits this car');
    const sheet = page.locator('.what-fits');
    for (const [part, text] of [['Engine oil', '4.0 qt of SAE 5W-30'], ['Oil filter', 'ACDelco PF47'], ['Wiper blades', '24 in']] as const) await row(page, part).last().getByText(text).waitFor();
    await sheet.getByText('Power steering fluid: none. This one has electric steering.').waitFor();
    await goTo(page, `${DEMO}/job/steering-fluid`);
    await page.getByText('None. This one has electric steering.', { exact: true }).waitFor();
    for (const name of ['You need', 'Step by step']) assert.equal(await page.getByRole('heading', { name }).count(), 0, name);
    await press(page, 'Back');

    await sheet.getByText('More from the manual', { exact: true }).click();
    assert.equal(await sheet.getByText('Wheel nuts').count(), 1);
    await sheet.getByText(/^The tank holds 20\.5\sgallons/).waitFor();
    await sheet.getByRole('link', { name: 'Tire rotation' }).click();
    await heading(page, 'Rotate the tires');
  });

  scenario('nothing is cut off on a narrow phone', async (visit) => {
    const page = await visit({ ...PHONE, viewport: { width: 320, height: 640 } });
    for (const [address, title] of [
      ['parts', 'Torrent'], ['part/oil-filter', 'Oil filter'], ['part/brake-caliper', 'Brake caliper'], ['part/wiper-blades', 'Wiper blades'], ['part/steering-fluid', 'Power steering fluid'],
      ['part/Donaudampfschifffahrtsgesellschaft', 'Donaudampfschifffahrtsgesellschaft'], ['job/oil', 'Change the oil and filter'],
    ] as const) {
      await goTo(page, `${DEMO}/${address}`);
      await page.getByRole('heading', { name: title, level: 1 }).waitFor();
      await page.locator('main details').evaluateAll((folds) => folds.forEach((fold) => ((fold as HTMLDetailsElement).open = true)));
      const over = await page.locator('main :not(.tabs, .tabs *)').evaluateAll((all) => all.filter((one) => one.getBoundingClientRect().right > 320).map((one) => one.textContent));
      assert.deepEqual(over, [], address);
    }
  });
});
