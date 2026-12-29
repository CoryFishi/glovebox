import { toLiters } from '../format.ts';
import type { About, Said } from './paper.ts';
import { above, before, CLEAR, clearness, piecesAt, says, saysOnly, type Line, type Place } from './visit-lines.ts';

/** A fill-up: how much went into the tank, and what the pump's own numbers come to. Those tell it as well if nobody can read what kind of gas it was. */
export interface Fuel {
  liters: Said<number>;
  cost?: number;
}

/** Also '$.3.419', as some pumps print it. */
const NUMBER = /(?:(?<![\d.,])|(?<=\$ ?\.))\d{1,3}[.,]\d{2,3}(?!\d|[.,]\d)/g;
/** '3.299' */
const EXACT = /\d\.\d{3}(?!\d)/;
const GALLONS = says('gallons', 'gallon', 'gals', 'gal', 'volume', 'qty gal');
/** Milk comes in gallons too, but no price list calls a column 'Gallons' and then writes 3.89 below it for something else. */
const ONLY_GALLONS = saysOnly('gallons', 'gallon', 'gals', 'gal', 'volume', 'qty gal', 'total gallons', 'gallons pumped');
const LITERS = says('liters', 'litres', 'liter', 'litre', 'ltr', 'ltrs');
const PRICE = says('price gal', 'price per gal', 'price per gallon', 'price gallon', 'ppg', 'ppu', 'unit price', 'price unit', 'price', 'price l', 'price liter', 'price litre', 'per gallon', 'gal', 'price g');
const PUMP = says('pump', 'unleaded', 'regular', 'regular unl', 'unl', 'premium', 'midgrade', 'mid grade', 'plus', 'super', 'diesel', 'fuel', 'e85', 'octane', 'gasoline', 'fuel total', 'fuel sale');

export function fuelOn(lines: readonly Line[], { units }: About): Fuel | undefined {
  const isPump = lines.some(({ shape }) => PUMP.test(shape));
  if (!isPump && !lines.some(({ digits }) => EXACT.test(digits))) return undefined;
  const numbers = lines.flatMap((line) => [...line.digits.matchAll(NUMBER)].map((found) => {
    const place = { line, from: found.index, to: found.index + found[0].length };
    return { ...place, text: found[0].replace(',', '.'), value: Number(found[0].replace(',', '.')), is: kindOf(lines, place) };
  }));
  const isMoney = ({ line, from }: Place) => /\$ ?\.?$/.test(line.digits.slice(0, from));
  const volumes = numbers.filter((one) => (one.is === 'gallons' || one.is === 'liters') && !isMoney(one) && one.value > 0.3 && one.value < 400);
  const price = numbers.find(({ is, text }) => is === 'price' && EXACT.test(text)) ?? numbers.find(({ is }) => is === 'price');
  const [volume = price && withoutPoint(lines, price.value, numbers)] = volumes.sort((a, b) => b.text.length - a.text.length);
  if (!volume) return undefined;
  const cost = price && Math.round(volume.value * price.value * 100) / 100;
  const isProven = cost !== undefined && numbers.some(({ value }) => Math.abs(value - cost) < 0.021);
  // A gallon of milk or coolant isn't sold by the thousandth.
  if (!(isProven || EXACT.test(volume.text)) || !(isPump || (isProven && EXACT.test(volume.text) && EXACT.test(price?.text ?? '')))) return undefined;
  const isIn = volume.is === 'liters' ? 'metric' : GALLONS.test(volume.line.shape) ? 'us' : units;
  return {
    liters: { value: toLiters(volume.value, isIn), from: piecesAt(volume), sure: isProven || clearness(volume) > CLEAR },
    ...(cost !== undefined && { cost }),
  };
}

interface Numbered extends Place {
  text: string;
  value: number;
  is: ReturnType<typeof kindOf>;
}

/** '11669 G' was 11.669 gallons before the camera lost the point, if that many of them cost an amount on the paper. */
function withoutPoint(lines: readonly Line[], price: number, numbers: readonly Numbered[]): Numbered | undefined {
  return lines.flatMap((line) => [...line.digits.matchAll(/(?<![\d.,])\d{4,5}(?![\d.,])/g)].map((found): Numbered => {
    const place = { line, from: found.index, to: found.index + found[0].length };
    return { ...place, text: found[0], value: Number(found[0]) / 1000, is: kindOf(lines, place) === 'liters' ? 'liters' : 'gallons' };
  })).find(({ value }) => numbers.some((other) => Math.abs(other.value - value * price) < 0.006));
}

function kindOf(lines: readonly Line[], place: Place): 'gallons' | 'liters' | 'price' | undefined {
  const after = place.line.shape.slice(place.to, place.to + 9);
  const ahead = place.line.text.slice(0, place.from);
  // Only the price of a gallon has three digits behind the point: '$3.299'.
  if (/^ ?\/ ?[lg]/.test(after) || /(?:@|\bat) ?\$?$/i.test(ahead) || (/\$ ?\.?$/.test(ahead) && /\.\d{3}$/.test(place.line.digits.slice(place.from, place.to)))) return 'price';
  if (/^ ?(?:gal|g(?![a-z]))/.test(after)) return 'gallons';
  if (/^ ?(?:lltr|lltr|ltr|l(?![a-z\d]))/.test(after)) return 'liters';
  for (const label of [before(place), above(lines, place)]) {
    if (!label) continue;
    if (PRICE.test(label.shape) && /prlce|pp|per|\/|@/.test(label.shape)) return 'price';
    if (/@ ?\$?$/.test(label.shape)) return 'price';
    if ((/\.\d{3}$/.test(place.line.digits.slice(place.from, place.to)) ? GALLONS : ONLY_GALLONS).test(label.shape)) return 'gallons';
    if (LITERS.test(label.shape)) return 'liters';
  }
  return undefined;
}
