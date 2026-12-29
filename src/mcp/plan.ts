import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { everyText, wishesWith, type Wish } from '../core/care.ts';
import { formatOn } from '../core/days.ts';
import { careLine, entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import { jobOf } from '../core/jobs.ts';
import { factsOf } from '../core/models/index.ts';
import type { CarNow } from '../core/now.ts';
import type { Plan } from '../core/records.ts';
import { lower } from '../core/words.ts';
import { answer, bullets, effectText, paragraphs, savedText } from './answers.ts';
import { codesShown } from './display.ts';
import { keyOf } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { ADDS, CAR, check, CONFIRMED, DAY, JOB, kmOf, ODOMETER, PAPERS, REPLACES, text, type Confirmed, type Distance, type Maybe, type Papered } from './inputs.ts';
import { attachText, keepAll, papersFor } from './papers.ts';
import type { Pen } from './pen.ts';

/** The tools for what the care plan goes by: the car's own display, the owner's decisions, and what kind of car it is. */

export function registerPlan(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'log_service_message',
    {
      title: 'Log that the car asks for service',
      description:
        'Writes down that the car’s own display asks for service, such as “Change engine oil” or the codes B and 1 of a Honda. The care plan then follows the car, and work in the log answers the message by itself. ' +
        'Not for warning lights such as the check engine light, the battery or the oil can: those are problems (log_problem). Returns the entry, its key and which jobs the message stands for.',
      inputSchema: {
        ...CAR,
        shows: z.array(text(80)).min(1).max(8).describe('What the display shows, exactly. Every code by itself: “B”, “1”'),
        on: DAY.optional().describe('The day it came on, as 2026-12-27, 2026-12 or 2026. Without it, today counts.'),
        ...ODOMETER,
        ...PAPERS,
        ...CONFIRMED,
      },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => logServiceMessage(input, now, pen, units))),
  );

  server.registerTool(
    'plan_job',
    {
      title: 'Change the care plan for one job',
      description:
        'Changes how the care plan counts one job, as the owner decides: with an interval of their own, not at all, or as due because nobody knows when it was last done. The plan goes by the owner’s manual without this, so use it only when the owner asks for something else, ' +
        'and tell them what the manual says. It doesn’t say that the job was done, log_work does. Returns the job as the plan has it now.',
      inputSchema: {
        ...CAR,
        job: JOB,
        decision: z.enum(['own_interval', 'not_needed', 'last_time_unknown', 'reset']).describe(
          'own_interval: count with every_… below. not_needed: this car doesn’t need the job, so never suggest it. last_time_unknown: the owner can’t say when it was last done, so it counts as due until it is logged. reset: back to what the manual says.',
        ),
        every_miles: z.number().positive().max(300_000).optional(),
        every_km: z.number().positive().max(500_000).optional(),
        every_months: z.number().int().positive().max(240).optional().describe('Together with a distance, whichever comes first counts'),
      },
      annotations: REPLACES,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => planJob(input, now, pen, units))),
  );

  server.registerTool(
    'describe_car',
    {
      title: 'Say more about a car',
      description:
        'Keeps what the owner says about the car itself and what the care plan depends on: which engine it has, whether it has a hard life, and since when it is on the road. Amounts, parts and intervals differ by these. get_car says which of them are still missing and how to tell the engines apart. ' +
        'Give only what the owner said.',
      inputSchema: {
        ...CAR,
        engine: text(80).optional().describe('One of the engines that get_car names for this car, such as “3.4-liter V6”'),
        use: z.enum(['normal', 'hard']).optional().describe('hard: mostly short trips, towing, dust, mountains or heavy city traffic. get_car has what the manual of this car counts.'),
        on_the_road_since: DAY.optional().describe('When it was sold new, as 2026-12-27, 2026-12 or 2026'),
      },
      annotations: REPLACES,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => describeCar(input, now, pen, units))),
  );
}

interface Message extends Distance, Confirmed, Papered {
  shows: string[];
  on?: Maybe<string>;
}

async function logServiceMessage({ shows, on, papers, owner_confirmed, ...distance }: Message, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const { model, asked, today } = now.care;
  const codes = codesShown(shows, model);
  const known = asked.find(({ entry }) => entry.codes.length === codes.length && codes.every((code) => entry.codes.includes(code)))?.entry;
  const seen = { on: on ?? today, odometer: kmOf(distance) };
  const behind = await papersFor(papers, { kind: 'asked', ...seen }, now, units);
  if (known) return (after) => paragraphs(`The log already has this message, and it is still open, so nothing was saved:\n- ${entryLine(known, after, units)}\nKey: ${keyOf(known)}`, attachText(behind));
  check(seen, now, units, owner_confirmed);
  const entry = await pen.add('asked', { ...seen, codes, papers: await keepAll(behind, pen) });
  const meaning = model?.display.codes.filter(({ id }) => codes.includes(id)) ?? [];
  return (after) =>
    paragraphs(
      savedText(entry, after, units, behind),
      bullets('What it means in this car:', meaning.map(({ name, means }) => `${name}: ${means}`)) ||
        'Glovebox doesn’t know the display of this car, so look it up in the owner’s manual. The message stays open until close_problem says that it is taken care of.',
      effectText(now, after, units, meaning.flatMap(({ jobs }) => jobs)),
    );
}

/** The plan is one file for each car, so undo takes this for a key. */
const PLAN_KEY = 'Key: plan';

interface Decision {
  job: string;
  decision: 'own_interval' | 'not_needed' | 'last_time_unknown' | 'reset';
  every_miles?: Maybe<number>;
  every_km?: Maybe<number>;
  every_months?: Maybe<number>;
}

async function planJob({ job, decision, every_miles, every_km, every_months }: Decision, now: CarNow, pen: Pen, units: Units): Promise<Tell> {
  const every = { km: kmOf({ miles: every_miles, km: every_km }), months: every_months };
  const hasInterval = every.km !== undefined || every.months !== undefined;
  if (hasInterval !== (decision === 'own_interval')) throw new Error(hasInterval ? 'An interval only goes with own_interval.' : 'Say how often: every_miles or every_km, every_months, or a distance and months.');
  check({ jobs: [job] }, now, units);
  const known = now.care.items.find((item) => item.job.id === job);
  if (decision === 'last_time_unknown' && known?.last) throw new Error(`The log knows when it was last done: ${careLine(known, now.care, units)}`);
  const wishes: Record<Decision['decision'], Wish | null> = { own_interval: { every, off: undefined }, not_needed: { off: true }, last_time_unknown: { unknown: true, off: undefined }, reset: null };
  await writePlan(now, pen, { jobs: wishesWith(now.care.plan, job, wishes[decision]) });
  return (after) => {
    const manual = after.care.model?.care.find((line) => line.job === job);
    return paragraphs(
      `Saved in the care plan:\n- ${plannedText(job, after, units)}\n${PLAN_KEY}`,
      decision === 'own_interval' && manual?.every && `The manual says: ${lower(everyText(manual.every, units))}.`,
      effectText(now, after, units),
    );
  };
}

function plannedText(id: string, { care }: CarNow, units: Units): string {
  const item = care.items.find(({ job }) => job.id === id);
  const name = jobOf(id)?.name ?? id;
  if (!item) return `${name}: nothing counts this for this car any more.`;
  return item.state === 'off' ? `${name}: this car doesn’t need it, as the owner says, so nothing counts or suggests it.` : careLine(item, care, units);
}

const writePlan = ({ care: { plan } }: CarNow, pen: Pen, changes: Partial<Plan>): Promise<Plan> => (plan ? pen.change(plan, changes) : pen.add('plan', changes));

interface Description {
  engine?: Maybe<string>;
  use?: Maybe<'normal' | 'hard'>;
  on_the_road_since?: Maybe<string>;
}

async function describeCar({ engine: named, use, on_the_road_since: since }: Description, now: CarNow, pen: Pen, units: Units): Promise<Tell> {
  if (!named && !use && !since) throw new Error('Give at least one of engine, use and on_the_road_since.');
  if (since) check({ on: since }, now, units);
  const engines = now.care.model?.engines ?? [];
  if (named && engines.length === 0) throw new Error('Glovebox has no choice of engines for this car, so it can’t count with this. Keep it with add_note.');
  const engine = named ? pickEngine(named, engines) : undefined;
  await writePlan(now, pen, { ...(engine && { engine: engine.id }), ...(use && { use }), ...(since && { since }) });
  return (after) => {
    const said = [engine && `Engine: ${engine.name}`, use && `Use: ${use}`, since && `On the road since ${formatOn(since)}`].filter((part) => !!part) as string[];
    const oil = engine ? factsOf(after.care.model, 'oil', engine.id).map(({ name, value }) => `${name}: ${value}`) : [];
    return paragraphs(`${bullets('Saved about this car:', said)}\n${PLAN_KEY}`, bullets('For an oil change on this engine:', oil), effectText(now, after, units));
  };
}

function pickEngine<T extends { id: string; name: string }>(named: string, engines: readonly T[]): T {
  const [match, ...others] = engines.filter(({ id, name }) => id === named.trim() || name.toLowerCase().includes(named.trim().toLowerCase()));
  const list = engines.map(({ name }) => `“${name}”`).join(' or ');
  if (!match || others.length > 0) throw new Error(`This car came with ${list}. Say which one of these it is. get_car tells how to see it.`);
  return match;
}
