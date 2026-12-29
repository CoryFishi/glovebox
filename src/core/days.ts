import { core } from './core.ts';

/**
 * Days as owners remember them: '2026-12-27', or only '2026-12' or '2026'. They
 * are about the calendar on the wall, so no time zone may move them.
 */
/** The day of a moment, where the owner is. */
export const dayOf: (at: string | Date) => string = core.of('days', 'dayOf');
export const addDays: (day: string, days: number) => string = core.of('days', 'addDays');
/** January 31 and one month is the last day of February. */
export const addMonths: (day: string, months: number) => string = core.of('days', 'addMonths');
/** Whether the calendar has it. `addDays` would quietly turn February 31 into a day in March. */
export const isDay: (day: string) => boolean = core.of('days', 'isDay');
/** The last day it could have been: '2026-08' becomes '2026-08-31'. */
export const lastDayOf: (day: string) => string = core.of('days', 'lastDayOf');
/** Whether both can be the same day, although one may only name the month or the year. */
export const mayBeSame: (a: string, b: string) => boolean = core.of('days', 'mayBeSame');
/** Negative if `to` is the earlier one. */
export const daysBetween: (from: string, to: string) => number = core.of('days', 'daysBetween');
/** 'Dec 27, 2026', 'Dec 2026' or '2026' */
export const formatOn: (day: string) => string = core.of('days', 'formatOn');
