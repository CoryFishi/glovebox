import * as z from 'zod';
import { addDays, formatOn, lastDayOf, mayBeSame } from '../core/days.ts';
import { formatDistance, formatGuess, toKm, toLiters, type Units } from '../core/format.ts';
import { JOBS } from '../core/job-list.ts';
import { jobOf, jobsFor, type JobId } from '../core/jobs.ts';
import { onDay } from '../core/logbook.ts';
import { BODIES, ENGINES } from '../core/looks.ts';
import { contradicts, kmOn, mileageOf, type Stand } from '../core/mileage.ts';
import { readName } from '../core/name.ts';
import type { CarNow } from '../core/now.ts';
import { placesOf, type PlaceId } from '../core/places.ts';
import type { Entry } from '../core/records.ts';
import { SYMPTOMS } from '../core/symptom-list.ts';
import type { SymptomId } from '../core/symptoms.ts';
import { lower } from '../core/words.ts';

/** What the tools share: what they do to the folder, what they ask for in the same words, and what has to be right about it before anything is saved. */

export const LOOKS = { readOnlyHint: true, openWorldHint: false };
export const ADDS = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const CHANGES = { ...ADDS, idempotentHint: true };
export const REPLACES = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

type Ids<T extends string> = [T, ...T[]];

export const JOB = z.enum(Object.keys(JOBS) as Ids<JobId>);
export const SYMPTOM = z.enum(Object.keys(SYMPTOMS) as Ids<SymptomId>);
export const PLACES = z
  .array(z.enum([...new Set(BODIES.flatMap((body) => ENGINES[body].flatMap((engine) => placesOf({ body, engine }).map(({ id }) => id))))] as Ids<PlaceId>))
  .max(20);

export const CAR = { car: z.string().optional().describe('The car’s name or a part of it, such as “Torrent”, or what its owner calls it. Only needed if there are several cars.') };

export const DAY = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/, 'Write a day as 2026-12-27, or as 2026-12 or 2026 if nobody knows it better');

const DISTANCE = z.number().min(0).max(2_000_000);
export const ODOMETER = {
  miles: DISTANCE.optional().describe('What the odometer showed then, in miles. Leave it out if the owner doesn’t know. Never estimate it.'),
  km: DISTANCE.optional().describe('The same in kilometers, instead of miles'),
};

export const COST = z.object({
  amount: z.number().min(0).max(10_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Three capital letters, such as USD').describe('Three letters, such as USD'),
});

export const text = (most: number) => z.string().trim().min(1).max(most);

export const PAPERS = {
  papers: z.array(text(1000)).max(20).optional().describe('The papers behind it, each by its key, its name in the inbox, or the path of any other file'),
};

export const CONFIRMED = {
  owner_confirmed: z.boolean().default(false).describe('Saves it although it doesn’t fit the rest of the log. Only after this tool has refused it and the owner said that it is right as it is.'),
};

/** What zod gives for something that may be left out. */
export type Maybe<T> = T | undefined;
export interface Distance {
  miles?: Maybe<number>;
  km?: Maybe<number>;
}
export interface Confirmed {
  owner_confirmed: boolean;
}
export interface Papered {
  papers?: Maybe<string[]>;
}

/** `undefined` if nobody knows it. */
export function kmOf({ miles, km }: Distance): Maybe<number> {
  if (miles !== undefined && km !== undefined) throw new Error('Give the distance in miles or in km, but not both.');
  if (miles !== undefined) return toKm(miles, 'us');
  return km === undefined ? undefined : toKm(km, 'metric');
}

export function litersOf({ gallons, liters }: { gallons?: Maybe<number>; liters?: Maybe<number> }): Maybe<number> {
  if (gallons !== undefined && liters !== undefined) throw new Error('Give the amount in gallons or in liters, but not both.');
  if (gallons !== undefined) return toLiters(gallons, 'us');
  return liters === undefined ? undefined : toLiters(liters, 'metric');
}

/** A record has no empty lists. */
export const some = <T>(list: Maybe<T[]>): Maybe<T[]> => (list?.length ? list : undefined);

interface Checked {
  on?: Maybe<string>;
  odometer?: Maybe<number>;
  jobs?: Maybe<readonly string[]>;
  places?: Maybe<readonly string[]>;
}

/** Refuses what can't be right about an entry. `without` is the one that is being changed. */
export function check({ on, odometer: km, jobs = [], places = [] }: Checked, now: CarNow, units: Units, isConfirmed = false, without?: Entry): void {
  checkJobs(jobs, now);
  checkPlaces(places, now);
  if (!on) return;
  checkDay(on, now);
  if (on > now.care.today.slice(0, on.length)) throw new Error(`${formatOn(on)} is still to come, because today is ${formatOn(now.care.today)}. The log is for what has happened, and add_to_do is for what is planned.`);
  if (km !== undefined && !isConfirmed) checkMileage({ on, km }, now, units, without);
}

function checkDay(on: string, { car }: Pick<CarNow, 'car'>): void {
  // Without this, February 31 would quietly become a day in March.
  if (on.length === 10 && addDays(on, 0) !== on) throw new Error(`There is no ${on} in the calendar. Ask the owner which day is right.`);
  const { year } = readName(car.name);
  // Next year's cars are sold from summer on.
  if (year && Number(on.slice(0, 4)) < Number(year) - 1) throw new Error(`This car is from ${year}, so ${formatOn(on)} can’t be right. Ask the owner which day it was.`);
}

/** Refuses a reminder for a day or a mileage that is over already. */
export function checkDue({ on, odometer: km }: Pick<Checked, 'on' | 'odometer'>, now: CarNow, units: Units): void {
  const { today, mileage } = now.care;
  if (on) checkDay(on, now);
  if (on && lastDayOf(on) < today) throw new Error(`${formatOn(on)} is over already, because today is ${formatOn(today)}. Check the year.`);
  if (km !== undefined && mileage.now !== null && km <= mileage.now) {
    throw new Error(`The car already has about ${formatGuess(mileage.now, units)}. Give what the odometer will show when it is due, not how far away that is.`);
  }
}

/** The plan would leave such a mileage out without a word and count from its own estimate instead. */
function checkMileage({ on, km }: Stand, { care, entries }: CarNow, units: Units, without?: Entry): void {
  const mileage = without ? mileageOf(entries.filter(({ id }) => id !== without.id), care.today) : care.mileage;
  // Of two readings from one day, nobody knows which came first.
  const other = contradicts({ stands: mileage.stands.filter((stand) => !mayBeSame(stand.on, on)) }, { on: lastDayOf(on), km });
  if (!other) return;
  const guess = kmOn(mileage, on);
  throw new Error([
    `Nothing was saved, because ${formatDistance(km, units)} ${onDay(on)} doesn’t fit the log. It has ${formatDistance(other.km, units)} ${onDay(other.on)}${guess === null ? '' : `, and going by all its readings, the car had about ${formatGuess(guess, units)} ${onDay(on)}`}.`,
    'Tell the owner and ask them to look again, because the day or one of the two readings must be wrong.',
    'If nobody can tell the mileage, leave it out. If the owner says that it is right, call this again with owner_confirmed.',
  ].join(' '));
}

function checkJobs(jobs: readonly string[], { looks }: CarNow): void {
  const known = jobsFor(looks);
  const missing = jobs.filter((id) => !known.some((job) => job.id === id));
  if (missing.length > 0) throw new Error(`Glovebox has no such job for this car: ${missing.map((id) => `${jobOf(id)?.name ?? id} (${id})`).join(', ')}. If it was really done, say so in the title instead.`);
}

function checkPlaces(places: readonly string[], { looks }: CarNow): void {
  const known = placesOf(looks);
  const missing = places.filter((id) => !known.some((place) => place.id === id));
  if (missing.length > 0) throw new Error(`This car has no ${missing.join(' and no ')}. Its places are: ${known.map(({ id, name }) => `${id} (${lower(name)})`).join(', ')}.`);
}
