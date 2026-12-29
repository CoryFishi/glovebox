import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rank } from '../src/core/find.ts';
import { jobOf, jobsFor } from '../src/core/jobs.ts';
import { BODIES, CHOICES, drawnAs, driveOf, type Looks } from '../src/core/looks.ts';
import { placesOf } from '../src/core/places.ts';
import { causesFor as causesTold, findSymptoms, symptomOf, symptomsFor, SYMPTOM_GROUPS, type Symptom } from '../src/core/symptoms.ts';

const paint = '#b4b8bb';
const everyCar: Looks[] = BODIES.flatMap((body) => CHOICES.map((choice) => ({ body, ...drawnAs(body, choice), paint })));
/** The first suspect is written for these. In an electric car or a diesel, the next one can come first. */
const withEngine = everyCar.filter((looks) => !['electric', 'diesel'].includes(driveOf(looks)));
const gasoline = { body: 'sedan', engine: 'four' } as const;
const hybrid = { body: 'sedan', engine: 'hybrid' } as const;

const everySymptom = [...new Set(everyCar.flatMap(symptomsFor))];
const idsOf = (symptoms: Symptom[]) => symptoms.map(({ id }) => id);

/** What the page shows for a car, as it stands in the list. */
function causesFor({ causes }: Symptom, looks: Looks) {
  const told = causesTold({ causes } as Symptom, looks).map(({ text }) => text);
  return causes.filter(({ text }) => told.includes(text));
}

test('every symptom has two to five causes in every car that can have it', () => {
  for (const looks of everyCar) {
    for (const symptom of symptomsFor(looks)) {
      const count = causesFor(symptom, looks).length;
      assert.ok(count >= 2 && count <= 5, `${symptom.id} has ${count} in a ${looks.body} ${looks.engine}`);
    }
  }
});

test('what to check first is in every car that can have the symptom', () => {
  for (const looks of withEngine) {
    for (const symptom of symptomsFor(looks)) {
      const shown = causesFor(symptom, looks);
      const drawn = (causes: Symptom['causes']) => causes.find(({ place }) => place !== null)?.place;
      assert.equal(shown[0], symptom.causes[0], `${symptom.id} in a ${looks.body} ${looks.engine}`);
      assert.equal(drawn(shown), drawn(symptom.causes), `${symptom.id} lights up another place in a ${looks.body} ${looks.engine}`);
    }
  }
});

test('a cause is only shown at a place that the car has, and a diesel hears nothing about sparks', () => {
  for (const looks of everyCar) {
    const has = new Set(placesOf(looks).map(({ id }) => id));
    for (const symptom of symptomsFor(looks)) {
      for (const { text, place } of causesTold(symptom, looks)) {
        assert.ok(place === null || has.has(place), `${text} in a ${looks.body} ${driveOf(looks)}`);
        if (driveOf(looks) === 'diesel') assert.doesNotMatch(text, /spark|ignition coil|octane/i, symptom.id);
      }
    }
  }
});

test('a job that may help is one the car can need', () => {
  for (const looks of everyCar) {
    const possible = new Set(jobsFor(looks).map(({ id }) => id));
    for (const symptom of symptomsFor(looks)) {
      for (const { text, job } of causesFor(symptom, looks)) {
        if (job) assert.ok(jobOf(job) && possible.has(job), `${job} for "${text}" of ${symptom.id} in a ${looks.body} ${looks.engine}`);
      }
    }
  }
});

test('only a hybrid or an electric car hears what is different there, and a hybrid hears all of it', () => {
  for (const looks of everyCar) {
    for (const symptom of symptomsFor(looks)) {
      const told = causesTold(symptom, looks);
      const said = (causes: Symptom['causes']) => causes.map(({ text, check }) => [text, check]);
      if (['electric', 'hybrid'].includes(driveOf(looks))) assert.deepEqual(said(told), said(causesFor(symptom, looks)), symptom.id);
      else for (const { text, check } of told) assert.doesNotMatch(`${text} ${check ?? ''}`, /hybrid|electric car/i, `${symptom.id} in a ${looks.body} ${looks.engine}`);
      for (const { check } of told) if (check !== undefined) assert.match(check, /^[A-Z].*\.$/, symptom.id);
    }
  }
});

test('no symptom is there twice, and every group has some', () => {
  const names = everySymptom.map(({ name }) => name);
  assert.deepEqual(names.filter((name, at) => names.indexOf(name) !== at), []);
  for (const symptom of everySymptom) {
    assert.equal(symptomOf(symptom.id), symptom);
    const causes = symptom.causes.map(({ text }) => text);
    assert.equal(new Set(causes).size, causes.length, `${symptom.id} has a cause twice`);
  }
  const groups = SYMPTOM_GROUPS.map(([id]) => id);
  for (const looks of everyCar) {
    const order = symptomsFor(looks).map(({ group }) => groups.indexOf(group));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'in the order of the groups');
    for (const group of groups) assert.ok(symptomsFor(looks).filter((symptom) => symptom.group === group).length >= (looks.electric ? 1 : 4), group);
  }
  assert.equal(symptomOf('from-a-newer-version'), null);
});

test('texts are set like the rest of the app, and nobody is told what to buy', () => {
  for (const { id, name, means, causes, driving } of everySymptom) {
    for (const text of [name, means, driving?.text ?? '', ...causes.flatMap((cause) => [cause.text, cause.check ?? ''])]) {
      assert.doesNotMatch(text, /['"]| {2}|^ | $/, `${id}: ${text}`);
      assert.doesNotMatch(text, /\b(replace|buy)\b/i, `${id}: ${text}`);
    }
    for (const text of [means, driving?.text, ...causes.map(({ check }) => check)]) {
      if (text !== undefined) assert.match(text, /^[A-Z].*[.]$/, `${id}: ${text}`);
    }
    for (const text of [name, ...causes.map((cause) => cause.text)]) assert.match(text, /^[A-Z].*[^.]$/, `${id}: ${text}`);
  }
});

test('where driving on is dangerous, the text says so', () => {
  for (const { id, driving } of everySymptom) {
    if (driving?.advice === 'stop') assert.match(driving.text, /\bstop\b|don’t drive/i, id);
  }
  const dangerous = [
    'soft-pedal', 'gas-pedal-sticks', 'check-engine-flashing', 'oil-light', 'brake-light', 'temperature-light', 'steam', 'leak-fuel', 'leak-brake', 'smell-fuel', 'smell-burning', 'smell-exhaust',
  ];
  for (const id of dangerous) assert.equal(symptomOf(id)?.driving?.advice, 'stop', id);
});

test('a hybrid has no belt that squeals, and only a hybrid warns about its electric side', () => {
  assert.deepEqual(idsOf(symptomsFor(gasoline)).filter((id) => !idsOf(symptomsFor(hybrid)).includes(id)), ['belt-squeal']);
  assert.deepEqual(idsOf(symptomsFor(hybrid)).filter((id) => !idsOf(symptomsFor(gasoline)).includes(id)), ['hybrid-warning']);
});

test('an electric car has no symptom that only an engine can have', () => {
  const ids: string[] = idsOf(symptomsFor({ body: 'suv', engine: 'hybrid', electric: true }));
  const has = (...wanted: string[]) => wanted.filter((id) => ids.includes(id));
  assert.deepEqual(has('check-engine', 'oil-light', 'smoke-white', 'leak-oil', 'smell-fuel', 'smell-exhaust', 'stalls-stopped', 'no-start-click'), []);
  assert.deepEqual(has('smell-burning', 'soft-pedal', 'brake-squeal', 'battery-dead').length, 4);
});

test('what owners type finds the right symptom', () => {
  const phrases = {
    'squeeking brakes': 'brake-squeal',
    'wont start click': 'no-start-click',
    'smells like eggs': 'smell-eggs',
    'check engine blinking': 'check-engine-flashing',
    'my car shakes when i brake': 'brake-shake',
    'AC blows warm air': 'ac-warm',
    'white smoke from tailpipe': 'smoke-white',
    'steering wheel shakes at 60 mph': 'speed-shake',
    'transmision slipping': 'rough-shifts',
    'dead battery in the morning': 'battery-dead',
    'green stuff leaking': 'leak-coolant',
    'temp gauge high': 'temperature-light',
    'turns over but wont start': 'no-start-cranks',
    'blinker fast': 'light-out',
    'loses power going uphill': 'no-power',
    'brake pedal goes to the floor': 'soft-pedal',
    'gas pedal stuck': 'gas-pedal-sticks',
    'gas smell': 'smell-fuel',
    'heater blows cold air': 'heat-cold',
    'dies at red lights': 'stalls-stopped',
    'oil leak': 'leak-oil',
    'air bag light': 'airbag-light',
    'whining noise when i turn the wheel': 'steering-whine',
    'wind noise on the highway': 'wind-noise',
    'whistling when i drive fast': 'wind-noise',
  };
  for (const [text, id] of Object.entries(phrases)) {
    const best = idsOf(findSymptoms(text, gasoline)).slice(0, 3);
    assert.ok(best.some((found) => found === id), `"${text}" finds ${best.join(', ')} instead of ${id}`);
  }
  assert.deepEqual(findSymptoms('', gasoline), symptomsFor(gasoline));
  assert.deepEqual(findSymptoms(' why does my car… ', gasoline), symptomsFor(gasoline), 'nothing said yet');
  assert.deepEqual(findSymptoms('pizza', gasoline), []);
});

test('the search works for any list', () => {
  const found = (text: string) => rank(text, ['Change the oil', 'Check the tires', 'Change the tires'], (name) => [[name, 1]]);
  assert.deepEqual(found('tire change'), ['Change the tires', 'Change the oil', 'Check the tires']);
  assert.deepEqual(found('tir'), ['Check the tires', 'Change the tires'], 'while typing');
  assert.deepEqual(found('chnage'), ['Change the oil', 'Change the tires'], 'two letters swapped');
  assert.deepEqual(found('chenging'), ['Change the oil', 'Change the tires'], 'one letter wrong, and another ending');
  assert.deepEqual(found('oli'), [], 'too short to guess');
  for (let length = 2; length < 100; length += 1) {
    const hits = rank('tire', [...Array(length).keys()], (item) => [[item < 2 ? 'tire' : 'oil', item === 0 ? 3 : 1]]);
    assert.deepEqual(hits, [0, 1], `a third of the best is enough in a list of ${length}`);
  }
});
