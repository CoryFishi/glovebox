/**
 * Days as owners remember them: '2026-12-27', or only '2026-12' or '2026'. They
 * are about the calendar on the wall, so no time zone may move them.
 */

const two = (number: number) => String(number).padStart(2, '0');
const written = (date: Date) => `${date.getUTCFullYear()}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}`;

/** The day of a moment, where the owner is. */
export function dayOf(at: string | Date): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The first day it could have been. Midnight in UTC, only for counting days. */
function start(day: string): Date {
  const [year = '1970', month = '01', date = '01'] = day.split('-');
  return new Date(`${year}-${month}-${date}T00:00:00Z`);
}

export function addDays(day: string, days: number): string {
  const date = start(day);
  date.setUTCDate(date.getUTCDate() + Math.round(days));
  return written(date);
}

/** January 31 and one month is the last day of February. */
export function addMonths(day: string, months: number): string {
  const date = start(day);
  const wanted = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(wanted, last));
  return written(date);
}

/** Whether the calendar has it. `addDays` would quietly turn February 31 into a day in March. */
export const isDay = (day: string): boolean => /^\d{4}(-\d\d){0,2}$/.test(day) && (day.length < 10 ? addMonths(day, 0).startsWith(day) : addDays(day, 0) === day);

/** The last day it could have been: '2026-08' becomes '2026-08-31'. */
export const lastDayOf = (day: string): string => (day.length === 10 ? day : addDays(addMonths(day, day.length === 7 ? 1 : 12), -1));

/** Whether both can be the same day, although one may only name the month or the year. */
export const mayBeSame = (a: string, b: string): boolean => a.startsWith(b) || b.startsWith(a);

/** Negative if `to` is the earlier one. */
export const daysBetween = (from: string, to: string): number => Math.round((start(to).getTime() - start(from).getTime()) / 86_400_000);

/** 'Dec 27, 2026', 'Dec 2026' or '2026' */
export function formatOn(day: string): string {
  const parts = day.split('-').length;
  if (parts === 1) return day;
  return start(day).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', ...(parts === 3 && { day: 'numeric' }) });
}
