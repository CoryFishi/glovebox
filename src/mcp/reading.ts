import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { dueText, otherJobs } from '../core/care.ts';
import { headlineOf } from '../core/compare.ts';
import { formatOn, lastDayOf } from '../core/days.ts';
import { saysNothing } from '../core/find.ts';
import { carePlanText, entryLine, mileageText, quoted } from '../core/for-claude.ts';
import { formatGuess, formatMoment, type Units } from '../core/format.ts';
import { jobOf, jobsFor } from '../core/jobs.ts';
import { nameOf, openNoticed } from '../core/logbook.ts';
import { carNow, whyNoCheckUp, type CarNow } from '../core/now.ts';
import { carsIn, happenedOn, only, type Entry, type EntryKind, type Todo } from '../core/records.ts';
import { carReport, checkUpText, comparisonText } from '../core/report.ts';
import { findSymptoms, symptomOf, symptomsFor, type Symptom } from '../core/symptoms.ts';
import { listed, lower } from '../core/words.ts';
import { answer, bullets, count, paragraphs, together } from './answers.ts';
import { aboutEntry } from './filled-in.ts';
import { emptyText, keyOf, withEvery, withSome } from './finding.ts';
import type { Garage } from './garage.ts';
import { CAR, DAY, JOB, LOOKS } from './inputs.ts';
import { jobText, symptomText } from './know-how.ts';
import { inboxText, unclearEntries, waitingText } from './waiting.ts';

/** The tools that only look things up. */

const unreadableText = (files: string[]) => files.length > 0 && `${count(files.length, 'file')} in the folder could not be read, so something may be missing here: ${files.slice(0, 5).join(', ')}${files.length > 5 ? ' and more' : ''}.`;

export function registerReading(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'list_cars',
    {
      title: 'List the cars',
      description:
        'Lists the owner’s cars, each with how it is today in one line: check-ups, mileage, what needs a look, what is due and which problems are still open. ' +
        'Use it when it isn’t clear which car is meant, or for a question about all of them. For one car, get_car tells far more and doesn’t need this first.',
      annotations: LOOKS,
    },
    async () => {
      const { records, inbox, unreadable } = await garage.load();
      const lines = carsIn(records).map((car) => `- ${carLine(carNow(car, records, units), units)}`);
      return answer(paragraphs(lines.join('\n') || emptyText(garage.root), inboxText(inbox), unreadableText(unreadable)));
    },
  );

  server.registerTool(
    'get_car',
    {
      title: 'Get everything about a car',
      description:
        'The best place to begin with any question about a car. Returns the whole report: the car itself, what Glovebox suggests today and why, the problems the owner noticed, ' +
        'the newest check-up with its codes, the log (the newest 40 entries), the care plan, fuel economy, costs and the readings over time. ' +
        'It ends with the keys of open problems and to-dos, which other tools take. It is long, so once in a conversation is usually enough: after a change, the answer of the tool that made it says what is different.',
      inputSchema: CAR,
      annotations: LOOKS,
    },
    async ({ car }) => {
      const now = await garage.find(car);
      const papers = paragraphs(inboxText(now.inbox), waitingText(now, units));
      return answer(paragraphs(carReport(now, units).trimEnd(), papers && `## Papers\n\n${papers}`, keysText(now.entries), unreadableText(now.unreadable)));
    },
  );

  server.registerTool(
    'get_log',
    {
      title: 'Search the log of a car',
      description:
        'Searches the log of one car and returns the entries that fit, newest first, each with its key. Use it for what get_car leaves out (older entries, fill-ups, mileage readings, check-ups) ' +
        'and to find the key of an entry. Without any filter, it returns the newest entries of every kind. ' +
        'If nothing fits, nobody logged it, which doesn’t mean that it was never done: ask the owner.',
      inputSchema: {
        ...CAR,
        kind: z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]).optional().describe('Only this kind. work: service and repairs. problem: what the owner noticed. service_message: the car’s own display asked for service. to_do: reminders, open and done.'),
        search: z.string().trim().min(1).max(200).optional().describe('One or a few words that the entry has to have, such as a part, a job, a shop or a noise. Endings and small typos don’t matter.'),
        since: DAY.optional().describe('Only from this day on, as 2026-12-27, 2026-12 or 2026.'),
        limit: z.number().int().min(1).max(200).default(30),
      },
      annotations: LOOKS,
    },
    async ({ car, ...wanted }) => answer(logText(await garage.find(car), wanted, units)),
  );

  server.registerTool(
    'get_care_plan',
    {
      title: 'Get the care plan',
      description:
        'Tells what a car needs and when, going by its owner’s manual, its log and what the owner decided. Without job, it returns every job in the plan with its state (asked for by the car, due, soon, later, not in the log), its interval, ' +
        'the source of that, and the ids of all other jobs. With job, it returns that one in full: the steps, parts and tools, the amounts and part numbers known for this car, what to be careful about, the signs that it is time, and when it was done before. ' +
        'Use it with job when the owner asks how to do something, because amounts and parts differ by car and engine. For what to buy and where, get_parts has more. What it doesn’t list, Glovebox doesn’t know: say so if you add something from elsewhere.',
      inputSchema: { ...CAR, job: JOB.optional().describe('Only this job, in full') },
      annotations: LOOKS,
    },
    async ({ car, job: id }) => {
      const now = await garage.find(car);
      if (!id) return answer(planText(now, units));
      const job = jobsFor(now.looks).find((one) => one.id === id);
      if (!job) throw new Error(`Glovebox has no such job for this car: ${jobOf(id)?.name} (${id}). It goes by the body and the engine that the owner chose, or else by the car’s name.`);
      return answer(jobText(job, now, units));
    },
  );

  server.registerTool(
    'find_symptoms',
    {
      title: 'Find what a noise, light or smell can mean',
      description:
        'Finds what an owner’s words can mean, such as “squeaks when I brake” or “battery light”. For the best match, it returns what it usually means, whether the car can still be driven, the usual causes with the easiest check first, and what this car’s log and its newest check-up say about the same parts. ' +
        'Others that may be meant follow in short, so that you can ask the owner what tells them apart. ' +
        'Use it before you answer from general knowledge, because it leaves out what this car doesn’t have and what was already ruled out. These are common causes, never a finding about this car. ' +
        'It saves nothing: once the owner agrees, log_problem takes the id of the symptom from here.',
      inputSchema: { ...CAR, words: z.string().trim().min(1).max(300).describe('What the owner hears, sees, smells or feels, in a few of their own words. Or the id of a symptom, for that one in full.') },
      annotations: LOOKS,
    },
    async ({ car, words }) => answer(symptomsText(await garage.find(car), words, units)),
  );

  const NUMBER = z.number().int().min(1);

  server.registerTool(
    'get_check_up',
    {
      title: 'Get one check-up',
      description:
        'Returns one check-up in full, judged by the ones before it: codes, what stands out, what the car didn’t answer and all readings. get_car already has the newest one, so use this for an older one. ' +
        'The raw conversation with the car is long and only helps to look at something Glovebox doesn’t decode or to find a bug in it.',
      inputSchema: {
        ...CAR,
        number: NUMBER.default(1).describe('1 is the newest, 2 the one before it, and so on, as numbered in the table of get_car'),
        include_raw: z.boolean().default(false).describe('Adds the raw conversation with the car'),
      },
      annotations: LOOKS,
    },
    async ({ car, number, include_raw }) => {
      const now = await garage.find(car);
      const { checkUps } = now;
      const checkUp = checkUps[number - 1];
      if (!checkUp) throw new Error(checkUps.length > 0 ? `This car has ${count(checkUps.length, 'check-up')}, so there is no number ${number}.` : noCheckUpText(now));
      return answer(paragraphs(checkUpText(checkUp, now, units), include_raw && `Raw conversation:\n${checkUp.log.join('\n')}`));
    },
  );

  server.registerTool(
    'compare_check_ups',
    {
      title: 'Compare two check-ups',
      description:
        'Returns what changed between any two check-ups of a car, what was logged in between, and their readings side by side. Use it to see whether a repair helped or since when something is different. The order of the two doesn’t matter.',
      inputSchema: { ...CAR, newer: NUMBER.describe('Its number, with 1 for the newest'), older: NUMBER.describe('The number of the one to compare it with') },
      annotations: LOOKS,
    },
    async ({ car, newer, older }) => {
      const now = await garage.find(car);
      const [first, second] = [newer, older].sort((a, b) => a - b).map((number) => now.checkUps[number - 1]);
      if (!first || !second || first === second) throw new Error(now.checkUps.length > 1 ? `Choose two different numbers from 1 to ${now.checkUps.length}.` : `Comparing takes two check-ups, and this car has ${now.checkUps.length || 'none'}.`);
      return answer(comparisonText(first, second, now, units));
    },
  );
}

const noCheckUpText = ({ takesAdapter, looks }: CarNow): string =>
  takesAdapter ? 'This car has no check-up yet. For one, the owner needs an adapter in the car’s OBD-II port and Glovebox.' : `This car has no check-up. ${whyNoCheckUp(looks)}`;

/** The beginning is the same for every car, so that a list of them can be read down. */
function carLine({ car, checkUps, takesAdapter, verdict, care, entries, waiting }: CarNow, units: Units): string {
  const [latest, ...earlier] = checkUps;
  const unclear = unclearEntries({ entries }).length;
  const problems = openNoticed(entries).map((entry) => `“${nameOf(entry)}”`);
  const due = together(care.items.filter(({ state }) => state === 'asked' || state === 'due').map((item) => [lower(item.job.short), lower(dueText(item, care, units))]));
  const state = latest ? `${count(checkUps.length, 'check-up')}, latest ${formatMoment(latest.at)}: ${headlineOf(latest, earlier, units).text}` : takesAdapter ? 'no check-ups yet' : 'takes no check-ups';
  return [
    `${car.name}${car.nickname ? ` (“${car.nickname}”)` : ''}${car.pretend ? ' (pretend car)' : ''}: ${state}`,
    `In short: ${lower(verdict.text)}`,
    `Mileage: ${care.mileage.now === null ? 'not known' : `about ${formatGuess(care.mileage.now, units)}`}`,
    problems.length > 0 && `Still open: ${listed(problems)}`,
    due.length > 0 && `Due: ${due.map(([jobs, when]) => `${jobs} (${when})`).join('; ')}`,
    waiting.length > 0 && `Papers without an entry: ${waiting.length}`,
    unclear > 0 && `Not clear on their papers: ${count(unclear, 'entry', 'entries')}`,
  ].filter(Boolean).join('. ');
}

/** What the tools that change something ask for. Everything else has its key in get_log. */
function keysText(entries: readonly Entry[]): string | false {
  const problems = openNoticed(entries).map((entry) => `“${nameOf(entry)}”: ${keyOf(entry)}`);
  const todos = openTodos(entries).map((todo) => `${quoted(todo.text)}: ${keyOf(todo)}`);
  return problems.length + todos.length > 0 && paragraphs('## Keys for the other tools', bullets('Open problems:', problems), bullets('Open to-dos:', todos));
}

const openTodos = (entries: readonly Entry[]): Todo[] => only(entries, 'to-do').filter(({ done }) => !done);

/** Record kinds have the names of the first version. These say to Claude what they are. */
const KINDS = {
  work: 'work', problem: 'noticed', service_message: 'asked', fuel: 'fuel', mileage: 'mileage', to_do: 'to-do', note: 'note', check_up: 'check-up',
} satisfies Record<string, EntryKind>;
type Kind = keyof typeof KINDS;

function logText(now: CarNow, { kind, search, since, limit }: { kind?: Kind | undefined; search?: string | undefined; since?: string | undefined; limit: number }, units: Units): string {
  if (search && saysNothing(search)) throw new Error(`“${search}” has no word in it that tells entries apart. Search for a part, a job, a shop or a noise.`);
  const inTime = now.entries.filter((entry) => entry.kind !== 'plan' && (!kind || entry.kind === KINDS[kind]) && (!since || lastDayOf(happenedOn(entry)) >= since));
  const textOf = (entry: Entry) => searchable(entry, now, units);
  const fitting = search ? withEvery(search, inTime, textOf) : inTime;
  const partly = search && fitting.length === 0 ? new Set(withSome(search, inTime, textOf)) : null;
  const entries = partly ? inTime.filter((entry) => partly.has(entry)) : fitting;
  if (entries.length === 0) return nothingText(now);
  const more = entries.length - limit;
  const title = partly ? `Nothing in the log of the ${now.car.name} has all of “${search}”. ${count(entries.length, 'entry has', 'entries have')} a part of it` : `${count(entries.length, 'entry', 'entries')} in the log of the ${now.car.name}`;
  const lines = entries.slice(0, limit).map((entry) => `- ${entryLine(entry, now, units)} (${entry.kind === 'check-up' ? `check-up number ${now.checkUps.indexOf(entry) + 1}` : aboutEntry(entry, now)})`);
  return paragraphs(`${title}${entries.length > 1 ? ', newest first' : ''}:`, lines.join('\n'), more > 0 && `${more} older ${more === 1 ? 'one is' : 'ones are'} left out. Raise the limit or search for something to see ${more === 1 ? 'it' : 'them'}.`);
}

function nothingText({ entries }: CarNow): string {
  const logged = entries.filter(({ kind }) => kind !== 'plan');
  const [oldest] = logged.slice(-1);
  return oldest ? `Nothing in the log of this car fits. It has ${count(logged.length, 'entry', 'entries')}, back to ${formatOn(happenedOn(oldest))}. Nobody logged this, but it may still have happened.` : 'The log of this car is still empty.';
}

/** The line, and what else people call the same thing. */
function searchable(entry: Entry, now: CarNow, units: Units): string {
  const others = entry.kind === 'work' ? entry.jobs.flatMap((id) => jobOf(id) ?? []).flatMap(({ name, words }) => [name, ...words]) : entry.kind === 'noticed' && entry.symptom ? (symptomOf(entry.symptom)?.words ?? []) : [];
  return [entryLine(entry, now, units), ...others].join(' ');
}

function planText(now: CarNow, units: Units): string {
  const { car, care } = now;
  const others = otherJobs(car, care).map(({ id, name }) => `${lower(name)} (${id})`);
  return paragraphs(
    `# Care plan of the ${car.name}`,
    `Mileage: ${mileageText(care, units)}.`,
    carePlanText(now, units, true) ?? 'Nothing is in the plan of this car.',
    others.length > 0 && `Not in the plan, but Glovebox knows them: ${others.join(', ')}.`,
  );
}

const MOST_CLOSE = 2;
const MOST_OTHERS = 12;

/** The best match in full. Of the others only so much that Claude can ask for the difference. */
function symptomsText(now: CarNow, words: string, units: Units): string {
  const known = symptomsFor(now.looks);
  const same = known.find(({ id, name }) => [id, name.toLowerCase()].includes(words.toLowerCase()));
  const [best, ...others] = same ? [same] : saysNothing(words) ? [] : findSymptoms(words, now.looks);
  if (!best) return `Nothing Glovebox knows fits “${words}”. Ask the owner to describe it in other words, or see if one of these is meant: ${namesOf(known)}.\n\nIf none of them is, log_problem also takes it without a symptom.`;
  const entry = openNoticed(now.entries).find((one) => one.symptom === best.id);
  const rest = others.slice(MOST_CLOSE, MOST_CLOSE + MOST_OTHERS);
  return paragraphs(
    `${same ? '' : `The best match for “${words}”. `}These are common causes, not a finding about this car.`,
    `## ${best.name} (${best.id})\n${entry ? `Already in the log as an open problem since ${formatOn(entry.on)} (key ${keyOf(entry)}).\n` : ''}${symptomText(best, now, units, entry)}`,
    bullets('If the owner means something else, it may be one of these. Call this again with the id for all of it:', others.slice(0, MOST_CLOSE).map(({ id, name, means, driving }) => `${name} (${id}): ${means}${driving ? ` ${driving.text}` : ''}`)),
    rest.length > 0 && `Less likely: ${namesOf(rest)}.`,
  );
}

const namesOf = (symptoms: readonly Symptom[]) => symptoms.map(({ id, name }) => `${name} (${id})`).join('; ');
