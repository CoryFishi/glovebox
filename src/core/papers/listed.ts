import { daysBetween, isDay } from '../days.ts';
import type { Stand } from '../mileage.ts';
import { firstYear } from '../name.ts';
import type { CarNow } from '../now.ts';
import { freeMoment, newEntry, only, parseRecord, type Entry, type EntryKind, type Filled, type Paper } from '../records.ts';
import { filledIn, filledUp, isSameSum } from './filing.ts';
import type { Listed } from './paper.ts';
import { numberIn, numberOn, twinOf } from './twins.ts';

/** Turns the lines of a spreadsheet or a printed history into entries of the log. Nobody wants to look over hundreds of them. */

export interface FiledList {
  /** All that has to be saved, new and changed ones. */
  entries: Entry[];
  added: number;
  /** Lines that the log had already. */
  known: number;
  /** Lines that can't be right for this car. */
  left: Listed[];
}

const dayIn = ({ filled }: Listed): string | null => ('on' in filled && filled.on ? filled.on : null);

/** `wrong` are those whose mileage can't be right. Of a reading alone, nothing is left then. */
export function sortedOut(listed: readonly Listed[], { car, care }: CarNow): { possible: Listed[]; wrong: ReadonlySet<Listed>; left: Listed[] } {
  const first = firstYear(car.name) ?? 0;
  const isPossible = (one: Listed) => {
    const on = dayIn(one);
    return on === null || (isDay(on) && on <= care.today && Number(on.slice(0, 4)) >= first);
  };
  const wrong = new Set(outliers(listed.filter(isPossible), care.mileage.stands));
  const [possible = [], left = []] = [true, false].map((is) => listed.filter((one) => (isPossible(one) && !(one.kind === 'mileage' && wrong.has(one))) === is));
  return { possible, wrong, left };
}

export function fileListed(listed: readonly Listed[], papers: readonly string[], now: CarNow, at: Date): FiledList {
  const { car, entries: log } = now;
  const { possible, wrong, left } = sortedOut(listed, now);

  // What happened first also gets the earliest moment, so that two entries of one day keep their order.
  const moments = new Map<EntryKind, Date>();
  const nextMoment = (kind: EntryKind) => {
    const free = freeMoment(log, kind, car.id, moments.get(kind) ?? at, -1);
    moments.set(kind, new Date(free.getTime() - 1000));
    return free;
  };

  const result: FiledList = { entries: [], added: 0, known: 0, left };
  const changes = new Map<string, Entry>();
  for (const one of [...possible].reverse().sort((a, b) => (dayIn(b) ?? '9').localeCompare(dayIn(a) ?? '9'))) {
    const isWrong = wrong.has(one);
    const unsure = [...new Set([...(one.unsure ?? []), ...(isWrong ? ['odometer'] : [])])];
    const filled = filledIn({ ...one.filled, ...(isWrong && { odometer: undefined }) });
    const twin = knownAs(one, now);
    if (twin) {
      result.known += 1;
      const latest = changes.get(twin.id) ?? twin;
      if ((latest.kind !== 'work' && latest.kind !== 'fuel') || latest.kind !== one.kind) continue;
      const fuller = filledUp(latest, filled, papers);
      if (saysMore(fuller, latest)) changes.set(twin.id, fuller);
      continue;
    }
    const entry = newEntry(one.kind, car.id, { by: 'owner', ...filled, papers: [...papers], ...(unsure.length > 0 && { auto: { unsure } }) } as unknown as Filled<typeof one.kind>, nextMoment(one.kind));
    if (!parseRecord(entry)) {
      result.left.push(one);
      continue;
    }
    result.added += 1;
    result.entries.push(entry);
  }
  result.entries.push(...changes.values());
  result.left.sort((a, b) => a.line - b.line);
  return result;
}

/** A list only goes to the entries that it adds something to. */
export const saysMore = (after: Entry, before: Entry): boolean => {
  const said = ({ at: _, papers: __, ...rest }: Entry & { papers?: string[] }) => JSON.stringify(rest);
  return said(after) !== said(before);
};

/** The entry of the log that says the same, so that the same export can be read in again every month. `papers` can tell its invoice number. */
export function knownAs(one: Listed, now: CarNow, papers: readonly Paper[] = []): Entry | undefined {
  const { entries } = now;
  const isSameText = (a: string | undefined, b: string | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
  switch (one.kind) {
    case 'work': return twinOf({ ...one.filled, isTyped: true }, numberIn(one.filled.text) ?? numberOn(papers), now) ?? undefined;
    case 'fuel': return only(entries, 'fuel').find(({ on, liters, cost }) => on === one.filled.on && (Math.abs(liters - one.filled.liters) < 0.2 || isSameSum(cost, one.filled.cost)));
    case 'mileage': return entries.find((entry) => 'odometer' in entry && 'on' in entry && entry.on === one.filled.on && Math.abs(entry.odometer! - one.filled.odometer) <= 2);
    case 'note': return only(entries, 'note').find(({ text }) => isSameText(text, one.filled.text));
    case 'to-do': return only(entries, 'to-do').find(({ text, job, done }) => isSameText(text, one.filled.text) || (!done && !one.filled.done && !!job && job === one.filled.job));
    case 'noticed': return only(entries, 'noticed').find(({ on, symptom, text }) => on === one.filled.on && ((!!symptom && symptom === one.filled.symptom) || isSameText(text, one.filled.text)));
  }
}

/** Nobody drives more than this day after day. */
const TOO_FAST = 1500;
/** The log weighs more than a line of a file, because the owner or the car itself said it. */
const LOGGED = 3;

/** Lines whose mileage can't be right, because an odometer never runs backwards. As few as possible are called wrong. */
function outliers(listed: readonly Listed[], stands: readonly Stand[]): Listed[] {
  const read = listed.flatMap((one) => ('odometer' in one.filled && one.filled.odometer !== undefined && 'on' in one.filled && one.filled.on?.length === 10 ? { on: one.filled.on, km: one.filled.odometer, one, weight: 1 } : []));
  const all = [...read, ...stands.filter(({ on }) => on.length === 10).map((stand) => ({ ...stand, one: null, weight: LOGGED }))]
    .map((stand) => ({ ...stand, day: daysBetween('1970-01-01', stand.on) }))
    .sort((a, b) => a.day - b.day || a.km - b.km);
  // For each reading, the best row of readings that ends with it and never goes down.
  const best = all.map(({ weight }) => ({ weight, before: -1 }));
  all.forEach((stand, index) => {
    for (let earlier = 0; earlier < index; earlier += 1) {
      const from = all[earlier]!;
      const isSteady = from.km <= stand.km && stand.km - from.km <= TOO_FAST * (stand.day - from.day + 1);
      if (isSteady && best[earlier]!.weight + stand.weight > best[index]!.weight) best[index] = { weight: best[earlier]!.weight + stand.weight, before: earlier };
    }
  });
  const kept = new Set<Listed | null>();
  let at = best.reduce((top, { weight }, index) => (weight > (best[top]?.weight ?? 0) ? index : top), 0);
  while (all[at]) {
    kept.add(all[at]!.one);
    at = best[at]!.before;
  }
  return read.map(({ one }) => one).filter((one) => !kept.has(one));
}

/** The lines of each car that a file is about, by what it calls the car. */
export function byCar(listed: readonly Listed[]): Map<string | undefined, Listed[]> {
  const cars = new Map<string | undefined, Listed[]>();
  for (const one of listed) cars.set(one.car, [...(cars.get(one.car) ?? []), one]);
  return cars;
}
