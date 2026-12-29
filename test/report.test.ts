import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoRecords } from '../src/core/demo.ts';
import { HYBRID_CAREFUL } from '../src/core/jobs.ts';
import { carNow } from '../src/core/now.ts';
import { carsIn, newCar, newPaper, type Entry } from '../src/core/records.ts';
import { carReport } from '../src/core/report.ts';
import { causesFor, symptomOf } from '../src/core/symptoms.ts';
import { checkUp, civic, entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const report = (...entries: Entry[]) => carReport(carNow(torrent, [torrent, ...newestFirst(...entries)], 'us', TODAY), 'us');
const headings = (text: string) => [...text.matchAll(/^## (.+)$/gm)].map(([, title]) => title);

test('a car with a long history fits into one message, the most important first', async () => {
  const records = await demoRecords(new Date('2026-12-27T12:00:00'));
  const car = carsIn(records).find(({ name }) => name.includes('Torrent'))!;
  const text = carReport(carNow(car, records, 'us', TODAY), 'us', { ask: true });
  assert.ok(text.length < 15_000, `${text.length} characters`);
  assert.deepEqual(headings(text).map((title) => title?.replace(/ on Dec 23, 2026.*/, '')), [
    'What Glovebox suggests today', 'What the owner noticed and still goes on', 'Check-up', 'The log, newest first', 'Care plan', 'Shopping list',
    'Fuel economy', 'Costs, as far as they are logged', 'Readings over time', 'What this can’t show',
  ]);
  assert.match(text, /^This is my car.*\n\n# 2008 Pontiac Torrent\n/);
  assert.match(text, /Mileage: about 116,800 mi today, worked out from the last reading/);
});

test('a car with little to tell gets a short report without empty headings', () => {
  const text = report();
  assert.ok(text.length < 6000, `${text.length} characters`);
  for (const part of text.split(/^## .+$/m)) assert.ok(part.trim(), 'a heading with nothing below it');
  assert.ok(!headings(text).some((title) => /log|noticed|Check-up|Fuel|Costs|Readings/.test(title!)), headings(text).join(', '));
  assert.match(text, /No check-up has been saved.*\n\nNobody has logged any work/);
});

test('nobody is sent for a check-up the car can’t give', () => {
  const about = (name: string) => {
    const car = newCar(name);
    return carReport(carNow(car, [car], 'us', TODAY), 'us');
  };
  for (const [name, why] of [['1969 Ford Mustang', /socket that came with the model year 1996/], ['2022 Tesla Model 3', /electric car has no engine/]] as const) {
    assert.match(about(name), why);
    assert.doesNotMatch(about(name), /No check-up has been saved|Run (a|the first) check-up/);
  }
});

test('the owner’s question comes first', () => {
  const now = carNow(torrent, [torrent], 'us', TODAY);
  assert.match(carReport(now, 'us', { question: 'What is that noise?' }), /^This is my car, and I have a question about it: What is that noise\? /);
  assert.match(carReport(now, 'us'), /^# 2008 Pontiac Torrent\n/);
});

test('what a question is about stands right below it', () => {
  const text = carReport(carNow(torrent, [torrent], 'us', TODAY), 'us', { ask: true, question: 'Where is it cheapest?', about: '**Oil filter**\n- ACDelco PF47' });
  assert.match(text, /^This is my car.*Where is it cheapest\?.*\n\n## What the question is about\n\n\*\*Oil filter\*\*\n- ACDelco PF47\n\n# 2008 Pontiac Torrent/);
});

test('what Claude wrote is not passed off as the owner’s word', () => {
  const wipers = entry(torrent, 'note', '2026-12-01', { text: 'New wipers' });
  const battery = { ...entry(torrent, 'note', '2026-12-02', { text: 'The battery may be weak' }), by: 'claude' as const };
  assert.match(report(wipers, battery), /Note: The battery may be weak\. \(logged by Claude\)\n- .*Note: New wipers\.\n\n“Logged by Claude” marks/);
  assert.doesNotMatch(report(wipers), /by Claude/);
});

test('what was ruled out is said, and no longer among the causes', () => {
  const [first, second] = causesFor(symptomOf('brake-squeal')!, carNow(torrent, [torrent], 'us', TODAY).looks);
  assert.ok(first && second);
  const text = report(entry(torrent, 'noticed', '2026-12-13', { symptom: 'brake-squeal', text: 'Only in the morning', ruledOut: [first.text] }));
  const small = (cause: string) => cause.charAt(0).toLowerCase() + cause.slice(1);
  assert.match(text, /In the owner’s words: “Only in the morning”\./);
  assert.ok(text.includes(`not the cause: ${small(first.text)}`));
  assert.ok(text.includes(`causes that are left, easiest to check first: ${small(second.text)}`));
});

test('a fault comes with what the owner can check, and without what turned out fine', () => {
  const lean = checkUp(torrent, '2026-12-20', ['P0171']);
  const [first, second] = carNow(torrent, [torrent, lean], 'us', TODAY).problems[0]!.suspects;
  assert.ok(first?.check && second?.check);
  assert.ok(report(lean).includes(`the easiest to check first:\n   1. ${first.text}. How to check: ${first.check}`));
  const text = report(lean, entry(torrent, 'plan', '2026-12-21', { checked: { P0171: { on: '2026-12-21', fine: [first.text] } } }));
  assert.match(text, /not the cause: loose or cracked hose/);
  assert.ok(text.includes(`that are left, the easiest to check first:\n   1. ${second.text}. How to check: ${second.check}`));
});

test('before Claude tells anybody to look under the hood of a hybrid, it hears about the high voltage', () => {
  const told = (car: typeof civic) => carReport(carNow(car, [car, checkUp(car, '2026-12-20', ['P0171'])], 'us', TODAY), 'us').includes(HYBRID_CAREFUL);
  assert.deepEqual([told(civic), told(torrent)], [true, false]);
});

test('a car that gave no answer isn’t called free of codes', () => {
  const silent = { ...checkUp(torrent, '2026-12-20'), warningLight: null, selfTests: null, codes: { stored: null, pending: null, permanent: [] } };
  assert.match(report(silent), /didn’t answer when asked for its stored and pending codes, so there may be some\.\n\nThe car didn’t say if its warning light is on\.\n\nThe car didn’t say if its self-tests/);
  assert.match(report(checkUp(torrent, '2026-12-01'), silent), /\| Codes \| no answer \| none \|/);
});

test('what a receipt left open is said, and that some have no entry yet', () => {
  const read = entry(torrent, 'work', '2026-12-20', { jobs: ['battery'], auto: { unsure: ['on', 'odometer', 'cost'] } });
  const paper = newPaper(torrent.id, { by: 'owner', type: 'image/jpeg', hash: 'a'.repeat(32) }, new Date('2026-12-21T12:00:00Z'));
  const now = carNow(torrent, [torrent, read, paper], 'us', TODAY);
  const text = carReport(now, 'us', { ask: true });
  assert.match(text, /- Dec 20, 2026: 12-volt battery replaced\. \(Filled in from a receipt\. The day wasn’t clear\. The mileage and the cost aren’t certain, so they’re left out\.\)\n/);
  assert.match(text, /\n\nOne paper in Glovebox, such as a receipt, has no entry yet, so the log may lack what it says\.\n\n/);
  assert.doesNotMatch(carReport(now, 'us'), /no entry yet/, 'the connector lists them itself');
});

test('a long log says what is left out', () => {
  const visits = Array.from({ length: 43 }, (_, index) => entry(torrent, 'work', `20${10 + (index % 16)}-0${1 + (index % 9)}-15`, { jobs: [], title: `Visit ${index + 1}` }));
  const text = report(...visits, entry(torrent, 'mileage', '2026-12-20', { odometer: miles(116_600) }));
  assert.equal(text.match(/: Visit \d+\./g)?.length, 40);
  assert.match(text, /3 older entries are left out here, back to .+, 2010\. The log also has mileage readings, which are left out of this list\./);
});
