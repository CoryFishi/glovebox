import { runCheckUp } from './checkup.ts';
import type { Link } from './elm.ts';
import { pretendLink, type PretendCar } from './pretend.ts';
import { carId, newCar, newNote, type GloveboxRecord } from './records.ts';

/**
 * Two made-up histories for trying Glovebox without an adapter. They run
 * through the same code as a real check-up.
 */

interface Story {
  name: string;
  visits: { daysAgo: number; hour: number; car: PretendCar }[];
  notes: { daysAgo: number; text: string }[];
}

/** An intake hose that wasn't put back properly after a new air filter, getting worse. */
function torrent(leak: number, more: Partial<PretendCar>, values: PretendCar['values']): PretendCar {
  return {
    protocol: '6',
    standard: 'classic',
    vin: 'PRETENDCAR0001234',
    software: ['PRETEND-ENGINE-1', 'PRETEND-GEARS-1'],
    light: false,
    codes: { stored: [], pending: [], permanent: [] },
    tests: [0x07, 0x65, 0x00],
    volts: 13.9,
    ...more,
    values: {
      0x04: [22 + leak * 3, 1],
      0x05: [92, 1],
      0x06: [0.8 + leak * 2, 2.5],
      0x07: 1.6 + leak * 15.6,
      0x0b: [33 + leak * 7, 1],
      0x0c: [655 + leak * 30, 10 + leak * 40],
      0x0d: 0,
      0x0e: [17 - leak * 3, 2],
      0x0f: 31,
      0x10: [4.3 - leak * 1.2, 0.1],
      0x11: 15.7,
      0x13: 0x03,
      0x14: [0.45, 0.35],
      0x15: [0.66, 0.05],
      0x1f: 940,
      0x33: 98,
      0x42: [14.1, 0.1],
      ...values,
    },
  };
}

function civic(more: Partial<PretendCar>, values: PretendCar['values']): PretendCar {
  return {
    protocol: '7',
    standard: 'newer',
    vin: 'PRETENDCAR0005678',
    software: ['PRETEND-HYBRID-1'],
    light: false,
    codes: { stored: [], pending: [], permanent: [] },
    tests: [0x07, 0xe5, 0x00],
    volts: 14.2,
    ...more,
    values: {
      0x04: [58, 2],
      0x05: [86, 1],
      0x06: [0.4, 1.5],
      0x07: -0.8,
      0x0b: [71, 2],
      0x0c: [1180, 15],
      0x0d: 0,
      0x0e: [21, 2],
      0x0f: 24,
      0x10: [11.6, 0.3],
      0x11: 24,
      0x1f: 610,
      0x23: [9800, 150],
      0x33: 99,
      0x34: [1, 0.01],
      0x3c: [540, 4],
      0x42: [14.3, 0.05],
      0x44: 1,
      0x5b: [57, 1],
      0x5c: 88,
      ...values,
    },
  };
}

const LEAN = { stored: ['P0171'], pending: ['P0171'], permanent: [] };

const STORIES: Story[] = [
  {
    name: '2008 Pontiac Torrent',
    visits: [
      { daysAgo: 148, hour: 17, car: torrent(0, {}, { 0x21: 0, 0x2f: 62, 0x30: 96, 0x31: 3120, 0x46: 27 }) },
      { daysAgo: 97, hour: 10, car: torrent(0.3, {}, { 0x21: 0, 0x2f: 34, 0x30: 158, 0x31: 5010, 0x46: 21 }) },
      { daysAgo: 45, hour: 18, car: torrent(0.6, { codes: { ...LEAN, stored: [] } }, { 0x21: 0, 0x2f: 71, 0x30: 221, 0x31: 7090, 0x46: 12 }) },
      {
        daysAgo: 4,
        hour: 9,
        car: torrent(
          1,
          {
            light: true,
            codes: LEAN,
            freezeFrame: { code: 'P0171', values: { 0x04: 24, 0x05: 89, 0x06: 7.8, 0x07: 16.4, 0x0b: 39, 0x0c: 702, 0x0d: 0, 0x0e: 14, 0x0f: 18, 0x10: 3.2, 0x11: 15.7 } },
          },
          { 0x21: 38, 0x2f: 48, 0x30: 255, 0x31: 8890, 0x46: 3 },
        ),
      },
    ],
    notes: [{ daysAgo: 121, text: 'Changed the air filter. Had to pull the intake hose off to get at it.' }],
  },
  {
    name: '2026 Honda Civic Hybrid',
    visits: [
      { daysAgo: 83, hour: 12, car: civic({}, { 0x0c: 0, 0x04: 0, 0x0b: 99, 0x10: 0, 0x2f: 90, 0x30: 41, 0x31: 1190, 0x46: 22, 0xa6: 1210 }) },
      { daysAgo: 39, hour: 16, car: civic({}, { 0x2f: 55, 0x30: 118, 0x31: 3850, 0x46: 11, 0xa6: 3870 }) },
      { daysAgo: 6, hour: 11, car: civic({ software: ['PRETEND-HYBRID-2'] }, { 0x07: -1.6, 0x2f: 78, 0x30: 163, 0x31: 5390, 0x46: 4, 0xa6: 5410 }) },
    ],
    notes: [{ daysAgo: 20, text: 'First oil change at the dealer. They said they also updated the software.' }],
  },
];

export async function demoRecords(now = new Date()): Promise<GloveboxRecord[]> {
  const day = (daysAgo: number, hour: number) => {
    const at = new Date(now);
    at.setDate(at.getDate() - daysAgo);
    at.setHours(hour, 20, 0, 0);
    return at;
  };
  const cars = STORIES.map(async ({ name, visits, notes }): Promise<GloveboxRecord[]> => {
    const id = carId(name);
    const checkUps = visits.map(({ daysAgo, hour, car }) =>
      runCheckUp(pretendLink(car), { car: id, pretend: true, at: day(daysAgo, hour), watch: 0 }),
    );
    return [
      { ...newCar(name, day(160, 12)), pretend: true },
      ...(await Promise.all(checkUps)),
      ...notes.map(({ daysAgo, text }) => newNote(id, text, 'owner', day(daysAgo, 19))),
    ];
  });
  return (await Promise.all(cars)).flat();
}

/** The car as it was at its last visit, slow enough to watch. */
export function demoLink(id: string): Link {
  const story = STORIES.find(({ name }) => carId(name) === id) ?? STORIES[0];
  const last = story?.visits.at(-1);
  if (!last) throw new Error(`There is no pretend car called "${id}".`);
  return pretendLink(last.car, { delay: 45 });
}
