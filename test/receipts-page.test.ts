import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { packCopy } from '../src/core/copy.ts';
import { addDays, dayOf, formatOn } from '../src/core/days.ts';
import { only, type GloveboxRecord } from '../src/core/records.ts';
import { unzip } from '../src/core/zip.ts';
import { addCar, carIs, CIVIC, follow, give, goTo, hasFocus, heading, inChrome, isDrawn, isInSight, openCar, openFirst, PHONE, press, saved, says, soon, tabTo, TORRENT, type Visit } from './in-chrome.ts';
import { entry, torrent } from './log.ts';
import { inTwo, paperOf } from './papers-help.ts';

/** The pages for receipts: every way to get one in, every question about one, and what its owner can do with it after that. */

const today = dayOf(new Date());
const lastWeek = addDays(today, -7);
const longAgo = addDays(today, -60);

interface Told {
  shop?: string;
  title?: string;
  /** '2026-12-21' */
  on?: string;
  /** With what else stands in its line. */
  car?: string;
  lines?: [what: string, price: number][];
  total?: string;
}

/** The text of a receipt. Without `on` it doesn’t say which day it was. */
function receipt({ shop = 'EARL’S GARAGE', title = 'Invoice 3318', on, car = TORRENT, lines = [['Replace front brake pads', 189]], total = 'TOTAL' }: Told = {}): string {
  const row = (left: string, right: string) => left.padEnd(48) + right;
  return [
    shop, '88 Depot Street, Benson, AZ 85602', '(520) 555-0177', '',
    row(title, on ? `Date ${on.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1')}` : ''), car, '',
    ...lines.map(([what, price]) => row(what, price.toFixed(2))), '',
    row(total, `$${lines.reduce((sum, [, price]) => sum + price, 0).toFixed(2)}`),
  ].join('\n');
}

const LABOR: Told = { lines: [['Labor', 189]] };
const LETTER = 'Dear neighbor,\n\nour street party is on Saturday. Bring a chair and something to eat.\n\nYours,\nMartha\n';
/** As a photo of a wet receipt in the dark. */
const BLURRED = receipt({ on: '2026-12-08' }).replace(/\S+(?: \S+)*/g, '¿$&');
const SONG = Uint8Array.of(0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0x64);
const PUMP = `CACTUS FUEL STOP\n901 Speedway, Tucson, AZ 85719\n\nDate 12/04/2026  10:42\nPump 4   Regular unleaded\nGallons   ¿12.031\nFUEL TOTAL                    $42.10`;

/** A button to press, or a field and what to type there. */
type Step = string | readonly [field: string, text: string];

type Answer = [steps: Step[], says: string];

interface Asked {
  about: string;
  cars?: string[];
  /** What is hard to read on it has a ¿ in front. */
  text: string;
  question: string;
  /** Undo brings the question back after each of them. */
  answers: Answer[];
  /** What it is told in the end. Otherwise the first of the answers. */
  last?: Answer;
}

const KEEP: Answer = [['Just keep it'], 'It’s kept, and nothing went into the log.'];
const LEAVE: Answer = [['Leave it out'], '“receipt.txt” is left out.'];

const QUESTIONS: Asked[] = [
  {
    about: 'the car',
    cars: [TORRENT, CIVIC],
    text: receipt({ car: '', on: lastWeek }),
    question: 'Which car is the receipt from Earl’s Garage for?',
    answers: [LEAVE],
    last: [['The Civic Hybrid'], 'Filed for the Civic Hybrid: Front brake pads replaced.'],
  },
  {
    about: 'a car that isn’t there yet',
    text: receipt({ car: CIVIC, on: lastWeek, lines: [['Rotate tires', 25]] }),
    question: 'The receipt from Earl’s Garage is for a 2026 Honda Civic Hybrid, which isn’t in your Glovebox yet.',
    answers: [LEAVE, [['Add the Civic Hybrid'], 'Added the 2026 Honda Civic Hybrid. Filed for the Civic Hybrid: Tires rotated.']],
    last: [['It’s for the Torrent'], 'Filed: Tires rotated.'],
  },
  {
    about: 'the day',
    text: receipt(),
    question: 'Which day was it?',
    answers: [[['Today'], `Filed: Front brake pads replaced. ${formatOn(today)}, $189.`], [['Another day', ['Day', lastWeek], 'Save'], `Filed: Front brake pads replaced. ${formatOn(lastWeek)}, $189.`], KEEP],
  },
  {
    about: 'a day that is hard to read',
    text: receipt().replace(TORRENT, `${TORRENT}\n¿12/08/2026     ¿12/03/2026`),
    question: 'Which day was it?',
    answers: [[['Dec 8, 2026'], 'Filed: Front brake pads replaced. Dec 8, 2026, $189.'], [['Dec 3, 2026'], 'Filed: Front brake pads replaced. Dec 3, 2026, $189.'], KEEP],
  },
  {
    about: 'the work',
    text: receipt({ ...LABOR, on: lastWeek }),
    question: 'What was done?',
    answers: [
      [['Choose the work', ['Find the job', 'brake fluid'], 'Brake fluid', 'Save'], `Filed: Brake fluid changed. ${formatOn(lastWeek)}, $189.`],
      [['Choose the work', ['Find the job', 'Fixed a rattle'], '“Fixed a rattle”', 'Save'], `Filed: Fixed a rattle. ${formatOn(lastWeek)}, $189.`],
      KEEP,
    ],
  },
  {
    about: 'work that is hard to read',
    text: receipt({ on: '2026-12-08', lines: [['¿Replace front brake pads', 189], ['¿Rotate tires', 25]] }),
    question: 'What was done?',
    answers: [[['Front brake pads replaced'], 'Filed: Front brake pads replaced.'], [['Something else', ['Find the job', 'brake fluid'], 'Brake fluid', 'Save'], 'Filed: Brake fluid changed.'], KEEP],
  },
  {
    about: 'parts',
    text: receipt({ shop: 'PARTS BARN', title: 'Receipt 40417', on: lastWeek, car: '', lines: [['Mobil 1 5W-30, 5 qt 383921', 29.99], ['FRAM Oil Filter PH3614', 6.49]] }),
    question: 'Are the parts in the car?',
    answers: [[['Yes'], 'Filed: Oil and filter changed.'], [['Not yet'], 'Filed: '], KEEP],
  },
  {
    about: 'what parts are for',
    text: receipt({ shop: 'PARTS BARN AUTO PARTS', title: 'Receipt 40418', on: lastWeek, car: '', lines: [['961-007 Dorman retainer clip', 4.99], ['85649 Dorman hood bumper', 6.49]] }),
    question: 'What are the parts for?',
    answers: [
      [['Choose the work', ['Find the job', 'Hood closes again'], '“Hood closes again”', 'They’re in the car'], 'Filed: Hood closes again.'],
      [['Choose the work', ['Find the job', 'Hood closes again'], '“Hood closes again”', 'Not in the car yet'], 'Filed: '],
      KEEP,
    ],
  },
  {
    about: 'an estimate',
    text: receipt({ title: 'ESTIMATE 12874', on: lastWeek, total: 'ESTIMATED TOTAL' }),
    question: 'Was this work done?',
    answers: [[['Yes', formatOn(lastWeek)], `Filed: Front brake pads replaced. ${formatOn(lastWeek)}.`], [['Not yet'], 'Filed: '], KEEP],
  },
];

interface Unsure {
  about: string;
  text: string;
  /** What was in the log before. */
  before?: GloveboxRecord[];
  question: string;
  /** Undo brings the question back after each of them. */
  answers: [button: string, says: string][];
}

/** What a receipt that is in the log still asks on its own page. */
const UNSURE: Unsure[] = [
  {
    about: 'a mileage that wasn’t clear',
    text: receipt({ on: lastWeek, car: `${TORRENT}     Mileage     ¿151,204` }),
    question: 'The mileage is left out: 151,204 mi wasn’t clear.',
    answers: [['Leave it out', 'Left out.'], ['Use it', 'Saved with 151,204 mi.']],
  },
  {
    about: 'a cost that wasn’t clear',
    text: receipt({ on: lastWeek }).replace('$', '¿$'),
    question: 'The cost is left out: $189 wasn’t clear.',
    answers: [['Leave it out', 'Left out.'], ['Use it', 'Saved with $189.']],
  },
  {
    about: 'both of them',
    text: receipt({ on: lastWeek, car: `${TORRENT}     Mileage     ¿151,204` }).replace('$', '¿$'),
    question: 'The mileage is left out: 151,204 mi wasn’t clear.',
    answers: [['Leave them out', 'Left out.'], ['Use both', 'Saved with 151,204 mi and $189.']],
  },
  {
    about: 'what the work has fixed',
    text: receipt({ on: lastWeek }),
    before: [entry(torrent, 'noticed', longAgo, { symptom: 'brake-squeal' })],
    question: 'Did this fix “Squeals when braking”?',
    answers: [['Yes, it’s fixed', '“Squeals when braking” is fixed.']],
  },
];

inChrome('the pages for receipts in Chrome', ({ scenario }) => {
  scenario('a receipt that is dropped on the page of a car and names none is for that one', async (visit, cleanUp) => {
    const page = await garage(visit, [TORRENT, CIVIC]);
    const folder = await onDisk(cleanUp, { 'receipt.txt': receipt({ car: '', on: lastWeek }), 'song.mp3': SONG });
    await openCar(page, CIVIC);
    await carIs(page, CIVIC, 'Nothing logged yet');
    await drop(page, join(folder, 'receipt.txt'));
    await says(page, 'Filed for the Civic Hybrid: Front brake pads replaced.');
    await drop(page, join(folder, 'song.mp3'));
    await says(page, 'Glovebox can’t open “song.mp3”. It reads photos, PDFs, spreadsheets, e-mails and texts.');
    await follow(page, 'Look');
    await press(page, 'Leave it out');
    await says(page, '“song.mp3” is left out.');
    await page.getByRole('heading', { name: 'Filed' }).waitFor();
  });

  scenario('of a folder that is dropped only what looks like a receipt is read', async (visit, cleanUp) => {
    const page = await garage(visit);
    const folder = await onDisk(cleanUp, {
      'Car/2025/brakes.txt': receipt({ on: longAgo, title: 'Invoice 3207' }),
      'Car/2026/tires.txt': receipt({ on: lastWeek, lines: [['Rotate tires', 25]] }),
      'Car/2026/.tires.txt': receipt({ on: lastWeek, title: 'Invoice 1', lines: [['Replace battery', 25]] }),
      'Car/__MACOSX/2026/tires.txt': receipt({ on: lastWeek, title: 'Invoice 2', lines: [['Replace battery', 25]] }),
      'Car/song.mp3': SONG,
      'Music/song.mp3': SONG,
    });
    await drop(page, join(folder, 'Car'));
    await says(page, 'Filed 2 receipts.');
    assert.equal(await page.locator('.paper-row').count(), 2);
    await drop(page, join(folder, 'Music'));
    await says(page, 'There was nothing in it that Glovebox can read.');
  });

  scenario('the folder of another Glovebox that is dropped brings its cars and their originals', async (visit, cleanUp) => {
    const [there, page] = await Promise.all([visit({ picture: 'receipts' }), visit({ picture: 'receipts' })]);
    await goTo(there, '#/papers');
    await give(there, 'dealer-civic.pdf');
    await says(there, 'Filed: Oil and filter changed');
    await goTo(there, '#/data');
    const [copy] = await Promise.all([there.waitForEvent('download'), press(there, 'Save a copy')]);
    const inside = await unzip(new Uint8Array(await readFile(await copy.path())));
    const folder = await onDisk(cleanUp, Object.fromEntries([...inside].map(([path, content]) => [`Glovebox/${path}`, content])));
    await drop(page, join(folder, 'Glovebox'));
    await says(page, 'Added 1 car, 1 log entry, 1 receipt.');
    assert.deepEqual(await saved(page), await saved(there));
    await goTo(page, '#/papers');
    await openFirst(page);
    await isDrawn(page);
  });

  scenario('a picture that is pasted is read, and a field keeps what is pasted into it', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    const photo = [...(await readFile(join('test', 'papers', 'quick-lube-torrent.jpg')))];
    await goTo(page, '#/car/2008-pontiac-torrent/new/note');
    await heading(page, 'Write a note');
    // Some programs copy a picture of the words along with them.
    assert.equal(await paste(page.getByLabel('What do you want to remember?'), photo, 'Party on Saturday'), 'left to the field');
    assert.equal(await paste(page.locator('body'), photo), 'taken');
    await says(page, 'Filed: Oil and filter changed');
    assert.equal(only(await saved(page), 'paper').length, 1);
  });

  scenario('the pretend receipt shows how it goes, and nothing of it stays', async (visit) => {
    const page = await visit({ picture: true });
    await goTo(page, '#/demo/papers');
    await page.getByRole('button', { name: 'Read this one' }).click();
    await says(page, 'Filed for the Torrent: ');
    await press(page, 'Undo');
    await says(page, 'Taken back. The receipt is still here.');
    await press(page, 'Put it into the log');
    await says(page, 'Filed for the Torrent: ');
    await openFirst(page);
    await page.getByRole('heading', { name: 'In the log' }).waitFor();
    await isDrawn(page);
    assert.deepEqual(await saved(page), []);
    await page.reload();
    await goTo(page, '#/demo/papers');
    await page.getByRole('button', { name: 'Read this one' }).waitFor();
    assert.equal(await page.locator('.paper-row', { hasText: 'Corner Garage' }).count(), 0);
  });

  for (const { about, cars = [TORRENT], text, question, answers, last = answers[0]! } of QUESTIONS) {
    scenario(`the question about ${about} takes every answer, and Undo asks it again`, async (visit) => {
      const isThere = text.includes('¿');
      const page = await (isThere ? seeded(visit, text) : garage(visit, cars));
      if (!isThere) await choose(page, ['receipt.txt', text]);
      const ask = page.locator('.ask');
      const asked = ask.getByRole('heading', { name: question });
      await asked.waitFor();
      const before = await saved(page);
      for (const [steps, said] of answers) {
        await answer(ask, steps);
        await says(page, said);
        await ask.waitFor({ state: 'detached' });
        await press(page, 'Undo');
        await asked.waitFor();
        await soon(async () => assert.deepEqual(told(await saved(page)), told(before)));
      }
      await page.reload();
      await asked.waitFor();
      await answer(ask, last[0]);
      await says(page, last[1]);
      await saved(page);
      await page.reload();
      await heading(page, 'Receipts');
      await page.locator('.paper-row').waitFor();
      assert.equal(await ask.count(), 0);
    });
  }

  scenario('a receipt that leaves two things open asks one after the other, and half an answer changes nothing', async (visit) => {
    const page = await garage(visit, [TORRENT], PHONE);
    await choose(page, ['receipt.txt', receipt(LABOR)]);
    const ask = page.locator('.ask');
    const [day, work] = ['Which day was it?', 'What was done?'].map((name) => ask.getByRole('heading', { name })) as [Locator, Locator];
    await day.waitFor();
    const before = await saved(page);
    await press(page, 'Another day');
    await hasFocus(ask.getByLabel('Day'));
    await press(page, 'Cancel');
    await hasFocus(day);
    await press(page, 'Today');
    await hasFocus(work);
    // On a phone, the message about the receipt would lie on top of the next answers.
    assert.ok(await isInSight(ask.getByRole('button', { name: 'Choose the work' })));
    await press(page, 'Back');
    await hasFocus(day);
    assert.deepEqual(await saved(page), before);
    await answer(ask, ['Today', 'Choose the work', ['Find the job', 'brake fluid'], 'Brake fluid', 'Save']);
    await says(page, `Filed: Brake fluid changed. ${formatOn(today)}, $189.`);
    await press(page, 'Undo');
    await day.waitFor();
    await soon(async () => assert.deepEqual(told(await saved(page)), told(before)));
  });

  scenario('a photo that is hard to read can be answered by hand or taken again', async (visit) => {
    const page = await seeded(visit, BLURRED, { picture: 'receipts' });
    const ask = page.locator('.ask');
    const blurred = ask.getByRole('heading', { name: 'This is hard to read. Another photo may help.' });
    await blurred.waitFor();
    await press(page, 'Answer it yourself');
    await hasFocus(ask.getByRole('heading', { name: 'Which day was it?' }));
    await press(page, 'Back');
    await hasFocus(blurred);
    await pick(page, 'Choose another photo', await photoOf(page, 'sharp.jpg', receipt({ on: lastWeek })));
    await says(page, `Filed: Front brake pads replaced. ${formatOn(lastWeek)}, $189.`);
    await ask.waitFor({ state: 'detached' });
    const [paper, ...others] = only(await saved(page), 'paper');
    assert.deepEqual([paper?.name, others], ['sharp.jpg', []]);
    assert.deepEqual(only(await saved(page), 'work').map(({ papers }) => papers), [[paper?.id]]);
    await openFirst(page);
    await isDrawn(page);
  });

  scenario('a better photo takes the place of the old one, and Undo brings that back', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    const [old, better] = await Promise.all([24, 30].map((size) => photoOf(page, `${size}.jpg`, receipt({ on: lastWeek }), size)));
    const original = async () => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save it' }).click()]);
      return [download.suggestedFilename(), hashOf(await readFile(await download.path()))];
    };
    await pick(page, 'Choose files', old!);
    await says(page, 'Filed: Front brake pads replaced.');
    const before = await saved(page);
    await openFirst(page);
    const first = await original();
    await pick(page, 'Choose another photo', better!);
    await says(page, 'Filed: Front brake pads replaced.');
    assert.equal(only(await saved(page), 'work').length, 1);
    await openFirst(page);
    await isDrawn(page);
    const [name, hash] = await original();
    assert.equal(name, '30.jpg');
    assert.notEqual(hash, first[1]);
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(told(await saved(page)), told(before)));
    await openFirst(page);
    await isDrawn(page);
    assert.deepEqual(await original(), first);
  });

  scenario('the photos of one invoice lie together until its owner separates them, and Undo puts them together again', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    const texts = inTwo({ shop: 'lopez', on: lastWeek, number: '40811', car: TORRENT, lines: [['Replace front brake pads', 189], ['Rotate tires', 25], ['Replace battery', 164], ['Coolant flush', 96]] });
    await pick(page, 'Choose files', ...(await Promise.all(texts.map((text, index) => photoOf(page, `page-${index + 1}.jpg`, text)))));
    await says(page, 'Filed: ');
    await follow(page, 'Look');
    await page.getByRole('heading', { name: 'The 2 originals' }).waitFor();
    await page.getByText('Page 1 of 2').waitFor();
    await isDrawn(page);
    await press(page, 'Next page');
    await page.getByText('Page 2 of 2').waitFor();
    await isDrawn(page);
    const before = await saved(page);
    await press(page, 'Separate the photos');
    // The second page says neither when nor for which car it was.
    await says(page, 'Filed 1 receipt. 1 needs you.');
    await page.getByRole('heading', { name: 'The original', exact: true }).waitFor();
    assert.deepEqual(only(await saved(page), 'paper').map((paper) => paper.with), [undefined, undefined]);
    await press(page, 'Undo');
    await page.getByRole('heading', { name: 'The 2 originals' }).waitFor();
    await soon(async () => assert.deepEqual(told(await saved(page)), told(before)));
  });

  scenario('the enlarged receipt closes with Escape and gives the keyboard back', async (visit) => {
    const page = await visit({ picture: true });
    await goTo(page, '#/papers');
    await give(page, 'dealer-civic.pdf');
    await says(page, 'Filed: Oil and filter changed');
    await openFirst(page);
    await isDrawn(page);
    const address = page.url();
    const sheet = page.getByRole('button', { name: 'Enlarge: Receipt for the Civic Hybrid' });
    await sheet.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'The receipt, enlarged' });
    await hasFocus(dialog.getByRole('button', { name: 'Close' }));
    await dialog.locator('[data-state=drawn]').waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await hasFocus(sheet);
    assert.equal(page.url(), address);

    const line = page.locator('.read-lines').getByRole('button', { name: /^Day/ });
    await line.press('Enter');
    const print = page.locator('.print', { has: page.getByRole('img', { name: 'Jun 18, 2026, on the receipt' }) });
    await print.locator('[data-state=drawn]').waitFor();
    assert.equal(await line.getAttribute('aria-pressed'), 'true');
    await line.press('Enter');
    await print.waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await heading(page, 'Receipts');
  });

  scenario('a receipt gets into the log with nothing but the keyboard', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    const enter = async (button: Locator) => {
      await tabTo(button);
      await page.keyboard.press('Enter');
    };
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), enter(page.getByRole('button', { name: 'Choose files' }))]);
    await chooser.setFiles(textOf('receipt.txt', receipt(LABOR)));
    const ask = page.locator('.ask');
    await ask.getByRole('heading', { name: 'Which day was it?' }).waitFor();
    await enter(ask.getByRole('button', { name: 'Another day' }));
    await hasFocus(ask.getByLabel('Day'));
    await page.keyboard.type(lastWeek.replace(/(\d+)-(\d+)-(\d+)/, '$2$3$1'));
    await enter(ask.getByRole('button', { name: 'Save' }));
    await hasFocus(ask.getByRole('heading', { name: 'What was done?' }));
    await enter(ask.getByRole('button', { name: 'Choose the work' }));
    await hasFocus(ask.getByLabel('Find the job'));
    await page.keyboard.type('brake fluid');
    await enter(ask.getByRole('button', { name: /^Brake fluid/ }));
    await enter(ask.getByRole('button', { name: 'Save' }));
    const said = `Filed: Brake fluid changed. ${formatOn(lastWeek)}, $189.`;
    await says(page, said);
    await hasFocus(page.getByRole('heading', { name: 'Filed' }));
    await page.keyboard.press('Control+z');
    await ask.getByRole('heading', { name: 'Which day was it?' }).waitFor();
    await enter(ask.getByRole('button', { name: 'Just keep it' }));
    await hasFocus(page.getByRole('heading', { name: 'Filed' }));
    await enter(page.locator('.paper-row').first());
    await heading(page, 'Earl’s Garage');
    await enter(page.getByRole('link', { name: 'Put it into the log' }));
    await heading(page, 'Log work');
  });

  scenario('whoever comes back from a receipt finds the list as it was', async (visit) => {
    const page = await garage(visit);
    const texts = Array.from({ length: 14 }, (_, week) => receipt({ title: `Invoice ${3318 + 211 * week}`, on: addDays('2026-08-03', 7 * week), lines: [[week === 0 ? 'Replace wiper blades' : 'Rotate tires', 25 + week]] }));
    await choose(page, ...texts.map((text, week): [string, string] => [`${week}.txt`, text]));
    await press(page, 'Show all 14');
    const oldest = page.getByRole('link', { name: /^Wiper blades replaced/ });
    await oldest.click();
    await page.getByRole('heading', { name: 'In the log' }).waitFor();
    await oldest.click();
    await heading(page, 'Edit the work');
    await press(page, 'Cancel');
    await page.getByRole('heading', { name: 'In the log' }).waitFor();
    await hasFocus(oldest);
    await press(page, 'Back');
    await page.getByRole('heading', { name: 'Filed' }).waitFor();
    await hasFocus(oldest);
    assert.ok(await isInSight(oldest));
  });

  scenario('on a phone the camera comes first, and nothing is wider than the screen', async (visit) => {
    const page = await garage(visit, [TORRENT], { ...PHONE, picture: true });
    const fits = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.viewport.width);
    const photo = await photoOf(page, 'image.jpg', receipt({ on: lastWeek }));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Take a photo' }).tap()]);
    assert.equal(await chooser.element().getAttribute('capture'), 'environment');
    await chooser.setFiles(photo);
    await says(page, 'Filed: Front brake pads replaced.');
    await fits();
    await openFirst(page);
    await isDrawn(page);
    await fits();
    await page.getByText('Tap it to read it.').waitFor();
    await page.getByRole('button', { name: 'Enlarge: Receipt for the Torrent' }).tap();
    const dialog = page.getByRole('dialog', { name: 'The receipt, enlarged' });
    await dialog.locator('[data-state=drawn]').waitFor();
    await dialog.getByRole('button', { name: 'Close' }).tap();
    await dialog.waitFor({ state: 'detached' });
    await page.locator('.read-lines').getByRole('button', { name: /^Shop/ }).tap();
    const print = page.locator('.print');
    await print.locator('[data-state=drawn]').waitFor();
    assert.ok(await isInSight(print));
    await fits();
    await page.getByRole('link', { name: /^Front brake pads replaced/ }).tap();
    await heading(page, 'Edit the work');
    await fits();
  });

  scenario('what can’t be opened says why, and can be left out', async (visit) => {
    const page = await garage(visit);
    const locked = await readFile(join('test', 'papers', 'locked.pdf'));
    await page.locator('input[type=file][multiple]').first().setInputFiles([
      { name: 'empty.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(0) },
      { name: 'locked.pdf', mimeType: 'application/pdf', buffer: locked },
      { name: 'torn.jpg', mimeType: 'image/jpeg', buffer: Buffer.of(0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1) },
      { name: 'song.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from(SONG) },
    ]);
    await says(page, '4 need you.');
    await page.getByRole('heading', { name: '4 receipts need you' }).waitFor();
    assert.equal(await page.locator('.ask').count(), 3);
    await press(page, 'Show all 4');
    const texts = [
      ['empty.jpg', 'is empty.'],
      ['locked.pdf', 'needs a password. Save it without one, then add it again.'],
      ['torn.jpg', 'is damaged. Try to get it once more from where it came.'],
      ['song.mp3', 'It reads photos, PDFs, spreadsheets, e-mails and texts.'],
    ] as const;
    for (const [index, [name, why]] of texts.entries()) {
      const ask = page.locator('.ask', { has: page.getByRole('heading', { name: `“${name}”` }) });
      await ask.getByRole('heading', { name: why }).waitFor();
      await ask.getByRole('button', { name: 'Leave it out' }).click();
      await says(page, `“${name}” is left out.`);
      await ask.waitFor({ state: 'detached' });
      assert.equal(await page.locator('.ask').count(), 3 - index);
    }
    await press(page, 'Undo');
    await page.locator('.ask').getByRole('heading', { name: 'Glovebox can’t open “song.mp3”.' }).waitFor();
    assert.deepEqual((await saved(page)).map(({ kind }) => kind), ['car']);
  });

  scenario('a photo waits until the part that reads it can be loaded', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts', serviceWorkers: 'block' });
    await page.route('**/*.onnx', (route) => route.abort());
    await pick(page, 'Choose files', await photoOf(page, 'image.jpg', receipt({ on: lastWeek })));
    const question = 'Glovebox couldn’t load the part that reads photos. Check your connection and try again.';
    await says(page, question);
    await page.locator('.ask').getByRole('heading', { name: question }).waitFor();
    await page.unroute('**/*.onnx');
    await press(page, 'Try again');
    await says(page, 'Filed: Front brake pads replaced.');
    await page.getByRole('heading', { name: 'Filed' }).waitFor();
  }, /ERR_FAILED/);

  scenario('a receipt that went to the wrong car gets to the right one', async (visit) => {
    const page = await garage(visit, [TORRENT, CIVIC], { picture: 'receipts' });
    await choose(page, ['receipt.txt', receipt({ car: '', on: lastWeek })]);
    await press(page, 'The Torrent');
    await says(page, 'Filed for the Torrent: Front brake pads replaced.');
    const whose = async () => (await saved(page)).flatMap((one) => ('car' in one ? `${one.kind} of ${one.car}` : [])).sort();
    const [torrents, civics] = ['2008-pontiac-torrent', '2026-honda-civic-hybrid'].map((car) => [`paper of ${car}`, `work of ${car}`]);
    await follow(page, 'Look');
    await heading(page, 'Earl’s Garage');
    await press(page, 'It’s for the Civic Hybrid');
    await says(page, 'Moved to the Civic Hybrid.');
    assert.deepEqual(await whose(), civics);
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(await whose(), torrents));

    await openFirst(page);
    await press(page, 'It’s for the Civic Hybrid');
    await says(page, 'Moved to the Civic Hybrid.');
    await follow(page, 'Look');
    await page.getByRole('link', { name: /^Front brake pads replaced/ }).waitFor();
    await page.reload();
    await page.getByRole('link', { name: /^Front brake pads replaced/ }).waitFor();
    assert.deepEqual(await whose(), civics);
  });

  scenario('what is deleted can be taken back even if the page takes long to leave', async (visit) => {
    const page = await visit({ picture: 'receipts' });
    await goTo(page, '#/papers');
    await give(page, 'dealer-civic.pdf');
    await says(page, 'Filed: Oil and filter changed');
    const before = told(await saved(page));
    // As if the computer had something else to do just then.
    const pressBusy = async (name: string) => {
      await page.evaluate(() => addEventListener('click', () => { for (const end = performance.now() + 1200; performance.now() < end; ); }, { once: true }));
      await press(page, name);
    };
    await openFirst(page);
    await isDrawn(page);
    await pressBusy('Delete file and entry');
    await page.getByText('Drop a receipt anywhere in this window').waitFor();
    await press(page, 'Undo');
    await openFirst(page);
    await isDrawn(page);

    const [work] = only(await saved(page), 'work');
    await goTo(page, `#/car/${work!.id.replace('/', '/edit/')}`);
    await pressBusy('Delete it');
    await page.getByText('Drop a receipt anywhere in this window').waitFor();
    await press(page, 'Undo');
    await soon(async () => assert.deepEqual(told(await saved(page)), before));
  });

  scenario('a receipt goes to the work that its owner has typed already, and Undo leaves that as it was', async (visit) => {
    const page = await garage(visit);
    await goTo(page, '#/car/2008-pontiac-torrent/new/work');
    await page.getByLabel('What was done?').fill('brake pads');
    await page.getByRole('button', { name: /^Front brake pads replaced/ }).click();
    await page.getByLabel('When?').fill(lastWeek);
    await press(page, 'Save work');
    await says(page, 'Front brake pads replaced');
    await goTo(page, '#/papers');
    const before = only(await saved(page), 'work');
    const isAsTyped = () => soon(async () => assert.deepEqual(told(only(await saved(page), 'work')), told(before)));
    await choose(page, ['receipt.txt', receipt({ on: lastWeek })]);
    await says(page, `The receipt went to “Front brake pads replaced” from ${formatOn(lastWeek)}.`);
    const [paper] = only(await saved(page), 'paper');
    assert.deepEqual(only(await saved(page), 'work').map(({ papers, cost }) => [papers, cost?.amount]), [[[paper?.id], 189]]);
    await press(page, 'Undo');
    await says(page, 'Taken back. The receipt is still here.');
    await isAsTyped();
    // It must not go there again by itself, not even when Glovebox starts the next time.
    await page.locator('.paper-row', { hasText: 'only kept' }).waitFor();
    await page.reload();
    await page.locator('.paper-row', { hasText: 'only kept' }).waitFor();
    assert.equal(await page.locator('.ask').count(), 0);
    await isAsTyped();
  });

  scenario('what nobody can tell gets into the log with a form, and then nothing is asked any more', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    await choose(page, ['letter.txt', LETTER]);
    await says(page, 'Glovebox can’t tell what “letter.txt” is about.');
    const asked = page.locator('.ask').getByRole('heading', { name: 'What is this about?' });
    const before = await saved(page);
    const [paper] = only(before, 'paper');
    const isAnswered = async (said: string) => {
      await heading(page, 'Receipts');
      await says(page, said);
      assert.equal(await page.locator('.ask').count(), 0);
      const [entry] = (await saved(page)).filter(({ kind }) => kind !== 'car' && kind !== 'paper');
      assert.deepEqual('papers' in entry! && entry.papers, [paper!.id]);
      await press(page, 'Undo');
      await asked.waitFor();
      await soon(async () => assert.deepEqual(told(await saved(page)), told(before)));
    };

    await follow(page, 'Work on the car');
    await heading(page, 'Log work');
    await page.getByText('Type what the receipt says.').waitFor();
    await page.getByLabel('What was done?').fill('Washed it');
    await page.getByRole('button', { name: /^“Washed it”/ }).click();
    await page.getByLabel('When?').fill(lastWeek);
    await press(page, 'Save work');
    await isAnswered('Washed it');

    await follow(page, 'Fuel');
    await heading(page, 'Log fuel');
    await page.getByLabel('How much?').fill('12.4');
    await page.getByLabel('When?').fill(lastWeek);
    await press(page, 'Save fuel');
    await isAnswered('12.4 gal');

    await follow(page, 'Something else');
    await heading(page, 'Log this receipt');
    await page.getByRole('button', { name: /^A note/ }).click();
    await heading(page, 'Write a note');
    await page.getByLabel('What do you want to remember?').fill('The street party is on Saturday');
    await press(page, 'Save note');
    await isAnswered('Saved the note.');
  });

  scenario('a fill-up whose amount is hard to read only has to be looked over', async (visit) => {
    const page = await seeded(visit, PUMP);
    await page.locator('.ask').getByRole('heading', { name: 'How much fuel was it?' }).waitFor();
    await follow(page, 'Fill it in');
    await page.getByText('Filled in from the receipt. Check it, then save.').waitFor();
    assert.deepEqual(await Promise.all(['How much?', 'Total cost', 'When?'].map((name) => page.getByLabel(name).inputValue())), ['12.031', '42.10', '2026-12-04']);
    await press(page, 'Save fuel');
    await says(page, '12.0 gal');
    await page.getByRole('heading', { name: 'Filed' }).waitFor();
    const [fuel] = only(await saved(page), 'fuel');
    assert.deepEqual([fuel?.papers?.length, fuel?.cost?.amount], [1, 42.1]);
  });

  for (const { about, text, before = [], question, answers } of UNSURE) {
    scenario(`the receipt asks about ${about}, and Undo asks it again`, async (visit) => {
      const page = await seeded(visit, text, {}, before);
      await press(page, 'Put it into the log');
      await says(page, 'Filed: Front brake pads replaced.');
      await openFirst(page);
      const asked = page.getByText(question);
      await asked.waitFor();
      const filed = await saved(page);
      for (const [button, said] of answers) {
        await press(page, button);
        await says(page, said);
        await asked.waitFor({ state: 'detached' });
        await press(page, 'Undo');
        await asked.waitFor();
        await soon(async () => assert.deepEqual(told(await saved(page)), told(filed)));
      }
      await press(page, answers.at(-1)![0]);
      await asked.waitFor({ state: 'detached' });
      await saved(page);
      await page.reload();
      await page.getByRole('heading', { name: 'In the log' }).waitFor();
      assert.equal(await asked.count(), 0);
    });
  }

  scenario('a mileage that doesn’t fit the log is left out until its owner has said what is right', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    await choose(page, ['oil.txt', receipt({ on: longAgo, title: 'Invoice 3207', car: `${TORRENT}     Mileage 151,204`, lines: [['Conventional oil change 5W-30', 49.99]] })]);
    await says(page, 'Filed: Oil and filter changed.');
    await choose(page, ['tires.txt', receipt({ on: lastWeek, car: `${TORRENT}     Mileage 115,204`, lines: [['Rotate tires', 25]] })]);
    await says(page, 'Filed: Tires rotated.');
    await openFirst(page);
    const asked = page.getByText(`The mileage is left out: 115,204 mi doesn’t fit 151,204 mi on ${formatOn(longAgo)}.`);
    const read = async () => only(await saved(page), 'work').find(({ jobs }) => jobs.includes('tire-rotation'))?.odometer;
    for (const [name, said, km] of [['Use it', 'Saved with 115,204 mi.', 185_403], ['Leave it out', 'Left out.', undefined]] as const) {
      await asked.waitFor();
      await press(page, name);
      await says(page, said);
      await asked.waitFor({ state: 'detached' });
      assert.equal(Math.round((await read()) ?? 0), km ?? 0);
      await press(page, 'Undo');
    }
    await asked.waitFor();
    await follow(page, 'Change it');
    await heading(page, 'Edit the work');
    // That's what the form was opened for.
    await hasFocus(page.getByLabel('Mileage'));
    await page.keyboard.type('151,980');
    await press(page, 'Save changes');
    await page.getByRole('heading', { name: 'In the log' }).waitFor();
    assert.equal(await asked.count(), 0);
    assert.equal(Math.round((await read()) ?? 0), 244_588);
  });

  scenario('a history whose mileage doesn’t fit asks once for all of it', async (visit) => {
    const page = await garage(visit);
    await choose(page, ['oil.txt', receipt({ on: longAgo, car: `${TORRENT}     Mileage 151,204`, lines: [['Conventional oil change 5W-30', 49.99]] })]);
    await says(page, 'Filed: Oil and filter changed.');
    const line = (on: string, ...rest: string[]) => [on.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1'), ...rest].map((cell) => cell.padEnd(14)).join('');
    const rows = [line(addDays(lastWeek, -30), '115,020', 'Tire rotation'), line(addDays(lastWeek, -20), '115,204', 'Battery replaced'), line(lastWeek, '115,377', 'Cabin air filter replaced')];
    await choose(page, ['history.txt', [TORRENT, 'Service history', '', ['Date', 'Mileage', 'Service'].map((cell) => cell.padEnd(14)).join(''), ...rows].join('\n')]);
    await says(page, 'Added 3 entries');
    await openFirst(page);
    const asked = page.getByText('The mileage of 3 entries is left out, because it doesn’t fit the others.');
    const read = async () => only(await saved(page), 'work').flatMap(({ odometer, jobs }) => (odometer === undefined || jobs.includes('oil') ? [] : [Math.round(odometer / 1.609344)])).sort();
    for (const [name, said, miles] of [['Use it anyway', 'Saved with the mileage of 3 entries.', [115_020, 115_204, 115_377]], ['Leave it out', 'Left out.', []]] as const) {
      await asked.waitFor();
      await press(page, name);
      await says(page, said);
      await asked.waitFor({ state: 'detached' });
      assert.deepEqual(await read(), miles);
      await press(page, 'Undo');
    }
    await asked.waitFor();
  });

  scenario('a spreadsheet goes into the log, and its page names the row that didn’t', async (visit) => {
    const page = await garage(visit);
    const rows = ['Date,Odometer,Service,Shop,Cost', '05/14/2024,139870,Oil change,Dusty’s,58.20', '11/02/2024,144310,Front brake pads replaced,Dusty’s,212.40'];
    const add = (on: string) => choose(page, ['repairs.csv', [...rows, `${on},146005,Coolant flush,Lopez Auto Repair,129.00`].join('\n')]);
    await add('13/45/2025');
    await says(page, 'Added 2 entries from “repairs.csv”. Row 4 wasn’t clear.');
    await page.getByRole('link', { name: /^Service history/ }).click();
    await heading(page, 'Service history');
    await page.getByText('Row 4 wasn’t clear, so it isn’t in the log: “13/45/2025, 146005, Coolant flush, Lopez Auto Repair, 129.00”. Put it right there, then add the file again.').waitFor();
    assert.equal(await page.getByRole('heading', { name: 'What was read' }).count(), 0);
    await goTo(page, '#/papers');
    await add('03/08/2025');
    await says(page, 'Added 1 entry from “repairs.csv”. 2 were there already.');
    assert.deepEqual(only(await saved(page), 'work').map(({ on, jobs }) => [on, ...jobs]).sort(), [['2024-05-14', 'oil'], ['2024-11-02', 'front-pads'], ['2025-03-08', 'coolant']]);
  });

  scenario('a form is filled in from the receipt, and what its owner changes there stays as they typed it', async (visit) => {
    const page = await garage(visit, [TORRENT], { picture: 'receipts' });
    await choose(page, ['receipt.txt', receipt({ ...LABOR, on: lastWeek, car: `${TORRENT}     Mileage 151,204` })]);
    await press(page, 'Just keep it');
    await openFirst(page);
    await page.getByText('It’s only kept with the Torrent.').waitFor();
    await follow(page, 'Put it into the log');
    await page.getByText('Filled in from the receipt. Check it, then save.').waitFor();
    const fields = ['When?', 'Mileage', 'Which shop?', 'Cost'];
    const values = () => Promise.all(fields.map((name) => page.getByLabel(name).inputValue()));
    assert.deepEqual(await values(), [lastWeek, '151,204', 'Earl’s Garage', '189']);
    const typed = [addDays(lastWeek, -1), '151,190', 'earl, on Depot St.', '175.50'];
    for (const [index, name] of fields.entries()) await page.getByLabel(name).fill(typed[index]!);
    await page.getByLabel('What was done?').fill('brake fluid');
    await page.getByRole('button', { name: /^Brake fluid changed/ }).click();
    await press(page, 'Save work');

    await page.getByRole('heading', { name: 'In the log' }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Put it into the log' }).count(), 0);
    const [paper] = only(await saved(page), 'paper');
    const [work] = only(await saved(page), 'work');
    assert.deepEqual([work?.on, work?.shop, work?.cost?.amount, work?.papers], [typed[0], typed[2], 175.5, [paper?.id]]);
    await page.reload();
    await page.getByRole('link', { name: /^Brake fluid changed/ }).click();
    await page.getByRole('link', { name: 'a receipt', exact: true }).waitFor();
    assert.deepEqual(await values(), typed);
    await page.getByLabel('Cost').fill('');
    await press(page, 'Save changes');
    await says(page, 'Saved the changes.');
    const [changed] = only(await saved(page), 'work');
    assert.deepEqual([changed?.cost, changed?.papers, changed?.shop], [undefined, [paper?.id], typed[2]]);
  });
}, 6);

/** Glovebox with these cars, where the receipts are. */
async function garage(visit: Visit, cars: readonly string[] = [TORRENT], options: Parameters<Visit>[0] = {}): Promise<Page> {
  const page = await visit(options);
  for (const car of cars) {
    if (car !== cars[0]) await goTo(page, '#/add');
    await addCar(page, car);
  }
  await goTo(page, '#/papers');
  await heading(page, 'Receipts');
  return page;
}

/** The Torrent with a photo that waits for an answer. What is clear on it is up to the test, which no real photo would be. */
async function seeded(visit: Visit, text: string, options: Parameters<Visit>[0] = {}, others: readonly GloveboxRecord[] = []): Promise<Page> {
  const page = await visit(options);
  const { content } = packCopy({ records: [torrent, ...others, await paperOf(torrent, text, { open: [0] })], files: new Map() });
  await goTo(page, '#/data');
  await page.locator('input[type=file][accept*=zip]').first().setInputFiles({ name: 'glovebox.json', mimeType: 'application/json', buffer: Buffer.from(content) });
  await says(page, 'Added 1 car');
  await goTo(page, '#/papers');
  await heading(page, 'Receipts');
  return page;
}

/** A folder of its own with these files. */
async function onDisk(cleanUp: (undo: () => Promise<void>) => void, files: Record<string, string | Uint8Array>): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'glovebox-dropped-'));
  cleanUp(() => rm(folder, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  }
  return folder;
}

/** Drags a file or a folder from the desktop onto the page and lets go. */
async function drop(page: Page, path: string) {
  const session = await page.context().newCDPSession(page);
  const drag = (type: 'dragEnter' | 'dragOver' | 'drop') => session.send('Input.dispatchDragEvent', { type, x: 200, y: 300, data: { items: [], files: [path], dragOperationsMask: 1 } });
  const area = page.getByText('Drop it here. Glovebox reads it and puts it into the log.');
  await drag('dragEnter');
  // It only shows as long as something is held over the page.
  await soon(async () => {
    await drag('dragOver');
    assert.ok(await area.isVisible());
  });
  await drag('drop');
  await area.waitFor({ state: 'detached' });
  await session.detach();
}

/** The real clipboard belongs to whoever runs the tests. */
const paste = (target: Locator, picture: number[], text?: string) =>
  target.evaluate(
    (element, { picture, text }) => {
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([new Uint8Array(picture)], 'image.png', { type: 'image/png' }));
      if (text) clipboardData.setData('text/plain', text);
      return element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })) ? 'left to the field' : 'taken';
    },
    { picture, text },
  );

interface Given {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const textOf = (name: string, text: string): Given => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

/** A sharp photo of a receipt with this text. `size` is that of the print. */
async function photoOf(page: Page, name: string, text: string, size = 28): Promise<Given> {
  const bytes = await page.evaluate(async ([text, size]) => {
    const paper = new OffscreenCanvas(1240, 1754);
    const pen = paper.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, paper.width, paper.height);
    pen.fillStyle = '#111';
    pen.font = `${size}px Consolas, monospace`;
    for (const [row, line] of text.split('\n').entries()) pen.fillText(line, 90, 130 + 1.7 * size * row);
    return [...new Uint8Array(await (await paper.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer())];
  }, [text, size] as const);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(bytes) };
}

/** As if somebody had pressed “Choose files”. */
const choose = (page: Page, ...papers: [name: string, text: string][]) =>
  page.locator('input[type=file][multiple]').first().setInputFiles(papers.map((paper) => textOf(...paper)));

/** Presses a button that asks for files, and gives it these. */
async function pick(page: Page, button: string, ...files: Given[]) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), press(page, button)]);
  await chooser.setFiles(files);
}

const hashOf = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

async function answer(ask: Locator, steps: readonly Step[]) {
  for (const step of steps) {
    if (typeof step === 'string') await ask.getByRole('button', { name: new RegExp(`^${step}`) }).click();
    else await ask.getByLabel(step[0]).fill(step[1]);
  }
}

/** Without when they were changed last. */
const told = (records: readonly GloveboxRecord[]) => records.map(({ at: _, ...record }) => record);
