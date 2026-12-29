import { toKm, type Units } from '../format.ts';
import type { About, Said } from './paper.ts';
import { above, before, CLEAR, clearness, hasWords, isSplit, LEGIBLE, piecesAt, says, saysLast, saysOnly, type Line, type Place } from './visit-lines.ts';

/** Where the odometer stood when the car came in. Other numbers of the visit can prove it: when it left, and when the next service is due. */

interface Distance extends Place {
  value: number;
  /** What it is in, if the paper tells. */
  units?: Units | undefined;
  /** `loose` if nothing but the 'miles' behind it tells that it is one at all. */
  is: 'in' | 'here' | 'loose' | 'out' | 'later' | 'something';
}

const NUMBER = /(?:(?<![\w,/#$%-]|(?<![A-Za-z]{3})\.|[#$] )|(?<=odometer|mileage|odo))(?:\d{1,3}(?: ?[,.’'] ?\d{3})+|\d{1,3} \d{3}(?= ?k?m)|\d{1,7})(?:\.\d(?!\d))?(?![\d%]|[.,:]\d|-\d|[A-Za-z]{2,}\d)/gi;
/** '45,120 / 45,122', and '41,306 mi in / 41,318 mi out', which needs no other words. */
const PAIR = /(?<![\w.,/-])(\d[\d,.]{0,9}\d|\d)(?<named> ?(?:miles?|mi|mls?|kms?)\.? in)? ?(?:\/|-|–|to|\|) ?(\d[\d,.]{0,9}\d|\d)(?![\d%]|[.,/-]\d)/i;
/** The number before the second one of two, whatever is left of the words between them: '41,306 mi1es.in / 41,318 out'. */
const FIRST = /(?<![\d,.])(\d[\d,.]*\d)[a-z. ]{0,20}[/–-] ?$/i;
const WAY = /^ ?(?:miles?|mi|mls?|kms?)\.? (in|out)(?= ?(?:$|[\t/|,;)]))/i;
const UNIT = /^ ?(?:\([^)]*\) ?)?(?<unit>miles?|mi|mls?|kms?|kilomet(?:er|re)s?)\b(?! ?(?:\/|per))/i;

const [IN_AND_OUT, OUT, IN, HERE, KM, MILES] = [
  says('mileage in out', 'miles in out', 'odometer in out', 'odo in out', 'mi in out', 'mileage in and out', 'mileage in mileage out', 'in out miles', 'in out mileage', 'km in out', 'mileage out in'),
  saysLast('mileage out', 'miles out', 'odometer out', 'odo out', 'mi out', 'out miles', 'out mileage', 'km out', 'ending mileage', 'mileage at departure', 'out'),
  saysLast('mileage in', 'miles in', 'odometer in', 'odo in', 'mi in', 'in miles', 'in mileage', 'km in', 'starting mileage', 'mileage at arrival', 'incoming mileage', 'mileage at service', 'mileage at time of service', 'current mileage', 'current odometer', 'present mileage'),
  [saysLast('mileage', 'milage', 'mileage reading', 'mileage today', 'odometer', 'odometer reading', 'odometer today', 'odometr', 'odo', 'odom', 'mlg', 'kilometrage', 'speedometer', 'speedo'), saysOnly('miles', 'vehicle miles', 'current miles', 'miles today', 'mi', 'kilometers', 'kilometres', 'kms', 'km'), /(?<![a-z])meter[ \d]*- ?m[^a-z]*$/],
  says('kilometers', 'kilometres', 'kilometrage', 'kms', 'km'),
  says('miles', 'mi'),
] as const;
/** Short for miles out. In 'Hollow Bend, MO 63999' it is Missouri. */
const MO = saysOnly('mo');
/** Forms with a line for the state have 'MI 49999' for a town in Michigan. */
const TOWN = /(?<![a-z])(?:ml 4[89]|mo 6[3-5])\d{3}$/;
/** 'Here is what we did at 71,905 miles' */
const DONE = says('did at', 'done at', 'performed at', 'completed at', 'serviced at', 'came in at', 'came in with', 'arrived with', 'arrived at');
/** '72,918 on Dec 14' is about another day than the one the paper is from. */
const ON_A_DAY = /^ ?(?:mi(?:les)?\.? )?(?:on|as of) (?:[a-z]{3}|\d)/i;
/** Words that make a distance something else than where the odometer stands today. */
const LATER = says('next', 'due', 'due at', 'every', 'return', 'come back', 'until', 'expires', 'before', 'by', 'or', 'next service', 'oil life', 'change at', 'replace at', 'service at', 'rotation at', 'reaches', 'see you', 'see you again', 'again at');
const SOMETHING = says(
  'warranty', 'warr', 'guarantee', 'interval', 'last', 'last service', 'previous', 'prior', 'since', 'recheck', 're torque', 'retorque', 'torque', 'within', 'over', 'up to', 'treadwear', 'tread', 'free', 'per', 'for', 'after', 'delivery miles', 'delivery', 'del miles', 'purchase',
  'range', 'mpg', 'trip', 'loaner', 'drove', 'driven', 'test drove', 'test drive', 'test driven', 'road tested', 'road test', 'drive vehicle', 'drive car', 'plus', 'additional', 'less than', 'more than', 'about', 'remaining', 'left', 'limit', 'towed', 'tow', 'points', 'high mileage', 'rental', 'psi', 'radius',
);

const numberOf = (text: string): number => Number(text.replace(/[,’' ]/g, '').replace(/\.(?=\d{3})/g, ''));

function distancesIn(lines: readonly Line[], car: Line | undefined): Distance[] {
  return lines.flatMap((line) => {
    const pair = PAIR.exec(line.digits);
    if (pair) {
      const place = { line, from: pair.index, to: pair.index + pair[0].length };
      const [came, left] = [numberOf(pair[1]!), numberOf(pair[3]!)];
      const label = [before(place), above(lines, place)].find((one) => one && (IN_AND_OUT.test(one.shape) || isHere(one.shape)));
      if ((label || pair.groups!.named) && left >= came && left - came < 1000 && came > 9) {
        const end = pair.index + pair[1]!.length;
        const start = place.to - pair[3]!.length;
        const units = unitsOf(line, end, '') ?? unitsOf(line, place.to, label?.shape ?? '');
        return [{ line, from: place.from, to: end, value: came, units, is: 'in' as const }, { line, from: start, to: place.to, value: left, units, is: 'out' as const }];
      }
    }
    return [...line.digits.matchAll(NUMBER)].flatMap((found): Distance[] => {
      const place = { line, from: found.index, to: found.index + found[0].length };
      const value = numberOf(found[0]);
      const kind = besideCar(kindOf(lines, place), place, car);
      const more = value - numberOf(FIRST.exec(line.digits.slice(0, place.from))?.[1] ?? '');
      return value > 0 && value < 1_000_000 && kind ? [{ ...place, value, ...kind, ...(value > 999 && more >= 0 && more < 1000 && { is: 'out' as const }) }] : [];
    });
  });
}

const isHere = (shape: string): boolean => HERE.some((rule) => rule.test(shape));
/** '2008 Pontiac Torrent, 148,356 miles' */
const CAR = /(?<!\d)(?:19|20)\d\d [a-z]{3}[^.]*$/;

/** 'your 2022 Hyundai Tucson today (36,410 miles)', '2014 Chevy Equinox 2.4L, 139,560 miles' */
const CAR_AHEAD = /(?<![\d/.-])(?:19|20)\d\d [a-z]{3}[a-z\d -]*(?:\d\.\d ?l)?,? ?\(?$/;

/** Only the unit right behind the number or the words next to it tell what a number is. */
function kindOf(lines: readonly Line[], place: Place): Pick<Distance, 'is' | 'units'> | null {
  const { line, from, to } = place;
  const isNamed = UNIT.test(line.text.slice(to));
  if (/^ ?(?:mi(?:les?)? ?@|(?:miles?|mi|kms?|k) ago\b)/i.test(line.text.slice(to)) || TOWN.test(line.shape.slice(0, to))) return null;
  const way = WAY.exec(line.text.slice(to))?.[1]?.toLowerCase();
  if (way) return { is: way === 'in' ? 'in' : 'out', units: unitsOf(line, to, '') };
  // 'PUMP 11' can stand below 'ODOMETER'.
  const own = line.cells.find((cell) => cell.from <= from && to <= cell.to);
  const labels = [before(place), own && hasWords(line.text.slice(own.from, from)) ? null : above(lines, place)];
  for (const label of labels) {
    if (!label) continue;
    // 'Mileage In: 45,120 Out: 45,122'
    const near = label.where === 'before' ? label.shape.slice(label.shape.search(/[^\d]*$/)) : label.shape;
    const words = /[a-z]{2}/.test(near) ? near : label.shape;
    const units = unitsOf(line, to, words);
    if (IN.test(words) || (IN_AND_OUT.test(label.shape) && label.where === 'above')) return { is: 'in', units };
    if (LATER.test(label.shape)) return isNamed || isHere(words) || /\d{4}/.test(line.text.slice(from, to).replace(/\D/g, '')) ? { is: 'later', units } : null;
    if (SOMETHING.test(label.shape)) return isNamed ? { is: 'something', units } : null;
    if (MO.test(words) || (OUT.test(words) && /ml|odo|km/.test(label.shape))) return { is: 'out', units };
    if (isHere(words) && ON_A_DAY.test(line.text.slice(to))) return { is: 'loose', units };
    if (isHere(words) || (isNamed && label.where === 'before' && DONE.test(words)) || (isNamed && label.where === 'before' && CAR.test(label.shape))) return { is: 'here', units };
  }
  if (!isNamed) return null;
  const end = line.shape.indexOf('\t', to);
  const around = line.shape.slice(line.shape.lastIndexOf('\t', from) + 1, end < 0 ? undefined : end);
  const isOther = LATER.test(around) || SOMETHING.test(around);
  return { is: isOther ? 'something' : isInHead(line, place) || isNoted(line, place) ? 'here' : 'loose', units: unitsOf(line, to, '') };
}

/** '08 TORRENT  161,740 mi', or alone in the line below the car. Without a unit it is only a guess. */
function besideCar(kind: ReturnType<typeof kindOf>, { line, from, to }: Place, car: Line | undefined): ReturnType<typeof kindOf> {
  const ahead = line === car && UNIT.test(line.text.slice(to)) ? CAR_AHEAD.exec(line.shape.slice(0, from))?.[0] : undefined;
  if (ahead && !LATER.test(ahead) && !SOMETHING.test(ahead)) return { is: 'here', units: unitsOf(line, to, '') };
  if ((kind && kind.is !== 'loose') || !car || line.page !== car.page || !/^\d{2,3},?\d{3}$/.test(line.digits.slice(from, to))) return kind;
  const own = line.cells.find((cell) => cell.from <= from && to <= cell.to);
  const isAlone = own !== undefined && !/[a-z\d]/i.test(line.text.slice(own.from, from) + line.text.slice(to, own.to).replace(UNIT, ''));
  // 'UNIT NO:' in the column before has another meaning for it.
  if (!isAlone || /(?:[:#]|\b(?:no|number|id)\b)\W*$/i.test(line.text.slice(0, own.from)) || !(line === car || (Math.abs(line.at - car.at) === 1 && line.cells.length === 1))) return kind;
  return kind ? { ...kind, is: 'here' } : { is: 'loose', units: undefined };
}

/** Somebody's own note: '3/22/25 - 141,870 mi', with nothing else in the line. Numbers as round as 3,000 are about when to come back, and '12 miles' about the way to the customer. */
function isNoted(line: Line, { from, to }: Place): boolean {
  const rest = (line.text.slice(0, from) + line.text.slice(to).replace(UNIT, '')).replace(/\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}|\b[a-z]{3,9}\.? \d{1,2},? \d{4}\b/i, '');
  const value = numberOf(line.digits.slice(from, to));
  return !/[a-z\d]/i.test(rest) && value > 999 && value % 500 !== 0;
}

/** 'June 18, 2026 • 5,214 miles • RO 612408' */
function isInHead(line: Line, { from, to }: Place): boolean {
  const parts = [...line.text.matchAll(/[^•·|\t]+/g)].map((found) => ({ text: found[0], from: found.index, to: found.index + found[0].length }));
  const own = parts.find((part) => part.from <= from && to <= part.to);
  return own !== undefined && !/[a-z\d]/i.test(line.text.slice(own.from, from)) && UNIT.test(line.text.slice(to)) && !/[a-z\d]/i.test(line.text.slice(to, own.to).replace(UNIT, ''))
    && parts.some(({ text }) => /\b(?:\d{1,4}[/-]\d{1,2}[/-]\d{2,4}|(?:19|20)\d\d|vin|ro)\b/i.test(text));
}

function unitsOf(line: Line, to: number, label: string): Units | undefined {
  const unit = UNIT.exec(line.text.slice(to))?.groups?.unit?.toLowerCase();
  if (unit) return unit.startsWith('k') ? 'metric' : 'us';
  return KM.test(label) ? 'metric' : MILES.test(label) ? 'us' : undefined;
}

const RANKS: Readonly<Record<Distance['is'], number>> = { in: 3, here: 2, loose: 1, out: 0.5, later: 0, something: 0 };
/** Services are due after a round number of miles. */
const isRound = (distance: number) => distance >= 1000 && distance <= 30_000 && distance % 250 === 0;

/** Cameras make a point of a comma, and then the digit beside it is often wrong as well, in all numbers of a paper alike: 11.045 for 11,046. */
const hasPoint = (place: Place): boolean => /\d ?\. ?\d/.test(place.line.digits.slice(place.from, place.to)) && place.line.isPhoto;

/** `car` is the line that names the car. */
export function mileageOn(lines: readonly Line[], about: About, car?: Line): Said<number> | undefined {
  const distances = distancesIn(lines, car);
  const possible = distances.filter(({ is, value }) => RANKS[is] > 0 && !(is === 'loose' && value < 100)).sort((a, b) => RANKS[b.is] - RANKS[a.is] || Number(b.value > 1000) - Number(a.value > 1000) || clearness(b) - clearness(a));
  const best = possible[0]?.is === 'out' ? (cameWith(lines, possible[0]) ?? possible[0]) : possible[0];
  if (!best) return undefined;
  const isSame = (one: Distance) => one.value === best.value;
  const isDoubtful = hasPoint(best) || isSplit(best);
  const proofs = distances.filter((one) => one !== best && !(isDoubtful && (hasPoint(one) || isSplit(one))));
  const again = proofs.filter((one) => RANKS[one.is] > 0 && isSame(one)).length + loose(lines, best);
  const left = proofs.some(({ is, value }) => is === 'out' && value > best.value && value - best.value < 200);
  const due = proofs.some(({ is, value }) => is === 'later' && isRound(value - best.value));
  // Nobody drives back to 12 miles.
  const rivals = possible.filter((one) => !isSame(one) && one.is === best.is && !(one.value < 100 && best.value > 1000));
  const units = best.units ?? possible.find((one) => one.units && isSame(one))?.units ?? about.units;
  const clear = clearness(best);
  const isProven = again > 0 || left || due;
  const sure = (RANKS[best.is] > 1 || (best.is === 'loose' && isProven)) && rivals.length === 0 && best.value > 9 && (isProven || !isDoubtful) && clear > (isProven ? LEGIBLE : CLEAR);
  const or = [...new Set(rivals.map(({ value }) => toKm(value, units)))];
  return { value: toKm(best.value, units), from: piecesAt(best), sure, ...(or.length > 0 && { or }) };
}

/** On forms without headings, '151,980' stands alone. Only 'MO: 151996' tells what it is: the car left with a few miles more than it came with. */
function cameWith(lines: readonly Line[], out: Distance): Distance | undefined {
  const near = lines.flatMap((line) => line.cells.flatMap((cell): Distance[] => {
    const [text = '', digits = ''] = /^\W*(\d{1,3},\d{3}|\d{4,6})(?![\w.,/-])/.exec(line.digits.slice(cell.from, cell.to)) ?? [];
    const value = numberOf(digits);
    const from = cell.from + text.length - digits.length;
    const isAlone = digits.includes(',') || cell.text.trim() === digits;
    return isAlone && value > 999 && value < out.value && out.value - value < 200 && line.page === out.line.page ? [{ line, from, to: from + digits.length, value, units: out.units, is: 'here' }] : [];
  }));
  return new Set(near.map(({ value }) => value)).size === 1 ? near[0] : undefined;
}

/** Mechanics at a dealer begin their notes with the mileage: '47882 REPLACED OIL AND FILTER'. */
const loose = (lines: readonly Line[], { value, line: own }: Distance): number =>
  value < 100 ? 0 : lines.filter((line) => line !== own && new RegExp(`^ *${value}(?= +[A-Za-z]{3})`).test(line.digits)).length;
