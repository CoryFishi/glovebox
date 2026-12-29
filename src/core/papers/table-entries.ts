import { formatMoney, toKm, toLiters } from '../format.ts';
import type { JobId } from '../jobs.ts';
import { nameFrom, readName } from '../name.ts';
import type { Listed } from './paper.ts';
import { costOf, isOn, isPrice, labelled, readerOf, readingOf, standOf, textOf, writtenDay, type Place, type Reader, type Work } from './table-cells.ts';
import type { Told as On } from './table-days.ts';
import type { Sheet } from './table-columns.ts';
import { cellOf, TO_DO, type Item } from './table-items.ts';
import { amountOf, currencyIn, distanceIn, isAmount, moneyOf, volumeIn } from './table-numbers.ts';
import { namesThing, upper } from './table-title.ts';
import { isBareDeed, isTrouble, isWish, isWork, type Told } from './table-work.ts';

/** Makes the entry that fits out of each line of a table. What has no field of its own goes into its text. */

/** Without a line, because whoever asks knows it. */
export type Entry = Listed extends infer One ? (One extends { line: number } ? Omit<One, 'line'> : never) : never;

/** `null` if nobody could say what the line is about. */
export function entriesOf(item: Item, on: On | null, place: Place): Entry[] | null {
  const cells = readerOf(item, place.sheet, place.facts.from);
  const car = carOf(cells, place);
  const entries = sortedOut({ item, cells, on: on?.on, unsure: on && !on.isSure ? ['on'] : [], place });
  return entries && entries.flatMap(inPieces).map(({ unsure = [], ...entry }) => ({ ...entry, ...(car && { car }), ...(unsure.length > 0 && { unsure: [...new Set(unsure)] }) }) as Entry);
}

/** The log takes so many characters. The rest of a long story goes into notes of the same day. */
export function inPieces(entry: Entry): Entry[] {
  const { on, text } = entry.filled as { on?: string; text?: string };
  const most = entry.kind === 'fuel' || entry.kind === 'to-do' ? 500 : 2000;
  if (!text || text.length <= most) return [entry];
  const end = Math.max(text.lastIndexOf('\n', most), text.lastIndexOf(' ', most));
  const cut = end > most / 2 ? end : most;
  const rest: Entry = { kind: 'note', filled: { ...(on && { on }), text: text.slice(cut).trim() }, ...(entry.unsure?.includes('on') && { unsure: ['on'] }) };
  return [{ ...entry, filled: { ...entry.filled, text: text.slice(0, cut).trim() } } as Entry, ...inPieces(rest)];
}

/** The full name of the car a line is about, if the file has it somewhere. */
function carOf(cells: Reader, { facts }: Place): string | undefined {
  const [name, year, make, model] = [cells.is('car'), cells.is('car-year'), cells.is('make'), cells.is('model')];
  if (model && (make || readName(model).make)) return nameFrom({ year: year || undefined, make, model });
  const called = name || facts.car;
  return called && (facts.cars.get(called) ?? called);
}

function sortedOut(work: Work): Entry[] | null {
  const { cells, on, place } = work;
  const said = [...cells.take('what'), ...cells.take('kind')].map(({ cell }) => cell).filter((cell) => !/^-?\d+$/.test(cell));
  const words = said.filter((one, index) => said.findIndex((other) => other.toLowerCase() === one.toLowerCase()) === index);
  if (isStillToDo(work) || (on === undefined && words.length > 0 && (cells.has('due') || isNextTime(work)))) return todoOf(work, words);
  const bought = volumeOf(work);
  if (bought) return fuelOf(work, words, bought);
  const all = words.join(', ');
  const isOther = isIncome(work) || cells.has('start') || isRefund(work) || isOwned(place.sheet) || words.some((one) => FILLED_UP.test(one)) || /^valuations?$/i.test(place.sheet.titles.at(-1) ?? '')
    || ((NO_WORK.test(words.at(-1) ?? '') || (HAPPENED.test(all) && !MENDED.test(all))) && place.told(all).jobs.length === 0);
  if (isOther || (SPENT.test(all) && place.told(all).jobs.length === 0)) return noteOf(work, words);
  return workOf(work, words);
}

const isIncome = ({ cells, place: { sheet } }: Work): boolean => isOn(cells.is('income')) || /^income$/i.test(sheet.titles.at(-1) ?? '');

function isRefund({ cells, place: { sheet, comma } }: Work): boolean {
  const cell = cells.is('cost');
  return isAmount(cell) && amountOf(cell, comma)!.value * (sheet.isMinus ? -1 : 1) < 0;
}

/** Lists of parts on the shelf. Nobody knows if they are in the car by now. */
const isOwned = ({ titles, heads, fields }: Sheet): boolean =>
  /\b(?:parts?|supplies|supply|spares?)\b.*\b(?:bought|purchase[sd]?|order(?:s|ed)?|inventory|stock|shelf|on hand)\b|^(?:supplies|spare parts|shopping list|equipment)$/i.test(titles.at(-1) ?? '')
  || heads.some(({ words }) => /^(?:part (?:supplier|quantity)|is equipped)$/.test(words))
  || (!fields.includes('odometer') && [/^(?:parts?|items?|products?)(?: (?:name|description))?$/, /^(?:qty|quantity)$/, /^(?:part|order|item|sku) (?:#|no)$/].every((one) => heads.some(({ words }) => one.test(words))));

const NOT_YET = /^(?:to[- ]?do|planned|plan|open|pending|scheduled|upcoming|backlog|not (?:started|done|yet)|in ?progress|testing|no|n|false|due|overdue|waiting|ordered|☐)$/i;
function isStillToDo({ item, cells, on, place }: Work): boolean {
  return isOn(cells.is('template')) || NOT_YET.test(cells.is('status')) || (on !== undefined && on > place.about.today) || [item.under, place.sheet.titles.at(-1)].some((title) => TO_DO.test(title ?? ''));
}

/** Round miles without a day, above all that the car had when somebody worked on it, are a plan. */
function isNextTime({ cells, place: { sheet, comma } }: Work): boolean {
  const milesIn = (cell: string) => readingOf(cell, comma)?.value ?? 0;
  const [planned, dated] = [milesIn(cells.is('odometer')), sheet.lines.filter((line) => cellOf(sheet, line, 'day'))];
  return planned > 0 && planned % 500 === 0 && !cells.has('cost') && !cells.has('shop') && !cells.has('by') && dated.length > 0 && dated.every((line) => milesIn(cellOf(sheet, line, 'odometer')) < planned);
}

/** Money that went to the car without anybody working on it. */
const SPENT = /^(?:car |loan |lease |monthly |auto )?payments?$|\b(?:parking(?! (?:br(?:ake|eak)|gear|pawl|cable|lever|lock|sensor|camera|light|lamp|aid|assist))|tolls?|e-?z ?pass|fas ?trak|tickets?|fines?|citation|loan|lease|car (?:payment|note)|monthly payment|financ\w+|down ?payment|purchased? (?:price|the|this)|(?:vehicle|car|truck) purchase|bought (?:it|the car|car|this|her|him|used|(?:brand )?new(?=\W*$| (?:from|at|in|for|with)\b)|the truck|truck)|sold|(?:for )?sale|trade[- ]?in|depreciation|ferry|rental|membership|gas card|(?:in|dealer) inventory|(?:listed|offered) (?:as|for)|(?:first|new|second|third|\d(?:st|nd|rd|th)) owner|owner(?:ship)? (?:reported|change\w*|transfer\w*)|purchase reported|manufactured|shipped to|repossess\w*|exported|imported)\b/i;

/** 'Airbags did not deploy' is no work, but 'Repaired after the accident' is. */
const HAPPENED = /\b(?:accident|collision|collided|rear[- ]ended|hit (?:by|a|an|my|the)|theft|stolen|vandali[sz]\w*|broken into|total(?:ed| loss)|salvage|hail|flood\w*)\b/i;
const MENDED = /\b(?:repair(?:ed|s)?|replaced?|fixed|installed|painted|repainted|body ?work|rebuilt|straightened)\b/i;

/* Fill-ups */

const FULL = /^(?:1|x+|y|yes|true|full|f|✓|✔|☑|100 ?%|filled(?: up)?|full tank|ja|s[ií]|sim|tak|oui|top(?:ped)?(?: off)?)$/i;
const NOT_FULL = /^(?:0|n|no|false|partial|part|p|not full|half|¼|½|¾|\d\/\d|nein|não|nao|nie|non|partial fill)$/i;
const NOTED_PARTIAL = /\b(?:partial(?:ly)?|not (?:quite )?(?:a )?full|(?:did|could)(?: not| ?n['’]?t) (?:quite )?(?:fill|top)|not all the way|half (?:a )?tank|(?:only|just) (?:put in |added |got )?(?:\$|\d|half|a (?:few|splash|couple))|not filled)\b/i;

function isFull({ cells, place: { sheet, facts } }: Work, words: string): boolean {
  if (facts.from === 'Spritmonitor') return cells.is('kind') !== '2';
  if (cells.has('partial')) return !(isOn(cells.is('partial')) || /^part/i.test(cells.is('partial')));
  const cell = cells.is('full');
  if (NOT_FULL.test(cell)) return false;
  if (FULL.test(cell)) return !NOTED_PARTIAL.test(words);
  // Where the full ones have a mark, a line without one wasn't.
  const column = sheet.fields.indexOf('full');
  if (!cell && column >= 0 && !sheet.lines.some((line) => NOT_FULL.test(line.cells[column] ?? ''))) return false;
  return !NOTED_PARTIAL.test(`${words} ${cell}`);
}

/** Words that only say that somebody bought gas. */
const GAS = '(?:(?:regular |unleaded )?(?:gas(?:oline)?|fuel|petrol)(?: (?:record|purchase|fill[- ]?up|up))?|fill(?:ed)?[- ]?up|fill|refuel(?:ing|led|ling)?|got gas|full tank)';
const ONLY_GAS = new RegExp(`^${GAS}$`, 'i');
/** 'Gas for the road trip', and 'Home charging' */
const FILLED_UP = new RegExp(`^(?:${GAS}|(?:(?:home|public|fast|dc|level \\d|overnight|ev|super) ?)*charg(?:e|ed|ing)(?: session)?)(?: (?:for|at|in|on|from|near)\\b.*)?$`, 'i');

interface Volume {
  value: number;
  /** What stands next to it. */
  words: string;
  /** Nobody has written it down, but it follows from what a gallon cost. */
  isMade?: boolean;
}

/** How much went into the tank. `null` if a line isn't about that. */
function volumeOf({ cells, place: { comma } }: Work): Volume | null {
  const [cell, price, cost] = (['volume', 'price', 'cost'] as const).map((field) => (isAmount(cells.is(field)) ? amountOf(cells.is(field), comma) : null));
  if (cell && cell.value > 0) return cell;
  const isOfGas = /\b(?:gas|fuel|ppg|pump|gallon|gal|lit(?:er|re))\b/.test(cells.headOf('price')?.words ?? '');
  return isOfGas && price && cost && price.value > 0 && cost.value > price.value ? { value: Math.round((cost.value / price.value) * 1000) / 1000, words: '', isMade: true } : null;
}

function fuelOf(work: Work, words: readonly string[], amount: Volume): Entry[] | null {
  const { cells, on, unsure, place: { about, comma, facts } } = work;
  const unit = volumeIn(amount.words) ?? volumeIn(cells.is('volume-unit')) ?? cells.headOf('volume')?.volume ?? facts.volume;
  if (on === undefined) return null;
  if (unit === 'kWh') return noteOf(work, words);
  const liters = unit === 'uk gal' ? Math.round(amount.value * 4546.09) / 1000 : toLiters(amount.value, unit === 'gal' ? 'us' : 'metric');
  const { km, said } = standOf(work);
  const paid = costOf(work);
  const each = cells.is('price');
  const price = moneyOf(each, about.currency, comma) && amountOf(each, comma)!.value;
  const product = price ? { amount: Math.round(price * amount.value * 100) / 100, currency: currencyIn(each, about.currency) ?? about.currency } : undefined;
  const cost = paid.cost ?? product;
  // One of the numbers is a slip of the pen, and nobody knows which.
  const isOff = !!cost && !!product && Math.abs(cost.amount - product.amount) > 0.25 * Math.max(cost.amount, product.amount);
  const notes = cells.take('notes').map(({ cell }) => cell);
  const where = [cells.is('station'), cells.is('shop'), cells.is('grade')].filter((cell) => cell && !/^(?:0|other)$/i.test(cell));
  // With the odometer, the miles since the last fill-up follow by themselves.
  const trip = cells.said('start', 'trip');
  const full = isFull(work, [...words, ...notes].join(' '));
  const mark = cells.is('full');
  const text = textOf(work, [
    [...new Set(where)].join(', '), ...words.filter((one) => !ONLY_GAS.test(one)), ...notes, !FULL.test(mark) && !NOT_FULL.test(mark) && mark,
    isOn(cells.is('missed')) && 'A fill-up before this one is missing.', said, ...(km === undefined ? trip : []), ...paid.said,
  ]);
  const beside = [...words, ...notes].map((one) => ({ one, jobs: doneBeside(one, work.place) })).filter(({ jobs }) => jobs.length > 0);
  const odometer = km !== undefined && { odometer: km };
  return [
    { kind: 'fuel', filled: { on, ...odometer, liters, full, ...(cost && { cost }), ...(text && { text }) }, unsure: [...unsure, ...(isOff ? ['liters', 'cost'] : amount.isMade ? ['liters'] : [])] },
    ...(beside.length > 0 ? [{ kind: 'work' as const, filled: { on, ...odometer, jobs: [...new Set(beside.flatMap(({ jobs }) => jobs))], text: beside.map(({ one }) => one).join('\n') }, unsure }] : []),
  ];
}

const EARLIER = /\b(?:last|ago|before|since|after|until|when|previous(?:ly)?|already|yesterday|next|time to|due|at \d|in (?:19|20)\d\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i;
/** Work that a remark about something else mentions: 'Also rotated the tires'. */
const doneBeside = (words: string, { told }: Place): JobId[] =>
  /\b(?:changed|replaced|rotated|installed|flushed|serviced|fixed|did|done|swapped|added|topped|refilled|new|put (?:in|on)|got)\b/i.test(words) && !EARLIER.test(words) && !isWish(words) ? told(words).jobs : [];

/* Work */

/** Kinds that say no more than the entry does by itself. */
const PLAIN_KIND = /^(?:(?:routine|scheduled|unscheduled|regular|general|preventive|preventative|normal|car|vehicle|auto) )?(?:services?|maintenance|maint\.?|repairs?|upgrades?|work|expenses?|costs?|other|misc\.?|(?:service |repair |upgrade )?record|general|routine|scheduled|preventive)$/i;
const UNTOLD = /^(?:other|misc\.?|miscellaneous|(?:car )?(?:expenses?|costs?))$/i;
/** Lines of an app's log in which nobody worked on the car. */
const NO_WORK = /^(?:notes?|memo|comments?|journal|diary|event|odometer(?: (?:reading|check|update|entry))?|(?:odometer |mileage )?reading(?: (?:reported|recorded|from \S+))?|mileage(?: (?:check|update|entry|log|reported|recorded))?|odo)$/i;
const isPlainKind = (kind: string) => PLAIN_KIND.test(kind.replace(/([a-z])([A-Z])/g, '$1 $2')) || NO_WORK.test(kind);

function workOf(work: Work, words: readonly string[]): Entry[] | null {
  const { item, cells, on, unsure, place } = work;
  const notes = cells.take('notes').map(({ cell }) => cell);
  const marked = cells.take('job').filter(({ cell }) => !NOT_FULL.test(cell));
  const used = cells.take('parts');
  const stand = standOf(work);
  const isBare = words.length === 0 && marked.length === 0 && used.length === 0 && notes.length === 0 && !(['cost', 'shop', 'by', 'share'] as const).some(cells.has);
  if (isBare) return stand.km === undefined || on === undefined ? null : noteOf(work, words);
  const what = cells.is('what');
  const all = [...words, ...notes].join('. ');
  const { jobs, title, text } = whatWasDone({
    what, kinds: what ? words.slice(1) : words, marked: marked.map(({ head, cell }) => (/^\p{L}{3,}/u.test(cell) && !FULL.test(cell) ? `${cell} ${head.text}` : head.text)),
    used: used.flatMap(({ head }) => (head.means.length === 0 ? [head.text] : [])), notes, above: [item.under, ...place.sheet.titles],
  }, place);
  if (jobs.length === 0 && isWish(what || all)) return on === undefined ? todoOf(work, words) : noteOf(work, words);
  if (jobs.length === 0 && isTrouble(what || all) && !cells.has('cost')) return on === undefined ? noteOf(work, words) : noticedOf(work, words);
  const who = whoOf(work);
  const isOwn = who.doneBy === undefined && BY_MYSELF.test(all);
  const isDone = jobs.length > 0 || marked.length > 0 || isWork(all) || who.doneBy !== undefined || used.length > 0 || (cells.has('cost') && what !== '' && !UNTOLD.test(what));
  // A visit without a word about what was done is no work that the log could name.
  const isUntold = jobs.length === 0 && !title;
  if (!isDone || (isUntold && used.length === 0)) return noteOf(work, words);
  if (on === undefined) return null;
  const paid = costOf(work);
  const parts = used.map(({ head, cell }) => (/^(?:(?:(?:spare|replacement|new) )?parts?(?: (?:used|#|number))?|spares?|products?|brand(?: (?:model|name|type))?|what i used|materials?)$/.test(head.words) ? cell : labelled(head, cell))).join(', ');
  const isList = parts.length > 500;
  const isTitle = isUntold && parts.length <= 120;
  const name = isUntold ? short(parts) : title;
  // With the odometer, the miles since the last time follow by themselves.
  if (stand.km !== undefined) cells.take('trip');
  // 'x' below 'Oil' only says that it was done, but '5 qt' says more.
  const measured = marked.filter(({ cell }) => !FULL.test(cell) && !isPrice(cell)).map(({ head, cell }) => labelled(head, cell));
  const status = cells.take('status').filter(({ cell }) => !FULL.test(cell) && !/^(?:done|completed?|finished|closed|paid|ok)$/i.test(cell)).map(({ head, cell }) => labelled(head, cell));
  const kept = textOf(work, [text, ...notes.filter((note) => !isSaid(place.told(note), jobs)), isList && parts, ...measured, stand.said, ...who.said, ...paid.said, ...status]);
  return [{
    kind: 'work',
    filled: {
      on, ...(stand.km !== undefined && { odometer: stand.km }), jobs, ...(name && { title: name }), ...((who.doneBy || isOwn) && { doneBy: who.doneBy ?? 'owner' }), ...(who.shop && { shop: who.shop }),
      ...(paid.cost && { cost: paid.cost }), ...(parts && !isList && !isTitle && { parts }), ...(kept && { text: kept }),
    },
    unsure,
  }];
}

const short = (title: string) => (title.length > 120 ? `${upper(title).slice(0, 119)}…` : upper(title));

interface Words {
  what: string;
  kinds: readonly string[];
  /** Headings of the columns with a mark. */
  marked: readonly string[];
  /** Headings of the columns with a product: 'Oil' above 'Mobil 1 5W-30' */
  used: readonly string[];
  notes: readonly string[];
  /** Headings above the line, and above the table. */
  above: readonly (string | undefined)[];
}

/** Puts together what was done, out of all places where a table can say it. */
function whatWasDone({ what, kinds, marked, used, notes, above }: Words, place: Place): Told {
  const { told } = place;
  const isBare = isBareDeed(what) && told(what).jobs.length === 0;
  const isOpen = what === '' || isPlainKind(what) || isBare;
  const own: Told = isOpen ? { jobs: [] } : told(what);
  const others = [...kinds.filter((kind) => !isPlainKind(kind)), ...marked].map((words) => ({ words, isMark: marked.includes(words), ...told(words) }));
  // Only a kind that names a job counts here, and only if nothing else does: 'Battery' above 'Cleaned the posts' isn't a new one.
  const isTold = own.jobs.length > 0 || (!isOpen && isWork(what.replace(/\b(?:renew\w*|new|did|done|complet\w*|perform\w*)\b/gi, '')));
  const named = others.filter(({ words, jobs, isMark }) => isMark || (!isTold && jobs.length > 0) || /^(?:safety )?recall$/i.test(words));
  const isSilent = isOpen && named.length === 0;
  const beside: Told[] = isSilent ? notes.map(told) : notes.map((note) => ({ jobs: doneBeside(note, place) }));
  // A list of oil changes is about nothing else, but one about tires can say 'Rotated'.
  const [heading] = isSilent ? above.flatMap((words) => (words ? [told(words)] : [])).filter(({ jobs }) => jobs.length > 0) : [];
  const under = heading && (beside.every(({ jobs }) => jobs.length === 0) || (heading.jobs.length === 1 && heading.jobs[0] !== 'new-tires')) ? [heading] : [];
  const jobs = [...new Set([own, ...named, ...beside, ...under, ...used.map(told)].flatMap((one) => one.jobs))];
  const last = isOpen && jobs.length === 0 ? (beside.find((one) => one.title)?.title ?? (what || kinds[0])) : undefined;
  // 'Car wash' says what 'By hand, waxed' is about.
  const about = jobs.length === 0 && !isOpen && !namesThing(what) ? kinds.find((kind) => !isPlainKind(kind) && namesThing(kind)) : undefined;
  // '6 month premium' says more about the insurance, but it isn't something else.
  const isMore = own.jobs.length === 0 && !isTold && named.length > 0;
  // 'Inspected air filter' stands in the text, and is only worth a title if nothing else was done.
  const marks = named.filter(({ isMark, words }) => isMark && (jobs.length === 0 || !/^(?:inspect|clean|adjust|lubricat|tighten|check)ed\b/.test(words)));
  const title = [isMore ? undefined : about && own.title ? `${about}: ${own.title}` : own.title, ...marks.map((one) => one.title), last].filter(Boolean).join(', ');
  const isLong = title.length > 120;
  const kept = [isMore || (isBare && last === undefined) ? what : own.text, isLong && title, ...others.filter((one) => !one.isMark && !isSaid(one, jobs) && one.words !== about).map(({ words }) => words)].filter((one) => one && (isLong || one !== title));
  return { jobs, ...(title && { title: short(title) }), ...(kept.length > 0 && { text: [...new Set(kept)].join('\n') }) };
}

/** Whether the jobs say all of it. */
const isSaid = (one: Told, jobs: readonly JobId[]): boolean => one.jobs.length > 0 && !one.text && !one.title && one.jobs.every((job) => jobs.includes(job));

/** 'Garage' alone is the owner's, but 'Garage One' and 'Home Town Auto' are shops. */
const OWNER = /^(?:(?:me|(?:did )?(?:it )?(?:by )?my ?self|i|diy|d\.i\.y|(?:at )?home|house|(?:(?:in )?my |own |in the )?(?:drive ?way|garage)|owner|self(?:[- ]?(?:service|performed|done|installed?))?)(?:\W+|$))+(?:$|(?<=[,;:(+&–—]\s*|\s-\s*)|(?:with|and|at|in|w|did|using|helped|plus|by)\b)/i;
/** 'Rotated the tires myself', but not 'Died in the driveway' */
const BY_MYSELF = /^(?!.*\b(?:not|\w+n['’]t|instead|rather)\b).*(?:\b(?:my ?self|diy|d\.i\.y)\b|\b(?:did|done|chang\w+|replaced|swapped|installed|rotated)\b[^.]{0,30}\bin (?:my|the) (?:drive ?way|garage)\b)/i;
const RELATIVE = /^(?:my )?(?:dad|father|mom|mother|brother|bro|sister|husband|hubby|wife|son|daughter|uncle|aunt|cousin|friend|buddy|neighbou?r|boyfriend|girlfriend|bf|gf|grandpa|grandma|room ?mate|(?:father|brother)[- ]in[- ]law|fil|bil)\b/i;
/** They sell parts. Whoever writes them down has mostly done the work alone. */
const STORE = /^(?:auto ?zone|o['’]?\s?reill?e?y(?:['’]?s)?|advance(?: auto(?: parts)?)?|napa(?! (?:auto ?)?care)(?: auto parts)?|rock ?auto(?:\.com)?|amazon(?:\.com)?|e-?bay|car-?parts(?:\.com| store)?|fcp ?euro|summit(?: racing)?|harbor freight|1a ?auto|parts ?geek|(?:auto )?parts store|online|home depot|lowe['’]?s|menards|ace hardware|tractor supply)\b.*$/i;
const ANY_SHOP = /^(?:(?:the|a|local) )?(?:shop|garage|mechanic|indy|independent|(?:service|repair) (?:facility|shop|center|station))$/i;
/** They register and test cars, or write reports about them. Nobody takes a car there to have work done. */
const OFFICE = /\b(?:dmv|mvd|bmv|rmv|motor vehicles?|dept|department|bureau|ministry|secretary|registry|(?:emissions?|smog|inspection|test(?:ing)?)(?: (?:test(?:ing)?|inspection))? (?:station|program|lane)|station #? ?\d+|police|sheriff|highway patrol|insurance|(?:damage|accident|police) report|county|tax (?:office|collector)|auction|manufacturer|(?:state|government) agency|(?:independent|other|data|information) source|(?:self|owner|customer|user)[- ](?:reported|entered))\b/i;
export const isOffice = (words: string): boolean => OFFICE.test(words);
const isName = (words: string) => words.length <= 120 && /\p{L}/u.test(words) && ![OWNER, RELATIVE, STORE, ANY_SHOP, OFFICE].some((is) => is.test(words));
/** 'Teo (mobile)' is called Teo. */
const MANNER = /\s*\((?:mobile|local|indy|independent|dealer|shop|garage|friend|neighbou?r|cash)\)$/i;

/** Who did it. A shop is a shop, but 'me' and 'Dad' aren't. */
function whoOf({ cells }: Work): { doneBy?: 'owner' | 'shop'; shop?: string; said: string[] } {
  const [by, where] = [cells.is('by'), cells.is('shop')];
  const [byHead, whereHead] = [cells.headOf('by'), cells.headOf('shop')];
  const say = (head: Pick<NonNullable<typeof byHead>, 'text' | 'words'> | undefined, words: string) => (words && head && !ANY_SHOP.test(words) ? [labelled(head, words)] : []);
  if (/\bdiy|self/i.test(byHead?.text ?? '') && (FULL.test(by) || NOT_FULL.test(by))) {
    return FULL.test(by) ? { doneBy: 'owner', said: say(whereHead, where) } : { doneBy: 'shop', ...(isName(where) && where ? { shop: where, said: [] } : { said: say(whereHead, where) }) };
  }
  const shop = [where, by].find((name) => name && isName(name) && !MANNER.test(name)) ?? [where, by].find((name) => name && isName(name));
  const helper = RELATIVE.test(by) ? { text: 'Done by', words: 'done by' } : byHead;
  const isOwner = OWNER.test(by) || (OWNER.test(where) && !shop);
  const said = [...(by === shop || OWNER.test(by) ? [] : say(helper, by)), ...((where === shop && !isOwner) || /^(?:me|my ?self|self|diy|home|i)$/i.test(where) ? [] : say(whereHead, where))];
  if (isOwner) return { doneBy: 'owner', said };
  if (shop) return { doneBy: 'shop', shop: shop.replace(MANNER, ''), said: MANNER.test(shop) ? [...said, ...say(shop === where ? whereHead : byHead, shop)] : said };
  return { ...([by, where].some((name) => ANY_SHOP.test(name)) && { doneBy: 'shop' as const }), said };
}

/* Everything else */

function noticedOf(work: Work, words: readonly string[]): Entry[] {
  const { km, said } = standOf(work);
  const text = textOf(work, [...words, ...work.cells.take('notes').map(({ cell }) => cell), said]);
  return [{ kind: 'noticed', filled: { on: work.on!, ...(km !== undefined && { odometer: km }), ...(text && { text: upper(text) }) }, unsure: work.unsure }];
}

/** What isn't work keeps its words. Its mileage is worth an entry of its own. */
function noteOf(work: Work, words: readonly string[]): Entry[] | null {
  const { cells, on, unsure } = work;
  const { km, said } = standOf(work);
  const { cost, said: paid } = costOf(work);
  const notes = cells.take('notes').map(({ cell }) => cell);
  // 'Gas $' says more than its number.
  const forWhat = words.length === 0 && cost ? (cells.headOf('cost')?.words ?? '').replace(/\b(?:cost|price|total|amount|paid|usd|dollars?)\b|[^a-z ]/g, '').trim() : '';
  const first = [...wordsThatTell(words), upper(forWhat), ...(cost ? [formatMoney(cost)] : [])].filter(Boolean).join(', ');
  // The day of a trip is its last one. Where it began is only worth a note if the trip has a name.
  const trip = cells.has('start') ? [...(cells.has('until') ? cells.said('day') : []), ...cells.said('start', 'trip'), ...(cells.take('until'), [])] : cells.said('trip');
  const isNamed = first !== '' || notes.length > 0 || km === undefined;
  const text = textOf(work, [
    first, isIncome(work) && 'Income', ...notes, ...(isNamed ? trip : []), ...(km !== undefined && on === undefined ? cells.said('odometer') : [said]), ...paid,
    ...cells.said('station', 'shop', 'by'), ...cells.said('volume').map((volume) => `${volume} ${cells.is('volume-unit')}`), ...cells.said('price', 'grade'),
  ]);
  const entries: Entry[] = [
    ...(km !== undefined && on !== undefined ? [{ kind: 'mileage' as const, filled: { on, odometer: km }, unsure }] : []),
    ...(text ? [{ kind: 'note' as const, filled: { ...(on !== undefined && { on }), text: upper(text) }, unsure }] : []),
  ];
  return entries.length > 0 ? entries : null;
}

const wordsThatTell = (words: readonly string[]) => words.filter((one, index) => index === 0 || !isPlainKind(one));

function todoOf(work: Work, words: readonly string[]): Entry[] | null {
  const { cells, on, unsure, place: { about: { today }, facts, told } } = work;
  const isAhead = on !== undefined && on > today;
  const [stand, cost] = [standOf(work), costOf(work)];
  const dues = cells.take('due');
  const day = [isAhead ? on : undefined, ...dues.map(({ cell }) => writtenDay(cell))].find((one) => one && one > today);
  const km = dues.flatMap(({ head, cell }) => (isAmount(cell) && amountOf(cell)!.value >= 1000 ? [toKm(amountOf(cell)!.value, (distanceIn(cell) ?? head.distance ?? facts.distance) === 'mi' ? 'us' : 'metric')] : []))[0] ?? (isAhead || on === undefined ? stand.km : undefined);
  const said = wordsThatTell(words).join(', ');
  const done = on !== undefined && !isAhead && /^(?:done|completed?|finished|yes|x|✓|✔|☑)$/i.test(cells.is('status')) ? on : undefined;
  // Somebody planned it for a day that has passed, or noticed it on that day.
  const days = on === undefined || isAhead || done ? [] : cells.said('day', 'date', 'month', 'year');
  const text = [said, ...cells.take('notes').map(({ cell }) => cell), ...days, ...(cost.cost ? [`Cost: ${formatMoney(cost.cost)}`] : cost.said), ...cells.said('every', 'shop', 'by', 'parts'), ...(km === undefined || km !== stand.km ? cells.said('odometer') : []), ...cells.rest()].filter(Boolean).join('\n');
  if (!text) return null;
  const { jobs } = told(said.replace(/\b(?:needs?|needed|should|to do|soon|next|due|maybe|get|buy)\b/gi, ' '));
  const due = { ...(day && { on: day }), ...(km !== undefined && { odometer: km }) };
  return [{ kind: 'to-do', filled: { text: upper(text), ...(jobs.length === 1 && { job: jobs[0]! }), ...(Object.keys(due).length > 0 && { due }), ...(done && { done }) }, unsure: isAhead ? unsure : [] }];
}
