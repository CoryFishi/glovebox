import { firstYear, nameFrom, readName, withEnd } from '../name.ts';
import { daysBetween, mayBeSame } from '../days.ts';
import { contradicts, drivingOf, kmOn, type Driving, type Stand } from '../mileage.ts';
import type { CarNow } from '../now.ts';
import { carId, type Paper } from '../records.ts';
import { rowsIn } from './made-out.ts';
import type { Listed, Visit } from './paper.ts';
import { readIn } from './stack.ts';
import { linesOf } from './visit-lines.ts';
import { vinEndOf } from './visit-vin.ts';

/** Finds out which car a paper is about, so that the owner doesn't have to say it. */

/** What a paper gives away about its car. */
export interface Traces {
  vinEnd?: string | undefined;
  named?: { year?: string | undefined; make?: string | undefined; model?: string | undefined } | undefined;
  /** Its name can't be misread. */
  isClear?: boolean;
  /** What the odometer showed. */
  stands: readonly Stand[];
  days: readonly string[];
  /** Ids of the cars whose log tells of it already. */
  inLogOf?: readonly string[];
}

export interface WhichCar {
  ask: 'car';
  /** Ids, the likeliest first. */
  choices: string[];
  /** The car on the paper, if it is none of these: '2012 Honda CR-V' */
  other?: string;
}

/** By the ids of the cars, or the names of those that aren't in the log yet. */
type VinEnds = Map<string, Set<string>>;

/** How the VIN of each car ends. The car says it itself, and so do its papers. The rest of a VIN is never kept: '…0417' */
function vinEndsOf(cars: readonly CarNow[]): VinEnds {
  const [seen, twice] = [new Set<string>(), new Set<string>()];
  for (const { hash } of cars.flatMap(({ papers }) => papers)) (seen.has(hash) ? twice : seen).add(hash);
  // A file about two cars lies with both of them.
  return new Map(cars.map(({ car, papers }) => [car.id, new Set([car.vinEnd ?? [], endsIn(car.name), papers.filter(({ hash }) => !twice.has(hash)).flatMap(endsOn)].flat())]));
}

const known = new WeakMap<Paper, string[]>();

function endsOn(paper: Paper): string[] {
  const before = known.get(paper);
  if (before) return before;
  const { pieces } = readIn(paper);
  const rows = rowsIn(pieces);
  const named = [...new Set(rows.map(({ page }) => page))].map((page) => vinEndOf(linesOf(rows.filter((row) => row.page === page)))).flatMap((end) => (end?.sure ? end.value : []));
  const clear = pieces.flatMap(({ text, sure = 1 }) => (sure > CLEAR ? text : []));
  // The number of a payment can be as long as a VIN, and the end of a card looks just like it.
  const hasVin = clear.some((text) => /\bv\W?i\W?n\b|vehicle id|serial/i.test(text));
  const ends = [...named, ...(hasVin ? clear.filter((text) => !/card|visa|amex|discover|acc(?:oun)?t/i.test(text)).flatMap(endsIn) : [])];
  known.set(paper, ends);
  return ends;
}

const endsIn = (text: string): string[] => [...text.matchAll(/(?<![.…])…(\d{4})(?![\d.,])/g)].map(([, end]) => end!);

const CLEAR = 0.9;

/** `inView` is the car on whose page the paper came in. */
export function carFor(traces: Traces, cars: readonly CarNow[], inView?: string, ends: Readonly<VinEnds> = vinEndsOf(cars)): { car: CarNow } | WhichCar {
  const { vinEnd } = traces;
  const judged = judge(traces, cars, inView, ends);
  const byVin = judged.filter(({ now, name }) => vinEnd && (now.car.vinEnd === vinEnd || (name !== 'no' && ends.get(now.car.id)?.has(vinEnd))));
  if (byVin.length === 1) return { car: byVin[0]!.now };
  const possible = judged.filter(({ isPossible }) => isPossible);
  const named = possible.filter(({ name }) => name === 'yes');
  // Next to a Camry of 2023, one of 2022 is no slip.
  const exact = traces.isClear ? named.filter(({ now }) => readName(now.car.name).year === traces.named?.year) : [];
  const rest = [exact, named, possible].find((some) => some.length > 0) ?? [];

  const byMiles = rest.filter(({ miles }) => miles === 'yes');
  if (byMiles.length === 1 && rest.every(({ miles }) => miles !== 'unknown')) return { car: byMiles[0]!.now };
  // A single trace against a car is enough to ask, because nothing speaks for it but that it was in view.
  const likely = rest.filter(({ name, miles }) => name !== 'doubt' && (miles !== 'no' || name === 'yes'));
  const [first, ...more] = likely;
  // On the page of a car that it can't be about, it doesn't go to another one without a word.
  const only = likely.find(({ here }) => here) ?? (more.length === 0 && (!inView || first?.name === 'yes' || first?.miles === 'yes') ? first : undefined);
  const isOther = !!traces.named?.model && named.length === 0;
  if (only && !isOther) return { car: only.now };
  return { ...asking(judged), ...(isOther && { other: newNameFor(traces, cars) }) };
}

interface Judged {
  now: CarNow;
  name: Fit;
  miles: Fit;
  here: boolean;
  isPossible: boolean;
}

const judge = (traces: Traces, cars: readonly CarNow[], inView: string | undefined, ends: Readonly<VinEnds>): Judged[] =>
  cars.map((now) => {
    const { id, name } = now.car;
    const fit = nameFits(name, traces.named);
    return { now, name: fit, miles: milesFit(now.care.mileage, traces.stands), here: id === inView, isPossible: fit !== 'no' && !isOtherVin(traces, ends.get(id)) && !isTooEarly(name, traces) };
  });

const isOtherVin = ({ vinEnd }: Traces, ends: ReadonlySet<string> = new Set()) => !!vinEnd && ends.size > 0 && !ends.has(vinEnd);

function asking(judged: readonly Judged[]): WhichCar {
  const possible = judged.filter(({ isPossible }) => isPossible);
  const worth = ({ name, miles, here }: Judged) => Number(name === 'yes') * 8 + Number(miles === 'yes') * 4 + Number(here) * 2 - Number(miles === 'no');
  return { ask: 'car', choices: (possible.length > 0 ? possible : judged).toSorted((a, b) => worth(b) - worth(a)).map(({ now }) => now.car.id) };
}

/** Another car of the same year and model can only be told apart by its VIN. */
function newNameFor({ named = {}, vinEnd }: Traces, cars: readonly CarNow[]): string {
  const name = nameFrom(named);
  return vinEnd && cars.some(({ car }) => car.id === carId(name)) ? withEnd(name, vinEnd) : name;
}

/** A car that a file is about, in the log or not. */
interface Subject {
  which: CarNow | WhichCar;
  name: string;
  ends: ReadonlySet<string> | undefined;
  /** What the file and the log know about its mileage. */
  driving: readonly Driving[];
}

/**
 * The car of each part of a file. `named` is the one that the file itself is named after. Next to parts that name their
 * car, one that names none doesn't go to the only car in the log, or to the one in view, without a word.
 */
export function carsFor(given: readonly Traces[], cars: readonly CarNow[], { named, inView }: { named?: string | undefined; inView?: string | undefined } = {}): (CarNow | WhichCar)[] {
  const all = shareVin(given);
  const { found, ends } = oneByOne(all, cars, named ?? inView);
  const [naming, silent] = [all.filter(namesCar), all.filter((traces) => !namesCar(traces))];
  const told = new Map<Traces, CarNow | WhichCar>();
  /** Goes by what was known before, so that the order of the parts makes no difference. */
  const tell = (those: readonly Traces[], by: (traces: Traces, about: readonly Subject[], rest: readonly Subject[]) => CarNow | WhichCar | null | undefined) => {
    const about = subjectsOf(told, ends);
    const rest = cars.filter((now) => !about.some(({ which }) => which === now)).map((now) => subjectOf(now, ends));
    const now = those.filter((traces) => !told.has(traces)).map((traces) => [traces, by(traces, about, rest)] as const);
    for (const [traces, which] of now) if (which) told.set(traces, which);
  };

  const byItself = (traces: Traces) => [found[all.indexOf(traces)]!].find(isKnown);
  const byLog = (traces: Traces, about: readonly Subject[], rest: readonly Subject[]) => {
    const [id, ...others] = traces.inLogOf ?? [];
    return id && others.length === 0 && (named ?? inView ?? id) === id ? fitting(traces, [...about, ...rest]).find(({ which }) => isCar(which, id))?.which : null;
  };
  const byMileage = (traces: Traces, about: readonly Subject[], rest: readonly Subject[]) => {
    const [one, ...more] = fitting(traces, [...about, ...rest]);
    return one?.fit === 'yes' && more.length === 0 ? one.which : null;
  };
  const byFile = (traces: Traces, about: readonly Subject[], rest: readonly Subject[]) => {
    const [first, ...more] = fitting(traces, about);
    if (first?.fit === 'yes' && more.length === 0) return first.which;
    const one = inView ? [first, ...more].find((subject) => subject && isCar(subject.which, inView)) : more.length === 0 ? first : undefined;
    return [...more, ...fitting(traces, rest)].some(({ which, fit }) => which !== one?.which && fit === 'yes') ? null : one?.which;
  };
  const byOwner = (traces: Traces) => asking(judge(traces, cars, inView, ends));

  tell(silent, byLog);
  tell(named || naming.length === 0 ? all : naming, byItself);
  for (const by of [byFile, byLog, byOwner]) tell(naming, by);
  for (const by of [byMileage, byFile, byOwner]) tell(silent, by);
  return all.map((traces) => told.get(traces)!);
}

/** Which parts of a paper can be about the car that it lies with. */
export function canBeAbout(given: readonly Traces[], now: CarNow): boolean[] {
  const { found } = oneByOne(shareVin(given), [now]);
  const isAlone = !found.some((which) => 'ask' in which && which.other);
  return found.map((which) => which === now || (isAlone && found.includes(now)));
}

/** What each of them says by itself. */
function oneByOne(all: readonly Traces[], cars: readonly CarNow[], hint?: string): { found: (CarNow | WhichCar)[]; ends: VinEnds } {
  const ends = vinEndsOf(cars);
  const others = new Map<string, WhichCar>();
  const found = all.map((traces) => {
    const { vinEnd } = traces;
    const one = carFor(traces, cars, hint, ends);
    if (!('ask' in one)) {
      // The next receipt in the same file can be for another car of the same model.
      if (vinEnd) ends.get(one.car.car.id)!.add(vinEnd);
      return one.car;
    }
    if (!one.other) return one;
    const other = vinEnd && isOtherVin(traces, ends.get(one.other)) ? withEnd(one.other, vinEnd) : one.other;
    ends.set(other, new Set([...(ends.get(other) ?? []), ...(vinEnd ? [vinEnd] : [])]));
    others.set(other, others.get(other) ?? { ...one, other });
    return others.get(other)!;
  });
  return { found, ends };
}

export const namesCar = ({ vinEnd, named }: Traces): boolean => !!vinEnd || !!(named?.year || named?.make || named?.model);

const isKnown = (which: CarNow | WhichCar): boolean => !('ask' in which) || !!which.other;

const isCar = (which: CarNow | WhichCar, id: string): boolean => !('ask' in which) && which.car.id === id;

const subjectsOf = (told: ReadonlyMap<Traces, CarNow | WhichCar>, ends: Readonly<VinEnds>): Subject[] =>
  [...Map.groupBy(told, ([, which]) => which)].map(([which, its]) => {
    const { driving, ...subject } = subjectOf(which, ends);
    const inFile = its.flatMap(([{ stands }]) => stands).sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : b.km - a.km));
    return { ...subject, driving: [...driving, drivingOf(inFile)] };
  });

const subjectOf = (which: CarNow | WhichCar, ends: Readonly<VinEnds>): Subject =>
  'ask' in which ? { which, name: which.other ?? '', ends: ends.get(which.other ?? ''), driving: [] } : { which, name: which.car.name, ends: ends.get(which.car.id), driving: [which.care.mileage] };

const fitting = (traces: Traces, subjects: readonly Subject[]) => subjects.map((subject) => ({ which: subject.which, fit: canBe(subject, traces) })).filter(({ fit }) => fit !== 'no');

function canBe({ name, ends, driving }: Subject, traces: Traces): Exclude<Fit, 'doubt'> {
  const fit = nameFits(name, traces.named);
  if (fit === 'no' || fit === 'doubt' || isOtherVin(traces, ends) || isTooEarly(name, traces)) return 'no';
  const miles = driving.map((one) => milesFit(one, traces.stands));
  return (['no', 'yes'] as const).find((one) => miles.includes(one)) ?? 'unknown';
}

/** In a file with a single VIN, what names the same car without saying its VIN is about that very car. */
function shareVin(all: readonly Traces[]): readonly Traces[] {
  const [end, ...others] = new Set(all.flatMap(({ vinEnd }) => vinEnd ?? []));
  const name = nameFrom(all.find(({ vinEnd, named }) => vinEnd && named?.model)?.named ?? {});
  if (!end || others.length > 0 || !name) return all;
  return all.map((one) => (!one.vinEnd && nameFits(name, one.named) === 'yes' ? { ...one, vinEnd: end } : one));
}

export const tracesOf = ({ vinEnd, car, on, odometer }: Pick<Visit, 'vinEnd' | 'car' | 'on' | 'odometer'>): Traces => ({
  vinEnd: vinEnd?.sure ? vinEnd.value : undefined,
  named: car,
  isClear: !!car && car.from.every(({ sure = 1 }) => sure > CLEAR),
  stands: on?.sure && odometer?.sure ? [{ on: on.value, km: odometer.value }] : [],
  days: on?.sure ? [on.value] : [],
});

export function namedAs(name: string): NonNullable<Traces['named']> {
  const { year, make, model } = readName(name);
  return { year: year ?? undefined, make: make ?? undefined, model };
}

/** What a spreadsheet says about the one car that it calls by this name. */
export function tracesIn(entries: readonly Listed[], name: string | undefined): Traces {
  const dated = entries.flatMap(({ filled }) => ('on' in filled && filled.on ? { on: filled.on, km: 'odometer' in filled ? filled.odometer : undefined } : []));
  return {
    named: name ? namedAs(name) : undefined,
    isClear: true,
    stands: dated.flatMap(({ on, km }) => (km === undefined ? [] : { on, km })),
    days: dated.map(({ on }) => on),
  };
}

const SAME: Record<string, string> = { chevy: 'chevrolet', vw: 'volkswagen', mercedesbenz: 'mercedes' };
const squash = (text: string) => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const makeOf = (make: string) => SAME[squash(make)] ?? squash(make);
/** Papers cut long names short: 'PONT', 'CHEV'. */
const isSameMake = (a: string, b: string) => a.length > 2 && b.length > 2 && (a.startsWith(b) || b.startsWith(a));

/** They begin the names of several models, so they tell nothing apart. */
const COMMON = /^(model|grand|land|santa|monte|town|new|the|le|la|el|c|e|s|x|f)$/;

/** 'Civic' for 'Civic Hybrid Sport', and 'Grand Cherokee' for 'Grand Cherokee Laredo' */
function headOf(model: string): string {
  const [first = '', second = ''] = model.split(' ').map(squash).filter(Boolean);
  return COMMON.test(first) ? first + second : first;
}

/** The car that a file or a sheet is named after: 'Torrent oil change.pdf'. `null` if it could be several of them. */
export function carNamedIn(text: string, cars: readonly CarNow[]): CarNow | null {
  const named = cars.filter(({ car }) => isNamed(text, readName(car.name).model));
  return named.length === 1 ? named[0]! : null;
}

/** Whether a model is named somewhere in a text. Some people write 'CR-V', others 'CRV' or 'cr v'. */
function isNamed(text: string, model: string): boolean {
  const words = text.normalize('NFKD').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const head = headOf(model);
  return words.some((_, start) => [1, 2, 3].some((count) => words.slice(start, start + count).join('') === head));
}

type Fit = 'yes' | 'no' | 'doubt' | 'unknown';

function nameFits(name: string, said: Traces['named']): Fit {
  if (!said || (!said.year && !said.make && !said.model)) return 'unknown';
  const own = readName(name);
  const years = own.year && said.year ? Math.abs(Number(own.year) - Number(said.year)) : null;
  if (said.model) {
    const [mine, theirs] = [squash(own.model), squash(said.model)];
    const isSame = theirs.startsWith(headOf(own.model)) || mine.startsWith(headOf(said.model)) || isNamed(said.model, own.model);
    // One year is easily misread. More than that is another car of the same model.
    return isSame && (years ?? 0) <= 1 ? 'yes' : 'no';
  }
  if (said.make && own.make && !isSameMake(makeOf(own.make), makeOf(said.make))) return 'doubt';
  return (years ?? 0) <= 1 ? 'yes' : 'doubt';
}

/** Kilometers that a mileage may be away from what the log expects, and how much more for each day to its next reading. */
const NEAR = { km: 3000, daily: 60 };
const FAR = { km: 20_000, daily: 150 };
/** Of a long list, this many readings say as much as all of them. */
const ENOUGH = 60;

export function milesFit(mileage: Driving, stands: readonly Stand[]): Exclude<Fit, 'doubt'> {
  if (stands.length === 0 || mileage.stands.length === 0) return 'unknown';
  const every = Math.ceil(stands.length / ENOUGH);
  const judged = stands.filter((_, index) => index % every === 0).map((stand) => {
    const others = mileage.stands.filter(({ on }) => !mayBeSame(on, stand.on));
    const around = [mileage.stands.find(({ on }) => on <= stand.on), mileage.stands.findLast(({ on }) => on >= stand.on)];
    const days = Math.min(...around.flatMap((one) => (one ? [Math.abs(daysBetween(one.on, stand.on))] : [])));
    const off = Math.abs(stand.km - kmOn(mileage, stand.on)!);
    const within = ({ km, daily }: typeof NEAR) => off <= km + daily * days;
    return contradicts({ stands: others }, stand) || !within(FAR) ? 'no' : within(NEAR) ? 'yes' : 'unknown';
  });
  const share = (fit: Fit) => judged.filter((one) => one === fit).length / judged.length;
  return share('no') > 0.5 ? 'no' : share('yes') >= 0.5 ? 'yes' : 'unknown';
}

/** Whether the car wasn't built yet. In a long list, a few days may be slips of the keys. */
function isTooEarly(name: string, { days }: Traces): boolean {
  const first = firstYear(name);
  return first !== undefined && days.filter((day) => Number(day.slice(0, 4)) < first).length > days.length / 5;
}
