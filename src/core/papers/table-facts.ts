import { nameFrom } from '../name.ts';
import type { About } from './paper.ts';
import type { Blocks } from './table-blocks.ts';
import { carIn, isCarName, isSameCar } from './table-cars.ts';
import type { Sheet } from './table-columns.ts';
import type { Field } from './table-heads.ts';
import { cellOf } from './table-items.ts';
import { amountOf, distanceIn, volumeIn, type Distance, type Volume } from './table-numbers.ts';

/** What a file says as a whole: who wrote it, about which cars, and in which units. */

export interface Facts {
  /** The app that wrote it. */
  from: string | undefined;
  /** The full names of its cars, by what its lines call them. */
  cars: ReadonlyMap<string, string>;
  /** The car that all of it is about. In somebody's own spreadsheet, only the lines above the tables tell here. */
  car: string | undefined;
  distance: Distance;
  volume: Volume;
  /** Nothing in the file tells its units. */
  isOpen: boolean;
}

/** Headings and titles that only one app has. */
const APPS: readonly [name: string, is: RegExp][] = [
  ['Road Trip', /^road trip csv/m],
  ['aCar', /^acar version$|^fill-up records$/m],
  ['Fuelio', /^import csv date format$|^dist unit$/m],
  ['Drivvo', /^refuell?ing$/m],
  ['Fuel Log', /^make\nmodel\nnote\ndistance\nvolume\nconsumption$/m],
  ['Simply Auto', /^record desc$|^recurring\ndue miles$|^departure odo\narrival odo$/m],
  ['Fuelly', /^fuelup date$|^gas brand$/m],
  ['Spritmonitor', /^bc consumption$/m],
  ['LubeLogger', /^is fill to full$|^initial odometer$|^is equipped$|^part supplier$|^date\ndescription\ncost\nnotes\nodometer\ntags(?:\n|$)|^date created\ndate modified$/m],
];

export function appOf({ tables, loose }: Blocks): string | undefined {
  const words = [...loose.flatMap(({ cells }) => cells), ...tables.flatMap(({ titles, heads }) => [...titles, ...heads.map((head) => head.words)])].filter(Boolean).join('\n').toLowerCase();
  return APPS.find(([, is]) => is.test(words))?.[0];
}

/** A list of cars, as most exports have it in front. But 'Car' above somebody's own list of days is only what it is about. */
export function isGarage(sheet: Sheet, from: string | undefined): boolean {
  const { titles, fields } = sheet;
  const hasDays = (['day', 'date', 'month', 'year', 'due'] as const).some((field) => fields.includes(field));
  return (/^(?:vehicles?|cars?|my (?:vehicles?|cars?)|garage)$/i.test(titles.at(-1) ?? '') && (from !== undefined || !hasDays)) || ((fields.includes('make') || fields.includes('model')) && !hasDays) || isFleet(sheet);
}

/** Each car once, with the day somebody bought it. */
function isFleet({ heads, fields, lines }: Sheet): boolean {
  const isBought = /\b(?:purchased?|bought|acquired|acquisition)\b/.test(heads[fields.indexOf('day')]?.words ?? '');
  // Without a column for the work, the remarks count as that.
  const isLog = fields.some((field, column) => field === 'odometer' || field === 'volume' || (field === 'what' && heads[column]!.means.includes('what')));
  if (!isBought || isLog) return false;
  const named = [...fields.keys()].filter((column) => ['car', 'make', 'model', 'car-year'].includes(fields[column]!));
  return named.length > 0 && new Set(lines.map(({ cells }) => named.map((column) => cells[column]).join('\n'))).size === lines.length;
}

const INTERVAL = /^\W*(?:every |each )?(?:\d{1,3},?\d00 ?(?:mi(?:les?)?|kms?|kilomet(?:er|re)s?)|\d{1,3}k(?: ?mi(?:les)?)?|(?:\d+|two|three|four|six|twelve) ?(?:days|weeks|months|years?)|(?<=\b(?:every|each) )(?:day|week|month|year)|(?:bi-?|semi-?)?(?:daily|weekly|monthly|quarterly|yearly|annual(?:ly)?))\W*$/i;
/** What to do every month and every 5,000 miles, with a day here and there. It doesn't tell which of it was done on that day. */
export function isChecklist({ heads, fields, lines }: Sheet): boolean {
  const linesWith = (field: Field, is: (cell: string) => boolean) => lines.filter(({ cells }) => is(cells[fields.indexOf(field)] ?? '')).length;
  const isInterval = (cell: string) => INTERVAL.test(cell);
  const intervals = [...heads.map(({ text }) => text), ...lines.flatMap(({ cells }) => cells)].filter(isInterval).length;
  // With an interval in every line, it has a line for each job.
  return intervals > 1 && linesWith('every', isInterval) * 2 < lines.length && linesWith('day', Boolean) * 3 < lines.length;
}

/** Fuelio numbers its kinds of costs and has their names in a list of its own. */
export function withKinds(sheets: readonly Sheet[]): Sheet[] {
  const columnOf = ({ heads }: Sheet, name: RegExp) => heads.findIndex(({ words }) => name.test(words));
  const names = new Map(sheets.filter(({ fields }) => !fields.includes('cost')).flatMap((sheet) => {
    const [id, name] = [columnOf(sheet, /^cost type id$/), columnOf(sheet, /^(?:cost type )?name$/)];
    return id < 0 || name < 0 ? [] : sheet.lines.map(({ cells }) => [cells[id], cells[name] ?? ''] as const);
  }));
  return sheets.map((sheet) => {
    const id = columnOf(sheet, /^cost type id$/);
    if (id < 0 || !sheet.fields.includes('cost')) return sheet;
    const named = (cells: readonly string[]) => cells.map((cell, column) => (column === id ? (names.get(cell) ?? '') : cell));
    return { ...sheet, fields: sheet.fields.map((field, column) => (column === id ? 'kind' : field)), lines: sheet.lines.map((line) => ({ ...line, cells: named(line.cells) })) };
  });
}

/** What the lines of such a list call each car, and its full name. */
export function carsListed(sheet: Sheet): [name: string, full: string][] {
  return sheet.lines.flatMap((line): [string, string][] => {
    const is = (field: 'car' | 'what' | 'make' | 'model' | 'car-year' | 'year') => cellOf(sheet, line, field);
    const name = is('car') || is('what');
    // Some people call their car 'Toyota Camry' and write 'LE' as its model.
    const isNamed = !is('make') && isCarName(name) && !isCarName(is('model'));
    const full = is('model') && !isNamed ? nameFrom({ year: is('year') || is('car-year'), make: is('make'), model: is('model') }) : name;
    return name || full ? [[name || full, full]] : [];
  });
}

export function factsOf(blocks: Blocks, sheets: readonly Sheet[], about: About, isMonthFirst: boolean | undefined): Facts {
  const from = appOf(blocks);
  const garages = sheets.filter((sheet) => isGarage(sheet, from));
  const cars = new Map(garages.flatMap(carsListed));
  const only = cars.size === 1 ? [...cars.values()][0] : cars.size === 0 ? carAbove(from ? blocks : { tables: [], loose: blocks.loose }) : undefined;
  // 'Vehicle ID: 3' can tell cars apart, but it is no name.
  const numbers = new Set(sheets.flatMap((sheet) => sheet.lines.map((line) => cellOf(sheet, line, 'car'))).filter((name) => /^\d+$/.test(name) && !cars.has(name)));
  for (const number of numbers) cars.set(number, numbers.size > 1 ? `Car ${number}` : (only ?? ''));
  return { from, cars, car: only, ...unitsOf(blocks, sheets, garages, about, isMonthFirst) };
}

/** 'Make: Pontiac' and 'Model: Torrent' in lines of their own, or '2008 Pontiac Torrent maintenance log'. */
function carAbove({ tables, loose }: Blocks): string | undefined {
  const said = new Map<string, string>();
  for (const { cells } of loose) {
    cells.forEach((cell, column) => {
      const [, name = '', value = ''] = /^(year|make|model|vehicle|car)(?:\s*:\s*(.*))?$/i.exec(cell) ?? [];
      const next = value || (/^(?:[^:]*:|\w+)$/.test(cell) ? (cells[column + 1] ?? '') : '');
      if (name && next && !said.has(name.toLowerCase())) said.set(name.toLowerCase(), next);
    });
  }
  const [year, make, model] = ['year', 'make', 'model'].map((name) => said.get(name));
  if (model) return nameFrom({ year: /^\d{4}$/.test(year ?? '') ? year : undefined, make, model });
  const texts = [...tables.flatMap(({ titles }) => titles), ...loose.flatMap(({ cells }) => cells)];
  const [name = said.get('vehicle') ?? said.get('car'), ...others] = texts.flatMap((text) => carIn(text) ?? []);
  return others.every((other) => isSameCar(name!, other)) ? name : undefined;
}

interface Units {
  distance: Distance;
  volume: Volume;
  isOpen: boolean;
}

function unitsOf({ loose, tables }: Blocks, sheets: readonly Sheet[], garages: readonly Sheet[], about: About, isMonthFirst: boolean | undefined): Units {
  const heads = sheets.flatMap((sheet) => sheet.heads.filter((_, column) => sheet.fields[column] !== 'nothing' || /mpg|per (?:mi|km)|100 ?km/.test(sheet.heads[column]!.words)));
  const words = heads.map((head) => head.words);
  const settings = settingsIn(garages, appOf({ loose, tables }));
  const beside = [...loose.flatMap((line) => line.cells), ...tables.flatMap(({ titles }) => titles)];
  const distance = settings.distance ?? usual([...heads.map((head) => head.distance), ...words.map(byEconomy)])
    ?? usual(unitsIn(sheets, ['odometer', 'trip', 'start', 'distance-unit'], distanceIn)) ?? usual(beside.map((cell) => (/\d|unit/i.test(cell) ? distanceIn(cell) : undefined)));
  const volume = settings.volume ?? usual(heads.map((head) => head.volume)) ?? usual(unitsIn(sheets, ['volume', 'price', 'volume-unit'], volumeIn)) ?? byPrice(sheets, about.currency);

  const isUs = about.units === 'us';
  const isBritish = about.currency === 'GBP';
  if (distance ?? volume) {
    return {
      distance: distance ?? (volume === 'L' && !isBritish ? 'km' : volume === 'kWh' ? (isUs ? 'mi' : 'km') : 'mi'),
      volume: volume ?? (distance === 'km' || isBritish ? 'L' : 'gal'),
      isOpen: false,
    };
  }
  // Hardly anybody outside of the US writes the month first, and hardly anybody there counts in kilometers.
  const isTold = isUs ? isMonthFirst === true || words.some((name) => /\bmil(?:e)?age\b/.test(name)) : isMonthFirst === false && !isBritish;
  const hasNumbers = sheets.some(({ fields }) => fields.some((field) => field === 'odometer' || field === 'volume' || field === 'trip'));
  return { distance: isUs ? 'mi' : 'km', volume: isUs ? 'gal' : 'L', isOpen: hasNumbers && !isTold };
}

const byEconomy = (words: string): Distance | undefined => (/\bmpge?\b|mi(?:les?)? per/.test(words) ? 'mi' : /\bkm|100 ?km/.test(words) ? 'km' : undefined);

/** The unit most of them have. */
function usual<U>(units: readonly (U | undefined)[]): U | undefined {
  const counts = new Map<U, number>();
  for (const unit of units) if (unit !== undefined) counts.set(unit, (counts.get(unit) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const unitsIn = <U>(sheets: readonly Sheet[], fields: readonly string[], unitOf: (words: string) => U | undefined) =>
  sheets.flatMap((sheet) => sheet.fields.flatMap((field, column) => (fields.includes(field) ? sheet.lines.slice(0, 300).map((line) => unitOf((line.cells[column] ?? '').replace(/\d/g, ' '))) : [])));

/** Fuelio writes 0 for kilometers and liters, 1 for miles and gallons, and 2 for British gallons. Fuel Log starts with 1. */
function settingsIn(garages: readonly Sheet[], from: string | undefined): { distance?: Distance | undefined; volume?: Volume | undefined } {
  const first = from === 'Fuel Log' ? 1 : 0;
  const said = (field: Field, words: string) => garages.map((sheet) => {
    const column = first ? sheet.heads.findIndex((head) => head.words === words) : sheet.fields.indexOf(field);
    return sheet.lines[0]?.cells[column];
  }).find(Boolean) ?? '';
  const [distance, volume] = [said('distance-unit', 'distance'), said('volume-unit', 'volume')];
  const unit = <U>(code: string, units: readonly U[]) => (/^\d$/.test(code) ? units[Number(code) - first] : undefined);
  return { distance: unit(distance, ['km', 'mi'] as const) ?? distanceIn(distance), volume: unit(volume, ['L', 'gal', 'uk gal'] as const) ?? volumeIn(volume) };
}

/** Gas costs more than 2.60 a gallon nearly everywhere, and hardly more than that a liter. */
function byPrice(sheets: readonly Sheet[], currency: string): Volume | undefined {
  if (!['USD', 'CAD', 'EUR'].includes(currency)) return undefined;
  const prices = sheets.flatMap((sheet) => sheet.lines.flatMap((line) => {
    const [volume, price, cost] = (['volume', 'price', 'cost'] as const).map((field) => amountOf(cellOf(sheet, line, field))?.value);
    return volume && (price || cost) ? [price || cost! / volume] : [];
  })).sort((a, b) => a - b);
  const middle = prices[prices.length >> 1];
  return middle === undefined ? undefined : middle > 2.6 && middle < 12 ? 'gal' : middle < 0.95 && middle > 0.3 ? 'L' : undefined;
}
