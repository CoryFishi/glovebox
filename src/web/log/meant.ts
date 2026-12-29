import { rank, saysNothing } from '../../core/find.ts';
import { formatDistance, formatVolume, fromKm, fromLiters, toKm, toLiters, type Units } from '../../core/format.ts';
import { DOING, NEW, type Job } from '../../core/jobs.ts';
import type { Symptom } from '../../core/symptoms.ts';
import { typedNumber } from '../numbers.ts';
import type { NewKind } from '../route.ts';

/** What an owner means by what they typed into "Log something": "changed the oil", "brakes squeal", "42 gallons". */

export type Meant = { is: 'work'; jobs: Job[] } | { is: 'wrong'; symptoms: Symptom[] } | { is: 'kind'; kind: NewKind };

/** Of what fits best, and of the rest. More would be a page to read. */
const MOST = { best: 4, other: 3 };

/** What else people call the other things that go into the log. */
const WORDS: readonly [NewKind, string][] = [
  ['fuel', 'fuel gas gasoline petrol diesel filled fill refueled tank pump gallons'],
  ['mileage', 'mileage odometer miles kilometers dash'],
  ['asked', 'service light message asks maintenance minder reminder wrench'],
  ['to-do', 'reminder remind remember to-do todo appointment'],
  ['note', 'note remember'],
];

type Item = { is: 'work'; job: Job } | { is: 'wrong'; symptom: Symptom } | { is: 'kind'; kind: NewKind; words: string };

function textsOf(item: Item): [string, number][] {
  if (item.is === 'kind') return [[item.words, 3]];
  if (item.is === 'wrong') return [[item.symptom.name, 4], [item.symptom.words.join(' '), 3]];
  const { name, done, short, words } = item.job;
  return [[name, 4], [short, 4], [done, 3], [words.join(' '), 3], [DOING, 3], [NEW, 1.5]];
}

/** Puts what was found in groups, what fits all of the words best first. `jobs` and `symptoms` are what each search found, best first. */
export function meantBy(text: string, jobs: readonly Job[], symptoms: readonly Symptom[], kinds: readonly NewKind[]): Meant[] {
  if (saysNothing(text)) return [];
  const items: Item[] = [
    ...jobs.map((job): Item => ({ is: 'work', job })),
    ...symptoms.map((symptom): Item => ({ is: 'wrong', symptom })),
    ...WORDS.filter(([kind]) => kinds.includes(kind)).map(([kind, words]): Item => ({ is: 'kind', kind, words })),
  ];
  const ranked = rank(text, items, textsOf);
  const groups = Map.groupBy(ranked, (item) => (item.is === 'kind' ? item.kind : item.is));
  return [...groups.values()].flatMap((members, index): Meant[] => {
    const few = members.slice(0, index === 0 ? MOST.best : MOST.other);
    const [first] = few;
    if (!first) return [];
    if (first.is === 'kind') return [{ is: 'kind', kind: first.kind }];
    return first.is === 'work'
      ? [{ is: 'work', jobs: few.flatMap((item) => (item.is === 'work' ? item.job : [])) }]
      : [{ is: 'wrong', symptoms: few.flatMap((item) => (item.is === 'wrong' ? item.symptom : [])) }];
  });
}

export interface Amount {
  kind: 'fuel' | 'mileage';
  /** As its field wants it: '42'. */
  typed: string;
  /** '42.0 gal' */
  text: string;
}

const AMOUNT = /^(\d[\d.,\s]*?)\s*(gal|gals|gallons?|l|liters?|litres?|mi|miles?|km|kilometers?|kilometres?)?\.?$/i;
/** Nobody pumps this much, and hardly any car has less on its odometer. */
const A_LOT = 500;

/** Reads '42 gallons', '118,900 mi' or only '42'. `null` if it is anything else. */
export function amountIn(text: string, units: Units): Amount | null {
  const [, digits, unit = ''] = AMOUNT.exec(text.trim()) ?? [];
  if (!digits) return null;
  const isVolume = unit ? /^(g|l)/i.test(unit) : (typedNumber(digits) ?? 0) < A_LOT;
  const number = typedNumber(digits, !isVolume);
  if (!number) return null;
  const wrote: Units = unit === '' ? units : /^(g|m)/i.test(unit) ? 'us' : 'metric';
  if (isVolume) {
    const liters = toLiters(number, wrote);
    return { kind: 'fuel', typed: wrote === units ? digits : String(Math.round(fromLiters(liters, units) * 1000) / 1000), text: formatVolume(liters, units) };
  }
  const km = toKm(number, wrote);
  return { kind: 'mileage', typed: fromKm(km, units).toLocaleString('en-US'), text: formatDistance(km, units) };
}
