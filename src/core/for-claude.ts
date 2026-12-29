import { dueText, everyText, lastDoneText, sourceText, type Care, type CareItem, type CareState } from './care.ts';
import { headlineOf } from './compare.ts';
import { formatOn } from './days.ts';
import { formatDistance, formatGuess, formatMoney, type Units } from './format.ts';
import { carefulAt, jobOf } from './jobs.ts';
import { agoText, askedText, entryText, nameOf, onDay, titleOf } from './logbook.ts';
import { factsOf, type Model } from './models/index.ts';
import type { CarNow } from './now.ts';
import { placesOf } from './places.ts';
import { happenedOn, only, type Entry, type NoticedEntry, type Todo, type Work } from './records.ts';
import type { Suggestion } from './suggestions.ts';
import { causesFor, symptomOf, type Cause, type Symptom } from './symptoms.ts';
import { firstLine, listed, lower } from './words.ts';

/** What the log and the plan say, in whole lines for Claude. The report and the connector take them from here, so both say the same. */

type Part = string | false | null | undefined;

/** Parts that may end in a mark of their own, as full sentences. */
export const sentences = (parts: Part[]): string =>
  parts.filter((part): part is string => !!part).map((part) => (/[.!?…][”)]*$/.test(part) ? part : `${part}.`)).join(' ');

/** Somebody's own words, on one line. */
export const inOneLine = (text: string): string => text.trim().replace(/\s*\n\s*/g, ' / ');
export const quoted = (text: string): string => `“${inOneLine(text)}”`;

const byClaude = (entry: Entry): boolean => 'by' in entry && entry.by === 'claude';

/** Claude must not take what it wrote itself for the owner's word. */
const signature = (entry: Entry): string => (byClaude(entry) ? ' (logged by Claude)' : '');

/** `null` if Claude never wrote anything, because then nobody has to know. */
export const signatureNote = (entries: readonly Entry[]): string | null =>
  entries.some(byClaude) ? '“Logged by Claude” marks what Claude wrote down in an earlier conversation. Where it says more than what happened, that may be Claude’s own conclusion and not the owner’s word.' : null;

/** 'Aug 28, 2026, 113,790 mi: Engine air filter replaced. Done by the owner. $17.90. Parts: ACDelco A1627C. “Had to pull the intake hose off to get at it.”' */
export function entryLine(entry: Entry, now: CarNow, units: Units): string {
  const at = entry.kind !== 'mileage' && 'odometer' in entry && entry.odometer !== undefined ? `, ${formatDistance(entry.odometer, units)}` : '';
  return `${formatOn(happenedOn(entry))}${at}: ${sentences(partsOf(entry, now, units))}${signature(entry)}`;
}

function partsOf(entry: Entry, now: CarNow, units: Units): Part[] {
  const { model, asked } = now.care;
  switch (entry.kind) {
    case 'work': return workParts(entry, now);
    case 'noticed': return [`Noticed: ${named(entry, nameOf(entry))}`, whereText(entry, now), ownWords(entry, nameOf(entry)), ruledOutText(entry), overText(entry)];
    case 'asked':
      return [askedText(entry, model), entry.over ? `Taken care of ${onDay(entry.over)}` : asked.some((open) => open.entry.id === entry.id) ? 'Still open' : 'Done since'];
    case 'fuel': return [entryText(entry, units, model), entry.cost && formatMoney(entry.cost), entry.text && quoted(entry.text)];
    case 'to-do': return [todoText(entry), !entry.done && dueBy(entry, units)];
    case 'note': return [`Note: ${inOneLine(entry.text)}`];
    case 'check-up': return [`Check-up: ${headlineOf(entry, now.checkUps.filter(({ at }) => at < entry.at), units).text}`];
    default: return [entryText(entry, units, model)];
  }
}

function workParts(work: Work, now: CarNow): Part[] {
  const { doneBy, shop, cost, parts } = work;
  const title = titleOf(work);
  return [
    named(work, title),
    shop ? `Done at ${shop}` : doneBy && `Done ${doneBy === 'owner' ? 'by the owner' : 'at a shop'}`,
    cost && formatMoney(cost),
    parts && `Parts: ${parts}`,
    whereText(work, now),
    ...fixedText(work, now.entries),
    ownWords(work, title),
  ];
}

/** What was closed by it may have come back since then. */
function fixedText({ fixes = [] }: Work, entries: readonly Entry[]): Part[] {
  const meant = only(entries, 'noticed').filter(({ id }) => fixes.includes(id));
  const namesOf = (some: NoticedEntry[]) => listed(some.map((entry) => `“${nameOf(entry)}”`));
  const [over, open] = [meant.filter((entry) => entry.over), meant.filter((entry) => !entry.over)];
  return [over.length > 0 && `It took care of ${namesOf(over)}`, open.length > 0 && `It was meant to take care of ${namesOf(open)}, but that still goes on`];
}

/** Where a text has to serve as the name, it is the whole text here. */
const named = ({ text }: Pick<Work, 'text'>, name: string): string => (text && firstLine(text) === name ? quoted(text) : name);
const ownWords = ({ text }: Pick<Work, 'text'>, name: string): Part => text && firstLine(text) !== name && quoted(text);

function whereText({ places = [] }: Pick<Work, 'places'>, { looks }: CarNow): Part {
  const names = placesOf(looks).filter(({ id }) => places.includes(id)).map(({ name }) => lower(name));
  return names.length > 0 && `Where: ${listed(names)}`;
}

const ruledOutText = ({ ruledOut = [] }: NoticedEntry): Part => ruledOut.length > 0 && `Checked, and not the cause: ${ruledOut.map(lower).join('; ')}`;

function overText({ over }: NoticedEntry): string {
  if (!over) return 'Still going on';
  return sentences([`${over.how === 'fixed' ? 'Fixed' : 'Went away'} ${onDay(over.on)}`, over.text && quoted(over.text)]);
}

/** An item of the shopping list is a reminder that says 'Buy oil filter'. */
const todoText = ({ text, done, buy }: Todo): string => (buy ? `${done ? 'Bought' : 'To buy'}: ${inOneLine(text).replace(/^Buy (?=\S)/, '')}` : `${done ? 'Done' : 'To do'}: ${inOneLine(text)}`);

function dueBy({ due }: Todo, units: Units): Part {
  const when = [due?.on && `by ${formatOn(due.on)}`, due?.odometer !== undefined && `at ${formatDistance(due.odometer, units)}`].filter(Boolean);
  return when.length > 0 && `Due ${when.join(' or ')}`;
}

/** 'about 116,800 mi today, worked out from the last reading (116,749 mi on Dec 25, 2026) and about 25 mi a day' */
export function mileageText({ mileage: { now, last, pace, assumed }, today }: Care, units: Units): string {
  if (!last || now === null) return 'not known, nobody has entered it yet';
  if (last.on === today) return `${formatDistance(last.km, units)}, read today`;
  const daily = `${formatDistance(pace, units)} a day`;
  const read = `${formatDistance(last.km, units)} ${onDay(last.on)}`;
  return `about ${formatGuess(now, units)} today, worked out from the last reading (${read}) and ${assumed ? `the ${daily} most people drive, because one reading doesn’t tell more` : `about ${daily}`}`;
}

/** In the order in which they matter. */
const CARE_GROUPS: readonly [CareState, string][] = [
  ['asked', 'The car asks for it'],
  ['due', 'Due'],
  ['soon', 'Soon'],
  ['later', 'Later'],
  ['when-asked', 'Only when the car asks for it, as its manual says'],
  ['no-record', 'Not in the log, so nobody can say if it is due. The owner may know when it was last done'],
  ['off', 'The owner says this car doesn’t need it'],
];

/** The whole plan by state, or `null` if there is none. `full` adds notes and facts to what isn't due yet as well. */
export function carePlanText({ care }: CarNow, units: Units, full = false): string | null {
  const groups = CARE_GROUPS.flatMap(([state, name]) => {
    const items = care.items.filter((item) => item.state === state);
    const urgent = state === 'asked' || state === 'due' || state === 'soon';
    return items.length > 0 ? `**${name}**\n${items.map((item) => `- ${careLine(item, care, units, full || urgent)}`).join('\n')}` : [];
  });
  if (groups.length === 0) return null;
  const { model } = care;
  const from = model
    ? [`From the ${model.manual.name}, the log and what the owner decided.`, `How the car asks for service: ${displayText(model)}`]
    : ['Glovebox doesn’t know this car’s manual, so these are common rules. The manual counts.'];
  return [...from, ...groups].join('\n\n');
}

/** 'Change the oil and filter: the car has asked since Dec 18, 2026. Last done Jun 22, 2026 at 109,281 mi. Every year (owner’s manual, page 6-5).' `full` adds what to know and what to buy. */
export function careLine(item: CareItem, care: Care, units: Units, full = false): string {
  const { job, state, last, line } = item;
  const when = state === 'off' || state === 'no-record' ? '' : `: ${lower(dueText(item, care, units))}`;
  const fromNew = care.since && item.fromNew && !item.unknown && (state === 'due' || state === 'soon' || state === 'later');
  const facts = full ? factsOf(care.model, job.id, care.plan?.engine) : [];
  return sentences([
    `${job.name}${when}`,
    last ? lastDoneText(item, units) : fromNew && 'Nothing is logged, so it counts from when the car was new',
    state !== 'when-asked' && intervalText(item, care, units),
    full && line?.note,
    facts.length > 0 && `For this car: ${facts.map(({ name, value }) => `${lower(name)}: ${value}`).join('; ')}`,
  ]);
}

/** 'Every year (owner’s manual, page 6-5)'. Without a manual, all of it is common rules, and the plan says so once. */
function intervalText(item: CareItem, { model }: Care, units: Units): string {
  const source = item.from === 'owner' ? 'Set by the owner' : sourceText(item);
  if (!item.every) return source;
  const every = everyText(item.every, units);
  return model || item.from === 'owner' ? `${every} (${source.charAt(0).toLowerCase()}${source.slice(1)})` : every;
}

/** How the car itself asks for service, and what each of its codes means. */
const displayText = ({ display: { name, what, codes } }: Model): string => `${name}: ${sentences([what, ...codes.map((code) => `${code.name}: ${code.means}`)])}`;

/** A name taken from a text can end like a sentence. */
const bare = (name: string): string => name.replace(/\.$/, '');

/** '1. **Engine runs lean** (needs a look): It began after …' */
export function suggestionLine({ about, title, why, look }: Suggestion, index: number): string {
  const entry = about.is === 'noticed' ? about.entry : about.is === 'to-do' ? about.todo : null;
  const isTold = about.is !== 'to-do' || about.todo.text.trim().split('\n').every((line) => `${title}\n${why}`.includes(line.trim()));
  const rest = isTold ? '' : ` ${quoted(about.todo.text)}`;
  return `${index + 1}. **${bare(title)}**${look ? ' (needs a look)' : ''}: ${why}${rest}${entry ? signature(entry) : ''}`;
}

/** Something that goes on, with what was ruled out and what is left. */
export function noticedText(entry: NoticedEntry, now: CarNow, units: Units): string {
  const { on, odometer, symptom: id, text, ruledOut } = entry;
  const symptom = id ? symptomOf(id) : null;
  const left = symptom ? causesLeft(symptom, entry, now) : [];
  const mileage = odometer === undefined ? '' : `, at ${formatDistance(odometer, units)}`;
  const lines = [
    text && `${byClaude(entry) ? 'As Claude wrote it down' : 'In the owner’s words'}: ${quoted(text)}`,
    whereText(entry, now),
    ruledOutText(entry),
    symptom && (left.length > 0 ? `${ruledOut?.length ? 'Usual causes that are left' : 'Usual causes'}, easiest to check first: ${left.map((cause) => lower(cause.text)).join('; ')}` : 'All the usual causes are ruled out, so a shop should look at it'),
    symptom?.driving && `Driving: ${symptom.driving.text}`,
  ];
  return [`- **${bare(nameOf(entry))}**, since ${formatOn(on)} (${agoText(on, now.care.today)})${mileage}${signature(entry)}`, ...lines.filter(Boolean).map((line) => `  - ${sentences([line])}`)].join('\n');
}

/** 'How to check' and 'What usually fixes it' for each, after what to know before anybody touches this car. */
export function causesText(causes: readonly Cause[], { looks }: Pick<CarNow, 'looks'>): string {
  const careful = carefulAt(causes.flatMap(({ check, place }) => (check && place ? [place] : [])), looks);
  const lines = causes.map(({ text, check, job }, index) => {
    const fix = job && jobOf(job);
    return `${index + 1}. ${sentences([text, check ? `How to check: ${check}` : 'Telling this takes a shop or some experience', fix && `What usually fixes it: ${lower(fix.name)} (${job})`])}`;
  });
  return [careful && `Tell the owner first: ${careful}`, ...lines].filter(Boolean).join('\n');
}

export const causesLeft = (symptom: Symptom, { ruledOut = [] }: Pick<NoticedEntry, 'ruledOut'>, { looks }: CarNow): Cause[] =>
  causesFor(symptom, looks).filter(({ text }) => !ruledOut.includes(text));
