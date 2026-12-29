import { addDays, dayOf } from './days.ts';
import { newEntry, newNote, type Entry, type EntryOf, type Filled, type Plan, type Todo } from './records.ts';

/** What the owners of the two pretend cars wrote down. It tells the same story as their check-ups. */

/** Writes entries as their owner did, that many days ago. */
interface Pen {
  log: <K extends 'work' | 'noticed' | 'asked' | 'fuel'>(kind: K, daysAgo: number, filled: Omit<Filled<K>, 'by' | 'on' | 'odometer'>) => EntryOf<K>;
  note: (daysAgo: number, text: string) => Entry;
  todo: (daysAgo: number, filled: Omit<Filled<'to-do'>, 'by'>) => Todo;
  plan: (daysAgo: number, filled: Filled<'plan'>) => Plan;
  /** The day that many days ago, or still to come if it is negative. */
  day: (daysAgo: number) => string;
}

/** `odometer` is in kilometers. */
function penOf(car: string, now: Date, odometer: (daysAgo: number) => number): Pen {
  const today = dayOf(now);
  const day = (daysAgo: number) => addDays(today, -daysAgo);
  const moment = (daysAgo: number, hour = 19) => new Date(`${day(daysAgo)}T${hour}:05:00`);
  return {
    day,
    log: (kind, daysAgo, filled) => newEntry(kind, car, { by: 'owner', on: day(daysAgo), odometer: Math.round(odometer(daysAgo)), ...filled } as unknown as Filled<typeof kind>, moment(daysAgo)),
    note: (daysAgo, text) => newNote(car, text, 'owner', moment(daysAgo, 20)),
    todo: (daysAgo, filled) => newEntry('to-do', car, { by: 'owner', ...filled }, moment(daysAgo, 21)),
    plan: (daysAgo, filled) => newEntry('plan', car, filled, moment(daysAgo, 12)),
  };
}

const dollars = (amount: number) => ({ amount, currency: 'USD' });
const GARAGE = { doneBy: 'shop', shop: 'Corner Garage' } as const;
const MINE = { doneBy: 'owner' } as const;

/** 25 miles a day, and at 116,800 today. */
const torrentKm = (daysAgo: number) => 187_970 - 40 * daysAgo;

/** The air filter was changed 121 days ago, and the hose never went back on properly. Since then it hisses and drinks. */
export function torrentLog(car: string, now: Date): Entry[] {
  const { log, note, todo, plan, day } = penOf(car, now, torrentKm);
  const squeal = log('noticed', 566, { symptom: 'brake-squeal', text: 'Mostly in the morning.', over: { on: day(549), how: 'fixed' } });
  const tanks = [11.3, 11.1, 11.4, 11.2, 11.5, 11.6, 11.9, 12.2, 12.8, 13.1, 13.4];
  return [
    plan(150, { engine: '3.4', use: 'normal' }),
    log('work', 1570, { jobs: ['battery'], ...MINE, parts: 'ACDelco 75-6YR', cost: dollars(189) }),
    log('work', 950, { jobs: ['coolant', 'transmission-fluid'], ...GARAGE, cost: dollars(318) }),
    log('work', 731, { jobs: ['spark-plugs'], ...MINE, parts: 'ACDelco 41-101', cost: dollars(64.5), text: 'The three at the back took the whole afternoon.' }),
    squeal,
    log('work', 549, { jobs: ['front-pads', 'brake-fluid', 'exhaust-check'], ...GARAGE, cost: dollars(287), fixes: [squeal.id] }),
    log('work', 372, {
      jobs: ['oil', 'tire-rotation', 'brake-check', 'cabin-filter', 'chassis-check', 'cooling-check', 'seat-belts', 'hinges'],
      ...GARAGE, cost: dollars(124), text: 'They say the rear pads have about a third left.',
    }),
    log('work', 246, { jobs: ['underbody'], ...MINE }),
    log('work', 201, { jobs: ['battery-check'], ...MINE, text: '12.6 V in the morning.' }),
    log('work', 188, { jobs: ['oil', 'tire-rotation', 'brake-check'], ...MINE, parts: 'Mobil 1 5W-30, filter PF47', cost: dollars(41.2) }),
    log('work', 121, { jobs: ['air-filter'], ...MINE, parts: 'ACDelco A1627C', cost: dollars(17.9), text: 'Had to pull the intake hose off to get at it.' }),
    log('work', 62, { jobs: ['wipers'], ...MINE, cost: dollars(34) }),
    log('work', 16, { jobs: ['look-over'], ...MINE }),
    log('noticed', 24, { symptom: 'hood-hiss', text: 'At idle, gone when I give it gas.' }),
    log('asked', 9, { codes: ['oil'] }),
    note(33, 'The lock of the rear left door freezes below 20 °F. Lock spray helps.'),
    todo(40, { text: 'Renew the registration', job: 'registration', due: { on: day(-25) } }),
    // The car asked for oil, so the oil and the filter went on the list. The store was out of the filter.
    todo(8, { text: 'Buy engine oil (4.0 qt of SAE 5W-30 that meets GM6094M)', job: 'oil', buy: { supply: 'engine-oil', fits: 'SAE 5W-30 that meets GM6094M' }, done: day(5) }),
    todo(7, { text: 'Buy oil filter (ACDelco PF47)', job: 'oil', buy: { supply: 'oil-filter', fits: 'ACDelco PF47' } }),
    todo(6, { text: 'Buy shop towels', buy: {} }),
    // Twelve days and 480 km each. The tank is full at the start, which is worth an entry too.
    log('fuel', 134, { liters: 51.7, full: true, cost: dollars(43.1) }),
    ...tanks.map((use, index) => log('fuel', 122 - index * 12, { liters: Math.round(48 * use) / 10, full: true, cost: dollars(Math.round(use * 4.8 * (84 + (index % 3) * 2)) / 100) })),
  ];
}

/** As its check-ups read it, and evenly in between. */
function civicKm(daysAgo: number): number {
  const known = [[104, 12], [83, 1210], [39, 3870], [6, 5410], [0, 5690]] as const;
  const next = Math.max(1, known.findIndex(([days]) => days <= daysAgo));
  const [[from, start], [to, end]] = [known[next - 1]!, known[next]!];
  return start + ((from - daysAgo) / (from - to)) * (end - start);
}

/** New, looked after, and with nothing to do but drive. */
export function civicLog(car: string, now: Date): Entry[] {
  const { log, note, todo, plan, day } = penOf(car, now, civicKm);
  const tanks = [5.1, 4.9, 4.7, 4.8, 5, 5.2];
  const fill = (use: number, daysAgo: number) => Math.round(((civicKm(daysAgo) - civicKm(daysAgo + 12)) * use) / 10) / 10;
  return [
    plan(103, { since: day(104), use: 'normal' }),
    log('work', 20, { jobs: ['oil', 'tire-rotation', 'software'], doneBy: 'shop', shop: 'Honda dealer', text: 'First service. They also updated the software.' }),
    log('work', 12, { jobs: ['look-over'], ...MINE }),
    note(97, 'The second key is in the kitchen drawer.'),
    todo(18, { text: 'Ask the dealer about all-weather floor mats' }),
    log('fuel', 88, { liters: 30.1, full: true, cost: dollars(25.6) }),
    // Every twelve days, in liters for 100 km.
    ...tanks.map((use, index) => fill(use, 76 - index * 12)).map((liters, index) => log('fuel', 76 - index * 12, { liters, full: true, cost: dollars(Math.round(liters * 85) / 100) })),
  ];
}
