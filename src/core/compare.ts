import { describeCode } from './codes.ts';
import { formatDay, formatReading, type Units } from './format.ts';
import { SHOWN } from './readings.ts';
import type { CheckUp, CodeList } from './records.ts';

/** Most serious first. */
const LISTS: CodeList[] = ['stored', 'pending', 'permanent'];

export interface CodeNow {
  code: string;
  meaning: string;
  /** The most serious list it is on. */
  state: CodeList;
  /** When it was first seen, going back through check-ups that all had it. */
  since: string;
}

export interface Finding {
  text: string;
  /** Needs attention, as opposed to being good to know. */
  look: boolean;
}

export interface Change {
  id: string;
  before: number;
  now: number;
  /** The check-up the change is measured from. */
  from: CheckUp;
  /** How many check-ups in a row it has moved the same way, this one included. */
  steps: number;
}

export function codesOf(checkUp: CheckUp): Map<string, CodeList> {
  const found = new Map<string, CodeList>();
  for (const list of LISTS) {
    for (const { code } of checkUp.codes[list] ?? []) if (!found.has(code)) found.set(code, list);
  }
  return found;
}

/** `earlier` is newest first, here and everywhere below. */
export function codesNow(checkUp: CheckUp, earlier: CheckUp[]): CodeNow[] {
  return [...codesOf(checkUp)].map(([code, state]) => {
    let since = checkUp.at;
    for (const before of earlier) {
      if (!codesOf(before).has(code)) break;
      since = before.at;
    }
    return { code, meaning: describeCode(code), state, since };
  });
}

/**
 * Readings only compare if the engine was doing the same thing. A cold engine
 * or a driving one gives different numbers without anything being wrong.
 */
export const alike = (a: CheckUp, b: CheckUp) => a.engine === b.engine && a.warm === b.warm;

/**
 * The readings that moved enough to mention. A slow creep counts as one change
 * from where it began, so it can't hide by staying small each time.
 */
export function changesOf(checkUp: CheckUp, earlier: CheckUp[]): Change[] {
  const comparable = earlier.filter((before) => alike(before, checkUp));
  const changes: Change[] = [];
  for (const { id, notable } of SHOWN) {
    const now = checkUp.readings[id]?.average;
    if (now === undefined || !notable) continue;
    const limit = (before: number) =>
      'by' in notable ? notable.by : Math.max(notable.atLeast, (Math.abs(before) * notable.percent) / 100);

    let start: Change | undefined;
    let steps = 1;
    let last = now;
    let direction = 0;
    for (const from of comparable) {
      const before = from.readings[id]?.average;
      if (before === undefined) continue;
      const step = last - before;
      direction ||= Math.sign(step);
      // A small step back is scatter. A larger one means the creep began here.
      if (step * direction < -limit(before) / 4) break;
      steps += 1;
      start = { id, before, now, from, steps };
      last = before;
    }
    if (start && Math.abs(now - start.before) >= limit(start.before)) changes.push(start);
  }
  return changes;
}

/** Counters that only go down when somebody clears the codes or the battery was off. */
const SINCE_CLEAR = ['warmups_since_clear', 'distance_since_clear', 'time_since_clear'];

function wasCleared(checkUp: CheckUp, before: CheckUp): boolean {
  const dropped = SINCE_CLEAR.some((id) => {
    const then = before.readings[id]?.average;
    const now = checkUp.readings[id]?.average;
    return then !== undefined && now !== undefined && now < then;
  });
  const restarted = Object.entries(before.selfTests ?? {}).filter(([name, done]) => done && checkUp.selfTests?.[name] === false);
  return dropped || restarted.length > 1;
}

/** Everything that stands out besides the codes: first what needs attention, then what changed. */
export function findingsOf(checkUp: CheckUp, earlier: CheckUp[], units: Units): Finding[] {
  const found = rulesOfThumb(checkUp, units).map((text) => ({ text, look: true }));
  const add = (text: string) => found.push({ text, look: false });
  const previous = earlier[0];

  if (previous) {
    const day = formatDay(previous.at);
    if (checkUp.warningLight !== null && previous.warningLight !== null && checkUp.warningLight !== previous.warningLight) {
      add(`The warning light has ${checkUp.warningLight ? 'come on' : 'gone off'} since ${day}.`);
    }
    const now = codesOf(checkUp);
    for (const [code, list] of codesOf(previous)) {
      if (!now.has(code) && checkUp.codes[list] !== null) add(`${code} is gone. It was there on ${day}.`);
    }
    if (wasCleared(checkUp, previous)) add(`Since ${day}, the codes were cleared or the battery was disconnected.`);
  }

  for (const { id, before, now, from, steps } of changesOf(checkUp, earlier)) {
    const { name, unit } = SHOWN.find((shown) => shown.id === id) ?? { name: id, unit: '' as const };
    const trend = steps > 2 ? `, ${now > before ? 'rising' : 'falling'} over ${steps} check-ups` : '';
    add(`${name} went from ${formatReading(id, before, unit, units)} on ${formatDay(from.at)} to ${formatReading(id, now, unit, units)}${trend}.`);
  }

  if (previous && !earlier.some((before) => alike(before, checkUp))) {
    add("In the earlier check-ups the engine wasn't doing the same as now, so the readings can't be compared yet.");
  }

  if (previous && previous.software.length > 0 && checkUp.software.length > 0) {
    if (previous.software.join() !== checkUp.software.join()) {
      add(`The software in the car's computers has changed since ${formatDay(previous.at)}. A shop may have updated it.`);
    }
  }
  const unfinished = Object.entries(checkUp.selfTests ?? {}).filter(([, done]) => !done);
  if (unfinished.length > 0) {
    const names = unfinished.map(([name]) => name.toLowerCase()).join(', ');
    add(`The car still has to finish some self-tests: ${names}. Until then, a fault there may not show up.`);
  }
  return found;
}

const MOST_TRIM = 10;
const HOT = 115;
const NOT_CHARGING = 12.2;
const OVERCHARGING = 15.3;
const LOW_BATTERY = 12;

function rulesOfThumb(checkUp: CheckUp, units: Units): string[] {
  const texts: string[] = [];
  const average = (id: string) => checkUp.readings[id]?.average;
  const engineOff = checkUp.engine === 'off';

  for (const bank of [1, 2]) {
    const long = average(`long_trim_${bank}`);
    if (long === undefined || engineOff) continue;
    const total = long + (average(`short_trim_${bank}`) ?? 0);
    if (Math.abs(total) <= MOST_TRIM) continue;
    const cause = total > 0 ? 'extra air is getting in, too little fuel arrives' : 'too much fuel arrives, too little air gets in';
    texts.push(
      `The engine corrects its fuel by ${formatReading('_trim_', total, '%', units)} on bank ${bank}. Beyond about ${MOST_TRIM}%, usually ${cause} or a sensor is off.`,
    );
  }

  const coolant = average('coolant');
  if (coolant !== undefined && coolant > HOT) {
    texts.push(`The coolant is at ${formatReading('coolant', coolant, '°C', units)}, which is too hot. Switch the engine off and let it cool down.`);
  }

  const volts = average('voltage') ?? average('plug_voltage');
  if (volts !== undefined && checkUp.engine !== 'unknown') {
    const shown = formatReading('voltage', volts, 'V', units);
    if (volts > OVERCHARGING) texts.push(`The 12-volt system is at ${shown}, more than its battery should get.`);
    else if (engineOff && volts < LOW_BATTERY) texts.push(`The 12-volt battery is low: ${shown} with the engine off.`);
    else if (!engineOff && volts < NOT_CHARGING) {
      texts.push(`The 12-volt system is at ${shown} with the engine on, so the battery may not be charging.`);
    }
  }

  const read = checkUp.codes.stored?.length;
  if (read !== undefined && checkUp.codeCount !== null && checkUp.codeCount > read) {
    texts.push(`The car says it has ${checkUp.codeCount} stored codes, but ${read} could be read. Run the check-up again.`);
  }
  return texts;
}

export function headlineOf(checkUp: CheckUp, earlier: CheckUp[], units: Units): Finding {
  const lists = [...codesOf(checkUp).values()];
  const count = (list: CodeList) => lists.filter((entry) => entry === list).length;
  const codes = (list: CodeList) => `${count(list)} ${list} ${count(list) === 1 ? 'code' : 'codes'}`;
  const light = checkUp.warningLight;

  if (count('stored') > 0) return { text: codes('stored') + (light ? ', warning light on' : ''), look: true };
  if (light) return { text: 'Warning light on, but no stored code', look: true };
  if (count('pending') > 0) return { text: `${codes('pending')}, no warning light yet`, look: true };
  if (count('permanent') > 0) return { text: 'Cleared, but not yet confirmed as fixed', look: true };
  if (checkUp.codes.stored === null) return { text: "The car didn't say if it has codes", look: true };

  const findings = findingsOf(checkUp, earlier, units);
  if (findings.some(({ look }) => look)) return { text: 'No codes, but something needs a look', look: true };
  const moved = changesOf(checkUp, earlier).length;
  if (moved > 0) return { text: `No codes, but ${moved === 1 ? 'one reading has' : `${moved} readings have`} moved`, look: false };
  return { text: 'No codes, nothing unusual', look: false };
}
