import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { addDays, daysBetween } from '../src/core/days.ts';
import { isAsMade, type Waiting } from '../src/core/papers/file-paper.ts';
import type { Answers } from '../src/core/papers/filing.ts';
import { stackOf } from '../src/core/papers/stack.ts';
import { changed, freeMoment, newEntry, newPaper, papersIn, parseRecord, type CarRecord, type Entry, type GloveboxRecord, type Paper, type Todo, type Work } from '../src/core/records.ts';
import { isSame } from '../src/core/versions.ts';
import { civic, miles, torrent } from './log.ts';
import { inTwo, openBox, openPaper, pdf, photo, receipt, SHOPS, sumOf, type Box, type Told } from './papers-help.ts';

/**
 * Papers come in, their owner answers, corrects, deletes and takes back, and Claude writes along, all in any order. After
 * every step each file has to be somewhere, and what somebody has said has to be there still. A few stories are enough
 * for every day. After changes to the filing, let more of them happen: STORIES=0-300 node --test test/filing-orders.test.ts
 */
const [from = 0, to = from + 1] = (process.env.STORIES ?? '2-8').split('-').map(Number);
for (let seed = from; seed < to; seed += 1) test(`nothing gets lost, doubled or changed in story ${seed}`, (t) => happen(t, seed));

/** The same numbers for the same seed. */
function dice(seed: number) {
  let state = (seed * 2654435761) | 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (count: number) => Math.floor(next() * count);
  const some = <T>(all: readonly T[], count: number): T[] => {
    const left = [...all];
    return Array.from({ length: Math.min(count, left.length) }, () => left.splice(upTo(left.length), 1)[0]!);
  };
  return { next, upTo, some, between: (low: number, high: number) => low + upTo(high - low + 1), chance: (share: number) => next() < share, pick: <T>(all: readonly T[]): T => all[upTo(all.length)]! };
}
type Dice = ReturnType<typeof dice>;

const LINES = [
  ['Conventional oil & filter change', 'oil'], ['Replace front brake pads', 'front-pads'], ['Replace rear brake pads', 'rear-pads'], ['Replace battery', 'battery'], ['Coolant flush', 'coolant'],
  ['Replace cabin air filter', 'cabin-filter'], ['Rotate tires', 'tire-rotation'], ['Four wheel alignment', 'alignment'], ['Repair door handle', null], ['Replace thermostat', null],
] as const;

interface Visit {
  name: string;
  car: CarRecord;
  told: Told & { shop: keyof typeof SHOPS; miles: number };
  sum: number;
  jobs: Work['jobs'];
}

/** No two visits have the same day or a similar sum, so an entry tells which one it is about. */
function yearOf(roll: Dice, cars: readonly CarRecord[]): Visit[] {
  let on = addDays('2026-01-06', roll.upTo(20));
  const often = roll.pick(['dusty', 'lopez', 'rim', 'earl'] as const);
  return Array.from({ length: roll.between(5, 8) }, (_, index): Visit => {
    const car = roll.pick(cars);
    const lines = roll.some(LINES, roll.pick([1, 1, 2, 3]));
    const told = {
      shop: roll.chance(0.6) ? often : roll.pick(['dusty', 'lopez', 'rim', 'earl'] as const), on, number: String(24_417 + 61 * index + roll.upTo(60)),
      lines: lines.map(([what], line) => [what, line === 0 ? 60 * (index + 1) + roll.upTo(2000) / 100 : roll.between(400, 1500) / 100] as const),
      ...(roll.chance(0.75) && { car: car.name }), miles: (car === torrent ? 148_000 : 1200) + 33 * daysBetween('2026-01-01', on), ...(roll.chance(0.3) && { advice: 'Recommend new wiper blades soon' }),
    };
    on = addDays(on, roll.between(8, 40));
    return { name: `V${index + 1}`, car, told, sum: sumOf(told), jobs: lines.flatMap(([, job]): Work['jobs'] => (job ? [job] : [])) };
  });
}

type Kind = 'photo' | 'blurred' | 'page' | 'pdf' | 'scan' | 'list' | 'history';
const KINDS: readonly Kind[] = ['photo', 'photo', 'photo', 'blurred', 'page', 'page', 'pdf', 'pdf', 'scan', 'list', 'history'];

interface Doc {
  name: string;
  kind: Kind;
  visits: Visit[];
  file: File;
  /** It was with the other car, so nobody can say where it goes if it comes in once more. */
  isMoved?: boolean;
}

/** What somebody has said about an entry. All that they saw there counts from then on. */
interface Mark {
  visit: string | undefined;
  fields: Record<string, unknown>;
  cleared: string[];
  without: string[];
  /** The papers that had said it. */
  from: string[];
  isByHand: boolean;
}

/** What has to be true, whatever Glovebox makes of it. */
interface Truth {
  /** Files that nobody wants any more. */
  out: Set<string>;
  /** Written by hand, by `mark`. That is a field which only this test knows. */
  marks: Map<string, Mark>;
  /** Visits that their owner has deleted: 'V3 2008-pontiac-torrent' */
  gone: Set<string>;
  /** Visits that they have written down once more. */
  twice: Set<string>;
  /** Questions that have their answer: '7.jpg V3' */
  answered: Set<string>;
}

interface Story {
  box: Box;
  cars: readonly CarRecord[];
  visits: readonly Visit[];
  docs: Doc[];
  truth: Truth;
  /** Everything before the step that the message is about, and what others have saved since. */
  way: { what: string; records: Map<string, GloveboxRecord>; truth: Truth; since: Set<string> } | null;
  count: number;
}

const recordsIn = (box: Box) => new Map(box.all().map((record) => [record.id, record]));
/** The files that are in the log or in the inbox. */
const filesIn = async (box: Box) => [...(await box.left()), ...box.papers().map(({ name }) => name)];
const isList = ({ kind }: Doc) => kind === 'list' || kind === 'history';
const markOf = (entry: Entry) => (entry as { mark?: string }).mark;
const newMark = (story: Story) => `m${(story.count += 1)}`;
const otherCar = ({ cars }: Story, id: string) => cars.find((car) => car.id !== id);
const docOf = ({ docs }: Story, { name }: Paper) => docs.find((doc) => doc.name === name)!;
const papersOf = ({ box }: Story, entry: Entry) => box.papers().filter(({ id }) => papersIn(entry).includes(id));

/** The visit that an entry is about. */
function visitOf(story: Story, work: Work): Visit | undefined {
  const mark = markOf(work);
  if (mark) return story.visits.find(({ name }) => name === story.truth.marks.get(mark)?.visit);
  const its = papersOf(story, work).map((paper) => docOf(story, paper).visits);
  const all = story.visits.filter((visit) => its.length > 0 && its.every((visits) => visits.includes(visit)));
  return all.length === 1 ? all[0] : (all.find(({ sum }) => sum === work.cost?.amount) ?? all.find(({ told }) => told.on === work.on));
}

function waitsFor(story: Story, { papers, matter }: Waiting): Visit | undefined {
  const all = story.visits.filter((visit) => papers.every((paper) => docOf(story, paper).visits.includes(visit)));
  if (all.length === 1 || matter.is === 'list') return all[0];
  return all.find(({ sum }) => matter.visit.cost?.value.amount === sum) ?? all.find(({ told }) => matter.visit.on?.value === told.on);
}

const FORM = ['on', 'odometer', 'jobs', 'title', 'cost', 'shop', 'doneBy', 'text', 'done', 'job'];
const fieldsOf = (entry: Entry): Record<string, unknown> => Object.fromEntries(Object.entries(entry).filter(([field, value]) => FORM.includes(field) && value !== undefined));

/** From now on, the entry has to stay as whoever saved it saw it. */
function remember(story: Story, mark: string, visit: Visit | undefined, before: Entry | undefined): void {
  const after = story.box.all().find((record): record is Entry => record.kind !== 'car' && record.kind !== 'paper' && markOf(record as Entry) === mark)!;
  const known = story.truth.marks.get(mark);
  const [was, is] = [before ? fieldsOf(before) : {}, fieldsOf(after)];
  const isByHand = known?.isByHand ?? !before;
  const kinds = before ? papersOf(story, before).map((paper) => docOf(story, paper).kind) : [];
  // Once something is cleared, only its papers can tell that it was there. A spreadsheet can't be read once more.
  const canTell = !kinds.includes('list') && (!isByHand || kinds.some((kind) => kind === 'photo' || kind === 'pdf' || kind === 'scan'));
  const cleared = [...(known?.cleared ?? []), ...(canTell ? Object.keys(was) : [])].filter((field) => !(field in is));
  const jobs = (is.jobs ?? []) as string[];
  const without = [...(known?.without ?? []), ...(canTell ? ((was.jobs ?? []) as string[]) : [])].filter((job) => !jobs.includes(job));
  story.truth.marks.set(mark, { visit: known?.visit ?? visit?.name, fields: is, cleared, without, isByHand, from: [...(known?.from ?? []), ...(before ? papersOf(story, before).map(({ name }) => name!) : [])] });
}

function fileOf(story: Story, roll: Dice, others: readonly Doc[]): Doc | null {
  const { visits } = story;
  const known = visits.filter((visit) => [...story.docs, ...others].some((doc) => doc.visits.includes(visit)));
  const visit = known.length > 0 && roll.chance(0.55) ? roll.pick(known) : roll.pick(visits);
  const { told } = visit;
  const kind = roll.pick(KINDS);
  const number = (story.count += 1);
  // Not even two photos of one receipt are the same file.
  const once = (text: string) => text + ' '.repeat(number);
  const doc = (file: File, its = [visit]): Doc => ({ name: file.name, kind, visits: its, file });
  const isLong = told.lines.length > 1;
  const byDay = (its: readonly Visit[]) => its.toSorted((a, b) => b.told.on.localeCompare(a.told.on));
  switch (kind) {
    case 'photo': return doc(photo(`${number}.jpg`, once(receipt(told)), roll.pick([0.97, 0.93, 0.9])));
    case 'blurred': return doc(photo(`${number}.jpg`, once(receipt(told).replace(/[oeans]/g, (letter) => (roll.chance(0.05) ? { o: '0', e: 'c', a: 'o', n: 'm', s: '5' }[letter]! : letter))), roll.pick([0.8, 0.7, 0.62])));
    case 'page': return isLong ? doc(photo(`${number}.jpg`, once(roll.pick(inTwo(told))))) : null;
    case 'pdf': return doc(pdf(`${number}.pdf`, ...(isLong && roll.chance(0.4) ? inTwo(told) : [receipt(told)]).map(once)));
    case 'scan': {
      const its = roll.some(visits, roll.between(2, 3));
      return doc(pdf(`${number}.pdf`, ...its.map((one) => once(receipt(one.told)))), its);
    }
    case 'list': {
      const its = byDay(roll.some(visits.filter(({ car }) => car === visit.car), roll.between(2, 6)));
      // The same rows would be the same file.
      if (its.length < 2 || [...story.docs, ...others].some((one) => one.kind === 'list' && isSame(one.visits, its))) return null;
      const rows = its.map((one) => [one.told.on, one.car.name, one.told.miles, one.told.lines.map(([what]) => what).join(' and '), one.sum.toFixed(2)].join(','));
      return doc(new File([['Date,Car,Odometer,Service,Cost', ...rows, ''].join('\n')], `${number}.csv`), its);
    }
    case 'history': {
      const its = byDay(visits.filter((one) => one.car === visit.car && one.told.shop === told.shop));
      if (its.length < 3) return null;
      const row = (...cells: readonly string[]) => cells.map((cell, index) => cell.padEnd([14, 12, 12, 34, 0][index]!)).join('');
      const rows = its.map((one) => row(one.told.on.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1'), one.told.miles.toLocaleString('en-US'), one.told.number!, one.told.lines[0]![0], one.sum.toFixed(2)));
      return doc(pdf(`${number}.pdf`, once([`${SHOPS[told.shop][0]}   ${SHOPS[told.shop][2]}`, 'SERVICE HISTORY REPORT', visit.car.name, '', row('Date', 'Mileage', 'Invoice', 'Service', 'Amount'), ...rows].join('\n'))), its);
    }
  }
}

/** Does something, and gives back what it was in words. `null` if it can't happen now. */
type Step = (story: Story, roll: Dice) => Promise<string | null>;

const bring: Step = async (story, roll) => {
  const files: Doc[] = [];
  const asked = story.box.intake.state().stuck.flatMap(({ names }) => names);
  const isClear = (doc: Doc) => !story.truth.out.has(doc.name) && !doc.isMoved && !asked.includes(doc.name) && !files.includes(doc) && (doc.visits.length < 2 || doc.visits.every(({ told }) => told.car));
  for (let count = roll.pick([1, 1, 1, 2, 3]); count > 0; count -= 1) {
    const again = roll.chance(0.1) ? story.docs.filter(isClear) : [];
    const doc = again.length > 0 ? roll.pick(again) : fileOf(story, roll, files);
    if (doc) files.push(doc);
  }
  if (files.length === 0) return null;
  story.docs.push(...files.filter((doc) => !story.docs.includes(doc)));
  await story.box.add(files.map(({ file }) => file), { car: roll.chance(0.2) ? roll.pick(story.cars).id : undefined });
  return `${files.map(({ name, kind, visits }) => `${name} comes in, a ${kind} of ${visits.map((visit) => visit.name).join(' and ')}`).join(', ')}`;
};

/** A better photo of one that is there or that asks. */
const replace: Step = async (story, roll) => {
  const { box, truth } = story;
  const isPhoto = (name: string) => story.docs.some((doc) => doc.name === name && (doc.kind === 'blurred' || doc.kind === 'photo'));
  const alone = box.papers().filter((paper) => isPhoto(paper.name!) && !paper.with && !box.papers().some((one) => one.with === paper.id));
  if (alone.length === 0) return null;
  const old = roll.pick(alone);
  const { visits, isMoved } = docOf(story, old);
  const name = `${(story.count += 1)}.jpg`;
  const file = photo(name, receipt(visits[0]!.told) + ' '.repeat(story.count));
  story.docs.push({ name, kind: 'photo', visits, file, ...(isMoved && { isMoved }) });
  await box.add(file, { insteadOf: old.id });
  truth.out.add(old.name!);
  return `${name} takes the place of ${old.name}`;
};

const answer: Step = async (story, roll) => {
  const { box, cars, truth } = story;
  const stuck = box.intake.state().stuck.filter(({ why }) => why.is === 'car');
  const waiting = cars.flatMap((car) => box.waiting(car));
  if (stuck.length > 0 && (waiting.length === 0 || roll.chance(0.6))) {
    const one = roll.pick(stuck);
    const docs = story.docs.filter(({ name }) => one.names.includes(name));
    if (roll.chance(0.15)) {
      await box.leaveOut(one);
      const left = await filesIn(box);
      for (const { name } of docs) if (!left.includes(name)) truth.out.add(name);
      return `${one.names.join(' and ')} is left out`;
    }
    const right = docs[0]!.visits[0]!.car;
    const car = roll.chance(0.12) ? (otherCar(story, right.id) ?? right) : right;
    if (car !== right) for (const doc of docs) doc.isMoved = true;
    await box.isFor(car, one);
    return `${one.names.join(' and ')} is for ${car.name}`;
  }
  if (waiting.length === 0) return null;
  const one = roll.pick(waiting);
  const visit = waitsFor(story, one);
  const names = one.papers.map(({ name }) => name).join(' and ');
  for (const { name } of one.papers) truth.answered.add(`${name} ${visit?.name}`);
  if (!visit || roll.chance(0.15)) {
    await box.justKeep(one);
    return `${names} is only kept`;
  }
  const work = visit.jobs.length > 0 ? { jobs: visit.jobs as Answers['jobs'] } : { title: visit.told.lines[0]![0] };
  await box.settle(one, one.question?.ask === 'day' ? { on: visit.told.on } : one.question ? work : {});
  return `${names} gets its answer about ${visit.name}`;
};

const edit: Step = async (story, roll) => {
  const works = story.box.entries('work');
  if (works.length === 0) return null;
  const work = roll.pick(works);
  const visit = visitOf(story, work);
  const mark = markOf(work) ?? newMark(story);
  // What has no paper that can be read once more is only known again by its day and its sum.
  const canTell = papersOf(story, work).some((paper) => !isList(docOf(story, paper)));
  const changes = roll.pick<Partial<Record<keyof Work, unknown>>>(canTell ? [
    { text: `Noted ${mark}` }, { on: addDays(work.on, -roll.between(1, 6)) }, { cost: { amount: 1000 + story.count, currency: 'USD' } }, { cost: undefined },
    { jobs: work.jobs.length > 1 ? work.jobs.slice(1) : work.jobs.includes('spark-plugs') ? ['belt-check'] : [...work.jobs, 'spark-plugs'] },
  ] : [{ text: `Noted ${mark}` }]);
  await story.box.edit(work, { ...changes, mark } as unknown as Partial<Work>);
  remember(story, mark, visit, work);
  return `the owner changes ${visit?.name}: ${JSON.stringify(changes, (_, value: unknown) => value ?? null)}`;
};

const write: Step = async (story, roll) => {
  const visit = roll.pick(story.visits);
  if (story.box.entries('work', visit.car).some((work) => visitOf(story, work) === visit)) story.truth.twice.add(visit.name);
  const mark = newMark(story);
  const [title] = visit.told.lines[0]!;
  await story.box.write(visit.car, 'work', { on: visit.told.on, jobs: visit.jobs, ...(visit.jobs.length === 0 && { title }), cost: { amount: visit.sum, currency: 'USD' }, ...(roll.chance(0.4) && { odometer: miles(visit.told.miles) }), doneBy: 'shop', text: `Mine ${mark}`, mark } as never);
  remember(story, mark, visit, undefined);
  return `the owner writes ${visit.name} by hand`;
};

const remove: Step = async (story, roll) => {
  const { box, truth } = story;
  const all = [...box.entries('work'), ...box.entries('to-do')];
  if (all.length === 0) return null;
  const entry = roll.pick(all);
  const visit = entry.kind === 'work' ? visitOf(story, entry) : undefined;
  const papers = papersOf(story, entry);
  await box.remove(entry);
  truth.marks.delete(markOf(entry) ?? '');
  for (const paper of papers) if (!box.papers().some(({ id }) => id === paper.id)) truth.out.add(paper.name!);
  if (visit && !box.entries('work', { id: entry.car } as CarRecord).some((work) => visitOf(story, work) === visit)) {
    truth.gone.add(`${visit.name} ${entry.car}`);
    // Its receipt can be about another visit too, and then this one waits again.
    for (const { name } of story.docs) truth.answered.delete(`${name} ${visit.name}`);
  }
  return `the owner deletes ${visit?.name ?? (entry as Todo).text}`;
};

const tick: Step = async (story, roll) => {
  const open = story.box.entries('to-do').filter(({ done }) => !done);
  if (open.length === 0) return null;
  const todo = roll.pick(open);
  const mark = newMark(story);
  await story.box.tick({ ...todo, mark } as Todo);
  remember(story, mark, undefined, undefined);
  return `the owner ticks “${todo.text}”`;
};

const move: Step = async (story, roll) => {
  const { box } = story;
  if (box.papers().length === 0 || story.cars.length < 2) return null;
  const paper = roll.pick(box.papers());
  const [here, there] = [{ id: paper.car } as CarRecord, otherCar(story, paper.car)!];
  const before = box.papers();
  // An entry that somebody has had a hand in goes along as it is, even if the other car has the visit already.
  for (const work of box.entries('work', here)) if (papersIn(work).length > 0 && (markOf(work) || !isAsMade(work))) story.truth.twice.add(visitOf(story, work)!.name);
  await box.move(paper, there);
  for (const one of before) if (!box.papers().some(({ id }) => id === one.id)) docOf(story, one).isMoved = true;
  return `${paper.name} goes to ${there.name}`;
};

/** They can ask once more. */
function forget({ truth: { answered } }: Story, papers: readonly Paper[]): void {
  for (const key of [...answered]) if (papers.some(({ name }) => key.startsWith(`${name} `))) answered.delete(key);
}

const takeApart: Step = async (story, roll) => {
  const { box } = story;
  const pages = box.papers().filter((paper) => paper.with);
  if (pages.length === 0) return null;
  const paper = roll.pick(pages);
  const stack = stackOf(paper, box.papers());
  await box.takeApart(paper);
  // Each has to say everything itself now.
  forget(story, stack);
  return `${stack.map(({ name }) => name).join(' and ')} are taken apart`;
};

const claudeNotes: Step = async (story, roll) => {
  const works = story.box.entries('work').filter((work) => !markOf(work));
  if (works.length === 0) return null;
  const work = roll.pick(works);
  const visit = visitOf(story, work);
  const mark = newMark(story);
  const { auto: _, ...rest } = work;
  await story.box.others(changed<Work>({ ...rest, by: 'claude', mark } as Work, { text: `From Claude ${mark}` }));
  remember(story, mark, visit, work);
  return `Claude notes something about ${visit?.name}`;
};

const claudeLogs: Step = async (story, roll) => {
  const { box } = story;
  const visit = roll.pick(story.visits);
  if (box.entries('work', visit.car).some((work) => visitOf(story, work) === visit)) return null;
  // Undo can bring back the one that isn't there now.
  story.way?.truth.twice.add(visit.name);
  const mark = newMark(story);
  const file = photo(`${story.count}.jpg`, receipt(visit.told) + ' '.repeat(story.count));
  const { hash, type } = await openPaper(file);
  const at = freeMoment(box.all(), 'work', visit.car.id, freeMoment(box.all(), 'paper', visit.car.id, new Date(Date.now() + 1500)));
  const paper = newPaper(visit.car.id, { by: 'claude', name: file.name, type, hash }, at);
  const work = newEntry('work', visit.car.id, { by: 'claude', on: visit.told.on, jobs: visit.jobs, ...(visit.jobs.length === 0 && { title: visit.told.lines[0]![0] }), cost: { amount: visit.sum, currency: 'USD' }, papers: [paper.id], mark } as never, at);
  story.docs.push({ name: file.name, kind: 'photo', visits: [visit], file });
  await box.act(async () => {
    await box.shelf.keepFile(paper, file);
    await box.shelf.save(paper, work);
  });
  remember(story, mark, visit, undefined);
  return `Claude logs ${visit.name} with ${file.name}`;
};

const wait: Step = async ({ box }) => {
  await box.later(15 * 60_000);
  return 'a quarter of an hour passes';
};

const STEPS: readonly (readonly [often: number, step: Step])[] = [[9, bring], [5, answer], [3, edit], [2, remove], [1.5, write], [1.5, replace], [1.5, move], [1.5, claudeNotes], [1, claudeLogs], [1, tick], [0.7, takeApart], [1, wait]];

/** Takes back what the message is about. */
async function undo(story: Story): Promise<string> {
  const { box, docs } = story;
  const { what, records, truth, since } = story.way!;
  const asked = box.intake.state().stuck.flatMap(({ names }) => names);
  story.way = null;
  await box.undo();
  story.truth = { ...truth, out: new Set([...truth.out, ...story.truth.out].filter((name) => truth.out.has(name) || !box.papers().some((paper) => paper.name === name))) };
  const [now, left] = [recordsIn(box), await filesIn(box)];
  // A list goes with its lines, and a better photo makes room for the one that was there. Anything else has to be somewhere.
  for (const doc of docs) if (!left.includes(doc.name) && (isList(doc) || what.startsWith(`${doc.name} takes the place`))) story.truth.out.add(doc.name);
  for (const paper of box.papers()) {
    // What waits is what somebody wants to have there.
    for (const { name } of docOf(story, paper).visits) story.truth.gone.delete(`${name} ${paper.car}`);
    // With one more photo, what was only kept can get another answer.
    if (!records.has(paper.id)) forget(story, stackOf(paper, box.papers()));
  }

  const plain = (record: GloveboxRecord | undefined) => JSON.stringify(record, (key, value: unknown) => (['at', 'open', 'kept'].includes(key) ? undefined : value));
  const isNew = (record: GloveboxRecord) => !records.has(record.id) && !since.has(record.id);
  // A file that was left out comes in once more, and by now the log can know where it goes.
  const isBack = (record: GloveboxRecord) => what.endsWith('is left out') && papersIn(record as Entry).some((id) => !records.has(id));
  for (const [id, record] of records) if (!since.has(id) && !isBack(now.get(id) ?? record)) assert.deepEqual(plain(now.get(id)), plain(record), 'Undo brings back what was there');
  for (const record of now.values()) {
    // The paper itself waits with its car. And what had asked before can be clear by now.
    if (!isNew(record) || isBack(record) || record.kind === 'car' || record.kind === 'paper') continue;
    const its = papersOf(story, record);
    assert.ok(its.length > 0 && its.every(({ name }) => asked.includes(name!)), `Undo leaves something behind: ${JSON.stringify(record)}`);
  }
  return `Undo: ${what}`;
}

async function happen(t: TestContext, seed: number): Promise<void> {
  const roll = dice(seed);
  const cars = roll.chance(0.85) ? [torrent, civic] : [torrent];
  const todos = cars.flatMap((car) => roll.some(LINES.filter(([, job]) => job), 2).map(([what, job], index) => newEntry('to-do', car.id, { by: 'owner', text: `${what}, says the owner`, job: job! }, new Date(2026, 0, 2, 12, 0, index))));
  const box = await openBox(t, [...cars, ...todos]);
  const story: Story = { box, cars, visits: yearOf(roll, cars), docs: [], way: null, count: 0, truth: { out: new Set(), marks: new Map(), gone: new Set(), twice: new Set(), answered: new Set() } };
  const told: string[] = [];
  try {
    for (let steps = roll.between(10, 25); steps > 0; steps -= 1) {
      const [before, truth, heard] = [recordsIn(box), structuredClone(story.truth), box.heard.length];
      const canUndo = story.way && box.canUndo() && roll.chance(0.2);
      let at = roll.next() * STEPS.reduce((sum, [often]) => sum + often, 0);
      const step = STEPS.find(([often]) => (at -= often) < 0)![1];
      told.push(canUndo ? `Undo: ${story.way!.what}` : step.name);
      const what = canUndo ? await undo(story) : await step(story, roll);
      told.pop();
      if (!what) continue;
      const news = box.heard.slice(heard);
      told.push(`${what} → ${news.map(({ text }) => text).join(' ')}`);
      const left = await filesIn(box);
      // Nobody needs a list of what is there already.
      if (news.some(({ text }) => /\balready\b/.test(text))) for (const doc of story.docs) if (isList(doc) && !left.includes(doc.name)) story.truth.out.add(doc.name);
      if (!canUndo) story.way = wayBack(story, { what, records: before, truth, since: new Set() }, news.map(({ also }) => also));
      await check(story, before, what);
    }
  } catch (error) {
    const visits = story.visits.map(({ name, car, told, sum }) => `${name} at ${car.name}: ${told.on}, ${sum}, ${told.lines.map(([what]) => what).join(', ')}`);
    throw new Error([(error as Error).message, ...visits, ...told].join('\n'), { cause: error });
  }
}

/** What Undo has to bring back after `step`. `also` says of each of its messages whether it was added to the one that was there. */
function wayBack({ box, way, truth }: Story, step: NonNullable<Story['way']>, also: readonly boolean[]): Story['way'] {
  if (also.includes(false)) return step.what.startsWith('Claude') ? null : step;
  if (!way || also.length > 0) return null;
  const [before, now] = [step.records, recordsIn(box)];
  const others = [...new Set([...before.keys(), ...now.keys()])].filter((id) => before.get(id) !== now.get(id));
  // Where both have a hand in one entry, `versions.test.ts` says what is left of it.
  if (others.some((id) => before.get(id) !== way.records.get(id))) return null;
  const marks = new Map([...way.truth.marks, ...[...truth.marks].filter(([mark]) => !step.truth.marks.has(mark))]);
  return { ...way, truth: { ...way.truth, marks }, since: new Set([...way.since, ...others]) };
}

async function check(story: Story, before: Map<string, GloveboxRecord>, what: string): Promise<void> {
  const { box, truth, docs } = story;
  const [all, papers, works] = [box.all(), box.papers(), box.entries('work')];
  const byId = recordsIn(box);
  assert.equal(byId.size, all.length, 'two records share an id');
  for (const record of all) assert.ok(parseRecord(JSON.parse(JSON.stringify(record))), `can’t be read: ${JSON.stringify(record)}`);

  for (const paper of papers) {
    assert.ok(paper.id.startsWith(`${paper.car}/`) && (await box.shelf.file(paper)), `${paper.name} is filed under its car`);
    const first = byId.get(paper.with ?? '') as Paper | undefined;
    // Whoever deletes the first page leaves the others where they are.
    assert.ok(!paper.with || (first ? first.car === paper.car && !first.with : truth.out.size > 0), `the first page of ${paper.name} is there`);
  }
  const entries = all.filter((record): record is Entry => record.kind !== 'car' && record.kind !== 'paper');
  for (const entry of entries) for (const id of papersIn(entry)) assert.equal((byId.get(id) as Paper | undefined)?.car, entry.car, `an entry names a paper that isn’t there: ${JSON.stringify(entry)}`);

  const left = await box.left();
  const asked = box.intake.state().stuck.flatMap(({ names }) => names);
  for (const { name } of docs) {
    const its = papers.filter((paper) => paper.name === name);
    assert.equal(left.includes(name), asked.includes(name), `${name} is in the inbox if it asks something`);
    assert.ok(its.length > 0 || asked.includes(name) || truth.out.has(name), `${name} is lost`);
    assert.equal(new Set(its.map(({ car }) => car)).size, its.length, `${name} is there twice`);
  }

  const about = new Map(works.map((work) => [work, visitOf(story, work)]));
  for (const [work, visit] of about) {
    assert.ok(visit, `papers of different visits are with ${JSON.stringify(work)}`);
    for (const paper of papersOf(story, work)) assert.ok(docOf(story, paper).visits.includes(visit), `${paper.name} is with ${visit.name}`);
    if (markOf(work) || papersOf(story, work).every((paper) => docOf(story, paper).kind === 'blurred')) continue;
    assert.deepEqual([work.on, work.cost?.amount ?? visit.sum, work.jobs.filter((job) => !visit.jobs.includes(job))], [visit.told.on, visit.sum, []], `${visit.name} is as its receipt says`);
  }
  for (const [key, its] of Map.groupBy(works, (work) => `${about.get(work)!.name} ${work.car}`)) {
    assert.ok(its.length === 1 || truth.twice.has(key.split(' ')[0]!), `${key} has two entries: ${JSON.stringify(its)}`);
    if (!truth.gone.has(key)) continue;
    assert.ok(!/^(?:the owner (?:changes|deletes|ticks)|Claude notes|a quarter)/.test(what) || before.has(its[0]!.id), `${key} was deleted and is back`);
    truth.gone.delete(key);
  }

  for (const [mark, { fields, cleared, without, from }] of truth.marks) {
    const its = entries.filter((entry) => markOf(entry) === mark);
    assert.equal(its.length, 1, `${mark} is there once: ${JSON.stringify(fields)}`);
    const now = fieldsOf(its[0]!);
    const jobs = (now.jobs ?? []) as string[];
    // Pages that came later can say more.
    for (const [field, value] of Object.entries(fields)) assert.deepEqual(field === 'jobs' ? jobs.filter((job) => (value as string[]).includes(job)).sort() : now[field], field === 'jobs' ? (value as string[]).toSorted() : value, `${field} of ${mark} is as somebody wrote it`);
    if (!papers.some(({ name, car }) => car === its[0]!.car && from.includes(name!))) continue;
    assert.deepEqual([cleared.filter((field) => field in now), without.filter((job) => jobs.includes(job))], [[], []], `what was taken out of ${mark} stays out`);
  }
  for (const waiting of story.cars.flatMap((car) => box.waiting(car))) {
    const visit = waitsFor(story, waiting);
    if (waiting.papers.some((paper) => new Set(docOf(story, paper).visits.map(({ car }) => car)).size > 1)) continue;
    for (const { name } of waiting.papers) assert.ok(!truth.answered.has(`${name} ${visit?.name}`), `${name} asks about ${visit?.name} again`);
  }
}
