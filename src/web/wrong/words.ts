import { otherTimes, workFor } from '../../core/clues.ts';
import { dayOf, formatOn } from '../../core/days.ts';
import { formatDistance, formatGuess, type Units } from '../../core/format.ts';
import { nameOf, onDay, titleOf } from '../../core/logbook.ts';
import { kmOn } from '../../core/mileage.ts';
import { readName } from '../../core/name.ts';
import type { CarNow } from '../../core/now.ts';
import type { Problem } from '../../core/places.ts';
import type { NoticedEntry } from '../../core/records.ts';
import { symptomOf } from '../../core/symptoms.ts';
import { firstLine, listed, lower } from '../../core/words.ts';

/** Sentences about something the owner noticed. */

/** ', at 116,749 mi', or ', at about 116,200 mi' if the entry doesn't say. */
function mileageThen({ on, odometer }: NoticedEntry, { care }: CarNow, units: Units): string {
  if (odometer !== undefined) return `, at ${formatDistance(odometer, units)}`;
  // Of a whole year, no mileage would be true.
  const km = on.length > 4 ? kmOn(care.mileage, on) : null;
  return km === null ? '' : `, at about ${formatGuess(km, units)}`;
}

/** 'Since Dec 3, 2026, at about 116,200 mi' */
export function sinceText(entry: NoticedEntry, now: CarNow, units: Units): string {
  const { on, over, by } = entry;
  const began = on === now.care.today ? 'Began today' : over ? `Began ${onDay(on)}` : `Since ${formatOn(on)}`;
  return `${began}${mileageThen(entry, now, units)}${by === 'claude' ? ', logged by Claude' : ''}`;
}

/** 'Fixed on Jun 26, 2025', 'Went away today' */
export function overText({ over, on }: NoticedEntry, today: string): string {
  if (!over) return 'Still going on';
  const day = over.on === today ? 'today' : over.on === on && on.length === 10 ? 'the same day' : onDay(over.on);
  return `${over.how === 'fixed' ? 'Fixed' : 'Went away'} ${day}`;
}

/** What an earlier time means for this one: 'Back after it was fixed on Jun 26, 2025' */
export const backText = ({ over, on }: NoticedEntry): string => (over ? `Back after it ${over.how === 'fixed' ? 'was fixed' : 'went away'} ${onDay(over.on)}` : `Already open since ${formatOn(on)}`);

/** Of a longer story, the beginning is enough for a heading. */
const MOST_IN_HEADING = 60;

/** The name of a symptom, or how the owner's words begin. */
export function headingText(entry: NoticedEntry): string {
  const name = nameOf(entry);
  // With one letter more, a word that just fits isn't taken for the beginning of a longer one.
  const start = name.length > MOST_IN_HEADING ? `${name.slice(0, MOST_IN_HEADING + 1).replace(/\W*\s\S*$/, '')}…` : name;
  // Not 'iPhone won’t connect'.
  return /^[a-z][a-z’ ]/.test(start) ? start.charAt(0).toUpperCase() + start.slice(1) : start;
}

/** What the owner wrote, as far as the heading doesn't say it already. */
export function saidText(entry: NoticedEntry): string | undefined {
  const text = entry.text?.trim() ?? '';
  const heading = headingText(entry);
  // One that was cut off up there needs all of it.
  const isHeading = text.slice(0, heading.length).toLowerCase() === heading.toLowerCase();
  return (isHeading ? text.slice(heading.length).trim() : text) || undefined;
}

/** What stands above the suspects: how to go through them, and how sure they are. */
export function suspectsText(count: number, ruledOut: number | null): string {
  // Only after somebody has changed what the car looks like.
  if (count === 0) return 'The usual causes are parts your car doesn’t have.';
  if (ruledOut === null) return count === 1 ? 'A common cause. Yours may be another one.' : 'Common causes, the easiest to check first. Yours may be another one.';
  if (count > 1) return 'The easiest to check first. Tick off only what you’ve looked at or had tested. If a sign is missing, the part can still be bad.';
  return ruledOut > 0 ? 'Only this one is left. That makes it likely, but not certain.' : 'A common cause. Tick it off only if you’ve looked at it or had it tested. If the sign is missing, the part can still be bad.';
}

export const stuckText = (count: number): string => (count === 0 ? 'Not sure what to check?' : `Not sure how to check ${count === 1 ? 'it' : 'these'}?`);

/** What the car itself does: 'Hisses under the hood'. Not 'Gas pedal sticks', where a part does it. */
const DOES = /^(?!ABS|Gas|Lights|Windows|Wipers)\w+s\b/;

const LONG = 300;

/** What the owner can read out at a shop about a fault the car reports. */
export function faultText({ title, codes, ruledOut }: Problem, noticed: readonly NoticedEntry[], { car }: CarNow): string {
  const { year, make } = readName(car.name);
  const mine = year || make ? `my ${car.name}` : 'my car';
  const since = codes.map((code) => code.since).sort()[0];
  // A meaning can have brackets of its own, and a shop doesn’t need what is in them.
  const told = codes.map(({ code, meaning }) => `${code} (${lower(meaning.replace(/ \([^)]*\)/g, ''))})`);
  return [
    codes.length > 0 ? `The computer of ${mine} has stored the ${codes.length === 1 ? 'code' : 'codes'} ${listed(told)}` : `In the last check-up of ${mine}, this stood out: ${lower(title)}`,
    since && `I first saw ${codes.length === 1 ? 'it' : 'them'} ${onDay(dayOf(since))}`,
    noticed.length > 0 && `I’ve also noticed this: ${noticed.map((entry) => lower(nameOf(entry))).join('; ')}`,
    ruledOut.length > 0 && `I’ve already ruled out: ${ruledOut.map(lower).join('; ')}`,
  ]
    .filter((part): part is string => !!part)
    .map((part) => `${part}.`)
    .join(' ');
}

/** What the owner can read out at a shop, or on the phone. `faults` are what the last check-up found that fits. */
export function shopText(entry: NoticedEntry, { car, care, entries }: CarNow, faults: readonly Problem[]): string {
  const { symptom: id, text = '', ruledOut = [], on } = entry;
  const { year, make } = readName(car.name);
  const mine = year || make ? `My ${car.name}` : 'My car';
  const symptom = id ? symptomOf(id) : null;
  const name = symptom && lower(symptom.name).replace(/^A /, 'a ');
  const codes = faults.flatMap((fault) => fault.codes.map(({ code }) => code));
  const own = text.length > LONG ? firstLine(text) : text.trim().replace(/\s*\n\s*/g, ' ');
  const last = otherTimes(entry, entries).before.find(({ over }) => over);
  const [cure] = last ? workFor(last, entries) : [];
  return [
    symptom && DOES.test(symptom.name) ? `${mine} ${name}` : `${mine} has this problem: ${name ?? lower(own)}`,
    symptom && own,
    on === care.today ? 'It started today' : `It started ${onDay(on)}`,
    last?.over && `I’ve had this before. It ${last.over.how === 'fixed' ? 'was fixed' : 'went away'} ${onDay(last.over.on)}${cure ? `: ${lower(titleOf(cure))}` : ''}`,
    codes.length > 0 && `A check-up found the ${codes.length === 1 ? 'code' : 'codes'} ${listed(codes)}`,
    ruledOut.length > 0 && `I’ve already ruled out: ${ruledOut.map(lower).join('; ')}`,
  ]
    .filter((part): part is string => !!part)
    .map((part) => (/[.!?…]$/.test(part) ? part : `${part}.`))
    .join(' ');
}
