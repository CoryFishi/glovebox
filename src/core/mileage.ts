import { daysBetween } from './days.ts';
import { happenedOn, type Entry } from './records.ts';

/** Where the odometer stood on a day, read by the owner or told by the car. */
export interface Stand {
  on: string;
  km: number;
}

export interface MileageNow {
  /** Newest first. */
  stands: Stand[];
  last: Stand | null;
  /** What it should be today. `null` if nobody ever told. */
  now: number | null;
  /** Kilometers a day. */
  pace: number;
  /** Too little is known for a pace of its own, so it is what people usually drive. */
  assumed: boolean;
}

/** 12,000 miles a year, the usual rule of thumb. */
const USUAL_PACE = 52.9;
/** Readings closer together than this say more about one trip than about the owner. */
const APART = 14;
/** How far back the driving still says something about the coming months. */
const RECENT = 400;
/** Nobody drives more than this day after day, so it must be a slip of the keys. */
const TOO_FAST = 1500;

/** What readings say about a car: those that can all be true, and what comes between them. */
export type Driving = Pick<MileageNow, 'stands' | 'pace' | 'assumed'>;

/** `entries` are one car's, newest first. */
export function mileageOf(entries: readonly Entry[], today: string): MileageNow {
  const driving = drivingOf(entries.flatMap(standOf));
  const last = driving.stands[0] ?? null;
  return { ...driving, last, now: last && last.km + driving.pace * Math.max(0, daysBetween(last.on, today)) };
}

function standOf(entry: Entry): Stand[] {
  const km = entry.kind === 'check-up' ? entry.readings.odometer?.average : 'odometer' in entry ? entry.odometer : undefined;
  return km === undefined ? [] : [{ on: happenedOn(entry), km }];
}

/** `all` are one car's readings, newest first. */
export function drivingOf(all: readonly Stand[]): Driving {
  const stands: Stand[] = [];
  // An odometer never runs backwards. Of two that can't both be true, the newer one is more likely to be right.
  for (const stand of all) if (stand.km <= (stands.at(-1)?.km ?? Infinity)) stands.push(stand);
  const [last] = stands;
  if (!last) return { stands, pace: USUAL_PACE, assumed: true };
  const apart = stands.filter(({ on }) => daysBetween(on, last.on) >= APART);
  const from = apart.findLast(({ on }) => daysBetween(on, last.on) <= RECENT) ?? apart[0];
  return { stands, pace: from ? (last.km - from.km) / daysBetween(from.on, last.on) : USUAL_PACE, assumed: !from };
}

/** Where it stood on a day, worked out from the readings around it. */
export function kmOn({ stands, pace }: Driving, day: string): number | null {
  const after = stands.findLast(({ on }) => on >= day);
  const before = stands.find(({ on }) => on <= day);
  if (before && after) {
    const days = daysBetween(before.on, after.on);
    return days === 0 ? before.km : before.km + ((after.km - before.km) * daysBetween(before.on, day)) / days;
  }
  if (before) return before.km + pace * daysBetween(before.on, day);
  return after ? Math.max(0, after.km - pace * daysBetween(day, after.on)) : null;
}

/** The reading that makes a new one unlikely, or `null` if it fits. */
export function contradicts({ stands }: Pick<MileageNow, 'stands'>, { on, km }: Stand): Stand | null {
  const before = stands.find((stand) => stand.on <= on);
  if (before && (km < before.km || km - before.km > TOO_FAST * (daysBetween(before.on, on) + 1))) return before;
  const after = stands.findLast((stand) => stand.on > on);
  return after && km > after.km ? after : null;
}
