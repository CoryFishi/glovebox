import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { entryLine, inOneLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import { jobOf } from '../core/jobs.ts';
import type { CarNow } from '../core/now.ts';
import { only, type Todo } from '../core/records.ts';
import { firstLine, lower } from '../core/words.ts';
import { answer, changedText, effectText, paragraphs, savedText } from './answers.ts';
import { keyOf, pick } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { ADDS, CAR, CHANGES, check, checkDue, DAY, JOB, kmOf, ODOMETER, PAPERS, text, type Maybe, type Papered } from './inputs.ts';
import { attachText, keepAll, papersFor } from './papers.ts';
import type { Pen } from './pen.ts';

/** The tools for the to-do list and for notes. */

export function registerLists(server: McpServer, garage: Garage): void {
  const { units } = garage;

  server.registerTool(
    'add_to_do',
    {
      title: 'Put something on the to-do list',
      description:
        'Puts something that still has to be done on the car’s list, for example advice from a shop or an appointment. The app shows the list as reminders and brings each one up when it is due. ' +
        'Only for what the owner wants to be reminded of. What the care plan counts anyway, such as the next oil change, doesn’t need it, and something to buy belongs on the shopping list (add_to_shopping_list). Returns the entry and its key.',
      inputSchema: {
        ...CAR,
        text: text(500).describe('What there is to do, short enough for a list'),
        job: JOB.optional().describe('If it is one of the known jobs'),
        due_on: DAY.optional().describe('By when, as 2026-12-27, 2026-12 or 2026'),
        due_miles: ODOMETER.miles.describe('What the odometer will show when it is due, in miles. Not how many miles from now.'),
        due_km: ODOMETER.km,
        ...PAPERS,
      },
      annotations: ADDS,
    },
    async ({ car, ...input }) => answer(await garage.write(car, (now, pen) => addToDo(input, now, pen, units))),
  );

  server.registerTool(
    'finish_to_do',
    {
      title: 'Tick off a to-do',
      description: 'Ticks off something on the car’s to-do list that is done, or something on its shopping list that was bought. If it was work on the car, log that with log_work as well, because the care plan only counts work in the log.',
      inputSchema: { ...CAR, to_do: text(500).describe('The to-do, by its key or a few of its words'), on: DAY.optional().describe('The day it was done, as 2026-12-27. Without it, today counts.') },
      annotations: CHANGES,
    },
    async ({ car, to_do, on }) =>
      answer(
        await garage.write(car, async (now, pen) => {
          const todo = pick(to_do, only(now.entries, 'to-do').filter(({ done }) => !done), (one) => inOneLine(one.text), 'open to-do');
          const done = on ?? now.care.today;
          check({ on: done }, now, units);
          await pen.change(todo, { done });
          return (after) => paragraphs(changedText(todo, after, units), effectText(now, after, units), unlogged(todo, done, after));
        }),
      ),
  );

  server.registerTool(
    'add_note',
    {
      title: 'Add a note',
      description:
        'Saves a note in the car’s log, such as a conclusion from this conversation that is worth knowing next time, or something about the car that fits nowhere else. Only for what the owner said or agreed to keep. ' +
        'For work, problems, fuel, mileage and plans, use the tool for that, because Glovebox can only count with those. Returns the note and its key.',
      inputSchema: { ...CAR, text: text(2000).describe('Clear enough to be understood in a year. Say how sure it is if it is a conclusion.'), ...PAPERS },
      annotations: ADDS,
    },
    async ({ car, text: words, papers }) =>
      answer(
        await garage.write(car, async (now, pen) => {
          const behind = await papersFor(papers, { kind: 'note' }, now, units);
          const entry = await pen.add('note', { text: words, papers: await keepAll(behind, pen) });
          return (after) => savedText(entry, after, units, behind);
        }),
      ),
  );
}

interface ToDoInput extends Papered {
  text: string;
  job?: Maybe<string>;
  due_on?: Maybe<string>;
  due_miles?: Maybe<number>;
  due_km?: Maybe<number>;
}

async function addToDo({ text: words, job, due_on, due_miles, due_km, papers }: ToDoInput, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const wanted = { on: due_on, odometer: kmOf({ miles: due_miles, km: due_km }) };
  checkDue(wanted, now, units);
  const known = only(now.entries, 'to-do').find((todo) => !todo.done && [todo.text.trim(), firstLine(todo.text)].some((text) => text.toLowerCase() === words.toLowerCase()));
  const behind = await papersFor(papers, { kind: 'to-do', text: words, job }, now, units);
  if (known) return (after) => paragraphs(`This is on the list already, so nothing was saved:\n- ${entryLine(known, after, units)}\nKey: ${keyOf(known)}`, attachText(behind));
  const entry = await pen.add('to-do', { text: words, job, due: wanted.on || wanted.odometer !== undefined ? wanted : undefined, papers: await keepAll(behind, pen) });
  const planned = job && isPlanned(job, now) && `The care plan counts “${lower(jobOf(job)?.name ?? words)}” by itself too, so it can come up twice.`;
  return (after) => paragraphs(savedText(entry, after, units, behind), planned, effectText(now, after, units));
}

const isPlanned = (job: string, { care }: CarNow): boolean => care.items.some((item) => item.job.id === job && item.state !== 'off');

/** Ticking it off doesn't tell the plan that the job was done. */
function unlogged({ job, buy }: Todo, done: string, now: CarNow): string | false {
  if (!job || buy || only(now.entries, 'work').some((work) => work.jobs.includes(job) && work.on >= done.slice(0, 7))) return false;
  return `The log doesn’t have this as work yet. If it was done, log it with log_work (${job})${isPlanned(job, now) ? ', so that the care plan counts from it' : ''}.`;
}
