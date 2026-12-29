/**
 * Whether two photos show the same page. The next receipt of the same shop has the same words at the same places, so the
 * long numbers decide: the day, the mileage, the number of the invoice.
 */

/** A word and where its middle is, in shares of the page. */
export interface Placed {
  word: string;
  x: number;
  y: number;
  /** How well it was read, from 0 to 1. */
  sure: number;
}

type Place = Pick<Placed, 'x' | 'y'>;

/** How many words both have at the same places. The second page of an invoice has the head of the first, and a blurred photo has few words right. */
const FOUND = { clear: 0.6, blurred: 0.3 };
/** How much alike long numbers have to be on average. Those of two visits come to 0.5, misread ones to 0.7 at least. */
const ALIKE = 0.6;

/** How much of a page from a file is on another file that has it too. Two orders of one shop come to 0.7. */
const IN_COMMON = 0.8;

export function isSamePage(one: readonly Placed[], other: readonly Placed[]): boolean {
  const [less, more] = one.length <= other.length ? [one, other] : [other, one];
  const [few, many] = [countsOf(less), countsOf(more)];
  // Comparing all places takes long, and a file can have hundreds of pages.
  if (few && many && [...few].reduce((sum, [word, count]) => sum + Math.min(count, many.get(word) ?? 0), 0) < IN_COMMON * less.length) return false;
  const placeOf = overlaid(less, more);
  if (!placeOf) return false;
  let [seen, found] = [0, 0];
  const numbers: { likeness: number; sure: number }[] = [];
  for (const { word, sure, ...at } of less) {
    const place = placeOf(at);
    // The other photo doesn't show that much of the page.
    if (Math.min(place.x, place.y) < 0 || Math.max(place.x, place.y) > 1) continue;
    seen += 1;
    const there = more.filter((two) => isNear(place, two));
    if (there.some((two) => isLike(word, two.word))) found += 1;
    const rivals = isLong(word) ? there.filter((two) => /\d/.test(two.word)) : [];
    if (rivals.length > 0) numbers.push(rivals.map((two) => ({ likeness: likenessOf(word, two.word), sure: Math.min(sure, two.sure) })).reduce((best, next) => (next.likeness > best.likeness ? next : best)));
  }
  const share = found / Math.max(1, seen);
  const average = numbers.reduce((sum, { likeness }) => sum + likeness, 0) / Math.max(1, numbers.length);
  const same = numbers.filter(({ likeness }) => likeness > 0.75).length;
  const others = numbers.filter(({ likeness, sure }) => likeness < ALIKE && sure > 0.6).length;
  // The phone number of the shop is on all of its receipts.
  const isEnough = same > 1 || (numbers.length > 0 && share > 0.7);
  const least = Math.min(clearnessOf(one), clearnessOf(other)) < 0.5 ? FOUND.blurred : FOUND.clear;
  // Two halves of a long page have a strip in common.
  return seen > 0.6 * less.length && share > least && average > ALIKE && isEnough && others <= Math.max(1, same / 4);
}

const counts = new WeakMap<readonly Placed[], ReadonlyMap<string, number> | null>();

/** How often each word is on a page. `null` for a photo, because any of them can be wrong there. */
function countsOf(words: readonly Placed[]): ReadonlyMap<string, number> | null {
  const known = counts.get(words);
  if (known !== undefined) return known;
  const found = words.every(({ sure }) => sure === 1) ? new Map([...Map.groupBy(words, ({ word }) => word)].map(([word, { length }]) => [word, length])) : null;
  counts.set(words, found);
  return found;
}

const clearnessOf = (words: readonly Placed[]): number => words.reduce((sum, { word, sure }) => sum + word.length * sure, 0) / Math.max(1, words.reduce((sum, { word }) => sum + word.length, 0));

/** What a camera takes for the same sign. No two digits are among them, because a number with another digit is that of the next invoice. */
const LOOKS: Readonly<Record<string, string>> = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', A: '4', S: '5', G: '6', C: '6', T: '7', B: '8', V: 'U' };

/** The number of an invoice as a camera sees it: 'GMCS301266' and 'CMCS301266' are the same one. */
export const asSeen = (number: string): string => number.toUpperCase().replace(/[A-Z]/g, (letter) => LOOKS[letter] ?? letter);

/** Whether a shop has given out both within a few days: 226240 and 226286. The one of a work order looks different. */
export function isNextTo(one: string, other: string): boolean {
  const [a, b] = [one, other].map((number) => number.replace(/\D/g, ''));
  return a!.length === b!.length && a !== b && Math.abs(Number(a) - Number(b)) < 1000;
}

/** Prices don't count, because the same work costs the same the next time. */
const isLong = (word: string): boolean => word.replace(/\D/g, '').length > 3 && !/^\d{1,4}[.,]\d\d$/.test(word);

const isNear = (a: Place, b: Place): boolean => Math.abs(a.x - b.x) < 0.04 && Math.abs(a.y - b.y) < 0.02;

/** One letter in four can be wrong. */
function isLike(a: string, b: string): boolean {
  const most = Math.min(a.length, b.length) > 3 ? Math.floor(Math.max(a.length, b.length) / 4) : 0;
  return a === b || (most > 0 && editsOf(a, b, most) <= most);
}

function likenessOf(a: string, b: string): number {
  const most = Math.max(a.length, b.length);
  return 1 - editsOf(a, b, most) / most;
}

/** How many letters have to be changed, put in or taken out. It stops counting above `most`. */
function editsOf(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1])));
    if (Math.min(...next) > most) return most + 1;
    row = next;
  }
  return row[b.length]!;
}

type Pair = [Place, Place];
type Laid = (place: Place) => Place;

/** Where a place on the one page is on the other one. `null` if they don't lie on top of each other. */
function overlaid(one: readonly Placed[], other: readonly Placed[]): Laid | null {
  const [mine, theirs] = [one, other].map(onlyOnes);
  const pairs = [...mine!].flatMap(([word, place]): Pair[] => (theirs!.has(word) ? [[place, theirs!.get(word)!]] : []));
  let map = fitted(pairs);
  // A word that is on both by chance pulls the page out of its place, so those go that are farthest off.
  for (const keep of [0.75, 0.6, 0.5]) {
    const off = ([from, to]: Pair) => Math.hypot(map!(from).x - to.x, 2 * (map!(from).y - to.y));
    map &&= fitted(pairs.toSorted((a, b) => off(a) - off(b)).slice(0, Math.max(4, Math.ceil(keep * pairs.length))));
  }
  // From there on, each round reaches farther out.
  for (let round = 0; map && round < ROUNDS; round += 1) {
    const inside: Pair[] = pairs.filter(([from, to]) => isNear(map!(from), to));
    map = (inside.length >= TILTED ? fitted(inside, true) : null) ?? fitted(inside);
  }
  return map;
}

const ROUNDS = 5;
/** With fewer words than this, a page that seems to be photographed at an angle may only be read badly. */
const TILTED = 8;

/** Words that are on a page a single time. */
function onlyOnes(words: readonly Placed[]): Map<string, Place> {
  const all = Map.groupBy(words, ({ word }) => word);
  return new Map([...all].flatMap(([word, places]) => (places.length === 1 ? [[word, places[0]!] as const] : [])));
}

/** The way to move, turn, stretch and skew a page so that these places meet as well as possible, and to tilt it if one of the photos was taken at an angle. */
function fitted(pairs: readonly Pair[], isTilted = false): Laid | null {
  if (pairs.length < 4) return null;
  const found = solved(pairs.flatMap(([{ x, y }, to]) => [
    [x, y, 1, 0, 0, 0, ...(isTilted ? [-x * to.x, -y * to.x] : []), to.x],
    [0, 0, 0, x, y, 1, ...(isTilted ? [-x * to.y, -y * to.y] : []), to.y],
  ]));
  if (!found) return null;
  const [a, b, c, d, e, f, g = 0, h = 0] = found as [number, number, number, number, number, number, number?, number?];
  const size = a * e - b * d;
  const nearest = Math.min(1, 1 + g, 1 + h, 1 + g + h);
  // The same sheet can be a third as large on the other photo, but not mirrored or seen from behind.
  if (size < 0.1 || size > 10 || nearest < 0.4) return null;
  return ({ x, y }) => ({ x: (a * x + b * y + c) / (g * x + h * y + 1), y: (d * x + e * y + f) / (g * x + h * y + 1) });
}

/** What fits best to more equations than there are unknowns. Each has its result at the end. */
function solved(equations: readonly (readonly number[])[]): number[] | null {
  const count = equations[0]!.length - 1;
  const rows = Array.from({ length: count }, (_, i) => Array.from({ length: count + 1 }, (__, j) => equations.reduce((sum, equation) => sum + equation[i]! * equation[j]!, 0)));
  for (let i = 0; i < count; i += 1) {
    const at = rows.slice(i).reduce((best, row, index) => (Math.abs(row[i]!) > Math.abs(rows[best]![i]!) ? i + index : best), i);
    [rows[i], rows[at]] = [rows[at]!, rows[i]!];
    const top = rows[i]!;
    if (Math.abs(top[i]!) < 1e-9) return null;
    for (const row of rows) {
      if (row === top) continue;
      const by = row[i]! / top[i]!;
      for (let j = i; j <= count; j += 1) row[j]! -= by * top[j]!;
    }
  }
  return rows.map((row, i) => row[count]! / row[i]!);
}
