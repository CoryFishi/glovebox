import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { formatOn, lastDayOf } from '../core/days.ts';
import { saysNothing } from '../core/find.ts';
import { entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import { askedText, nameOf, openNoticed } from '../core/logbook.ts';
import type { CarNow } from '../core/now.ts';
import { causesFor, findSymptoms, symptomOf } from '../core/symptoms.ts';
import { answer, changedText, effectText, paragraphs, savedText, thereAlready } from './answers.ts';
import { keyOf, meant, pick } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { ADDS, CAR, CHANGES, check, CONFIRMED, DAY, kmOf, ODOMETER, PAPERS, PLACES, some, SYMPTOM, text, type Confirmed, type Distance, type Maybe, type Papered } from './inputs.ts';
import { causesLeftText, firstStepsText } from './know-how.ts';
import { attachText, keepAll, papersFor } from './papers.ts';
import type { Pen } from './pen.ts';

/** The tools for what the owner notices: from the first noise until it is over. */

export function registerProblems(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'log_problem',
    {
      title: 'Log a problem',
      description:
        'Writes down something the owner hears, sees, smells or feels, so that it stays open in the log until it is over. Log it once the owner agrees and it can be described; what it may come from is for the talk and not for this entry. ' +
        'Take the symptom from find_symptoms: with it, Glovebox shows the owner the usual causes and rule_out can cross them off. A problem that is already open isn’t logged again. A code from a check-up isn’t either, because Glovebox keeps those by itself. ' +
        'Returns the entry, its key, what usually causes it and what was done to the car shortly before.',
      inputSchema: {
        ...CAR,
        text: text(2000).describe('What the owner said, in their own words and without your conclusions: what it is like, when it happens, what was tried'),
        since: DAY.optional().describe('The day they first noticed it, as 2026-12-27, 2026-12 or 2026. Ask for it, because what was done to the car shortly before can be the reason. Without it, the problem counts from today.'),
        symptom: SYMPTOM.optional().describe('Leave it out if none fits'),
        places: PLACES.optional().describe('Where in the car, if the owner knows. Not where you suspect it.'),
        ...ODOMETER,
        ...PAPERS,
        ...CONFIRMED,
      },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => logProblem(input, now, pen, units))),
  );

  server.registerTool(
    'rule_out',
    {
      title: 'Rule out a cause',
      description:
        'Crosses off usual causes of an open problem that were checked and are fine, so that nobody checks them again. Use it when the owner says what they looked at and that it is good, never because a cause seems unlikely. ' +
        'It works for problems with a symptom, which come with a list of usual causes. Returns the problem and what is left to check, the easiest first.',
      inputSchema: {
        ...CAR,
        problem: text(200).describe('The open problem, by its key or name'),
        causes: z.array(text(200)).min(1).max(20).describe('The causes that are fine, as the problem’s list of usual causes names them. If the owner’s words fit several, such as “the pads” for front and rear, ask which ones were checked.'),
      },
      annotations: CHANGES,
    },
    async ({ car, problem, causes }) => answer(await garage.write(car, (now, pen) => ruleOut(problem, causes, now, pen, units))),
  );

  server.registerTool(
    'close_problem',
    {
      title: 'Close a problem',
      description:
        'Marks a problem as over, because it is fixed or went away by itself. The problem and the owner’s words stay in the log. If work fixed it, use log_work with fixes instead, which logs the work and closes the problem in one go. ' +
        'Only when the owner says that it is over. It also closes a service message of the car that is taken care of although no work in the log answers it.',
      inputSchema: {
        ...CAR,
        problem: text(200).describe('The open problem or service message, by its key or name'),
        how: z.enum(['fixed', 'went_away']).describe('went_away if nobody did anything about it. Then it may come back.'),
        on: DAY.describe('Since when it is over, as 2026-12-27. The owner’s rough idea is good enough: for “since last week”, take the day a week ago.'),
        text: text(500).optional().describe('How it ended, in the owner’s words, if they said more than that'),
      },
      annotations: CHANGES,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => closeProblem(input, now, pen, units))),
  );
}

interface ProblemInput extends Distance, Confirmed, Papered {
  text: string;
  since?: Maybe<string>;
  symptom?: Maybe<string>;
  places?: Maybe<string[]>;
}

async function logProblem({ since, symptom: id, text: words, owner_confirmed, ...input }: ProblemInput, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const noticed = { on: since ?? now.care.today, odometer: kmOf(input), places: some(input.places) };
  check(noticed, now, units, owner_confirmed);
  const behind = await papersFor(input.papers, { kind: 'noticed', ...noticed }, now, units);
  const known = openNoticed(now.entries).find((entry) => (id ? entry.symptom === id : entry.text?.trim().toLowerCase() === words.toLowerCase()));
  if (known && !owner_confirmed) {
    throw thereAlready(
      'this problem is already open', known, now, units,
      'If it is the same, nothing has to be logged: add_note keeps what is new about it.',
      attachText(behind),
      'If the owner says that it is another one, call this again with owner_confirmed.',
    );
  }
  const symptom = id ? symptomOf(id) : null;
  const entry = await pen.add('noticed', { ...noticed, symptom: id, text: words, papers: await keepAll(behind, pen) });
  const like = symptom || saysNothing(words) ? [] : findSymptoms(words, now.looks).slice(0, 3);
  return (after) =>
    paragraphs(
      savedText(entry, after, units, behind),
      !since && 'It counts from today, because since wasn’t given. If the owner noticed it earlier, correct that with change_entry (on).',
      symptom && firstStepsText(symptom, entry, after, units),
      like.length > 0 && `This may be ${like.map(({ id: one, name }) => `“${name}” (${one})`).join(' or ')}. If so, add that with change_entry (symptom), because Glovebox knows the usual causes for it.`,
      effectText(now, after, units),
    );
}

async function ruleOut(problem: string, causes: readonly string[], now: CarNow, pen: Pen, units: Units): Promise<Tell> {
  const entry = pick(problem, openNoticed(now.entries), nameOf, 'open problem');
  const symptom = entry.symptom ? symptomOf(entry.symptom) : null;
  if (!symptom) {
    const way = entry.by === 'claude' ? 'If find_symptoms has one that fits, add it with change_entry first.' : 'The owner can choose one in Glovebox.';
    throw new Error(`“${nameOf(entry)}” has no symptom, so there is no list of usual causes to cross off. ${way} Otherwise, keep what was checked with add_note.`);
  }
  const usual = causesFor(symptom, now.looks);
  const names = (some: typeof usual) => some.map((one) => `“${one.text}”`).join(', ');
  const fine = causes.map((cause) => {
    const [match, ...others] = meant(cause, usual, (one) => one.text);
    if (!match) throw new Error(`“${cause}” is none of the usual causes of “${nameOf(entry)}”: ${names(usual)}. Keep it with add_note if it is worth knowing.`);
    if (others.length > 0) throw new Error(`“${cause}” fits several causes: ${names([match, ...others])}. Name each one that was checked, and ask the owner if that isn’t clear.`);
    return match.text;
  });
  const before = entry.ruledOut ?? [];
  const ruledOut = [...new Set([...before, ...fine])];
  const isNew = ruledOut.length > before.length;
  if (isNew) await pen.change(entry, { ruledOut });
  return (after) =>
    paragraphs(
      isNew ? changedText(entry, after, units) : `This was ruled out before, so nothing was saved:\n- ${entryLine(entry, after, units)}`,
      causesLeftText(symptom, { ruledOut }, after),
    );
}

interface Closing {
  problem: string;
  how: 'fixed' | 'went_away';
  on: string;
  text?: Maybe<string>;
}

async function closeProblem({ problem, how, on, text: words }: Closing, now: CarNow, pen: Pen, units: Units): Promise<Tell> {
  const { asked, model } = now.care;
  const entry = pick(problem, [...openNoticed(now.entries), ...asked.map((one) => one.entry)], (one) => (one.kind === 'noticed' ? nameOf(one) : askedText(one, model)), 'open problem');
  check({ on }, now, units);
  if (lastDayOf(on) < entry.on) {
    const way = entry.by === 'claude' ? `If it was earlier, correct that with change_entry first (key ${keyOf(entry)}, on), and then close it.` : 'They can correct that day in Glovebox.';
    throw new Error(`Nothing was saved, because this can’t be over since ${formatOn(on)}: in the log, it began on ${formatOn(entry.on)}. Ask the owner when it began. ${way}`);
  }
  if (entry.kind === 'asked') {
    await pen.change(entry, { over: on });
    const jobs = entry.codes.flatMap((code) => model?.display.codes.find(({ id }) => id === code)?.jobs ?? []);
    return (after) => paragraphs(changedText(entry, after, units), effectText(now, after, units, jobs));
  }
  await pen.change(entry, { over: { on, how: how === 'fixed' ? 'fixed' : 'went away', text: words } });
  const driving = entry.symptom ? symptomOf(entry.symptom)?.driving : null;
  return (after) =>
    paragraphs(
      changedText(entry, after, units),
      how === 'fixed'
        ? `If somebody worked on it, log that too: log_work, with ${keyOf(entry)} in fixes.`
        : `Nothing was repaired, so it may come back. If it does, log it as a new problem.${driving?.advice === 'stop' ? ` Until somebody has looked at it: ${driving.text}` : ''}`,
      effectText(now, after, units),
    );
}
