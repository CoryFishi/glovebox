import { fromKm, toKm } from '../format.ts';
import { arePads, isBrand, mentionsIn, namesPads, namesPart, placesNamed, type Mention } from './job-words.ts';
import type { About, Said, Visit } from './paper.ts';
import { clausesIn } from './visit-clauses.ts';
import { ANY_DAY } from './visit-day.ts';
import { goesOnBehind, isOnlyTires, type Item } from './visit-items.ts';
import { piecesAt, shapeOf, type Line } from './visit-lines.ts';
import type { Amount } from './visit-money.ts';
import { moodsOf, type Mood } from './visit-moods.ts';
import { partOf, STRONG } from './visit-others.ts';
import { isSurelyAddress } from './visit-shop.ts';
import type { Told } from './visit-told.ts';
import type { Heading } from './visit-zones.ts';

/** What owners write down for themselves: '6/7/2026, 151,102 mi: oil change, cabin filter, new wipers'. There, a bare name says that it is new. */

type Car = Visit['car'];

interface Paper {
  lines: readonly Line[];
  items: readonly Item[];
  amounts: readonly Amount[];
  shop: Said<string> | undefined;
}

/** Only somebody who wants to be paid writes these. */
const OFFICIAL = /\b(?:invoice|receipt|estimate|quotation|(?:work|repair|service) order|customer|sub ?total|tax|labou?r|technician|advisor|authoriz\w*|signature|cashier|register|visa|mastercard|debit|thank you|parking|toll|lane|rental)\b/i;
const IN_A_BILL: ReadonlySet<Amount['kind']> = new Set<Amount['kind']>(['before tax', 'tax', 'balance', 'share', 'insured', 'fee']);

export const isNote = ({ lines, items, amounts, shop }: Paper): boolean =>
  !shop && lines.length < 40 && !lines.some(({ text, isPhoto }) => isPhoto || OFFICIAL.test(text) || isSurelyAddress(text)) && !amounts.some(({ kind }) => IN_A_BILL.has(kind)) && !items.some(({ isCharged }) => isCharged);

/** On a form, 'Tires' and 'Lights' stand above what was checked. In a note, that is what is new. */
export const isNamed = ({ item: { text }, zone }: Heading): boolean => zone === 'checks' && !/:\W*$|check|look/i.test(text);

const UNIT = '\\s?(?:miles?|mi|kms?|k)\\b\\.?';
const WHEN = new RegExp(`(?<![\\w$.,/-])(?:${ANY_DAY}|(?:at |@ ?)?(?:\\d{1,3},\\d{3}|\\d{5,6}|\\d{2,3}(?=k\\b))(?:${UNIT})?)(?![\\w/]|[.,-]\\d)`, 'gi');
/** 'cabin filter from RockAuto' */
const SOURCE = /\bfrom \p{Lu}[\p{L}\d’'.&-]+(?: \p{Lu}[\p{L}\d’'.&-]+)?/gu;

const gap = (words: string): string => ' '.repeat(words.length);
const tellsWhen = (text: string): boolean => text.replace(WHEN, '') !== text;

/** The text with a gap of the same size for every day, mileage and name of the car. */
function withoutWhen(text: string, car: Car): string {
  const names = [car?.year, car?.make, car?.model].flatMap((name) => name?.toLowerCase().split(' ') ?? []);
  return text.replace(WHEN, gap).replace(SOURCE, gap).replace(/[\p{L}\d-]+/gu, (word) => (names.includes(word.toLowerCase()) ? gap(word) : word));
}

const NUMBER = new RegExp(`(?<![\\w$.,/-])(?<number>\\d{1,3},\\d{3}|\\d{5,6})(?<unit>${UNIT})?(?![\\w/]|[.,-]\\d)(?!\\s(?:until|to go|left|ago|since|later|more|per|warranty)\\b)`, 'gi');
/** How far something goes, or when it is due. */
const SOMETHING = /\b(?:next|due|until|till|by|before|again|every|good|last(?:ed)?|since|after|warranty|drove|trip|range|rated|old|had|for|per|over|about|around|almost|nearly|left|more|within|interval)\b/i;

/** Nobody knows the miles to the last digit but on the day itself. Plans are for round numbers. */
const isExact = (distance: number): boolean => distance % 500 !== 0;

/** Where the car stood, if the note has only one such number: 'Torrent, 151,102 miles', '6/7/2026 at 151,102 changed the oil', 'Oil change 151,102'. */
export function mileageIn(lines: readonly Line[], known: Said<number> | undefined, { units }: About, car: Car): Said<number> | undefined {
  const all = known?.sure ? [] : lines.flatMap((line) => [...line.text.matchAll(NUMBER)].map(({ index, 0: words, groups }) => ({ place: { line, from: index, to: index + words.length }, number: groups!.number!, unit: groups!.unit?.trim() })));
  const [one] = all;
  if (!one || all.length > 1 || (!one.unit && !one.number.includes(','))) return known;
  const { place: { line, from, to }, number, unit } = one;
  const isEmpty = (text: string) => !/[\p{L}\d]/u.test(withoutWhen(text, car).replace(/\b(?:at|with|mileage|odometer|odo)\W*$/i, ''));
  if (!isEmpty(line.text.slice(0, from)) && (!isEmpty(line.text.slice(to)) || SOMETHING.test(line.text))) return known;
  const value = Number(number.replace(',', ''));
  return { value: toKm(value, unit?.toLowerCase().startsWith('k') ? 'metric' : unit ? 'us' : units), from: piecesAt(one.place), sure: isExact(value) };
}

/** Whether it is written like a log: on a day that has come, and with the miles that the car had then. */
export const isLogged = (on: Said<string> | undefined, odometer: Said<number> | undefined, { today, units }: About): boolean =>
  on !== undefined && on.value <= today && odometer !== undefined && isExact(Math.round(fromKm(odometer.value, units)));

const DEEDS = 'did|done|finished|completed?|changed|replaced|swapped|switched|installed|fitted';
/** Words beside a thing that leave it as it is. */
const LITTLE = new RegExp(`^(?:${[
  DEEDS,
  'and|also|plus|then|after|that|that[’\']s|the|an?|new|brand|both|all|my|our|its?|it[’\']s|one|two|three|four|six|eight|sets?|pairs?|of|front|rear|left|right|upper|lower|inner|outer|driver|passenger|sides?|engine|with|in|on|out|up|for|at|as|i|we|was|were|is|are|been|has|have',
  'got|had|put|went|threw|took|care|finally|just|today|now|again|myself|this|time|same|day|while|too|well|incl|includ(?:ed|ing)|ok|okay|jobs?|work|service|maintenance|change|replacement|oem|aftermarket|genuine|synthetic|full|high|mileage|premium|ceramic|qts?|quarts?|gal|gallons?',
  'rotat(?:ed?|ion)|balanced?|updated?|recharged?|flush(?:ed)?|drain(?:ed)?|(?:re)?fill(?:ed)?|tires?|wheels?|brakes?|pads?|blades?',
].join('|')})$`, 'i');
/** '5W-30', '4.5 qt', '2x' and 'CF10134' */
const SIZE = /^(?:\d{1,2}w-?\d{2}|\d(?:\.\d{1,2})?x?|x\d|[a-z]{1,5}-?\d[\w-]*)$/i;
const DID = new RegExp(`\\b(?:${DEEDS}|took care of|went in|threw in|put in)\\b|[✓✔☑]`, 'i');
/** Alone, these can as well have been filled up or turned. */
const UNSAID = /fluid|^(?:coolant|oil|new-tires|refrigerant|hybrid-coolant)$/;

const isLittle = (text: string): boolean => text.split(/[^\p{L}\d.'’-]+|\.(?!\d)/u).every((word) => !/[\p{L}\d]/u.test(word) || LITTLE.test(word) || SIZE.test(word) || isBrand.test(word.toLowerCase()));

interface Span {
  from: number;
  to: number;
}

interface Clause extends Span {
  words: string;
  /** The line of the item it is in. */
  line: number;
  its: readonly Mention[];
  /** It names something that can be new. */
  isThing: boolean;
  /** Nothing else is said about it. */
  isPlain: boolean;
  /** It stands above others, or in front of them: 'Plans', 'Done: …' */
  isHead: boolean;
}

/** Where a sentence is cut: in front of each line, behind a colon, and between the things of a list. */
function spansOf(text: string, lines: readonly number[]): Span[] {
  const whole = mentionsIn(text);
  const cuts = [...new Set([0, ...lines.filter((at) => !goesOnBehind(text.slice(0, at))), ...[...text.matchAll(/:(?=\s)/g)].map(({ index }) => index + 1), text.length])].sort((a, b) => a - b);
  const all = cuts.slice(0, -1).flatMap((begin, at) => {
    const own = text.slice(begin, cuts[at + 1]);
    let end = 0;
    return clausesIn(own).map((part): Span => {
      const from = own.indexOf(part, end);
      end = from + part.length;
      return { from: begin + from, to: begin + end };
    });
  });
  // 'Oil and filter' is one thing, and so is 'new cabin' with 'filter' in the next line.
  return all.reduce<Span[]>((spans, one) => (spans.length > 0 && whole.some(({ from, to }) => from < one.from && to > one.from) ? [...spans.slice(0, -1), { from: spans.at(-1)!.from, to: one.to }] : [...spans, one]), []);
}

/** The parts of a sentence, each without the marks around it. `starts` is where its lines begin. */
function clausesOf(text: string, starts: readonly number[]): Clause[] {
  const lines = [0, ...starts.filter((at) => at > 0 && at < text.length)];
  const lineAt = (at: number) => lines.findLastIndex((start) => start <= at);
  const spans = spansOf(text, lines);
  return spans.flatMap((span): Clause[] => {
    const from = span.from + /^[^\p{L}\d✓✔☑]*(?:and\s+)?/iu.exec(text.slice(span.from, span.to))![0].length;
    const words = text.slice(from, span.to).replace(/[^\p{L}\d)✓✔☑]+$/u, '');
    if (!words) return [];
    const [its, part] = [mentionsIn(words), partOf(words)];
    const named = [...its, ...placesNamed(words), ...(part ? [{ from: part.from, to: part.from + part.phrase.length }] : [])];
    const isPlain = isLittle(named.reduce((left, one) => left.slice(0, one.from) + ' '.repeat(one.to - one.from) + left.slice(one.to), words));
    const isThing = its.length > 0 || part !== undefined || isOnlyTires(words) || namesPads(words) || (isPlain && namesPart(words));
    const line = lineAt(from);
    const isMarked = /^\s*(?:[-•*·+>]|\d{1,2}[.)])\s/.test(text.slice(lines[line], from));
    const isAlone = !isMarked && spans.filter((one) => lineAt(one.from) === line).length === 1 && words.split(/\s+/).length < 3 && !/\d/.test(words);
    return [{ from, to: from + words.length, words, line, its, isThing, isPlain, isHead: !isThing && (text[from + words.length] === ':' || isAlone) }];
  });
}

type Says = 'done' | 'open' | 'looked';
const DONE_HEAD = new RegExp(`\\b(?:${DEEDS}|new|today|work|jobs?|repairs?|service|maintenance)\\b`, 'i');

/** What a heading says about the things below it. Before the first day it is only a title: 'Garage log' */
function sayingOf({ words, isPlain }: Clause, isBegun: boolean): Says | undefined {
  if (/check|look|inspect|test/i.test(words)) return 'looked';
  if (DONE_HEAD.test(words)) return 'done';
  return isPlain || !isBegun ? undefined : 'open';
}

/** So many bare names can also be a list of what there is to look after. */
const MANY = 8;
const ROTORS = /^\W*(?:(?:new|both|front|rear)\W+)*(?:rotors?|drums?)\W*$/i;
const AGAINST: readonly Mood[] = ['wish', 'not', 'never', 'said', 'before', 'bad'];

/** The same, with each bare name as a sentence of its own. 'done' is among its moods if that is what it means for sure. */
export function noted(told: readonly Told[], car: Car, isLog: boolean): Told[] {
  const isDone = told.some(({ is, moods }) => is === 'did' && moods.has('done'));
  let isBegun = false;
  /** What goes for all lines below, and what only for the rest of a line: 'Plans: cabin filter' */
  let below: Says | undefined;
  let beside: { says: Says; in: Item['parts'][number] | undefined } | undefined;
  const all = told.flatMap((one): Told[] => {
    const { is, zone, moods, item, text } = one;
    const isDeed = is === 'did' && moods.has('done');
    const wasBegun = isBegun;
    isBegun ||= tellsWhen(text);
    // 'Cabin filter later', and in the next line 'wipers'
    if (is === 'wants' && (moods.has('wish') || moods.has('not'))) below = 'open';
    else if (isDeed) below = undefined;
    if ((is !== 'named' && is !== 'did') || (zone && zone !== 'work' && zone !== 'parts') || item.price !== undefined) return [one];
    const plain = withoutWhen(text, car);
    const known = is === 'did' ? mentionsIn(plain).filter(({ how, isVague }) => how !== 'named' && !isVague) : [];
    const found: Told[] = [];
    let [rest, isNew] = [0, false];
    const keep = (to: number) => {
      const from = rest + /^[\s,;&+–-]*(?:and\s+)?/i.exec(text.slice(rest, to))![0].length;
      const words = text.slice(from, to).replace(/(?:\s+and)?[\s,;&+–-]*$/i, '');
      if (/[a-z]{2}/i.test(words)) found.push({ ...one, from: one.from + from, to: one.from + from + words.length, text: words });
    };
    clausesOf(plain, item.parts.map(({ start }) => start - one.from)).forEach((clause, at, clauses) => {
      const { from, to, words, line, its, isThing, isPlain, isHead } = clause;
      const next = clauses[at + 1];
      const place = item.parts.findLast(({ start }) => start <= one.from + from);
      if (beside && beside.in !== place) beside = undefined;
      if (isHead) {
        const says = sayingOf(clause, wasBegun || tellsWhen(text.slice(0, from)) || found.length > 0);
        if (says && next?.line === line) beside = { says, in: place };
        else if (says) [below, beside] = [says, undefined];
      }
      const list = beside?.says ?? below;
      if (!isThing || list === 'looked') return;
      isBegun = true;
      // 'Replaced the alternator' says it all itself.
      if (is === 'did' && (its.some(({ how, isVague }) => how !== 'named' && !isVague) || (its.length === 0 && STRONG.test(shapeOf(words))))) {
        if (line > (clauses[at - 1]?.line ?? line)) {
          keep(from);
          [rest, isNew] = [from, true];
        }
        return;
      }
      const note = (moods: readonly Mood[], more: Partial<Told> = {}) => {
        keep(from);
        rest = to;
        found.push({ ...one, from: one.from + from, to: one.from + to, text: text.slice(from, to), is: 'did', zone: 'note', moods: new Set(moods), ...more });
      };
      const behind = next && !next.isThing ? moodsOf(plain.slice(from, next.to)) : new Set<Mood>();
      if (!DID.test(words) && AGAINST.some((mood) => behind.has(mood))) {
        isNew = true;
        return note(['not'], { is: 'wants', zone });
      }
      // The verb of a list stands in front of it.
      if (isDeed && known.some((mention) => mention.from < to && mention.to > from)) return note(['done']);
      isNew = true;
      const isDid = DID.test(words) || (next !== undefined && !next.isThing && next.isPlain && DID.test(next.words));
      // 'Cabin filter - Dad knows how'
      const isBare = isPlain && (isDid || !next || next.line !== line || next.isThing || next.isPlain);
      const isBelow = list === 'done' || (zone === 'work' && list !== 'open');
      const isMeant = isDid || isBelow || partOf(words) !== undefined || its.some(({ how, job }) => how !== 'named' || !UNSAID.test(job) || (job === 'oil' && /filter/i.test(words)));
      const isListed = isDone && (/^\W*[-•*·+]/.test(item.text) || /^(?:also|plus|new)\b/i.test(words) || /\b(?:and|also|plus)\s*$/i.test(plain.slice(0, from)));
      const isSure = isBare && isMeant && list !== 'open' && !isOnlyTires(words) && (isLog || isDeed || isDid || isBelow || isListed);
      note(isSure ? ['done'] : []);
    });
    if (!isNew) return [one];
    keep(text.length);
    return found;
  });
  const bare = all.filter(({ zone }) => zone === 'note');
  // 'Front pads and rotors': the job of the pads tells it all.
  const hasPads = bare.some(({ text }) => arePads(text) || namesPads(text));
  const kept = all.filter(({ zone, text }) => !(zone === 'note' && hasPads && ROTORS.test(text)));
  return isDone || bare.length < MANY || bare.some(({ text }) => DID.test(text)) ? kept : kept.map((one) => (one.zone === 'note' ? { ...one, moods: new Set() } : one));
}
