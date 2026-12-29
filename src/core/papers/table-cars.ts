import { nameFrom, readName } from '../name.ts';
import { dayOf, monthIn } from './table-days.ts';
import { isAmount } from './table-numbers.ts';
import { namesThing, upper } from './table-title.ts';
import { isWork } from './table-work.ts';
import { carOn } from './visit-car.ts';
import { linesOf } from './visit-lines.ts';

/** What people call the cars in their files: '2012 Honda Civic', 'Civic', 'Dad’s truck', 'Car #2'. */

export interface Called {
  name: string;
  /** A `kind` such as 'Truck' tells cars apart, but it is no name. A `make` can also be the dealer, and `maybe` can be anything: 'Betsy', 'Before the move' */
  is: 'car' | 'kind' | 'make' | 'maybe';
}

/** Words in the titles of any list about a car. With others, the year next to them can be that of the car: '2012 Prius' */
const PLAIN = /\b(?:year|fy|cy|the|my|our|this|cars?|auto|automotive|vehicles?|trucks?|van|family|household|maint\w*|services?|servicing|repairs?|work|upkeep|expenses?|costs?|spending|money|budget|logs?|(?:log ?)?book|records?|history|list|notes?|fuel|gas|gasoline|charging|mileage|miles|entries|stuff|things|jobs?|continued|cont|so far|and|for|of|in|from|all|season|sheet|begins?|starts?|track(?:er|ing)|planner|template|overview|summary|schedule|details|info|legend)\b/gi;
export const isPlain = (text: string): boolean => !/[\p{L}\d]/u.test(text.replace(PLAIN, ''));
const isAbout = (text: string): boolean => isWork(text) || namesThing(text);
/** Sheets that are called 'Fill-ups', 'Tires', '2023' or 'Sheet2' don't say a word about whose they are. */
export const isNoName = (text: string): boolean => isPlain(text.replace(/\b(?:sheet|table|page) ?\d+\b|\b(?:19|20)\d\d\b|\bfill\W?ups?\b|\b(?:data|exports?)\b/gi, '')) || isAbout(text);
export const squash = (text: string): string => text.toLowerCase().replace(/[^a-z\d]/g, '');

/* The car somewhere in a title */

/** 'Toyota of Springfield' and 'Honda Service' work on cars. */
export const SELLER = /^(?:of|auto\w*|motors?|service|dealer\w*|center|sales|parts|store|shop|garage)\b/i;
const AFTER_NAME = /\s*(?:\s[-–—](?=\s|$)|[|:,(;]|\b(?:maint\w*|service|repairs?|log|records?|history|fuel|gas|charging|mileage|expenses?|costs?|vin|plate|since|bought|purchased|spread ?sheet|notes?|stuff|(?<!town )and|(?![1-5]500\b)\d{4,})\b).*$/i;
/** 'Civic & F-150', but not 'Town & Country' */
const BOTH = /(?<!\btown)\s*(?:\band\b|[&+/,;]|\bvs\b)\s*/i;
const isSeveral = (text: string): boolean => {
  const pieces = text.split(BOTH);
  return pieces.length > 1 && pieces.filter((piece) => ['car', 'kind'].includes(partIn(piece)?.is ?? '')).length > 1;
};

/** `undefined` if there are two of them. Nothing that is longer than a line is one. */
export function carIn(text: string): string | undefined {
  if (text.length > 150 || isSeveral(text)) return undefined;
  for (const { index } of text.matchAll(/(?<![\w'’])\w/g)) {
    const car = readName(text.slice(index)).make && carAt(text.slice(index));
    if (!car) continue;
    // 'Subaru Outback 2016' and '02 Buick LeSabre'
    const behind = /^\W*((?:19|20)\d\d)\b/.exec(car.rest)?.[1];
    const short = /(?:^|[^\d/.-])(\d\d) $/.exec(text.slice(0, index))?.[1];
    const year = behind ?? (short && String(Number(short) + (Number(short) > 60 ? 1900 : 2000)));
    return year && !/^\d{4} /.test(car.name) ? `${year} ${car.name}` : car.name;
  }
  // '2012 Prius repairs': behind a year, a model is a car even without its make.
  const [dated] = /(?<![\d/.-])(?:19|20)\d\d +\S.*$/.exec(text) ?? [];
  return dated && carAt(dated)?.name;
}

/** The car that a text begins with, and what stands behind it: 'Honda Civic LX' and 'oil changes' */
function carAt(text: string): { name: string; rest: string } | undefined {
  const { year, make, model } = readName(text);
  const name = make ? model.replace(/['’]s\b.*$/, '').replace(AFTER_NAME, '').trim() : model;
  if (make && (!name || SELLER.test(name))) return undefined;
  const known = modelAt(name);
  // Seat and Smart build cars, but 'Seat covers' and 'Smart key' are something else.
  if (!known && (!make || isAbout(text) || /^\p{Ll}/u.test(name))) return undefined;
  const trim = known ? trimIn(known.rest) : '';
  const own = known ? [make ? name.slice(0, name.length - known.rest.length).trim() : known.model, trim].filter(Boolean).join(' ') : name;
  return { name: [year, make, own].filter(Boolean).join(' '), rest: `${known?.rest.slice(trim.length) ?? ''}${model.slice(name.length)}`.trim() };
}

/** The model that a text begins with, and what stands behind it: 'F-150' and 'XLT' */
function modelAt(text: string): { model: string; rest: string } | undefined {
  const model = carOn(linesOf([{ page: 0, text: `Vehicle: ${text}`, pieces: [] }]))?.model;
  // '500 miles' and '2500' are no cars.
  if (!model || !/[a-z]/i.test(model)) return undefined;
  const words = text.split(' ');
  const last = words.findIndex((_, index) => squash(words.slice(0, index + 1).join('')) === squash(model));
  return last < 0 ? undefined : { model, rest: words.slice(last + 1).join(' ') };
}

const TRIM = /^(?:(?!(?![1-5]500$)\d{4,}$)[A-Z\d][\w.+-]*|sedan|coupe|wagon|hatch(?:back)?|hybrid|convertible|[af4]wd|4x4|diesel|turbo)$/;
const HAPPENED = /^(?:sold|bought|purchased|traded|total\w*|died|dead|gone|here|now|only|ends?|ended)$/i;
/** 'EX-L V6', but not 'Oil Changes' */
function trimIn(rest: string): string {
  if (isAbout(rest)) return '';
  const words = rest.split(' ');
  const end = words.findIndex((word) => !TRIM.test(word) || isPlain(word) || HAPPENED.test(word));
  return words.slice(0, end < 0 ? words.length : end).join(' ');
}

/** 'Honda Civic', or only 'Civic' */
export const isCarName = (text: string): boolean => readName(text).make !== null || modelAt(text) !== undefined;
/** 'F-150' looks like a number with a word next to it. */
export const isModel = (text: string): boolean => /^[a-z]/i.test(text) && text.length < 20 && modelAt(text)?.rest === '';

/** '2015 Honda Pilot' for '2015 Honda Pilot EX', as every other paper has it. */
export function withoutTrim(name: string): string {
  const { year, make, model } = readName(name);
  return nameFrom({ year: year ?? undefined, make: make ?? undefined, model: modelAt(model)?.model ?? model });
}

/* A text that is nothing but a name */

/** What stands in front of a car to tell it from the others. */
const WHICH = /^(?:the|my|our|your|his|her|their|old|new|other|first|second|third|1st|2nd|3rd|big|small|little|main|spare|daily|work|company|family|farm|project|winter|summer|red|blue|black|white|silver|gr[ae]y|green|gold|tan|brown|beige|maroon|orange|yellow|[\p{L}.-]+['’]s|\p{L}+s['’])$/iu;
const KIND = /^(?:car|truck|van|mini[- ]?van|suv|pick[- ]?up(?: truck)?|wagon|sedan|coupe|convertible|hatchback|motor[- ]?(?:cycle|bike|home)|bike|scooter|trailer|camper|rv|beater|commuter)$/i;
const NUMBERED = /^(?:car|truck|van|vehicle|unit|auto|bike) ?(?:#|no\.? ?)?(?:\d{1,5}|[a-d])$/i;
const OWNED = /^(?:his|hers|mine|yours|theirs|\p{L}+['’]s)$/iu;
/** Models that are also things in a car or in a shop. */
const COMMON = /^(?:spark|pilot|bolt|volt|flex|relay|edge|express|fit|focus|compass|transit|element|charger|leaf|neon|laser|accent|contour)\b/i;
const isMake = (text: string): boolean => /^\p{L}/u.test(text) && readName(`${text} x`).make?.length === text.length;
/** 'My car' can be any of them. */
export const isAnyCar = (name: string): boolean => /^(?:(?:the|my|our) )?car$/i.test(name);

const RANKS: readonly Called['is'][] = ['car', 'kind', 'make', 'maybe'];
/** What else stands next to a name, but isn't part of it. */
const BESIDE = /^(?:(?:plate|tag|vin|owner|driver|engine|tires?|purchased?|bought|since|miles|mileage|odometer)\b.*|…\w{4})$/i;

/** The car, if a text is nothing but what somebody could call it. */
export function calledIn(text: string): Called | undefined {
  const whole = text.replace(/^(?:#?\d{1,2}[.)]|[-–—•*])\s+/, '').replace(/[\s:;.,–—-]+$/, '');
  const isNumber = isAmount(whole) && !isModel(whole) && !NUMBERED.test(whole);
  if (whole.length > 60 || !/\p{L}/u.test(whole) || isNumber || dayOf(whole) !== null || monthIn(whole) || isSeveral(whole)) return undefined;
  const parts = whole.split(/\s+[-–—|/]\s+|\s*[:;|,()]\s*/).filter(Boolean);
  const read = parts.map((part) => ({ part, called: BESIDE.test(part) ? undefined : partIn(part) }));
  const best = RANKS.map((rank) => read.find(({ called }) => called?.is === rank)?.called).find(Boolean);
  if (!best || read.filter(({ called }) => called?.is === 'car').length > 1) return undefined;
  // 'Civic - oil changes' has the name of the car in it, but 'Maya - Corolla' and 'Civic (blue)' are its name.
  const own = read.filter(({ part, called }) => called === best || (part.split(/\s+/).length < 3 && !/\d/.test(part) && !isPlain(part) && !isAbout(part) && !BESIDE.test(part)));
  return own.length === 1 ? best : { name: upper(own.length === parts.length ? whole : own.map(({ part }) => part).join(' - ')), is: best.is };
}

/** 'Sam’s Civic LX maintenance' */
function partIn(part: string): Called | undefined {
  const all = part.split(/\s+/);
  const words = [...all];
  const isLoose = (word: string) => isPlain(word) && !KIND.test(word);
  while (words.length > 1 && isLoose(words.at(-1)!)) words.pop();
  const isCut = words.length < all.length;
  while (words.length > 1 && isLoose(words[0]!) && !WHICH.test(words[0]!)) words.shift();
  const from = words.findIndex((word, index) => !WHICH.test(word) || index === words.length - 1);
  const core = words.slice(from).join(' ').replace(/^(\D.*) ((?:19|20)\d\d)$/, '$2 $1');
  const as = (is: Called['is'], name = core): Called => ({ name: upper([...words.slice(0, from), name].join(' ').replace(/^(?:the|my|our) (?!car$)/i, '')), is });
  if (NUMBERED.test(part)) return { name: upper(part), is: 'kind' };
  // 'Car maintenance' is what half of all lists are called.
  if (KIND.test(core)) return isCut && isAnyCar(as('kind').name) ? undefined : as('kind');
  if (OWNED.test(core)) return as('kind');
  const bare = core.replace(/^(?:19|20)\d\d (?=\D)/, '');
  if (isMake(bare)) return as(bare === core ? 'make' : 'kind');
  const isThing = COMMON.test(bare) && (namesThing(bare) || !isPlain(bare.replace(COMMON, '')));
  const car = isThing ? undefined : carAt(core);
  if (car && (isPlain(car.rest) || isAbout(car.rest) || BESIDE.test(car.rest))) return as('car', car.name);
  // '02 Buick LeSabre'
  if (/^['’]?\d\d \p{L}/u.test(core) && carIn(core)) return as('car', carIn(core));
  const [first = '', ...others] = bare.split(' ');
  if (isMake(first)) return isAbout(others.join(' ')) ? as('make', first) : undefined;
  return couldName(bare) && !SHOP.test(part) ? as('maybe', words.slice(from).join(' ')) : undefined;
}

/** The same for a cell in which people otherwise write what was done. There, a charger is a thing, and nobody is called Betsy unless days follow. */
export function calledAmongWords(text: string, isAboveDays: boolean): Called | undefined {
  const called = calledIn(text);
  if (called?.is === 'maybe' || called?.is === 'make') return isAboveDays && /^\p{Lu}\S*(?: \p{Lu}\S*)?$/u.test(text) ? called : undefined;
  return (called?.is === 'car' && !COMMON.test(text)) || (called?.is === 'kind' && squash(text).endsWith(squash(called.name))) ? called : undefined;
}

/** What people also write above a group of lines about one and the same car. */
const GROUPS = new Set(`misc miscellaneous other others general routine regular scheduled unscheduled planned unplanned unexpected emergency emergencies major minor big small little large bigger smaller stuff things items
under warranty out of pocket paid unpaid free by at the for and to on my in or diy dealer dealership shop shops mechanic home garage me myself self exterior interior inside outside electrical mechanical fluids cosmetic body front rear
safety preventive preventative before after new old done completed finished current past previous history fees taxes tax accessories upgrades mods modifications consumables supplies tools spring summer fall autumn winter owner first second
prior everything else insurance registration total totals`.split(/\s+/));
/** Whether a heading only says what kind of lines stand below it. */
export const isGroup = (text: string): boolean => (text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).every((word) => GROUPS.has(word) || isPlain(word));

const SHOP = /\b(?:auto|motors?|garage|shop|lube|dealer(?:ship)?|center|express)$/i;
/** 'Jiffy Lube', but not 'Oil and lube' */
export const isShop = (text: string): boolean => SHOP.test(text) && text.split(' ').every((word) => /^\p{Lu}/u.test(word));
/** 'Betsy' can be a car, but only the lines below it can tell. */
const couldName = (text: string): boolean =>
  text.length < 40 && /\p{L}{2}/u.test(text) && text.split(/\s+/).length < 5 && !isGroup(text) && !isAbout(text) && !isAmount(text) && dayOf(text) === null && !text.split(/\s+/).some((word) => HAPPENED.test(word)) && !/[?!]|\p{Sc}/u.test(text);

/* Lines and titles around a table */

/** `words` is a name without a label, and `other` is what the log knows by itself or doesn't need. */
type Said = 'name' | 'words' | 'year' | 'make' | 'model' | 'other';
export type Card = ReadonlyMap<Said, string>;
const LABELS: readonly [field: Said, is: RegExp][] = [
  ['name', /^(?:(?:vehicle|car|truck|auto|automobile|van)(?: ?(?:#|no\.? ?)?\d{1,2})?(?: name)?|name of (?:the )?(?:car|vehicle))$/i],
  ['year', /^(?:(?:model|vehicle) )?year$/i],
  ['make', /^(?:make|manufacturer)$/i],
  ['model', /^(?:make (?:and|&|\/) ?)?model$/i],
  ['other', /^(?:(?:(?:license|licence) )?(?:plate|tag)(?: ?(?:#|no\.?|number))?|license|licence|lic|vin(?: ?(?:#|no\.?|number))?|trim|colou?r|owner|driver)$/i],
];
const LOOKS = /^(?:(?:19|20)\d\d|red|blue|black|white|silver|gr[ae]y|green|gold|tan|brown|beige|maroon|orange|yellow|…\w{4})$/i;
const fieldOf = (label: string): Said | undefined => LABELS.find(([, is]) => is.test(label.replace(/\s*:$/, '')))?.[0];

/** What a line tells about a car, if it is about nothing else: 'Vehicle:' next to 'Betsy', or 'Civic' next to 'Plate: ABC-1234'. */
export function cardOn(cells: readonly string[]): Card | undefined {
  const all = cells.filter(Boolean);
  if (all.length > 12) return undefined;
  const card = new Map<Said, string>();
  const words: string[] = [];
  for (let index = 0; index < all.length; index += 1) {
    const cell = all[index]!;
    const [, label = cell, own = ''] = /^([^:]{2,22}):\s*(\S.*)$/.exec(cell) ?? [];
    const field = fieldOf(label);
    const value = own || all[index + 1] || '';
    // 'Truck' next to 'Plate: ABC-1234' is a name itself.
    if (field && (field !== 'name' || cell !== label || !KIND.test(cell) || isNamed(cell, value))) {
      if (!own) index += 1;
      const fits = field === 'name' ? isNamed(cell, value) : field === 'year' ? /^(?:19|20)\d\d$/.test(value) : value !== '' && !fieldOf(value) && !/\p{Sc}|\.\d\d$/u.test(value);
      if (!fits) return undefined;
      card.set(field, value);
    } else if (LOOKS.test(cell) && index > 0) {
      card.set('other', cell);
    } else {
      if (card.size > 0 || (isPlain(cell) && calledIn(cell)?.is !== 'kind')) return undefined;
      words.push(cell);
    }
  }
  if (words.length === 0) return card.size > 0 ? card : undefined;
  const name = words.join(' ');
  const called = calledIn(name);
  // '2012', 'Honda' and 'Civic' are one name, but 'Civic' next to 'Oil change' is a line about work, and 'Betsy' next to 'Blue' are two cars.
  const isWhole = words.length === 1 || (called?.is === 'car' && squash(called.name) === squash(name));
  return all.length > 1 && !card.has('name') && isWhole ? card.set('words', name) : undefined;
}

/** 'Vehicle' next to 'Betsy'. But 'Car' next to 'Truck' are two of them, and 'Auto' next to 'Insurance' is none. */
function isNamed(label: string, value: string): boolean {
  const is = calledIn(value)?.is;
  return is !== undefined && (is === 'car' || label.includes(':') || !KIND.test(label));
}

/** The car that such lines are about. `null` if they don't name it, and `undefined` if they are about something else. */
export function calledBy(card: Card): Called | null | undefined {
  const [model, name] = [card.get('model'), card.get('name') ?? card.get('words')];
  if (model) {
    const full = nameFrom({ year: card.get('year'), make: card.get('make'), model });
    return isCarName(full) ? { name: full, is: 'car' } : undefined;
  }
  if (!name) return null;
  const called = calledIn(name);
  // Nobody puts a label or a plate next to a dealer.
  if (called && (card.has('name') || card.has('other'))) return { ...called, is: called.is === 'maybe' ? 'car' : called.is === 'make' ? 'kind' : called.is };
  return called?.is === 'maybe' ? undefined : called;
}

/** What the titles of a table call its car. The last one is the closest. */
export function calledAbove(titles: readonly string[]): Called | undefined {
  const byLabels = calledBy(new Map(titles.flatMap((title) => [...(cardOn([title]) ?? [])])));
  if (byLabels) return byLabels;
  const all = titles.flatMap((title): Called[] => {
    const [called, car] = [calledIn(title), carIn(title)];
    // 'Kim’s Honda Accord' says more than 'Honda Accord'.
    return car && !(called?.is === 'car' && called.name.endsWith(car)) ? [{ name: car, is: 'car' }] : called ? [called] : [];
  });
  return RANKS.map((rank) => all.findLast(({ is }) => is === rank)).find(Boolean);
}

/** Whether two names are those of the same car: 'Civic' and '2012 Honda Civic' */
export function isSameCar(one: string, other: string): boolean {
  const [a, b] = [one, other].map((name) => {
    const { year, make, model } = readName(name);
    const known = modelAt(model);
    return { model: squash(known?.model ?? model), others: [year, make, known?.rest] };
  }) as [{ model: string; others: (string | null | undefined)[] }, { model: string; others: (string | null | undefined)[] }];
  return a.model === b.model && a.others.every((mine, index) => !mine || !b.others[index] || squash(mine) === squash(b.others[index]));
}
