import { jobsIn } from './job-words.ts';
import type { Blocks, Line, Table } from './table-blocks.ts';
import { contentOf, isCounter, type Sheet } from './table-columns.ts';
import { dayIn, dayOf } from './table-days.ts';
import { headOf, UNNAMED, type Field } from './table-heads.ts';
import { isWish, isWork } from './table-work.ts';

/** Reads lines that say everything in a row, such as '3/14/20 oil change, 84,207 mi, $45 at Desert Auto'. */

const FIELDS = ['day', 'odometer', 'what', 'shop', 'volume', 'price', 'cost'] as const satisfies readonly Field[];
/** `what` is what is left of the line. */
export type Said = Record<(typeof FIELDS)[number], string>;
const NOTHING: Said = { day: '', odometer: '', what: '', shop: '', volume: '', price: '', cost: '' };

interface Found {
  text: string;
  from: number;
  to: number;
}

/** A list without columns, or one whose commas were taken for their borders. Its first day tells where it begins. */
export function listIn({ tables, loose }: Blocks, shops: readonly string[]): Sheet | null {
  const [table] = tables;
  if (table && (tables.length > 1 || !table.isBare || table.lines.filter(isCut).length <= table.lines.length / 2)) return null;
  const all = [...loose, ...(table?.lines ?? [])];
  const days = all.map(({ cells }) => dayAt(wholeOf(cells)) !== null);
  const from = days.indexOf(true);
  return days.filter(Boolean).length < 2 ? null : sheetOfLines(all.slice(from), all.slice(0, from).map(({ cells }) => wholeOf(cells)), shops);
}

/** The day at the start of the line ends in the middle of a cell: '3/14/20 oil change' */
function isCut({ cells }: Line): boolean {
  const day = dayAt(wholeOf(cells));
  return day !== null && day.from < 4 && !cells.some((_, column) => wholeOf(cells.slice(0, column + 1)).length === day.to);
}

/** All of a line. A comma can have cut '84,207' in two. */
export function wholeOf(cells: readonly string[]): string {
  const filled = cells.filter(Boolean);
  return filled.slice(1).reduce((line, cell, index) => {
    const before = filled[index]!;
    const isLabel = /^[a-z][^\d,]{1,30}$/i.test(before) && /^[\p{Sc}\d]/u.test(cell);
    return line + (/\d$/.test(before) && /^\d{3}(?!\d)/.test(cell) ? ',' : /:$/.test(before) ? ' ' : isLabel ? ': ' : ', ') + cell;
  }, filled[0] ?? '');
}

/** The lines of a list without columns, as if somebody had put them into some. */
export function sheetOfLines(lines: readonly Line[], titles: string[], shops: readonly string[]): Sheet {
  const texts = lines.map(({ cells }) => wholeOf(cells));
  const said = withStands((takesBare) => texts.map((text) => (/^\W*(?:19|20)\d\d\W*$/.test(text) ? { ...NOTHING, day: text } : storyIn(text, shops, takesBare))));
  return { titles, heads: FIELDS.map(() => UNNAMED), isBare: true, fields: FIELDS, lines: lines.map((line, index) => ({ ...line, cells: FIELDS.map((field) => said[index]![field]) })) };
}

/** '3/14/2025 @ 84,207' below 'Last done' has two things in it. */
export function withStandsApart(table: Table): Table {
  const { heads, lines } = table;
  if (heads.some(({ means }) => means.includes('odometer') || means.includes('start'))) return table;
  const column = heads.findIndex(({ means }, at) => {
    const filled = lines.flatMap(({ cells }) => cells[at] || []);
    return means[0] !== 'due' && means[0] !== 'every' && filled.filter((cell) => standBeside(cell)).length * 2 > filled.length;
  });
  if (column < 0) return table;
  const cut = lines.map((line) => {
    const { day, stand } = standBeside(line.cells[column] ?? '') ?? { day: line.cells[column] ?? '', stand: '' };
    return { ...line, cells: [...heads.map((_, at) => (at === column ? day : (line.cells[at] ?? ''))), stand] };
  });
  return { ...table, heads: [...heads, headOf('Mileage')], lines: cut };
}

function standBeside(cell: string): { day: string; stand: string } | null {
  const day = dayAt(cell);
  const stand = day && /^[\s·@(,;:|/–—-]*(?:at )?(~?\d[\d,.]*(?: ?k)?(?: ?(?:mi(?:les)?|kms?))?)[\s·),;:|–—-]*$/i.exec(without(cell, day))?.[1];
  return stand && Number(stand.replace(/\D/g, '')) * (/k$/i.test(stand) ? 1000 : 1) >= 1000 ? { day: day.text, stand } : null;
}

/** What each column can also be called. A table that has one of them doesn't need another. */
const ALIKE = { odometer: ['odometer', 'start', 'trip'], cost: ['cost', 'price', 'share', 'job'], shop: ['shop', 'by', 'station'] } as const satisfies Partial<Record<Field, readonly Field[]>>;
type Lacking = keyof typeof ALIKE;

/** Adds the columns that a table lacks if its words have them: 'Oil change at Desert Auto, $45' */
export function withWordsRead(sheet: Sheet, shops: readonly string[]): Sheet {
  const { heads, fields, lines } = sheet;
  const lacks = (['odometer', 'cost', 'shop'] as const).filter((field) => !ALIKE[field].some((one) => fields.includes(one)));
  const what = fields.indexOf('what');
  if (lacks.length === 0 || what < 0) return sheet;
  const said = withStands((takesBare) => lines.map(({ cells }) => {
    const words = cells[what] ?? '';
    return words && !isWish(words) && isWork(words) ? readOut(words, lacks, shops, takesBare) : { ...NOTHING, what: words };
  }));
  const found = lacks.filter((field) => said.some((one) => one[field]));
  if (found.length === 0) return sheet;
  return {
    ...sheet, heads: [...heads, ...found.map(() => UNNAMED)], fields: [...fields, ...found],
    lines: lines.map((line, index) => ({ ...line, cells: [...heads.map((_, column) => (column === what ? said[index]!.what : (line.cells[column] ?? ''))), ...found.map((field) => said[index]![field])] })),
  };
}

/** Numbers without a unit are its mileage only if they rise with the days. */
function withStands(read: (takesBare: boolean) => Said[]): Said[] {
  const said = read(true);
  return isCounter(contentOf(said.map(({ odometer }) => ({ cells: [odometer] })), 0, false)) ? said : read(false);
}

/** A remark across the columns of a table: 'Sold it 5/3/2026 with 120,000 miles'. `null` if there is no column for its words. */
export function remarkIn({ fields }: Sheet, line: string, shops: readonly string[]): string[] | null {
  const words = fields.indexOf(fields.includes('what') ? 'what' : 'notes');
  if (words < 0) return null;
  const said = storyIn(line, shops, false);
  const others = (['odometer', 'cost', 'shop'] as const).filter((field) => said[field]);
  const isPlaced = others.every((field) => fields.includes(field));
  return fields.map((field, column) => (column === words ? (isPlaced ? said.what : line) : field === 'day' ? said.day : isPlaced && others.includes(field as 'cost') ? said[field as 'cost'] : ''));
}

/** What isn't about work or gas stays as somebody wrote it. */
function storyIn(line: string, shops: readonly string[], takesBare: boolean): Said {
  const said = saidIn(line, shops, takesBare);
  if (said.volume || isWork(said.what) || jobsIn(said.what).length > 0) return said;
  const day = dayAt(line);
  return { ...NOTHING, day: said.day, odometer: said.odometer, what: day && day.from < 4 ? tidy(without(line, day)) : line };
}

export function saidIn(line: string, shops: readonly string[], takesBare = true): Said {
  const day = dayAt(line);
  const said = readOut(without(line, day), ['odometer', 'cost', 'shop', 'price', 'volume'], shops, takesBare);
  return { ...said, what: day ? tidy(said.what) : said.what, day: day?.text ?? '' };
}

/** Takes some things out of a line. `takesBare`: a number without a unit can be the mileage. */
function readOut(line: string, wanted: readonly (Lacking | 'price' | 'volume')[], shops: readonly string[], takesBare: boolean): Said {
  const said = { ...NOTHING };
  let rest = line;
  const take = (field: (typeof wanted)[number], found: Found | null) => {
    if (!found || !wanted.includes(field)) return;
    said[field] = found.text;
    rest = without(rest, found);
  };
  take('price', priceIn(rest));
  take('cost', costIn(rest));
  take('odometer', standIn(rest, takesBare));
  take('volume', volumeIn(rest, said.price !== ''));
  const shop = wanted.includes('shop') ? shopIn(rest, shops) : null;
  if (shop?.isApart) rest = without(rest, shop);
  // Nobody wants to read their own story with pieces missing.
  const sentences = line.split(/(?<=\p{L}{3}|\d)[.!?]\s+(?=\p{Lu})/u);
  const isStory = sentences.length > 1 && sentences.some((sentence) => sentence.split(/\s+/).length > 6);
  return { ...said, shop: shop?.text ?? '', what: rest === line ? line : tidy(isStory ? line : rest) };
}

const without = (line: string, found: Found | null | undefined): string => (found ? `${line.slice(0, found.from)} · ${line.slice(found.to)}` : line);
const tidy = (words: string): string => words.replace(/\(\s*·\s*\)|\[\s*·\s*\]/g, '·').replace(/[\s·|•,;:–—-]*·[\s·|•,;:–—-]*/g, ' · ').replace(/^[\s·|•,;:.–—-]+|[\s·|•,;:–—-]+$/g, '').replace(/ · (?=\()/g, ' ').replaceAll(' · ', ', ').replace(/\s+/g, ' ');

/** At the start of a line, even '3/14' and '2019' are days. */
export function dayAt(line: string): Found | null {
  const words = [...line.matchAll(/[^\s,]+,?/g)].slice(0, 4);
  for (let count = words.length; count > 0; count -= 1) {
    const last = words[count - 1]!;
    const start = words[0]!.index + /^[-–—•*(]*/.exec(words[0]![0])![0].length;
    const text = line.slice(start, last.index + last[0].length).replace(/[\s:;,–—-]+$/, '');
    if (dayOf(text)) return { text, from: start, to: start + text.length };
  }
  const found = dayIn(line);
  return found && { text: line.slice(found.from, found.to), from: found.from, to: found.to };
}

const found = (match: RegExpMatchArray | null | undefined, group = 0): Found | null =>
  (match?.[group] ? { text: match[group].trim(), from: match.index!, to: match.index! + match[0].length } : null);

const MONEY = '(?:(?:us|ca)?\\p{Sc} ?\\d(?:[\\d,]*\\d)?(?:\\.\\d{1,3})?|\\d[\\d.,]* ?(?:€|£|dollars|bucks|usd|cad|eur)(?![a-z]))';
/** '@ $3.45/gal' */
const priceIn = (line: string) => found(line.match(new RegExp(`(?:@|at)? ?(${MONEY}|\\d\\.\\d{2,3}) ?(?:/|per|a) ?(?:gal(?:lon)?|g|l|lit(?:er|re))\\b`, 'iu')), 1) ?? found(line.match(/@ ?(\p{Sc}? ?\d\.\d{2,3})(?![\d.])/iu), 1);

/** With several prices, only the total is what it cost. */
function costIn(line: string): Found | null {
  const all = [...line.matchAll(new RegExp(MONEY, 'giu'))];
  const isTotal = ({ index, 0: text }: RegExpExecArray) => /\b(?:total|paid|cost|came to|all in|altogether)\W*$/i.test(line.slice(0, index)) || /^ ?(?:total|all in|altogether|out the door)\b/i.test(line.slice(index + text.length));
  const one = all.length === 1 ? all[0] : all.find(isTotal);
  if (!one) return null;
  const before = /(?:\b(?:(?:total|paid|cost|came to|all in|altogether|for)\b[\s:=]*)+)$/i.exec(line.slice(0, one.index))?.[0].length ?? 0;
  const after = /^ ?(?:total|all in|altogether|out the door|paid|cash)\b/i.exec(line.slice(one.index + one[0].length))?.[0].length ?? 0;
  return { text: one[0].trim(), from: one.index - before, to: one.index + one[0].length + after };
}

const NOT_NOW = /\b(?:every|each|in|after|next|due|until|till|within|another|last(?:ed)?|warranty|good for|only|than|over|under|by)\b\W*(?:\w+\W+)?$/i;
/** '84,207 mi', '84k', 'odo 84207' and, if it could be one, '84207'. */
function standIn(line: string, takesBare: boolean): Found | null {
  const numbers = [...line.matchAll(/(?<![\w\p{Sc}#./-])(?:(?:at|@) ?)?(?:(?:odo(?:meter)?|mileage|miles?)\b[\s:@=]*)?(~? ?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d)?(?: ?k\b)?(?: ?(?:miles?|mi|kms?|kilometers?)\b)?)(?![\d/%-]|\.\d| ?(?:qts?|quarts?|psi|mm|cca|amps?|w\b|v\b|v6|v8))/giu)];
  const all = numbers.flatMap((match) => {
    const [whole, text = ''] = match;
    const value = Number(text.replace(/[^\d.]/g, '')) * (/k/i.test(text.replace(/km|kilo/gi, '')) ? 1000 : 1);
    const isBare = !/^(?:at |@ ?)?[a-z]/i.test(whole) && !/k|mi/i.test(text);
    const isOther = NOT_NOW.test(line.slice(0, match.index)) || /^\W*(?:service|check|maintenance|interval|warranty|tune|tires?|points?|miles? (?:service|check|warranty))\b/i.test(line.slice(match.index + whole.length));
    if (value < 1000 || value > 999_999 || isOther || (isBare && (!takesBare || value < 10_000 || !/^\W*(?:\d{5,6}|\d{2,3},\d{3})\W*$/.test(text)))) return [];
    return [{ ...found(match, 1)!, isBare }];
  });
  return all.find(({ isBare }) => !isBare) ?? all[0] ?? null;
}

/** 'A gallon of coolant' isn't gas. */
function volumeIn(line: string, hasPrice: boolean): Found | null {
  const match = line.match(/(?<![\w.])(\d{1,3}(?:\.\d{1,3})? ?(?:gal(?:lon)?s?|lit(?:er|re)s?|l))\b/i);
  return match && (hasPrice || /\b(?:gas|fuel|petrol|diesel|fill(?:ed)?(?: |-)?up|filled|regular|unleaded|premium)\b/i.test(line)) ? found(match, 1) : null;
}

/** A period ends the name, but not in 'St. Louis Tire'. */
const NAMED = "[\\w'’&-]*(?:\\.(?=\\w)[\\w'’&-]*|(?<=\\b(?:[A-Z]|St|Mt|Ft|Dr|Jr|Sr|Bros|Co|Mr|Mrs))\\.)*";
const NAME = `[A-Z0-9]${NAMED}(?: (?:[A-Z&]${NAMED}|of|and|the))*`;
const SHOP_WORDS = /^(?!(?:driver|passenger|manufacturer|dad|mom)\b)[A-Z]\w*['’]s [A-Z]|\b(?:auto(?:motive)?|garage|motors?|tires?|lube|mufflers?|exhaust|radiator|body|towing|express|center|service|shop|dealer(?:ship)?|repairs?|brakes?|mechanics?|customs|collision|glass|transmissions?|honda|toyota|ford|chevrolet|chevy|gmc|buick|nissan|subaru|hyundai|kia|mazda|jeep|dodge|ram|bmw|volkswagen|vw|lexus|acura)\b/i;
/** A shop the owner knows, or '… at Desert Auto', or 'New tires - Desert Tire'. */
export function shopIn(line: string, shops: readonly string[]): (Found & { isApart: boolean }) | null {
  const lower = line.toLowerCase();
  const known = [...shops].sort((a, b) => b.length - a.length).find((name) => name.length > 2 && new RegExp(`(?<!\\w)${name.toLowerCase().replace(/[^\w\s]/g, '\\$&')}(?!\\w)`).test(lower));
  if (known) {
    const from = lower.indexOf(known.toLowerCase());
    const before = /(?:[-–—·(,@]|\b(?:at|by))\s*$/i.exec(line.slice(0, from));
    return { text: known, from: before?.index ?? from, to: from + known.length, isApart: before !== null };
  }
  const named = new RegExp(`(?:\\b(?:[Aa]t|[Bb]y)|@) (?:the )?(${NAME})`).exec(line);
  if (named?.[1] && !/^\d/.test(named[1]) && jobsIn(named[1]).length === 0) return { ...found(named, 1)!, isApart: true };
  const behind = new RegExp(`(?:\\s[-–—·]\\s+|\\(|,\\s+)(${NAME})\\)?\\W*$`).exec(line);
  return behind?.[1] && behind[1].includes(' ') && SHOP_WORDS.test(behind[1]) && jobsIn(behind[1]).length === 0 ? { ...found(behind, 1)!, isApart: true } : null;
}
