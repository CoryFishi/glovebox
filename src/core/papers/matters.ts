import { currencyFor, type Units } from '../format.ts';
import { readName } from '../name.ts';
import type { CarNow } from '../now.ts';
import { only, type GloveboxRecord, type Piece } from '../records.ts';
import { byCar } from './listed.ts';
import { historyOn, remembered, rowsIn, tableOn, visitsOn } from './made-out.ts';
import type { About, Listed, Listing, Row, Visit, Written } from './paper.ts';
import { clearnessOf } from './pieces.ts';
import { inOneRow, onlyOnce, type ReadIn } from './stack.ts';
import { carIn, isNoName } from './table-cars.ts';
import { logTellsOf } from './twins.ts';
import { canBeAbout, carNamedIn, carsFor, milesFit, namedAs, namesCar, tracesIn, tracesOf, type Traces, type WhichCar } from './which-car.ts';
import type { Sheet } from './workbook.ts';

/** Makes out what a file is about, and which cars. One PDF can have the receipts of two cars, and one spreadsheet a whole fleet. */

export type Matter =
  /** Its pages are counted through all of the files that belong together. `nth`: how many others come before it on each of them, if any do. */
  | { is: 'visit'; visit: Visit; nth?: readonly number[] }
  /** What a spreadsheet or a printed history says about one car. `name` is what it calls the car, and `left` has the lines that nobody could make sense of. */
  | { is: 'list'; listed: readonly Listed[]; name: string | undefined; left: readonly Written[] };

/** What the log and the owner's settings say about papers in general. `language` is one such as 'en-US'. */
export function aboutFor(records: readonly GloveboxRecord[], units: Units, today: string, language: string): About {
  const works = only(records, 'work');
  const [paid] = [...works, ...only(records, 'fuel')].filter(({ cost }) => cost).sort((a, b) => b.at.localeCompare(a.at));
  const [first] = new Intl.DateTimeFormat(language).formatToParts(new Date(2026, 11, 25)).filter(({ type }) => type === 'day' || type === 'month');
  return { today, units, currency: paid?.cost?.currency ?? currencyFor(language), dayFirst: first?.type === 'day', shops: [...new Set(works.flatMap(({ shop }) => shop ?? []))] };
}

/** `files` is a single one, or the photos of one invoice. If nobody can tell what it is, that is what it says. */
export function mattersIn(files: readonly ReadIn[], about: About, cars: readonly CarNow[]): Matter[] {
  const sheets = files.flatMap((file) => file.sheets ?? []);
  if (sheets.length > 0) return listsIn(sheets, about, cars);
  const pages = Array.from({ length: files.reduce((sum, file) => sum + file.pages, 0) }, (_, page) => page);
  const { rows, again } = printIn(asBefore(files), about);
  if (rows.length === 0) return [unknown(pages)];
  const history = likeliest((how) => historyOn(rows, how), about, cars);
  if (history) return byName(asWritten(history, (line) => ({ text: rows[line]?.text.replaceAll('\t', ' ') ?? '' })));
  const visits = withoutCovers(visitsOn(rows, about), rows, files);
  return visits.length > 0 ? inTurn(withAllPages(visits, pages, again)) : [unknown(pages)];
}

const printIn = remembered((files: readonly ReadIn[], about) => {
  const { pieces, again } = files.length > 1 ? onlyOnce(files, about) : { pieces: inOneRow(files), again: new Map<number, number>() };
  return { rows: rowsIn(pieces), again };
});

const stacks = new WeakMap<readonly Piece[], (readonly ReadIn[])[]>();

/** The same files as one and the same list, by which to find what was made out of them. */
function asBefore(files: readonly ReadIn[]): readonly ReadIn[] {
  const [first] = files;
  if (!first) return files;
  const before = stacks.get(first.pieces) ?? [];
  const there = before.find((those) => those.length === files.length && those.every(({ pieces, pages }, index) => pieces === files[index]!.pieces && pages === files[index]!.pages)) ?? files.map(({ pages, pieces }) => ({ pages, pieces }));
  stacks.set(first.pieces, [there, ...before.filter((one) => one !== there)].slice(0, 4));
  return there;
}

/** Below this, a page can say more than was read on it. */
const CLEAR = 0.8;

const saysNothing = ({ is, cost, odometer, liters, jobs, others, parts, advice, meant = [] }: Visit): boolean =>
  is === 'other' && !cost && !odometer && !liters && [jobs, others, parts, advice, meant].every((said) => said.length === 0);

/** A file full of receipts can have a cover or a summary too. Its owner is only asked what a page is about if nothing else in the file says so. */
function withoutCovers(visits: readonly Visit[], rows: readonly Row[], files: readonly ReadIn[]): readonly Visit[] {
  const isCover = (visit: Visit) => saysNothing(visit) && clearnessOf(rows.filter(({ page }) => visit.pages.includes(page)).flatMap(({ pieces }) => pieces)) >= CLEAR;
  const covers = new Set(visits.filter(isCover));
  if (covers.size === 0) return visits;
  const fileOf = files.flatMap((file, index) => Array.from({ length: file.pages }, () => index));
  const tell = new Set(visits.flatMap((visit) => (covers.has(visit) ? [] : visit.pages.map((page) => fileOf[page]))));
  return visits.filter((visit) => !covers.has(visit) || !visit.pages.some((page) => tell.has(fileOf[page])));
}

const unknown = (pages: readonly number[]): Matter => ({ is: 'visit', visit: { pages, is: 'other', jobs: [], others: [], parts: [], advice: [] } });

/** A page that says nothing, such as the back of an invoice, goes with the one before it. Two receipts can lie on one page. */
function withAllPages(visits: readonly Visit[], pages: readonly number[], again: ReadonlyMap<number, number>): Visit[] {
  const whose = new Map(pages.map((page) => [page, visits.filter((visit) => visit.pages.includes(page))]));
  for (const page of pages) if (whose.get(page)!.length === 0) whose.set(page, whose.get(again.get(page) ?? page - 1) ?? visits.slice(0, 1));
  return visits.map((visit) => ({ ...visit, pages: pages.filter((page) => whose.get(page)!.includes(visit)) }));
}

function inTurn(visits: readonly Visit[]): Matter[] {
  const before = new Map<number, number>();
  return visits.map((visit) => {
    const nth = visit.pages.map((page) => before.get(page) ?? 0);
    for (const page of visit.pages) before.set(page, (before.get(page) ?? 0) + 1);
    return { is: 'visit', visit, ...(nth.some((count) => count > 0) && { nth }) };
  });
}

function listsIn(sheets: readonly Sheet[], about: About, cars: readonly CarNow[]): Matter[] {
  const read = sheets.flatMap(({ name, cells }) => {
    const listing = likeliest((how) => tableOn(cells, how), about, cars);
    const written = (line: number): Written => ({ text: (cells[line] ?? []).filter((cell) => cell.trim() !== '').join(', '), row: line + 1, ...(sheets.length > 1 && { sheet: name }) });
    return listing ? [{ name, car: carNamedIn(name, cars)?.car.name ?? calledCar(name, tracesIn(listing.entries, undefined).days), ...asWritten(listing, written) }] : [];
  });
  // If one sheet is named after a car, 'Betsy' next to it is another one, but 'Fuel' isn't.
  const [first, ...others] = new Set(read.flatMap(({ car }) => car ?? []));
  const carFor = (name: string) => (!isNoName(name) ? name : others.length === 0 ? first : undefined);
  const listed = read.flatMap(({ name, listed, car = first && carFor(name) }) => listed.map((one): Listed => (one.car || !car ? one : { ...one, car })));
  return byName({ listed, left: read.flatMap(({ left }) => left) });
}

const asWritten = ({ entries, left }: Listing, written: (line: number) => Written) => ({
  listed: entries.map((one): Listed => ({ ...one, written: written(one.line) })),
  left: left.map(written),
});

/** Lines that nobody could make sense of don't tell their car either, so they go with the first one. */
const byName = ({ listed, left }: { listed: readonly Listed[]; left: readonly Written[] }): Matter[] =>
  listed.length === 0 ? [unknown([])] : [...byCar(listed)].map(([name, its], index) => ({ is: 'list', listed: its, name, left: index === 0 ? left : [] }));

/** What a file doesn't tell is taken the way that fits the log best. */
function likeliest(read: (about: About) => Listing | null, about: About, cars: readonly CarNow[]): Listing | null {
  const first = read(about);
  if (!first?.open?.length) return first;
  const units: Units[] = first.open.includes('units') ? [about.units, about.units === 'us' ? 'metric' : 'us'] : [about.units];
  const orders = first.open.includes('days') ? [about.dayFirst, !about.dayFirst] : [about.dayFirst];
  const ways = units.flatMap((unit) => orders.map((dayFirst) => read({ ...about, units: unit, dayFirst }))).filter((listing) => listing !== null);
  return ways.map((listing) => ({ listing, fit: fitOf(listing, about, cars) })).reduce((best, way) => (way.fit > best.fit ? way : best)).listing;
}

function fitOf({ entries }: Listing, { today }: About, cars: readonly CarNow[]): number {
  const days = entries.flatMap(({ filled }) => ('on' in filled && filled.on) || []);
  const early = days.filter((day) => day > today).length / Math.max(1, days.length);
  const fits = [...byCar(entries)].flatMap(([name, listed]) => cars.map((now) => milesFit(now.care.mileage, tracesIn(listed, name).stands)));
  return Number(fits.includes('yes')) - Number(fits.length > 0 && fits.every((fit) => fit === 'no')) - 2 * early;
}

/** The car of each of them. `name` is what the file was called, and `inView` the car on whose page it came in. */
export function carsOf(matters: readonly Matter[], cars: readonly CarNow[], { name = '', inView }: { name?: string | undefined; inView?: string | undefined } = {}): (CarNow | WhichCar)[] {
  const title = name.replace(/\.\w+$/, '').replaceAll('_', ' ');
  const named = carNamedIn(title, cars)?.car.id;
  const traces = matters.map((matter): Traces => ({ ...tracesFor(matter), inLogOf: cars.filter((now) => matter.is === 'visit' && logTellsOf(matter.visit, now)).map(({ car }) => car.id) }));
  const called = named || traces.some(namesCar) ? undefined : calledCar(title, traces.flatMap(({ days }) => days));
  return carsFor(called ? traces.map((one) => ({ ...one, named: namedAs(called), isClear: true })) : traces, cars, { named, inView });
}

/** The car that a file or a sheet is named after, also if the log doesn't have it. In '2024 Civic repairs', the year is rather that of the repairs. */
function calledCar(title: string, days: readonly string[]): string | undefined {
  const name = carIn(title);
  const year = readName(name ?? '').year;
  return year && days.length > 0 && days.every((day) => day.startsWith(year)) ? undefined : name;
}

/** What on a paper can be about the car that it lies with. */
export function meantFor(matters: readonly Matter[], now: CarNow): Matter[] {
  const are = canBeAbout(matters.map(tracesFor), now);
  return matters.filter((_, index) => are[index]);
}

export const namesItsCar = (matter: Matter): boolean => namesCar(tracesFor(matter));

const tracesFor = (matter: Matter): Traces => (matter.is === 'visit' ? tracesOf(matter.visit) : tracesIn(matter.listed, matter.name));
