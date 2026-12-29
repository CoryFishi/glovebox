import type { JobId } from '../jobs.ts';
import { jobsIn } from './job-words.ts';
import { STAMP, type Blocks, type Line } from './table-blocks.ts';
import { calledBy, calledIn, cardOn, carIn } from './table-cars.ts';
import { contentOf, isCounter, type Sheet } from './table-columns.ts';
import { dayOf } from './table-days.ts';
import { appOf } from './table-facts.ts';
import type { Field } from './table-heads.ts';
import { TO_DO } from './table-items.ts';
import { saidIn, wholeOf } from './table-line.ts';
import { isTrouble, isWork } from './table-work.ts';

/** Whether a file is about a car at all, and what it says outside of its tables. */

const CAR_WORDS = /\b(?:car|truck|suv|van|vehicle|parking|insurance|tolls?|oil change|tires?|brakes?|engine|transmission|coolant|antifreeze|spark plugs?|wipers?|alignment|rotat(?:e|ed|ion)|odometer|mileage|mpg|dealer(?:ship)?|mechanic|serpentine|alternator|radiator|muffler|exhaust|struts?|shocks?|windshield|headlights?|tail ?lights?|rotors?|calipers?|smog|emissions?|gas(?:oline)?|fuel|car wash|registration|check engine)\b/i;
/** Things with an engine that have hours instead of miles, and those at home. */
const NO_CAR = /\b(?:mowers?|lawn|chain ?saws?|snow ?blowers?|generators?|boats?|outboard|tractors?|furnace|hvac|water heater|dishwasher|gutters?|aircraft|airplane)\b/i;
/** The meters at home count as an odometer does, and what they have counted is paid by the gallon as well. */
const METERED = /\b(?:service address|read date|billing (?:period|days?)|days billed|kwh us(?:ed|age)|therms?|[ch]cf|(?:water|electric|utility) (?:bill|meter|usage|account)|gas (?:bill|meter)|utilities|power & light)\b/i;
/** People also have these done to their houses. */
const AT_HOME: readonly JobId[] = ['registration', 'inspection', 'insurance', 'battery', 'bulb', 'air-conditioning', 'air-filter', 'software', 'key-battery', 'look-over', 'hinges'];
const WHEN: readonly Field[] = ['day', 'date', 'month', 'year', 'until', 'due', 'every', 'status'];

export function isAboutCars(blocks: Blocks, sheets: readonly Sheet[]): boolean {
  if (appOf(blocks)) return true;
  const columns = sheets.flatMap(({ heads, fields, lines }) => heads.map(({ words }, column) => ({ words, field: fields[column]!, lines, column, trip: heads[fields.indexOf('trip')]?.words ?? '' })));
  const titles = [...blocks.loose.flatMap(({ cells }) => cells), ...sheets.flatMap((sheet) => sheet.titles)];
  const stands = columns.filter(({ field }) => field === 'odometer');
  if (stands.some(({ words, lines, column }) => /\b(?:odo\w*|mil\w*age|speedo\w*)\b/.test(words) || lines.some(({ cells }) => /^[\d,. ]+k? ?(?:mi|miles|km)$/i.test(cells[column] ?? '')))) return true;
  if ([...titles, ...columns.map(({ words }) => words)].some((text) => METERED.test(text))) return false;
  // How long and how far somebody ran, or drove to learn it.
  const has = (...fields: Field[]) => columns.some(({ field }) => fields.includes(field));
  if (has('trip') && columns.some(({ words }) => /^(?:minutes?|mins?|duration|time|hours?|hrs?)$/.test(words)) && !has('odometer', 'start', 'volume', 'cost', 'share')) return false;
  // 'Miles' can be those of a flight, but hardly if they add up like on an odometer.
  const isCounted = stands.some(({ words, lines, column, trip }) => {
    const content = contentOf(lines, column, false);
    return /\b(?:miles?|mi|kms?|kilomet\w+|reading)\b/.test(`${words} ${trip}`) && content.middle >= 3000 && isCounter(content);
  });
  if (isCounted || columns.some(({ words, field }) => field !== 'nothing' && /\bmpg\b|100 ?km|per gal|octane/.test(words))) return true;
  if (columns.some(({ words }) => /^(?:balance|debit|credit|withdrawals?|deposits?|account(?: #)?)$/.test(words))) return false;
  if (columns.some(({ words, field }) => field === 'volume' && !/qty|quantity|volume/.test(words))) return true;
  if (!columns.some(({ field }) => WHEN.includes(field)) && !titles.some((title) => TO_DO.test(title))) return false;
  const lines = sheets.flatMap(({ lines: all }) => all.slice(0, 200)).filter(({ cells }) => /[a-z]{3}/i.test(cells.join(' ')));
  if ([...titles, ...lines.map(({ cells }) => cells.join(' '))].some((text) => NO_CAR.test(text))) return false;
  const [about, others] = [true, false].map((is) => lines.filter(({ cells }) => tellsOfCar(cells.join(' ')) === is)) as [Line[], Line[]];
  const dues = others.filter(({ cells }) => cells.some((cell) => DUES.test(cell)));
  return about.length > 0 && about.length + dues.length >= lines.length * (titles.some(namesCar) ? 0.2 : 0.4);
}

const tellsOfCar = (text: string): boolean => CAR_WORDS.test(text) || jobsIn(text).some((job) => !AT_HOME.includes(job));
/** A license can be one for fishing, but hardly in the same list as an oil change. */
const DUES = /^(?:(?:new|car|license|licence) )?(?:plates?|tags?|tabs|sticker|licen[sc]e|title|dmv)(?: (?:fees?|renewal|renewed|sticker|tags?|tabs|plates?))?$/i;

const namesCar = (text: string): boolean => carIn(text) !== undefined || calledIn(text)?.is === 'car';

export interface Beside {
  /** Lines that tell of a day: 'Bought 5/3/2019 with 42,000 miles' */
  stories: Line[];
  /** What the owner has written down about the car itself: 'Tire size: 235/60R17' */
  data: { at: number; text: string } | null;
  left: number[];
}

/** What the lines above the tables say. Titles, the name of the car and sums are no entries, and nobody misses them. */
export function besideIn(loose: readonly Line[], shops: readonly string[]): Beside {
  // 'Purchase date' and 'Purchase mileage' often stand below each other, but they are about the same day.
  const isBought = ({ cells }: Line) => /^\W*(?:purchase|bought|acquired)/i.test(cells.find(Boolean)!);
  const [bought, others] = [loose.filter(isBought), loose.filter((line) => !isBought(line))];
  const together = bought.length > 0 ? [{ ...bought[0]!, cells: [bought.map(({ cells }) => wholeOf(cells)).join(', ')] }] : [];
  const stories = [...together, ...others].filter((line) => isStory(line, shops));
  const told = new Set([...stories.map(({ at }) => at), ...(stories[0] === together[0] ? bought.map(({ at }) => at) : [])]);
  // 'Civic' next to 'Plate: ABC-1234' is the name of the car.
  const isCard = ({ cells }: Line) => (({ card }) => !!card?.has('words') && calledBy(card) !== undefined)({ card: cardOn(cells) });
  const rest = loose.filter((line) => !told.has(line.at) && !isCard(line));
  const data = rest.flatMap((line) => {
    const text = pairsIn(line).join('\n');
    return text ? [{ at: line.at, text }] : [];
  });
  // Whatever stands first is what the list is called.
  const isTitle = (line: Line) => line === loose[0] && line.cells.filter(Boolean).length === 1 && wholeOf(line.cells).length < 60;
  const left = rest.filter((line) => !data.some(({ at }) => at === line.at) && !isTitle(line) && !isKnown(line)).map(({ at }) => at);
  return { stories, data: data.length > 0 ? { at: data[0]!.at, text: data.map(({ text }) => text).join('\n') } : null, left };
}

function isStory(line: Line, shops: readonly string[]): boolean {
  const text = wholeOf(line.cells);
  const { day, odometer } = saidIn(text, shops, false);
  if (dayOf(day)?.year === undefined || /\b(?:period|report|exported|printed)\b/i.test(text)) return false;
  return odometer !== '' || /\b(?:bought|purchased?|acquired|sold|delivered)\b/i.test(text) || (isWork(text) && !isKnown(line));
}

/** The log knows these by itself, or they follow from the other lines. */
const KNOWN = /^\W*(?:(?:model )?year|make|model|vehicles?|car|vin|(?:license |licence )?(?:plate|tag)|license|licence|owner|name|driver|units?|currency|date|today|page|sheet|version|current|starting|ending|total|grand|average|avg|sum|mpg|miles|mileage|odometer|period|from|to|start|end|report|instructions?|legend|key|how to|enter|copyright|©|https?)\b/i;

/** 'Engine: 3.4 V6', or 'Engine' next to '3.4 V6'. */
function pairsIn({ cells }: Line): string[] {
  const all = cells.filter(Boolean);
  const pairs: string[] = [];
  for (let index = 0; index < all.length; index += 1) {
    const cell = all[index]!;
    const isWhole = /^[a-z][^:]{1,30}: *\S/i.test(cell);
    const isLabel = /^[a-z][^:\d]{1,30}:?$/i.test(cell) && all[index + 1] !== undefined && (/:$/.test(cell) || all.length % 2 === 0);
    if (!isWhole && !isLabel) return [];
    const pair = isWhole ? cell : `${cell.replace(/ *:$/, '')}: ${all[(index += 1)]}`;
    if (!KNOWN.test(pair)) pairs.push(pair);
  }
  return pairs;
}

function isKnown({ cells }: Line): boolean {
  const text = wholeOf(cells);
  const isTitle = !/\d/.test(text) && text.split(' ').length < 6 && !isWork(text) && !isTrouble(text);
  return isTitle || KNOWN.test(text) || STAMP.test(text) || (namesCar(text) && text.length < 60) || /\b(?:log|records?|history|maintenance|tracker|expenses|spread ?sheet|list|costs|template|notes)\b/i.test(text) || !/[a-z]{3}/i.test(text);
}
