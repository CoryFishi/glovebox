import { describeCode } from './codes.ts';
import { formatDay, formatReading, type Units } from './format.ts';
import { SHOWN } from './readings.ts';
import type { CheckUp, CodeList } from './records.ts';
import { lower } from './words.ts';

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

/** What a rule of thumb can notice. stories.ts has a story for each, so the names stay as they are. */
export type Rule = 'lean' | 'rich' | 'overheating' | 'overcharging' | 'not-charging' | 'low-battery' | 'lost-codes';

export interface Noticed {
  rule: Rule;
  text: string;
  /** What gave it away, such as '244 °F'. */
  value: string;
  /** The side of the engine, if it is about one. */
  bank: number | null;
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

/** Permanent codes came with model year 2010, so an older car that stays silent about them hides nothing. */
const FIRST_WITH_PERMANENT = 2010;

/** The kinds of codes the car should have told about but didn't. There may be some. */
export function untold({ car, codes }: CheckUp): CodeList[] {
  const year = Number(/(?:^|-)((?:19|20)\d\d)(?:-|$)/.exec(car)?.[1] ?? FIRST_WITH_PERMANENT);
  return LISTS.filter((list) => codes[list] === null && (list !== 'permanent' || year >= FIRST_WITH_PERMANENT));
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
  const found = rulesOfThumb(checkUp, units).map(({ text }) => ({ text, look: true }));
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
    add('In the earlier check-ups the engine wasn’t doing the same as now, so the readings can’t be compared yet.');
  }

  if (previous && previous.software.length > 0 && checkUp.software.length > 0) {
    if (previous.software.join() !== checkUp.software.join()) {
      add(`The software in the car’s computers has changed since ${formatDay(previous.at)}. A shop may have updated it.`);
    }
  }
  const unfinished = Object.entries(checkUp.selfTests ?? {}).filter(([, done]) => !done);
  if (unfinished.length > 0) {
    const names = unfinished.map(([name]) => lower(name)).join(', ');
    add(`The car still has to finish some self-tests: ${names}. Until then, a fault there may not show up.`);
  }
  return found;
}

/** Where the rules of thumb begin, in %, °C and V. The page draws the usual ranges from the same numbers. */
export const LIMITS = { trim: 10, coolant: 115, charging: 12.2, overcharging: 15.3, resting: 12 };

export function rulesOfThumb(checkUp: CheckUp, units: Units): Noticed[] {
  const noticed: Noticed[] = [];
  const add = (rule: Rule, value: string, text: string, bank: number | null = null) => noticed.push({ rule, text, value, bank });
  const average = (id: string) => checkUp.readings[id]?.average;
  const engineOff = checkUp.engine === 'off';

  for (const bank of [1, 2]) {
    const long = average(`long_trim_${bank}`);
    if (long === undefined || engineOff) continue;
    const total = long + (average(`short_trim_${bank}`) ?? 0);
    if (Math.abs(total) <= LIMITS.trim) continue;
    const cause = total > 0 ? 'extra air is getting in, too little fuel arrives' : 'too much fuel arrives, too little air gets in';
    const shown = formatReading('_trim_', total, '%', units);
    add(
      total > 0 ? 'lean' : 'rich',
      shown,
      `The engine corrects its fuel by ${shown} on bank ${bank}. Beyond about ${LIMITS.trim}%, usually ${cause} or a sensor is off.`,
      bank,
    );
  }

  const coolant = average('coolant');
  if (coolant !== undefined && coolant > LIMITS.coolant) {
    const shown = formatReading('coolant', coolant, '°C', units);
    add('overheating', shown, `The coolant is at ${shown}, which is too hot. Switch the car off and let it cool down.`);
  }

  const volts = average('voltage') ?? average('plug_voltage');
  if (volts !== undefined && checkUp.engine !== 'unknown') {
    const shown = formatReading('voltage', volts, 'V', units);
    if (volts > LIMITS.overcharging) add('overcharging', shown, `The 12-volt system is at ${shown}, more than its battery should get.`);
    else if (engineOff && volts < LIMITS.resting) add('low-battery', shown, `The 12-volt battery is low: ${shown} with the engine off.`);
    else if (!engineOff && volts < LIMITS.charging) {
      add('not-charging', shown, `The 12-volt system is at ${shown} with the engine on, so the battery may not be charging.`);
    }
  }

  const read = checkUp.codes.stored?.length;
  if (read !== undefined && checkUp.codeCount !== null && checkUp.codeCount > read) {
    add('lost-codes', `${read} of ${checkUp.codeCount}`, `The car says it has ${checkUp.codeCount} stored codes, but ${read} could be read. Run the check-up again.`);
  }
  return noticed;
}

export function headlineOf(checkUp: CheckUp, earlier: CheckUp[], units: Units): Finding {
  const lists = [...codesOf(checkUp).values()];
  const count = (list: CodeList) => lists.filter((entry) => entry === list).length;
  const codes = (list: CodeList) => `${count(list)} ${list} ${count(list) === 1 ? 'code' : 'codes'}`;
  const light = checkUp.warningLight;

  if (count('stored') > 0) return { text: codes('stored') + (light ? ', warning light on' : ''), look: true };
  if (light) return { text: checkUp.codes.stored === null ? 'Warning light on, but the car didn’t say why' : 'Warning light on, but no stored code', look: true };
  if (count('pending') > 0) return { text: codes('pending') + (light === null ? '' : ', no warning light yet'), look: true };
  if (count('permanent') > 0) return { text: 'Cleared, but not yet confirmed as fixed', look: true };
  if (checkUp.codes.stored === null) return { text: 'The car didn’t say if it has codes', look: true };

  const findings = findingsOf(checkUp, earlier, units);
  if (findings.some(({ look }) => look)) return { text: 'No codes, but something needs a look', look: true };
  const moved = changesOf(checkUp, earlier).length;
  if (moved > 0) return { text: `No codes, but ${moved === 1 ? 'one reading has' : `${moved} readings have`} moved`, look: false };
  return { text: 'No codes, nothing unusual', look: false };
}
