import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { only } from '../src/core/records.ts';
import { someCar } from './help.ts';
import { connector } from './mcp-client.ts';
import { addCar, carIs, checkUp, CIVIC, comeBack, files, follow, give, goTo, hasFocus, heading, inChrome, lean, openCar, openTab, PHONE, plugIn, press, saved, says, sayWhich, SCREENS, SLOW, tabTo, TORRENT } from './in-chrome.ts';

/** Its address and its folder. */
const AT = '2008-pontiac-torrent';

inChrome('the page in Chrome', ({ scenario, serve }) => {
  scenario('add a car, check it and find it again later', async (visit) => {
    const page = await visit();
    await heading(page, 'Know what your car needs next');
    await follow(page, 'Add your first car');
    await heading(page, 'Add your first car');
    await press(page, 'Add this car');
    for (const missing of ['Pick the year.', 'Type the make.', 'Type the model.']) await page.getByRole('alert').getByText(missing).waitFor();

    await addCar(page, TORRENT);
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await page.getByText('Saved. You can unplug the adapter now.').waitFor();
    await page.reload();
    await carIs(page, TORRENT, '1 thing needs a look');
    await page.getByRole('link', { name: 'Engine runs lean' }).getByText('Check first:').waitFor();

    await follow(page, 'Add a car');
    await sayWhich(page, '2008 pontiac TORRENT');
    await press(page, 'Add this car');
    await page.getByRole('alert').getByText(`You already have this car: ${TORRENT}.`).waitFor();
    await page.getByLabel('Name (optional)').fill('Betsy');
    await press(page, 'Add this car');
    await carIs(page, `${TORRENT} Betsy`, 'Nothing logged yet');
    await page.getByRole('navigation').getByRole('link', { name: 'Betsy' }).waitFor();
  });

  scenario('cancel a check-up', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page, { car: lean, delay: 40 });
    await heading(page, `Checking the ${TORRENT}`);
    await press(page, 'Cancel');
    await heading(page, `Check the ${TORRENT}`);
    await openCar(page, TORRENT);
    await carIs(page, TORRENT, 'Nothing logged yet');
  });

  scenario('when the adapter can’t be reached', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page, { car: lean, failures: 2 });
    await heading(page, 'No connection to the adapter');
    await press(page, 'Copy the details');
    assert.match(await page.evaluate(() => window.standIns.copied), /Connection attempt failed[\s\S]*Chrome/);
    await press(page, 'Try again');
    await carIs(page, TORRENT, '1 thing needs a look');
  });

  scenario('a check-up that was started for the wrong car', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await follow(page, 'Add a car');
    await addCar(page, CIVIC);
    await checkUp(page, { car: someCar() });
    await heading(page, `Is this the ${CIVIC}?`);
    await page.getByText(`The car says its VIN ends in 1234. That is the ${TORRENT}.`).waitFor();
    await press(page, `Save to the ${TORRENT}`);
    await carIs(page, TORRENT, 'Nothing stands out');
    await openCar(page, CIVIC);
    await carIs(page, CIVIC, 'Nothing logged yet');
  });

  for (const [name, screen] of SCREENS) {
    scenario(`what needs a look is marked in the list and in the car, on ${name}`, async (visit) => {
      const page = await visit({ ...screen, picture: true });
      await addCar(page, TORRENT);
      await checkUp(page);
      const row = page.getByRole('link', { name: 'Engine runs lean' });
      await row.click();
      await heading(page, 'Engine runs lean');
      await page.getByRole('heading', { name: /^P0171 / }).waitFor();
      await press(page, 'Back');
      await heading(page, TORRENT);
      await hasFocus(row);

      await page.locator('.stage').getByRole('button', { name: 'Intake hose' }).click();
      await heading(page, 'Engine runs lean');
      await hasFocus(page.getByRole('heading', { level: 1 }));
      await page.keyboard.press('Escape');
      await heading(page, TORRENT);

      await page.locator('.column').getByRole('button', { name: 'Cooling', exact: true }).press('Enter');
      const radiator = page.locator('.column').getByRole('link', { name: 'Radiator', exact: true });
      await radiator.press('Enter');
      await heading(page, 'Radiator');
      await page.goBack();
      await heading(page, TORRENT);
      await hasFocus(radiator);

      const lit = page.locator('.stage').getByRole('button', { name: 'Radiator', exact: true });
      await lit.waitFor();
      await openTab(page, 'Check-ups');
      await lit.waitFor({ state: 'hidden' });
    });

    scenario(`the keyboard is enough, on ${name}`, async (visit) => {
      const page = await visit(screen);
      const use = async (role: 'link' | 'button', name: string | RegExp) => {
        await tabTo(page.locator('.column').getByRole(role, { name }));
        await page.keyboard.press('Enter');
      };
      await heading(page, 'Know what your car needs next');
      await use('link', 'Add your first car');
      await heading(page, 'Add your first car');
      // Typed digits only count together if they come quickly, which a busy computer can't promise.
      const year = page.getByLabel('Year');
      await tabTo(year);
      for (let presses = 0; presses < 40 && (await year.inputValue()) !== '2008'; presses++) await page.keyboard.press('ArrowDown');
      for (const [field, text] of [['Make', 'Pontiac'], ['Model', 'Torrent']] as const) {
        await tabTo(page.getByLabel(field));
        await page.keyboard.type(text);
      }
      await use('button', 'Add this car');
      await carIs(page, TORRENT, 'Nothing logged yet');
      await plugIn(page, { car: lean });
      await use('link', 'Run a check-up');
      await heading(page, `Check the ${TORRENT}`);
      await use('button', 'Choose the adapter');
      await carIs(page, TORRENT, '1 thing needs a look');
      await use('link', 'Engine runs lean');
      await heading(page, 'Engine runs lean');
      await page.keyboard.press('Escape');
      await heading(page, TORRENT);
      await hasFocus(page.getByRole('link', { name: 'Engine runs lean' }));
      await tabTo(page.getByRole('tab', { name: 'Overview' }));
      await page.keyboard.press('End');
      await hasFocus(page.getByRole('tab', { name: 'Check-ups' }));
      await page.getByRole('button', { name: 'Coolant temperature' }).waitFor();
    });
  }

  scenario('a browser that can’t draw the car', async (visit) => {
    const page = await visit({ picture: false });
    await addCar(page, TORRENT);
    await page.getByText('This browser can’t draw the 3D car.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Inside' }).count(), 0);
    await checkUp(page);
    await page.getByRole('link', { name: 'Engine runs lean' }).click();
    await heading(page, 'Engine runs lean');
  });

  scenario('a browser that can’t save', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('The disk is full.', 'QuotaExceededError');
      };
    });
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await page.getByRole('alert').getByText('This browser isn’t keeping what you log.').waitFor();
    await page.getByText('Check-up done. You can unplug the adapter now.').waitFor();
  });

  scenario('what couldn’t be saved waits until it can', async (visit) => {
    const page = await visit({ picture: false });
    await addCar(page, TORRENT);
    await saved(page);
    await page.evaluate(() => {
      const { put } = IDBObjectStore.prototype;
      window.addEventListener('space again', () => (IDBObjectStore.prototype.put = put));
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('The disk is full.', 'QuotaExceededError');
      };
    });
    await goTo(page, `#/car/${AT}/new/note`);
    await page.getByLabel('What do you want to remember?').fill('The spare key is in the garage');
    await press(page, 'Save note');
    const notice = page.getByRole('alert').getByText('This browser isn’t keeping what you log.');
    await notice.waitFor();
    await comeBack(page);
    assert.deepEqual(only(await saved(page), 'note'), []);
    await goTo(page, `#/car/${AT}/log`);
    const note = page.getByRole('listitem').filter({ hasText: 'The spare key is in the garage' });
    await note.waitFor();

    await page.evaluate(() => void window.dispatchEvent(new Event('space again')));
    await comeBack(page);
    await notice.waitFor({ state: 'detached' });
    await page.reload();
    await note.waitFor();
  });

  scenario('two tabs change the same things, and both changes stay', async (visit) => {
    const here = await visit({ picture: false });
    await addCar(here, TORRENT);
    await goTo(here, `#/car/${AT}/new/work`);
    await here.getByRole('button', { name: 'Oil and filter changed' }).click();
    await press(here, 'Save work');
    await says(here, 'Logged “Oil and filter changed”.');
    const key = only(await saved(here), 'work')[0]!.id.split('/')[1];

    // Here, two forms open in turn. Meanwhile the other tab changes the same entry and the same plan.
    const there = await here.context().newPage();
    await there.goto(here.url());
    // A click waits for the button to stand still, and that takes seconds in a tab in the background. Keys don't.
    const pressHere = (name: string) => here.getByRole('button', { name, exact: true }).press('Enter');
    await goTo(here, `#/car/${AT}/edit/${key}`);
    await here.getByLabel('Mileage').fill('116,900');
    await goTo(there, `#/car/${AT}/edit/${key}`);
    await there.getByLabel('Cost').fill('38.50');
    await press(there, 'Save changes');
    await says(there, 'Saved the changes.');
    await pressHere('Save changes');
    await says(here, 'Saved the changes.');
    const [work, ...others] = only(await saved(here), 'work');
    assert.deepEqual([work?.cost?.amount, Math.round(work?.odometer ?? 0), others], [38.5, 188132, []]);

    await goTo(here, `#/car/${AT}/setup`);
    await here.getByLabel('I don’t know the others').press('Space');
    await goTo(there, `#/car/${AT}/job/wipers`);
    await press(there, 'This car doesn’t need it');
    await says(there, 'out of the plan');
    await pressHere('Save the setup');
    await says(here, 'Saved the setup.');
    const { jobs = {} } = only(await saved(here), 'plan')[0]!;
    assert.deepEqual([jobs.wipers?.off, jobs.coolant?.unknown], [true, true]);
  });

  scenario('a page that stays open overnight knows that it is another day', async (visit) => {
    const page = await visit({ picture: false });
    await page.clock.setFixedTime('2026-12-26T21:00:00');
    await page.reload();
    await addCar(page, TORRENT);
    await page.clock.setFixedTime('2026-12-27T08:30:00');
    await comeBack(page);
    await goTo(page, `#/car/${AT}/new/fuel`);
    assert.equal(await page.getByLabel('When?').inputValue(), '2026-12-27');
  });

  scenario('silence doesn’t pass for good news', async (visit) => {
    const page = await visit();
    await addCar(page, CIVIC);
    await checkUp(page, { car: someCar(), unanswered: ['03', '07', '0A'] });
    await carIs(page, CIVIC, 'The car didn’t say if it has codes');
    await page.getByText('The car didn’t answer when asked for its stored, pending and permanent codes, so there may be some.').waitFor();
    assert.equal(await page.getByText('Nowhere right now').count(), 0);
  });

  scenario('look back at an older check-up', async (visit) => {
    const page = await visit();
    await page.clock.setSystemTime('2026-11-12T12:00:00');
    await addCar(page, TORRENT);
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await page.clock.setSystemTime('2026-12-20T12:00:00');
    await checkUp(page, { car: someCar() });
    await carIs(page, TORRENT, 'Nothing stands out');
    await openTab(page, 'Check-ups');
    await page.getByText('The car reported no trouble codes.').waitFor();
    await press(page, 'Older check-up');
    await page.getByRole('link', { name: 'Engine runs lean' }).click();
    await heading(page, 'Engine runs lean');
    await page.getByText('You’re looking at November 12.').waitFor();
    await follow(page, 'Go to the latest');
    // The sentence on top is about the car as it is now, no matter which check-up is open.
    await carIs(page, TORRENT, 'Nothing stands out');
    await page.getByText('The car reported no trouble codes.').waitFor();
  });

  scenario('several cars side by side', async (visit) => {
    const page = await visit({ picture: true });
    await addCar(page, TORRENT);
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await follow(page, 'Add a car');
    await addCar(page, CIVIC);
    await follow(page, 'Glovebox');
    await carIs(page, 'Your cars', '1 of 2 needs a look');
    await page.getByRole('link', { name: '2008 Pontiac Torrent Engine runs lean' }).waitFor();
    await page.locator('.stage').getByRole('button', { name: CIVIC }).click();
    await carIs(page, CIVIC, 'Nothing logged yet');
  });

  scenario('edit a car', async (visit) => {
    const page = await visit({ picture: true });
    await addCar(page, TORRENT);
    await page.getByRole('img', { name: `${TORRENT}, an SUV in 3D` }).waitFor();
    await follow(page, 'Edit this car');
    await heading(page, 'Edit this car');
    assert.deepEqual(await Promise.all(['Year', 'Make', 'Model', 'Name (optional)'].map((field) => page.getByLabel(field).inputValue())), ['2008', 'Pontiac', 'Torrent', '']);
    await page.getByText('Pickup', { exact: true }).click();
    await page.getByText('Diesel', { exact: true }).click();
    await page.getByRole('img', { name: `${TORRENT}, a pickup in 3D` }).waitFor();
    await press(page, 'Save changes');
    await says(page, 'Saved.');
    await saved(page);
    await page.reload();
    await page.getByRole('img', { name: `${TORRENT}, a pickup in 3D` }).waitFor();
    await follow(page, 'Edit this car');
    assert.ok(await page.getByRole('radio', { name: 'Diesel' }).isChecked());
    await page.getByLabel('Year').selectOption('2009');
    await press(page, 'Save changes');
    await carIs(page, '2009 Pontiac Torrent', 'Nothing logged yet');
  });

  scenario('a check-up can be deleted and brought back', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await openTab(page, 'Check-ups');
    await page.getByText('How this check-up was made').click();
    await press(page, 'Delete this check-up');
    await carIs(page, TORRENT, 'Nothing logged yet');
    await page.getByText('There is no check-up yet.').waitFor();
    await hasFocus(page.getByRole('tab', { name: 'Check-ups' }));
    await page.keyboard.press('Control+Z');
    await carIs(page, TORRENT, '1 thing needs a look');
    await saved(page);
    await page.reload();
    await carIs(page, TORRENT, '1 thing needs a look');
  });

  scenario('copy a report for Claude', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await press(page, 'Copy for Claude');
    await says(page, 'Copied. Paste it into a chat with Claude.');
    const report = await page.evaluate(() => window.standIns.copied);
    assert.match(report, /^This is my car.*\n\n# 2008 Pontiac Torrent\n[\s\S]*P0171 \(stored/);
    assert.doesNotMatch(report, /1234/);

    await page.evaluate(() => void (navigator.clipboard.writeText = () => Promise.reject(new Error('Not allowed.'))));
    await press(page, 'Copy for Claude');
    assert.equal(await page.getByLabel('This browser won’t copy by itself.').inputValue(), report);
  });

  scenario('take everything to another device', async (visit) => {
    const [here, there] = await Promise.all([visit(), visit()]);
    await addCar(here, TORRENT);
    await checkUp(here);
    await carIs(here, TORRENT, '1 thing needs a look');
    await follow(here, 'Your data');
    const [download] = await Promise.all([here.waitForEvent('download'), press(here, 'Save a copy')]);
    const copy = { name: download.suggestedFilename(), mimeType: 'application/json', buffer: await readFile(await download.path()) };
    assert.match(copy.name, /^glovebox-\d{4}-\d\d-\d\d\.json$/);
    assert.doesNotMatch(copy.buffer.toString(), new RegExp(lean.vin));

    await follow(there, 'Bring your cars');
    const picker = there.locator('input[type=file]');
    await picker.setInputFiles({ ...copy, buffer: Buffer.from('{"some":"file"}') });
    await says(there, 'This isn’t a copy made by Glovebox.');
    await picker.setInputFiles({ ...copy, name: 'glovebox.zip', buffer: Buffer.from('PK\x03\x04 and then it ends') });
    await there.getByRole('alert').filter({ hasText: 'Save a new copy where your cars are, then add that one.' }).waitFor();
    await picker.setInputFiles(copy);
    await says(there, 'Added 1 car, 1 check-up.');
    await picker.setInputFiles(copy);
    await says(there, 'Everything in this file is already here.');
    await openCar(there, TORRENT);
    await carIs(there, TORRENT, '1 thing needs a look');
  });

  scenario('rename and delete a car', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await follow(page, 'Your data');
    await follow(page, `Edit the ${TORRENT}`);
    await page.getByLabel('Name (optional)').fill('The old Pontiac');
    await press(page, 'Save changes');
    const plate = page.getByRole('navigation').getByRole('link', { name: 'The old Pontiac' });
    await plate.waitFor();
    await press(page, 'Delete The old Pontiac');
    await plate.waitFor({ state: 'detached' });
    await press(page, 'Undo');
    await plate.click();
    await carIs(page, `${TORRENT} The old Pontiac`, '1 thing needs a look');
  });

  scenario('Claude reads the folder and leaves a note there', async (visit, cleanUp) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    await follow(page, 'Your data');
    await press(page, 'Choose a folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
    for (const [system, file] of [['Mac', 'mac'], ['Linux', 'linux'], ['Windows', 'windows.exe']] as const) {
      await press(page, system);
      assert.match((await page.getByRole('link', { name: 'Download the connector' }).getAttribute('href')) ?? '', new RegExp(`/glovebox/releases/latest/download/glovebox-mcp-${file}$`));
      await page.getByText(`"--" "$PWD/glovebox-mcp-${file}"`).waitFor({ state: 'attached' });
    }

    const disk = await mkdtemp(join(tmpdir(), 'glovebox-folder-'));
    cleanUp(() => rm(disk, { recursive: true, force: true }));
    for (const [path, text] of Object.entries(await files(page))) {
      assert.doesNotMatch(text, new RegExp(lean.vin));
      await mkdir(dirname(join(disk, path)), { recursive: true });
      await writeFile(join(disk, path), text);
    }
    // Next to the cars, it finds them without being told.
    const program = join(disk, 'glovebox-mcp.exe');
    await copyFile(connector(), program);
    const claude = new Client({ name: 'glovebox-test', version: '1.0.0' });
    cleanUp(() => claude.close());
    await claude.connect(new StdioClientTransport({ command: program, args: [] }));
    assert.match(JSON.stringify(await claude.callTool({ name: 'list_cars' })), /2008 Pontiac Torrent: 1 check-up, latest .*: 1 stored code, warning light on/);
    await claude.callTool({ name: 'add_note', arguments: { car: 'torrent', text: 'Check the intake hose first.' } });

    const path = `2008-pontiac-torrent/${(await readdir(join(disk, '2008-pontiac-torrent'))).find((name) => name.endsWith('-note.json'))}`;
    await page.evaluate(([path, text]) => window.standIns.write(path, text), [path, await readFile(join(disk, path), 'utf8')] as const);
    await openCar(page, TORRENT);
    await openTab(page, 'Log');
    await comeBack(page);
    const note = page.getByRole('listitem').filter({ hasText: 'Check the intake hose first.' }).filter({ hasText: 'by Claude' });
    await note.getByRole('link').click();
    await press(page, 'Delete it');
    await note.waitFor({ state: 'detached' });
    await comeBack(page);
    await assert.rejects(note.waitFor({ timeout: 300 }));
    assert.ok(!(path in (await files(page))));

    await press(page, 'Undo');
    await note.waitFor();
    await saved(page);
    await comeBack(page);
    await page.waitForFunction(async (path) => path in (await window.standIns.files()), path);
    // Claude deletes it. A file that can’t be read right now is something else.
    await page.evaluate((path) => window.standIns.remove(path), path);
    const checked = Object.keys(await files(page)).find((name) => name.endsWith('-check-up.json'));
    const whole = (await files(page))[checked!]!;
    await page.evaluate(([path, text]) => window.standIns.write(path, text), [checked!, whole.slice(0, 40)] as const);
    await comeBack(page);
    await note.waitFor({ state: 'detached' });
    await page.waitForFunction(async ([path, text]) => (await window.standIns.files())[path] === text, [checked!, whole] as const);
    await carIs(page, TORRENT, '1 thing needs a look');
  });

  scenario('a file that a newer Glovebox wrote is named and left alone', async (visit) => {
    const page = await visit({ picture: false });
    await addCar(page, TORRENT);
    await follow(page, 'Your data');
    await press(page, 'Choose a folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
    const path = `${AT}/plan.json`;
    const turnOff = async (job: string) => {
      await goTo(page, `#/car/${AT}/job/${job}`);
      await press(page, 'This car doesn’t need it');
      await says(page, 'out of the plan');
      await saved(page);
    };
    await turnOff('wipers');
    await page.waitForFunction(async (path) => path in (await window.standIns.files()), path);

    // It knows a use of the car that this one has never heard of.
    const newer = JSON.stringify({ ...JSON.parse((await files(page))[path]!), use: 'towing', at: '2026-12-30T12:00:00.000Z' });
    await page.evaluate(([path, text]) => window.standIns.write(path, text), [path, newer] as const);
    await comeBack(page);
    await page.getByRole('alert').getByText(`Glovebox can’t read the file “${path}”, so it leaves it alone.`).waitFor();
    await turnOff('coolant');
    await comeBack(page);
    assert.equal((await files(page))[path], newer);
    await follow(page, 'Go to your data');
    await page.locator('.path').getByText(path).waitFor();
    assert.equal(await page.getByRole('alert').count(), 0, 'told once on this page');

    const { use: _, ...known } = JSON.parse(newer);
    await page.evaluate(([path, text]) => window.standIns.write(path, text), [path, JSON.stringify(known)] as const);
    await comeBack(page);
    await page.locator('.path').getByText(path).waitFor({ state: 'detached' });
    assert.deepEqual(Object.keys(JSON.parse((await files(page))[path]!).jobs).sort(), ['coolant', 'wipers']);
  });

  scenario('a folder the browser has locked', async (visit) => {
    const page = await visit();
    await addCar(page, TORRENT);
    await follow(page, 'Your data');
    await press(page, 'Choose a folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();

    await page.evaluate(() => localStorage.setItem('locked', 'yes'));
    await openCar(page, TORRENT);
    await page.reload();
    await page.getByText('What you log doesn’t reach the folder “Cars” right now.').waitFor();
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    assert.deepEqual(Object.keys(await files(page)), ['2008-pontiac-torrent/car.json']);

    await follow(page, 'Reconnect it');
    await press(page, 'Reconnect the folder');
    await page.getByText('Everything is saved to the folder “Cars” too.').waitFor();
    assert.equal(Object.keys(await files(page)).length, 2);
    await press(page, 'Stop using this folder');
    await page.getByRole('button', { name: 'Choose a folder' }).waitFor();
    assert.equal(Object.keys(await files(page)).length, 2);
  });

  for (const [name, screen] of SCREENS) {
    scenario(`units are remembered, and switching them doesn’t move the page, on ${name}`, async (visit) => {
      const page = await visit(screen);
      await addCar(page, TORRENT);
      await checkUp(page);
      await carIs(page, TORRENT, '1 thing needs a look');
      await openTab(page, 'Check-ups');
      const coolant = page.getByRole('button', { name: 'Coolant temperature' });
      await coolant.getByText('194 °F').waitFor();
      // Words scroll in the column, and on a phone the whole page does.
      const scrolled = () => page.evaluate(() => scrollY + document.querySelector('.column')!.scrollTop);
      await page.evaluate(() => [document.scrollingElement!, document.querySelector('.column')!].forEach((part) => part.scrollTo(0, 150)));
      const metric = page.getByRole('button', { name: 'Metric', exact: true });
      await metric.scrollIntoViewIfNeeded();
      const place = await scrolled();
      assert.ok(place > 0);
      await metric.click();
      await coolant.getByText('90 °C').waitFor();
      assert.equal(await scrolled(), place);
      await page.reload();
      await coolant.getByText('90 °C').waitFor();
    });
  }

  scenario('try it with pretend cars, and with everything in motion', async (visit) => {
    // The smaller the picture, the less there is to draw.
    const page = await visit({ ...PHONE, reducedMotion: 'no-preference', picture: true });
    // The pretend adapter takes its time, so there is something to watch. A test doesn't have to.
    await page.evaluate(() => {
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((run: () => void, time = 0) => wait(run, time < 100 ? 0 : time)) as typeof setTimeout;
    });
    await follow(page, 'Try a pretend car');
    await carIs(page, 'Your cars', '1 of 2 needs a look');
    await openCar(page, TORRENT);
    await carIs(page, TORRENT, '2 things need a look');
    await openCar(page, CIVIC);
    await carIs(page, CIVIC, 'Nothing stands out');
    await follow(page, 'Run a check-up');
    await press(page, 'Start the check-up');
    // Every answer from the adapter waits for the next frame, and there are more than a hundred.
    await page.getByText('Check-up done.').waitFor({ timeout: 60_000 * SLOW });
    await openTab(page, 'Check-ups');
    // Three came with the car.
    const older = page.getByRole('button', { name: 'Older check-up' });
    for (let turn = 0; turn < 3; turn += 1) await older.click();
    await older.and(page.locator('[aria-disabled=true]')).waitFor();
    await follow(page, 'Use your own car');
    await heading(page, 'Know what your car needs next');
  });

  scenario('nothing is wider than the smallest phone', async (visit) => {
    const page = await visit({ ...PHONE, viewport: { width: 320, height: 640 } });
    const inside = ['care', 'parts', 'log', 'readings', 'check-up', 'looks', 'setup', 'new', 'new/work', 'new/fuel', 'new/noticed', 'job/oil', 'part/tires', 'symptom/brake-squeal'];
    for (const address of ['#/', '#/add', '#/data', '#/papers', '#/demo', '#/demo/papers', `#/demo/car/${AT}`, ...inside.map((one) => `#/demo/car/${AT}/${one}`)]) {
      await goTo(page, address);
      await page.getByRole('heading').first().waitFor();
      const [width, widest] = await page.evaluate(() => {
        const wide = [...document.querySelectorAll('main *')].find((one) => one.checkVisibility() && one.getBoundingClientRect().right > 320.5);
        return [document.documentElement.scrollWidth, wide?.outerHTML.slice(0, 200)] as const;
      });
      assert.equal(width, 320, `${address}: ${widest}`);
    }
  });

  scenario('a phone’s page scrolls away behind the car, with all its buttons', async (visit) => {
    const page = await visit(PHONE);
    for (const [address, button] of [[`#/demo/car/${AT}`, '.not-now'], [`#/demo/car/${AT}/parts`, '.remove']] as const) {
      await goTo(page, address);
      const one = page.locator(button).filter({ visible: true }).first();
      await one.waitFor();
      const isBehind = await one.evaluate((button) => {
        scrollBy({ top: button.getBoundingClientRect().top - 180, behavior: 'instant' });
        const { left, top, width, height } = button.getBoundingClientRect();
        return document.elementFromPoint(left + width / 2, top + height / 2)?.closest('.bay') !== null;
      });
      assert.ok(isBehind, `${address}: ${button} lies on the car`);
    }
  });

  scenario('a browser without Bluetooth says where to go', async (visit) => {
    for (const [userAgent, advice] of [
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Open this page in Chrome or Edge'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 'Bluefy'],
    ] as const) {
      const page = await visit({ userAgent });
      await page.evaluate(() => void Reflect.deleteProperty(Navigator.prototype, 'bluetooth'));
      await addCar(page, TORRENT);
      await follow(page, 'Run a check-up');
      await page.getByRole('heading', { name: 'This browser can’t use Bluetooth' }).waitFor();
      await page.getByText(advice).waitFor();
    }
  });

  scenario(
    'a page from before an update can still read a photo',
    async (visit) => {
      const page = await visit({ serviceWorkers: 'block' });
      await addCar(page, TORRENT);
      await goTo(page, '#/papers');
      // The server only has the files of the new version, and only a new page asks for those.
      const reader = /recognize-worker/;
      await page.route(reader, (route) => route.fulfill({ status: 404 }));
      await give(page, 'quick-lube-torrent.jpg');
      await page.getByRole('heading', { name: 'Glovebox couldn’t load the part that reads photos' }).waitFor();
      page.once('framenavigated', () => void page.unroute(reader));
      await press(page, 'Try again');
      await says(page, 'Filed: Oil and filter changed');
    },
    /status of 404/,
  );

  scenario('whatever part of the page can’t be loaded, it says so and goes on once it can', async (visit) => {
    const page = await visit({ serviceWorkers: 'block' });
    const reload = async (hash: string, part: string) => {
      await page.route(`**/${part}-*.wasm`, (route) => route.abort());
      await goTo(page, hash);
      await page.reload();
    };
    await reload('#/', 'core');
    await page.getByRole('alert').getByText('Glovebox couldn’t load. Check your connection. It keeps trying by itself.').waitFor();
    await page.unroute('**/core-*.wasm');
    await press(page, 'Try again');
    await heading(page, 'Know what your car needs next');

    await reload('#/demo', 'more');
    await says(page, 'Glovebox couldn’t load everything. Check your connection. It keeps trying by itself.');
    await page.unroute('**/more-*.wasm');
    await carIs(page, 'Your cars', '1 of 2 needs a look');

    await goTo(page, '#/');
    await addCar(page, TORRENT);
    const copy = JSON.stringify({ glovebox: 1, records: await saved(page) });
    await reload('#/papers', 'files');
    await page.locator('input[type=file]').first().setInputFiles({ name: 'glovebox.json', mimeType: 'application/json', buffer: Buffer.from(copy) });
    await page.locator('.ask').getByRole('heading', { name: 'Glovebox couldn’t load the part that reads' }).waitFor();
    await page.unroute('**/files-*.wasm');
    await press(page, 'Try again');
    await says(page, 'Everything in this file is already here.');
    assert.deepEqual((await saved(page)).map(({ kind }) => kind), ['car']);
  }, /ERR_FAILED|Failed to fetch/);

  scenario('opens without reception', async (visit) => {
    const own = await serve();
    const page = await visit({ from: own, picture: true });
    await addCar(page, TORRENT);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const keptCars = async () => {
        const found = await Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).map(({ url }) => url)));
        return found.flat().filter((url) => /\/cars\/.*suv/.test(url)).length;
      };
      // Its body and what is inside of it.
      while (!navigator.serviceWorker.controller || (await keptCars()) < 2) await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await own.close();
    await page.reload();
    await carIs(page, TORRENT, 'Nothing logged yet');
    await checkUp(page);
    await carIs(page, TORRENT, '1 thing needs a look');
    // The mark can only stand where it belongs if the car itself has come from the copy.
    await page.locator('.stage').getByRole('button', { name: 'Intake hose' }).waitFor();
    assert.ok(await page.evaluate(() => document.fonts.ready.then(() => ['16px Barlow', '600 16px "Barlow Condensed"'].every((font) => document.fonts.check(font, 'Glovebox')))));
  });
});
