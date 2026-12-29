import { dueText, servicesOf, unrecorded, type Care, type CareItem, type Service } from './care.ts';
import { cluesOf, type Clues } from './clues.ts';
import { dayOf, daysBetween, formatOn } from './days.ts';
import { itemOf } from './finder/list.ts';
import { formatDistance, type Units } from './format.ts';
import { legsOf, trendOf } from './fuel.ts';
import type { JobId } from './jobs.ts';
import { agoText, askedText, nameOf, onDay, openNoticed, placesIn, shortly } from './logbook.ts';
import type { Looks } from './looks.ts';
import { isFromPaper } from './papers/reminders.ts';
import type { PlaceId, Problem } from './places.ts';
import { happenedOn, only, type Asked, type CheckUp, type Entry, type NoticedEntry, type Todo, type Work } from './records.ts';
import { causesFor, symptomOf, type SymptomId } from './symptoms.ts';
import { cut, firstLine, listed, lower } from './words.ts';

/** What a good mechanic would say about this car today. */
export interface Suggestion {
  /** Another one when there is a new reason, so "Not now" only holds back what the owner has seen. */
  id: string;
  about:
    | { is: 'problem'; problem: Problem; clues: Clues }
    | { is: 'noticed'; entry: NoticedEntry }
    | { is: 'symptom'; symptom: SymptomId }
    | { is: 'service'; service: Service }
    /** Jobs that nobody can date. */
    | { is: 'catch-up'; jobs: JobId[] }
    | { is: 'job'; job: JobId }
    | { is: 'to-do'; todo: Todo }
    /** The whole shopping list, because five parts are one trip to the store. */
    | { is: 'shopping'; todos: Todo[] }
    | { is: 'check-up' }
    | { is: 'mileage' }
    | { is: 'setup' };
  /** What to do or what is wrong, in a few words. */
  title: string;
  /** Why now, in one or two short sentences. */
  why: string;
  /** Something may be wrong. Everything else is only time for it. */
  look: boolean;
  /** They light up in the car. */
  places: readonly PlaceId[];
}

export interface Known {
  looks: Looks;
  /** Everything about the car, newest first. */
  entries: readonly Entry[];
  checkUps: readonly CheckUp[];
  /** What the newest check-up found. */
  problems: readonly Problem[];
  care: Care;
  units: Units;
  /** See `takesAdapter` in name.ts. */
  takesAdapter: boolean;
}

/** The most important first. */
const ORDER = ['stop', 'recheck', 'problem', 'noticed', 'pattern', 'asked', 'start', 'due', 'to-do', 'soon', 'someday', 'trend', 'shopping', 'unknown', 'idea'] as const;

type Said = Suggestion & { rank: (typeof ORDER)[number] };
interface Told {
  problem: Problem;
  clues: Clues;
}
/** `advice` is what a shop said about the same jobs. */
type Advised = Service & { advice: Todo[] };

export function suggestionsOf(known: Known): Suggestion[] {
  const { checkUps: [checkUp, ...earlier], problems, entries, looks } = known;
  const told = checkUp ? problems.map((problem): Told => ({ problem, clues: cluesOf(problem, checkUp, earlier, entries, looks) })) : [];
  // The care plan and a shop often mean the same job. It comes once, and from whoever knows when.
  const advice = only(entries, 'to-do').filter(isFromPaper);
  const services = servicesOf(known.care)
    .filter(({ asked, items: [main] }) => asked || !main?.unknown || !advice.some(({ job }) => job === main.job.id))
    .map((service): Advised => ({ ...service, advice: advice.filter(({ job }) => service.items.some((item) => item.job.id === job)) }));
  const said = [
    aboutProblems(told), aboutNoticed(known, told), aboutTopUps(known), aboutChecking(known, told), aboutKnowing(known), aboutServices(known, services),
    aboutTodos(known, services.flatMap((service) => service.advice)), aboutShopping(known), aboutFuel(known), aboutAge(known), aboutRecalls(known),
  ].flat();
  return said.sort((a, b) => ORDER.indexOf(a.rank) - ORDER.indexOf(b.rank)).map(({ rank: _, ...suggestion }) => suggestion);
}

const NEUTRAL = { look: false, places: [] };

const aboutProblems = (told: Told[]): Said[] =>
  told.map(({ problem, clues }) => ({
    rank: problem.driving?.advice === 'stop' ? 'stop' : 'problem',
    id: `problem/${problem.id}`,
    about: { is: 'problem', problem, clues },
    title: problem.title,
    why: whyProblem(problem, clues),
    look: true,
    places: problem.main ? [problem.main.id] : [],
  }));

const RULED_OUT = 'You ruled out the usual causes, so a shop should look at it.';

function whyProblem({ driving, suspects: [first], ruledOut, means }: Problem, { since: [since], before: [before], near }: Clues): string {
  if (since) return `You logged ${shortly(since, near)} since then. A new check-up shows if it helped.`;
  if (driving?.advice === 'stop') return driving.text;
  // Whoever has already ruled something out is past that.
  if (before && ruledOut.length === 0) return `It began after ${shortly(before, near)} ${onDay(happenedOn(before))}. Check what was taken apart then.`;
  if (!first) return ruledOut.length > 0 ? RULED_OUT : means;
  return `Check ${ruledOut.length > 0 ? 'next' : 'first'}: ${lower(first.text)}.`;
}

function aboutNoticed({ entries, looks }: Known, told: Told[]): Said[] {
  return openNoticed(entries).map((entry) => {
    const symptom = entry.symptom ? symptomOf(entry.symptom) : null;
    const usual = symptom ? causesFor(symptom, looks) : [];
    const causes = usual.filter(({ text }) => !entry.ruledOut?.includes(text));
    const driving = symptom?.driving;
    const stop = driving?.advice === 'stop';
    const partner = told.find(({ clues }) => clues.noticed.includes(entry))?.problem;
    const why = stop ? driving.text
      : partner ? `It fits “${partner.title}”. Both can come from the same parts.`
      : causes[0] ? `Check ${causes.length < usual.length ? 'next' : 'first'}: ${lower(causes[0].text)}.`
      : usual[0] ? RULED_OUT
      : 'Find out where it comes from, or log how it ended.';
    const own = placesIn(entry);
    const possible = causes.flatMap(({ place }) => place ?? []);
    // A part that would also explain the fault is the most likely one.
    const shared = possible.find((place) => partner?.main?.id === place || partner?.suspects.some((suspect) => suspect.place?.id === place));
    return {
      rank: stop ? 'stop' : 'noticed',
      id: `noticed/${entry.id}`,
      about: { is: 'noticed', entry },
      title: nameOf(entry),
      why: `Since ${formatOn(entry.on)}. ${why}`,
      look: true,
      places: own.length > 0 ? own : shared ? [shared] : possible.slice(0, 1),
    };
  });
}

const TOP_UPS: { job: JobId; change: JobId; symptom: SymptomId; title: string; why: string }[] = [
  { job: 'oil-top-up', change: 'oil', symptom: 'uses-oil', title: 'It uses up oil', why: 'Look for drops under the car, and for blue smoke from the exhaust.' },
  {
    job: 'coolant-top-up', change: 'coolant', symptom: 'loses-coolant', title: 'It loses coolant',
    why: 'Coolant doesn’t get used up, so it must be getting out somewhere.',
  },
];

/** One top-up is nothing. Several mean that something is getting lost. */
function aboutTopUps({ entries, care: { today } }: Known): Said[] {
  return TOP_UPS.flatMap(({ job, change, symptom, title, why }) => {
    const changed = lastDone(entries, change);
    const from = changed && daysBetween(happenedOn(changed), today) < 365 ? happenedOn(changed) : null;
    const times = only(entries, 'work').filter((work) => work.jobs.includes(job) && (from ? happenedOn(work) > from : daysBetween(happenedOn(work), today) <= 365));
    if (times.length < 2 || openNoticed(entries).some((entry) => entry.symptom === symptom)) return [];
    return {
      rank: 'pattern', id: `top-up/${job}/${times.length}`, about: { is: 'symptom', symptom }, title,
      why: `You topped it off ${times.length === 2 ? 'twice' : `${times.length} times`} ${from ? 'since the last change' : 'in a year'}. ${why}`,
      look: true, places: placesIn(times[0]!),
    };
  });
}

function aboutChecking({ checkUps: [checkUp], care: { today }, takesAdapter }: Known, told: Told[]): Said[] {
  const about = { is: 'check-up' } as const;
  if (!checkUp && !takesAdapter) return [];
  if (!checkUp) {
    return [{ ...NEUTRAL, rank: 'start', id: 'check-up/first', about, title: 'Run the first check-up', why: 'It shows how the car is now. Later ones show what has changed.' }];
  }
  const [repaired] = told.flatMap(({ clues }) => clues.since[0] ? { repair: clues.since[0], near: clues.near } : []);
  if (repaired) {
    const { repair, near } = repaired;
    return [{ ...NEUTRAL, rank: 'recheck', id: `check-up/after/${repair.id}`, about, title: 'Run a check-up to see if it helped', why: `You logged ${shortly(repair, near)} after the last one.` }];
  }
  const day = dayOf(checkUp.at);
  if (daysBetween(day, today) <= 90) return [];
  return [{ ...NEUTRAL, rank: 'idea', id: `check-up/${day}`, about, title: 'Run a check-up', why: `The last one was ${agoText(day, today)}.` }];
}

/** What the plan can't do without. */
function aboutKnowing({ care }: Known): Said[] {
  const { mileage: { last }, model, plan, since, young, today } = care;
  const said: Said[] = [];
  if (!last) {
    said.push({ ...NEUTRAL, rank: 'start', id: 'mileage/none', about: { is: 'mileage' }, title: 'Enter the mileage', why: 'Most of the care plan goes by it.' });
  } else if (daysBetween(last.on, today) > 45) {
    said.push({
      ...NEUTRAL, rank: 'idea', id: `mileage/${last.on}`, about: { is: 'mileage' }, title: 'Update the mileage',
      why: `The last one is from ${formatOn(last.on)}, so the plan goes by an estimate.`,
    });
  }
  const missing = shortNames(unrecorded(care));
  if (missing.length > 0 && young && !since) {
    said.push({
      ...NEUTRAL, rank: 'start', id: 'setup/since', about: { is: 'setup' }, title: 'Enter when it was new',
      why: `The first service of a young car goes by the calendar: ${listed(andMore(missing))}.`,
    });
  } else if (missing.length > 0) {
    said.push({
      ...NEUTRAL, rank: 'start', id: `setup/${missing.length}`, about: { is: 'setup' }, title: 'Fill in what was done before',
      why: `Until then, nobody can say when ${missing.length === 1 ? 'this is' : 'these are'} due: ${listed(andMore(missing))}.`,
    });
  } else if (model && model.engines.length > 1 && !plan?.engine) {
    said.push({
      ...NEUTRAL, rank: 'start', id: 'setup/engine', about: { is: 'setup' }, title: 'Say which engine it has',
      why: `Oil, filters and parts depend on it. This car came with a ${model.engines.map(({ name }) => name).join(' or a ')}.`, places: ['engine'],
    });
  }
  return said;
}

const MOST_NAMES = 3;
const andMore = (names: string[]) => (names.length > MOST_NAMES + 1 ? [...names.slice(0, MOST_NAMES), `${names.length - MOST_NAMES} more`] : names);
/** The oil first, because everybody knows what it is and why it matters. */
const shortNames = (items: readonly CareItem[]) => [...items].sort((a, b) => Number(b.job.id === 'oil') - Number(a.job.id === 'oil')).map(({ job }) => lower(job.short));

function aboutServices({ care, units }: Known, services: readonly Advised[]): Said[] {
  const undated = services.flatMap(({ items: [main], asked }) => (main && main.unknown && !asked ? main : []));
  const together = undated.length > 2;
  const said = services.filter(({ items: [main] }) => !together || !main || !undated.includes(main)).map((service) => aboutService(service, care, units));
  if (!together) return said;
  return [...said, {
    ...NEUTRAL, rank: 'unknown', id: `catch-up/${undated.length}`, about: { is: 'catch-up', jobs: undated.map(({ job }) => job.id) }, title: `Catch up on ${undated.length} jobs`,
    why: `Nobody knows when they were last done: ${listed(andMore(shortNames(undated)))}. Once done and logged, the plan takes over.`,
  }];
}

function aboutService({ advice, ...service }: Advised, care: Care, units: Units): Said {
  const { items: [main, ...others], items, asked, begun } = service;
  const isDue = service.state !== 'soon' || advice.some((todo) => pressing(todo, care) === 'to-do');
  const id = isDue ? service.id.replace(/\/soon$/, '/due') : service.id;
  const said = { ...NEUTRAL, id, about: { is: 'service', service }, places: [...new Set(items.flatMap(({ job }) => job.places))] } as const;
  const along = `${others.length > 0 ? ` At the same time: ${listed(andMore(shortNames(others)))}.` : ''}${advice.map((todo) => ` ${wordsBeside(todo)}`.trimEnd()).join('')}`;
  if (asked && !main) return { ...said, rank: 'asked', title: askedText(asked, care.model), why: 'Look up what it stands for in the owner’s manual.' };
  if (!main) throw new Error('A service without a job must be one the car asked for');
  if (asked) {
    const why = begun ? `Still open from ${formatOn(asked.on)}, when the car asked for service.` : askedSince(asked, care);
    return { ...said, rank: 'asked', title: main.job.name, why: `${why}${along}` };
  }
  if (main.unknown) return { ...said, rank: 'unknown', title: main.job.name, why: main.every?.months === 1 ? main.job.why : 'Nobody knows when it was last done. Once done and logged, the plan takes over.' };
  return { ...said, rank: isDue ? 'due' : 'soon', title: main.job.name, why: `${dueText(main, care, units)}.${along}` };
}

/** The letters and numbers of a display say something, the name of a light only repeats the job. */
function askedSince({ codes, on }: Asked, { model }: Care): string {
  const names = codes.map((code) => model?.display.codes.find(({ id }) => id === code)?.name ?? code);
  return names.every((name) => name.length < 3) ? `The car has shown ${listed(names)} since ${formatOn(on)}.` : `The car has asked for it since ${formatOn(on)}.`;
}

function aboutTodos({ entries, care, units }: Known, told: readonly Todo[]): Said[] {
  return only(entries, 'to-do').filter((todo) => !todo.done && !todo.buy && !told.includes(todo)).map((todo) => {
    const { on, odometer } = todo.due ?? {};
    const rank = pressing(todo, care);
    const when = [on && `by ${formatOn(on)}`, odometer !== undefined && `at ${formatDistance(odometer, units)}`].filter(Boolean).join(' or ');
    const due = `${rank === 'to-do' && on !== care.today ? 'Was due' : 'Due'} ${when}.`;
    return {
      ...NEUTRAL, rank, id: `to-do/${todo.id}${rank === 'to-do' ? '/due' : ''}`, about: { is: 'to-do', todo }, title: firstLine(todo.text),
      why: (isFromPaper(todo) && [when && due, wordsBeside(todo)].filter(Boolean).join(' ')) || (when ? `On your list ${when}.` : 'On your list.'),
    };
  });
}

/** What a shop said, below what is to be done. */
const wordsBeside = ({ text }: Todo): string => cut(text.trim().split('\n').slice(1).join(' '), 160) ?? '';

function pressing({ due: { on, odometer } = {} }: Todo, { today, mileage }: Care): 'to-do' | 'soon' | 'someday' {
  const days = on === undefined ? Infinity : daysBetween(today, on);
  const distance = odometer === undefined || mileage.now === null ? Infinity : odometer - mileage.now;
  if (days <= 0 || distance <= 0) return 'to-do';
  return Math.min(days, distance / Math.max(mileage.pace, 1)) <= 30 ? 'soon' : 'someday';
}

/** One for the whole list, and only high up if something on it has a day. A part that is added later brings it back after "Not now". */
function aboutShopping({ entries, care, units }: Known): Said[] {
  const todos = only(entries, 'to-do').filter(({ done, buy }) => !done && buy).sort((a, b) => a.id.localeCompare(b.id));
  const newest = todos.at(-1);
  if (!newest) return [];
  const ranks = todos.map((todo) => pressing(todo, care));
  const rank = (['to-do', 'soon'] as const).find((one) => ranks.includes(one)) ?? 'shopping';
  const items = todos.map((todo) => itemOf(todo, { care }, units));
  const [first] = items;
  return [{
    ...NEUTRAL, rank, id: `shopping/${newest.id}${rank === 'to-do' ? '/due' : ''}`, about: { is: 'shopping', todos },
    title: todos.length === 1 ? firstLine(`Buy ${lower(first!.name)}`) : `Buy ${todos.length} things`,
    why: todos.length === 1 ? `On your shopping list${first!.fits ? `: ${first!.fits}` : ''}.` : `On your shopping list: ${listed(andMore(items.map(({ name }) => lower(name))))}.`,
  }];
}

/** Less than this is weather and traffic. */
const NOTABLE = 0.12;

function aboutFuel({ entries }: Known): Said[] {
  const trend = trendOf(legsOf(entries));
  if (trend === null || trend < NOTABLE) return [];
  return [{
    ...NEUTRAL, rank: 'trend', id: `fuel/${only(entries, 'fuel')[0]!.on.slice(0, 7)}`, about: { is: 'job', job: 'tire-pressure' }, title: 'It uses more fuel lately',
    why: `${Math.round(trend * 100)}% more over the last three tanks. Check the tire pressure first. Cold weather and short trips do it too.`, places: ['tires'],
  }];
}

const AGES: { job: JobId; check: JobId; years: number; title: string; why: (day: string) => string }[] = [
  {
    job: 'battery', check: 'battery-check', years: 4, title: 'Have the 12-volt battery tested',
    why: (day) => `It is from ${day}. Most last three to five years, and many parts stores test them for free.`,
  },
  {
    job: 'new-tires', check: 'tire-pressure', years: 6, title: 'Check the age of the tires',
    why: (day) => `They are from ${day}. Rubber hardens with the years, even if there is tread left.`,
  },
];

function aboutAge({ entries, care: { today } }: Known): Said[] {
  return AGES.flatMap(({ job, check, years, title, why }) => {
    const work = lastDone(entries, job);
    const checked = lastDone(entries, check);
    if (!work || daysBetween(happenedOn(work), today) < years * 365 || (checked && daysBetween(happenedOn(checked), today) < 180)) return [];
    return { ...NEUTRAL, rank: 'trend', id: `age/${work.id}`, about: { is: 'job', job: check }, title, why: why(formatOn(happenedOn(work))), places: placesIn(work) };
  });
}

function aboutRecalls({ entries, care: { today } }: Known): Said[] {
  const looked = lastDone(entries, 'recall');
  if (looked && daysBetween(happenedOn(looked), today) <= 365) return [];
  return [{ ...NEUTRAL, rank: 'idea', id: 'recall', about: { is: 'job', job: 'recall' }, title: 'Look for open recalls', why: 'Dealers fix them for free, even if you bought the car used.' }];
}

const lastDone = (entries: readonly Entry[], job: JobId): Work | undefined => only(entries, 'work').find(({ jobs }) => jobs.includes(job));

/** Whether what is wrong could come from there. */
export function suspects({ about, places }: Suggestion, place: PlaceId | string): boolean {
  const of = (symptom: string | undefined) => (symptom && symptomOf(symptom)?.causes.some((cause) => cause.place === place)) || false;
  if ((places as readonly string[]).includes(place)) return true;
  if (about.is === 'problem') return about.problem.suspects.some((suspect) => suspect.place?.id === place);
  return about.is === 'noticed' ? of(about.entry.symptom) : about.is === 'symptom' && of(about.symptom);
}

/** Splits off what the owner put off with "Not now". What needs a look can't wait like that. */
export function putOff(suggestions: readonly Suggestion[], { plan, today, mileage }: Pick<Care, 'plan' | 'today' | 'mileage'>): { now: Suggestion[]; later: Suggestion[] } {
  const waits = ({ id, look }: Suggestion) => {
    const until = look ? undefined : plan?.later?.[id];
    return !!until && ((until.on !== undefined && until.on > today) || (until.odometer !== undefined && until.odometer > (mileage.now ?? 0)));
  };
  return { now: suggestions.filter((one) => !waits(one)), later: suggestions.filter(waits) };
}
