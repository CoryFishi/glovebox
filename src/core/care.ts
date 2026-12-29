import { core } from './core.ts';
import type { Units } from './format.ts';
import type { Job, JobId } from './jobs.ts';
import type { MileageNow } from './mileage.ts';
import type { CareLine, Model } from './models/index.ts';
import type { Asked, CarRecord, Entry, Every, Plan, Work } from './records.ts';

/** What a car needs and when, from its manual, its log and what the owner decided. */
export type CareState = 
/** The car's own display asks for it. */
'asked' | 'due' | 'soon' | 'later'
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
  last: {
    on: string;
    km: number | null;
    work: Work;
  } | null;
  every: Every | null;
  from: 'owner' | 'manual' | 'rule of thumb';
  /** What the manual says about it. */
  line: CareLine | null;
  /** By the calendar, and by the odometer. */
  due: {
    on: string | null;
    km: number | null;
  };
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
  asked: {
    entry: Asked;
    open: JobId[];
    begun: boolean;
  }[];
}
/** `entries` are the car's, newest first. */
export const careOf: (car: Pick<CarRecord, 'name' | 'looks'>, entries: readonly Entry[], today: string) => Care = core.of('care', 'careOf');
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
export const servicesOf: ({ items, asked }: Care) => Service[] = core.of('care', 'servicesOf');
/** What nobody has logged although it should have been done by now. */
export const unrecorded: ({ items }: Care) => CareItem[] = core.of('care', 'unrecorded');
/** 'Every 5,000 mi or 12 months', and 'Every year' */
export const everyText: ({ km, months }: Every, units: Units) => string = core.of('care', 'everyText');
/** Why the plan says so: 'Owner’s manual, page 6-5'. */
export const sourceText: ({ from, line, every }: CareItem) => string = core.of('care', 'sourceText');
/** 'Aug 3, 2026 at 110,200 mi' */
export const lastText: ({ last }: CareItem, units: Units) => string | null = core.of('care', 'lastText');
/** Whether it counts from other work, like the next tire rotation from the day of the new tires. */
export const isNewSince: ({ job, last }: CareItem) => boolean = core.of('care', 'isNewSince');
/** 'Last done Aug 3, 2026 at 110,200 mi' */
export const lastDoneText: (item: CareItem, units: Units) => string | null = core.of('care', 'lastDoneText');
/** The mileage that makes it due. `null` if the day comes first, because by then the car won't have that many miles. */
export const dueAt: ({ due, left }: CareItem, { now, pace }: MileageNow) => number | null = core.of('care', 'dueAt');
/** When it is due, short enough for a list. */
export const dueText: (item: CareItem, { today, model, mileage }: Care, units: Units) => string = core.of('care', 'dueText');
export type Wish = NonNullable<Plan['jobs']>[string];
/** The owner's word on every job, with something else on this one. `null` takes it back. */
export const wishesWith = (plan: Plan | null, job: string, changes: Wish | null): NonNullable<Plan['jobs']> =>
  // A field that is taken out is there as `undefined`, which can't travel.
  wishes(plan, job, changes && Object.fromEntries(Object.entries(changes).map(([name, value]) => [name, value ?? null])));
const wishes: (plan: Plan | null, job: string, changes: object | null) => NonNullable<Plan['jobs']> = core.of('care', 'wishesWith');
/** The jobs of a car's model that nothing plans, for logging them anyway. */
export const otherJobs: (car: Pick<CarRecord, 'name' | 'looks'>, { items }: Care) => Job[] = core.of('care', 'otherJobs');
