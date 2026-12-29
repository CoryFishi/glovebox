import { dayOf } from '../days.ts';
import { noticedAfter } from '../fixes.ts';
import { isDoneWith, jobOf } from '../jobs.ts';
import { carNow, type CarNow } from '../now.ts';
import { cameIn, changed, happenedOn, merge, only, papersIn, type Entry, type NoticedEntry, type Paper, type Todo, type Work } from '../records.ts';
import { isSame } from '../versions.ts';
import { firstLine } from '../words.ts';
import { boughtOn, filledUp, fileVisit, type Answers, type Question } from './filing.ts';
import { fileListed, saysMore } from './listed.ts';
import { mattersIn, meantFor, namesItsCar, type Matter } from './matters.ts';
import { isAlike } from './pages.ts';
import type { About, Said, Written } from './paper.ts';
import { settledBy } from './reminders.ts';
import { readIn, stackOf } from './stack.ts';

/** Files everything that a paper is about, and says what came of it. */

/** `papers` are ids. */
export type Outcome = { papers: readonly string[] } & (
  /** `known`: the log had it before, so the paper only went to it. `reminders`: what the shop's advice was worth. */
  | { is: 'filed'; entry: Entry; known: boolean; reminders: readonly Todo[]; matter: Matter }
  | { is: 'asks'; question: Question; matter: Matter }
  /** Nobody has to do anything about it, such as an old estimate. `again`: its owner has said so about another photo of it, or has deleted what is on it. */
  | { is: 'kept'; matter: Matter; again?: true }
  /** `again`: the log had the same file before, and lines of it aren't there any more. */
  | { is: 'list'; added: number; known: number; left: readonly Written[]; again?: true }
);

export interface Filing {
  /** All entries that have to be saved, new and changed ones. */
  entries: Entry[];
  /** The papers as they have to be saved. */
  papers: Paper[];
  /** The same papers with everything on them still waiting, for whoever takes it back. */
  unfiled: Paper[];
  outcomes: Outcome[];
}

/** What is known about something that would ask otherwise. */
type Told = ReadonlyMap<Matter, Answers>;

/**
 * For one car. `papers` has the record of each file that the matters are about, in the same order. `isAll` is false if
 * there is more in the files than these matters.
 */
export function filePaper(matters: readonly Matter[], papers: readonly Paper[], now: CarNow, about: About, at: Date, isAll = true, told?: Told): Filing {
  const made = new Map<string, Entry>();
  let state = now;
  const file = (matter: Matter): Outcome => {
    const its = behind(matter, papers);
    const alone = fileMatter(matter, its, state, at);
    const answers = alone.outcome.is === 'asks' ? told?.get(matter) : undefined;
    const { entries, outcome } = answers ? withAnswers(matter, its, state, at, answers) : alone;
    for (const entry of entries) made.set(entry.id, entry);
    // The next one may be about the same visit, or name what this one has settled.
    state = nowWith(state, entries, about);
    return outcome;
  };
  const outcomes = [...matters].sort((a, b) => dayIn(a).localeCompare(dayIn(b))).map(file)
    // An estimate is older than its work, so only now it can find it.
    .map((outcome) => (outcome.is === 'asks' || outcome.is === 'kept' ? file(outcome.matter) : outcome));
  const withMarks = (those: readonly Outcome[]) => papers.map((paper) => newer(paper, marked(paper, papers, those, isAll), now, at));
  const asked = outcomes.map((outcome): Outcome => ('matter' in outcome ? { is: 'asks', papers: outcome.papers, matter: outcome.matter, question: { ask: 'what' } } : outcome));
  return { entries: [...made.values()], papers: withMarks(outcomes), unfiled: withMarks(asked), outcomes };
}

/** Files a paper that came in alone. What another one has said about the same visit before, and its owner didn't want, stays away. */
export function fileNext(matters: readonly Matter[], papers: readonly Paper[], now: CarNow, about: About, at: Date, isAll = true, told?: Told): Filing {
  const filing = filePaper(matters, papers, now, about, at, isAll, told);
  return orKept(onlyNews(filing, othersBehind(filing, papers, now, about, at), [], now).news, filing, now, at);
}

/**
 * With another photo or the PDF of the same invoice, everything it is about is made out anew, because now it may be
 * clearer. `old` is what was made from it before and has to go. An entry never turns back into a question, and what its
 * owner has said or done stays. `replaced` are the papers that the log had about it, if these aren't the same.
 */
export function fileAnew(matters: readonly Matter[], papers: readonly Paper[], now: CarNow, about: About, isAll = true, replaced?: readonly Paper[]): { filing: Filing; old: Entry[] } {
  const own = entriesWith(papers, now);
  const old = madeFrom(papers, own);
  const isList = matters.every(({ is }) => is === 'list');
  // Nothing may get the id of something that goes at the same time. A list counts its moments backwards.
  const at = isList ? new Date(Math.min(Date.now(), ...old.map((entry) => cameIn(entry) - 1000))) : laterThan(own);
  const reopened = reopenedBy(old, now.entries);
  const all = filePaper(matters, papers, nowWith(nowWithout(now, old, about), reopened, about), about, at, isAll);
  const filing = papers.some(({ kept }) => kept) ? stillKept(all) : all;

  const had = own.length > 0 && replaced ? replaced : papers.filter(({ id }) => own.some((entry) => papersIn(entry).includes(id)));
  const before = [beforeIn(had, own, now, about, at), ...othersBehind(filing, papers, now, about, at)];
  // The photo before the last one had it, and the last one hadn't.
  const rest = old.filter((entry) => isMain(entry) && !before.some(({ entries }) => [...entries.values()].includes(entry)));
  const { news, anew } = onlyNews(filing, rest.length > 0 ? [...before, { entries: new Map(rest.map((entry) => [entry, entry])), advice: [], own: [] }] : before, old, now);
  const main = own.filter(({ kind }) => kind !== 'to-do');
  const isFound = (entry: Entry) => anew.includes(entry) || news.outcomes.some((outcome) => outcome.is === 'filed' && outcome.entry.id === entry.id);
  const isAnswered = main.length === 0 && news.outcomes.some(({ is }) => is === 'asks' || is === 'kept');
  if (own.length === 0 || (news.outcomes.length > 0 && !isAnswered && (isList || main.every(isFound)))) {
    const open = reopened.filter(({ id }) => !news.entries.some((entry) => entry.id === id));
    // A line that only the old photo shows is still right.
    return { filing: orKept({ ...news, entries: [...news.entries, ...open] }, filing, now, at), old: isList ? anew : old };
  }

  const ids = papers.map(({ id }) => id);
  // Two invoices of one day can be in here, and each entry has its own papers.
  const fresh = ids.filter((id) => !own.some((entry) => papersIn(entry).includes(id)));
  const bundled = papers.map(({ with: _, ...paper }, index) => newer(papers[index]!, index === 0 ? paper : { ...paper, with: papers[0]!.id }, now, at));
  return {
    filing: {
      // What was made from these papers alone stays as it was made, or the next clear photo couldn't put it right.
      entries: own.map((entry) => changed<Entry>(entry, { papers: [...papersIn(entry), ...fresh] }, old.includes(entry) ? new Date(entry.at) : at)),
      papers: bundled,
      unfiled: bundled,
      outcomes: [isList ? { is: 'list', papers: ids, added: 0, known: main.length, left: [] } : { is: 'filed', papers: ids, entry: main[0] ?? own[0]!, known: true, reminders: [], matter: matters[0]! }],
    },
    old: [],
  };
}

/** Files each of these photos on its own. An entry that its owner has had a hand in stays as it is, with the photo that it has the most in common with. */
export function fileApart(stack: readonly Paper[], now: CarNow, about: About): { filing: Filing; old: Entry[] } {
  const own = entriesWith(stack, now);
  const old = madeFrom(stack, own);
  const at = laterThan(own);
  const before = beforeIn(stack, own, now, about, at);
  const reopened = reopenedBy(old, now.entries);
  const photos = stack.map(({ with: _, ...alone }): Paper => changed<Paper>(alone, { apart: true }));
  let log = nowWith(nowWithout(now, own, about), [...reopened, ...photos], about);
  const filed = (photo: Paper): Filing => {
    const filing = filePaper(mattersIn([readIn(photo)], about, [log]), [photo], log, about, at);
    const said = saidAbout(filing.entries, log, about);
    // What its owner has taken out of the entry of another paper stays out.
    const caught = (entry: Entry) => said.has(entry.id) && caughtUp({ said: said.get(entry.id)!, there: log.entries.find(({ id }) => id === entry.id) ?? null }, entry);
    return { ...filing, entries: filing.entries.map((entry) => caught(entry) || entry) };
  };

  const theirs = own.filter((entry) => !old.includes(entry));
  const brings = new Map(photos.map((photo) => [photo, filed(photo).entries]));
  const photoOf = new Map(theirs.map((entry) => {
    const its = photos.filter(({ id }) => papersIn(entry).includes(id));
    const likeness = its.map((photo) => Math.max(0, ...brings.get(photo)!.map((one) => likenessOf(one, entry))));
    return [entry.id, its[likeness.indexOf(Math.max(...likeness))]!];
  }));
  const made = new Map<string, Entry>();
  // What is there already comes first, so that the other photos find it.
  const isFirst = (photo: Paper) => [...photoOf.values()].includes(photo);
  const filings = photos.toSorted((a, b) => Number(isFirst(b)) - Number(isFirst(a))).map((photo): Filing => {
    const filing = filed(photo);
    const isKnown = ({ id }: Entry) => log.entries.some((entry) => entry.id === id);
    const mine = theirs.filter(({ id }) => photoOf.get(id) === photo).map((entry) => without(entry, stack));
    const its = matched(filing.entries.filter((entry) => isMain(entry) && !isKnown(entry)), mine.filter(isMain), true);
    const ownOf = (entry: Entry) => its.get(entry) ?? (photoOf.has(entry.id) ? log.entries.find(({ id }) => id === entry.id) : undefined);
    const withPhoto = (entry: Entry) => changed<Entry>(entry, { papers: [...papersIn(entry), photo.id] });
    const left = new Map(filing.entries.filter((entry) => entry.kind !== 'to-do' || !isOldReminder(entry, before, old)).map((entry) => [entry.id, ownOf(entry) ? withPhoto(ownOf(entry)!) : entry]));
    const others = mine.filter((entry) => ![...its.values()].includes(entry)).map(withPhoto);
    const works = only([...left.values(), ...others, ...log.entries.filter(({ id }) => !left.has(id))], 'work');
    for (const [id, entry] of left) if (entry.kind === 'to-do' && isInVain(entry, works)) left.delete(id);
    const entries = [...left.values(), ...others];
    const [main] = others.filter(isMain);
    const outcomes = filing.outcomes.map((outcome): Outcome => {
      if (outcome.is === 'filed') return { ...outcome, entry: left.get(outcome.entry.id) ?? outcome.entry, known: outcome.known || !!ownOf(outcome.entry), reminders: outcome.reminders.filter(({ id }) => left.has(id)) };
      // What the photo doesn't say, its entry knows.
      return outcome.is === 'asks' && main && filing.outcomes.length === 1 ? { is: 'filed', papers: outcome.papers, entry: main, known: true, reminders: [], matter: outcome.matter } : outcome;
    });
    // The second photo can add something to what the first one was about.
    log = nowWith(log, [...filing.papers, ...entries], about);
    for (const entry of entries) made.set(entry.id, entry);
    return { ...filing, entries, outcomes };
  });
  const open = reopened.filter(({ id }) => !made.has(id));
  return { filing: { entries: [...made.values(), ...open], papers: filings.flatMap(({ papers }) => papers), unfiled: filings.flatMap(({ unfiled }) => unfiled), outcomes: filings.flatMap(({ outcomes }) => outcomes) }, old };
}

const entriesWith = (papers: readonly Paper[], { entries }: CarNow): Entry[] => entries.filter((entry) => papersIn(entry).some((id) => papers.some((paper) => paper.id === id)));

/** The entry without these papers. */
export function without(entry: Entry, gone: readonly Paper[]): Entry {
  const { papers = [], ...rest } = entry as Work;
  const others = papers.filter((id) => !gone.some((paper) => paper.id === id));
  return changed({ ...rest, ...(others.length > 0 && { papers: others }) } as Entry, {});
}

/** What its owner has thrown away is only kept, also beside other receipts. If that is all of it, so is the paper, or it would wait for good. */
function orKept(news: Filing, { outcomes }: Filing, now: CarNow, at: Date): Filing {
  const told = news.outcomes.flatMap((outcome) => ('matter' in outcome ? outcome.matter : []));
  const others = outcomes.flatMap((outcome): Outcome[] => ('matter' in outcome && !told.includes(outcome.matter) ? [{ is: 'kept', papers: outcome.papers, matter: outcome.matter, again: true }] : []));
  if (news.outcomes.length > 0) return { ...news, outcomes: [...news.outcomes, ...others] };
  const isFree = ({ id, open }: Paper) => !open && !now.entries.some((entry) => papersIn(entry).includes(id));
  return { ...news, papers: news.papers.map((paper) => (isFree(paper) ? newer(paper, { ...paper, kept: true }, now, at) : paper)), outcomes: others };
}

/** Its owner has said to just keep it, and another photo of it is no reason to ask again. */
function stillKept(filing: Filing): Filing {
  if (!filing.outcomes.some(({ is }) => is === 'asks')) return filing;
  return {
    ...filing,
    papers: filing.papers.map(({ open: _, ...paper }): Paper => ({ ...paper, kept: true })),
    outcomes: filing.outcomes.map((outcome): Outcome => (outcome.is === 'asks' ? { is: 'kept', papers: outcome.papers, matter: outcome.matter, again: true } : outcome)),
  };
}

/** What papers in the log say, and what has become of that. */
interface Before {
  /** What they would bring into the log today, each with what it is there by now. `null`: its owner has thrown it away. */
  entries: Map<Entry, Entry | null>;
  advice: Pick<Todo, 'text' | 'job'>[];
  own: readonly Entry[];
}

/** `own` is what the log has from them. */
function beforeIn(papers: readonly Paper[], own: readonly Entry[], now: CarNow, about: About, at: Date): Before {
  // A spreadsheet is kept without its words. What was made from it is all that tells what it says.
  if (papers.every(({ read = [] }) => read.length === 0)) return { entries: new Map(own.filter(isMain).map((entry) => [entry, entry])), advice: [], own };
  const matters = mattersIn(papers.map(readIn), about, [now]);
  const log = nowWithout(now, own, about);
  const { entries, outcomes } = filePaper(matters, papers, log, about, at);
  const said = entries.filter(isMain);
  const known = new Map(now.entries.map((entry) => [entry.id, entry]));
  const its = matched(said, own, isVisit(matters));
  const others = own.filter((entry) => isMain(entry) && ![...its.values()].includes(entry));
  const [rest, made] = [said.filter((entry) => !its.has(entry)), madeFrom(papers, others)];
  // Nobody has thrown anything away here: its papers say something else since Glovebox has put another photo to it.
  if (rest.length === 1 && made.length === 1 && inBoth(rest[0]!, made[0]!).same.length > 0) its.set(rest[0]!, made[0]!);
  const asked = outcomes.flatMap((outcome) => (outcome.is === 'asks' ? others.flatMap((entry) => saidWith(entry, outcome, log, at)) : []));
  // A receipt that still waits has no entry either. Of one beside others that names no car, its owner may still be asked whose it is.
  const isOpen = (matter: Matter) => (matters.length > 1 && !namesItsCar(matter)) || papers.some((paper) => waitsAt(paper, matter, papers) !== null);
  const waiting = new Set(outcomes.flatMap((outcome) => (outcome.is === 'filed' && isOpen(outcome.matter) ? outcome.entry.id : [])));
  const became = said.map((entry) => [entry, its.get(entry) ?? known.get(entry.id) ?? null] as const);
  return {
    entries: new Map([...became.filter(([{ id }, there]) => there || !waiting.has(id)), ...matched(asked, others, isVisit(matters))]),
    advice: matters.flatMap((matter) => (matter.is === 'visit' ? matter.visit.advice : [])),
    own,
  };
}

/** What a receipt says that had a question. Whatever its owner had to add is in its entry. */
function saidWith(entry: Entry, { matter, papers }: Extract<Outcome, { is: 'asks' }>, now: CarNow, at: Date): Entry[] {
  const { jobs = [], title } = entry as Partial<Work>;
  return fileMatter(matter, papers, now, at, { on: happenedOn(entry), jobs: jobs.flatMap((job) => jobOf(job)?.id ?? []), title, done: true }).entries.filter(isMain);
}

/**
 * The same for other papers of the entries that were found. An entry isn't found if its owner has put its day or its sum
 * right, but its paper still has the one that was read.
 */
function othersBehind({ entries }: Pick<Filing, 'entries'>, papers: readonly Paper[], now: CarNow, about: About, at: Date): Before[] {
  const found = entries.filter(isMain);
  const ids = new Set(found.map(({ id }) => id));
  const theirs = new Set(now.entries.filter(({ id }) => ids.has(id)).flatMap(papersIn));
  const near = new Set(now.entries.filter((entry) => isMain(entry) && found.some((one) => isSameDay(one, entry) || isSameSum(one, entry) || isSameStand(one, entry))).flatMap(papersIn));
  const first = now.papers.filter((paper) => (theirs.has(paper.id) || near.has(paper.id)) && !papers.includes(paper)).map((paper) => stackOf(paper, now.papers)[0]!);
  return [...new Set(first)].map((paper) => stackOf(paper, now.papers)).flatMap((stack) => {
    const before = beforeIn(stack, entriesWith(stack, now), now, about, at);
    const isIt = stack.some(({ id }) => theirs.has(id)) || [...before.entries.keys()].some((said) => found.some((entry) => isSameDay(entry, said) && isSameSum(entry, said)));
    return isIt ? before : [];
  });
}

const isSameDay = (one: Entry, other: Entry): boolean => happenedOn(one) === happenedOn(other);
const isSameSum = (one: Entry, other: Entry): boolean => 'cost' in one && 'cost' in other && !!one.cost && isSame(one.cost, other.cost);
const isSameStand = (one: Entry, other: Entry): boolean => 'odometer' in one && 'odometer' in other && Math.abs((one.odometer ?? NaN) - (other.odometer ?? NaN)) <= 2;

/** What the papers of these entries have said about them, by their ids. */
export function saidAbout(entries: readonly Entry[], now: CarNow, about: About): Map<string, Entry> {
  const said = othersBehind({ entries: [...entries] }, [], now, about, new Date()).flatMap((before) => [...before.entries]);
  return new Map([...Map.groupBy(said, ([, there]) => there?.id ?? '')].map(([id, those]) => [id, together(those.map(([entry]) => entry))]));
}

/** What several papers have said about one entry. */
function together(those: readonly Entry[]): Entry {
  const jobs = [...new Set(only(those, 'work').flatMap((work) => work.jobs))];
  return { ...Object.assign({}, ...those), ...(jobs.length > 0 && { jobs }) } as Entry;
}

/**
 * What is only there again isn't news, what its owner didn't want stays away, and what they have changed gets no double.
 * `anew` are those of `old` that have something in their place now. With `isWanted`, its owner puts it into the log
 * themselves, even if they have deleted it once.
 */
function onlyNews(filing: Filing, before: readonly Before[], old: readonly Entry[], now: CarNow, isWanted = false): { news: Filing; anew: Entry[] } {
  const known = new Set(now.entries.map(({ id }) => id));
  const became = before.flatMap(({ entries }) => [...entries].map(([said, there]) => ({ said, there })));
  const ids = new Set(filing.entries.map(({ id }) => id));
  const again = matched(filing.entries.filter((entry) => isMain(entry) && !known.has(entry.id)), became.flatMap(({ said, there }) => (there && ids.has(there.id) ? [] : said)), isVisit(filing.outcomes) && became.length === 1);
  const its = new Map(filing.entries.map((entry) => {
    const one = became.find(({ said, there }) => (known.has(entry.id) ? there?.id === entry.id : said === again.get(entry)));
    return [entry, one?.there ? { there: one.there, said: together(became.flatMap(({ said, there }) => (there?.id === one.there!.id ? said : []))) } : one];
  }));

  const isList = filing.outcomes.some(({ is }) => is === 'list');
  const left = new Map(filing.entries.map((entry): [string, Entry | null] => {
    const one = its.get(entry);
    if (entry.kind === 'to-do') return [entry.id, before.some((those) => isOldReminder(entry, those, old)) ? null : entry];
    const isNew = !one || (one.there ? old.includes(one.there) : isWanted && isMain(entry));
    const next = isNew ? entry : caughtUp(one, entry);
    const last = isList && now.entries.find(({ id }) => id === entry.id);
    return [entry.id, next && last && !saysMore(next, last) ? null : next];
  }));
  const works = only([...left.values(), ...now.entries.filter((entry) => !old.includes(entry) && !left.get(entry.id))].filter((entry) => entry !== null), 'work');
  for (const [id, entry] of left) if (entry?.kind === 'to-do' && isInVain(entry, works)) left.set(id, null);

  const isListed = (entry: Entry) => !known.has(entry.id) && !!its.get(entry);
  const facts = (entry: Entry) => ({ ...entry, id: '', at: '', papers: [], auto: {} });
  const outcomes = filing.outcomes.flatMap((outcome): Outcome[] => {
    if (outcome.is === 'list') {
      const lines = filing.entries.filter(isListed);
      return [{ ...outcome, added: outcome.added - lines.length, known: outcome.known + lines.filter((entry) => its.get(entry)!.there).length }];
    }
    if (outcome.is !== 'filed') return [outcome];
    const entry = left.get(outcome.entry.id);
    if (!entry) return [];
    const isThere = outcome.known || known.has(entry.id) || old.some((one) => isSame(facts(one), facts(entry)));
    return [{ ...outcome, entry, known: isThere, reminders: outcome.reminders.filter(({ id }) => left.get(id)).filter((todo) => !old.some((one) => isSameReminder(one, todo))) }];
  });
  const anew = [...its.values()].flatMap((one) => (one?.there && old.includes(one.there) ? one.there : []));
  return { news: { ...filing, entries: [...left.values()].filter((entry) => entry !== null), outcomes }, anew };
}

/** Work that its owner has taken out ticks nothing off either. */
const isInVain = ({ done, job, buy }: Todo, works: readonly Work[]): boolean => !!done && !!job && !buy && !works.some((work) => work.on === done && isDoneWith(job, work));

/** One that these papers were worth before. Its owner has ticked, changed or deleted it since, unless it is one of `old`. */
function isOldReminder(todo: Todo, { advice, own }: Before, old: readonly Entry[]): boolean {
  return own.some(({ id }) => id === todo.id) || (advice.some((one) => isSameReminder(todo, one)) && !old.some((one) => isSameReminder(one, todo)));
}

/** What the paper adds to an entry whose owner has had a hand in it. What it said before and isn't there any more has been taken out. `null` if there is nothing to add. */
export function caughtUp({ said, there }: { said: Entry; there: Entry | null }, entry: Entry): Entry | null {
  if (!there || (there.kind !== 'work' && there.kind !== 'fuel')) return null;
  const { auto, ...facts } = entry as Work;
  const isGone = (field: string) => said[field as keyof Entry] !== undefined && there[field as keyof Entry] === undefined;
  const news: Partial<Work> = Object.fromEntries(Object.entries(facts).filter(([field]) => !isGone(field)));
  if (said.kind === 'work') news.jobs = facts.jobs.filter((job) => !said.jobs.includes(job));
  return filledUp(there as Work, news, papersIn(entry), auto?.unsure?.filter((field) => !isGone(field)));
}

export const isMain = ({ kind }: Entry): boolean => kind !== 'to-do';
/** Whether that is all about one visit. */
const isVisit = (about: readonly { is: string }[]): boolean => about.length === 1 && about[0]!.is !== 'list';

/** Each of these with the one of the others that has the most in common with it. If the papers of both are about one visit, that is the same one, however much of it was changed. */
function matched(those: readonly Entry[], others: readonly Entry[], areOne: boolean): Map<Entry, Entry> {
  const isOnly = areOne && those.length === 1 && others.filter(isMain).length === 1;
  const pairs = those.flatMap((one) => others.flatMap((other) => {
    const like = isOnly && one.kind === other.kind ? 1 : likenessOf(one, other);
    return like > 0.5 ? { one, other, like } : [];
  }));
  const found = new Map<Entry, Entry>();
  const taken = new Set<Entry>();
  for (const { one, other } of pairs.sort((a, b) => b.like - a.like)) {
    if (found.has(one) || taken.has(other)) continue;
    found.set(one, other);
    taken.add(other);
  }
  return found;
}

/** Fields that tell one entry from the next. The first ones say when it was. */
const WHEN = ['on', 'odometer'];
const TELLING = [...WHEN, 'cost', 'jobs', 'title', 'liters', 'text', 'symptom'];

/** What both of them say, and what of that is the same. */
function inBoth(one: Entry, other: Entry, fields: readonly string[] = TELLING): { both: string[]; same: string[] } {
  const [mine, theirs] = [one, other] as unknown as [Record<string, unknown>, Record<string, unknown>];
  const isSaid = (value: unknown) => value !== undefined && !(Array.isArray(value) && value.length === 0);
  const both = fields.filter((field) => isSaid(mine[field]) && isSaid(theirs[field]));
  return { both, same: both.filter((field) => (Array.isArray(mine[field]) ? mine[field].some((job) => (theirs[field] as unknown[]).includes(job)) : isSame(mine[field], theirs[field]))) };
}

/** How much of what both of them say is the same, from 0 to 1. */
function likenessOf(one: Entry, other: Entry): number {
  if (one.kind !== other.kind) return 0;
  // The same oil change for the same price comes back every few months, and a shop can write two invoices for one day.
  const when = inBoth(one, other, WHEN);
  if (when.both.length > 0 && when.same.length === 0) return 0;
  const { both, same } = inBoth(one, other);
  const isOneVisit = same.length === both.length || (when.same.length > 0 && same.length > when.same.length);
  return isOneVisit ? same.length / Math.max(1, both.length) : 0;
}

/** Below its first line stands who said it and when, which is the same for all from one paper. */
const isSameReminder = (entry: Entry, { job, text }: Pick<Todo, 'text' | 'job'>): boolean => entry.kind === 'to-do' && (job ? entry.job === job : isAlike(firstLine(entry.text), firstLine(text)));

/** Reminders that this work has ticked off, open again. */
export function reopenedBy(gone: readonly Entry[], entries: readonly Entry[]): Todo[] {
  const works = only(gone, 'work');
  return only(entries, 'to-do').filter((todo) => works.some((work) => isTickedBy(todo, work))).map(({ done: _, ...todo }) => changed<Todo>(todo, {}, new Date(0)));
}

/**
 * What is open again once these are gone and the log keeps the others: problems that only they had fixed, and reminders
 * that were ticked off with them.
 */
export function openWithout(gone: readonly Entry[], others: readonly Entry[], now: CarNow): (NoticedEntry | Todo)[] {
  const works = only(gone, 'work');
  const [first] = works.filter(({ fixes = [] }) => fixes.length > 0);
  // As one, or each of two that fixed the same problem would count on the other.
  const problems = first ? noticedAfter(others, { ...first, fixes: works.flatMap(({ fixes = [] }) => fixes) }, null) : [];
  const todos = reopenedBy(works, others);
  // One entry of two about the same visit is no reason to do it again.
  const done = only(others, 'work').flatMap((work) => settledBy(work, work.jobs, { ...now, entries: [...others, ...todos] }));
  return [...problems, ...todos.filter(({ id }) => !done.some((todo) => todo.id === id))];
}

/** So long after it came in, a paper has been filed. */
const SOON = 10 * 60_000;

/** What gets ticked off by a receipt has the day of its work and the moment of one of them. What its owner ticks has its own. */
function isTickedBy({ done, job, buy, at }: Todo, work: Work): boolean {
  if (!done || buy || !job || !isDoneWith(job, work)) return false;
  // The lines of a list have moments from before it came in, and one of those can be when its owner ticked something.
  if (done !== work.on && done === dayOf(new Date(at))) return false;
  const isNear = (id: string) => Math.abs(Date.parse(at) - cameIn({ id })) < SOON;
  return at === work.at || (Date.parse(at) >= cameIn(work) && Date.parse(at) < cameIn(work) + 1000) || (done === work.on && papersIn(work).some(isNear));
}

/** Later than these entries, or a new one could get the id of one that goes at the same time. */
export const laterThan = (old: readonly Entry[]): Date => new Date(Math.max(Date.now(), ...old.map((entry) => cameIn(entry) + 1000)));

/** A paper that the log has already gets a new time if something about it has changed. */
const newer = (before: Paper, after: Paper, { papers }: CarNow, at: Date): Paper =>
  isSame(before, after) ? before : papers.some(({ id }) => id === before.id) ? changed(after, {}, at) : after;

/** What isn't dated is filed last, when the most is known about the car. */
const dayIn = (matter: Matter): string => (matter.is === 'visit' && matter.visit.on?.value) || '9';

function fileMatter(matter: Matter, papers: readonly string[], now: CarNow, at: Date, answers?: Answers): { entries: Entry[]; outcome: Outcome } {
  if (matter.is === 'list') {
    const { entries, added, known, left } = fileListed(matter.listed, papers, now, at);
    return { entries: [...entries, ...tickedBy(entries, now)], outcome: { is: 'list', papers, added, known, left: [...left.map(({ written }) => written ?? { text: '' }), ...matter.left] } };
  }
  const bought = boughtOn(matter.visit, now);
  const result = fileVisit(matter.visit, papers, now, at, answers);
  if ('ask' in result) return { entries: bought, outcome: { is: 'asks', papers, question: result, matter } };
  if ('kept' in result) return { entries: [], outcome: { is: 'kept', papers, matter } };
  const { entry, known, entries } = result;
  const reminders = only(entries, 'to-do').filter((todo) => todo !== entry && !now.entries.some(({ id }) => id === todo.id));
  const others = bought.filter(({ id }) => !entries.some((one) => one.id === id));
  return { entries: [...entries, ...others], outcome: { is: 'filed', papers, entry, known, reminders, matter } };
}

/** Reminders that the lines of a list take care of, by the first of several. */
function tickedBy(entries: readonly Entry[], now: CarNow): Todo[] {
  const ticked = only(entries, 'work').sort((a, b) => a.on.localeCompare(b.on)).flatMap((work) => {
    const before = now.entries.find((one): one is Work => one.id === work.id);
    return settledBy(work, work.jobs.filter((job) => !before?.jobs.includes(job)), now);
  });
  return [...Map.groupBy(ticked, ({ id }) => id).values()].map(([first]) => first!);
}

/** The same car with more in its log. */
export function nowWith({ car, entries, papers }: CarNow, more: readonly (Entry | Paper)[], { units, today }: About): CarNow {
  return carNow(car, merge([...entries, ...papers], [...more]), units, today);
}

const nowWithout = ({ car, entries, papers }: CarNow, gone: readonly Entry[], { units, today }: About): CarNow =>
  carNow(car, [...entries.filter((entry) => !gone.includes(entry)), ...papers], units, today);

/** Ids of the papers that something stands on. A spreadsheet has no pages. */
const behind = (matter: Matter, papers: readonly Paper[]): string[] =>
  papers.filter((paper) => matter.is === 'list' || matter.visit.pages.length === 0 || beginsOn(paper, matter, papers) !== null).map(({ id }) => id);

/** Each of these places once, in the order in which they come on the paper. */
export const allPlaces = (...places: readonly (readonly number[])[]): number[] => [...new Set(places.flat())].sort((a, b) => a - b);

const isOnPageOf = (place: number) => (other: number): boolean => Math.floor(other) === Math.floor(place);

/** Where a visit is on a paper, in the way that `open` says it: each page that it is on there, and after the point how many others come before it on that page. */
function placesOn(paper: Paper, matter: Matter, papers: readonly Paper[]): number[] {
  if (matter.is !== 'visit') return [];
  const before = papers.slice(0, papers.indexOf(paper)).reduce((sum, { pages = 1 }) => sum + pages, 0);
  const { visit, nth = [] } = matter;
  // From tenths, so that it is the very same number each time.
  const places = visit.pages.map((page, index) => ((page - before) * 10 + Math.min(nth[index] ?? 0, 9)) / 10);
  return allPlaces(places.filter((place) => place >= 0 && place < (paper.pages ?? 1)));
}

export const beginsOn = (paper: Paper, matter: Matter, papers: readonly Paper[]): number | null => placesOn(paper, matter, papers)[0] ?? null;

/** Where the paper says that it waits. */
function waitsAt(paper: Paper, matter: Matter, papers: readonly Paper[]): number | null {
  const places = placesOn(paper, matter, papers);
  return paper.open?.find((place) => places.includes(place)) ?? null;
}

/** The paper with what still has to be done about it. `isAll` is false if there is more on it than these outcomes are about. */
function marked(paper: Paper, papers: readonly Paper[], outcomes: readonly Outcome[], isAll: boolean): Paper {
  const its = outcomes.filter((outcome) => outcome.papers.includes(paper.id));
  const done = its.flatMap((outcome) => ('matter' in outcome ? placesOn(paper, outcome.matter, papers) : []));
  // What was put aside stays so.
  const others = isAll || paper.kept ? [] : (paper.open ?? []).filter((place) => !done.includes(place));
  const asked = its.flatMap((outcome) => (outcome.is === 'asks' ? (beginsOn(paper, outcome.matter, papers) ?? []) : []));
  // If it is all about one thing, that waits until an entry names the paper.
  const open = isAll && outcomes.length === 1 ? [] : allPlaces(others, asked);
  const isDone = open.length === 0 && (its.length > 0 ? its.every((outcome) => outcome.is === 'kept' || (outcome.is === 'list' && outcome.added === 0 && outcome.known > 0)) : !!paper.kept);
  const { open: _, kept: __, with: ___, ...rest } = paper;
  return { ...rest, ...(open.length > 0 && { open }), ...(isDone && { kept: true }), ...(paper !== papers[0] && { with: papers[0]!.id }) };
}

/** Something on a paper that waits for its owner. */
export interface Waiting {
  matter: Matter;
  papers: Paper[];
  /** `null` if everything is clear by now. */
  question: Question | null;
  /** The entry of the log that it belongs to, if there is one by now. */
  fits: Entry | null;
  /** Something else on the same page waits too. */
  sharesPage: boolean;
  /** What else on these papers waits. */
  others?: readonly Matter[] | undefined;
}

/** The entry of the log that something belongs to, if it is in there already. */
const fitIn = (outcome: Outcome): Entry | null => (outcome.is === 'filed' && outcome.known ? outcome.entry : null);

/** What waits on a paper from `now.waiting`. It is made out anew, because the log may know more by now. */
export function waitingOn(paper: Paper, now: CarNow, about: About, at: Date): Waiting[] {
  const papers = stackOf(paper, now.papers);
  const all = meantOn(paper, papers, now, about).map((matter) => {
    const { outcome } = fileMatter(matter, behind(matter, papers), now, at);
    // An offer can have become too old to ask about while it waited, but its owner can still say it.
    return { matter, papers, question: outcome.is === 'asks' ? outcome.question : outcome.is === 'kept' ? { ask: 'done' as const } : null, fits: fitIn(outcome), isKept: outcome.is === 'kept' };
  });
  const waits = all.filter((waiting) => !isFiled(waiting, now));
  // Whoever is asked about something else on a paper that doesn't say what waits has no need to hear of an old offer on it.
  const asks = paper.open || waits.every(({ isKept }) => isKept) ? waits : waits.filter(({ isKept }) => !isKept);
  const placeOf = (matter: Matter) => waitsAt(paper, matter, papers) ?? beginsOn(paper, matter, papers);
  // If all of it is in the log by now, one answer is enough for everything.
  return (waits.length > 0 ? asks : all).map(({ isKept: _, ...waiting }) => {
    const others = asks.flatMap(({ matter }) => (matter === waiting.matter ? [] : matter));
    const place = placeOf(waiting.matter);
    return { ...waiting, sharesPage: place !== null && others.some((other) => isOnPageOf(place)(placeOf(other) ?? -1)), others };
  });
}

/** What a paper means with `open`, or everything on it that is for this car. */
function meantOn(paper: Paper, papers: readonly Paper[], now: CarNow, about: About): Matter[] {
  const matters = mattersIn(papers.map(readIn), about, [now]);
  const places = new Map(matters.map((matter) => [matter, placesOn(paper, matter, papers)]));
  const at = (isIt: (place: number) => boolean) => matters.filter((matter) => places.get(matter)!.some(isIt));
  const said = paper.open?.flatMap((place) => {
    const [exact, near] = [at((other) => other === place), at(isOnPageOf(place))];
    // A newer reader can find other receipts on the page than the one that waited there.
    return exact.length > 0 ? exact : near;
  });
  // Without `open`, a file can still have been about several cars. Each has a copy of its own.
  const meant = new Set(said ?? meantFor(matters, now));
  return meant.size > 0 ? matters.filter((matter) => meant.has(matter)) : matters;
}

/** `open` of a paper, also if it doesn't say so itself. One that Claude has added doesn't. */
export function openOn(paper: Paper, now: CarNow, about: About, at: Date): readonly number[] {
  if (paper.kept || (!paper.open && now.entries.some((entry) => papersIn(entry).includes(paper.id)))) return [];
  return paper.open ?? allPlaces(waitingOn(paper, now, about, at).map(({ matter, papers }) => beginsOn(paper, matter, papers) ?? 0));
}

/** Where a page waits if everything on it is to wait again that has no entry. */
export function openAgain(page: number, paper: Paper, now: CarNow, about: About, at: Date): number[] {
  const papers = stackOf(paper, now.papers);
  const places = mattersIn(papers.map(readIn), about, [now]).flatMap((matter) => {
    const place = beginsOn(paper, matter, papers);
    if (place === null || !isOnPageOf(page)(place)) return [];
    const fits = fitIn(fileMatter(matter, behind(matter, papers), now, at).outcome);
    return isFiled({ matter, papers, fits }, now) ? [] : place;
  });
  return places.length > 0 ? places : [page];
}

/** What is known about an entry, maybe before there is one. */
export type Facts = Pick<Entry, 'kind'> & Partial<Pick<Work, 'on' | 'odometer' | 'shop' | 'cost' | 'jobs'> & Pick<Todo, 'text' | 'job'>>;

/** Which of the receipts at these places on a paper an entry is about. */
export function placeFor(facts: Facts, places: readonly [number, ...number[]], paper: Paper, now: CarNow, about: About, at: Date): number {
  if (places.length === 1) return places[0];
  const papers = stackOf(paper, now.papers);
  const matters = mattersIn(papers.map(readIn), about, [now]);
  const said = places.map((place) => {
    const matter = matters.find((one) => placesOn(paper, one, papers).includes(place));
    return { place, much: matter ? saidBy(facts, matter, now, at) : 0 };
  });
  return said.reduce((best, one) => (one.much > best.much ? one : best)).place;
}

/** How much an entry says of what stands on a receipt. Whatever is different counts against it. */
export function saidBy({ kind, text = '', job, ...facts }: Facts, matter: Matter, now: CarNow, at: Date): number {
  if (matter.is === 'list') return 0;
  const { visit } = matter;
  if (kind === 'to-do') {
    const planned = fileVisit(visit, [], now, at, { done: false });
    const reminders = 'entries' in planned ? only(planned.entries, 'to-do') : [];
    return Math.max(0, ...reminders.map((todo) => (isAlike(text, todo.text) ? 2 : job && todo.job === job ? 1 : 0)));
  }
  if ((kind === 'work' || kind === 'fuel') && visit.is !== 'other' && (visit.is === 'fuel') !== (kind === 'fuel')) return -Infinity;
  const agree = <T>(said: Pick<Said<T>, 'value' | 'sure'> | undefined, known: T | undefined, isIt: (one: T, other: T) => boolean = isSame) =>
    !said?.sure || known === undefined ? 0 : isIt(said.value, known) ? 1 : -1;
  const did = visit.jobs.flatMap(({ value, sure }) => (sure ? value : []));
  const didThat = did.length > 0 ? { value: did, sure: true } : undefined;
  return (
    agree(visit.on, facts.on) + agree(visit.odometer, facts.odometer) + agree(visit.cost, facts.cost) + agree(visit.shop, facts.shop, isAlike) +
    agree<readonly string[]>(didThat, facts.jobs, (jobs, known) => jobs.some((one) => known.includes(one)))
  );
}

/** Whether the entry that it belongs to has all its papers. */
const isFiled = ({ matter, papers, fits }: Pick<Waiting, 'matter' | 'papers' | 'fits'>, { entries }: CarNow): boolean =>
  entries.some((entry) => entry.id === fits?.id && behind(matter, papers).every((id) => papersIn(entry).includes(id)));

/** Files what the log has the answer to by now, such as the estimate for work that has been done since. */
export function fileSettled(papers: readonly Paper[], now: CarNow, about: About, at: Date): Filing[] {
  const filings: Filing[] = [];
  let state = now;
  const next = (id: string) => {
    const paper = state.waiting.find((one) => one.id === id);
    return paper && waitingOn(paper, state, about, at).find(({ fits }) => fits);
  };
  for (const { id } of papers) {
    for (let waiting = next(id); waiting; waiting = next(id)) {
      const filing = fileAnswered(waiting, {}, state, at, about);
      // Nothing was found on the page that waits, and the rest of the paper is in the log already.
      if (filing.papers.length === 0 && isFiled(waiting, state)) break;
      filings.push(filing);
      state = nowWith(state, [...filing.entries, ...filing.papers], about);
    }
  }
  return filings;
}

/** What is still open after these answers. Whoever asks has to keep them until nothing is, because a paper can't. */
export function stillAsks({ matter, papers }: Waiting, answers: Answers, now: CarNow, at: Date): Question | null {
  const { outcome } = fileMatter(matter, behind(matter, papers), now, at, answers);
  return outcome.is === 'asks' ? outcome.question : null;
}

/** Files what waited, now that its owner has said more about it. With `about`, what they have taken out of its entry before stays out. */
export function fileAnswered(waiting: Waiting, answers: Answers, now: CarNow, at: Date, about?: About): Filing {
  const { matter } = waiting;
  const there = new Map(now.papers.map((paper) => [paper.id, paper]));
  const papers = waiting.papers.map((paper) => there.get(paper.id) ?? paper);
  // Something else on them may have had its answer since, or come in. Only one that says what waits can tell.
  const isAsAsked = papers.every(({ at: last, open }, index) => last === waiting.papers[index]!.at || !(open ?? waiting.papers[index]!.open));
  const its = behind(matter, papers).filter((id) => there.has(id));
  // They were deleted while the question was open.
  if (its.length === 0) return { entries: [], papers: [], unfiled: [], outcomes: [] };
  const { entries, outcome } = withAnswers(matter, its, now, at, answers);
  const filing: Filing = {
    entries,
    papers: outcome.is === 'asks' ? [] : withoutOpen({ ...waiting, papers, ...(!isAsAsked && { others: undefined }) }, at).filter(({ id }) => there.has(id)),
    unfiled: papers.filter(({ id }) => there.has(id)),
    outcomes: [outcome],
  };
  // If they say now what was done, that counts more than what they took out before.
  if (!about || answers.jobs) return filing;
  return onlyNews(filing, othersBehind(filing, papers, now, about, at), [], now, matter.is === 'visit').news;
}

/** What its owner has said about it must outlast the next photo. */
function withAnswers(matter: Matter, papers: readonly string[], now: CarNow, at: Date, answers: Answers): ReturnType<typeof fileMatter> {
  const { entries, outcome } = fileMatter(matter, papers, now, at, answers);
  if (Object.values(answers).every((answer) => answer === undefined)) return { entries, outcome };
  return { entries: entries.map((entry) => (now.entries.some(({ id }) => id === entry.id) ? entry : touched(entry))), outcome };
}

function touched(entry: Entry): Entry {
  if (!('auto' in entry) || !entry.auto) return entry;
  const { auto: { unsure = [] }, ...rest } = entry;
  return unsure.length > 0 ? { ...rest, auto: { unsure, touched: true } } : rest;
}

/** The papers of something that doesn't wait any more, as far as that changes them. With `isWholePage`, nothing on its page does. */
export function withoutOpen({ matter, papers, others }: Waiting, at: Date, isWholePage = false): Paper[] {
  return papers.flatMap((paper) => {
    const { open = [], ...rest } = paper;
    const its = placesOn(paper, matter, papers);
    const placeOf = (one: Matter) => waitsAt(paper, one, papers) ?? beginsOn(paper, one, papers);
    // Another page of the same invoice can have something of its own that waits.
    const isElsewhere = (place: number) => ![matter, ...(others ?? [])].some((one) => placesOn(paper, one, papers).some(isOnPageOf(place)));
    const still = others ? allPlaces(others.flatMap((one) => placeOf(one) ?? []), open.filter(isElsewhere)) : open.filter((place) => !its.includes(place));
    const left = isWholePage ? still.filter((place) => !isOnPageOf(placeOf(matter) ?? -1)(place)) : still;
    return isSame(left, open) ? [] : changed<Paper>(rest, left.length > 0 ? { open: left } : {}, at);
  });
}

/** What Glovebox made from these papers alone and nobody has had a hand in since. It can be made anew when another page comes in. */
export function madeFrom(papers: readonly Pick<Paper, 'id'>[], entries: readonly Entry[]): Entry[] {
  const ids = papers.map(({ id }) => id);
  return entries.filter((entry) => 'auto' in entry && entry.auto && !entry.auto.touched && isAsMade(entry) && papersIn(entry).length > 0 && papersIn(entry).every((id) => ids.includes(id)));
}

/** Whether nothing about it has changed since. An id has the second in which it was made. */
export const isAsMade = (entry: Entry): boolean => Date.parse(entry.at) < cameIn(entry) + 1000;
