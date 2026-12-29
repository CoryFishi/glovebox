import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { entryLine } from '../core/for-claude.ts';
import type { Units } from '../core/format.ts';
import type { CarNow } from '../core/now.ts';
import { happenedOn, papersIn, type Entry, type Todo, type Work } from '../core/records.ts';
import { symptomOf } from '../core/symptoms.ts';
import { listed } from '../core/words.ts';
import { answer, changedText, effectText, keysOf, lineOf, paragraphs } from './answers.ts';
import { isFromApp, unclearIn, unsureOf } from './filled-in.ts';
import { keyOf } from './finding.ts';
import type { Found, Garage, Tell } from './garage.ts';
import { CAR, check, checkDue, CONFIRMED, COST, DAY, kmOf, litersOf, ODOMETER, PAPERS, REPLACES, some, text, type Confirmed, type Distance, type Maybe, type Papered } from './inputs.ts';
import { carWith, keepAll, pagesLeftText, papersFor } from './papers.ts';
import type { Pen } from './pen.ts';
import { problemFor, settle, settledText } from './settling.ts';

/** The tool that puts right what Claude wrote itself and what the app filled in from a paper. */

export function registerCorrecting(server: McpServer, garage: Garage): void {
  server.registerTool(
    'change_entry',
    {
      title: 'Correct an entry',
      description:
        'Corrects or completes an entry that Claude logged or that Glovebox filled in from a paper, for example when the owner says that a day was wrong, or when something on the paper wasn’t clear. Give only what is different: everything else stays. Each field means the same as in the tool that wrote the entry. ' +
        'If all of it is right, say so with looked_over. Either way, nobody is asked about that entry again. ' +
        'The owner’s own entries can only be changed in Glovebox, but they take papers and what wasn’t clear on those. What was noticed is closed with close_problem and a to-do is ticked off with finish_to_do, not with this. Returns the entry as it was and as it is now.',
      inputSchema: {
        ...CAR,
        key: text(200).describe('The key of the entry, from the answer of the tool that wrote it, from get_papers or from get_log'),
        on: DAY.optional().describe('Not for to-dos and notes'),
        ...ODOMETER,
        jobs: z.array(text(60)).max(30).optional().describe('Work only. All ids that count from now on, because they replace the ones it had.'),
        title: text(120).optional(),
        places: z.array(text(60)).max(20).optional().describe('Work and problems. They replace the ones it had.'),
        done_by: z.enum(['owner', 'shop']).optional(),
        shop: text(120).optional(),
        cost: COST.optional(),
        parts: text(500).optional(),
        text: text(2000).optional(),
        fixes: z.array(text(200)).max(20).optional().describe('Work only. They replace the ones it had, and a problem that is no longer among them is open again.'),
        symptom: text(60).optional().describe('Problems only, an id from find_symptoms'),
        gallons: z.number().positive().max(200).optional(),
        liters: z.number().positive().max(700).optional(),
        full: z.boolean().optional(),
        job: text(60).optional().describe('To-dos only'),
        due_on: DAY.optional().describe('To-dos only'),
        due_miles: ODOMETER.miles.describe('To-dos only: what the odometer will show when it is due, in miles'),
        due_km: ODOMETER.km,
        papers: PAPERS.papers.describe('Papers to add, named as in log_work'),
        clear: z.array(z.enum(['mileage', 'title', 'places', 'done_by', 'shop', 'cost', 'parts', 'text', 'symptom', 'job', 'due', 'papers'])).optional().describe('What to empty because it is wrong and nobody knows better. papers: it was made from another one.'),
        looked_over: z.boolean().optional().describe('true if you or the owner compared the entry with its paper and the rest of it is right'),
        ...CONFIRMED,
      },
      annotations: REPLACES,
    },
    async ({ car, ...input }) => answer(await garage.write(carWith(car, input.key), (now, pen) => changeEntry(input, now, pen, garage.units))),
  );
}

export type Written = Exclude<Entry, { kind: 'check-up' | 'plan' }>;

/** An entry that somebody wrote or that came from a paper. */
export function writtenEntry(key: string, { entries, papers }: CarNow, what: 'change' | 'delete'): Written {
  const isMeant = (one: Pick<Entry, 'id'>) => [keyOf(one), one.id].includes(key.trim());
  const entry = entries.find(isMeant);
  if (!entry && papers.some(isMeant)) throw new Error('This is a paper and not an entry. change_paper keeps it without one or puts it with another car.');
  if (!entry) throw new Error(`No entry of this car has the key ${key}. get_log has the keys of all of them.`);
  if (entry.kind === 'check-up' || entry.kind === 'plan') throw new Error(entry.kind === 'plan' ? 'The care plan is changed with plan_job and describe_car.' : `A check-up is what the car said, so nobody can ${what} it from here.`);
  return entry;
}

/** The owner's own entries are for the owner to change. */
export const isOpenToClaude = (entry: Entry, now: CarNow): boolean => ('by' in entry && entry.by === 'claude') || isFromApp(entry, now);

/** What can be changed in each kind, by the names of the tool. */
const FIELDS: Record<Written['kind'], { name: string; can: readonly string[]; needs: readonly string[] }> = {
  work: { name: 'work', can: ['on', 'mileage', 'jobs', 'title', 'places', 'done_by', 'shop', 'cost', 'parts', 'text', 'fixes'], needs: [] },
  noticed: { name: 'a problem', can: ['on', 'mileage', 'symptom', 'places', 'text'], needs: [] },
  asked: { name: 'a service message', can: ['on', 'mileage'], needs: [] },
  fuel: { name: 'a fill-up', can: ['on', 'mileage', 'amount', 'full', 'cost', 'text'], needs: [] },
  mileage: { name: 'a mileage reading', can: ['on', 'mileage'], needs: ['mileage'] },
  'to-do': { name: 'a to-do', can: ['text', 'job', 'due'], needs: ['text'] },
  note: { name: 'a note', can: ['text'], needs: ['text'] },
};

/** What the record calls them, if it isn't the same. */
const IN_RECORD: Record<string, string> = { mileage: 'odometer', done_by: 'doneBy', amount: 'liters' };

interface Correction extends Distance, Confirmed, Papered, Partial<Pick<Work, 'on' | 'jobs' | 'title' | 'places' | 'shop' | 'cost' | 'parts' | 'text' | 'fixes'>> {
  key: string;
  done_by?: Maybe<'owner' | 'shop'>;
  symptom?: Maybe<string>;
  gallons?: Maybe<number>;
  liters?: Maybe<number>;
  full?: Maybe<boolean>;
  job?: Maybe<string>;
  due_on?: Maybe<string>;
  due_miles?: Maybe<number>;
  due_km?: Maybe<number>;
  clear?: Maybe<string[]>;
  looked_over?: Maybe<boolean>;
}

async function changeEntry(input: Correction, now: Found, pen: Pen, units: Units): Promise<Tell> {
  const entry = writtenEntry(input.key, now, 'change');
  const isOpen = isOpenToClaude(entry, now);
  const wanted = wantedIn(input, entry, now, units);
  expectPossible(wanted, entry);
  if (!isOpen) expectUnclear(Object.keys(wanted), entry);
  if (input.shop && !input.done_by && (isOpen || !('doneBy' in entry))) wanted.done_by = 'shop';

  const fields = Object.fromEntries(Object.entries(wanted).map(([name, value]) => [IN_RECORD[name] ?? name, value]));
  const isNew = Object.keys(fields).length > 0;
  const isSeen = isNew || !!input.looked_over;
  const after = {
    ...entry, ...fields,
    ...(isSeen && 'auto' in entry && { auto: undefined }),
    // From now on, this is what Claude says.
    ...(isSeen && isOpen && { by: 'claude' }),
    // A note has no day of its own until it is changed. Without one, it would move to today.
    ...(entry.kind === 'note' && { on: happenedOn(entry) }),
  } as Written;
  if (isNew) checkWhole(after, now, units, input.owner_confirmed, entry);

  const behind = await papersFor(input.papers, after, now, units);
  const { clear = [] } = input;
  if (!isSeen && behind.length === 0 && !clear.includes('papers')) throw new Error('Say what is different.');
  const papers = [...new Set([...(clear.includes('papers') ? [] : papersIn(entry)), ...((await keepAll(behind, pen)) ?? [])])];
  if (!isNew && !(isSeen && 'auto' in entry) && papers.join() === papersIn(entry).join()) {
    return (then) => paragraphs(`${behind.length > 0 ? 'This entry has that paper already' : 'Nobody has to look this entry over'}, so it stays as it is:\n- ${lineOf(entry, then, units)}\n${keysOf(entry)}`, pagesLeftText(behind, then));
  }
  const written = await pen.change<Entry>(entry, { ...after, papers: some(papers) } as Partial<Entry>);
  const off = papersIn(entry).filter((id) => !papers.includes(id));
  // If they waited, the app would find that they fit this entry and put them right back.
  const named = new Set(now.entries.flatMap((one) => (one === entry ? [] : papersIn(one))));
  for (const paper of now.papers) if (off.includes(paper.id) && !paper.open && !named.has(paper.id)) await pen.change(paper, { kept: true });
  const settled = isNew && entry.kind === 'work' && written.kind === 'work' ? await settle(now, pen, entry, written) : [];
  // The rest of it doesn't count in the care plan.
  const isCounted = ['on', 'odometer', 'jobs'].some((field) => field in fields);
  const about = isCounted ? [entry, written].flatMap((one) => (one.kind === 'work' ? one.jobs : [])) : [];
  return (then) =>
    paragraphs(
      isNew ? `Changed. Before:\n- ${entryLine(entry, now, units)}\nNow:\n- ${lineOf(entry, then, units)}\n${keysOf(written)}` : changedText(written, then, units),
      off.length > 0 && `No longer behind this entry: ${listed(off.map((id) => keyOf({ id })))}. Nobody is asked about that now, so log what is on it if it is about something else, with this key in papers.`,
      pagesLeftText(behind, then),
      isSeen && stillUnclearText(entry, written, fields, !!input.looked_over),
      settledText(settled),
      isNew && effectText(now, then, units, [...new Set(about)]),
    );
}

/** What is different, by the names of the tool. What has to go is `undefined`. */
function wantedIn(input: Correction, entry: Written, now: CarNow, units: Units): Record<string, unknown> {
  const { on, jobs, title, places, done_by, shop, cost, parts, text: words, symptom, full, job, clear = [] } = input;
  const fixes = input.fixes?.map((wanted) => problemFor(wanted, on ?? happenedOn(entry), now).id);
  const due = dueOf(input);
  checkDue(due, now, units);
  const given = {
    on, mileage: kmOf(input), jobs, title, places: some(places), done_by, shop, cost, parts, text: words, fixes: some(fixes),
    symptom, amount: litersOf(input), full, job,
    due: Object.keys(due).length > 0 ? { ...(entry.kind === 'to-do' && !clear.includes('due') && entry.due), ...due } : undefined,
  };
  const emptied = [...clear.filter((name) => name !== 'papers'), ...(fixes?.length === 0 ? ['fixes'] : []), ...(places?.length === 0 ? ['places'] : [])];
  return { ...Object.fromEntries(emptied.map((name) => [name, undefined])), ...Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) };
}

/** Only what was given, so that the rest of it stays. */
function dueOf({ due_on, due_miles, due_km }: Correction): NonNullable<Todo['due']> {
  const odometer = kmOf({ miles: due_miles, km: due_km });
  return { ...(due_on && { on: due_on }), ...(odometer !== undefined && { odometer }) };
}

function expectPossible(wanted: Record<string, unknown>, { kind }: Written): void {
  const { name, can, needs } = FIELDS[kind];
  const wrong = Object.keys(wanted).filter((field) => !can.includes(field));
  if (wrong.length > 0) throw new Error(`This is ${name}, and that has no ${wrong.join(' and no ')}. It can have: ${can.join(', ')}.`);
  const missing = needs.filter((field) => field in wanted && wanted[field] === undefined);
  if (missing.length > 0) throw new Error(`Without its ${missing.join(' and ')}, there is nothing left of it. Use delete_entry if it is wrong.`);
  if (typeof wanted.symptom === 'string' && !symptomOf(wanted.symptom)) throw new Error(`There is no symptom ${wanted.symptom}. find_symptoms has the ids.`);
}

/** Of the owner's own entries, only what a paper left open. */
function expectUnclear(names: readonly string[], entry: Written): void {
  const open = unsureOf(entry);
  const others = names.filter((name) => !open.includes(IN_RECORD[name] ?? name));
  if (others.length === 0) return;
  const can = open.length > 0 ? `add papers and fill in what wasn’t clear on one: ${listed(unclearIn(entry))}` : 'add papers to it';
  throw new Error(`The owner wrote this entry, so only they can change its ${listed(others)}, in Glovebox. From here, you can only ${can}. add_note keeps anything else.`);
}

/** Nobody is asked about these any more, so Claude has to be sure. */
function stillUnclearText(before: Written, after: Entry, fields: object, isConfirmed: boolean): string | false {
  const left = unsureOf(before).filter((field) => !(field in fields) && (!isConfirmed || after[field as keyof Entry] === undefined));
  return left.length > 0 && `Not clear on its paper either: ${listed(unclearIn(after, left))}. It counts as looked over now, so ask the owner about that if the paper doesn’t tell, and correct it here.`;
}

/** Refuses what doesn't fit together or can't be right for this car. `before` is the entry that this one replaces. */
export function checkWhole(entry: Written, now: CarNow, units: Units, isConfirmed: boolean, before?: Entry): void {
  if (entry.kind === 'work' && entry.jobs.length === 0 && !entry.title) throw new Error('Work needs at least a job or a title.');
  if (entry.kind === 'work' && entry.doneBy === 'owner' && entry.shop) throw new Error('Work by the owner has no shop. Clear the shop, or say in done_by that a shop did it.');
  if (entry.kind === 'noticed' && !entry.symptom && !entry.text) throw new Error('A problem needs at least a symptom or a text.');
  if (entry.kind === 'to-do') return check({ jobs: entry.job ? [entry.job] : [] }, now, units);
  if (entry.kind !== 'note') check(entry, now, units, isConfirmed, before);
}
