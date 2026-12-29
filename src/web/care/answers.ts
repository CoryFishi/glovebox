import { careOf, type Care, type CareItem } from '../../core/care.ts';
import { addDays, daysBetween } from '../../core/days.ts';
import { NOT_A_MILEAGE } from '../../core/format.ts';
import type { JobGroup } from '../../core/jobs.ts';
import { firstYear, readName } from '../../core/name.ts';
import type { CarNow } from '../../core/now.ts';
import { entriesOf, freeMoment, newEntry, type CarRecord, type Entry, type Plan, type Work } from '../../core/records.ts';
import { isSame } from '../../core/versions.ts';
import { planWith } from '../actions.ts';

/** What the setup form asks, and what the plan makes of the answers. */

/** What somebody remembers about one job. One of the two is enough. */
export interface Memory<Mileage = string> {
  /** '2024-05-11', '2024-05' or '2024' */
  on: string;
  mileage: Mileage;
}

/** Everything as it was typed, or with its mileages as `typedKm` reads them. */
export interface Answers<Mileage = string> {
  /** Empty if nobody knows yet, like all the others. */
  engine: string;
  since: string;
  /** What the dash shows today. */
  mileage: Mileage;
  use: Plan['use'];
  /** By the id of a job. What nobody answered is missing. */
  past: Record<string, Memory<Mileage> | 'unknown'>;
}

/** In kilometers. `undefined` if nothing was typed, and `null` if it can't be read. */
export type ReadKm = number | null | undefined;

export function readAnswers({ mileage, past, ...others }: Answers, read: (text: string) => ReadKm): Answers<ReadKm> {
  const known = Object.entries(past).map(([job, memory]) => [job, memory === 'unknown' ? memory : { ...memory, mileage: read(memory.mileage) }] as const);
  return { ...others, mileage: read(mileage), past: Object.fromEntries(known) };
}

/** Whether the owner once said that nobody knows when it was done. */
const isGivenUp = ({ last, state, job }: CareItem, plan: Plan | null) => !last && state !== 'off' && plan?.jobs?.[job.id]?.unknown === true;

/** The form as it opens, with what was said before. */
export function answersOf({ car, care: { plan, items, young } }: CarNow): Answers {
  return {
    engine: plan?.engine ?? '',
    since: plan?.since ?? (young ? '' : (readName(car.name).year ?? '')),
    mileage: '',
    use: plan?.use,
    past: Object.fromEntries(items.filter((item) => isGivenUp(item, plan)).map(({ job }) => [job.id, 'unknown'])),
  };
}

/** What somebody remembers best and what matters most comes first. */
const ORDER: JobGroup[] = ['wheels', 'filters', 'fluids', 'engine', 'electrical', 'body', 'brakes', 'checks', 'papers'];
const rank = ({ job }: CareItem) => (job.id === 'oil' ? -1 : ORDER.indexOf(job.group));

export interface Foreseen {
  /** What would be saved. */
  plan: Plan;
  added: Entry[];
  /** Everything as it would be then. */
  care: Care;
  /** The same without what was done before. */
  before: Care;
  /** The jobs to ask about. What was answered stays among them, so nothing jumps while somebody fills them in. */
  gaps: CareItem[];
}

/** What would become of the plan and the log with these answers. */
export function foresee(now: CarNow, answers: Answers<ReadKm>, at = new Date()): Foreseen {
  const { car, entries, care: { today, mileage: { last }, young } } = now;
  const others = entries.filter(({ kind }) => kind !== 'plan');
  const careWith = (plan: Plan, added: Entry[]) => careOf(car, entriesOf([...others, plan, ...added], car.id), today);

  const { engine, use, mileage: km } = answers;
  // What the name of the car says already doesn't have to be told twice.
  const since = !young && answers.since === readName(car.name).year ? '' : answers.since;
  const planOf = (unknown: string[]) => planWith(now, { engine: engine || undefined, use, since: since || undefined, jobs: jobsWith(now, answers, unknown) });

  const isRead = !!km && !(last?.on === today && last.km === km);
  const read: Entry[] = isRead ? [newEntry('mileage', car.id, { by: 'owner', on: today, odometer: km }, freeMoment(entries, 'mileage', car.id, at))] : [];
  const plain = planOf([]);
  const before = careWith(plain, read);

  const works: Work[] = [];
  for (const [job, memory] of Object.entries(answers.past)) {
    if (memory === 'unknown') continue;
    // Backwards, because the seconds to come belong to what is logged right after this.
    const work = workFrom(car.id, job, memory, before, freeMoment([...entries, ...works], 'work', car.id, at, -1));
    if (work) works.push(work);
  }
  const added = [...read, ...works];
  // Some of it the other answers have settled by now, so it doesn't have to count as due.
  const open = new Set<string>(careWith(plain, added).items.filter(isGap).map(({ job }) => job.id));
  const plan = planOf(Object.keys(answers.past).filter((job) => answers.past[job] === 'unknown' && open.has(job)));
  const care = careWith(plan, added);

  const asked = before.items.filter((item) => isGap(item) || answers.past[item.job.id]).sort((a, b) => rank(a) - rank(b));
  return { plan, added, care, before, gaps: asked.flatMap(({ job }) => care.items.find((item) => item.job.id === job.id) ?? []) };
}

const isGap = ({ state, last }: CareItem) => state === 'no-record' && !last;

/** The owner's own word on each job, with what is unknown now instead of what was. */
function jobsWith({ care: { plan, items } }: CarNow, { past }: Answers<ReadKm>, unknown: string[]): Plan['jobs'] {
  const known = plan?.jobs ?? {};
  const asked = new Set<string>([...Object.keys(past), ...items.filter((item) => isGivenUp(item, plan)).map(({ job }) => job.id)]);
  const jobs = [...new Set([...Object.keys(known), ...unknown])].flatMap((id) => {
    const { unknown: was, ...rest } = known[id] ?? {};
    const all = { ...rest, ...((asked.has(id) ? unknown.includes(id) : was) && { unknown: true }) };
    return Object.keys(all).length > 0 ? [[id, all] as const] : [];
  });
  return Object.fromEntries(jobs);
}

function workFrom(car: string, job: string, { on, mileage: km }: Memory<ReadKm>, before: Care, at: Date): Work | null {
  const day = on || (km && whenAt(km, before));
  if (!day) return null;
  return newEntry('work', car, { by: 'owner', on: day, jobs: [job], ...(km && { odometer: km }), ...(!on && { text: 'Nobody knew the day, so it was worked out from the mileage.' }) }, at);
}

/** Days. Between readings further apart than this, a month would only pretend to know. */
const ROUGH = 1100;

/** When the odometer must have stood there, judging by the readings around it: '2024-05', or only '2017'. `null` if nothing says it. */
export function whenAt(km: number, { mileage: { stands, now }, since, today }: Pick<Care, 'mileage' | 'since' | 'today'>): string | null {
  const known = [...(now === null ? [] : [{ on: today, km: now }]), ...stands, ...(since ? [{ on: since, km: 0 }] : [])];
  const after = known.findLast((stand) => stand.km >= km);
  const before = known.find((stand) => stand.km <= km);
  if (!after || !before) return null;
  const days = daysBetween(before.on, after.on);
  const share = after.km > before.km ? (km - before.km) / (after.km - before.km) : 0;
  return addDays(before.on, days * share).slice(0, days > ROUGH ? 4 : 7);
}

/** Why the plan can't do anything with it. `null` if it can. */
export function wrongWith({ on, mileage: km }: Memory<ReadKm>, { before }: Pick<Foreseen, 'before'>): string | null {
  if (km === null) return NOT_A_MILEAGE;
  if (on || !km || whenAt(km, before)) return null;
  return before.mileage.now !== null && km > before.mileage.now
    ? 'That’s more than it has today. Check the number, or pick a year.'
    : 'Pick a year too. The mileage alone doesn’t say when it was.';
}

/** Whether saving it changes the plan. */
export function isNews({ care: { plan: before } }: CarNow, plan: Plan): boolean {
  const said = (one: Plan | null) => [one?.engine, one?.use, one?.since, one?.jobs ?? {}];
  return !isSame(said(before), said(plan));
}

/** The first year to choose from. Without a name that says it, thirty years back. */
export const earliestYear = ({ since, today }: Pick<Care, 'since' | 'today'>, car?: Pick<CarRecord, 'name'>): number =>
  (car && firstYear(car.name)) ?? (since ? Number(since.slice(0, 4)) : Number(today.slice(0, 4)) - 30);

/** As much of a day as was picked and can have been: '2024-05' for May 2024 without a day. */
export function dayFrom(parts: readonly string[], today: string): string {
  const missing = parts.indexOf('');
  const known = missing < 0 ? [...parts] : parts.slice(0, missing);
  const isPossible = (day: string) => day <= today.slice(0, day.length) && (day.length < 10 || addDays(day, 0) === day);
  while (known.length > 1 && !isPossible(known.join('-'))) known.pop();
  return known.join('-');
}
