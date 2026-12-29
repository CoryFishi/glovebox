import { jobsIn, namesPart } from './job-words.ts';
import type { About, Said } from './paper.ts';
import { above, legibility, piecesAt, says, type Line, type Place } from './visit-lines.ts';
import { moodsOf } from './visit-moods.ts';
import { nameOf } from './visit-text.ts';
import { alike, isKnown, isTradeWord, speller } from './visit-words.ts';

/** Who did the work. The name mostly stands on top in the largest letters, but some shops hide it at the bottom or in a word of thanks. */

interface Part extends Place {
  text: string;
  /** The paper says that this is the shop: 'Thank you for choosing …', 'Station: …'. */
  isTold: boolean;
}

interface Named extends Part {
  points: number;
}

/** The first page. */
interface Sheet {
  lines: readonly Line[];
  /** Each of them without spaces and signs. */
  squashed: readonly string[];
  /** The addresses of websites and mailboxes, also without signs: 'harborlaneauto'. */
  sites: ReadonlySet<string>;
  /** How high most letters are. */
  usual: number;
}

const TRADES = [
  'auto', 'automotive', 'autos', 'car', 'cars', 'tire', 'tires', 'lube', 'oil', 'service', 'services', 'service center', 'garage', 'motor', 'motors', 'motorsports', 'repair', 'repairs', 'center', 'centre', 'parts', 'brake', 'brakes', 'muffler', 'mufflers', 'exhaust', 'transmission',
  'transmissions', 'collision', 'body', 'care', 'fuel', 'gas', 'shop', 'express', 'inc', 'llc', 'ltd', 'co', 'sons', 'son', 'daughter', 'daughters', 'bros', 'brothers', 'family', 'performance', 'wash', 'dealership', 'towing', 'recovery', 'alignment', 'wheel', 'wheels', 'battery', 'batteries', 'glass', 'radiator', 'diesel', 'truck',
  'mart', 'market', 'store', 'supply', 'warehouse', 'wholesale', 'club', 'station', 'fuels', 'petroleum', 'gasoline', 'petrol', 'travel', 'imports', 'import', 'specialists', 'specialist', 'mechanic', 'mechanics', 'mechanical', 'electric', 'group', 'llantas', 'taller', 'barn', 'depot', 'pit', 'stop', 'speed', 'quick', 'lubricants', 'works', 'autohaus', 'clinic',
  'detailing', 'inspections', 'smog', 'emissions', 'autoglass', 'supercenter', 'locksmith', 'locksmiths', 'undercoating', 'rustproofing', 'dent', 'suspension', 'offroad', 'powersports', 'insurance', 'mutual', 'agency', 'hardware', 'customs', 'windshield', 'windshields', 'tint', 'salvage', 'recycling', 'machine', 'toyota', 'honda', 'ford',
  'chevrolet', 'chevy', 'gmc', 'buick', 'cadillac', 'pontiac', 'nissan', 'subaru', 'hyundai', 'kia', 'mazda', 'volkswagen', 'chrysler', 'dodge', 'jeep', 'ram', 'lexus', 'acura', 'infiniti', 'bmw', 'mercedes', 'audi', 'volvo', 'mitsubishi', 'lincoln',
];
const BUSINESS = says(...TRADES);
/** What else many names are made of. */
const COMMON = `advanced affordable alley american avenue beach blue bridge budget canyon central certified change city classic coast community complete corner country county creek crossing custom desert discount downtown eagle east eastern economy
expert experts first forest friendly golden green harbor heritage highland highlands highway hill hills hometown honest independent instant interstate island junction lake liberty master masters meadow meadows midway mobile modern mountain national
neighborhood north northern pacific park patriot pioneer plaza prairie precision premier professional quality rapid reliable ridge river road royal shield silver south southern speedy spring springs state street summit sunrise sunset superior town
total trusted union united valley value village west western xpress`.split(/\s+/);
const names = speller();
for (const word of [...TRADES.flatMap((words) => words.split(' ')), ...COMMON]) names.learn(word);
/** Names that say it all, although there is no trade in them. */
const CHAIN = says('autozone', 'napa', 'midas', 'meineke', 'firestone', 'goodyear', 'jiffy', 'pep boys', 'walmart', 'costco', 'maaco', 'aamco', 'safelite', 'carmax', 'caliber', 'monro', 'mavis', 'valvoline', 'les schwab', 'big o');
/** Gas stations are called like their gas, and put the number of the station or a kind of gas behind it: 'SHELL V-POWER', 'ARCO 4471'. */
const BRANDS = 'arco|shell|esso|exxon|mobil|chevron|texaco|marathon|sunoco|circle k|conoco|valero|citgo|phillips 66|bp|speedway|gulf|sinclair|petro-canada|ultramar|husky';
const STATION = new RegExp(`^(?:${BRANDS})$`, 'i');
const MORE = new RegExp(`(?<=^(?:${BRANDS})) (?:express pay|#? ?\\d{2,})(?: .*)?$|(?<=[a-z]) (?:v-?power|nitro\\+|synergy|techron)$`, 'i');
/** Who gives out registrations. */
const OFFICE = says('motor vehicle division', 'motor vehicles', 'department of', 'dept of', 'dmv', 'secretary of state', 'bureau of', 'tax collector', 'tax assessor', 'county clerk');
/** What the paper is called, who it is for, what stands on every form, and what is said about the work or the money. */
const FORM = says(
  'invoice', 'receipt', 'estimate', 'quote', 'work order', 'repair order', 'statement', 'report', 'registration', 'card', 'customer', 'page', 'sold to', 'bill to', 'ship to', 'insured', 'date', 'vehicle', 'phone', 'tel', 'fax', 'cashier', 'clerk', 'advisor', 'technician', 'mileage', 'odometer', 'license', 'plate', 'vin', 'welcome',
  'thank you', 'thanks', 'serving', 'hours', 'mon', 'monday', 'store no', 'member', 'guest', 'subtotal', 'tax', 'qty', 'description', 'amount', 'services performed', 'todays', 'terms', 'signature', 'www', 'com', 'make model', 'model body', 'keytag', 'bay', 'register', 'duplicate', 'sale', 'claim', 'policy', 'due', 'labor',
  'address', 'received', 'driver', 'under', 'inside', 'dear', 'return', 'refund', 'exchange', 'void', 'paid', 'cash', 'visa', 'mastercard', 'debit', 'credit', 'recommended', 'recommend', 'replace', 'replaced', 'install', 'installed', 'passed', 'pass', 'failed', 'fail', 'checked', 'inspected', 'declined', 'approved', 'performed', 'needs', 'soon', 'service record', 'repair record', 'maintenance record', 'service history', 'vehicle history', 'meter',
);
/** They can be in the name as well: 'Total Car Care', 'Ten Minute Oil Change'. */
const OFTEN = says('total', 'time', 'year', 'color', 'open', 'order', 'copy', 'certified', 'owned', 'since', 'we', 'you', 'your', 'our', 'never', 'today', 'tag', 'change', 'check', 'price', 'model');
/** The name of somebody else follows. */
const WHOSE = says('make', 'plate', 'customer', 'name', 'sold to', 'bill to', 'ship to', 'owner', 'guest', 'insurance', 'insurer', 'insured', 'carrier', 'lienholder', 'requested by', 'written by', 'advisor', 'technician', 'attn');
const PHONE = /\(?\d{3}\)?[ .-]{0,2}\d{3} ?[-.] ?\d{4}|1-8\d\d-/;
const HOUSE = /^\d+ .*[a-z]/i;
const STREET = /^(?:rr ?\d+|p\.? ?o\.? box) .*[a-z]|(?<![a-z])(?:st|street|ave|avenue|rd|road|blvd|hwy|highway|dr|drive|ln|lane|way|pkwy|parkway|ct|court|loop|plaza|suite|ste|unit|route|rt)\.? ?[a-z]?\d*(?:,| ?$| [nsew](?![a-z])| (?:unit|suite|ste|#))/i;
/** With the codes of the United States, Canada and Britain. */
const TOWN = /(?<![A-Za-z])[A-Z]{2},? ?\d{5}(?:-\d{4})?(?![A-Z\d])|[A-Z]\d[A-Z] ?\d[A-Z]\d|(?<![A-Z\d])[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}(?![A-Z\d])/;

/** Everything that can be one, because no shop is called like that. */
export const isAddress = (text: string): boolean => PHONE.test(text) || TOWN.test(text) || HOUSE.test(text) || (/\d/.test(text) && STREET.test(text));
/** 'Air filter CA11476' is in no town in California, and nobody can call the 'Alternator 104210-3410'. */
const PART = /(?<![A-Za-z])[A-Z]{2}\d{5}|(?<!\d)\d{6}-\d{4}(?!\d)/;
/** What is nothing else. '2 wiper blades installed' and '2008 Pontiac Torrent, silver' begin with a number too. */
export const isSurelyAddress = (text: string): boolean => ((PHONE.test(text) || TOWN.test(text)) && !(PART.test(text) && namesPart(text))) || (/\d/.test(text) && STREET.test(text) && !namesPart(text) && moodsOf(text).size === 0);

export function shopOf(all: readonly Line[], { shops = [] }: About): Said<string> | undefined {
  const lines = all.filter((line) => line.page === all[0]?.page);
  const heights = lines.map(({ height }) => height).sort((a, b) => a - b);
  const sheet: Sheet = { lines, squashed: lines.map(({ text }) => squash(text)), sites: new Set(lines.flatMap(({ text }) => sitesIn(text))), usual: heights[heights.length >> 1] ?? 1 };
  const site = SITE.exec(lines[0]?.text.trim() ?? '');
  if (site) return { value: nameOf(site[1]!), from: lines[0]!.pieces, sure: legibility({ line: lines[0]!, from: 0, to: site[0].length }) > 0.85 };
  const parts = [...asked(lines), ...lines.flatMap(partsOf)];
  const known = parts.flatMap((part) => shops.filter((shop) => isLike(part.text, shop)).map((shop) => ({ part, shop })))[0];
  if (known) return { value: known.shop, from: piecesAt(known.part), sure: true };
  const named = parts.flatMap((part): Named[] => {
    const points = pointsOf(part, sheet);
    return points > 0 ? [{ ...part, points }] : [];
  }).sort((a, b) => b.points - a.points);
  const isAlone = (part: Part) => isWord(part) && withRest(part, parts, sheet).length === 1;
  // 'GMC' in large letters is only what a dealer sells. His own name has a word for his trade as well.
  const first = named[0] && isAlone(named[0]) ? named.find((part) => BUSINESS.test(part.line.shape.slice(part.from, part.to)) && !isPlain(part) && !isPlace(part)) : named[0];
  // 'Mobile service' beside or below the name is what the shop does.
  const best = first && isPlain(first) && !isTrade(first) ? (named.find((other) => !isPlain(other) && !isPlace(other) && other.points > first.points - 2 && lines.indexOf(other.line) <= lines.indexOf(first.line)) ?? first) : first;
  if (!best || best.points < 2) return undefined;
  const whole = withRest(best, parts, sheet);
  const text = whole.map((part) => part.text).join(' ');
  const name = squash(text);
  const second = named.find((other) => !isWord(other) && !isPlace(other) && (!SLOGAN.test(other.text) || SLOGAN.test(best.text)) && (isPlain(best) || !isPlain(other)) && !name.includes(squash(other.text)) && !squash(other.text).includes(name));
  const isClear = Math.min(...whole.map(legibility)) > 0.85 && !/[A-Za-z]\d+[A-Za-z]/.test(text) && !(best.line.isPhoto && looksMisread(text));
  const isWhole = whole.length > 1 || !isPlain(best) || isStore(best, sheet) || isAgain(best, sheet);
  return { value: nameOf(text), from: whole.flatMap(piecesAt), sure: isClear && isWhole && !(second && second.points > best.points - 1) && !isOtherwise(name, sheet) };
}

const sitesIn = (text: string): string[] => [...text.matchAll(/(?:[a-z\d-]+\.)+[a-z]{2,7}(?![a-z])/gi)].flatMap(([site]) => site.split('.').slice(0, -1).map(squash)).filter((part) => part.length > 5);

/** 'Mei at Harbor Lane Auto' */
const SOMEBODY = /^(?:\p{Lu}\p{Ll}+ ){1,2}(?:at|from) (?=\p{Lu})/u;
const THANKS = /\b(?:thank(?:s| you) for (?:choosing|visiting|using|servicing your (?:vehicle|car|truck) (?:at|with)|bringing your (?:vehicle|car|truck) to|trusting|coming to|stopping at|shopping (?:at|with)|your business at)|welcome to|payable to|your friends at|(?:all of us|everyone|the team) (?:at|from)|you paid|(?:paid|payment|pay|sent) to(?: the order of)?|(?:receipt|invoice) from|(?:this is|it['’]?s) (?:\w+ )?(?:at|from|with))\s+(?:the )?/i;
const NAME = /^[A-Z\d][^\s.!?,;:]*(?: (?:[A-Z\d&][^\s.!?,;:]*|and|of|the)(?=[\s.!?,;:]|$))*/;
const OWNER = /^\W*(?:(?:[a-z]{2} )?(?:official|authorized|certified|licensed) )?(?:(?:state|safety|emissions?|smog|vehicle|inspection|repair) ){0,2}(?:station|shop|facility|garage|dealer(?:ship)?|merchant|vendor|seller|company|(?:sold|serviced?|repaired|inspected|performed|work(?: done)?) by)(?: name)?(?:\s*[:#]\s*|$)/i;
const NUMBER = /^(?:[A-Z\d-]*\d[A-Z\d-]*\s+)?/;
const ASKED = /^\W*(?:business|shop|company|dealer(?:ship)?|garage|facility|repair facility|service provider|vendor|merchant) name\W*$/i;

/** On some forms each value stands below its label: 'BUSINESS NAME'. */
const asked = (lines: readonly Line[]): Part[] => lines.flatMap((line, index) => line.cells.filter(({ text }) => ASKED.test(text)).flatMap((cell) => {
  const below = lines[index + 1];
  const name = below?.cells.find(({ left, text }) => Math.abs(left - cell.left) < 0.02 && /[a-z]{3}/i.test(text) && !/:\s*$/.test(text));
  return below && name ? [{ line: below, text: name.text, from: name.from, to: name.to, isTold: true }] : [];
}));

/** Some print their name and their address into one line: 'Ruiz Llantas • 1140 E Canal St' */
function partsOf(line: Line): Part[] {
  const partAt = (from: number, to: number, isTold: boolean): Part[] => {
    const words = line.text.slice(from, to);
    // Which of its stores it was says less than the address: 'Parts Barn #4471'.
    const text = words.trim().replace(/^["“”'‘]|["”'’]$/g, '').replace(SOMEBODY, '').replace(/^(?:with|at|from) (?=[A-Z])/, '').replace(/ ?# ?\d{3,}$/, '').replace(MORE, '');
    const begin = from + words.indexOf(text);
    return text.replace(/[^A-Za-z]/g, '').length > 2 ? [{ line, text, from: begin, to: begin + text.length, isTold }] : [];
  };
  const thanks = THANKS.exec(line.text);
  const start = thanks ? thanks.index + thanks[0].length : 0;
  const told = thanks ? partAt(start, start + (NAME.exec(line.text.slice(start))?.[0].length ?? 0), true) : [];
  const owned = line.cells.flatMap((cell, index) => {
    const own = OWNER.exec(cell.text)?.[0];
    // The name stands behind the label or in the next column.
    const from = own === undefined ? undefined : own.length < cell.text.length ? cell.from + own.length : line.cells[index + 1]?.from;
    if (from === undefined) return [];
    const to = line.cells.find((other) => from >= other.from && from <= other.to)!.to;
    const first = from + NUMBER.exec(line.text.slice(from, to))![0].length;
    return BUSINESS.test(line.shape.slice(first, to)) ? partAt(first, to, true) : [];
  });
  const others = [...line.text.matchAll(/(?:[^\t •·|<>,]|,(?!\s*[\d(])| (?![.~*-] )(?<! [.~*-] ))+/g)].flatMap(({ 0: words, index }) => {
    // Photos often lose the dot between them: 'Ruiz Llantas 1140 E Canal St'.
    const name = isAddress(words) ? /^[A-Za-z].*? (?=\d+ (?:[NSEW]\.? )?[A-Z])/.exec(words)?.[0].length : undefined;
    return partAt(index, index + (name !== undefined && BUSINESS.test(line.shape.slice(index, index + name)) ? name : words.length), false);
  });
  return [...told, ...owned, ...others];
}

/** 'STORE AZP 14' tells which of its stores it was, '24/TOYOTA/RAV4' and 'MAKE TOYOTA' are a car, '6.7L L6 Diesel' its engine, 'Lic. LCO 7718' and 'Reg. Repair Shop' a permit, and 'April 6' a day. */
const NO_NAME = /\b\d\.\d ?L\b|^\W*(?:make?|mk)\W+\w+$|^\W*(?:store|shop|location|branch|unit|site)\W{0,3}(?:[A-Z]{1,4}[ -]?)?\d+\W*$|\w\/\w.*\/\w|^\W*(?:lic|license|epa|reg|permit|ard|bar)\b.*\d|^\W*(?:[a-z]{2,3} )?(?:reg\.?|registered|licensed) (?:(?:motor|vehicle|auto|automotive|repair|body|smog|inspection|service) )*(?:shop|facility|station|dealer|garage)$|^(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.? \d{1,2}$/i;
/** 'All the parts your car will ever need' */
const SLOGAN = /\b(?:you|your|we|our|us|ever|will|need|since|where|always|every)\b/i;
/** Some shops have no other name than their website. */
const SITE = /^([A-Za-z\d-]{3,})\.(?:com|net|org|co|ca|us|example)$/;

/** 'PUMP 2  DIESEL' */
const PUMP = says('pump', 'pump no', 'grade', 'product');

const heightAt = (place: Place): number => Math.max(...piecesAt(place).map(({ height }) => height));
const PRICE = /(?:^|\t)\W*\d[\d,]*[.,]\d\d(?![\d.])/;

function pointsOf(part: Part, sheet: Sheet): number {
  const { line, text, from, to, isTold } = part;
  const shape = line.shape.slice(from, to);
  if (text.length > 45 || isAddress(text) || NO_NAME.test(text) || (moodsOf(text).has('done') && namesPart(text)) || /[@$:_]|\.\w{3}|\d{2}[/-]\d{2}/.test(text) || /[.!?]$/.test(text.replace(/\b(?:inc|co|ltd|corp|st)\.$/i, ''))) return 0;
  // '(HOFFMAN) replaced wipers' is what one of its people wrote, and so is 'rear brakes were at 5 mm'. '- Brake lights' is on a list.
  if (PUMP.test(line.shape) || /^(?:\(|- )|\b(?:was|were|has|had|been|did)\b/i.test(text) || (!isTold && isSomebody(part, sheet))) return 0;
  const isBusiness = BUSINESS.test(shape) || CHAIN.test(shape) || OFFICE.test(shape) || STATION.test(text);
  // Next to a price stands what was sold. Only some dealers have the total of the bill beside their name.
  const isPriced = PRICE.test(line.digits.slice(0, from)) || PRICE.test(line.digits.slice(to));
  if (isPriced && !(isBusiness && sheet.lines.indexOf(line) < 4 && hasAddress(part, sheet))) return 0;
  // 'A' to 'H' number the lines of an order: 'A COMPLETE SERVICE, CHANGE OIL'.
  if (/^[A-H] /.test(text) && isPlain({ ...part, from: from + 2 })) return 0;
  const large = Math.min(3, Math.max(0, heightAt(part) / sheet.usual - 1) * 2.5);
  const at = sheet.lines.indexOf(line);
  const top = at < 6 ? 1.5 - 0.15 * at - Math.min(0.5, line.middle - (sheet.lines[0]?.middle ?? 0)) : 0;
  const isFollowed = Number(hasAddress(part, sheet));
  if ((FORM.test(shape) && !OFFICE.test(shape)) || (OFTEN.test(shape) && !(isBusiness && isFollowed && (large > 1 || at < 3)))) return 0;
  // 'Brake fluid' can be there twice as well. 'Twin Rivers Transmission' is a name.
  const isWork = (jobsIn(text).length > 0 || namesPart(text)) && !((at < 6 || isFollowed) && hasOwnWord(shape));
  const isSite = sheet.sites.has(squash(text));
  const again = isSite ? 2 : !isWork && isAgain(part, sheet) ? 1.5 : 0;
  if (!isBusiness && large < 0.6 && !isTold && !isSite && !(again && at === 0) && !isLetterhead(part, sheet)) return 0;
  return large + top + isFollowed + again + Number(isBusiness) * 1.5 + Number(isTold) * 2 - Number(isWork || isPlace(part)) * 1.5 - (/\d{4}/.test(text) ? 1 : 0) - Number(SLOGAN.test(text)) * 0.5;
}

/** Whether it is the first name on the paper, and its phone number follows. The name of a customer rarely has one. */
function isLetterhead({ line, from }: Part, { lines }: Sheet): boolean {
  const at = lines.indexOf(line);
  const isNone = (text: string, shape: string) => isAddress(text) || FORM.test(shape) || !/[a-z]{3}/i.test(text);
  const above = lines.slice(0, at + 1).flatMap((other) => other.cells.filter((cell) => other !== line || cell.to < from).map((cell) => isNone(cell.text, other.shape.slice(cell.from, cell.to))));
  return at < 4 && above.every(Boolean) && lines.slice(at, at + 6).some(({ text }) => PHONE.test(text));
}

/** Whether a word of it is none that shops use for their work or their trade. */
const hasOwnWord = (shape: string): boolean => (shape.match(/[a-z]{3,}/g) ?? []).some((word) => !isTradeWord(word) && !BUSINESS.test(word));

/** Whether it stands behind or below 'Customer' or 'Insurance'. */
function isSomebody({ line, from, to }: Part, { lines }: Sheet): boolean {
  const beside = line.shape.slice(line.cells.findLast((cell) => cell.to < from)?.from ?? from, from);
  const over = above(lines, { line, from, to });
  // 'CUSTOMER #:' asks for a number and not for a name.
  const asks = (label: string) => WHOSE.test(label) && !/#\W*$|(?<![a-z])(?:no|number|nr|ld)\W*$/.test(label);
  return (asks(beside) && !/\d/.test(beside)) || (over !== null && asks(over.shape));
}

/** Whether the address stands beside it or below. */
function hasAddress({ line, from, to }: Part, { lines }: Sheet): boolean {
  const left = line.cells.find((own) => own.from <= from && from <= own.to)!.left;
  const at = lines.indexOf(line);
  return isAddress(line.text.slice(to)) || lines.slice(at + 1, at + 5).some((other) => other.cells.some((cell) => isAddress(cell.text) && Math.abs(cell.left + cell.right - left * 2) < 0.9));
}

/** 'PARTS BARN #4471', or 'STORE 4471' below it. */
function isStore({ line, to }: Part, { lines }: Sheet): boolean {
  return /^ ?#? ?\d/.test(line.text.slice(to)) || /\d$/.test(line.text.slice(0, to)) || /^\W*(?:store|shop|st) ?(?:#|no\.?)? ?\d/i.test(lines[lines.indexOf(line) + 1]?.text ?? '');
}

/** 'Honda' or 'Service' alone isn't what a shop is called. */
const isWord = (part: Part): boolean => isTrade(part) && !/\s/.test(part.text);
/** 'Shop 31' stands in front of the address of a chain. */
const isPlace = (part: Part): boolean => isTrade(part) && /\d/.test(part.text);
/** Whether nothing in it says which shop of its kind it is: 'Auto Supply', 'Honda'. */
const isTrade = ({ line, from, to }: Part): boolean => (line.shape.slice(from, to).match(/[a-z]+/g) ?? []).every((word) => /^(?:and|of|the)$/.test(word) || BUSINESS.test(word));

const PLAIN = says('mobile', 'paintless', 'window', 'tinting', 'sales', 'custom', 'roadside', 'assistance', 'emergency', 'restoration', 'complete', 'quality', 'professional', 'full', 'foreign', 'domestic', 'certified', 'general', 'major', 'minor', 'free', 'state', 'inspection', 'new', 'used', 'all', 'makes', 'models', 'owned', 'expert', 'experts', 'fast', 'honest', 'reliable', 'affordable', 'best', 'local', 'official', 'authorized', 'licensed', 'pa', 'ny', 'nys', 'va', 'tx', 'ma', 'nh', 'nc', 'la', 'mo', 'vt', 'wv', 'ri', 'de', 'ut', 'hi');
/** What a shop does stands below its name on many papers: 'Complete auto repair'. */
const isPlain = ({ line, from, to }: Part): boolean => (line.shape.slice(from, to).match(/[a-z]+/g) ?? []).every((word) => /^(?:and|of|the|for)$/.test(word) || BUSINESS.test(word) || PLAIN.test(word));

/** 'Auto- Al', 'Valm.rt', 'N ew' and 'lea rlite Glass' */
const TORN = /\w- | -\w|[A-Za-z]{2}\.(?!(?:com|net|org|us)(?![a-z]))[A-Za-z]|(?:^| )[A-Z] (?!(?:and|to|of|or|the|en)(?![a-z]))[a-z]{2}|^[a-z]{2,}(?=.*[A-Z])/;

/** 'Speedwell Oil Cange', 'Midway Muffler & B Rake' and 'Northgate Clin-Ic' lost a letter or got a gap. Of 100 surnames and towns, one looks like this. */
function looksMisread(text: string): boolean {
  if (TORN.test(text)) return true;
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const isWord = (word: string) => names.exact(alike(word)) !== undefined || isKnown(alike(word));
  return words.some((word, at) => {
    if (isWord(word)) return false;
    const joined = [(words[at - 1] ?? '') + word, word + (words[at + 1] ?? '')].filter((both) => both !== word && both.length > 3);
    return names.isCut(alike(word)) || names.almost(alike(word)) !== undefined || joined.some((both) => isWord(both) || names.isCut(alike(both)));
  });
}

const squash = (text: string): string => text.toLowerCase().replace(/[^a-z\d]/g, '').replace(/[015]/g, (sign) => ({ '0': 'o', '1': 'l', '5': 's' })[sign]!).replaceAll('i', 'l');

/** Whether it is there once more, be it in the address of a website. */
function isAgain({ line, text }: Part, { lines, squashed }: Sheet): boolean {
  const name = squash(text);
  return name.length > 5 && squashed.some((other, index) => lines[index] !== line && other.includes(name));
}

/** Whether it is written with other letters somewhere else, so that one of them was misread. */
function isOtherwise(name: string, { squashed }: Sheet): boolean {
  if (name.length < 6) return false;
  const most = Math.floor(name.length / 5);
  const isNear = (other: string) => other.length > 0 && distance(name, other) <= most;
  return !squashed.some((other) => other !== name && other.includes(name)) && squashed.some((other) => {
    const [begin, end] = [other.indexOf(name.slice(0, 3)), other.lastIndexOf(name.slice(-4))];
    return other !== name && ((begin >= 0 && [-1, 0, 1].some((more) => isNear(other.slice(begin, begin + name.length + more)))) || (end >= 0 && [-1, 0, 1].some((more) => isNear(other.slice(Math.max(0, end + 4 - name.length - more), end + 4)))));
  });
}

/** Many have their name in two lines: 'Ocotillo Flats', 'HONDA'. */
function withRest(best: Part, parts: readonly Part[], { lines, usual }: Sheet): Part[] {
  const height = heightAt(best);
  // 'Receipt from Wrench at Home': on top of the paper, the name stands alone.
  const whole = best.isTold ? parts.find((part) => !part.isTold && lines.indexOf(part.line) < 4 && part.text.length < 40 && part.text.toLowerCase().startsWith(`${best.text.toLowerCase()} `) && !isAddress(part.text)) : undefined;
  if (whole) return [whole];
  const isHalf = isTrade(best) && !/\d/.test(best.text);
  if (best.isTold || (!isHalf && height < usual * 1.3)) return [best];
  const [left, right] = edges(best);
  const others = parts.filter((part) => {
    if (part.line === best.line || part.isTold || isAddress(part.text) || NO_NAME.test(part.text) || /, ?[A-Z]{2}$/.test(part.text) || FORM.test(part.line.shape.slice(part.from, part.to)) || part.text.length + best.text.length >= 40 || PRICE.test(part.line.digits)) return false;
    const [from, to] = edges(part);
    const isBeside = Math.min(to, right) > Math.max(from, left);
    const isNear = Math.abs(part.line.middle - best.line.middle) < 2.6 * height;
    const [low, high] = [height, heightAt(part)].sort((a, b) => a - b) as [number, number];
    return isBeside && isNear && (low > usual * 1.3 ? low > 0.6 * high : isHalf && low > 0.8 * high && !/\d{3}|[A-Za-z]\d\d/.test(part.text));
  });
  // What kind of a shop it is comes last: 'Soapy Sombrero', 'CAR WASH'.
  const other = (isHalf && others.find(({ line }) => line.at < best.line.at)) || others[0];
  if (!other) return [best];
  return other.line.at < best.line.at ? [other, best] : [best, other];
}

function edges(place: Place): [number, number] {
  const pieces = piecesAt(place);
  return [Math.min(...pieces.map(({ x }) => x)), Math.max(...pieces.map(({ x, width }) => x + width))];
}

/** Whether both are the same name, although a fifth of the letters may be misread. */
function isLike(text: string, shop: string): boolean {
  const [a, b] = [squash(text), squash(shop)];
  if (b.length < 5 || Math.abs(a.length - b.length) > b.length / 5) return a === b && b.length > 2;
  return distance(a, b) <= Math.floor(b.length / 5);
}

/** How many letters have to be changed, added or taken away to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}
