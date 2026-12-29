import { TESTS } from '../src/core/places.ts';
import { newCar, newEntry, type CarRecord, type CheckUp, type Entry, type EntryKind, type EntryOf, type Filled } from '../src/core/records.ts';

/** Made-up logs for the tests. */

export const TODAY = '2026-12-27';
export const torrent: CarRecord = newCar('2008 Pontiac Torrent');
export const civic: CarRecord = newCar('2026 Honda Civic Hybrid');

const MILE = 1.609344;
export const miles = (count: number) => Math.round(count * MILE * 10) / 10;

type Loose<K extends EntryKind> = Omit<Filled<K>, 'by' | 'on'>;
let second = 0;

/** An entry from the day it is about. Each gets a second of its own, as in the app. */
export function entry<K extends EntryKind>(car: CarRecord, kind: K, on: string, filled: Loose<K>): EntryOf<K> {
  const [year = 2026, month = 1, day = 1] = on.split('-').map(Number);
  second += 1;
  const at = new Date(year, month - 1, day, 12, 0, second);
  const dated = kind !== 'check-up' && kind !== 'to-do' && kind !== 'plan';
  return newEntry(kind, car.id, { by: 'owner', ...(dated && { on }), ...filled } as unknown as Filled<K>, at);
}

const list = (codes: string[]) => codes.map((code) => ({ code, computer: '7E8' }));

/** A warm, idling car that answered everything and is fine, except for the given codes. */
export function checkUp(car: CarRecord, on: string, codes: string[] = [], readings: Record<string, number> = {}): CheckUp {
  const all = { coolant: 90, voltage: 14.1, long_trim_1: 1, long_trim_2: 1, ...readings };
  return entry(car, 'check-up', on, {
    pretend: false, vinEnd: null, adapter: 'ELM327 V1.5', protocol: '6', standard: 'classic', software: [], warningLight: codes.length > 0, codeCount: codes.length,
    codes: { stored: list(codes), pending: [], permanent: [] }, freezeFrame: null, selfTests: Object.fromEntries(Object.values(TESTS).flat().map((name) => [name, true])),
    engine: 'idling', warm: true, log: [],
    readings: Object.fromEntries(Object.entries(all).map(([id, average]) => [id, { average, low: average, high: average }])),
  });
}

/** Newest first, as every function wants them. */
export const newestFirst = (...entries: Entry[]): Entry[] => entries.sort((a, b) => b.id.localeCompare(a.id));
