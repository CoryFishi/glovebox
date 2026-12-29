import type { JobId } from '../jobs.ts';
import type { Piece } from '../records.ts';
import { jobsWanted, mentionsIn, namesPart, subjectsIn } from './job-words.ts';
import type { About, Visit } from './paper.ts';
import { daysIn } from './visit-day.ts';
import { NOTE_OF, piecesOf, type Item } from './visit-items.ts';
import type { Topic } from './visit-kind.ts';
import { above, before, piecesAt, says, shapeOf, type Line } from './visit-lines.ts';
import { moodsOf, refusalIn } from './visit-moods.ts';
import { isPrivate } from './visit-private.ts';
import { isAbout, isSame } from './visit-same.ts';
import { sentenceOf, sidesOut } from './visit-text.ts';
import { mentionsDeed, NEXT_TIME, type Told } from './visit-told.ts';

/** What the shop wants to do next, what it found worn, and when the car should come back, each thing once. */

type Advice = Visit['advice'][number];

interface Paper {
  lines: readonly Line[];
  told: readonly Told[];
  done: ReadonlySet<JobId>;
  /** What else was done: 'Oxygen sensor replaced'. */
  others: readonly string[];
  topic: Topic | undefined;
}

interface Point {
  texts: string[];
  from: Piece[];
  jobs: readonly JobId[];
  /** Its last sentence. */
  last: Told;
  at: number;
  /** It only says how a thing is, and not that somebody should do something. */
  isFinding: boolean;
  /** When to come back. That counts for what was done today, too. */
  isNext: boolean;
  /** What it costs all in all. Nothing if the parts for it have prices of their own. */
  price?: number | undefined;
  /** It is work with a price. The parts for it can follow. */
  isWork: boolean;
}

export function adviceOf({ lines, told, done, others, topic }: Paper, about: About): Advice[] {
  const points = pointsIn(told, topic);
  const deeds = told.filter(({ is, moods }) => is === 'did' && moods.has('done'));
  const kept = points.filter((point, index) => {
    if (point.isNext) return true;
    if (point.jobs.length > 0 && point.jobs.every((job) => done.has(job) || points.slice(0, index).some((other) => !other.isNext && other.jobs.includes(job)))) return false;
    const text = point.texts.join(' ');
    // What the shop recommended in the morning and then did, or found on one page and repaired on the next.
    const isDone = () => others.some((other) => isAbout(other, text)) || deeds.some((deed) => deed.item.line.page > point.last.item.line.page && isAbout(deed.text, text));
    if (point.jobs.length === 0 && !point.price && !/\$ ?\d/.test(text) && !point.last.moods.has('not') && isDone()) return false;
    if (!point.isFinding) return true;
    // What was broken when the car came in has been repaired, or there is an offer for it.
    return !deeds.some((deed) => deed.section === point.last.section && isAbout(deed.text, text)) && !points.some((other) => other !== point && !other.isFinding && !other.isNext && isAbout(other.texts.join(' '), text));
  });
  const all = onlyOnce(oneNext(kept).flatMap(({ texts, from, jobs, isNext, price }): Advice[] => {
    const text = cleaned(texts, price, about.currency);
    const job = isNext ? jobOfNext(texts.join(' '), jobs, done, topic) : jobs.find((one) => !done.has(one));
    // The phone number of the customer stands next to all kinds of things on a form.
    return text && !isPrivate(text) ? [{ text, ...(job && { job }), from }] : [];
  }));
  const expiry = topic && (topic.job === 'insurance' || topic.job === 'registration' || topic.job === 'inspection') && !all.some(({ text }) => WHEN.test(text) && EXPIRES.test(shapeOf(text))) ? expiryOn(lines, about) : undefined;
  return expiry ? [...all, { ...expiry, job: topic!.job }] : all;
}

/** Copies of a page are in some files. */
const onlyOnce = (all: readonly Advice[]): Advice[] => all.filter(({ text }, at) => all.findIndex((other) => other.text.toLowerCase() === text.toLowerCase()) === at);

/** Some print the day of the next service, its miles and a sentence with both. The sentence is enough, and a day and its miles are one thing. */
function oneNext(points: readonly Point[]): readonly Point[] {
  const next = points.filter(({ isNext, texts }) => isNext && SERVICE.test(shapeOf(texts.join(' '))));
  const hasDay = ({ texts }: Point) => DAY.test(texts.join(' '));
  const hasMiles = ({ texts }: Point) => /\b\d{1,3},?\d{3}\b(?! ?[$€])/.test(texts.join(' ').replace(DAY, ''));
  const isLike = (one: Point, other: Point) => one.jobs.join() === other.jobs.join();
  const whole = next.find((point) => hasDay(point) && hasMiles(point));
  if (whole) return points.filter((point) => point === whole || !next.includes(point) || !isLike(point, whole));
  const [first, second] = next;
  if (!first || !second || next.length > 2 || !isLike(first, second) || hasDay(first) === hasDay(second) || hasMiles(first) === hasMiles(second)) return points;
  return points.flatMap((point) => (point === second ? [] : point === first ? { ...first, texts: [...first.texts, ...second.texts], from: [...first.from, ...second.from] } : point));
}

/** 'We recommend new pads soon' is about the pads in the sentence before it. */
const REFERS = /\b(?:it|its|them|they|these|this|that|both|ones?|again)\b/i;
const PERSON = /\b(?:technician|tech|advisor|adviser|inspector|mechanic|signature|signed|page|installer)\b/i;
const NUTS = /\b(?:lug|wheel) ?nuts?\b|\bre-?torque|\bre-?tighten/i;
const MONTH = '(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*';
const WHEN = new RegExp(
  `\\d[/.-]\\d{1,2}[/.-]\\d{2}|\\b\\d{1,2}/(?:20)?\\d\\d\\b|\\d ?-?${MONTH}|\\b${MONTH}\\.? \\d|\\bin ${MONTH}\\b|\\d,\\d{3}|\\b\\d{4,6}\\b|\\d ?(?:k|mi|miles?|kms?|months?|weeks?|years?|yrs?|days?|%)(?![a-z])|\\b(?:soon|spring|summer|fall|autumn|winter)\\b|\\b(?:two|three|four|five|six|twelve) (?:weeks|months|years|thousand)`, 'i',
);
/** The day or the mileage below a heading like 'Next service'. */
const STRICT = new RegExp(`\\d[/.-]\\d{1,2}[/.-]\\d{2}|\\b(?:0?[1-9]|1[0-2])/(?:20)?(?!32)[2-9]\\d\\b|\\d ?-?${MONTH}|\\b${MONTH}\\.? \\d|\\d,\\d{3}|\\d ?(?:k|mi|miles?|kms?|months?|weeks?|years?|%)(?![a-z])`, 'i');
const DAY = new RegExp(`\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\b${MONTH}\\.? \\d{1,2},? \\d{4}`, 'i');
const COMING = /\b(?:next|again|come (?:back|by|in)|bring (?:it |her |him |the car |your car )?(?:back|in)|return(?! (?:it |car |vehicle |the (?:car|vehicle) )?to (?:the )?(?:cust|customer|owner|client|guest)\b)|see you|stop by)\b/i;
const ADVERT = says('book', 'online', 'www', 'coupon', 'off your', 'off any', 'save', 'free top off', 'call us', 'call', 'if it rains', 'rain check', 'free rewash');
const SERVICE = says('next service', 'next oil', 'service due', 'service is due', 'next scheduled', 'next maintenance', 'maintenance due', 'next visit', 'come back at', 'return at', 'return by', 'see you');

/** 'Advised customer that the exhaust is loose' */
const ADVISED = /^\W*(?:we )?(?:advised|told|informed|notified) (?:the )?(?:customer|cust\.?|owner|client|guest) (?:(?:that|of|about|to) (?=\S)|(?=the\b))/i;
/** Things of a car that no job is about. If a short line says that one of them is broken, somebody should know. */
const THING = /\b(?:(?:skid|license|number) plates?|(?:heat|splash|dust|wind) (?:shields?|guards?)|mud ?flaps?|hub ?caps?|trims?|mou?ldings?|doors?|windows?|seats?|horn|(?:lug|wheel) studs?|hoses?|boots?|axles?|shafts?|manifolds?|pipes?|resonator|straps?|brackets?|hangers?|grille|hood|trunk|hatch|tail ?gate|lift ?gate|fuses?|relays?|tensioners?|pulleys?|condenser|compressor|evaporator|u-?joints?|bearings?|hubs?|seals?|gaskets?|injectors?|valves?|canister|springs?|rims?|(?:sun|moon) ?roof|carpets?|air ?bags?|gauges?|speedometer|radio|speakers?|antenna|cameras?|sensors?|wiring|harness|connectors?|sub ?frame|frame|rockers?|rocker panels?|floor pans?|clutch|pedals?|shifter|engine|motors?|reflectors?|weather ?strip(?:ping|s)?|hitch|cylinders?)\b/i;
/** Whoever finds something says it in a few words. A long sentence tells what was wrong and how it was repaired. */
const isStory = ({ text, moods, zone }: Told): boolean => !moods.has('wish') && !refusalIn(text) && zone !== 'advice' && text.trim().split(/\s+/).length > 20;
/** The number of a job, a part or a mechanic, and the hours it took. */
const CODE = /^\W*(?:\d{5,}|[A-Z\d]{2,4}(?:-[A-Z\d]{2,5}){2}|[A-Z]{1,4}-?\d{4,}[A-Z]?|\d{1,2}\/\d{1,2}\/\d{2,4}(?: \d.*)?)\W*$/;
/** '18-40-207 » REPAIR WINDOW » 20417755 » 12/11/2026 13:00' is a row of a table and nothing that anybody recommends. */
const isRow = ({ text }: Item): boolean => text.split('\t').filter((cell) => CODE.test(cell)).length > 1;

function pointsIn(told: readonly Told[], topic: Topic | undefined): Point[] {
  const points: Point[] = [];
  /** The days that belong to a heading above them. */
  const used = new Set<Told>();
  told.forEach((one, at) => {
    if (used.has(one) || isRow(one.item) || isStory(one)) return;
    // 'Changed oil, front pads worn  59.95': the price is for the oil.
    const price = told.some((other) => other !== one && other.item === one.item && other.is === 'did') ? undefined : one.item.price;
    const point = (text: string, more: Partial<Point> = {}): Point => ({
      texts: [text], from: piecesOf(one.item, one.from, one.to), jobs: wantedBy(text), last: one, at,
      isFinding: one.moods.has('bad') && !one.moods.has('wish') && !one.moods.has('not') && one.zone !== 'advice' && !price, isNext: false, price, isWork: Boolean(price) && mentionsDeed(text), ...more,
    });
    if (one.is === 'next' || (one.is === 'wants' && (COMING.test(one.text) || EXPIRES.test(shapeOf(one.text))) && WHEN.test(one.text) && !one.item.price)) {
      const next = nextFrom(told, at);
      if (next) points.push(point(next.text, { from: next.from, isNext: true }));
      if (next?.value) used.add(next.value);
      return;
    }
    const last = points.at(-1);
    const isNear = last !== undefined && (last.last.item === one.item || last.at >= at - 2);
    const onward = subjectOf(told, at);
    if (onward) points.push(point(onward));
    // 'New wiper blades, set. Offered, customer said no'
    if (one.is === 'none' && last?.last.item === one.item && refusalIn(one.text) && !last.last.moods.has('bad') && !last.last.moods.has('wish')) {
      last.texts.push(one.text);
      last.from.push(...piecesOf(one.item, one.from, one.to));
    }
    if (one.is !== 'wants' || onward) return;
    const text = topic?.job === 'look-over' || topic?.job === 'inspection' || one.zone === 'checks' ? withoutTitle(one.text) : one.text.replace(ADVISED, '');
    const jobs = wantedBy(text);
    const add = (to: Point) => {
      if (to.texts.length > 2) return;
      // Many list it where they looked and once more where they recommend it, with the price.
      if (!to.texts.some((other) => isSame(other, text))) to.texts.push(text);
      to.from.push(...piecesOf(one.item, one.from, one.to));
      Object.assign(to, { last: one, at, price: to.price ?? price, isFinding: to.isFinding && !one.moods.has('wish') && !one.moods.has('not') });
    };
    const isFault = one.moods.has('bad') && (ADVISED.test(one.text) || (THING.test(text) && !mentionsDeed(text) && text.trim().split(/\s+/).length < 7));
    if (jobs.length === 0 && !namesPart(text) && !NUTS.test(text) && !isFault) {
      if (last && isNear && !last.isNext && !PERSON.test(text) && !one.moods.has('terms') && (REFERS.test(text) || /\d/.test(text) || one.moods.has('wish')) && !/:/.test(text)) add(last);
    } else if (last && isNear && !last.isNext && last.jobs.length > 0 && (jobs.length > 0 ? jobs.every((job) => last.jobs.includes(job)) : /\b(?:pads?|rotors?|brakes?|tires?)\b/i.test(text))) add(last);
    // The parts for something that was declined belong to it.
    else if (jobs.length === 0 && one.item.price && last?.isWork && last.last.zone === one.zone && isNear && !mentionsDeed(text)) Object.assign(last, { price: undefined, last: one, at });
    else if (text) points.push(...separate(text.replace(SUFFIX, '')).map((part) => point(part)));
  });
  return points;
}

/** The jobs a sentence wants. 'Air filter dirty, at the next oil change' wants only one. */
function wantedBy(text: string): JobId[] {
  const own = text.replace(NEXT_TIME, '');
  return jobsWanted(namesPart(own) ? own : text).filter((job) => job !== 'look-over');
}

/** 'Wipers are bad and left tail lamp is out' are two things, 'pads and rotors' are one. */
function separate(sentence: string): string[] {
  const text = sentence.replace(/^\W*while [^,]{3,40}, /i, '');
  if (NEXT_TIME.test(text) && namesPart(text.replace(NEXT_TIME, ''))) return [sentence];
  const isOne = (parts: readonly string[]) => new Set(parts.map((part) => wantedBy(part).join())).size < parts.length;
  const list = text.split(/,?\s+(?:and|&)\s+|,\s+/i);
  if (list.length > 1 && list.every((part) => wantedBy(part).length > 0) && !isOne(list)) return list;
  const halves = text.split(/,?\s+(?:and|&)\s+/i);
  const says = (part: string) => mentionsDeed(part) || /\$/.test(part) || [...moodsOf(part)].some((mood) => mood === 'bad' || mood === 'wish' || mood === 'not');
  return halves.length === 2 && halves.every((part) => namesPart(part) && says(part)) && !isOne(halves) ? halves : [sentence];
}

/** The names of some points on a check list sound as if something was wrong: 'Transfer case, visible leaks'. */
const TITLE = /[,(]?\s*(?:\b(?:for|any|signs? of)\s+)?\b(?:visible (?:fluid )?leaks?|(?:or|and|&) (?:other|any) (?:fluid )?leaks?|cracks?(?:,| or| and|\/) ?chips?|chips?(?:,| or| and|\/) ?cracks?|wear patterns?|leaks? (?:or|and) damage|(?:for|signs? of|check for) (?:leaks?|wear|damage|play))\)?/i;

function withoutTitle(text: string): string {
  const found = TITLE.exec(text);
  if (!found) return text;
  const isTrouble = (words: string) => [...moodsOf(words)].some((mood) => mood === 'bad' || mood === 'wish' || mood === 'not');
  const [ahead, after] = [text.slice(0, found.index), text.slice(found.index + found[0].length).trim()];
  if (!isTrouble(`${ahead} ${after}`)) return '';
  return isTrouble(after) && namesPart(after) ? after : `${ahead} ${after}`;
}

/** 'Your battery took a beating. If it cranks slow this fall, get it tested.' The second sentence says what to do, but only the first one with what. */
function subjectOf(told: readonly Told[], at: number): string | undefined {
  const [one, over] = [told[at]!, told[at - 1]];
  if (!over || over.item.line.page !== one.item.line.page || over.section !== one.section || namesPart(one.text) || !REFERS.test(one.text.replace(ADVISED, '')) || over.is === 'wants' || over.is === 'next' || over.is === 'none') return undefined;
  const isAdvice = one.is === 'wants' || (one.is === 'none' && /^\W*if (?:it|they)\b.*\b(?:get|have|bring|come|take)\b/i.test(one.text));
  const named = mentionsIn(over.text);
  const [first, ...others] = named.length > 0 ? named : subjectsIn(over.text);
  if (!isAdvice || !first || others.some(({ job }) => job !== first.job)) return undefined;
  return `${over.text.slice(first.from, first.to)}: ${one.text}`;
}

/** Everything that says when to come back: the sentence itself, or a heading with the day below it. */
function nextFrom(told: readonly Told[], at: number): { text: string; from: Piece[]; value?: Told } | undefined {
  const one = told[at]!;
  if (ADVERT.test(shapeOf(one.text))) return undefined;
  const own = piecesOf(one.item, one.from, one.to);
  const { line, left, right } = one.item;
  const near = (from: number) => told.slice(at + 1).filter(({ item }) => item.line.page === line.page && item.line.at - line.at <= from);
  if (WHEN.test(one.text)) {
    // 'DUE AT 141,622 MILES OR MONTH', and beside it '02 DAY 17 YEAR 25'
    const end = one.item.parts.at(-1)!.place;
    const rest = /\bmonth$/i.test(one.text) ? (/^(?:\W+(?:\d+|day|year)\b)+/i.exec(end.line.text.slice(end.to))?.[0] ?? '') : '';
    const text = `${one.text}${rest}`.replace(/\bmonth\W+(\d{1,2})\W+day\W+(\d{1,2})\W+year\W+(\d{2,4})\b/i, '$1/$2/$3').replace(/\s+or month\b\D*$/i, '');
    return { text, from: rest ? [...own, ...piecesAt({ line: end.line, from: end.to, to: end.to + rest.length })] : own };
  }
  const value = near(8).find(({ text, item, is }) =>
    is !== 'none' && STRICT.test(text) && text.length < 90 && (!namesPart(text) || /\b(?:oil life|display|minder|monitor)\b/i.test(text)) && !isPrivate(text) && item.price === undefined && (item.line === line || (item.left > left - 0.06 && item.left < Math.max(right, left + 0.12))));
  if (!value) return undefined;
  const heading = one.text.replace(/[\s.,:*_-]+$/, '');
  return { text: `${heading} ${value.text.replace(/^(?:When|At|By|In|On|Or|After)\b/, (word) => word.toLowerCase())}`, from: [...own, ...piecesOf(value.item, value.from, value.to)], value };
}

function jobOfNext(text: string, jobs: readonly JobId[], done: ReadonlySet<JobId>, topic: Topic | undefined): JobId | undefined {
  if (jobs.length === 1) return jobs[0];
  if (topic && topic.job !== 'look-over' && topic.job !== 'battery-check') return topic.job;
  // Whoever changes the oil means the next time by 'next service'.
  return jobs.length === 0 && done.has('oil') && SERVICE.test(shapeOf(text)) ? 'oil' : undefined;
}

const EXPIRES = says('expires', 'expire', 'expiration', 'expiration date', 'exp date', 'valid through', 'valid until', 'valid thru', 'good through', 'good until', 'next inspection', 'inspection due', 'renew by', 'next test');

/** Until when a card or a sticker is good. */
function expiryOn(lines: readonly Line[], about: About): Pick<Advice, 'text' | 'from'> | undefined {
  const days = daysIn(lines, about).filter((day) => day.value > '2000' && [before(day), above(lines, day)].some((label) => label && EXPIRES.test(label.shape)));
  const [last] = days.sort((a, b) => b.value.localeCompare(a.value));
  return last && { text: `Expires ${last.line.text.slice(last.from, last.to)}`, from: piecesAt(last) };
}

const PREFIX = /^(?:\W+|(?:and|but)(?=\s)|(?:red|yellow|amber|orange|decl(?:ined)?|deferred|rec|notes?|advisor(?:y|ies)|inspector remarks|remarks?|comments?|advisor note|\d{1,2}[.)])(?![a-z])[:\-–»\s]*)+/i;
const SUFFIX = /[,;]?\s*(?:told (?:the )?(?:customer|owner)|advised (?:the )?(?:customer|owner)|(?:customer|owner) (?:advised|notified|informed)|whichever (?:comes|is|occurs) first|ask for an appointment|call for an appointment|call us (?:when|once|if) you(?: are|[’']re) ready|don[’']t forget(?: it)?|please)[.!]?$/i;
const SIGNS: Readonly<Record<string, string>> = { USD: '$', CAD: '$', AUD: '$', GBP: '£', EUR: '€' };

/** Short, and in the words of the paper. */
function cleaned(texts: readonly string[], price: number | undefined, currency: string): string {
  const parts = texts.map((text) => {
    const plain = text.replace(NOTE_OF, '').replace(/^\d{1,2}\t/, '').replace(PREFIX, '').replace(/\s*\t\s*/g, ', ').replace(SUFFIX, '').replace(SUFFIX, '').replace(/[\s”"]+$/, '');
    return sentenceOf(sidesOut(plain)).replace(/\b(?:DECLINED|DEFERRED|RECOMMENDED|CHECKED|DIRTY|WORN|DUE|SOON|LOW|BAD)\b/g, (word) => word.toLowerCase());
  });
  const text = parts.filter(Boolean).map((part, index) => (index < parts.length - 1 && !/[.!?]$/.test(part) ? `${part}.` : part)).join(' ').replace(/[\s,;:]+$/, '');
  const sign = SIGNS[currency];
  const priced = price && price > 0 && sign && !text.includes(sign) ? `${text.replace(/\.$/, '')}, ${sign}${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : text;
  return priced.length > 160 ? `${priced.slice(0, 157).replace(/\s+\S*$/, '')} …` : priced;
}
