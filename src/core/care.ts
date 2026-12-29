import { addDays, addMonths, daysBetween, formatOn } from './days.ts';
import { distanceUnit, formatAbout, formatDistance, fromKm, type Units } from './format.ts';
import { isDoneWith, jobOf, jobsFor, type Job, type JobId } from './jobs.ts';
import { looksOf } from './looks.ts';
import { kmOn, mileageOf, type MileageNow } from './mileage.ts';
import { modelOf, type CareLine, type Model } from './models/index.ts';
import { readName } from './name.ts';
import { happenedOn, only, type Asked, type CarRecord, type Entry, type Every, type Plan, type Work } from './records.ts';

/** What a car needs and when, from its manual, its log and what the owner decided. */

export type CareState =
  /** The car's own display asks for it. */
  | 'asked'
  | 'due'
  | 'soon'
  | 'later'
  /** Only the car's display knows when. */
  | 'when-asked'
  /** It should have been done by now, but the log says nothing. */
  | 'no-record'
  /** The owner says this car doesn't need it. */
  | 'off';

export interface CareItem {
  job: Job;
  state: CareState;
  /** The newest entry in the log. */
  last: { on: string; km: number | null; work: Work } | null;
  every: Every | null;
  from: 'owner' | 'manual' | 'rule of thumb';
  /** What the manual says about it. */
  line: CareLine | null;
  /** By the calendar, and by the odometer. */
  due: { on: string | null; km: number | null };
  /** Days until it is due, whichever comes first. Negative if it was due. `Infinity` if nothing says when. */
  left: number;
  /** It goes along with the next oil change. */
  withOil: boolean;
  /** Nothing is logged, so it counts from when the car was new. */
  fromNew: boolean;
  /** The owner doesn't know when it was last done. */
  unknown: boolean;
  asked: Asked | null;
}

export interface Care {
  model: Model | null;
  plan: Plan | null;
  mileage: MileageNow;
  today: string;
  /** Since when the car is on the road. `null` if nobody told and its year alone can't say it well enough. */
  since: string | null;
  /** So new that its first service goes by the day it was sold. */
  young: boolean;
  /** The most urgent first. */
  items: CareItem[];
  /** What the display asked for and nobody has done yet, newest first. */
  asked: { entry: Asked; open: JobId[]; begun: boolean }[];
}

const DAYS_A_MONTH = 30.44;
const ORDER: CareState[] = ['asked', 'due', 'soon', 'later', 'when-asked', 'no-record', 'off'];

/** `entries` are the car's, newest first. */
export function careOf(car: Pick<CarRecord, 'name' | 'looks'>, entries: readonly Entry[], today: string): Care {
  const model = modelOf(car.name);
  const plan = only(entries, 'plan')[0] ?? null;
  const mileage = mileageOf(entries, today);
  const year = readName(car.name).year;
  const young = !!year && Number(year) >= Number(today.slice(0, 4)) - 1;
  const since = plan?.since ?? (year && !young ? `${year}-01` : null);
  const works = only(entries, 'work');
  const doneOn = (job: string) => works.find((work) => isDoneWith(job, work));

  const jobsOfCode = (code: string) => model?.display.codes.find(({ id }) => id === code)?.jobs ?? [];
  const asked = only(entries, 'asked').filter(({ over }) => !over).flatMap((entry) => {
    const jobs = [...new Set(entry.codes.flatMap(jobsOfCode))];
    const wanted = jobs.filter((job) => !plan?.jobs?.[job]?.off);
    const open = wanted.filter((job) => {
      const work = doneOn(job);
      return !work || happenedOn(work) < entry.on;
    });
    // What no job stands for stays open until the owner says that it is taken care of.
    return open.length > 0 || jobs.length === 0 ? [{ entry, open, begun: open.length < wanted.length }] : [];
  });

  const known = jobsFor(looksOf(car));
  const lines = new Map(model?.care.map((line) => [line.job, line]));
  const own = (job: JobId) => plan?.jobs?.[job];
  const scheduled = known.filter(({ id, every }) => lines.has(id) || own(id) || (!model && every) || asked.some(({ open }) => open.includes(id)));

  const itemOf = (job: Job, oil: CareItem | null): CareItem => {
    const line = lines.get(job.id) ?? null;
    const wish = own(job.id);
    const manual = (plan?.use === 'hard' && line?.hard) || line?.every;
    const every = wish?.every ?? manual ?? (model ? null : (job.every ?? null)) ?? null;
    const from = wish?.every ? 'owner' : line?.page ? 'manual' : 'rule of thumb';
    const work = doneOn(job.id);
    const last = work ? { on: happenedOn(work), km: work.odometer ?? kmOn(mileage, happenedOn(work)), work } : null;
    const asking = asked.find(({ open }) => open.includes(job.id))?.entry ?? null;
    const long = every ? lengthOf(every, mileage.pace) : 365;
    // Nobody remembers when they last looked under the hood, and nobody has to.
    const unknown = !last && (!!wish?.unknown || long < OFTEN);
    const item = { job, last, every, from, line, asked: asking, unknown } as const;
    const none = { on: null, km: null };
    if (wish?.off) return { ...item, state: 'off', due: none, left: Infinity, withOil: false, fromNew: false };

    const start = last ?? (since ? { on: since, km: 0 } : null);
    const due = start && every ? dueAfter(start, every) : none;
    const alone = start && every ? daysLeft(start, every, mileage, today) : Infinity;
    const withOil = !!oil && oil.state !== 'off' && !wish?.every && goesWithOil(line, alone, last, oil, works);
    const left = withOil ? oil.left : alone;

    const fromNew = !last && left > -past(long);
    const state: CareState = asking ? 'asked'
      : unknown ? 'due'
      : withOil && oil.state === 'asked' ? 'due'
      : withOil && (oil.state === 'due' || oil.state === 'no-record') ? oil.state
      : left === Infinity ? (line?.codes && !every ? 'when-asked' : 'no-record')
      : !last && !fromNew ? 'no-record'
      : left <= 0 ? 'due'
      : left <= near(long) ? 'soon'
      : 'later';
    return { ...item, state, due, left: asking ? Math.min(left, 0) : left, withOil, fromNew };
  };

  const oilJob = scheduled.find(({ id }) => id === 'oil');
  const oil = oilJob ? itemOf(oilJob, null) : null;
  const items = scheduled.map((job) => (job.id === 'oil' && oil ? oil : itemOf(job, oil)));
  items.sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || Number(a.unknown) - Number(b.unknown) || a.left - b.left || a.job.name.localeCompare(b.job.name));
  return { model, plan, mileage, today, since, young, items, asked };
}

/** Whether a job is best done along with the next oil change. */
function goesWithOil(line: CareLine | null, left: number, last: CareItem['last'], oil: CareItem, works: readonly Work[]): boolean {
  if (!line?.withOil) return false;
  // What is overdue doesn't have to wait for an oil change that is months away.
  if (oil.state === 'later' && left < oil.left - CLOSE) return false;
  const changes = last ? works.filter((work) => work.jobs.includes('oil') && happenedOn(work) > last.on).length : 1;
  return changes >= line.withOil - 1 || left <= oil.left + CLOSE;
}

/** No more exact than the day it counts from. */
const dueAfter = ({ on, km }: { on: string; km: number | null }, every: Every) => ({
  on: every.months ? addMonths(on, every.months).slice(0, every.months % 12 ? Math.max(on.length, 7) : on.length) : null,
  km: every.km && km !== null ? km + every.km : null,
});

function daysLeft(start: { on: string; km: number | null }, every: Every, { now, pace }: MileageNow, today: string): number {
  const byDate = every.months ? daysBetween(today, addMonths(start.on, every.months)) : Infinity;
  if (!every.km) return byDate;
  // A car that hardly moves would never get there, and nobody plans further than this anyway.
  const speed = Math.max(pace, 1);
  // Without a mileage, the days since then have to say how far it went.
  const byDistance = start.km !== null && now !== null ? (start.km + every.km - now) / speed : every.km / speed - daysBetween(start.on, today);
  return Math.min(byDate, byDistance);
}

const lengthOf = ({ km, months }: Every, pace: number) =>
  Math.min(months ? months * DAYS_A_MONTH : Infinity, km ? km / Math.max(pace, 1) : Infinity);

/** Days. What comes around more often than this is a habit, not a service. */
const OFTEN = 60;
/** Days. Two jobs this close together are one visit. */
const CLOSE = 45;
/** How many days ahead it is worth a mention: a month, or less for what comes around often. */
const near = (long: number) => Math.min(30, long * 0.15);
/** How late a job may be before a new car can no longer be the reason that nothing is logged. */
const past = (long: number) => Math.min(60, long * 0.2);

/** Work that is best done in one go. */
export interface Service {
  /** Changes when it gets more urgent, so that "Not now" doesn't hold back what is due by then. */
  id: string;
  state: 'asked' | 'due' | 'soon';
  /** The one it is about comes first. */
  items: CareItem[];
  asked: Asked | null;
  /** Some of what the display asked for is already done. */
  begun: boolean;
  left: number;
}

/** What to do now or soon. */
export function servicesOf({ items, asked }: Care): Service[] {
  const services: Service[] = asked.map(({ entry, open, begun }) => {
    const own = open.flatMap((job) => items.find((item) => item.job.id === job) ?? []);
    return { id: `asked/${entry.id}`, state: 'asked', items: own, asked: entry, begun, left: 0 };
  });
  const taken = new Set(asked.flatMap(({ open }) => open));
  const add = (item: CareItem, others: CareItem[] = []) => {
    if (item.state !== 'due' && item.state !== 'soon' && item.state !== 'asked') return;
    services.push({ id: `${item.job.id}/${item.state}`, state: item.state, items: [item, ...others], asked: null, begun: false, left: item.left });
  };
  const along = items.filter(({ withOil, unknown, job }) => withOil && !unknown && !taken.has(job.id));
  const withAsked = services.find(({ items: own }) => own.some(({ job }) => job.id === 'oil'));
  if (withAsked) withAsked.items.push(...along);
  for (const item of items) {
    if (taken.has(item.job.id)) continue;
    if (item.job.id === 'oil') add(item, along);
    else if (!along.includes(item)) add(item);
  }
  return services;
}

/** What nobody has logged although it should have been done by now. */
export const unrecorded = ({ items }: Care): CareItem[] => items.filter(({ state }) => state === 'no-record');

const round = (km: number, units: Units) => {
  const distance = fromKm(km, units);
  const step = units === 'metric' && distance >= 10_000 ? 1000 : 100;
  return `${(Math.round(distance / step) * step).toLocaleString('en-US')} ${distanceUnit(units)}`;
};

/** 'Every 5,000 mi or 12 months', and 'Every year' */
export function everyText({ km, months }: Every, units: Units): string {
  const parts = [km && round(km, units), months && monthsText(months)].filter(Boolean);
  return `Every ${parts.join(' or ')}`.replace(/^Every 1 month$/, 'Every month').replace(/^Every 12 months$/, 'Every year');
}

const monthsText = (months: number) => (months % 12 === 0 && months > 12 ? `${months / 12} years` : `${months} ${months === 1 ? 'month' : 'months'}`);

/** Why the plan says so: 'Owner’s manual, page 6-5'. */
export function sourceText({ from, line, every }: CareItem): string {
  if (from === 'owner') return 'Set by you';
  if (line?.page) return /^\d/.test(line.page) ? `Owner’s manual, page ${line.page}` : `Owner’s manual, “${line.page}”`;
  return every ? 'A common rule, not from the manual' : 'No fixed interval';
}

/** 'Aug 3, 2026 at 110,200 mi' */
export function lastText({ last }: CareItem, units: Units): string | null {
  if (!last) return null;
  const at = last.work.odometer === undefined ? '' : ` at ${formatDistance(last.work.odometer, units)}`;
  return `${formatOn(last.on)}${at}`;
}

/** Whether it counts from other work, like the next tire rotation from the day of the new tires. */
export const isNewSince = ({ job, last }: CareItem): boolean => !!last && !last.work.jobs.includes(job.id);

/** 'Last done Aug 3, 2026 at 110,200 mi' */
export function lastDoneText(item: CareItem, units: Units): string | null {
  const last = lastText(item, units);
  return last && `${isNewSince(item) ? 'New on' : 'Last done'} ${last}`;
}

/** The mileage that makes it due. `null` if the day comes first, because by then the car won't have that many miles. */
export const dueAt = ({ due, left }: CareItem, { now, pace }: MileageNow): number | null =>
  due.km !== null && now !== null && (due.km - now) / Math.max(pace, 1) <= left + 1 ? due.km : null;

/** When it is due, short enough for a list. */
export function dueText(item: CareItem, { today, model, mileage }: Care, units: Units): string {
  const { state, due, left, line, withOil, unknown, asked } = item;
  if (state === 'off') return 'Turned off';
  if (asked) return `The car has asked since ${formatOn(asked.on)}`;
  if (state === 'when-asked') return whenAsked(line, model);
  if (unknown) return 'Never logged';
  if (state === 'no-record') return 'Not in the log yet';
  if (withOil) return state === 'due' ? 'With the oil change' : 'With the next oil change';
  const km = dueAt(item, mileage);
  if (state === 'due') {
    if (left > -7) return 'Due now';
    return `Due since ${km === null ? formatOn((due.on ?? addDays(today, left)).slice(0, 7)) : formatAbout(km, units)}`;
  }
  const far = km === null ? null : { at: `at about ${formatAbout(km, units)}`, left: `about ${formatAbout(km - (mileage.now ?? 0), units)} to go` };
  if (state === 'soon') return `Due ${inDays(left)}${far ? `, ${far.left}` : ''}`;
  // Years ahead, a month would only pretend to know.
  if (left > 1100) return far ? `A${far.at.slice(1)}` : formatOn(addDays(today, left).slice(0, 4));
  return `${formatOn(addDays(today, left).slice(0, 7))}${far ? `, ${far.at}` : line?.codes ? ', or when the car asks' : ''}`;
}

function inDays(days: number): string {
  if (days < 1.5) return 'tomorrow';
  if (days < 12) return `in ${Math.round(days)} days`;
  return days < 45 ? `in ${Math.round(days / 7)} weeks` : `in ${Math.round(days / DAYS_A_MONTH)} months`;
}

function whenAsked(line: CareLine | null, model: Model | null): string {
  const names = model?.display.codes.filter(({ id }) => line?.codes?.includes(id)).map(({ name }) => name) ?? [];
  return names.length > 0 ? `When the car shows ${names.join(' or ')}` : 'When the car asks';
}

export type Wish = NonNullable<Plan['jobs']>[string];

/** The owner's word on every job, with something else on this one. `null` takes it back. */
export function wishesWith(plan: Plan | null, job: string, changes: Wish | null): NonNullable<Plan['jobs']> {
  const { [job]: known, ...others } = plan?.jobs ?? {};
  const wish = Object.entries(changes ? { ...known, ...changes } : {}).filter(([, value]) => value !== undefined && value !== false);
  return wish.length > 0 ? { ...others, [job]: Object.fromEntries(wish) } : others;
}

/** The jobs of a car's model that nothing plans, for logging them anyway. */
export const otherJobs = (car: Pick<CarRecord, 'name' | 'looks'>, { items }: Care): Job[] =>
  jobsFor(looksOf(car)).filter(({ id }) => !items.some(({ job }) => job.id === id));

/** In words for a title: 'an oil change'. Ids of jobs a newer version added are left out. */
export const namesOf = (jobs: readonly string[]): string[] => jobs.flatMap((id) => jobOf(id)?.name ?? []);
