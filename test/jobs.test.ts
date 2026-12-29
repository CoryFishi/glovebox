import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromKm } from '../src/core/format.ts';
import { JOBS } from '../src/core/job-list.ts';
import { carefulAt, carefulOf, ELECTRIC_CAREFUL, findJobs, HYBRID_CAREFUL, JOB_GROUPS, jobFor, jobOf, jobsFor, thingIn, type Job } from '../src/core/jobs.ts';
import { BODIES, CHOICES, drawnAs, driveOf, type Looks } from '../src/core/looks.ts';
import { placesOf } from '../src/core/places.ts';

const paint = '#b4b8bb';
const everyCar: Looks[] = BODIES.flatMap((body) => CHOICES.map((choice) => ({ body, ...drawnAs(body, choice), paint })));
const all: Job[] = Object.keys(JOBS).flatMap((id) => jobOf(id) ?? []);

const sentencesOf = ({ why, steps, careful }: Job) => [why, ...steps.map(({ text }) => text), ...careful];
const labelsOf = ({ name, done, short, needs, signs }: Job) => [name, done, short, ...needs, ...signs];

test('a job only points to places that every car with this job has', () => {
  for (const looks of everyCar) {
    const has = new Set(placesOf(looks).map(({ id }) => id));
    for (const { id, places, steps } of jobsFor(looks)) {
      for (const place of [...places, ...steps.flatMap((step) => step.place ?? [])]) {
        assert.ok(has.has(place), `${id} points to "${place}" in a ${looks.body} ${driveOf(looks)}`);
      }
    }
  }
});

test('a hybrid has a second coolant, but nobody asks for its belt, alternator or starter', () => {
  const has = (engine: Looks['engine']) => {
    const ids = jobsFor({ body: 'sedan', engine }).map(({ id }) => id);
    return (['belt-check', 'drive-belt', 'hybrid-coolant'] as const).map((id) => ids.includes(id));
  };
  assert.deepEqual([has('four'), has('hybrid')], [[true, true, false], [false, false, true]]);
  for (const job of jobsFor({ body: 'sedan', engine: 'hybrid' })) {
    assert.doesNotMatch([...sentencesOf(job), ...labelsOf(job)].join(' '), /alternator|drive belt|starter/i, job.id);
  }
});

test('a diesel has no spark plugs, and a hybrid pickup keeps its warning about high voltage', () => {
  const idsOf = (choice: 'diesel' | 'six') => jobsFor({ body: 'pickup', ...drawnAs('pickup', choice) }).map(({ id }) => id);
  assert.deepEqual(idsOf('six').filter((id) => !idsOf('diesel').includes(id)), ['spark-plugs', 'throttle-cleaning']);
  assert.ok(!placesOf({ body: 'pickup', ...drawnAs('pickup', 'diesel') }).some(({ id }) => id === 'coils'));
  for (const choice of ['hybrid', 'plug-in'] as const) assert.equal(carefulAt(['engine'], drawnAs('pickup', choice)), HYBRID_CAREFUL);
});

test('an electric car needs nothing that belongs to an engine', () => {
  const car = { body: 'suv', engine: 'hybrid', electric: true } as const;
  const ids: string[] = jobsFor(car).map(({ id }) => id);
  const has = (...wanted: string[]) => wanted.filter((id) => ids.includes(id));
  assert.deepEqual(has('oil', 'oil-top-up', 'air-filter', 'spark-plugs', 'fuel-filter', 'exhaust-check', 'drive-belt', 'coolant', 'transmission-fluid', 'axle-fluid'), []);
  assert.deepEqual(has('tire-rotation', 'brake-fluid', 'cabin-filter', 'battery', 'wipers', 'recall').length, 6);
  assert.equal(carefulOf(jobFor('battery', car)!, car)[0], ELECTRIC_CAREFUL);
  assert.deepEqual(jobFor('oil', car), jobOf('oil'), 'a link from its log still leads somewhere');
});

test('only a hybrid or an electric car hears what is different there, and a hybrid hears all of it', () => {
  for (const looks of everyCar) {
    for (const job of jobsFor(looks)) {
      const said = sentencesOf(job);
      for (const text of said) assert.match(text, /^[A-Z0-9].*\.$/, `${job.id} in a ${looks.body} ${driveOf(looks)}`);
      // There is no picture of a hybrid pickup's own parts, but everything is said.
      if (looks.engine === 'hybrid' && !looks.electric) assert.deepEqual(job, jobOf(job.id));
      else if (driveOf(looks) === 'hybrid') assert.deepEqual(said, sentencesOf(jobOf(job.id)!));
      else if (!looks.electric) assert.doesNotMatch([...said, ...labelsOf(job)].join(' '), /hybrid|electric car/i, job.id);
    }
  }
  const pads = (drive: Pick<Looks, 'engine' | 'electric'>) => jobFor('front-pads', { body: 'sedan', ...drive })!.careful.join(' ').includes('close by themselves');
  assert.deepEqual([pads({ engine: 'four' }), pads({ engine: 'hybrid' }), pads({ engine: 'hybrid', electric: true })], [false, true, true]);
});

test('a job for home can be done from its steps, and a job for a shop says what to ask for', () => {
  for (const { id, effort, needs, steps, careful, signs } of all) {
    if (effort === 'shop') assert.deepEqual([needs, steps, careful.length > 0], [[], [], true], id);
    else assert.ok(steps.length >= 3 && steps.length <= 8, `${id} has ${steps.length} steps`);
    assert.ok(careful.length <= 3, `${id} warns about too much`);
    assert.ok(signs.length > 0, id);
  }
});

test('jobs stand group by group, and no two go by the same name', () => {
  assert.deepEqual([...new Set(all.map(({ group }) => group))], JOB_GROUPS.map(([id]) => id));
  for (const key of ['id', 'name', 'done', 'short'] as const) {
    assert.equal(new Set(all.map((job) => job[key].toLowerCase())).size, Object.keys(JOBS).length, key);
  }
});

test('sentences end with a period, labels don’t, and neither has typewriter quotes', () => {
  for (const text of [HYBRID_CAREFUL, ELECTRIC_CAREFUL, ...all.flatMap(sentencesOf)]) assert.match(text, /^[A-Z0-9][^'"!]+\.$/);
  for (const text of all.flatMap(labelsOf)) assert.match(text, /^[A-Z0-9][^'"!]+[^'"!.\s]$/);
  for (const { id, short, words } of all) {
    assert.ok(short.length <= 24, `"${short}" is too long for a label`);
    assert.ok(words.length > 0 && words.every((word) => word !== '' && word === word.trim().toLowerCase()), id);
  }
});

test('rules of thumb are round in miles, and only for what every car needs', () => {
  for (const { id, every } of all) {
    if (!every) continue;
    const miles = every.km && fromKm(every.km, 'us');
    assert.ok(miles !== undefined || every.months !== undefined, id);
    if (miles !== undefined) assert.ok(miles % 1000 === 0 && miles >= 5_000 && miles <= 60_000, `${id}: every ${miles} miles`);
    if (every.months !== undefined) assert.ok(Number.isInteger(every.months) && every.months >= 1 && every.months <= 60, `${id}: every ${every.months} months`);
  }
  // Nobody can tell from a name whether a car has them, and a plan that is wrong about them costs a lot of money.
  for (const id of ['timing-belt', 'axle-fluid', 'steering-fluid', 'fuel-filter']) assert.equal(jobOf(id)?.every, undefined, id);
});

test('under the hood of a hybrid, the warning about it comes first', () => {
  const warns = (id: string, engine: Looks['engine']) => carefulOf(jobOf(id)!, { engine })[0] === HYBRID_CAREFUL;
  for (const id of ['battery-check', 'oil', 'coolant', 'spark-plugs']) assert.deepEqual([warns(id, 'hybrid'), warns(id, 'four')], [true, false], id);
  for (const id of ['tire-rotation', 'cabin-filter', 'recall', 'timing-belt']) assert.equal(warns(id, 'hybrid'), false, id);
});

test('one place near the high voltage is enough for the warning', () => {
  assert.equal(carefulAt(['tires', 'fuses'], { engine: 'hybrid' }), HYBRID_CAREFUL);
  assert.equal(carefulAt(['tires', 'fuses'], { engine: 'hybrid', electric: true }), ELECTRIC_CAREFUL);
  assert.deepEqual([carefulAt(['tires', 'front-brakes'], { engine: 'hybrid' }), carefulAt([], { engine: 'hybrid' }), carefulAt(['fuses'], { engine: 'four' })], [null, null, null]);
});

test('a job is found by the words of its owner', () => {
  assert.equal(thingIn('put on new wipers').trim().split(/\s+/).join(' '), 'on wipers');
  assert.equal(thingIn('replaced'), 'replaced');
  const first = (text: string) => findJobs(text, { body: 'suv', engine: 'six' })[0]?.id;
  const meant = {
    'new wipers': 'wipers', 'replaced the wiper blades': 'wipers', 'oil change': 'oil', 'added a quart of oil': 'oil-top-up', 'new tires': 'new-tires', 'snow tires on': 'tire-swap',
    'pumped up the tires': 'tire-pressure', 'changed the battery': 'battery', 'tested the battery': 'battery-check', 'new brakes': 'front-pads', 'new belt': 'drive-belt', 'spark plugs': 'spark-plugs',
  };
  for (const [text, id] of Object.entries(meant)) assert.equal(first(text), id, text);
});

test('a job that a newer version added is no error', () => {
  assert.equal(jobOf('something-new'), null);
});
