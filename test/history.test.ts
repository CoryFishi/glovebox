import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changesOf, codesNow, findingsOf, headlineOf, untold } from '../src/core/compare.ts';
import { demoRecords } from '../src/core/demo.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import {
  carId, carsIn, checkUpsOf, filePath, merge, newCar, newNote, parseRecord, recordId, type CheckUp, type GloveboxRecord,
} from '../src/core/records.ts';
import { carReport } from '../src/core/report.ts';

/** A check-up on a day of 2026, with the given averages. */
function visit(day: string, readings: Record<string, number>, changes: Partial<CheckUp> = {}): CheckUp {
  const at = new Date(`2026-${day}T12:00:00Z`);
  return {
    version: 1, kind: 'check-up', id: recordId('my-car', 'check-up', at), at: at.toISOString(), car: 'my-car',
    pretend: false, vinEnd: '1234', adapter: 'ELM327 V1.5', protocol: '6', standard: 'classic', software: ['A1234567'],
    warningLight: false, codeCount: 0, codes: { stored: [], pending: [], permanent: [] }, freezeFrame: null,
    selfTests: { Misfires: true, 'Catalytic converter': true, 'Fuel vapor system': true }, engine: 'idling', warm: true, log: [],
    ...changes,
    readings: Object.fromEntries(Object.entries(readings).map(([id, average]) => [id, { average, low: average, high: average }])),
  };
}
const codes = (...stored: string[]) => ({ codes: { stored: stored.map((code) => ({ code, computer: '7E8' })), pending: [], permanent: [] } });
const texts = (now: CheckUp, ...earlier: CheckUp[]) => findingsOf(now, earlier, 'us').map(({ text, look }) => (look ? '! ' : '') + text);

test('normal scatter is not a change', () => {
  assert.deepEqual(changesOf(visit('05-01', { long_trim_1: 3.9, rpm: 700 }), [visit('04-01', { long_trim_1: 1.6, rpm: 655 })]), []);
});

test('a slow creep is found, even though each step is small', () => {
  const history = [visit('04-01', { long_trim_1: 7.8 }), visit('03-01', { long_trim_1: 4.7 }), visit('02-01', { long_trim_1: 1.6 })];
  const [change] = changesOf(visit('05-01', { long_trim_1: 9.4 }), history);
  assert.deepEqual([change?.id, change?.before, change?.now, change?.steps, change?.from.at.slice(0, 10)], ['long_trim_1', 1.6, 9.4, 4, '2026-02-01']);
});

test('a creep starts where the reading turned around', () => {
  const history = [visit('04-01', { long_trim_1: 8 }), visit('03-01', { long_trim_1: 2 }), visit('02-01', { long_trim_1: 15 })];
  const [change] = changesOf(visit('05-01', { long_trim_1: 12 }), history);
  assert.deepEqual([change?.before, change?.steps], [2, 3]);
});

test('readings only compare when the engine was doing the same', () => {
  const now = visit('05-01', { air_flow: 4 });
  assert.deepEqual(changesOf(now, [visit('04-01', { air_flow: 20 }, { engine: 'driving' }), visit('03-01', { air_flow: 9 }, { warm: false })]), []);
  assert.equal(changesOf(now, [visit('04-01', { air_flow: 20 }, { engine: 'driving' }), visit('03-01', { air_flow: 8 })])[0]?.before, 8);
});

test('a code keeps the day it was first seen, unless it was away', () => {
  const history = [visit('04-01', {}, codes('P0171')), visit('03-01', {}, codes('P0171', 'P0420')), visit('02-01', {}), visit('01-01', {}, codes('P0171'))];
  const [lean] = codesNow(visit('05-01', {}, codes('P0171')), history);
  assert.equal(lean?.since.slice(0, 10), '2026-03-01');
});

test('a code that went away is mentioned, but not if the car did not answer', () => {
  const before = visit('04-01', {}, codes('P0171'));
  assert.deepEqual(texts(visit('05-01', {}), before), ['P0171 is gone. It was there on Apr 1, 2026.']);
  assert.deepEqual(texts(visit('05-01', {}, { codes: { stored: null, pending: [], permanent: [] } }), before), []);
});

test('silence about codes counts, except about a kind the car is too old for', () => {
  const silent = (car: string) => untold(visit('05-01', {}, { car, codes: { stored: null, pending: [], permanent: null } }));
  assert.deepEqual(silent('2008-pontiac-torrent'), ['stored']);
  assert.deepEqual(silent('my-2009-torrent'), ['stored']);
  for (const car of ['2010-honda-civic', '2026-honda-civic-hybrid', 'betsy']) assert.deepEqual(silent(car), ['stored', 'permanent'], car);
  assert.deepEqual(untold(visit('05-01', {})), []);
});

test('notices that codes were cleared or the battery was off', () => {
  const cleared = /codes were cleared or the battery was disconnected/;
  const before = visit('04-01', { warmups_since_clear: 90 });
  assert.match(texts(visit('05-01', { warmups_since_clear: 3 }), before).join(), cleared);
  assert.doesNotMatch(texts(visit('05-01', { warmups_since_clear: 95 }), before).join(), cleared);
  const restarted = visit('05-01', {}, { selfTests: { Misfires: true, 'Catalytic converter': false, 'Fuel vapor system': false } });
  assert.match(texts(restarted, before).join(), cleared);
});

test('rules of thumb', () => {
  const look = (readings: Record<string, number>, changes: Partial<CheckUp> = {}) => texts(visit('05-01', readings, changes)).join();
  assert.match(look({ long_trim_1: 8, short_trim_1: 4 }), /^! The engine corrects its fuel by \+12\.0% on bank 1.*extra air/);
  assert.match(look({ long_trim_2: -13, short_trim_2: 1 }), /−12\.0% on bank 2.*too much fuel/);
  assert.equal(look({ long_trim_1: 8, short_trim_1: -4 }), '');
  assert.equal(look({ long_trim_1: 20 }, { engine: 'off' }), '');
  assert.match(look({ coolant: 118 }), /244 °F, which is too hot/);
  assert.match(look({ voltage: 11.9 }), /may not be charging/);
  assert.equal(look({ voltage: 12.4 }, { engine: 'off' }), '');
  assert.match(look({ plug_voltage: 11.6 }, { engine: 'off' }), /battery is low: 11\.6 V/);
  assert.match(look({ voltage: 15.8 }), /more than its battery should get/);
  assert.match(look({}, { codeCount: 2, ...codes('P0171') }), /says it has 2 stored codes, but 1 could be read/);
});

test('the headline', () => {
  const headline = (now: CheckUp, ...earlier: CheckUp[]) => headlineOf(now, earlier, 'us').text;
  assert.equal(headline(visit('05-01', {})), 'No codes, nothing unusual');
  assert.equal(headline(visit('05-01', {}, { warningLight: true, ...codes('P0171', 'P0420') })), '2 stored codes, warning light on');
  assert.equal(headline(visit('05-01', {}, { warningLight: true })), 'Warning light on, but no stored code');
  assert.equal(headline(visit('05-01', {}, { codes: { stored: null, pending: null, permanent: null } })), 'The car didn’t say if it has codes');
  assert.equal(headline(visit('05-01', { long_trim_1: 12 })), 'No codes, but something needs a look');
  assert.equal(headline(visit('05-01', { air_flow: 3 }), visit('04-01', { air_flow: 5 })), 'No codes, but one reading has moved');
});

test('records from two devices come together', () => {
  const [car, first, second] = [newCar('My car', new Date('2026-01-01')), visit('02-01', {}), visit('03-01', {})];
  const renamed = { ...car, name: 'My CAR', at: '2026-04-01T00:00:00.000Z' };
  const all = merge([car, first], [renamed, first, second]);
  assert.equal(all.length, 3);
  assert.equal(carsIn(all)[0]?.name, 'My CAR');
  assert.deepEqual(merge([renamed], [car]), [renamed]);
  assert.deepEqual(checkUpsOf(all, 'my-car').map(({ at }) => at.slice(0, 10)), ['2026-03-01', '2026-02-01']);
});

test('names become ids that are safe as folder names', () => {
  assert.equal(carId('  2008 Pontiac Torrent '), '2008-pontiac-torrent');
  assert.equal(carId('Citroën 2CV'), 'citroen-2cv');
  assert.equal(carId('???'), 'car');
  const path = (car: string) => filePath(newNote(car, 'text', 'owner', new Date('2026-05-01T10:11:12.345Z')));
  assert.deepEqual(path('my-car'), ['my-car', '20260501T101112Z-note.json']);
  for (const car of ['../../evil', '..', 'C:\\evil', '/etc']) {
    for (const part of path(car)) assert.match(part, /^[A-Za-z0-9-]+(\.json)?$/, car);
  }
});

test('damaged and foreign files are refused', () => {
  assert.equal(parseRecord({ kind: 'check-up' }), null);
  assert.equal(parseRecord(null), null);
  assert.equal(parseRecord({ ...visit('05-01', {}), vinEnd: 'PRETENDCAR0001234' }), null);
  assert.ok(parseRecord(JSON.parse(JSON.stringify(visit('05-01', {})))));
});

test('the pretend cars tell the story they are made for', async () => {
  const records: GloveboxRecord[] = await demoRecords(new Date('2026-12-27T12:00:00'));
  const [civic, torrent] = carsIn(records).map((car) => carNow(car, records, 'us', '2026-12-27')).reverse();
  assert.ok(civic && torrent);
  const story = ({ checkUps }: CarNow) => checkUps.map((checkUp, index) => headlineOf(checkUp, checkUps.slice(index + 1), 'us').text);
  assert.deepEqual(story(torrent), ['1 stored code, warning light on', '1 pending code, no warning light yet', 'No codes, nothing unusual', 'No codes, nothing unusual']);
  assert.deepEqual(story(civic), ['No codes, nothing unusual', 'No codes, nothing unusual', 'No codes, nothing unusual']);

  const report = carReport(torrent, 'us', { ask: true });
  for (const part of ['pretend car', 'P0171 (stored, first seen Nov 12, 2026)', 'over 4 check-ups', 'Engine air filter replaced', 'airbag']) {
    assert.ok(report.includes(part), part);
  }
  assert.ok(!report.includes('1234'), 'not even the end of the VIN is in the report');
  assert.match(carReport(civic, 'metric'), /software in the car’s computers has changed/);
});
