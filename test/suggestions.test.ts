import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carNow } from '../src/core/now.ts';
import { newCar, type CarRecord, type Entry } from '../src/core/records.ts';
import { symptomOf } from '../src/core/symptoms.ts';
import { checkUp, civic, entry, miles, TODAY, torrent } from './log.ts';

const now = (car: CarRecord, ...entries: Entry[]) => carNow(car, [car, ...entries], 'us', TODAY);
const titles = (car: CarRecord, ...entries: Entry[]) => now(car, ...entries).suggestions.map(({ title, look }) => (look ? '! ' : '') + title);
const about = (is: string, car: CarRecord, ...entries: Entry[]) => now(car, ...entries).suggestions.find((one) => one.about.is === is);

/** A log without gaps, so only what a test adds has something to say. */
const kept = [
  entry(torrent, 'plan', '2026-10-01', { engine: '3.4' }),
  entry(torrent, 'work', '2026-10-05', {
    jobs: [
      'oil', 'tire-rotation', 'brake-check', 'cabin-filter', 'chassis-check', 'cooling-check', 'seat-belts', 'hinges', 'exhaust-check', 'coolant', 'transmission-fluid',
      'spark-plugs', 'belt-check', 'brake-fluid', 'battery-check', 'wipers', 'underbody', 'recall',
    ],
    odometer: miles(116_000),
  }),
  entry(torrent, 'work', '2026-01-10', { jobs: ['air-filter'], odometer: miles(108_000) }),
  entry(torrent, 'work', '2026-12-20', { jobs: ['look-over'] }),
  entry(torrent, 'mileage', '2026-12-20', { odometer: miles(118_500) }),
];
const sound = checkUp(torrent, '2026-10-06');

test('a car that was just added is asked for what the plan needs, not told that it is broken', () => {
  assert.deepEqual(titles(torrent), ['Run the first check-up', 'Enter the mileage', 'Fill in what was done before', 'Look the car over', 'Look for open recalls']);
  assert.equal(now(torrent).verdict.text, 'Nothing logged yet');
  assert.ok(titles(civic).includes('Enter when it was new'));
});

test('a car from before the diagnostic socket is not sent to a check-up', () => {
  assert.ok(!titles(newCar('1969 Ford Mustang')).includes('Run the first check-up'));
  // Without a year, nobody knows.
  assert.ok(titles(newCar('My old truck')).includes('Run the first check-up'));
});

test('an electric car is asked for nothing that belongs to an engine', () => {
  const electric = newCar('2022 Tesla Model 3');
  assert.deepEqual(titles(electric), ['Enter the mileage', 'Fill in what was done before', 'Look the car over', 'Look for open recalls']);
  assert.ok(now(electric).care.items.length > 5);
  assert.doesNotMatch(now(electric).care.items.map(({ job }) => job.name).join(), /oil|exhaust|coolant|engine|plug/i);
});

test('a car in good care has nothing to say', () => {
  const { suggestions, verdict } = now(torrent, ...kept, sound);
  assert.deepEqual([suggestions, verdict], [[], { text: 'Nothing stands out', look: false }]);
  assert.equal(now(torrent, ...kept).verdict.text, 'Nothing due right now');
});

test('what is overdue is told as jobs, not as something wrong with the car', () => {
  const without = (...jobs: string[]) => kept.map((one) => (one.kind === 'work' ? { ...one, jobs: one.jobs.filter((job) => !jobs.includes(job)) } : one));
  const old = (...jobs: string[]) => entry(torrent, 'work', '2023-02-01', { jobs, odometer: miles(80_000) });
  assert.deepEqual(now(torrent, ...without('oil'), old('oil'), sound).verdict, { text: 'Oil change due', look: false });
  assert.equal(now(torrent, ...without('oil', 'brake-fluid'), old('oil', 'brake-fluid'), sound).verdict.text, '2 jobs due');
  // If the owner doesn't know when they were done, nobody knows if they are due.
  const lost = (...jobs: string[]) => entry(torrent, 'plan', '2026-10-06', { engine: '3.4', jobs: Object.fromEntries(jobs.map((job) => [job, { unknown: true }])) });
  assert.deepEqual(now(torrent, ...without('oil'), lost('oil')).verdict, { text: 'One job to catch up on', look: false });
  assert.equal(now(torrent, ...without('oil', 'coolant'), lost('oil', 'coolant')).verdict.text, '2 jobs to catch up on');
});

test('a fault is told together with the work that came before it', () => {
  const filter = entry(torrent, 'work', '2026-10-20', { jobs: ['air-filter'] });
  const hiss = entry(torrent, 'noticed', '2026-11-02', { text: 'Hisses when idling', places: ['intake-hose'] });
  const { suggestions, verdict } = now(torrent, ...kept, sound, filter, hiss, checkUp(torrent, '2026-11-25', ['P0171']), checkUp(torrent, '2026-12-22', ['P0171']));
  assert.deepEqual(verdict, { text: '2 things need a look', look: true });
  assert.match(suggestions[0]!.why, /^It began after “Engine air filter replaced” on Oct 20, 2026\./);
  assert.match(suggestions[1]!.why, /^Since Nov 2, 2026\. It fits “Engine runs lean”\./);
});

test('work from long before the fault, or elsewhere in the car, is not blamed', () => {
  const faulty = [checkUp(torrent, '2026-08-20'), checkUp(torrent, '2026-12-22', ['P0171'])];
  const why = (...entries: Entry[]) => about('problem', torrent, ...kept.slice(0, 1), ...entries, ...faulty)!.why;
  assert.match(why(entry(torrent, 'work', '2026-09-20', { jobs: ['air-filter'] })), /^It began after/);
  assert.match(why(entry(torrent, 'work', '2026-02-01', { jobs: ['air-filter'] })), /^Check first/);
  assert.match(why(entry(torrent, 'work', '2026-09-20', { jobs: ['tire-rotation', 'wipers'] })), /^Check first/);
});

test('of a big visit, only the job close to the fault is named', () => {
  const visit = entry(torrent, 'work', '2026-10-20', { jobs: ['oil', 'tire-rotation', 'air-filter', 'wipers'] });
  assert.match(about('problem', torrent, visit, sound, checkUp(torrent, '2026-12-22', ['P0171']))!.why, /^It began after “Engine air filter replaced” and 3 more on Oct 20, 2026\./);
});

test('without a sound check-up before it, nobody knows when a fault began', () => {
  const filter = entry(torrent, 'work', '2026-12-01', { jobs: ['air-filter'] });
  assert.match(about('problem', torrent, filter, checkUp(torrent, '2026-12-22', ['P0171']))!.why, /^Check first/);
});

test('after a repair, the next step is a check-up', () => {
  const fixed = entry(torrent, 'work', '2026-12-23', { jobs: [], title: 'Intake hose clamped tight', places: ['intake-hose'] });
  const [first, second] = now(torrent, ...kept, sound, checkUp(torrent, '2026-12-22', ['P0171']), fixed).suggestions;
  assert.equal(first?.title, 'Run a check-up to see if it helped');
  assert.equal(first?.why, 'You logged “Intake hose clamped tight” after the last one.');
  assert.match(second!.why, /A new check-up shows if it helped/);
});

test('what was noticed goes away once it is over', () => {
  const hiss = { text: 'Hisses when idling' };
  assert.deepEqual(titles(torrent, ...kept, sound, entry(torrent, 'noticed', '2026-12-02', hiss)), ['! Hisses when idling']);
  assert.deepEqual(titles(torrent, ...kept, sound, entry(torrent, 'noticed', '2026-12-02', { ...hiss, over: { on: '2026-12-10', how: 'fixed' } })), []);
});

test('causes that were ruled out are not suggested again', () => {
  const squeal = (ruledOut?: string[]) =>
    now(torrent, ...kept, sound, entry(torrent, 'noticed', '2026-12-02', { symptom: 'brake-squeal', ruledOut })).suggestions[0]!;
  const causes = symptomOf('brake-squeal')!.causes.map(({ text }) => text);
  assert.match(squeal().why, new RegExp(`Check first: ${causes[0]}`, 'i'));
  assert.match(squeal(causes.slice(0, 1)).why, new RegExp(`Check next: ${causes[1]}`, 'i'));
  assert.match(squeal(causes).why, /a shop should look at it/);
});

test('what was checked at a fault is no suspect anymore, until the fault has been gone', () => {
  const [, ...log] = kept;
  // Nothing was taken apart shortly before.
  const sound = checkUp(torrent, '2026-12-10');
  const lean = (on: string) => checkUp(torrent, on, ['P0171']);
  const checked = (fine: string[], ...after: Entry[]) => {
    const plan = entry(torrent, 'plan', '2026-10-01', { engine: '3.4', checked: { P0171: { on: '2026-12-23', fine } } });
    const { problems, suggestions } = now(torrent, plan, ...log, sound, lean('2026-12-22'), ...after);
    return { ruledOut: problems[0]!.ruledOut, left: problems[0]!.suspects.map(({ text }) => text), why: suggestions[0]!.why };
  };
  const all = checked([]).left;
  const [first = '', second = '', ...others] = all;
  assert.match(checked([]).why, /^Check first: /);
  assert.deepEqual(checked([first]), { ruledOut: [first], left: [second, ...others], why: `Check next: ${second.charAt(0).toLowerCase()}${second.slice(1)}.` });
  assert.deepEqual(checked(all).left, []);
  assert.match(checked(all).why, /a shop should look at it/);
  assert.deepEqual(checked([first], lean('2026-12-26')).left, [second, ...others]);
  const again = [checkUp(torrent, '2026-12-24'), lean('2026-12-26')];
  assert.deepEqual(checked([first], ...again), checked([], ...again));
});

test('work before a fault is only the first clue', () => {
  const filter = entry(torrent, 'work', '2026-10-20', { jobs: ['air-filter'] });
  const why = (fine: string[]) =>
    about('problem', torrent, entry(torrent, 'plan', '2026-10-01', { checked: { P0171: { on: '2026-12-23', fine } } }), filter, sound, checkUp(torrent, '2026-12-22', ['P0171']))!.why;
  assert.match(why([]), /^It began after/);
  assert.match(why(['Loose or cracked hose between air filter and engine']), /^Check next/);
});

test('oil that has to be topped off again and again is a sign', () => {
  const topUp = (on: string) => entry(torrent, 'work', on, { jobs: ['oil-top-up'] });
  assert.deepEqual(titles(torrent, ...kept, sound, topUp('2026-11-20')), []);
  const twice = now(torrent, ...kept, sound, topUp('2026-11-20'), topUp('2026-12-18')).suggestions[0];
  assert.equal(twice?.title, 'It uses up oil');
  assert.match(twice.why, /^You topped it off twice since the last change\./);
  // The one before the oil change doesn't count.
  assert.deepEqual(titles(torrent, ...kept, sound, topUp('2026-09-20'), topUp('2026-12-18')), []);
});

test('the car’s own request comes before everything that is only due', () => {
  const asks = now(torrent, ...kept, sound, entry(torrent, 'asked', '2026-12-21', { codes: ['oil'] }));
  assert.equal(asks.suggestions[0]?.title, 'Change the oil and filter');
  assert.equal(asks.suggestions[0]?.why, 'The car has asked for it since Dec 21, 2026. At the same time: tire rotation and brake check.');
  assert.equal(asks.verdict.text, 'The car asks for service');
});

test('many jobs that nobody can date are one suggestion', () => {
  const jobs = Object.fromEntries(['oil', 'coolant', 'spark-plugs', 'brake-fluid', 'wipers'].map((job) => [job, { unknown: true }]));
  const catchUp = about('catch-up', torrent, entry(torrent, 'plan', '2026-12-01', { jobs }));
  assert.equal(catchUp?.title, 'Catch up on 6 jobs');
  assert.match(catchUp.why, /oil change, /);
});

test('"Not now" holds back until its day, but never what needs a look', () => {
  const old = entry(torrent, 'work', '2019', { jobs: ['coolant'] });
  const later = (on: string) => [entry(torrent, 'plan', '2026-12-01', { engine: '3.4', later: { 'coolant/due': { on }, 'problem/P0171': { on } } }), old, checkUp(torrent, '2026-12-22', ['P0171'])];
  assert.ok(!titles(torrent, ...later('2027-01-20')).includes('Change the coolant'));
  assert.ok(now(torrent, ...later('2027-01-20')).later.some(({ title }) => title === 'Change the coolant'));
  assert.ok(titles(torrent, ...later('2026-12-27')).includes('Change the coolant'));
  assert.ok(titles(torrent, ...later('2027-01-20')).includes('! Engine runs lean'));
});

test('a to-do shows up as due on its day or at its mileage', () => {
  const todo = (due: object) => about('to-do', torrent, ...kept, sound, entry(torrent, 'to-do', '2026-12-01', { text: 'Order winter wipers', due }));
  assert.equal(todo({ on: '2026-12-26' })?.why, 'On your list by Dec 26, 2026.');
  assert.match(todo({ on: '2026-12-26' })!.id, /\/due$/);
  assert.match(todo({ odometer: miles(118_600) })!.id, /\/due$/);
  assert.doesNotMatch(todo({ odometer: miles(125_000) })!.id, /\/due$/);
  assert.equal(about('to-do', torrent, entry(torrent, 'to-do', '2026-12-01', { text: 'Order wipers', done: '2026-12-02' })), undefined);
});

test('what a shop advised comes once, with its words and its day', () => {
  const advised = (job: string | undefined, text: string, due?: { on?: string; odometer?: number }) =>
    entry(torrent, 'to-do', '2026-12-26', { text, job, due, papers: [`${torrent.id}/paper`], auto: {} });
  const said = (...entries: Entry[]) => now(torrent, ...kept, sound, ...entries).suggestions.map(({ title, why, about }) => [title, why, about.is]);

  const brakes = advised('rear-pads', 'Replace the rear brake pads or shoes\nThe shop said on Nov 21, 2025: Rear shoes at 3 mm, replace within 5,000 miles.', { odometer: miles(120_000) });
  assert.deepEqual(said(brakes), [['Replace the rear brake pads or shoes', 'Due at 120,000 mi. The shop said on Nov 21, 2025: Rear shoes at 3 mm, replace within 5,000 miles.', 'to-do']]);
  assert.match(said({ ...brakes, due: { odometer: miles(117_000) } } as Entry)[0]![1]!, /^Was due at 117,000 mi\. The shop said/);
  assert.deepEqual(said(advised(undefined, 'Rear struts leaking\nThe shop said so on Mar 14, 2026.')), [['Rear struts leaking', 'The shop said so on Mar 14, 2026.', 'to-do']]);
  assert.deepEqual(said(advised('registration', 'Renew the registration', { on: '2027-04-30' })), [['Renew the registration', 'Due by Apr 30, 2027.', 'to-do']]);
  assert.deepEqual(said(entry(torrent, 'to-do', '2026-12-26', { text: 'Wash it' })), [['Wash it', 'On your list.', 'to-do']], 'its owner’s own');

  // The plan counts the air filter too, and it is close to being due there.
  const plan = (on: string) => [...kept.filter((one) => one.kind !== 'work' || one.on !== '2026-01-10'), entry(torrent, 'work', on, { jobs: ['air-filter'], odometer: miles(68_000) })];
  const filter = advised('air-filter', 'Replace the engine air filter\nThe shop said on Oct 5, 2026: Air filter dirty.');
  const both = (...entries: Entry[]) => now(torrent, ...plan('2023-12-20'), sound, ...entries).suggestions.map(({ title, why, about }) => [title, about.is, /The shop said on Oct 5, 2026: Air filter dirty\.$/.test(why)]);
  assert.deepEqual(both(), [['Replace the engine air filter', 'service', false]]);
  assert.deepEqual(both(filter), [['Replace the engine air filter', 'service', true]]);

  // Nobody knows when the brake fluid was changed, but the shop knows when it should be.
  const lost = entry(torrent, 'plan', '2026-10-06', { engine: '3.4', jobs: { 'brake-fluid': { unknown: true } } });
  const without = kept.map((one) => (one.kind === 'work' ? { ...one, jobs: one.jobs.filter((job) => job !== 'brake-fluid') } : one));
  const fluid = (...entries: Entry[]) => now(torrent, ...without, lost, sound, ...entries).suggestions.map(({ title, about }) => [title, about.is]);
  assert.deepEqual(fluid(), [['Change the brake fluid', 'service']]);
  assert.deepEqual(fluid(advised('brake-fluid', 'Change the brake fluid\nThe shop said on Oct 5, 2026: Brake fluid dark.')), [['Change the brake fluid', 'to-do']]);
});

test('rising fuel use is noticed, one bad tank is not', () => {
  const tanks = (...use: number[]) => use.map((gallons, index) => entry(torrent, 'fuel', `2026-12-${String(index + 1).padStart(2, '0')}`, { liters: gallons * 3.785, full: true, odometer: miles(118_000 + index * 300) }));
  const uses = (...use: number[]) => titles(torrent, ...kept, sound, ...tanks(...use)).includes('It uses more fuel lately');
  assert.ok(uses(12, 13, 13, 13.2, 12.8, 15.5, 15.8, 15.6));
  assert.ok(!uses(12, 13, 13, 13.2, 12.8, 13, 15.8, 13.1));
});

test('what lies in the log for years gets its age told', () => {
  const battery = entry(torrent, 'work', '2021-06', { jobs: ['battery'] });
  const last = entry(torrent, 'work', '2026-05-01', { jobs: ['battery-check'] });
  assert.ok(titles(torrent, battery, last).includes('Have the 12-volt battery tested'));
  assert.ok(!titles(torrent, battery, ...kept).includes('Have the 12-volt battery tested'), 'tested in October');
});
