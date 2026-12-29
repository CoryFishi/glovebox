import { alike, changesOf, LIMITS, rulesOfThumb, type Change } from '../core/compare.ts';
import { formatDay, formatRange, formatReading, type Units } from '../core/format.ts';
import { SHOWN, type Group, type Unit } from '../core/readings.ts';
import type { CheckUp, Sampled } from '../core/records.ts';

/** What it takes to draw a measured value: beside what, on which scale and with which words. */

/** Where no rule of thumb in compare.ts has anything to say. In metric units, an open side is `null`. */
export interface Usual {
  low: number | null;
  high: number | null;
}

/** The two ends of a track. */
export interface Scale {
  from: number;
  to: number;
}

export interface Measured {
  id: string;
  name: string;
  unit: Unit;
  group: Group;
  /** Its range says more than its average. */
  swings: boolean;
  /** `null` if an earlier check-up had it and this one doesn't. */
  now: Sampled | null;
  /** What it was in the last check-up that compares. */
  before: Sampled | null;
  /** All check-ups that compare with this one, oldest first and this one last. */
  trend: { value: Sampled; at: string }[];
  usual: Usual | null;
  /** `null` if there is nothing to compare the value with. */
  scale: Scale | null;
  /** How far it has to move to count as changed. */
  limit: number | null;
  change: Change | null;
  /** Why it needs a look, in a few words. */
  unusual: string | null;
}

type Shown = (typeof SHOWN)[number];

const isTrim = (id: string) => id.includes('_trim_');
const isVolts = (id: string) => id === 'voltage' || id === 'plug_voltage';

export function usualOf(id: string, { engine }: Pick<CheckUp, 'engine'>): Usual | null {
  if (isTrim(id)) return engine === 'off' ? null : { low: -LIMITS.trim, high: LIMITS.trim };
  if (id === 'coolant') return { low: null, high: LIMITS.coolant };
  if (isVolts(id) && engine !== 'unknown') return { low: engine === 'off' ? LIMITS.resting : LIMITS.charging, high: LIMITS.overcharging };
  return null;
}

/** The last one with the engine doing the same. */
export const comparableTo = (checkUp: CheckUp, earlier: CheckUp[]) => earlier.find((before) => alike(before, checkUp));

/** The readings of a check-up in display order, and those that an earlier one had and this one lacks. */
export function measuredIn(checkUp: CheckUp, earlier: CheckUp[], units: Units): Measured[] {
  const comparable = earlier.filter((before) => alike(before, checkUp));
  const changes = changesOf(checkUp, earlier);
  const unusual = unusualIn(checkUp, units);
  return SHOWN.flatMap((shown) => {
    const { id, name, unit, group, swings = false } = shown;
    const now = checkUp.readings[id] ?? null;
    if (!now && !earlier[0]?.readings[id]) return [];
    const past = comparable.flatMap(({ at, readings }) => (readings[id] ? [{ value: readings[id], at }] : []));
    const before = comparable[0]?.readings[id] ?? null;
    const usual = usualOf(id, checkUp);
    const limit = now && limitOf(shown, (past[0]?.value ?? now).average);
    const scale = now && scaleOf(shown, [now, ...past.map(({ value }) => value)], usual, limit);
    return {
      id, name, unit, group, swings, now, before, usual, scale, limit,
      trend: now ? [{ value: now, at: checkUp.at }, ...past].reverse() : [],
      change: changes.find((change) => change.id === id) ?? null,
      unusual: unusual.get(id) ?? null,
    };
  });
}

const limitOf = ({ notable }: Shown, before: number) =>
  !notable ? null : 'by' in notable ? notable.by : Math.max(notable.atLeast, (Math.abs(before) * notable.percent) / 100);

/** `values` is newest first. A scale grows with what has to fit on it, so a far-off value isn't cut off. */
function scaleOf({ id, swings }: Shown, values: Sampled[], usual: Usual | null, limit: number | null): Scale | null {
  const [, before] = values;
  const averages = values.map(({ average }) => average);
  // The full scale of these sensors in SAE J1979.
  if (swings) return { from: 0, to: 1.275 };
  if (isTrim(id) && usual) {
    const most = Math.max(2 * LIMITS.trim, ...averages.map(Math.abs));
    return { from: -most, to: most };
  }
  if (usual) return { from: Math.min(isVolts(id) ? 10 : 0, ...averages), to: Math.max(isVolts(id) ? 17.5 : 150, ...averages) };
  if (!limit || !before) return null;
  // The last value stands in the middle, and a change worth mentioning well away from it.
  const half = Math.max(2.5 * limit, ...averages.map((value) => Math.abs(value - before.average)));
  return { from: before.average - half, to: before.average + half };
}

/** From 0 at the left end to 1 at the right. */
export const placeOn = ({ from, to }: Scale, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** The rules in compare.ts decide what needs a look. This only finds the row it belongs to. */
function unusualIn(checkUp: CheckUp, units: Units): Map<string, string> {
  const found = new Map<string, string>();
  const average = (id: string) => checkUp.readings[id]?.average ?? 0;
  const volts = checkUp.readings['voltage'] ? 'voltage' : 'plug_voltage';
  for (const { rule, bank, value } of rulesOfThumb(checkUp, units)) {
    if (rule === 'lean' || rule === 'rich') {
      const [long, short] = [`long_trim_${bank}`, `short_trim_${bank}`];
      const [most, other] = Math.abs(average(long)) >= Math.abs(average(short)) ? [long, 'short-term'] : [short, 'long-term'];
      const alone = Math.abs(average(most)) > LIMITS.trim;
      found.set(most, `${alone ? 'Outside' : `${value} together with the ${other} trim, outside`} the usual ±${LIMITS.trim}%.`);
    }
    if (rule === 'overheating') found.set('coolant', `Hotter than the usual ${formatReading('coolant', LIMITS.coolant, '°C', units)} at most.`);
    if (rule === 'overcharging') found.set(volts, `More than the usual ${formatReading(volts, LIMITS.overcharging, 'V', units)} at most.`);
    if (rule === 'not-charging') found.set(volts, `Less than the usual ${formatReading(volts, LIMITS.charging, 'V', units)} with the engine on.`);
    if (rule === 'low-battery') found.set(volts, `Less than the usual ${formatReading(volts, LIMITS.resting, 'V', units)} with the engine off.`);
  }
  return found;
}

/** '±10%', 'up to 239 °F' or '12.2 to 15.3 V' */
export function usualRange({ id, usual, unit }: Measured, units: Units): string | null {
  if (!usual) return null;
  const { low, high } = usual;
  if (isTrim(id)) return `±${LIMITS.trim}%`;
  return low !== null && high !== null ? formatRange(id, low, high, unit, units) : `up to ${formatReading(id, high ?? 0, unit, units)}`;
}

/** 'Usual is 12.2 to 15.3 V with the engine on.' */
export function usualText(row: Measured, units: Units, { engine }: CheckUp): string {
  const range = usualRange(row, units);
  if (!range) return '';
  if (isTrim(row.id)) return `Usual is within ${range}, long and short term added up.`;
  return `Usual is ${range}${isVolts(row.id) ? ` with the engine ${engine === 'off' ? 'off' : 'on'}` : ''}.`;
}

/** 'Up from +1.6% on Aug 1, over 4 check-ups.' */
export function changeText({ id, before, now, from, steps }: Change, unit: Unit, units: Units, seenFrom: string): string {
  const course = steps > 2 ? `, over ${steps} check-ups` : '';
  return `${now > before ? 'Up' : 'Down'} from ${formatReading(id, before, unit, units)} on ${shortDay(from.at, seenFrom)}${course}.`;
}

/** '+17.2%' as '+17.2' and '%', because units stand smaller. */
export function cut(text: string): [number: string, unit: string] {
  const [, number = text, unit = ''] = /^([−+]?[\d.,]+)\s?(.*)$/.exec(text) ?? [];
  return [number, unit];
}

const DAY = 86_400_000;
/** Within these, a day or month without a year can only mean one. */
const isClose = (at: string, seenFrom: string) => Math.abs(Date.parse(at) - Date.parse(seenFrom)) < 300 * DAY;

/** 'Aug 1', and with the year if it is long ago. */
export const shortDay = (at: string, seenFrom: string) =>
  isClose(at, seenFrom) ? new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : formatDay(at);

/** For 'since …': 'November', 'Dec 1' within the same month, 'Nov 2025' if it is long ago. */
export function shortMonth(at: string, seenFrom: string): string {
  const day = new Date(at);
  if (!isClose(at, seenFrom)) return day.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  if (day.getMonth() === new Date(seenFrom).getMonth()) return shortDay(at, seenFrom);
  return day.toLocaleDateString('en-US', { month: 'long' });
}
