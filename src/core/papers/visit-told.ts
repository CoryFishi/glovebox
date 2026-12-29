import type { JobId } from '../jobs.ts';
import { jobsWanted, lastNamed, mentionsIn, namesAnyPart, namesPart, partsNamed } from './job-words.ts';
import type { Zone } from './visit-headings.ts';
import { goesOnBehind, isStart, type Item } from './visit-items.ts';
import { says, shapeOf } from './visit-lines.ts';
import { isGreeting, moodsOf, refusalIn, type Mood } from './visit-moods.ts';
import { withoutPast, type Stay } from './visit-past.ts';

/** Goes through a paper sentence by sentence and tells what was done from what was only talked about. */

export interface Told {
  item: Item;
  /** The part of the item's text it is about. */
  from: number;
  to: number;
  text: string;
  /**
   * `did`: it was done or charged. `looked`: it was only looked at. `wants`: it is worn, recommended or declined. `next`: when to come back.
   * `named`: nothing tells but the place where it stands. `none`: small print, what the customer said, or what wasn't there.
   */
  is: 'did' | 'looked' | 'wants' | 'next' | 'named' | 'none';
  moods: ReadonlySet<Mood>;
  zone: Zone | undefined;
  /** Which part of the invoice it is in: 'JOB# 2', or 'B' with everything below it. */
  section: number;
  /** That part names the mechanic who has worked on it. */
  isWorked: boolean;
}

interface Span {
  from: number;
  to: number;
}

/** After these, a dot is no end: 'No. 5', 'approx. 5 qt.' */
const SHORT = /(?:^|[\s(.])(?:nos?|dr|mrs?|ms|st|ave|rd|blvd|ln|approx|appr|qts?|gal|ft|lbs?|oz|pts?|ea|pcs?|pkg|qty|sz|est|incl|inc|vs|cust|veh|trans|eng|sync|syn|synth|conv|prem|std|rec|repl|insp|chk|adj|temp|max|min|fl|fwd|frt|pass|drv|hrs?|sec|mi|ext|int|assy|w|(?<!\d\s?)[a-z])$|(?:^|\s)\d{1,2}$|[,-] ?(?:[lr]\.? ?)?(?:fr|rr)$/i;

/** The same text without what comes behind its first full stop. */
export function firstSentence(text: string): string {
  const end = [...text.matchAll(/[.!?](?=\s+\S)/g)].find(({ index }) => !SHORT.test(text.slice(0, index)));
  return end ? text.slice(0, end.index) : text;
}

/** Also without the space behind it: 'dying.If it cranks' and 'TOPPED OFF FLUIDS.REAR TIRES 4/32'. */
const ENDS = /[.!?](?=["”’)]?\s+[^a-z\s]|(?<=[a-z]{2}[.!?]{1,2})[A-Z][a-z]|(?<=[A-Z]{4}\.)[A-Z]{3})|(?<=\S)\s+[•·]\s|;\s|\t(?=[-•*]\s)/g;
const ADDRESS = /@|\/|www|\.(?:com|net|org|biz|info|example|us|ca|de)\b/i;
/** Without a thing behind it, that's no sentence: 'ROTATE TIRES, INSPECT.FRONT AND REAR BRAKES'. */
const UNDONE = /(?:^|[,;&]|\band)\W*(?:inspect|check|test|install|remove|rotate|balance)$/i;
/** The last letter of a word can stand alone: 'dyin g. If it cranks', '3 m m. Have them checked'. */
const TORN = /(?:[a-z]{3}|\d ?m) [a-z]$/;
/** Whether a dot belongs to a short word or an address, and ends nothing. */
function isInside(text: string, at: number): boolean {
  const [before, behind] = [text.slice(0, at), text.slice(at)];
  if (/^\.[A-Za-z]/.test(behind)) return UNDONE.test(before) || /^\.(?:and|or|of|with)\b/i.test(behind) || ADDRESS.test(/\S*$/.exec(before)![0] + /^\S*/.exec(behind)![0]) || SHORT.test(before);
  return SHORT.test(before) && !(TORN.test(before) && /^\.\s+[A-Z][a-z]/.test(behind));
}

/** In a note, 'cabin filter later' can stand below 'changed the oil' without a dot between them. */
function saysItsOwn(before: string, line: string): boolean {
  if (!/^[a-z]/.test(line) || goesOnBehind(before) || !namesPart(line)) return false;
  const [last, own] = [before, line].map((words) => moodsOf(words)) as [Set<Mood>, Set<Mood>];
  if (last.has('terms') || last.has('said')) return false;
  // Above it stands only when it was and what it cost.
  if (last.size === 0 && !namesPart(before) && (/\d/.test(before) || /^\W*(?:spent|paid|cost)\b/i.test(before))) return true;
  const isOpen = (moods: ReadonlySet<Mood>) => moods.has('wish') || moods.has('not') || moods.has('never');
  if (isOpen(own)) return !isOpen(last);
  return namesPart(before) && (isOpen(last) || (last.has('fine') && own.has('done')));
}

/** Where the sentences of a text begin and end. */
function sentencesOf({ text, parts, price }: Item): Span[] {
  // 'TIRE PACKAGE - MOUNT. VALVE STEM, BALANCE  80.00': one thing with one price, and the dot was a comma.
  if (price !== undefined && parts.length === 1 && !/[a-z]{2}/.test(text) && moodsOf(text).size === 0) return [{ from: 0, to: text.length }];
  const ends: number[] = [];
  for (const { index } of text.matchAll(ENDS)) if (text[index] !== '.' || !isInside(text, index)) ends.push(index + 1);
  // 'CUSTOMER STATES NOISE FROM FRONT' has no full stop, but what the mechanic did begins in a new line. So does what was found under 'INSPECTION'.
  for (const [place, { start }] of parts.slice(1).entries()) {
    const before = text.slice(Math.max(0, ...ends.filter((end) => end < start)), start);
    const isSaid = isDeedFirst(text.slice(start)) && moodsOf(before).has('said');
    if (isSaid || saysItsOwn(text.slice(Math.max(0, parts[place]!.start, ...ends.filter((end) => end < start)), start), text.slice(start, parts[place + 2]?.start)) || (mentionsIn(before).some(({ job }) => job === 'look-over') && mentionsIn(before).length === 1)) ends.push(start);
  }
  return spans(text, ends);
}

function spans(text: string, ends: readonly number[], base = 0): Span[] {
  const all = [...new Set([0, ...ends, text.length])].sort((a, b) => a - b);
  return all.slice(0, -1).flatMap((from, index) => {
    const part = text.slice(from, all[index + 1]);
    const lead = part.length - part.trimStart().length;
    return part.trim() ? [{ from: base + from + lead, to: base + from + lead + part.trim().length }] : [];
  });
}

/** 'Replaced', 'Was replaced' and '5214 REPLACED' at the very beginning. */
export const isDeedFirst = (text: string): boolean => moodsOf(/^\W*(?:\d+\s+)?(?:(?:we|was|were|has been|have been)\s+)?[A-Za-z&/]+(?:\s+(?:a\s+new|(?:it|them|all|both)\s+(?:up|to)|off|up|out|in|on|drove|to))?/i.exec(text)?.[0] ?? '').has('done');

interface Clause {
  span: Span;
  is: Told['is'];
  moods: Set<Mood>;
}

/** What a sentence is about when it sounds like this. */
function meaning(moods: ReadonlySet<Mood>, isPriced: boolean): Told['is'] {
  const has = (...some: Mood[]) => some.some((mood) => moods.has(mood));
  if (has('said') || (has('terms') && !isPriced) || has('never', 'before')) return 'none';
  if (has('not')) return 'wants';
  if (has('done')) return 'did';
  if (has('wish', 'bad')) return 'wants';
  return has('looked', 'fine') ? 'looked' : 'named';
}

/** What is said about the thing in front of it: 'tires need to be replaced', 'new tires recommended', 'front pads worn'. */
const ABOUT_IT = /\s(?=(?:(?:will|may|might|would|could|should|must|do|does|still|also|both|all|are|is|was|were|has|have|had|not|now|to|be|been|about|at|very)\s)*(?:needs?|recommended|suggested|advised|required|due|overdue|declined|refused|deferred|worn|low|dirty|dark|black|brown|contaminated|bad|weak|leaking|leaks|cracked|torn|bald|noisy|replaced|changed|rotated|done|\d+(?:\.\d+)? ?(?:mm|%|\/ ?32))(?![a-z]))/gi;
const WANTED = /\s(?=(?:needs?|declined|refused|recommend(?:ed)?|due for)\s)/gi;
/** What belongs to the name of the thing behind it. */
const SIDES = /(?:\b(?:both|all|the|its|two|four|\d{1,2}|new|old|existing|front|rear|left|right|upper|lower|inner|outer|driver|passenger|side|frt|[lr][fr]|[lr]h|cabin|engine)\s+)*$/i;

/** Where something new begins although no comma tells: 'CHANGED OIL TIRES NEED TO BE REPLACED', 'Replaced left bearing needs alignment'. */
function apartAt(text: string, isDone = (words: string): boolean => moodsOf(words).has('done')): number | undefined {
  const isWork = (words: string) => isDone(words) && (namesAnyPart(words) || mentionsIn(words).length > 0);
  for (const { index } of text.matchAll(ABOUT_IT)) {
    if (moodsOf(text.slice(index)).has('done')) continue;
    const named = lastNamed(text.slice(0, index));
    const between = text.slice(named?.to ?? 0, index);
    if (!named || between.trim().split(/\s+/).length > 2 || /\b(?:and|customer|cust|owner)\b/i.test(between) || moodsOf(text.slice(named.from, index)).has('done')) continue;
    const from = named.from - SIDES.exec(text.slice(0, named.from))![0].length;
    if (from > 0 && isWork(text.slice(0, from))) return from;
  }
  return [...text.matchAll(WANTED)].find(({ index }) => moodsOf(text.slice(0, index)).has('done') && (namesPart(text.slice(index)) || mentionsIn(text.slice(index)).length > 0))?.index;
}

const BRAKES = /\b(?:brakes?|pads?|rotors?|dis[ck]s?|shoes?|drums?|calipers?)\b/i;
/** 'Repair exhaust leak' and 'Replace cracked hose': what was wrong only tells what to repair. */
const REPAIR = /^\W*(?:repair|replace|fix|weld|patch|plug|re-?seal|seal|install|resurface|rebuild|overhaul|straighten|r ?[&/+] ?[ri])\s/i;

function soundOf(words: string): Set<Mood> {
  const moods = moodsOf(words);
  return moods.size === 1 && moods.has('bad') && REPAIR.test(words) ? new Set() : moods;
}

/** Whether two halves of a line are about different things. */
function areApart(one: string, other: string): boolean {
  if (BRAKES.test(one) && BRAKES.test(other)) return false;
  const [mine, theirs] = [one, other].map((words) => mentionsIn(words).map(({ job }) => job)) as [JobId[], JobId[]];
  if (mine.length > 0 && theirs.length > 0) return !theirs.some((job) => mine.includes(job));
  const words = lastWords(one);
  return !lastWords(other).some((word) => words.includes(word));
}

/**
 * 'Oil change, tires should be replaced': only the second half is a wish, because it has a thing of its own.
 * If the line was charged, that also goes for 'Water pump, belt worn' and 'Recommend new tires - replace left mirror'.
 */
function besideWork(text: string, isPriced: boolean, isCharged: boolean): Clause[] | undefined {
  const ends = [...text.matchAll(isCharged ? /,\s|\s[-–—]\s|\t|\sbut\s|\s(?=(?:and\s+)?(?:recommend|due for|needs)\s)/gi : /,\s|\s[-–—]\s|\t|\sbut\s/gi)].map(({ index }) => index + 1);
  const halves = (span: Span): Span[] => {
    const half = isCharged ? apartAt(text.slice(span.from, span.to), mentionsDeed) : undefined;
    return half === undefined ? [span] : spans(text.slice(span.from, span.to), [half], span.from);
  };
  const parts = spans(text, ends).flatMap(halves).map((span) => ({ span, words: text.slice(span.from, span.to), moods: soundOf(text.slice(span.from, span.to)) }));
  const isNamed = (words: string) => namesPart(words) || mentionsIn(words).length > 0;
  const at = parts.findIndex(({ moods }) => moods.size > 0);
  const [first, wish] = [parts[0]!, parts[at]];
  if (!wish) return undefined;
  const isItself = isCharged && ITSELF.test(shapeOf(wish.words));
  const isWish = (['wish', 'bad', 'not', 'before'] as const).some((mood) => wish.moods.has(mood)) && (isNamed(wish.words) || (isCharged && NEXT.test(shapeOf(wish.words))));
  if (!isWish && !isItself) return undefined;
  const isPaid = (words: string) => isCharged && (isNamed(words) || namesAnyPart(words)) && areApart(words, wish.words);
  const isWorkFirst = at > 0 && ((mentionsDeed(first.words) && mentionsIn(first.words).length > 0) || isPaid(first.words));
  const next = isWorkFirst ? at : at === 0 ? parts.findIndex(({ words, moods }) => moods.size === 0 && mentionsDeed(words) && isPaid(words)) : -1;
  if (next < 0) return undefined;
  const work = (from: number, to: number): Clause => ({ span: { from, to }, is: 'named', moods: new Set() });
  const rest = (from: number, to: number): Clause => ({ span: { from, to }, is: meaning(moodsOf(text.slice(from, to)), isPriced), moods: moodsOf(text.slice(from, to)) });
  const [end, begin] = [parts[next - 1]!.span.to, parts[next]!.span.from];
  return isWorkFirst ? [work(0, end), rest(begin, text.length)] : [rest(0, end), work(begin, text.length)];
}

/** These are only about their own half of a sentence. 'Not needed' and 'N/A' are about what stands before them. */
const ITSELF = says('no charge for', 'not covered', 'unable to', 'not tested', 'not checked', 'not inspected', 'not accessible', 'not visible', 'not measured', 'not seen', 'not available');

/** Where one half of a sentence ends and the other begins. */
const SEAMS = /,\s|\s[-–—]\s(?!(?:no|nope|not yet|next(?: time)?|later|n\/?a)\W*$)|\t|\sbut\s|\s(?=(?:and|recommend|no charge for)\s)/gi;

/** 'LF noisy, replaced today' says two things. What says nothing belongs to what stands before it. */
function clausesOf(text: string, isPriced: boolean, isCharged: boolean): Clause[] {
  const all = moodsOf(text);
  const whole = { span: { from: 0, to: text.length }, is: meaning(all, isPriced), moods: all };
  // 'Changed the oil, cabin filter later': some words only count if nothing else is said beside them.
  const isMixed = (isPriced || !all.has('terms') || all.has('said')) && ((['wish', 'bad', 'not', 'said', 'never', 'before'] as const).some((mood) => all.has(mood)) || (all.has('done') && text.split(SEAMS).some((half) => half !== text && moodsOf(half).has('wish'))));
  if (!isMixed) return [whole];
  if (!all.has('done')) return besideWork(text, isPriced, isCharged) ?? [whole];
  const ends = [...text.matchAll(SEAMS)].map(({ index }) => index + 1);
  const parts = spans(text, ends).flatMap((span) => {
    const half = apartAt(text.slice(span.from, span.to));
    return half === undefined ? [span] : spans(text.slice(span.from, span.to), [half], span.from);
  }).map((span, index) => ({ ...span, from: span.from + (index === 0 ? 0 : /^(?:and\s+)?/i.exec(text.slice(span.from, span.to))![0].length) })).map((span) => {
    const moods = soundOf(text.slice(span.from, span.to));
    return { span, moods, is: meaning(moods, isPriced), isNeutral: moods.size === 0 };
  });
  const first = parts.find(({ isNeutral }) => !isNeutral);
  const isBack = parts.some(({ span, moods }) => moods.has('never') && !namesPart(text.slice(span.from, span.to)) && !ITSELF.test(shapeOf(text.slice(span.from, span.to))));
  if (!first || isBack) return [whole];
  // What a customer said goes on until somebody has done something.
  if (all.has('said')) {
    const said = Math.max(0, parts.findIndex(({ moods }) => moods.has('said')));
    return parts.flatMap((part, index) => (index !== said && part.is === 'did' && isDeedFirst(text.slice(part.span.from, part.span.to)) ? [part] : index === said ? [{ ...part, is: 'none' as const }] : []));
  }
  const joined: Clause[] = [];
  const isAboutIt = (part: typeof parts[number] | undefined): boolean => part !== undefined && part.is === 'wants' && !part.moods.has('bad') && !namesAnyPart(text.slice(part.span.from, part.span.to)) && mentionsIn(text.slice(part.span.from, part.span.to)).length === 0;
  parts.forEach((part, index) => {
    const last = joined.at(-1);
    // 'Bought plugs but didn’t install them yet'
    const next = part.isNeutral && namesPart(text.slice(part.span.from, part.span.to)) && isAboutIt(parts[index + 1]) ? parts[index + 1] : undefined;
    const same = part.isNeutral ? next ?? last ?? { is: first.is } : part;
    if (last && last.is === same.is) {
      last.span = { from: last.span.from, to: part.span.to };
      for (const mood of part.moods) last.moods.add(mood);
    } else joined.push({ span: part.span, is: same.is, moods: new Set(part.moods) });
  });
  // 'Wheel bearings: LF noisy, replaced today'. The deed takes along what it was done to.
  return joined.flatMap((part, index) => {
    const next = joined[index + 1];
    const deed = next ? text.slice(next.span.from, next.span.to) : '';
    if (next?.is === 'did' && part.is === 'wants' && !part.moods.has('not') && isAnswer(text.slice(part.span.from, part.span.to), deed, part.moods.has('wish'))) {
      next.span = { from: part.span.from, to: next.span.to };
      return [];
    }
    return [part];
  });
}

/** What a repair puts an end to. */
const SYMPTOM = /\b(?:leak|nois|squeal|squeak|grind|rattl|clunk|dead|inop|not work|won['’]?t|doesn['’]?t|low\b|vibrat|shak|pull|smell|smok|overheat|stuck|seiz|jam|no (?:heat|start|crank|power|sound)|intermittent|flicker|dim\b|drag|not (?:cool|cold|heat|charg|hold|start|clos|open|latch|spray|blow)|a\/?c (?:is |was )?(?:weak|warm|blow|out)|corro|(?:[a-z]*lights?|lamps?|beams?|signals?|blinkers?) (?:(?:is|are|was|were) )?(?:out|burn(?:ed|t) out|on)\b)/i;

const lastWords = (text: string): string[] => partsNamed(text).map((part) => part.split(' ').at(-1)!);

/** Whether something was done about what the words before it say. */
function isAnswer(before: string, deed: string, isWish: boolean): boolean {
  if (!isWish && (!namesAnyPart(deed) || THEM.test(deed))) return true;
  // 'Timing belt due, replaced complete kit', but not 'needs alignment, replaced front struts'
  const asked = jobsWanted(before);
  const own = lastWords(before);
  const isOther = namesAnyPart(deed) && !lastWords(deed).some((word) => own.includes(word));
  const isAsked = ({ job, past }: { job: JobId; past: boolean }) => past && asked.includes(job);
  if (!isOther && mentionsIn(`${before} ${deed}`).some(isAsked) && !mentionsIn(deed).some(isAsked)) return true;
  // 'Coolant leaking, replaced water pump'
  return !isWish && SYMPTOM.test(before) && !/,\s*\S/.test(before) && before.split(/\s+/).length <= 6;
}

/** When to come back is no small print, whatever else the sentence says. */
const NEXT = says(
  'next service', 'next oil', 'next visit', 'next maintenance', 'next scheduled', 'next rotation', 'next tire', 'next lube', 'next change', 'next appointment', 'next inspection', 'next due', 'service due', 'service is due', 'service due at', 'come back at', 'come back after', 'come back on', 'return at', 'return by', 'see you again', 'see you at', 'see you in', 'see you on', 'return after',
);
/** 'Air filter dirty, next oil change' is about the filter. */
export const NEXT_TIME = /[,;–-]?\s*\b(?:(?:at|with|by|on|until|before) )?(?:the |your )?next (?:oil change|service|visit|rotation|time|appointment|lube)\b.*$/i;
/** A form with marks: 'Rotate tires  YES', '[X] Oil change'. */
const TICKED = /\t\W*(?:yes|y|x|done|[✓✔☑])\W*$|^\W*[[(] ?[x✓✔] ?[\])]\s|^\s*[☑☒✓✔]\s/i;
/** 'Customer approved replacement.' */
const AGREED = /^\W*(?:called|contacted|texted|spoke\s+(?:to|with)|talked\s+(?:to|with))\s+(?:the\s+)?(?:customer|cust|owner|client|guest)\b|^\W*(?:the\s+)?(?:customer|cust|owner|client|guest)\.?\s+(?:has\s+)?(?:approved|agreed|ok(?:['’]?d|ayed)?|okay|authorized|accepted|said\s+(?:yes|ok|go\s+ahead))\b/i;
const EMPTY = /^\s*(?:\[ ?_?\]|\( ?_?\)|[☐□])\s/;
const COLORED = /^\W*(?<color>red|yellow|amber|orange|green)\s*[:\-–»\t]/i;
/** Nobody wrote these into a price list by accident. */
const DECLINED = /^\W*(?:decl(?:ined)?|deferred|recommended?|rec|sugg(?:ested)?|quoted?|future|not done)\b/i;

/** 'TECH(S): 1067': somebody has worked on this part of the invoice. */
const WORKED = /\btech(?:nician)?(?:\(s\)|s)?\s*[:#]\s*\S|tech ?\(s.{0,3}\d{3}/i;

/** The number of the part of the invoice each item is in. */
function sectionsOf(items: readonly Item[]): Map<Item, number> {
  let section = 0;
  return new Map(items.map((item) => {
    if (item.isRule ? /\*{4}/.test(item.line.text) : isStart(item)) section += 1;
    return [item, section];
  }));
}

/** 'Your battery took a beating' was not sold for 0.00. */
const YOURS = /\byour [a-z]+ (?:is|are|was|were|took|needs?|has|have|looks?|will|may)\b/i;

/** All sentences of the items in their order, and what each of them comes to. */
export function toldIn(items: readonly Item[], zones: ReadonlyMap<Item, Zone>, headings: ReadonlySet<Item>, stay: Stay): Told[] {
  const sections = sectionsOf(items);
  const worked = new Set(items.filter(({ text }) => WORKED.test(text)).map((item) => sections.get(item)!));
  const all = items.flatMap((item): Told[] => {
    if (item.isRule) return [];
    const section = sections.get(item)!;
    const isWorked = section > 0 && worked.has(section);
    if (headings.has(item) && !NEXT.test(shapeOf(item.text))) return [];
    const zone = zones.get(item);
    const isPriced = (item.price !== undefined && !(item.price === 0 && YOURS.test(item.text))) || item.isPaid === true;
    const color = COLORED.exec(item.text)?.groups?.color?.toLowerCase();
    const words = withoutPast(item, stay);
    const own = sentencesOf({ ...item, text: words }).flatMap(({ from, to }) => {
      const clauses = clausesOf(words.slice(from, to), isPriced, item.isCharged === true);
      const isPaidFor = clauses.some(({ is, span }) => is === 'did' || (is === 'named' && clauses.length > 1 && (item.isCharged || mentionsDeed(item.text.slice(from + span.from, from + span.to)))));
      return clauses.map(({ span, is, moods }): Told => {
        const text = item.text.slice(from + span.from, from + span.to);
        const told = { item, from: from + span.from, to: from + span.to, text, moods, zone, section, isWorked };
        // 'Transmission fluid service, due at your mileage  189.99' is an offer.
        if (NEXT.test(shapeOf(text)) && !moods.has('said') && !item.price && !isGreeting(text)) return { ...told, is: moods.has('bad') && !/\d/.test(text) && namesPart(text.replace(NEXT_TIME, '')) ? 'wants' : 'next' };
        if (color && color !== 'green' && is !== 'none') return { ...told, is: 'wants' };
        if (AGREED.test(text) && !namesAnyPart(text)) return { ...told, is: 'none' };
        const mark = is === 'named' ? markOf(item.text, text) : undefined;
        if (mark) return { ...told, ...mark };
        // 'Changed oil, front pads worn  59.95': the price is for the oil.
        const place = placed(told, is, isPriced && (is !== 'wants' || !isPaidFor));
        return { ...told, is: place === 'named' && isWorked && mentionsDeed(text) ? 'did' : place };
      });
    });
    return item.isCharged && own.length === 1 ? own.map(charged) : own;
  });
  return lookedBack(broughtTogether(all));
}

/** Not today, whatever has a price. */
const LATER_ON = /\bnext (?:visit|time|service|appointment|oil change|week|month|year|spring|summer|fall|winter)\b|\bwithin (?:the next )?\d|\bsoon\b|\bwill need\b|\b(?:before|by|in) (?:the )?(?:spring|summer|fall|autumn|winter)\b|\b(?:in|after) (?:about )?(?:\d[\d,.]*|a few|a couple of|two|three|six) ?(?:k|thousand|miles?|mi|months?|weeks?)\b/i;

/** The total is made of its price. What sounds like advice or a wish only says why it was done: 'Battery failed, needs replacement'. */
function charged(one: Told): Told {
  // 'Battery replaced 12/02/2025  175.00' in March: which of the two is wrong?
  if (one.is === 'none' && one.moods.has('before') && one.moods.has('done')) return { ...one, is: 'did', zone: 'unclear', moods: new Set(['before']) };
  const isTalk = (one.is === 'wants' && one.zone !== 'advice') || (one.is === 'none' && one.moods.has('said'));
  if (!isTalk || refusalIn(one.text) === 'no') return one;
  // 'Rear pads 3 mm, replace within 3,000 miles  175.00': paid, but not done?
  if (one.is === 'wants' && LATER_ON.test(one.text)) return { ...one, is: 'did', zone: 'unclear' };
  return { ...one, is: mentionsDeed(one.text) ? 'did' : one.is === 'wants' ? 'named' : 'none' };
}

function markOf(row: string, text: string): Pick<Told, 'is' | 'moods'> | undefined {
  if (EMPTY.test(row)) return { is: 'none', moods: new Set() };
  if (!TICKED.test(row) || !mentionsDeed(text)) return undefined;
  const isDone = mentionsIn(text).some(({ how }) => how !== 'named' && how !== 'check');
  return isDone ? { is: 'did', moods: new Set(['done']) } : { is: 'looked', moods: new Set(['looked']) };
}

/** Somebody was paid for working on it: 'Front pads and rotors, labor only'. */
const LABOR = says('labor', 'labour');

/** What stands under 'Recommended' was not done, and what has a price was. */
function placed({ text, item, moods, zone }: Omit<Told, 'is'>, is: Told['is'], isPriced: boolean): Told['is'] {
  if (item.price !== undefined && item.price < 0) return 'none';
  const isTold = moods.has('done') && !moods.has('not');
  if (zone === 'terms' || zone === 'money') return isPriced && zone === 'money' ? 'named' : 'none';
  if (zone === 'said') return is === 'did' && isTold && isDeedFirst(text) ? 'did' : 'none';
  if (zone === 'advice') return is === 'none' ? (moods.has('terms') && namesPart(text) ? 'wants' : 'none') : is === 'did' && isTold && isDeedFirst(text) ? 'did' : 'wants';
  // 'WHEEL NOISE 238.00' tells what was charged for, and the lines below it what was done.
  if (is === 'wants' && isPriced && !moods.has('not') && !moods.has('wish') && !DECLINED.test(item.text) && zone !== 'checks') return mentionsDeed(text) || zone === 'parts' ? 'did' : mentionsIn(text).length > 0 ? 'wants' : 'named';
  if (is === 'looked' && isPriced && zone !== 'checks') return 'did';
  // 'Diagnose coolant loss' below 'Services performed'
  if (is === 'named' && (isPriced || ((zone === 'work' || (zone === 'unclear' && text.length < 50)) && mentionsDeed(text)) || (LABOR.test(shapeOf(text)) && namesPart(text)))) return 'did';
  return is;
}

/** 'Replace the cracked hose' is an order, and it was charged. */
const DEEDS = says(
  'replace', 'replacement', 'repl', 'remove', 'install', 'installation', 'instl', 'repair', 'fix', 'reseal', 'resurface', 'clean', 'flush', 'service', 'adjust', 'align', 'balance', 'rotate', 'rebuild', 'overhaul', 'diagnose', 'diagnosis', 'diagnostic', 'diagnostics', 'diag', 'find', 'find out', 'inspect', 'inspection', 'check', 'test', 'scan', 'program', 'programming', 'reprogram', 'calibrate', 'calibration', 'update',
  'wash', 'detail', 'detailing', 'shampoo', 'wax', 'polish', 'tow', 'towing', 'winch', 'storage', 'store', 'jump start', 'lockout', 'labor', 'labour', 'paint', 'refinish', 'blend', 'weld', 'mount', 'mounting', 'plug', 'patch', 'charge', 'recharge', 'evacuate', 'bleed', 'drain', 'fill', 'reconnect', 'tighten', 'lubricate', 'grease', 'treatment', 'undercoat', 'undercoating', 'rustproofing', 'tint', 'tinting', 'swap', 'changeover',
  'restoration', 'restore', 'cleaning', 'removal', 'adjustment', 'lubrication', 'respray', 'reattach', 'reattached', 'extraction', 'extract', 'reconditioning', 'recondition', 'refurbish', 'conversion', 'retrofit', 'modification', 'fabrication', 'fabricate', 'winterize', 'summerize', 'sanitize', 'disinfect', 'deodorize', 'duplicate', 'cut', 'cutting', 'straighten', 'solder', 'splice', 'rewire', 'relocate', 'reupholster', 'coating', 'repaint', 'repainted', 'tire hotel',
);
/** 'R&R' is out with the old and in with the new, but 'RR' is the right rear. */
export const SWAPPED = /(?<![a-z])r ?[&/+] ?[ri](?![a-z])/i;
/** Things with the name of a deed in them: 'Drain plug', 'synthetic blend', 'GREASE, BRAKE'. */
const NO_DEED = /\b(?:hold|holding|take|taking) (?:a |its |any )?charge\b|\b(?:drain|spark|glow|freeze|fill|oil|heater) plugs?\b|\bdrain (?:pan|bolt)s?\b|\bsyn(?:th(?:etic)?)?\.?[ -]?blend\b|\btow (?:strap|hook|rope|bar)s?\b|\b(?:motor|engine|strut|trans(?:mission)?|shock) mounts?\b|\bcharge (?:pipe|air)\b|\bcheck (?:valve|engine)\b|\bgrease(?= ?,)|\b(?:brake|brk|silicone|sil|dielectric|lithium|ceramic|bearing|white|moly|synthetic|caliper|assembly) grease\b/gi;
export const mentionsDeed = (text: string): boolean => DEEDS.test(shapeOf(text.replace(NO_DEED, ' '))) || SWAPPED.test(text) || mentionsIn(text).some(({ how }) => how !== 'named');

/** A look at the car belongs to every visit, and nothing else is in the sentence. */
const isLook = (text: string): boolean => {
  const jobs = mentionsIn(text);
  return jobs.length > 0 && jobs.every(({ job }) => job === 'look-over');
};

/** 'Replaced.', 'We replaced them.' and 'Fixed it and drove the car.': only the sentence before tells what. */
const LONE = /^\W*(?:(?:and|then|so|we|i|have|has|had|was|were|been|all|both)\s+)*[a-z&/-]+(?:\s+(?:off|up|out|in|on)\b)?(?:\s+(?:it|them|both|all|same|those|these|(?:(?:an?|the|two|three|four|five|six|eight|\d)\s+)?(?:brand\s+)?new\s+ones?|(?:(?:an?|one|two|some|half\s+an?|\d[\d./]*)\s+)?(?:quarts?|qts?|gallons?|gal|pints?|oz))\b|\s*(?:[.,;!]|$)|\s+(?:and|with|as|today|under|per|for|at|by)\b)/i;
const SIDE = /\b(?:front|rear|left|right|upper|lower|inner|outer|frt|[lr][fr])\b/i;

/** 'Replaced them, and the rotors too' */
const THEM = /^\W*(?:(?:and|then|so|we|i|have|has|had)\s+)*[a-z]+(?:\s+(?:off|up|out|in|on))?\s+(?:it|them)\b/i;

/** 'Removed the old battery. Installed a new one.' */
const TAKEN_OFF = /^\W*(?:we\s+)?(?:removed|took\s+(?:off|out)|pulled|dismounted|disconnected)\b/i;
const NEW_ONE = /\bnew\s+ones?\b/i;

/** 'Air filter dirty. Replaced.' is one thing that was done, also if the second half stands in the next line. */
function broughtTogether(all: readonly Told[]): Told[] {
  const told: Told[] = [];
  for (const one of all) {
    // 'Front pads worn. Customer agreed. Replaced.'
    const at = told.findLastIndex(({ item, is, moods, text }) => item !== one.item || (is !== 'none' && is !== 'named') || moods.has('said') || namesPart(text));
    const last = told[at];
    // What they cost says nothing about two halves of the same line.
    const isPriced = last?.item !== one.item && (one.item.price !== undefined || last?.item.price !== undefined);
    const isLone = one.is === 'did' && one.moods.has('done') && !isPriced && isDeedFirst(one.text)
      && (THEM.test(one.text) || (LONE.test(one.text) && !SIDE.test(one.text) && !namesPart(one.text) && mentionsIn(one.text).length === 0));
    // On a line that was paid, looking counts as done, and so does what was only named.
    const isSeen = last?.is === 'did' && (last.moods.has('done') ? TAKEN_OFF.test(last.text) && NEW_ONE.test(one.text) : last.moods.has('looked') || last.moods.has('bad') || !mentionsDeed(last.text));
    const isNamed = last !== undefined && last.section === one.section && last.item.line.page === one.item.line.page && (last.is === 'wants' || last.is === 'named' || last.is === 'looked' || isSeen)
      && !(['not', 'said', 'fine'] as const).some((mood) => last.moods.has(mood)) && (last.moods.has('bad') || namesPart(last.text));
    if (!isLone || !isNamed || (last.item !== one.item && !isRightBelow(one.item, last.item))) {
      told.push(one);
      continue;
    }
    const text = `${last.text.replace(/[.!]\s*$/, '')}, ${/^[A-Z][a-z]/.test(one.text) ? one.text[0]!.toLowerCase() + one.text.slice(1) : one.text}`;
    told.splice(at, 1);
    told.push({ ...last, text, is: 'did', moods: new Set([...last.moods, ...one.moods]), to: last.item === one.item ? one.to : last.to });
  }
  return told;
}

const isRightBelow = (item: Item, over: Item): boolean => item.line.at === over.parts.at(-1)!.place.line.at + 1 && Math.abs(item.left - over.left) < 0.03;

/** 'Valet declined' is about the valet, and 'customer declined' about what stands above. */
const OTHER_THING = /\b(?!(?:customer|cust|owner|guest|client|driver|they|he|she|all|both|it|this|that|these|those|above|following|services?|work|jobs?|repairs?|items?|lines?|recommendations?|has|have|had|was|were|is|are|been|and|but|also|again|today|now|then|time)\b)[a-z]{3,} (?:(?:was|were|is|are|has been) )?(?:declined|refused|deferred|cancell?ed|postponed|skipped)\b/i;

/** 'CUSTOMER DECLINED ALL' and 'Not done today' are about what stands before them. */
function lookedBack(all: readonly Told[]): Told[] {
  const told = [...all];
  all.forEach((one, at) => {
    const refusal = refusalIn(one.text);
    // 'New wiper blades, set. Offered, customer said no  34.00': on a crooked photo that is the price of another line.
    const isAlone = !namesPart(one.text) && mentionsIn(one.text).length === 0 && (!one.item.price || all[at - 1]?.item === one.item) && one.text.length < 70;
    if (!isAlone || !(refusal || /\belsewhere\b/i.test(one.text)) || one.zone === 'said') return;
    told[at] = { ...one, is: 'none' };
    const isAll = /\b(?:all|these|following|above|items|services|work|both)\b/i.test(one.text);
    // The passage it is in, or else the one above.
    const near = told[at - 1]?.item;
    let isFound = false;
    for (let before = at - 1; before >= 0; before -= 1) {
      const other = told[before]!;
      if (other.section !== one.section || (other.moods.has('done') && other.is === 'did') || (!isAll && other.item !== near)) break;
      if (other.is !== 'did' && other.is !== 'wants' && other.is !== 'named') continue;
      // Nobody declines what was free, unless the same line says so.
      if (other.is === 'did' && !other.item.price && other.item !== one.item) continue;
      if (isLook(other.text)) continue;
      if (other.item.isCharged) {
        if (isFound) break;
        // Nobody pays for what they have declined, so one of the two isn't true.
        if (refusal === 'no' && other.is === 'did' && !OTHER_THING.test(one.text)) told[before] = { ...other, zone: 'unclear' };
        continue;
      }
      told[before] = { ...other, is: /\belsewhere\b/i.test(one.text) ? 'none' : 'wants' };
      isFound = true;
    }
  });
  return told;
}
