import { careOf, unrecorded, type Care } from './care.ts';
import { headlineOf } from './compare.ts';
import { dayOf } from './days.ts';
import type { Units } from './format.ts';
import { looksOf, type Looks } from './looks.ts';
import { takesAdapter } from './name.ts';
import { problemsOf, type Problem } from './places.ts';
import { entriesOf, only, papersIn, papersOf, type CarRecord, type CheckUp, type Entry, type GloveboxRecord, type Paper, type Plan } from './records.ts';
import { putOff, suggestionsOf, type Suggestion } from './suggestions.ts';

/** How a car is today. The page, the picture, the report and the connector all take it from here. */
export interface CarNow {
  car: CarRecord;
  looks: Looks;
  /** Everything about it, newest first. */
  entries: Entry[];
  /** Newest first. */
  checkUps: CheckUp[];
  /** Receipts, invoices and other files about it, the last one that came in first. */
  papers: Paper[];
  /** Those of them that nobody has made an entry from yet, or not from all of it, although the owner didn't say to just keep them. */
  waiting: Paper[];
  /** Whether it makes sense to offer a check-up. */
  takesAdapter: boolean;
  /** What the newest check-up found, the most serious first. */
  problems: Problem[];
  care: Care;
  /** What to do next, the most important first. */
  suggestions: Suggestion[];
  /** What the owner put off. */
  later: Suggestion[];
  verdict: Verdict;
}

/** Why a check-up isn't offered, where `takesAdapter` is false. */
export const whyNoCheckUp = ({ electric }: Looks): string =>
  electric
    ? 'A check-up asks the computer of the engine. An electric car has no engine, so it may not answer.'
    : 'A check-up needs the socket that came with the model year 1996. Few cars before that have it.';

export interface Verdict {
  /** A few words. */
  text: string;
  /** Something may be wrong. */
  look: boolean;
}

export function carNow(car: CarRecord, records: GloveboxRecord[], units: Units, today = dayOf(new Date())): CarNow {
  const looks = looksOf(car);
  const entries = entriesOf(records, car.id);
  const checkUps = only(entries, 'check-up');
  const papers = papersOf(records, car.id);
  const { problems: all, ...found } = verdictOf(looks, checkUps, units);
  const care = careOf(car, entries, today);
  const problems = all.map((problem) => withoutChecked(problem, checkUps[0]!, care.plan));
  const takes = checkUps.length > 0 || (!looks.electric && takesAdapter(car.name));
  const { now: suggestions, later } = putOff(suggestionsOf({ looks, entries, checkUps, problems, care, units, takesAdapter: takes }), care);
  return { car, looks, entries, checkUps, papers, waiting: waitingOf(papers, entries), takesAdapter: takes, problems, care, suggestions, later, verdict: sumUp(suggestions, found, care, entries) };
}

function waitingOf(papers: Paper[], entries: Entry[]): Paper[] {
  const filed = new Set(entries.flatMap(papersIn));
  const waiting = papers.filter(({ id, kept, open = [] }) => !kept && (open.length > 0 || !filed.has(id)));
  // The first page speaks for the others.
  return waiting.filter((paper) => !waiting.some(({ id }) => id === paper.with));
}

/** How many receipts on papers that wait still need an answer. A paper that is about a single one doesn't say. */
export const asksOn = (waiting: readonly Paper[]): number => waiting.reduce((sum, { open = [] }) => sum + Math.max(1, open.length), 0);

/** A fault that was gone and comes back can have another cause, so what was checked before that doesn't count. */
function withoutChecked(problem: Problem, { at }: CheckUp, plan: Plan | null | undefined): Problem {
  const checked = plan?.checked?.[problem.id];
  const since = problem.codes.map((code) => code.since).sort()[0] ?? at;
  if (!checked || checked.on < dayOf(since)) return problem;
  return { ...problem, suspects: problem.suspects.filter(({ text }) => !checked.fine.includes(text)), ruledOut: checked.fine };
}

function sumUp(suggestions: Suggestion[], found: Verdict, care: Care, entries: Entry[]): Verdict {
  const wrong = suggestions.filter(({ look }) => look).length;
  if (wrong > 0) return needLook(wrong);
  if (found.look) return found;
  const due = suggestions.flatMap(({ about }) => (about.is === 'service' && about.service.state !== 'soon' && !about.service.items[0]?.unknown ? about.service : []));
  const [first] = due;
  if (first?.asked) return { text: 'The car asks for service', look: false };
  if (first) return { text: due.length === 1 ? `${first.items[0]!.job.short} due` : `${due.length} jobs due`, look: false };
  if (entries.some(({ kind }) => kind === 'check-up')) return found;
  if (entries.every(({ kind }) => kind === 'plan')) return { text: 'Nothing logged yet', look: false };
  const undated = suggestions.flatMap(({ about }) => (about.is === 'catch-up' ? about.jobs : about.is === 'service' && about.service.items[0]?.unknown ? [about.service.id] : [])).length;
  if (undated > 0) return { text: undated === 1 ? 'One job to catch up on' : `${undated} jobs to catch up on`, look: false };
  // As long as the log has gaps, nobody knows that nothing is due.
  return unrecorded(care).length > 0 ? found : { text: 'Nothing due right now', look: false };
}

/** The verdict of the first of these check-ups alone, whatever else is in the log. */
export function verdictOf(looks: Looks, [checkUp, ...earlier]: readonly CheckUp[], units: Units): Verdict & { problems: Problem[] } {
  if (!checkUp) return { text: 'No check-up yet', look: false, problems: [] };
  const problems = problemsOf(checkUp, earlier, units, looks);
  if (problems.length > 0) return { ...needLook(problems.length), problems };
  // The car may have kept quiet about its codes, and that must not pass for good news.
  const { text, look } = headlineOf(checkUp, earlier, units);
  return { text: look ? text : 'Nothing stands out', look, problems };
}

const needLook = (count: number): Verdict => ({ text: `${count} ${count === 1 ? 'thing needs' : 'things need'} a look`, look: true });
