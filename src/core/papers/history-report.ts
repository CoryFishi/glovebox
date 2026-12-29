import { toKm } from '../format.ts';
import { nameFrom, readName } from '../name.ts';
import { withoutVin } from '../vin.ts';
import { isWhole, partsOf } from './history-columns.ts';
import { eventsIn, type Event } from './history-events.ts';
import { blurredIn, READABLE } from './history-grid.ts';
import type { Bit } from './history-heads.ts';
import { lettersOf } from './history-letters.ts';
import { stackedIn } from './history-stacked.ts';
import { isPicture, OF_REPORT, recallIn, type Item, type Topic } from './history-told.ts';
import { BELOW_NAME, isAddress, isState, isTown, withoutTown } from './history-words.ts';
import type { About, Listed, Listing } from './paper.ts';
import { dayOf, daysOf, orderOf } from './table-days.ts';
import { inPieces, isOffice, type Entry } from './table-entries.ts';
import { groupBy } from './table-groups.ts';
import { amountOf } from './table-numbers.ts';
import { workIn } from './table-work.ts';
import { CLEAR, LEGIBLE, type Line } from './visit-lines.ts';
import { nameOf, sentenceOf } from './visit-text.ts';

/** The reports that big services sell to people who want to buy a used car. Between titles, sales and good advice, they have what shops did to it. */

/** `null` if a paper is no such report. */
export function reportIn(lines: readonly Line[], about: About): Listing | null {
  const isSurely = new Set(lines.flatMap(({ text }) => text.toLowerCase().match(ON_EVERY_PAGE) ?? [])).size > 2;
  if (!isSurely && lines.filter(({ text }) => OF_REPORT.test(text)).length < 2) return null;
  const [car, from] = [carOnTop(lines), writerOf(lines)];
  const furniture = furnitureOn(lines, [car, from]);
  const own = lines.filter((line) => !furniture.has(line));
  const [parts, letters] = [partsOf(own), lettersOf(lines)];
  const events = parts.length > 0 ? eventsIn(parts, letters) : stackedIn(own, letters);
  // Its summary and its explanations are full of days and work, and none of that is a visit.
  if (parts.length === 0 && events.length === 0) return isSurely ? { entries: [], left: [] } : null;
  const said = (unit: RegExp) => lines.filter(({ text }) => unit.test(text)).length;
  const [miles, kilometers] = [said(/\bmi(?:les)?\b/i), said(/\bkm\b|\bkilomet/i)];
  const units = miles === kilometers ? about.units : miles > kilometers ? 'us' : 'metric';
  const days = daysIn(events, { ...about, units });
  const blurred = blurredIn(lines);
  const [entries, left]: [Listed[], number[]] = [[], []];
  events.forEach((event, index) => {
    const day = days[index];
    if (day && !blurred.has(event.line.page)) {
      const { found, isClear } = entriesOf(event, day, units);
      entries.push(...found.flatMap(inPieces).map((entry) => ({ ...entry, line: event.line.at, ...(car && { car }) }) as Listed));
      if (!isClear) left.push(event.line.at);
    } else if (event.items.some(({ topic }) => COUNTS.includes(topic) || (event.isDated && topic === 'other'))) left.push(event.line.at);
  });
  return { ...(from && { from }), entries: settled(entries, events), left };
}

/** What the owner should know of, even if nobody can tell when it was. */
const COUNTS: readonly Topic[] = ['work', 'serviced', 'harm', 'recall'];
/** Three of these are on every page of a report, and on no other paper. */
const ON_EVERY_PAGE = /\b(?:vehicle serviced|vehicle offered for sale|motor vehicle dep\w*|(?:title|registration) (?:issued|or registration|event)|titled or registered|odometer reading reported|purchase reported|owner reported|(?:accident|damage) reported|total loss (?:reported|vehicle)|recent service highlights|damage severity scale|(?:ownership|additional|detailed|title) history|no (?:issues|recalls?|total loss|airbag deployment|open recalls|structural damage|accidents?) (?:reported|indicated)|service history records?|retail value|event date|data source|recall (?:date|type)|campaign description)\b/g;

const writerOf = (lines: readonly Line[]): string | undefined => {
  const all = lines.map(({ text }) => text).join('\n');
  return /\bcarfax\b/i.test(all) ? 'CARFAX' : /\bautocheck\b/i.test(all) ? 'AutoCheck' : /\b([A-Z]{5,}|[A-Z][a-z]+[A-Z][a-z]+)[™®]?\s+Vehicle History Report\b/.exec(all)?.[1];
};

const PRINTED = /https?:\/\/|\bpage \d+ of ?\d+\b|^\W*\d{1,2}\/\d{1,2}\/\d{2,4},? +\d{1,2}:\d\d/i;
/** A shop has no more than 'www.springfieldauto.com' below its name. */
const FROM_WEB = /^\W*(?:[\w-]+\.)+[a-z]{2,8}\/\S/i;
const PAGE = /^\W*(?:page )?\d{1,2} ?(?:of|\/) ?\d{1,2}\W*$/i;

/** What stands on every page around the report, and what a browser prints there. `names` are those of the car and the report. */
function furnitureOn(lines: readonly Line[], names: readonly (string | undefined)[]): Set<Line> {
  const pages = [...groupBy(lines, ({ page }) => page).values()];
  const edges = pages.flatMap((page) => (page.length > 5 ? [...page.slice(0, 2), ...page.slice(-2)] : []));
  const like = groupBy(edges, ({ text }) => text);
  const isAround = ({ text, cells }: Line) =>
    like.get(text)!.length >= Math.max(2, 0.6 * pages.length) || cells.every((cell) => isWhole(dayOf(cell.text)) || PAGE.test(cell.text) || FROM_WEB.test(cell.text))
    || cells.some((cell) => withoutVin(cell.text) !== cell.text || names.includes(cell.text) || (names[0] && called(cell.text) === names[0]));
  return new Set([...lines.filter(({ text }) => isPicture(text) || PRINTED.test(text)), ...edges.filter(isAround)]);
}

/* Entries */

interface Dated {
  on: string;
  isSure: boolean;
}

function daysIn(events: readonly Event[], about: About): (Dated | null)[] {
  const dated = events.map(({ day, stand }) => ({ day: day ?? null, stand: stand && amountOf(stand.text)?.value }));
  const order = orderOf(dated, about);
  const days = daysOf(dated, order.isShown ? order.dayFirst : about.units === 'metric' && order.dayFirst, about.today);
  const known = days.flatMap((day) => day?.on ?? []);
  const isDown = known.length > 1 && known[0]! > known.at(-1)!;
  return days.map((day, index) => {
    const { sure } = events[index]!;
    if (!day || sure < LEGIBLE) return null;
    // The days stand in their order, so one that doesn't fit in was misread.
    const [before, after] = [days.slice(0, index).findLast(Boolean)?.on ?? day.on, days.slice(index + 1).find(Boolean)?.on ?? day.on];
    const [from, to] = isDown ? [after, before] : [before, after];
    return { on: day.on, isSure: day.isSure && sure >= CLEAR && !(from <= to && (day.on < from || day.on > to)) };
  });
}

/** `isClear` is false if there is something in it that nobody could make sense of. */
function entriesOf({ stand, source, items }: Event, { on, isSure }: Dated, units: About['units']): { found: Entry[]; isClear: boolean } {
  const those = (...topics: Topic[]) => items.filter(({ topic }) => topics.includes(topic));
  const value = stand && stand.sure >= LEGIBLE ? amountOf(stand.text)?.value : undefined;
  const odometer = value === undefined ? undefined : toKm(value, units);
  const isDoubted = !!stand && (stand.sure < CLEAR || those('rollback').length > 0);
  const unsure = (...more: (string | false)[]) => {
    const all = [...(isSure ? [] : ['on']), ...more.filter((field) => field !== false)];
    return all.length > 0 ? { unsure: all } : {};
  };
  const found: Entry[] = [];
  const recall = recallIn(items);
  const [work, isServiced] = [those('work'), those('serviced').length > 0];
  if (work.length > 0 || isServiced) {
    const own = those('work', 'other');
    const words = [...(own.length > 0 ? own : those('serviced')).map(({ text }) => sentenceOf(text)), ...(recall ? [recall.text] : [])];
    const shop = shopIn(source);
    const isHard = own.some(({ sure }) => sure < READABLE);
    found.push({ kind: 'work', filled: { on, ...(odometer !== undefined && { odometer }), ...workIn(words.join('; ')), ...shop.filled }, ...unsure(isDoubted && 'odometer', isHard && 'jobs', shop.isHard && 'shop') });
  } else if (odometer !== undefined) found.push({ kind: 'mileage', filled: { on, odometer }, ...unsure(isDoubted && 'odometer') });

  const harm = those('harm', ...(work.length > 0 || isServiced ? [] : ['other' as const]));
  if (harm.some(({ topic }) => topic === 'harm')) found.push({ kind: 'note', filled: { on, text: textOf(harm) }, ...unsure() });
  if (work.length === 0 && recall) found.push({ kind: 'to-do', filled: { text: recall.text, job: 'recall' } });
  else if (work.length === 0 && those('recall').length > 0) found.push({ kind: 'note', filled: { on, text: textOf(those('recall', 'other')) }, ...unsure() });
  return { found, isClear: those('other').length === 0 || found.some(({ kind }) => kind !== 'mileage') || those('filed').length > 0 };
}

const textOf = (items: readonly Item[]): string => items.map(({ text }) => sentenceOf(text)).join('. ').replace(/([.!?])\. /g, '$1 ');

const STATE = / (?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|P[AR]|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])$|, ?[\w|]{1,2}$/;
/** 'Service Facility' is all that some reports tell. */
const ANY_SHOP = /^(?:(?:independent|other|service|repair|dealer|maintenance|inspection) )*(?:source|facility|shop|records?|provider|center)$/i;

function shopIn(source: readonly Bit[]): { filled: object; isHard: boolean } {
  const end = source.findIndex(({ text }, index) => isAddress(text) || BELOW_NAME.test(text) || (index > 0 && (STATE.test(text) || isTown(text, source[index + 1]?.text ?? ''))));
  const own = end < 0 ? source : source.slice(0, end);
  const name = nameOf(withoutTown(withoutVin(own.map(({ text }) => text).join(' ')))).slice(0, 120);
  if (isOffice(name) || isState(name)) return { filled: {}, isHard: false };
  const isNamed = /[a-z]{2}/i.test(name) && !ANY_SHOP.test(name);
  return { filled: { doneBy: 'shop', ...(isNamed && { shop: name }) }, isHard: isNamed && own.some(({ sure }) => sure < READABLE) };
}

/** Leaves out what is said twice, and what is done by now. */
function settled(entries: readonly Listed[], events: readonly Event[]): Listed[] {
  const works = entries.flatMap(({ kind, filled }) => (kind === 'work' ? [filled] : []));
  const fixed = events.filter(({ items }) => items.some(({ topic, text }) => topic === 'work' && /\brecall?s?\b/i.test(text)));
  const numbers = new Set(fixed.flatMap(({ items }) => recallIn(items)?.numbers ?? []));
  const seen = new Set<string>();
  return entries.flatMap((entry): Listed[] => {
    const key = JSON.stringify([entry.kind, entry.filled]);
    if (seen.has(key)) return [];
    seen.add(key);
    if (entry.kind === 'mileage') return works.some(({ on, odometer = 0 }) => on === entry.filled.on && odometer >= entry.filled.odometer) ? [] : [entry];
    if (entry.kind !== 'to-do') return [entry];
    const event = events.find(({ line }) => line.at === entry.line)!;
    if (recallIn(event.items)!.numbers.some((number) => numbers.has(number))) return [];
    // One of them was fixed later, and nobody knows which one.
    const isMaybeDone = fixed.some(({ line, items }) => line.at > entry.line && !recallIn(items));
    return isMaybeDone ? [{ kind: 'note', filled: { text: entry.filled.text }, line: entry.line, ...(entry.car && { car: entry.car }) }] : [entry];
  });
}

/* The car */

const BODY = /\b(?:\d ?(?:dr|doors?|d)|sedan|suv|coupe|wagon|hatchback|convertible|pickup|van|\d\.\d ?l|v\d|gasoline|diesel|hybrid)\b/i;

/** It stands above its VIN: '2015 SUBARU' and below that 'OUTBACK LIMITED'. */
function carOnTop(lines: readonly Line[]): string | undefined {
  const at = lines.findIndex(({ cells }) => cells.some(({ text }) => /^\W*vin\b/i.test(text)));
  const edge = lines[at]?.cells.find(({ text }) => /^\W*vin\b/i.test(text))?.left ?? 0;
  const above = lines.slice(Math.max(0, at - 5), Math.max(0, at)).flatMap(({ page, cells }) => (page === lines[at]!.page ? cells.filter(({ left }) => Math.abs(left - edge) < 0.02).slice(0, 1).map(({ text }) => text) : []));
  const from = above.findLastIndex((text) => /^(?:19|20)\d\d [A-Z]/i.test(text));
  const joined = from < 0 ? undefined : [above[from]!, ...above.slice(from + 1).filter((text) => !BODY.test(text))].join(' ');
  const others = lines.flatMap(({ cells }) => cells.flatMap(({ text }) => /\b(?:19|20)\d\d [A-Z][^:(|,]{3,50}(?=$|[:(|,])/i.exec(text)?.[0] ?? []));
  return [joined, ...others].map((name) => name && called(name)).find(Boolean);
}

function called(name: string): string | undefined {
  const { year, make, model } = readName(withoutVin(name.slice(0, 120)).replace(/ *(?:\bvin\b|…).*$/i, ''));
  // 'CIVIC LX/EX/SI' has every kind that there is.
  const own = model.replace(/ ?\S*\/.*$/, '').trim();
  return year && make && own ? nameFrom({ year, make, model: own }) : undefined;
}
