import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { saysNothing } from '../core/find.ts';
import { quoted } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import { jobsFor, thingIn } from '../core/jobs.ts';
import { askedText, nameOf, openNoticed } from '../core/logbook.ts';
import { resetOf } from '../core/models/index.ts';
import type { CarNow } from '../core/now.ts';
import { twinOf } from '../core/papers/twins.ts';
import { only, type Work } from '../core/records.ts';
import { causesFor, symptomOf } from '../core/symptoms.ts';
import { answer, bullets, effectText, paragraphs, samePaper, savedText, thereAlready } from './answers.ts';
import { isOpenToClaude } from './correcting.ts';
import { keyOf, withEvery } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { ADDS, CAR, check, CONFIRMED, COST, DAY, JOB, kmOf, ODOMETER, PAPERS, PLACES, some, text, type Confirmed, type Distance, type Maybe, type Papered } from './inputs.ts';
import { keepAll, papersFor, twinFrom, type Behind } from './papers.ts';
import { boughtText } from './parts.ts';
import type { Pen } from './pen.ts';
import { problemFor, settle, settledText, settleShopping } from './settling.ts';

/** The tool for work that was done on the car. */

export function registerWork(server: McpServer, garage: Garage): void {
  server.registerTool(
    'log_work',
    {
      title: 'Log work on the car',
      description:
        'Writes work that was done on the car into its log: service, a repair, a check, new tires, anything on a receipt. One visit or one receipt is one entry with all its jobs. ' +
        'Log only what the owner said or agreed to, or what their receipt says was done, not what it only recommends. The care plan counts from the day and the mileage given here, so take both from the owner or the receipt. If one is missing, ask once. The mileage can stay out and the day can be just a month or a year, but don’t guess either. ' +
        'Not for work that is only planned (add_to_do) and not for fuel (log_fuel). It also ticks off what was on the shopping list for these jobs. Returns the entry as it was saved, its key, and what it changes in the care plan.',
      inputSchema: {
        ...CAR,
        on: DAY.describe('The day it was done, as 2026-12-27. If the owner only knows the month or the year: 2026-12 or 2026.'),
        ...ODOMETER,
        jobs: z.array(JOB).max(30).default([]).describe('Everything that was done and has an id. An oil change with a new filter is oil, and a new insurance card is insurance. get_care_plan has the names.'),
        title: text(120).optional().describe('What was done and has no id among the jobs, in a few words, such as “Replaced the left mirror”'),
        places: PLACES.optional().describe('Where in the car that was. Only together with title, because the jobs know their places.'),
        done_by: z.enum(['owner', 'shop']).optional().describe('Leave it out if nobody said'),
        shop: text(120).optional().describe('The name of the shop'),
        cost: COST.optional().describe('What the whole visit cost, with tax'),
        parts: text(500).optional().describe('Brands, part numbers and amounts, with semicolons between them, such as “Mobil 1 5W-30, 5 qt; filter PF47”'),
        text: text(2000).optional().describe('Anything else worth knowing later, in the owner’s words or from the receipt: what was found, what the shop advised'),
        fixes: z.array(text(200)).max(20).default([]).describe('Open problems from the log that this took care of, by key or name. It closes them. Only if the owner said that they are gone or that this was the repair for them.'),
        ...PAPERS,
        ...CONFIRMED,
      },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => logWork(input, now, pen, garage.units))),
  );
}

interface WorkInput extends Distance, Confirmed, Papered, Pick<Work, 'title' | 'shop' | 'cost' | 'parts' | 'text'> {
  on: string;
  jobs: string[];
  places?: Maybe<string[]>;
  done_by?: Maybe<'owner' | 'shop'>;
  fixes: string[];
}

async function logWork(input: WorkInput, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const { on, title, shop, cost, parts, text: words, owner_confirmed } = input;
  const jobs = [...new Set(input.jobs)];
  if (jobs.length === 0 && !title) throw new Error('Say what was done: with jobs, with a title, or with both.');
  if (shop && input.done_by === 'owner') throw new Error('Work by the owner has no shop. If both worked on the car, log two entries.');
  const done = { on, odometer: kmOf(input), jobs, title, places: some(input.places), doneBy: shop ? ('shop' as const) : input.done_by, shop, cost };
  check(done, now, units, owner_confirmed);
  const behind = await papersFor(input.papers, { kind: 'work', ...done }, now, units);
  if (!owner_confirmed) refuseTwice(done, behind, now, units);
  const fixed = input.fixes.map((wanted) => problemFor(wanted, on, now));

  const work = await pen.add('work', { ...done, parts, text: words, fixes: some([...new Set(fixed.map(({ id }) => id))]), papers: await keepAll(behind, pen) });
  const changes = await settle(now, pen, null, work);
  const bought = await settleShopping(work, now, pen);
  return (after) => paragraphs(savedText(work, after, units, behind), settledText(changes), boughtText(bought, after, units), effectText(now, after, units, jobs), ...looseEnds(work, now, after));
}

/** The same receipt twice would put the costs and the plan wrong. */
function refuseTwice(done: Parameters<typeof twinOf>[0], behind: readonly Behind[], now: CarNow, units: Units): void {
  const same = twinFrom(behind, done.on, only(now.entries, 'work'));
  if (same) throw samePaper(same, now, units);
  const twin = twinOf({ ...done, isTyped: true }, undefined, now);
  if (!twin) return;
  const canChange = isOpenToClaude(twin, now);
  const what = behind.length > 0 ? `add the paper${canChange ? ' and what is missing' : ''} with change_entry` : `leave it at that${canChange ? ', or add what is missing with change_entry' : ''}`;
  throw thereAlready('the log already has this', twin, now, units, `If it is the same visit, ${what}. If the owner says that it was done twice, call this again with owner_confirmed.`);
}

const MOST_LIKE = 3;

/** What the work may have settled as well. Only the owner knows, so Claude has to ask. */
function looseEnds(work: Work, before: CarNow, after: CarNow): (string | false)[] {
  const todos = only(after.entries, 'to-do').filter(({ done, job }) => !done && !!job && work.jobs.includes(job));
  const problems = openNoticed(after.entries).filter(({ symptom: id }) => {
    const symptom = id && symptomOf(id);
    return !!symptom && causesFor(symptom, after.looks).some(({ job }) => job && work.jobs.includes(job));
  });
  return [
    unnamedText(work, after),
    bullets('Still on the to-do list with the same job. If this settles it, tick it off with finish_to_do:', todos.map((todo) => `${quoted(todo.text)} (key ${keyOf(todo)})`)),
    !after.care.model && bullets('The car’s own message is still open, because Glovebox doesn’t know what it stands for. If this settles it, close it with close_problem:', after.care.asked.map(({ entry }) => `${askedText(entry, null)} (key ${keyOf(entry)})`)),
    bullets('Still open, and this work is a usual cure for it. If the owner says that it is gone, add it to this work with change_entry (fixes):', problems.map((entry) => `“${nameOf(entry)}” (key ${keyOf(entry)})`)),
    resetText(before, after),
  ];
}

/** A title that says what is one of the jobs. The care plan can't count that, so it would ask for it again. */
function unnamedText({ title, jobs }: Work, { looks }: CarNow): string | false {
  if (!title || saysNothing(title)) return false;
  const like = withEvery(thingIn(title), jobsFor(looks), ({ name, short, done, words }) => [name, short, done, ...words].join(' '));
  if (like.length === 0 || like.some(({ id }) => jobs.includes(id))) return false;
  return `The care plan only counts work by the ids of its jobs. If this was ${like.slice(0, MOST_LIKE).map(({ id, name }) => `“${name}” (${id})`).join(' or ')}, add the id with change_entry (jobs), and clear the title if it says nothing more.`;
}

/** The car doesn't know that the work was done until somebody resets its reminder. */
function resetText({ care: { asked } }: CarNow, { care }: CarNow): string | false {
  const answered = asked.flatMap(({ entry, open }) => open.filter((job) => !care.asked.find((still) => still.entry.id === entry.id)?.open.includes(job)));
  const job = answered.find((one) => resetOf(one, care.model));
  return !!job && `If the car still shows its message, its reminder has to be reset by hand: get_care_plan with the job ${job} tells how.`;
}
