import { causesLeft } from '../../core/for-claude.ts';
import { jobOf, jobsFor, type Job } from '../../core/jobs.ts';
import { nameOf, titleOf } from '../../core/logbook.ts';
import type { Looks } from '../../core/looks.ts';
import type { CarNow } from '../../core/now.ts';
import { placesOf } from '../../core/places.ts';
import { only, type Entry, type NoticedEntry, type Work } from '../../core/records.ts';
import { symptomOf } from '../../core/symptoms.ts';
import { keyOf, type Known } from '../route.ts';
import type { Mark } from '../stage/Stage.tsx';
import { openAgain } from './changes.ts';

/** What the form for work knows by itself, and what it says in the end. */

export interface WorkDraft {
  jobs: string[];
  /** Ticked off from what the plan puts together. */
  along: string[];
  title: string;
  places: string[];
  on: string;
  mileage: string;
  doneBy: Work['doneBy'];
  shop: string;
  cost: string;
  /** Missing until somebody types here: then the form knows by itself what was bought for the job. */
  parts?: string;
  text: string;
  /** Whole ids, as the record has them. */
  fixes: string[];
  todos: string[];
}

/** How many letters fit into a title. */
const TITLE = 120;

/** A new entry with what is known about it. Ids that this car doesn't have are left out. */
export function draftFrom({ jobs = [], places = [], fixes = [], todo, text = '' }: Known, entries: readonly Entry[], today: string): WorkDraft {
  const idsOf = (keys: readonly string[], kind: Entry['kind']) => entries.filter((entry) => entry.kind === kind && keys.includes(keyOf(entry))).map(({ id }) => id);
  const ended = only(entries, 'noticed').find((entry) => fixes.includes(keyOf(entry)))?.over?.on;
  const isLong = text.length > TITLE;
  return {
    jobs: jobs.filter((id) => jobOf(id)),
    along: [],
    title: isLong ? `${text.slice(0, TITLE - 1).trimEnd()}…` : text,
    places: [...places],
    on: ended ?? today,
    mileage: '',
    doneBy: undefined,
    shop: '',
    cost: '',
    text: isLong ? text : '',
    fixes: idsOf(fixes, 'noticed'),
    todos: idsOf(todo ? [todo] : [], 'to-do'),
  };
}

const FEW = 4;

/** The usual jobs for what it has to fix, or for where it was. */
export function likelyJobs({ fixes = [], places = [] }: Known, now: CarNow): Job[] {
  const problems = only(now.entries, 'noticed').filter((entry) => fixes.includes(keyOf(entry)));
  const forProblem = problems.flatMap((entry) => {
    const symptom = entry.symptom && symptomOf(entry.symptom);
    return symptom ? causesLeft(symptom, entry, now).flatMap(({ job }) => job ?? []) : [];
  });
  const all = jobsFor(now.looks);
  const first = all.filter(({ id }) => forProblem.includes(id)).sort((a, b) => forProblem.indexOf(a.id) - forProblem.indexOf(b.id));
  const there = all.filter((job) => job.places.some((place) => places.includes(place)));
  const isCheck = ({ group }: Job) => group === 'checks';
  // Whoever only looked at something didn't fix it.
  const checks = problems.length > 0 ? [] : there.filter(isCheck);
  return [...new Set([...first, ...there.filter((job) => !isCheck(job)), ...checks])].slice(0, FEW);
}

/** One name for each job, because one for each of its parts would hide the car. */
export function marksFor(looks: Looks, jobs: readonly string[]): Mark[] {
  return jobs.flatMap((id): Mark[] => {
    const job = jobOf(id);
    const meant: readonly string[] = job?.places ?? [];
    const parts = placesOf(looks).filter((place) => meant.includes(place.id)).flatMap((place) => place.parts);
    return job && parts.length > 0 ? [{ id: `job ${id}`, parts, label: job.short, tone: 'neutral' }] : [];
  });
}

/** The shops of this car, the last one first, and of many only those that fit what is typed. */
export function shopsIn(entries: readonly Entry[], typed: string): string[] {
  const start = typed.trim().toLowerCase();
  return [...new Set(only(entries, 'work').flatMap(({ shop }) => shop ?? []))].filter((name) => name !== typed && name.toLowerCase().includes(start)).slice(0, FEW);
}

/** What was saved, and what that did to the problems in the log. */
export function messageFor(work: Work, isNew: boolean, noticed: readonly NoticedEntry[]): string {
  const count = work.jobs.length + Number(work.title !== undefined);
  const closed = noticed.filter(({ over }) => over).map((entry) => `“${nameOf(entry)}”`);
  const more = [closed.length > 0 && `${closed.join(' and ')} ${closed.length === 1 ? 'counts' : 'count'} as fixed.`, openAgain(noticed)].filter(Boolean);
  // A third line would cover the buttons of the next form.
  const saved = !isNew ? 'Saved the changes.' : more.length > 0 ? 'Logged the work.' : count > 2 ? `Logged ${count} jobs.` : `Logged “${titleOf(work)}”.`;
  return [saved, ...more].join(' ');
}
