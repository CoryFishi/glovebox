import { dueAt, dueText, everyText, servicesOf, type Care, type CareItem, type Service } from '../../core/care.ts';
import { addDays, daysBetween, formatOn } from '../../core/days.ts';
import { formatAbout, formatDistance, type Units } from '../../core/format.ts';
import type { JobId } from '../../core/jobs.ts';
import { kmOn } from '../../core/mileage.ts';
import { happenedOn, only, type Entry, type Every, type Work } from '../../core/records.ts';
import { lower } from '../../core/words.ts';

/** What the pages of the care plan work out on top of src/core/care.ts. */

/** Jobs that are done in one go. */
export interface Visit {
  id: string;
  /** The one it is about comes first. Empty only if the car shows something its manual doesn't explain. */
  items: CareItem[];
  /** What the plan suggests, once it is time. */
  service: Service | null;
}

export interface Groups {
  now: Visit[];
  /** Jobs nobody can date, as soon as there are too many of them to stand among the others. */
  catchUp: Visit[];
  soon: Visit[];
  /** By when they come. */
  later: Visit[];
}

/** The same number as in suggestions.ts, so both say "Catch up on 5 jobs" or neither does. */
const FEW_UNDATED = 2;

/** Everything the plan has a time for. Nothing gets lost: what no visit takes along stands for itself. */
export function groupsOf(care: Care): Groups {
  const visits = servicesOf(care).map((service) => ({ id: service.id, items: service.items, service }));
  const undated = visits.filter(({ items: [main], service }) => main?.unknown && !service.asked);
  const catchUp = undated.length > FEW_UNDATED ? undated : [];

  const told = new Set(visits.flatMap(({ items }) => items.map(({ job }) => job.id)));
  const rest = care.items.filter((item) => !told.has(item.job.id) && (item.state === 'due' || item.state === 'soon' || item.state === 'later'));
  const oil = rest.find(({ job }) => job.id === 'oil');
  const along = oil ? rest.filter(({ withOil }) => withOil) : [];
  return {
    now: visits.filter((visit) => visit.service.state !== 'soon' && !catchUp.includes(visit)),
    catchUp,
    soon: visits.filter(({ service }) => service.state === 'soon'),
    later: rest.filter((item) => !along.includes(item)).map((item) => ({ id: item.job.id, items: item === oil ? [item, ...along] : [item], service: null })),
  };
}

/** How much of the way from the last time to the next one is behind us, up to 1, which means due. `null` if nobody can say. */
export function passedOf({ state, unknown, last, left }: CareItem, { since, today }: Pick<Care, 'since' | 'today'>): number | null {
  if (state === 'asked') return 1;
  const from = last?.on ?? since;
  if (unknown || state === 'no-record' || !from || !Number.isFinite(left)) return null;
  const gone = Math.max(0, daysBetween(from, today));
  return left <= 0 ? 1 : gone / (gone + left);
}

/** Whether it is time, for the page about one job: 'About 11,300 mi to go'. Only what is far away reads other than in the list. */
export function leftText(item: CareItem, care: Care, units: Units): string {
  const { state, withOil, left } = item;
  if (state !== 'later' || withOil || !Number.isFinite(left)) return dueText(item, care, units);
  const km = dueAt(item, care.mileage);
  return `${km === null ? spanText(left) : `About ${formatAbout(km - (care.mileage.now ?? 0), units)}`} to go`;
}

/** Where the gauge ends: 'Mar 2028, at about 128,000 mi'. `null` for what is due, because then it is full. */
export function endText(item: CareItem, care: Care, units: Units): string | null {
  const { state, withOil, left } = item;
  if (withOil || !Number.isFinite(left)) return null;
  if (state === 'later') return dueText(item, care, units);
  if (state !== 'soon') return null;
  const km = dueAt(item, care.mileage);
  return `${formatOn(addDays(care.today, left).slice(0, 7))}${km === null ? '' : `, at about ${formatAbout(km, units)}`}`;
}

/** What the plan goes by if the owner doesn't want it another way. */
export const usualOf = ({ job, line }: CareItem, { model, plan }: Pick<Care, 'model' | 'plan'>): Every | null =>
  (plan?.use === 'hard' && line?.hard) || line?.every || (model ? null : (job.every ?? null));

/** What makes it due: 'With every oil change, and at least every 8,000 mi'. `null` if nothing does. */
export function rhythmText({ line }: CareItem, every: Every | null, { model }: Pick<Care, 'model'>, units: Units): string | null {
  const limit = every && everyText(every, units);
  // A letter stands for itself, but words need to be told apart from the sentence.
  const names = model?.display.codes.filter(({ id }) => line?.codes?.includes(id)).map(({ name }) => (name.length > 2 ? `“${name}”` : name)) ?? [];
  const first = line?.withOil ? `With every ${line.withOil === 2 ? 'second ' : ''}oil change` : names.length > 0 ? `When the car shows ${names.join(' or ')}` : null;
  return first && limit ? `${first}, and at least ${lower(limit)}` : (first ?? limit);
}

const MONTH = 30.44;

/** '9 days', '3 weeks', '15 months' or 'About 4 years' */
export function spanText(days: number): string {
  const many = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;
  if (days < 14) return many(Math.max(1, Math.round(days)), 'day');
  if (days < 60) return many(Math.round(days / 7), 'week');
  const months = Math.round(days / MONTH);
  return months <= 24 ? many(months, 'month') : `About ${many(Math.round(months / 12), 'year')}`;
}

export interface Time {
  work: Work;
  /** '6 months and 4,573 mi after the one before' */
  apart: string | null;
}

/** Every time a job was done, newest first. */
export function timesOf(job: JobId, entries: readonly Entry[], { mileage }: Pick<Care, 'mileage'>, units: Units): Time[] {
  const works = only(entries, 'work').filter(({ jobs }) => jobs.includes(job));
  return works.map((work, index) => {
    const before = works[index + 1];
    if (!before) return { work, apart: null };
    const days = daysBetween(happenedOn(before), happenedOn(work));
    const [from, to] = [before, work].map((one) => one.odometer ?? kmOn(mileage, happenedOn(one)));
    const km = from != null && to != null && to > from ? to - from : null;
    const isRead = before.odometer !== undefined && work.odometer !== undefined;
    const parts = [days > 0 && spanText(days).replace('About', 'about'), km !== null && (isRead ? formatDistance(km, units) : `about ${formatAbout(km, units)}`)].filter(Boolean);
    return { work, apart: parts.length > 0 ? `${parts.join(' and ')} after the one before` : null };
  });
}
