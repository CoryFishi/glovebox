import type { JobId } from '../jobs.ts';
import { arePads, jobsWanted, mentionsIn, namesPads, namesPart, type Mention } from './job-words.ts';
import type { Said } from './paper.ts';
import { areTires, isOnlyTires, legibilityOf, piecesOf, SET_OF_TIRES, type Item } from './visit-items.ts';
import type { Topic, Trade } from './visit-kind.ts';
import { sideOf } from './visit-parts.ts';
import { legibility, piecesAt, says, shapeOf } from './visit-lines.ts';
import { moodsOf } from './visit-moods.ts';
import type { Told } from './visit-told.ts';

/** Which jobs were done, by all that a paper says about them. */

interface Findings {
  told: readonly Told[];
  topic: Topic | undefined;
  trade: Trade | undefined;
  /** The jobs that what was bought is enough for. Two gallons of coolant weren't only topped up. */
  enough: ReadonlySet<JobId>;
  /** The paper calls itself an offer and a bill. */
  isDoubtful: boolean;
  /** It was printed before the work and says what is to be done. */
  isOrder: boolean;
}

interface Witness {
  job: JobId;
  told: Told;
  mention: Mention;
  /** How well it proves the job. */
  proof: number;
}

/** It says so or was charged, the part of it was charged, or only some of the fluid was. */
const [DONE, FITTED, LISTED] = [3, 2, 1];

/** Things nobody pays for on the bill of a workshop without getting them fitted. A liter of something may only have been topped up. */
const FITTING: ReadonlySet<JobId> = new Set<JobId>(['oil', 'air-filter', 'cabin-filter', 'fuel-filter', 'spark-plugs', 'timing-belt', 'drive-belt', 'battery', 'key-battery', 'wipers', 'front-pads', 'rear-pads', 'new-tires', 'bulb', 'tire-pressure', 'software']);
/** Only looking belongs to every visit. It counts if somebody writes it down as done. */
const CHECKS: ReadonlySet<JobId> = new Set<JobId>(['look-over', 'inspection', 'battery-check', 'brake-check', 'belt-check', 'cooling-check', 'chassis-check', 'exhaust-check', 'seat-belts']);
/** A card or a certificate is about nothing else. */
const PAPERS: ReadonlySet<JobId> = new Set<JobId>(['insurance', 'registration']);

/** Whoever takes an engine apart fills it again. The oil for that is a part of the repair and no oil change. */
const OPENED = says(
  'lifter', 'lifters', 'head gasket', 'head gaskets', 'cylinder head', 'cylinder heads', 'timing chain', 'timing chains', 'timing cover', 'oil pan gasket', 'oil pan reseal', 'replace oil pan', 'replaced oil pan', 'oil pan replacement', 'oil pump', 'camshaft', 'camshafts', 'crankshaft', 'main seal', 'short block', 'long block', 'piston', 'pistons',
  'replace engine', 'replaced engine', 'install engine', 'installed engine', 'engine replacement', 'engine replaced', 'engine installed', 'engine assembly', 'engine overhaul', 'new engine', 'used engine', 'rebuild engine', 'engine rebuild', 'install new engine', 'replace the engine', 'replaced the engine',
);
const REFILLED: readonly JobId[] = ['oil', 'coolant'];

/** Jobs of which the paper says somewhere that nobody wanted or needed them. */
const declinedIn = (told: readonly Told[]): Set<JobId> =>
  new Set(told.filter(({ is, moods, zone, text }) => (is === 'wants' && moods.has('not')) || (is === 'none' && moods.has('never') && zone !== 'terms' && zone !== 'said' && !/\bno charge/i.test(text))).flatMap(({ text }) => jobsWanted(text)));

export function jobsOf({ told, topic, trade, enough, isDoubtful, isOrder }: Findings): Said<JobId>[] {
  if (topic && PAPERS.has(topic.job)) return [aboutTopic(topic)];
  const declined = declinedIn(told);
  // 'Air filter - DECLINED', and somewhere else a line for it with 0.00: that is only a line of the form.
  const isMeant = ({ job, mention, told: { item, moods } }: Witness) => !declined.has(job) || mention.past || moods.has('done') || ((item.price ?? 0) > 0 && item.isCharged !== false);
  const byJob = Map.groupBy(witnessesOf(told, trade, enough, isOrder).filter(isMeant), ({ job }) => job);
  for (const job of REFILLED) {
    const witnesses = byJob.get(job);
    // What the owner has paid for is new, whatever else was done.
    const isInside = ({ mention, told: { item, section } }: Witness) => mention.how === 'named' && !item.price && told.some((one) => one.section === section && one.is !== 'wants' && one.is !== 'none' && OPENED.test(shapeOf(one.text)));
    if (witnesses?.every(isInside)) byJob.delete(job);
  }
  // A test looks at many things, and all of it together is the test.
  if (topic) for (const job of [...byJob.keys()]) if (CHECKS.has(job)) byJob.delete(job);
  // 'Visual inspection  PASS' is a step of a smog test.
  if (byJob.has('inspection') && byJob.get('look-over')?.every(({ told: { item } }) => /\bvisual\b/i.test(item.text) && !item.price)) byJob.delete('look-over');
  // New tires come with all rotations to come. None of them was done today.
  if (byJob.has('new-tires') && byJob.get('tire-rotation')?.every(({ told: { item } }) => /\blife(?:time)?\b/i.test(item.text))) byJob.delete('tire-rotation');
  // Whoever buys winter tires gets them mounted, and whoever has them put on for the season gets no new ones.
  const [bought, swapped] = [byJob.get('new-tires'), byJob.get('tire-swap')];
  if (bought && swapped) {
    if (bought.every(({ mention }) => mention.how === 'mount')) byJob.delete('new-tires');
    else if (swapped.every(({ mention }) => mention.how !== 'swap')) byJob.delete('tire-swap');
  }
  const isUnclear = !isEngineFilter(byJob.get('air-filter'), byJob.get('cabin-filter'));
  // The work was about the filter of the cabin, and this is the part for it.
  if (isUnclear && byJob.get('air-filter')?.every(({ mention }) => mention.isVague)) byJob.delete('air-filter');
  const points = topic ? [] : pointsOf(told);
  // One point of a long list is no job of its own, unless something was really tested.
  for (const [job, witnesses] of byJob) if (CHECKS.has(job) && job !== 'look-over' && witnesses.every(({ told: { item } }) => points.includes(item) && !TESTED.test(item.text))) byJob.delete(job);
  const jobs = [...byJob].map(([value, witnesses]): Said<JobId> => {
    const said = { value, ...provenBy(witnesses, declined.has(value)) };
    return value === 'air-filter' && isUnclear ? { ...said, sure: false } : said;
  });
  const looked = byJob.has('look-over') || points.length === 0 ? undefined : lookOver(points);
  const all = [...(topic && !byJob.has(topic.job) ? [aboutTopic(topic)] : []), ...jobs, ...(looked ? [looked] : [])];
  return isDoubtful ? all.map((job) => ({ ...job, sure: false })) : all;
}

/** Many bills call the filter of the cabin just 'air filter' in one of its two lines, the one for the work or the one for the part. */
function isEngineFilter(engine: readonly Witness[] | undefined, cabin: readonly Witness[] | undefined): boolean {
  if (!engine || !cabin || engine.some(({ told: { text } }) => /\b(?:eng(?:ine)?|motor|cleaner|clnr|intake)\b/i.test(text))) return true;
  const isPart = ({ mention }: Witness) => mention.how === 'named';
  return !(engine.every(isPart) && !cabin.some(isPart)) && !(cabin.every(isPart) && !engine.some(isPart));
}

const ANY_PADS = /\b(?:brake|brk|disc|ceramic|metallic)\b[^.;]*\bpads?\b(?! (?:wear|sensors?|slides?|sliders?|hardware|clips?|pins?|grease|lube))|\bpads? ?(?:and|&|\+|\/) ?rotors?\b|\bbrake job\b/i;
const NEW_PADS = /\b(?:replaced?|install(?:ed)?|new)\b[^.;]{0,30}\bpads?\b(?! (?:wear|sensors?|slides?|sliders?|hardware|clips?|pins?|grease|lube))|\bpads?\b[^.;]{0,20}\b(?:replaced|installed)\b/i;
const NOT_NEW = /\b(?:clean|lub|adjust|inspect|check|measur|sensor)/i;
const PADS_AT = /\b(?:(?:brake|brk|disc|ceramic|semi-?metallic|metallic|organic) )*(?:pads?|shoes?|job)\b/i;

/** With a side, 'pads thin, replaced hoses' would say just as little about new ones. */
const isAboutPads = (text: string): boolean => (ANY_PADS.test(text) || NEW_PADS.test(text)) && !NOT_NEW.test(text) && arePads(text.replace(PADS_AT, 'front $&'));

/** 'Brake pads  189.00': they are in front or in the rear, and only the owner can tell. */
export function withPads(jobs: readonly Said<JobId>[], told: readonly Told[]): Said<JobId>[] {
  const isPaid = ({ item: { price = 0, isCharged }, moods }: Told) => (price > 0 && isCharged !== false) || moods.has('done');
  const pads = jobs.some(({ value }) => value === 'front-pads' || value === 'rear-pads') ? undefined : told.find((one) => one.is === 'did' && (one.zone === 'note' ? namesPads(one.text) : isPaid(one) && isAboutPads(one.text)));
  if (!pads) return [...jobs];
  const from = piecesOf(pads.item, pads.from, pads.to);
  // 'Found front pads at 2 mm. Installed new pads.'
  const found = sideOf(told.slice(0, told.indexOf(pads)).filter(({ is, moods, section, text }) => section === pads.section && is !== 'none' && (is === 'wants' || moods.has('looked') || moods.has('bad')) && !moods.has('not') && /\bpads?\b/i.test(text)).map(({ text }) => `brake ${text}`));
  if (found && !(found === 'front-pads' ? /\b(?:rear|rr)\b/i : /\b(?:front|frt)\b/i).test(pads.text)) return [...jobs, { value: found, from, sure: pads.moods.has('done') && legibilityOf(pads.item, pads.from, pads.to) > 0.8 }];
  // New rotors in front are a hint.
  const value = sideOf(told.filter((one) => one.is === 'did' && isPaid(one)).map(({ text }) => text)) ?? 'front-pads';
  return [...jobs, { value, or: [value === 'front-pads' ? 'rear-pads' : 'front-pads'], from, sure: false }];
}

/** Words that are in the rules don't have to be as clear as numbers. */
const READABLE = 0.5;

function aboutTopic({ job, line, isOpen }: Topic): Said<JobId> {
  const place = { line, from: 0, to: line.text.length };
  return { value: job, from: piecesAt(place), sure: !isOpen && legibility(place) > READABLE };
}

function provenBy(witnesses: readonly Witness[], isDeclined: boolean): Omit<Said<JobId>, 'value'> {
  const clear = ({ told: { item, from }, mention }: Witness) => legibilityOf(item, from + mention.from, from + mention.to);
  const best = witnesses.toSorted((a, b) => b.proof - a.proof || clear(b) - clear(a))[0]!;
  const { told: { item, from }, mention, proof } = best;
  return { from: piecesOf(item, from + mention.from, from + mention.to), sure: proof > (isDeclined ? FITTED : LISTED) && clear(best) > (witnesses.length > 1 ? 0.6 : 0.8) };
}

/** What a line names. With tires, the price tells more than the words. */
function mentionsOf({ item, text, zone }: Told): Mention[] {
  const mentions = mentionsIn(text);
  if ((areTires(item) || (zone === 'note' && isOnlyTires(text))) && !mentions.some(({ job }) => job === 'new-tires')) return [{ job: 'new-tires', how: 'named', past: false, from: 0, to: text.length }, ...mentions.filter(({ job }) => job !== 'tire-rotation')];
  if ((item.price ?? 0) < SET_OF_TIRES) return mentions;
  return mentions.map((mention) => (mention.job === 'tire-swap' && (mention.how === 'named' || mention.how === 'replace') ? { ...mention, job: 'new-tires' } : mention));
}

/** What was done, with how it is known. */
function witnessesOf(told: readonly Told[], trade: Trade | undefined, enough: ReadonlySet<JobId>, isOrder: boolean): Witness[] {
  const listed = includedIn(told);
  const all = told.flatMap((one): Witness[] => {
    const isDone = one.is === 'did';
    // 'A  CHANGE OIL & FILTER' on a work order will be done today, if nothing comes up.
    const isListed = listed.has(one) || (isOrder && one.is === 'named' && one.section > 0 && one.zone !== 'checks');
    if (isOnlyFound(one)) return jobsWanted(one.text).map((job) => ({ job, told: one, mention: { job, how: 'named', past: false, from: 0, to: one.text.length }, proof: LISTED }));
    if (!isDone && !isListed && one.is !== 'looked' && !(one.is === 'wants' && one.moods.has('looked'))) return [];
    return mentionsOf(one).flatMap((mention) => {
      // A look at the car comes with every service that has a price.
      const proof = isListed ? (mention.how === 'named' ? 0 : trade === 'wash' ? DONE : mention.job === 'look-over' ? FITTED : LISTED) : proofOf(one, mention, enough);
      // Whatever was found when somebody looked, only the looking was done.
      return proof === 0 || (!isDone && !isListed && !CHECKS.has(mention.job)) ? [] : [{ job: mention.job, told: one, mention, proof }];
    });
  });
  // A code stands for everything the maker has checked then. What the mechanic wrote down is what was checked.
  const isCode = ({ job, mention }: Witness) => mention.how === 'service' && CHECKS.has(job);
  const own = new Set(all.filter((one) => CHECKS.has(one.job) && one.job !== 'look-over' && !isCode(one)).map(({ job }) => job));
  return own.size > 1 ? all.filter((one) => !isCode(one)) : all;
}

/** 'FRONT PADS WORN  189.00': somebody has paid for it, so they are probably new now. A leak can be anywhere. */
const isOnlyFound = ({ item, is, moods, text }: Told): boolean => item.isCharged === true && is === 'named' && (moods.has('bad') || moods.has('wish')) && !/\b(?:leak|seep|drip|nois)/i.test(text);

function proofOf({ item, moods, zone, is, isWorked }: Told, { how, past, job, isVague }: Mention, enough: ReadonlySet<JobId>): number {
  if (isVague || moods.has('before') || (zone === 'unclear' && !past && !moods.has('done'))) return LISTED;
  if (zone === 'note') return moods.has('done') ? DONE : LISTED;
  const isPriced = item.price !== undefined || item.isPaid || (is === 'did' && /\blabou?r\b/i.test(item.text));
  if (how === 'named') return isPriced && zone !== 'checks' ? (FITTING.has(job) || enough.has(job) ? FITTED : LISTED) : 0;
  // 'A1 SERVICE COMPLETED', 'tires set to 35 psi' and 'BATTERY TEST 512 CCA, PASS'
  const isTold = past || (is === 'did' && (moods.has('done') || zone === 'work' || isWorked)) || (CHECKS.has(job) && (is === 'looked' || moods.has('looked')));
  return isTold || isPriced ? DONE : 0;
}

/** 'Tire rotation' without a price of its own, right below 'Summer package  79.95'. */
function includedIn(told: readonly Told[]): Set<Told> {
  const found = new Set<Told>();
  let over: Item | undefined;
  let end = 0;
  for (const one of told) {
    const { item, is } = one;
    // Behind a gap or a sum begins something else.
    if (item.line.at > end + 1) over = undefined;
    end = item.parts.at(-1)!.place.line.at;
    if (is === 'did' && (item.price ?? 0) > 0) over = item;
    else if (over && is === 'named' && item.line.page === over.line.page && item.left > over.left - 0.03 && item.left < over.left + 0.12 && one.text.length < 90) found.add(one);
    else if (is !== 'did') over = undefined;
  }
  return found;
}

const isDeedFirst = (text: string): boolean => moodsOf(/^\W*[A-Za-z]+/.exec(text)?.[0] ?? '').size > 0;
const TESTED = /\btest(?:ed|s)?\b|\b(?:cca|volts?)\b/i;
const MEASURED = /\d ?(?:psi|mm|%|cca|volts?|v|\/ ?32)\b/i;
/** A cross in the same row, below 'GREEN', 'YELLOW' or 'RED'. */
const isMarked = ({ line }: Item): boolean => line.cells.some(({ text }) => /^\W*x\W*$|^\s*[✓✔☑✗✘●]\s*$/i.test(text));

/** Four points or more, each with how it was found: 'Coolant  OK', 'Lights  OK'. */
function pointsOf(told: readonly Told[]): Item[] {
  const points = told.filter(({ is, item, moods, text, zone }) =>
    !item.price && text.length < 50 && namesPart(text) && !isDeedFirst(text)
    && (is === 'looked' || (is === 'wants' && moods.has('looked')) || (zone === 'checks' && (is === 'did' || (is === 'named' && (MEASURED.test(text) || isMarked(item)))))));
  const items = [...new Set(points.map(({ item }) => item))];
  return items.length > 3 ? items : [];
}

const lookOver = (points: readonly Item[]): Said<JobId> => ({
  value: 'look-over', from: points.flatMap((item) => piecesOf(item)), sure: points.filter((item) => legibilityOf(item) > READABLE).length > 3,
});
