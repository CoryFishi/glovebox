import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAMES } from '../src/core/codes.ts';
import { demoRecords } from '../src/core/demo.ts';
import { BODIES, CHOICES, choiceOf, drawnAs, driveOf, ENGINES, guessLooks, looksOf, PAINTS, type Looks } from '../src/core/looks.ts';
import { partsOf } from '../src/core/parts.ts';
import { placeAt, placesOf, problemsOf, systemsNow, TESTS, type Problem } from '../src/core/places.ts';
import { carNow } from '../src/core/now.ts';
import { decodeReadiness } from '../src/core/readings.ts';
import { carsIn, recordId, type CheckUp } from '../src/core/records.ts';
import { carReport } from '../src/core/report.ts';
import { STORIES } from '../src/core/stories.ts';

const paint = '#b4b8bb';
const everyCar: Looks[] = BODIES.flatMap((body) => ENGINES[body].map((engine) => ({ body, engine, paint })));
const four: Looks = { body: 'sedan', engine: 'four', paint };
const six: Looks = { body: 'suv', engine: 'six', paint };
const eight: Looks = { body: 'pickup', engine: 'eight', paint };
const hybrid: Looks = { body: 'sedan', engine: 'hybrid', paint };

const list = (codes: string[]) => codes.map((code) => ({ code, computer: '7E8' }));
const read = (averages: Record<string, number>): CheckUp['readings'] =>
  Object.fromEntries(Object.entries(averages).map(([id, average]) => [id, { average, low: average, high: average }]));

/** A warm, idling car that answered everything and is fine, except for the given codes. */
function visit(stored: string[] = [], changes: Partial<CheckUp> = {}): CheckUp {
  const at = new Date('2026-05-01T12:00:00Z');
  return {
    version: 1, kind: 'check-up', id: recordId('my-car', 'check-up', at), at: at.toISOString(), car: 'my-car',
    pretend: false, vinEnd: '1234', adapter: 'ELM327 V1.5', protocol: '6', standard: 'classic', software: [],
    warningLight: stored.length > 0, codeCount: stored.length, codes: { stored: list(stored), pending: [], permanent: [] }, freezeFrame: null,
    selfTests: Object.fromEntries(Object.values(TESTS).flat().map((name) => [name, true])), engine: 'idling', warm: true, log: [],
    readings: read({ coolant: 90, voltage: 14.1, long_trim_1: 1, long_trim_2: 1 }),
    ...changes,
  };
}
const problems = (checkUp: CheckUp, looks: Looks) => problemsOf(checkUp, [], 'us', looks);
const codesOf = (found: Problem[]) => found.map(({ codes }) => codes.map(({ code }) => code));

test('every part a car has is in exactly one place, and no place is about a part it lacks', () => {
  for (const looks of everyCar) {
    const parts = [...partsOf(looks)];
    assert.deepEqual(placesOf(looks).flatMap((place) => place.parts).sort(), parts.sort(), `${looks.body} ${looks.engine}`);
    for (const part of parts) assert.ok(placeAt(part, looks)?.parts.includes(part), part);
    assert.ok(placesOf(looks).every((place) => place.parts.length > 0));
  }
});

/** The first and the last code of every range in stories.ts, every code with a name, and one with a suffix. */
const everyKind = [...new Set([...STORIES.flatMap(({ codes }) => codes.split(/[ -]/).filter(Boolean)), ...Object.keys(NAMES), 'P0171-2F'])];

test('no code ever disappears', () => {
  for (const looks of everyCar) {
    for (const code of everyKind) assert.deepEqual(codesOf(problems(visit([code]), looks)), [[code]]);
    assert.deepEqual(codesOf(problems(visit(everyKind), looks)).flat().sort(), [...everyKind].sort());
  }
  const lists = { stored: list(['P0171', 'P0456']), pending: list(['P0171', 'P0302']), permanent: list(['P0302', 'P0442']) };
  assert.deepEqual(codesOf(problems(visit([], { codes: lists }), four)).flat().sort(), ['P0171', 'P0302', 'P0442', 'P0456']);
});

test('nothing points to a part the car does not have', () => {
  const readings = [
    visit([], { readings: read({ coolant: 118, voltage: 11.9, long_trim_1: 20, long_trim_2: -20 }) }),
    visit([], { readings: read({ voltage: 15.8 }) }),
    visit([], { readings: read({ plug_voltage: 11.6 }), engine: 'off' }),
  ];
  for (const looks of everyCar) {
    const has = partsOf(looks);
    for (const { id, main, suspects } of [...everyKind.map((code) => visit([code])), ...readings].flatMap((checkUp) => problems(checkUp, looks))) {
      for (const place of [main, ...suspects.map((suspect) => suspect.place)]) {
        const drawn = !place || (place.parts.length > 0 && place.parts.every((part) => has.has(part)));
        assert.ok(drawn, `${id} points to "${place?.name}" in a ${looks.body} ${looks.engine}`);
      }
      if (looks.engine === 'hybrid') assert.doesNotMatch(suspects.map(({ text }) => text).join(), /alternator|drive belt|starter/, id);
    }
  }
});

test('only a hybrid hears how to check something in a hybrid', () => {
  for (const looks of everyCar) {
    const checks = everyKind.flatMap((code) => problems(visit([code]), looks)).flatMap(({ suspects }) => suspects.flatMap(({ check }) => check ?? []));
    if (looks.engine !== 'hybrid') assert.deepEqual(checks.filter((check) => /hybrid/i.test(check)), [], `${looks.body} ${looks.engine}`);
    else for (const about of ['In a hybrid, leave this to a shop', 'In a hybrid, that can be normal']) assert.ok(checks.some((check) => check.includes(about)), about);
  }
});

test('silence is never told as good news', () => {
  const unanswered = (missing: 'stored' | 'pending') => visit([], { codes: { stored: [], pending: [], permanent: [], [missing]: null } });
  const unclear: [why: string, checkUp: CheckUp][] = [
    ['no answer about stored codes', unanswered('stored')],
    ['no answer about pending codes', unanswered('pending')],
    ['more codes than arrived', visit([], { codeCount: 1 })],
    ['a warning light without a code', visit([], { warningLight: true })],
    ['a code only the maker knows', visit(['P1101'])],
  ];
  for (const looks of everyCar) {
    const quiet = (checkUp: CheckUp) => systemsNow(checkUp, [], 'us', looks).filter(({ state }) => state === 'quiet').map(({ id }) => id);
    assert.equal(quiet(visit()).length, looks.engine === 'hybrid' ? 8 : 7, 'a car that is fine');
    for (const [why, checkUp] of unclear) assert.deepEqual(quiet(checkUp), [], why);
  }

  const unsure = (changes: Partial<CheckUp>) =>
    systemsNow(visit([], changes), [], 'us', six).filter(({ state }) => state === 'no-answer').map(({ id }) => id);
  assert.deepEqual(unsure({ selfTests: null }), ['engine', 'air', 'fuel', 'exhaust', 'cooling']);
  assert.deepEqual(unsure({ selfTests: { Misfires: true, 'Catalytic converter': false } }), ['exhaust']);
  assert.deepEqual(unsure({ readings: {} }), ['cooling', 'electrical']);
  assert.deepEqual(unsure({ engine: 'unknown' }), ['electrical']);

  // A code that could be about several systems leaves only those in doubt.
  const doubted = (code: string) =>
    systemsNow(visit([code]), [], 'us', six).filter(({ text }) => text === 'One code could belong here').map(({ id }) => id);
  assert.deepEqual(doubted('P01FF'), ['air', 'fuel', 'exhaust']);
  assert.deepEqual(doubted('P04FF'), ['fuel', 'exhaust']);
  assert.deepEqual(doubted('P05FF'), ['air', 'electrical', 'transmission']);

  // A standard adapter sees little of these, even in a car that is fine.
  for (const { id, text } of systemsNow(visit(), [], 'us', hybrid)) {
    if (id === 'transmission' || id === 'hybrid') assert.match(text, /few faults show up here/);
  }
});

test('every self-test a car can report counts for a system', () => {
  const [gasoline, diesel] = [0x07, 0x0f].map((kind) => Object.keys(decodeReadiness([0, kind, 0xff, 0xff])?.tests ?? {}));
  assert.ok(gasoline && diesel);
  assert.deepEqual([...new Set(Object.values(TESTS).flat())].sort(), [...new Set([...gasoline, ...diesel])].sort());
});

test('codes that tell one story are one problem, the most serious first', () => {
  const lean = visit(['P0171', 'P0174'], { readings: read({ long_trim_1: 21, long_trim_2: 14 }) });
  assert.deepEqual(problems(lean, six).map(({ title }) => title), ['Engine runs lean']);
  assert.deepEqual(codesOf(problems(visit(['P0442', 'P0456', 'P0300', 'P0302', 'P0303']), four)), [['P0300', 'P0302', 'P0303'], ['P0442', 'P0456']]);
  const [worst] = problems(visit(['P0442', 'P0302'], { readings: read({ coolant: 118 }) }), four);
  assert.deepEqual([worst?.id, worst?.driving?.advice], ['overheating', 'stop']);
});

test('the right cylinder lights up, or all of them if the car has to be asked', () => {
  const [row] = problems(visit(['P0302', 'P0303']), four);
  assert.deepEqual(row?.main?.parts, ['coil-2', 'coil-3']);
  assert.deepEqual(problems(visit(['P0302']), hybrid)[0]?.title, 'Cylinder 2 misfires');
  const [v6] = problems(visit(['P0302']), six);
  assert.equal(v6?.main?.parts.length, 6);
  assert.match(v6?.note ?? '', /look up the order of yours to find number 2/);
  assert.match(problems(visit(['P0310', 'P0308', 'P0302']), eight)[0]?.note ?? '', /numbers 2, 8 and 10/);
  assert.match(problems(visit(['P0420']), six)[0]?.note ?? '', /Bank 1 is the side of the engine with cylinder 1/);
});

test('a code that only waits to be cleared gives no advice about driving', () => {
  const waiting = visit([], { codes: { stored: [], pending: [], permanent: list(['P0302']) } });
  assert.deepEqual(problems(waiting, four).map(({ driving }) => driving), [null]);
  assert.equal(problems(visit(['P0302']), four)[0]?.driving?.advice, 'soon');
});

test('a fuel cap is no suspect when vapor flows by itself', () => {
  const suspects = (code: string) => problems(visit([code]), six)[0]?.suspects.map(({ place }) => place?.id) ?? [];
  assert.equal(suspects('P0496')[0], 'purge-valve');
  assert.ok(!suspects('P0496').includes('fuel-cap') && !suspects('P0497').includes('fuel-cap'));
  assert.equal(suspects('P0456')[0], 'fuel-cap');
});

test('the pretend cars point to the right place, for the owner and for Claude', async () => {
  const records = await demoRecords(new Date('2026-12-27T12:00:00'));
  const stories = carsIn(records).map((car) => {
    const now = carNow(car, records, 'us', '2026-12-27');
    return { car, found: now.problems, report: carReport(now, 'us') };
  });
  const torrent = stories.find(({ car }) => car.name.includes('Torrent'));
  const civic = stories.find(({ car }) => car.name.includes('Civic'));
  assert.deepEqual(torrent?.found.map(({ title, main }) => [title, main?.name]), [['Engine runs lean', 'Intake hose']]);
  assert.match(torrent?.report ?? '', /not a diagnosis\):\n1\. Engine runs lean \(P0171\): intake hose\..*\n {3}Usual suspects, the easiest to check first:\n {3}1\. Loose or cracked hose .+ How to check: With the car off/);
  assert.deepEqual(civic?.found, []);
  assert.doesNotMatch(civic?.report ?? '', /Usual suspects/);
});

test('names lead to the right body and engine', () => {
  const cars = {
    '2008 Pontiac Torrent': 'suv six',
    '2026 Honda Civic Hybrid': 'sedan hybrid',
    'F-150': 'pickup eight',
    'ford f150 v6': 'pickup six',
    'Jeep Grand Cherokee': 'suv six',
    'Ford Explorer Sport Trac': 'pickup six',
    'Chevy Silverado 1500': 'pickup eight',
    '2015 odyssey': 'minivan six',
    Prius: 'hatchback hybrid',
    'my old Golf': 'hatchback four',
    'Lexus RX350': 'suv six',
    '2009 Chevy Equinox': 'suv six',
    '2015 Chevy Equinox': 'suv four',
    'Dad’s truck': 'pickup eight',
    Betsy: 'sedan four',
    'Tesla Model 3': 'sedan electric',
    'BMW i4': 'sedan electric',
    'BMW i3 REx': 'hatchback hybrid',
    '2024 Ford Mustang Mach-E': 'suv electric',
    'Electric blue Mustang': 'coupe six',
    'Mazda MX-5 Miata': 'convertible four',
    'Ford Mustang convertible': 'convertible six',
    'Volvo V60': 'wagon four',
    '2019 Ford Transit': 'van six',
    '2020 Ford Transit Connect': 'van six',
    '2014 VW Jetta TDI': 'sedan diesel',
    'Ram 2500 Cummins': 'pickup diesel',
    'Toyota RAV4 Prime': 'suv hybrid',
    '2022 Ford Maverick Hybrid': 'pickup hybrid',
    'Hyundai Kona Electric': 'suv electric',
    '1999 Ford F-150 Lightning': 'pickup eight',
    '2023 Ford F-150 Lightning': 'pickup electric',
    '2017 Audi A3 e-tron': 'hatchback hybrid',
    'Audi e-tron GT': 'sedan electric',
    'Polestar 1': 'coupe hybrid',
  };
  const guessed = Object.keys(cars).map((name) => [name, `${guessLooks(name).body} ${driveOf(guessLooks(name))}`]);
  assert.deepEqual(Object.fromEntries(guessed), cars);
  assert.notEqual(guessLooks('2008 Pontiac Torrent').paint, guessLooks('2026 Honda Civic Hybrid').paint);
});

test('a car is electric if the owner says so, or else if its name does', () => {
  const paint = '#123456';
  const drawn = { body: 'sedan', engine: 'hybrid', paint };
  const driveIn = (name: string, looks: { body: string; engine: string; paint: string; electric?: boolean }) => driveOf(looksOf({ name, looks }));
  assert.equal(driveIn('Tesla Model 3', drawn), 'electric', 'saved by a version that didn’t ask');
  assert.equal(driveIn('Tesla Model 3', { ...drawn, electric: false }), 'hybrid');
  assert.equal(driveIn('Tesla Model 3', { ...drawn, engine: 'four' }), 'four', 'chosen by hand in such a version');
  assert.equal(driveIn('Betsy', drawn), 'hybrid');
  assert.deepEqual(looksOf({ name: 'Betsy', looks: { body: 'pickup', engine: 'eight', paint, electric: true } }), { body: 'pickup', engine: 'six', paint, electric: true });
});

test('the engine in the car is kept where the picture has another one', () => {
  for (const body of BODIES) {
    for (const choice of CHOICES) {
      const looks = drawnAs(body, choice);
      assert.ok(ENGINES[body].includes(looks.engine), `${choice} in a ${body}`);
      assert.equal(choiceOf(looks), choice);
      assert.deepEqual(looksOf({ name: 'Tesla Model 3', looks: { electric: false, body, ...looks, paint: '#123456' } }), { body, ...looks, paint: '#123456' });
    }
  }
  assert.deepEqual(drawnAs('pickup', 'diesel'), { engine: 'eight', power: 'diesel' });
  assert.deepEqual(drawnAs('sedan', 'diesel'), { engine: 'four', power: 'diesel' });
  assert.deepEqual(drawnAs('sedan', 'six'), { engine: 'six' });
});

test('a color in the name is the paint', () => {
  const paintOf = (name: string) => PAINTS.find(({ color }) => color === guessLooks(name).paint)?.name;
  assert.deepEqual(['my light blue Civic', 'grey Golf', 'Blue Civic', 'burgundy Buick'].map(paintOf), ['Light blue', 'Gray', 'Blue', 'Burgundy']);
});

test('a car is always one that can be drawn', () => {
  for (const body of ['truck', 'van', 'wagon', 'coupe', 'SUV', '']) {
    for (const engine of ['hybrid', 'V8', 'V6', 'i4', '']) {
      const looks = guessLooks(`${body} ${engine}`);
      assert.ok(ENGINES[looks.body].includes(looks.engine), `"${body} ${engine}"`);
    }
  }
  const chosen = (looks: { body: string; engine: string; paint: string }) => looksOf({ name: 'F-150', looks });
  assert.deepEqual(chosen({ body: 'boat', engine: 'steam', paint: 'url(x)' }), guessLooks('F-150'));
  assert.deepEqual(chosen({ body: 'hatchback', engine: 'eight', paint: '#123456' }), { body: 'hatchback', engine: 'four', paint: '#123456' });
  assert.deepEqual(chosen({ body: 'minivan', engine: 'hybrid', paint: '#123456' }), { body: 'minivan', engine: 'hybrid', paint: '#123456' });
});
