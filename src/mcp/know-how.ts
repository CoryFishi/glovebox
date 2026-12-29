import { faultsAt, nearTo, workBefore } from '../core/clues.ts';
import { dayOf, formatOn } from '../core/days.ts';
import { careLine, causesLeft, causesText, entryLine, inOneLine, sentences } from '../core/for-claude.ts';
import { partText } from '../core/finder/for-claude.ts';
import { noneFor } from '../core/finder/takes.ts';
import type { Units } from '../core/format.ts';
import { carefulOf, type Effort, type Job } from '../core/jobs.ts';
import { onDay, placesIn } from '../core/logbook.ts';
import { factsOf, resetOf } from '../core/models/index.ts';
import { whyNoCheckUp, type CarNow } from '../core/now.ts';
import { only, type Entry, type NoticedEntry, type Work } from '../core/records.ts';
import { causesFor, checkUpFor, type Symptom } from '../core/symptoms.ts';
import { listed, lower } from '../core/words.ts';
import { keyOf } from './finding.ts';

/** What Glovebox knows about symptoms and jobs, for one car and its log. */

const MOST_RELATED = 5;

/** What can be behind a symptom, how to check it, and what the log says about the same parts. `entry` is the problem in the log, if there is one. */
export function symptomText(symptom: Symptom, now: CarNow, units: Units, entry?: NoticedEntry): string {
  const ruledOut = entry?.ruledOut ?? [];
  const reasons = new Set<Entry>(lately(symptom, now, entry));
  const reason = entry ? 'Shortly before it began, so look first at what was touched then.' : 'Done lately. If this is new, look first at what was touched then.';
  const related = relatedTo(symptom, now).filter(({ id }) => id !== entry?.id);
  const parts = [
    symptom.means,
    drivingText(symptom),
    ruledOut.length > 0 && `Ruled out before: ${ruledOut.map(lower).join('; ')}`,
    causesLeftText(symptom, entry ?? {}, now),
    checkUpText(symptom, now, entry),
    related.length > 0 && `In this car’s log about the same parts:\n${related.slice(0, MOST_RELATED).map((one) => `- ${entryLine(one, now, units)}${reasons.has(one) ? ` (${reason})` : ''}`).join('\n')}`,
  ];
  return parts.filter(Boolean).join('\n');
}

/** What to do about something that was just logged. The rest was in the answer that named the symptom. */
export function firstStepsText(symptom: Symptom, entry: NoticedEntry, now: CarNow, units: Units): string {
  const reasons = lately(symptom, now, entry);
  return [
    drivingText(symptom),
    causesLeftText(symptom, entry, now),
    reasons.length > 0 && `Done shortly before it began. Look first at what was touched then:\n${reasons.map((work) => `- ${entryLine(work, now, units)}`).join('\n')}`,
  ].filter(Boolean).join('\n');
}

const drivingText = ({ driving }: Symptom) => driving && `Driving: ${driving.text}`;

/** What it can still be, and how to find out. */
export function causesLeftText(symptom: Symptom, { ruledOut = [] }: Pick<NoticedEntry, 'ruledOut'>, now: CarNow): string {
  const causes = causesLeft(symptom, { ruledOut }, now);
  if (causes.length === 0) return 'None of the usual causes is left, so a shop should look at it.';
  const title = ruledOut.length === 0 ? 'Usual causes, the easiest to check first'
    : causes.length === 1 ? 'Only this one of the usual causes is left, which makes it likely but not certain'
    : 'Usual causes that are left, the easiest to check first';
  return `${title}:\n${causesText(causes, now)}`;
}

/** Where it can come from. */
const placesFor = (symptom: Symptom, { looks }: CarNow, entry?: NoticedEntry): string[] => [...(entry ? placesIn(entry) : []), ...causesFor(symptom, looks).flatMap(({ place }) => place ?? [])];

/** Work shortly before it began, or before today if nobody has said when that was. */
const lately = (symptom: Symptom, now: CarNow, entry?: NoticedEntry): Work[] => workBefore(entry ?? { on: now.care.today }, placesFor(symptom, now, entry), now.entries, now.looks);

/** What the car itself says about it, or whether a check-up can tell more. The same advice as on the page about the symptom. */
function checkUpText(symptom: Symptom, now: CarNow, entry?: NoticedEntry): string {
  const { checkUps: [latest], problems } = now;
  if (!now.takesAdapter) return whyNoCheckUp(now.looks);
  const faults = faultsAt(placesFor(symptom, now, entry), problems).map(({ title, codes }) => `“${title}”${codes.length > 0 ? ` (${codes.map(({ code }) => code).join(', ')})` : ''}`);
  const found = faults.length > 0 && `The newest check-up found something that can come from the same parts: ${listed(faults)}.`;
  switch (checkUpFor(symptom)) {
    case 'later': return [found, 'A new check-up has to wait: the car stays off until somebody has looked at this.'].filter(Boolean).join(' ');
    case 'standing': return [found, 'The car has stored why, so a check-up helps, but only with the ignition on and without starting the engine.'].filter(Boolean).join(' ');
    case 'blind': return found || 'The car’s computer doesn’t watch this, so a check-up without codes says nothing about it.';
    case 'yes': {
      if (found) return found;
      if (!latest) return 'The car’s computer may know more about it, so a check-up helps.';
      const day = dayOf(latest.at);
      return `The newest check-up, ${onDay(day)}, found nothing that fits. ${entry && day >= entry.on ? 'That doesn’t rule anything out.' : 'If this began later, a new one can tell more.'}`;
    }
  }
}

/** The same thing noticed before, and work close to where it can come from. Newest first. */
function relatedTo({ id, causes }: Symptom, { entries, looks }: CarNow): Entry[] {
  const near = nearTo(causes.flatMap(({ place }) => place ?? []), looks);
  return entries.filter((entry) => (entry.kind === 'noticed' ? entry.symptom === id : entry.kind === 'work' && placesIn(entry).some((place) => near.includes(place))));
}

const EFFORT: Record<Effort, string> = {
  easy: 'Anyone can do it.',
  some: 'It can be done at home with a few tools.',
  hard: 'For somebody with experience. Otherwise, a shop should do it.',
  shop: 'A job for a shop. There are no steps here on purpose, so please don’t add any of your own.',
};

const MOST_TIMES = 10;

/** One job in full: when, how, with what, and when it was done before. */
export function jobText(job: Job, now: CarNow, units: Units): string {
  const { care, entries } = now;
  const item = care.items.find((one) => one.job.id === job.id);
  const facts = factsOf(care.model, job.id, care.plan?.engine);
  const times = only(entries, 'work').filter(({ jobs }) => jobs.includes(job.id));
  const todos = only(entries, 'to-do').filter((todo) => todo.job === job.id && !todo.done);
  const reset = resetOf(job.id, care.model);
  const none = noneFor(job.id, now);
  const parts = [
    `# ${job.name} (${job.id})`,
    item ? careLine(item, care, units, true) : sentences(['The care plan of this car doesn’t count this job, so nothing here says when it is due', facts.length > 0 && `For this car: ${facts.map(({ name, value }) => `${lower(name)}: ${value}`).join('; ')}`]),
    `${job.why} ${EFFORT[job.effort]}`,
    none ? partText(none.supply.id, now, units) : list('What it takes', job.needs),
    list(job.effort === 'shop' ? 'What to ask the shop and to watch out for' : 'Be careful', carefulOf(job, now.looks)),
    !none && job.steps.length > 0 && `Steps:\n${job.steps.map(({ text }, index) => `${index + 1}. ${text}`).join('\n')}`,
    reset && `To reset the car’s own reminder afterwards:\n${reset.map((text, index) => `${index + 1}. ${text}`).join('\n')}`,
    list('Signs that it is time', job.signs),
    times.length > 0 ? list('In the log, newest first', times.slice(0, MOST_TIMES).map((work) => entryLine(work, now, units))) : 'The log has never had it, which doesn’t mean that nobody ever did it.',
    times.length > MOST_TIMES && `${times.length - MOST_TIMES} older ones are left out.`,
    list('Open reminders for it', todos.map((todo) => `${inOneLine(todo.text)}${todo.due?.on ? ` by ${formatOn(todo.due.on)}` : ''} (key ${keyOf(todo)})`)),
  ];
  return parts.filter(Boolean).join('\n\n');
}

const list = (title: string, lines: readonly string[]): string | false => lines.length > 0 && `${title}:\n${lines.map((line) => `- ${line}`).join('\n')}`;
