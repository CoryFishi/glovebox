import { jobsIn, jobsWanted, namesPart } from './job-words.ts';
import { isOnlyCar } from './visit-car.ts';
import { isAbove, opensAdvice } from './visit-headings.ts';
import { LEGIBLE, legibility, piecesAt, saysOnly, shapeOf, spaced, xOf, type Cell, type Line, type Place } from './visit-lines.ts';
import { tellsWork, type Amount, type Charged } from './visit-money.ts';
import { isGreeting, moodsOf } from './visit-moods.ts';
import type { Piece } from '../records.ts';

/** What a paper lists and tells: each thing or passage with its price, if one stands in its row. */

export interface Item {
  /** Its words in one line, also if the paper needs several for them. A tab stands between two columns. */
  text: string;
  /** Which part of `text` stands where, from its beginning to its end. */
  parts: readonly { start: number; place: Place }[];
  /** The first line it is in. */
  line: Line;
  left: number;
  /** Where its text begins behind a bullet, a number or a letter: 'A  MAINTENANCE'. Its other lines can begin there too. */
  inner: number;
  right: number;
  /** What it cost in the end: 0 if it was free, and nothing if the paper doesn't tell. */
  price?: number;
  /** Where its price stands, unless it was free. */
  amount?: Amount;
  /** Whether the total of the bill is made of its price, so that somebody has paid for it. Nothing if the paper doesn't prove it. */
  isCharged?: boolean;
  /** The price stands in a line of its own below: '1 @ 214.99', or the hours of the mechanic. */
  isBelow?: boolean;
  /** It has no price itself, but the labor and the parts right below it do: 'Oil and filter change'. */
  isPaid?: boolean;
  /** Its price is the sum of what stands below it. */
  isSum?: boolean;
  /** It tells what was used for a job that has a line of its own further up. */
  isDetail?: boolean;
  /** It has a code in front that stands below 'JOB CODE' or 'OPCODE'. */
  isJob?: boolean;
  /** The words of its description, without the number of the part or the kind of the line beside it. */
  main: { from: number; to: number };
  /** A line of dashes or stars. What stands above it has nothing to do with what stands below. */
  isRule?: boolean;
}

export const placesOf = ({ parts }: Item, from: number, to: number): Place[] =>
  parts.flatMap(({ start, place }) => {
    const [begin, end] = [Math.max(from, start), Math.min(to, start + place.to - place.from)];
    return begin < end ? [{ line: place.line, from: place.from + begin - start, to: place.from + end - start }] : [];
  });

export const piecesOf = (item: Item, from = 0, to = item.text.length): Piece[] => [...new Set(placesOf(item, from, to).flatMap(piecesAt))];
export const legibilityOf = (item: Item, from = 0, to = item.text.length): number => Math.min(1, ...placesOf(item, from, to).map(legibility));
/** Whether its words can be copied as they are. Many of them stand in no rule, so nothing else would notice a wrong letter. */
export const isClear = (item: Item, from = 0, to = item.text.length): boolean => legibilityOf(item, from, to) > 0.7 && piecesOf(item, from, to).every(({ sure = 1 }) => sure > LEGIBLE);

const ONLY_TIRES = /^\W*(?:(?:\d{1,2}|one|two|three|four|set of|pair of|new|all|front|rear|left|right|x|qty|passenger|touring|performance|all[ -]terrain|mud|truck|car)\W+)*tires?\b(?:\W*(?:x ?)?\d+(?!\d)(?: ?(?:ea|each|pcs?))?|\W*(?:front|rear|left|right))*\W*$/i;
export const isOnlyTires = (text: string): boolean => ONLY_TIRES.test(text);
/** What shops sell or promise together with new tires: '4 tires, free rotation', 'tires w/ road hazard incl. disposal' */
const WITH_TIRES = /(?:(?:[,;(–—-]|\b(?:incl(?:udes|uding|uded)?\b\.?|with|plus|and)(?=\s)|\bw\/|[+&])\s*(?:free|lifetime|road ?hazard|warranty)|(?:\b(?:incl(?:udes|uding|uded)?\b\.?|with|plus)(?=\s)|\bw\/|\+)\s*(?:(?:the|all|old|tire|new|\d) )*(?:disposal|recycling|fees?|tax|tpms|valves?|stems?)|[,;(–—-]\s*(?:disposal|recycling|fees?|tax) incl(?:uded)?)\b[^,;(+]*/gi;
/** Nobody pays so much only to have the winter tires put on. */
export const SET_OF_TIRES = 200;
/** 'Four tires  400.00' are new ones: nothing else about tires costs that much. */
export function areTires({ text, price = 0 }: Item): boolean {
  const words = text.replace(/\t/g, ' ').replace(/\$? ?\d[\d,]*\.\d\d\b/g, ' ');
  return (price >= 50 && ONLY_TIRES.test(words)) || (price >= SET_OF_TIRES && ONLY_TIRES.test(words.replace(WITH_TIRES, '')));
}

/** Whoever works for free writes it down like this. */
const INCLUDED = /^\W*incl(?:uded|\.)?\W*$/i;
const FREE = /^\W*(?:n ?\/? ?c|no (?:charge|chg|cost)|free|incl?\.?|included|comp(?:limentary|['’]?d)?|courtesy|gratis|waived)\W*$/i;
/** Behind the number of a part, whoever paid for it. It cost the owner nothing. */
const PAYER = /^\W*(?:warranty|internal|goodwill)\W*$/i;
/** Units, kinds of pay and marks for the tax. None of them says what a price is for. */
const NAMELESS = /(?<![A-Za-z])(?:ea|each|pcs?|pr|qty|hrs?|hours?|x|t|n|f|e|b|a|lbs?|gal|qts?|c|w|i|[cwi][hmpst]{1,3}|[cwi]p[a-z]|[cwi][a-z]{0,2}(?=\d(?![A-Za-z]))|ints?|warr|cust|tax|taxed|reg|usd)(?![A-Za-z])/gi;
/** These only sum up a part of the paper. */
const SUMS = saysOnly(
  'services and products', 'products and services', 'labor l', 'parts p',
  'gas oil ube', 'gas oil lbe', 'gas oil lue', 'gas oil lub', 'parts', 'labor', 'labour', 'other', 'others', 'sublet', 'service', 'services', 'merchandise', 'misc', 'miscellaneous', 'materials', 'supplies', 'body labor', 'paint labor', 'paint supplies', 'paint materials', 'gas oil lube', 'gas oil grease', 'work and parts', 'parts and labor',
  'labor and parts', 'parts labor', 'products', 'goods', 'items', 'fuel', 'charges',
);
const CODE = /^(?=[^\t]*\d)[A-Z]{0,4}[-. ]?[A-Z\d][A-Z\d./-]*(?: [A-Z]{0,3})?$/;
/** What was found when something was looked at. It belongs to the words before it. */
const STATUS =
  /^\W*(?:(?:ok|okay|good|pass(?:ed)?|fail(?:ed)?|full|low|fine|normal|sealed|clean|dirty|worn|weak|replace[d]?|filled|topp?ed|set to|adjusted|added|fair|poor|bad|leaking|needs?|not \w+|declined|check(?:ed)?-\w+|\d+ cca|\d+(?:\.\d)? ?mm|\d+ ?\/ ?32(?:nds?)?|\d+(?:\/\d+)? ?psi|\d+ (?:ft|foot) ?lbs?|\d+ ?%|\d+(?:\.\d+)? ?(?:qts?|quarts?|gal(?:lons?)?|oz|lit(?:er|re)s?))(?![A-Za-z]).{0,28}|(?:check(?:ed)?|inspected|tested)(?:\W+(?:and )?(?:ok|okay|good|fine|full|pass(?:ed)?|low|worn|dirty|weak|bad))?\W*|(?:yes|no|none|new|disposed|front|rear|both|all|n\/?a|complete[d]?|done|performed)\W*)$/i;

/** The same, whatever became of its letters. */
const REFUSED = saysOnly('declined', 'decline', 'refused', 'deferred', 'postponed', 'not done', 'not needed', 'not performed');
export const isRefusal = (text: string): boolean => REFUSED.test(shapeOf(text));
const isStatusOf = (text: string): boolean => STATUS.test(text) || isRefusal(text);

/** The last cell of a point on a check list. A price below the list isn't the one of its last point. */
const CHECKED = /\t\W*(?:ok(?:ay)?|good|pass(?:ed)?|fail(?:ed)?|full|low|fine|normal|sealed|checked|yes|no|n\/?a)\W*$/i;

/** On a list of points. Next to 'Services performed' it is a heading, and 'DUE  On Receipt' is about the money. */
const WISHED = /^\W*(?:(?:recommend(?:ed)?|rec(?:\.? ?(?:rpl|repl|chg|change|svc|service))?|suggest(?:ed)?|advised|overdue)\W*|due(?![A-Za-z]).{0,28})$/i;
const BILL = /^\W*due\W*(?:(?:up)?on receipt|net ?\d|\d{1,2}[/.-]\d{1,2}[/.-]\d)/i;

/** On a crooked photo, the names of the columns can end up in the first line below them. */
const COLUMNS = /^\W*(?:(?:description|number|no|part|item|qty|quantity|fp|unit|list|net|sale|price|amount|ext(?:ended)?|total|core|code|hours?|hrs|rate)(?![A-Za-z])\W*)+$/i;

const letters = (text: string): number => text.replace(/[^A-Za-z]/g, '').length;
/** '5 qt 5W-30' */
const OIL = /\b\d{1,2}W ?-? ?\d\d\b/i;
const hasName = (text: string): boolean => letters(text) > 1 && (/[A-Za-z]/.test(text.replace(NAMELESS, '')) || OIL.test(text));

/** A cell cut into words and amounts. */
type Part = { is: 'words' | 'number' | 'free'; cell: Cell; from: number; to: number } | { is: 'amount'; amount: Amount };

/** 'PM-01 » CHANGE OIL » W24417 » OIL FILTER' below 'PM-01 » CHANGE OIL': how many columns only repeat what stands above. */
function repeatsIn(lines: readonly Line[]): Map<Line, number> {
  const seen = new Set<string>();
  return new Map(lines.flatMap((line): [Line, number][] => {
    if (OF_JOB.test(line.text)) return [[line, 1]];
    const [code, name, ...rest] = line.cells.map(({ text }) => text.trim());
    if (!code || !name || rest.length === 0 || !CODE.test(code) || letters(name) < 6) return [];
    const key = `${line.page} ${code} ${name.toLowerCase()}`;
    if (seen.has(key)) return [[line, 2]];
    seen.add(key);
    return [];
  }));
}

function partsOf(line: Line, amounts: readonly Amount[], repeats: number): Part[] {
  return line.cells.flatMap((cell, index): Part[] => {
    if (index < repeats) return [];
    const text = line.text.slice(cell.from, cell.to);
    if (!text.trim()) return [];
    const own = amounts.filter(({ from, to }) => from >= cell.from && to <= cell.to);
    const [first, last] = [own[0], own.at(-1)];
    const words = (from: number, to: number): Part[] => {
      const some = line.text.slice(from, to);
      const begin = from + some.length - some.trimStart().length;
      return some.trim() ? [{ is: hasName(some) ? 'words' : 'number', cell, from: begin, to: begin + some.trim().length }] : [];
    };
    if (FREE.test(text) || (PAYER.test(text) && line.cells.some((other) => /(?<!\d)\d{5,8}(?!\d)/.test(line.digits.slice(other.from, other.to))))) return [{ is: 'free', cell, from: cell.from, to: cell.to }];
    if (!first || !last) return words(cell.from, cell.to);
    const rest = own.reduce((left, { from, to }) => left.slice(0, from - cell.from) + ' '.repeat(to - from) + left.slice(to - cell.from), text);
    const all = own.map((amount): Part => ({ is: 'amount', amount }));
    if (!hasName(rest)) return all;
    // '139.95 install battery' are two columns that stand close together.
    if (index > 0 && /^\W*$/.test(line.text.slice(cell.from, first.from)) && /^ +[A-Za-z]/.test(line.text.slice(first.to, cell.to))) return [{ is: 'amount', amount: first }, ...words(first.to, cell.to)];
    const isAtEnd = /^ ?[A-Z*]?$/.test(line.text.slice(last.to, cell.to)) && !/(?:@|\bof|\babout|\bto|\bfrom|\bfor|\bat|\() ?\$?$/i.test(line.text.slice(cell.from, last.from));
    return isAtEnd && own.length === 1 ? [...words(cell.from, last.from), { is: 'amount', amount: last }] : words(cell.from, cell.to);
  });
}

const JOB_CODE = /^\W*(?:(?:op(?:eration)?|job|labou?r|service|repair|task)\W{0,2}(?:codes?|no|num(?:ber)?|#)|op ?codes?)\W*$/i;
/** Further down, the same column can hold numbers of something else. */
const OTHER_CODE = /^\W*(?:part|item|product|stock|sku|invoice|vendor|employee)\b/i;

/** The lines with a number in the column in which the shop writes the codes of its jobs. */
function jobLinesIn(lines: readonly Line[]): Set<Line> {
  const found = new Set<Line>();
  let column: Cell | undefined;
  for (const line of lines) {
    const first = line.cells.find(({ text }) => text.trim());
    const head = line.cells.find(({ text }) => JOB_CODE.test(text));
    if (head) column = head;
    else if (line.page !== lines[line.at - 1]?.page || (first && OTHER_CODE.test(first.text))) column = undefined;
    else if (column && first && first.left < column.right && first.right > column.left && /\d/.test(first.text) && CODE.test(first.text.trim())) found.add(line);
  }
  return found;
}

interface Group {
  words: Extract<Part, { cell: Cell }>[];
  amounts: Amount[];
  isFree: boolean;
}

/** Each thing with the amounts behind it. What comes after them is about something else. */
function groupsOf(line: Line, amounts: readonly Amount[], repeats: number): Group[] {
  const groups: Group[] = [];
  let group: Group = { words: [], amounts: [], isFree: false };
  for (const part of partsOf(line, amounts, repeats)) {
    const isPriced = group.amounts.length > 0 || group.isFree;
    if (part.is === 'words' && isPriced) {
      groups.push(group);
      group = { words: [], amounts: [], isFree: false };
    }
    // Whatever stands at the end counts: '19.95  N/C' was free.
    if (part.is === 'amount') {
      group.amounts.push(part.amount);
      group.isFree = false;
      // The price of a part stays, also if the work on it is included.
    } else if (part.is === 'free') group.isFree = group.amounts.length === 0 || !INCLUDED.test(line.text.slice(part.from, part.to));
    else if (part.is === 'words' || !isPriced) group.words.push(part);
  }
  return [...groups, group];
}

/** What something cost, and where that stands. */
type Price = Pick<Item, 'price' | 'amount'>;

function itemOf(line: Line, words: Group['words'], price: Price = {}): Item {
  const [from, to] = [words[0]!.from, words.at(-1)!.to];
  // The longest text is what it is about. A number with letters is only what the maker calls it, and the car is the same in every line.
  const isCar = (text: string) => words.length > 1 && price.price !== undefined && /\b(?:19[89]|20[0-4])\d\b/.test(text) && isOnlyCar(text);
  const size = ({ from: begin, to: end }: { from: number; to: number }) => {
    const text = line.text.slice(begin, end);
    return letters(text) - (CODE.test(text) || isCar(text) ? 100 : 0) - (COLUMNS.test(text) ? 200 : 0);
  };
  const main = words.reduce((best, one) => (size(one) > size(best) ? one : best));
  const mark = /^(?:[A-Z]|\d{1,2}[.)]|[-•*·»>]|\d{5,8}(?=\s+[A-Z]))\s+(?=\S)/.exec(line.text.slice(main.from, main.to))?.[0].length ?? 0;
  return {
    text: line.text.slice(from, to), parts: [{ start: 0, place: { line, from, to } }], line, left: xOf(line, main.from), inner: xOf(line, main.from + mark), right: xOf(line, main.to), main: { from: main.from - from, to: main.to - from }, ...price,
  };
}

/** In a line without prices each column is about something else, but 'OK' is about the words before it. */
function unpriced(line: Line, words: Group['words']): Item[] {
  const items: Item[] = [];
  let some: Group['words'] = [];
  const close = () => {
    if (some.some(({ is }) => is === 'words')) items.push(itemOf(line, some));
    some = [];
  };
  for (const part of words) {
    const text = line.text.slice(part.from, part.to);
    const before = some.at(-1);
    const isStatus = before?.is === 'words' && (isStatusOf(text) || (WISHED.test(text) && !BILL.test(line.text.slice(part.from)) && namesPart(line.text.slice(before.from, before.to))));
    const isNamed = before !== undefined && some.every(({ from, to }) => CODE.test(line.text.slice(from, to)) || !hasName(line.text.slice(from, to)));
    if (!isStatus && !isNamed) close();
    some.push(part);
    if (isStatus) close();
  }
  close();
  return items;
}

/** What a line lists, and the price of the things above it if it names none itself. */
function itemsIn(line: Line, amounts: readonly Amount[], repeats: number): { items: Item[]; below?: Price } {
  if (/[-=*_.]{8}/.test(line.text) && !/[A-Za-z\d]/.test(line.text)) return { items: [{ text: '', parts: [], line, left: 0, inner: 0, right: 1, main: { from: 0, to: 0 }, isRule: true }] };
  let below: Price | undefined;
  const items = groupsOf(line, amounts, repeats).flatMap(({ words, amounts: own, isFree }): Item[] => {
    const last = own.at(-1);
    if (!last && !isFree) return unpriced(line, words);
    const price: Price = isFree || !last ? { price: 0 } : { price: last.value, amount: last };
    if (!words.some(({ is }) => is === 'words')) {
      if (last?.kind === 'item' || !last) below = price;
      return [];
    }
    const label = words.findLast((part) => last !== undefined && line.text.slice(part.from, part.to) === last.label) ?? words.findLast(({ is }) => is === 'words')!;
    const isSum = last !== undefined && (last.kind !== 'item' || SUMS.test(line.shape.slice(label.from, label.to)));
    // Some print what they found on the left and the sums beside it. The name of a sum can also stand above it.
    const isNamedAbove = last !== undefined && !line.text.includes(last.label);
    if (last && tellsWork(last)) return [itemOf(line, words, { price: 0 })];
    return isSum ? unpriced(line, isNamedAbove ? words : words.slice(0, words.indexOf(label))) : [itemOf(line, words, price)];
  });
  if (repeats > 0) return { items: items.map((item) => ({ ...item, isDetail: true })) };
  return below === undefined ? { items } : { items, below };
}

/** A line that ends like this goes on in the next one. */
const GOES_ON = /(?:[,;&/(–]|(?<!-)-|(?<!\bremoved?) (?:and|&) (?:replaced|installed|changed)|(?:^| )(?:and|or|with|w|for|of|to|the|a|an|in|(?<!\b(?:(?:lights?|lamps?|indicator|mil|cel)(?: (?:is|are|was|were|still|always|now|both))*|stays?|stayed|comes?|came|turns?|goes) )on|at|by|from|is|are|was|were|will|be|as|that|than|per|not|(?<![:=–—>-] )no|your|our|their|new|includes?|including|(?<!\b(?:to|on|in|at|from) the )(?:left|right|front|rear)))$/i;
const BEGINS = /^(?:[•*·»>–-]\s?|\d{1,2}[.)]\s|\d{1,3}\t|#\d|[A-Z]\s+[A-Z\d]|(?:red|yellow|green|decl)\b|[A-Z][A-Za-z ]{0,24}:|\d{4} [A-Z]|(?:replaced?|rplcd|r&r|install(?:ed)?|rotated?|check(?:ed)?|inspect(?:ed)?|perform(?:ed)?|balanced?|flush(?:ed)?|top(?:ped)?|clean(?:ed)?|test(?:ed)?|recommend(?:ed)?|customer|cust|declined|found|please|do not|thanks?)(?![a-z]))/i;

export const goesOnBehind = (words: string): boolean => GOES_ON.test(words.trimEnd());

/** What an owner writes in front of a sum ends there: 'spent $46.80'. */
const SPENT = /(?<![a-z])(?:spent|paid|cost(?: me)?)\W*$/i;

/** '(HOFFMAN) Fixed the left door handle': who has written it down. */
export const NOTE_OF = /^\((?!(?:FRONT|REAR|LEFT|RIGHT|BOTH|EACH|PAIR|USED|INCL\w*)\))[A-Z]{4,}\)\s+(?=\S)/;
/** '3 year warranty on the part' */
const PROMISE = /^\W*(?:(?:limited|lifetime|\d+)[ -](?:[\w,/]+[ -]+){0,5}?(?:warrant|guarant)|warrant\w*:? +\d)/i;
/** 'STEERING RACK' and below it 'REPLACEMENT - COMPLETE'. Nothing begins like this. */
const REST = /^\W*(?:replacement|installation|removal)(?![a-z:])/i;

/** 'CABIN FILTER NEEDS REPLACED' below 'FRONT PADS WORN TO 3 MM': each of them says all about its own thing. */
function isListed(before: string, after: string): boolean {
  if (jobsIn(before).length > 0 && jobsIn(after).length > 0 && moodsOf(before).size === 0) return true;
  if (!/^[A-Z]/.test(after)) return false;
  const start = after.split(' ', 4).join(' ');
  const [jobs, others] = [jobsWanted(before), jobsWanted(start)];
  if (others.some((job) => jobs.includes(job))) return false;
  // In small letters, a capital begins something new.
  if (isInSmall(before) && isInSmall(after) && !/\d$/.test(before) && (others.length > 0 || namesPart(start))) return true;
  const isTrouble = (text: string) => [...moodsOf(text)].some((mood) => mood === 'bad' || mood === 'wish' || mood === 'not');
  return jobs.length > 0 && others.length > 0 && isTrouble(before) && isTrouble(after);
}
const isInSmall = (text: string): boolean => (text.match(/(?<![\w’'])[a-z]/g)?.length ?? 0) > (text.match(/\s[A-Z]/g)?.length ?? 0);

/** 'TOTALS---------' begins a new part of the paper. */
const RULE = /[-=*]{5}/;

/** On a slip, a sentence can stand in the middle, each line as wide as its words. */
function isCentered(over: Line, line: Line): boolean {
  const [one, other] = [over.cells[0]!, line.cells[0]!];
  return over.cells.length === 1 && line.cells.length === 1 && Math.abs(one.left + one.right - other.left - other.right) < 0.04;
}

/** Whether two lines right below each other are one passage. `edges` are the right ends of all lines in the column around them, and a label has its value beside it. */
function goesOn(last: Item, end: Place, next: Item, edges: readonly number[], isLabel: boolean): boolean {
  const [before, after] = [last.text.trimEnd(), next.text];
  if (isLabel || (last.price !== undefined && (next.price !== undefined || SPENT.test(before))) || RULE.test(before) || RULE.test(after) || COLUMNS.test(before) || NOTE_OF.test(after) || isGreeting(before)) return false;
  // The number of a part can stand below its name, next to the price.
  if (next.price !== undefined && CODE.test(after) && letters(before) > 5 && !CODE.test(before)) return true;
  // '1 of: Wiper blade', and the heading 'PARTS' below what was done
  if (/^\d{1,3} (?:of|x)\b/.test(after) || SUMS.test(next.line.shape.slice(next.parts[0]!.place.from, next.parts[0]!.place.to))) return false;
  if (GOES_ON.test(before) || (next.price === undefined && REST.test(after) && letters(before) > 5 && !namesPart(after))) return true;
  // A list in small letters stands below its heading, or one thing below the other.
  if (PROMISE.test(after) || (isAbove(before) && (next.price !== undefined || namesPart(after))) || isListed(before, after)) return false;
  const status = before.includes('\t') ? before.slice(before.lastIndexOf('\t') + 1) : '';
  if (isStatusOf(status) || WISHED.test(status)) return false;
  // In handwriting, new things begin with a small letter too.
  const isSmall = /^[a-z]/.test(after) && /[A-Z]/.test(before) && !/^\W*[a-z]/.test(before) && !(isAbove(before) && opensAdvice(before));
  if ((isSmall || /^(?:\(|\$ ?\d|(?:AFTER|WITHIN|BEFORE|UNTIL|OR|AND|AT|BY) )/.test(after)) && !/[.!?:]$/.test(before)) return true;
  if (next.price !== undefined || BEGINS.test(after)) return false;
  // Its first word would have found no room in the line above.
  const word = /^\S+/.exec(after)?.[0].length ?? 0;
  const width = (next.right - next.left) / Math.max(1, next.main.to - next.main.from);
  // In a table, only the column with the words can be too narrow for them.
  const cell = end.line.cells.find(({ left, text }) => text.trim() !== '' && Math.abs(left - next.left) < 0.02);
  const [own, column] = [Math.min(xOf(end.line, end.to), cell?.right ?? 1), Math.max(...edges)];
  // Every entry of a list is as long as it is and begins with a capital letter. Lines of prose all end at about the same place.
  const isLong = own - last.left > 45 * width;
  const isProse = isLong || (before.length >= 28 && !(/[a-z]/.test(before) && /^[A-Z]/.test(after) && !/[.!?]$/.test(before)) && edges.filter((edge) => edge > column - 0.15 * (column - last.left)).length > 1);
  return isProse && own + (word + 1) * width > column - width;
}

/** Everything the lines list, from top to bottom. Passages that run over several lines are one item. `charged` is what the total of a bill is made of. */
export function itemsOf(lines: readonly Line[], amounts: readonly Amount[], charged: Charged | undefined): Item[] {
  const byLine = Map.groupBy(amounts, ({ line }) => line);
  const repeats = repeatsIn(lines);
  const items: Item[] = [];
  /** The last item in each column. */
  let open: Item[] = [];
  const edgesOf = (item: Item) => passageOf(item.line, lines).flatMap(({ cells }) => cells).filter((cell) => Math.abs(cell.left - item.left) < 0.02).map(({ right }) => right);
  for (const line of lines) {
    const { items: found, below } = itemsIn(line, byLine.get(line) ?? [], repeats.get(line) ?? 0);
    for (const item of found) {
      const over = item.isRule ? undefined : open.find((one) => {
        const end = one.parts.at(-1)!.place;
        const isBelow = [one.left, one.inner, xOf(end.line, end.from)].some((left) => Math.abs(left - item.left) < 0.02) || (REST.test(item.text) && item.left > one.left && item.left < one.inner) || (GOES_ON.test(one.text) && isCentered(end.line, line));
        return isBelow && end.line.page === line.page && end.line !== line && line.middle - end.line.middle < 2.3 * Math.max(line.height, end.line.height);
      });
      // 'Cause  Thermostat stuck' goes on below 'Cause' if that is only the first word of the passage.
      const last = over && over.text.length < 24 && over.price === undefined ? (open.find((one) => one !== over && one.parts.at(-1)!.place.line === over.line && one.left > over.left && one.text.length > 40 && !found.some(({ left }) => Math.abs(left - one.left) < 0.02)) ?? over) : over;
      const isLabel = last !== undefined && last.text.length < 30 && open.some((one) => one !== last && one.line === last.line && one.left > last.right && one.text.length < 30);
      if (last && goesOn(last, last.parts.at(-1)!.place, item, edgesOf(last), isLabel)) {
        const start = last.text.length + 1;
        last.text += ` ${item.text}`;
        last.parts = [...last.parts, { start, place: item.parts[0]!.place }];
        // Only one of them has a price.
        if (item.price !== undefined) Object.assign(last, { price: item.price, amount: item.amount });
        last.main = { from: last.main.from, to: last.text.length };
        last.right = Math.max(last.right, item.right);
        continue;
      }
      if (item.isRule) open = [];
      else open = [item, ...open.filter((one) => one !== last)];
      items.push(item);
    }
    if (below === undefined) continue;
    giveBelow(items, line, below);
    // What has its price below it ends there.
    open = open.filter(({ isBelow }) => !isBelow);
  }
  const jobLines = jobLinesIn(lines);
  for (const item of items) {
    if (jobLines.has(item.line) && item.main.from > 0 && !item.isDetail) item.isJob = true;
    if (item.isRule || !hasOwnRows(item, lines)) continue;
    if (item.price === undefined) item.isPaid = byLine.get(lines[lastLine(item).at + 1]!)?.some(({ kind, value }) => value > 0 && (kind === 'item' || kind === 'part')) ?? false;
    else item.isSum = isSumOfRows(item.price, lines.slice(lastLine(item).at + 1), byLine);
  }
  if (charged) markCharged(items, charged, (item) => isSumOfRows(item.price!, lines.slice(lastLine(item).at + 1), byLine));
  return items;
}

/** The price is part of a package, or somebody else has paid it. */
const COVERED = /\b(?:incl(?:uded|udes)?|free|n\/?c|no charge|complimentary|courtesy|waived|value|warranty|goodwill|internal|covered|recall)\b/i;

function markCharged(items: readonly Item[], { prices, isAll, isPaid, total, sums }: Charged, isSum: (item: Item) => boolean): void {
  const own = new Set(items.map(({ amount }) => amount));
  // The same price again is the same thing once more, or the total beside the name of the shop.
  const known = [...sums, ...[...prices].map(({ value }) => value)];
  // 'Labor  120.00' and 'Parts  80.00' can be the same money once more that stands beside the jobs.
  const isKnown = isAll && [...prices].every((price) => own.has(price));
  for (const item of items) {
    const { amount, price = 0 } = item;
    if (!amount || price <= 0) continue;
    if (prices.has(amount)) item.isCharged = isPaid || undefined;
    else if ((isKnown || price > total + 0.005) && !item.isDetail && !COVERED.test(item.line.text) && !known.some((value) => Math.abs(value - price) < 0.005) && !isSum(item)) item.isCharged = false;
  }
}

const lastLine = ({ parts }: Item): Line => parts.at(-1)!.place.line;

/** The lines around this one, up to the next gap. */
function passageOf({ at }: Line, lines: readonly Line[]): readonly Line[] {
  const isNear = (a: Line | undefined, b: Line | undefined) => a !== undefined && b !== undefined && a.page === b.page && Math.abs(b.middle - a.middle) < 2.3 * Math.max(a.height, b.height);
  let [first, last] = [at, at];
  while (first > at - 4 && isNear(lines[first - 1], lines[first])) first -= 1;
  while (last < at + 7 && isNear(lines[last], lines[last + 1])) last += 1;
  return lines.slice(first, last + 1);
}
const HALF = saysOnly('labor', 'labour', 'parts', 'part', 'materials', 'labor description', 'parts description');

/** Whether the next line belongs to it: it stands further to the right, or it says 'Labor'. */
function hasOwnRows(item: Item, lines: readonly Line[]): boolean {
  const end = lastLine(item);
  const next = lines[end.at + 1];
  const first = next?.cells.find(({ text }) => text.trim());
  if (!next || !first || next.page !== end.page || next.middle - end.middle > 2.3 * Math.max(next.height, end.height)) return false;
  return (first.left > item.left + 0.01 && first.left < item.left + 0.12) || HALF.test(next.shape.slice(first.from, first.to));
}

/** 'Front brakes  668.20', and below it the labor and each part with a price of its own. */
function isSumOfRows(price: number, rows: readonly Line[], byLine: ReadonlyMap<Line, readonly Amount[]>): boolean {
  let left = price;
  let count = 0;
  for (const row of rows) {
    const amount = byLine.get(row)?.at(-1);
    if (!amount) continue;
    if (!['item', 'part', 'fee', 'discount'].includes(amount.kind) || left < 0.005) return false;
    left -= amount.value;
    count += 1;
    if (Math.abs(left) < 0.005) return count > 1;
  }
  return false;
}

/** Where a new part of an invoice begins: 'A MAINTENANCE MINDER A1', 'JOB# 1', '2. Brakes'. */
export const isStart = ({ text }: Item): boolean => STARTS.test(text) && !/^(?:a|i)\s+[a-z]/.test(text) && !OF_JOB.test(text) && STARTS.test(spaced(text).text);
/** 'A  MAINTENANCE' and 'JOB# 2', but not 'C ABIN FILTER'. */
const STARTS = /^(?:(?:#\s?)?[A-K]\s+(?=[A-Z\d]{2})|(?:job|line|op|item|j)\s?[#:]?\s?\d+\b|#\s?\d+\s|\d{1,2}[.)]\s)/i;
/** 'JOB # 4 » 1 » 12740011 » FILTER' only tells for which part of the invoice it was used. */
const OF_JOB = /^(?:job|line)\s?#?\s?\d+\t.*\b\d{5,8}\b/i;
/** It is about the whole paper. */
const IS_HEAD = /:|\d[/-]\d|\*\*|#|\b(?:store|cashier|member|welcome|reg|sold by)\b/i;

/** '1 @ 214.99  214.99' is the price of what stands right above, up to where its part of the paper begins. */
function giveBelow(items: readonly Item[], line: Line, price: Price): void {
  const above: Item[] = [];
  let near = line;
  for (const item of items.toReversed()) {
    const end = item.parts.at(-1)?.place.line;
    if (item.price !== undefined || CHECKED.test(item.text) || !end || end.page !== line.page || end === line || near.middle - end.middle > 2.3 * Math.max(near.height, end.height) || line.at - end.at > 6) break;
    above.push(item);
    near = item.line;
    if (isStart(item)) break;
  }
  const start = above.findIndex(isStart);
  const head = above.findIndex(({ text }) => IS_HEAD.test(text));
  for (const item of above.slice(0, start >= 0 ? start + 1 : Math.min(2, head < 0 ? 2 : head))) Object.assign(item, price, { isBelow: true });
}
