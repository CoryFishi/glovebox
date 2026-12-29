import { mentionsIn, namesPads, namesPart } from './job-words.ts';
import type { Said } from './paper.ts';
import { clausesIn, isPair, namesNoThing } from './visit-clauses.ts';
import { areTires, isClear, isOnlyTires, legibilityOf, NOTE_OF, piecesOf, type Item } from './visit-items.ts';
import type { Trade } from './visit-kind.ts';
import { legibility, piecesAt, says, saysOnly, shapeOf } from './visit-lines.ts';
import { isForDisposal, type Amount } from './visit-money.ts';
import type { Good } from './visit-parts.ts';
import { contentOf, isSame } from './visit-same.ts';
import { isDoneTo, isWorkBeside, moodsOf, SOUNDS_LIKE, withoutTalk } from './visit-moods.ts';
import { nameOf, sentenceOf, sidesOut } from './visit-text.ts';
import { firstSentence, mentionsDeed, SWAPPED, type Told } from './visit-told.ts';

/** Work that is worth a line of its own in a log because no job stands for it: 'Alternator replaced'. */

interface Paper {
  told: readonly Told[];
  goods: readonly Good[];
  /** What was sold, also if it was taken back. */
  bought: ReadonlySet<Item>;
  amounts: readonly Amount[];
  trade: Trade | undefined;
  shop: string | undefined;
  /** Somebody was paid for working, so what was bought was built in as well. */
  hasLabor: boolean;
  /** The paper is a certificate, or a machine has printed it. */
  isTested: boolean;
  /** Nothing of it was done yet. */
  isOffer: boolean;
  /** The log has already something to say about this visit. */
  hasJobs: boolean;
}

/** One thing that was done. */
interface Deed {
  text: string;
  told: Told;
  isPast: boolean;
  /** The paper only names it, and nobody knows what was done to it. */
  isGuess?: boolean;
  /** What the car's computer said when somebody asked it why. */
  codes?: readonly Code[];
}

interface Code {
  text: string;
  told: Told;
  from: number;
}

const REPLACED = says('replaced', 'replace', 'replacement', 'installed', 'install', 'installation', 'new', 'put in', 'rebuilt', 'swapped', 'changed', 'fitted', 'remove and install', 'renewed');
/** These say so much that they count without a price. */
export const STRONG = says(
  'replaced', 'replacement', 'replace', 'installed', 'install', 'installation', 'repaired', 'repair', 'repairs', 'reconnected', 'reconnect', 'resealed', 'reseal', 'painted', 'paint', 'refinished', 'refinish', 'poured', 'stored', 'storage', 'towed', 'tow', 'towing', 'welded', 'weld', 'programmed', 'program', 'programming', 'reprogrammed', 'reprogram', 'calibrated', 'calibrate',
  'calibration', 'recalibrated', 'recalibrate', 'recalibration', 'recal', 'secured', 'straightened', 'blended', 'plugged', 'patched', 'rebuilt', 'rebuild', 'machined', 'resurfaced', 'resurface', 'diagnosed', 'diagnose', 'diagnosis', 'diagnostic', 'diagnostics', 'diag', 'find', 'find out', 'washed', 'wash', 'vacuumed', 'detailed', 'detail', 'detailing', 'shampooed', 'shampoo', 'polished', 'polish', 'waxed', 'wax', 'fixed', 'fix', 'soldered',
  'spliced', 'reattached', 're attached', 'jump start', 'jump started', 'winched', 'winch', 'unlocked', 'lockout', 'duplicated', 'undercoated', 'undercoat', 'undercoating', 'rustproofed', 'rustproofing', 'glued', 'reinstalled', 'overhaul', 'overhauled', 'tint', 'tinting', 'tinted', 'bent back', 'freed', 'treatment', 'tire hotel', 'coating', 'repainted',
);
/** These say what was done to the car as a whole. All others need to name a part of it. */
const WHOLE = says(
  'jump start', 'jump started', 'towed', 'winched', 'unlocked', 'lockout', 'undercoated', 'undercoat', 'undercoating', 'rustproofed', 'rustproofing', 'tinted', 'tint', 'tinting', 'detailed', 'detail', 'detailing', 'shampooed', 'shampoo', 'waxed', 'wax', 'polished', 'polish', 'stored', 'storage', 'tire hotel', 'flat', 'leak', 'loss',
);
/** 'Replaced two trim clips on rear shelf', but not 'Installed in lot by Rafael', which is about the things above it. */
const DONE_TO = /^\W*[a-z]+ed (?!(?:in|by|on|at|with|to|for|per|as)\b)[a-z\d]+ [a-z]/i;
const DIAGNOSED = says('diagnosed', 'diagnose', 'diagnosis', 'diagnostic', 'diagnostics', 'diag', 'find out');
/** 'Smoke test shows a cracked hose' only tells what was wrong with the car. */
const FOUND = /\b(?:shows?|showed|reveal(?:s|ed)|indicat(?:es|ed)|points? to|found|confirm(?:s|ed)|verified|is|are|was|were|has|have)\b/i;
/** Something was done about it, not only looked for. */
const isRepair = (text: string): boolean => SWAPPED.test(text) || STRONG.test(shapeOf(text).replace(new RegExp(`${DIAGNOSED.source}|\\bfind\\b`, 'g'), ' '));
/** No work, although it stands among it and has a price. */
const NO_WORK = says(
  'loaner', 'loan', 'rental', 'shuttle', 'service call', 'trip charge', 'mileage charge', 'road service', 'coupon', 'discount', 'fee', 'fees', 'plan', 'plans', 'certificate', 'certificates', 'refund', 'protection', 'warranty', 'club', 'membership', 'tip for', 'driver tip', 'deposit', 'core', 'printout', 'see attached', 'is attached', 'are attached', 'copy attached', 'attached copy', 'attached sheet', 'attached list', 'attached report', 'attached form', 'attached estimate', 'invoice', 'receipt', 'estimate', 'work order', 'supplies', 'materials', 'disposal', 'recycling', 'drive away time', 'insurance', 'deductible',
  'misc repair', 'misc repairs', 'miscellaneous repair', 'miscellaneous repairs', 'maintenance program', 'prepaid maintenance', 'labor charges based on', 'hourly rate', 'labor rate', 'flat rate', 'text messages', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
);
/** Every shop has done this, or it is the title of a column. */
const SAYS_NOTHING = saysOnly('description', 'labor', 'labour', 'charge', 'charges', 'parts', 'done', 'done today', 'complete', 'completed', 'work completed', 'service performed', 'services performed', 'vehicle checks and services performed', 'replacement', 'service includes', 'installation', 'install', 'installed', 'mounting', 'mount', 'fitting', 'repair', 'repairs', 'auto repair', 'automotive repair', 'car repair', 'vehicle repair', 'general repair', 'repair service', 'work', 'work done', 'work performed', 'job', 'service', 'services', 'maintenance', 'parts and labor', 'other', 'sublet', 'tip', 'tips', 'gratuity');
/** What a paper calls itself, or a part of it. */
const PAPER = /\b(?:department|order history|customer copy|checklist|inspection report|service record|test results?|functional check)\W*$/i;
/** How the car came in, unless somebody was paid for it. */
const TOWED_IN = /\btow(?:ed)?[- ]in\b/i;
const LIGHTS = '(?:lights?|lamp|reminder|indicator|minder|oil life|monitor|interval)';
/** It says nothing beside other work: the wash and the test drive afterwards, and the light that says when. */
const MINOR = new RegExp([
  `\\breset(?:ting)?\\b.*\\b${LIGHTS}\\b`, `\\b${LIGHTS}\\b.*\\breset\\b`, '^\\W*(?:then )?(?:road|test)[ -]?(?:test(?:ed)?|dr[io]ve|driven)\\b',
  '^(?!.*\\bstor(?:ed|age)\\b).*\\b(?:wash(?:ed)?|vacuum(?:ed)?)\\b(?! (?:pump|motor|nozzle|jet|fluid|bottle|tank|reservoir|canister|hose|line|tube|leak|valve|solenoid|switch|sensor|booster|brake|advance|port|cap|fitting|connector|elbow|tee|pod|modulator|actuator|diaphragm|system|supply|harness)s?\\b)',
].join('|'), 'i');
/** Nor does the plug of the oil pan, or that the repair is done. */
const MINOR_UNPAID = /\bdrain (?:plug|bolt)s?\b(?!.*\bthread)|^\W*(?:completed?|performed?|did|finished) (?:(?:the|all|this|requested|authorized|approved|necessary|needed|above) )+.*\b(?:repairs?|services?|work|maintenance)\b(?! (?:of|on|to) (?!(?:(?:the|this|your) )?(?:vehicle|car|truck|unit|customer|time|schedule|spec)))/i;
/** They name nothing that was worked on: 'Vehicle repaired'. */
const SMALL = /^(?:[a-z]{1,2}|and|the|all|any|them|both|was|were|has|have|been|per|for|with|new|now|again|then|vehicle|car|truck|unit|customers?|repairs?|work|jobs?|services?|parts?|above|authorized|approved|needed|necessary|required|requested|complete|did|good|fine|proper(?:ly)?|operation|issues?|problems?|concerns?|codes?|reminder|stickers?|successful(?:ly)?|packages?|put|took|off|out|own|ones?|old|same|back)$/i;
const CLEANED = /\b(?:clean|wip|dress|dry|dri|polish|wax|shampoo)[a-z]*\b.*\b(?:windows?|glass|interior|exterior|inside|outside|wheels|rims|carpets?|mats|seats|windshield|mirrors?|tires|dash|body)\b|\btire (?:shine|dressing)\b/i;
const namesNothing = (text: string): boolean => text.split(/[^a-z\d]+/i).every((word) => word === '' || SMALL.test(word) || /[a-z]{2}ed$/i.test(word) || STRONG.test(shapeOf(word)));

function isMinor({ text, item }: Told): boolean {
  if (!MINOR.test(text) && !(MINOR_UNPAID.test(text) && ((item.price ?? 0) < WORTH_IT || namesNothing(text)))) return false;
  // 'Replaced gas cap and reset check engine light'
  return text.split(/[.,;:\t]\s+|\s(?:and|&|\+|then|-)\s/i).every((clause) => MINOR.test(clause) || MINOR_UNPAID.test(clause) || LOOK.test(clause) || CLEANED.test(clause) || namesNothing(clause)
    || !(STRONG.test(shapeOf(clause)) || mentionsDeed(clause) || moodsOf(clause).has('done')));
}

/** 'Service call: jump start' */
const CALLED = /^\W*(?:(?:service|road) call\s*[:,–-]\s*(?=[A-Za-z])|(?:warranty|insurance)(?: (?:repairs?|work|claim|job))?\s*[:,–-]\s*(?=[A-Za-z]+ed\b))/i;
/** 'Labor - brakes (Regular)' is the other half of the pads, and so is 'Brake labor'. */
const LABOR_FOR = /^\W*(?:(?:install(?:ation)?|repair|replace(?:ment)?|shop|mechanical|service|r ?[&/+]? ?[ri]) )?labou?r\b[\s:,-]*(?:(?:for|on|to|the|front|rear|all) )*(?:(?:install|replace|fit|mount|repair)(?: (?:the|customer(?:['’]?s)?|supplied|above|new|your))*(?: (?:parts?|items?))?|brakes?|oil|tires?|battery|engine|suspension|steering|electrical|exhaust|cooling|a\/?c|general|shop|repairs?|services?|mechanical|hourly|misc)?\W*(?:\(.*?\)\W*)?(?:x ?\d+|\d+(?:\.\d+)? ?(?:hrs?|hours?)(?:\W.*)?)?$/i;
/** 'Labor to replace alternator' */
const LABOR_BEFORE = /^\W*labou?r\b(?: (?:to|for|on)\b| ?[:,–-])? ?(?=[a-z]{3})/i;
const LABOR_BEHIND = /^\W*(?:(?:front|rear|all) )*(?:brakes?|brk|oil|tires?|battery|engine|suspension|steering|electrical|exhaust|cooling|a\/?c|general|shop|repairs?|services?|mechanical|hourly|install(?:ation)?) labou?r\W*$/i;
const TOWED = says('towed', 'towing', 'tow', 'hook up', 'hookup', 'winch', 'winched', 'flatbed');
/** A part so big that everybody wants to know later when it was new. */
const BIG =
  /(?<![a-z])(?:(?:front|rear|left|right|upper|lower|inner|outer|upstream|downstream|both|driver|passenger|side|[lr][fr]|f[lr]|[lr]h|frt)[ ,/&-]+(?:and )?)*(?:thermostat|water pump|wheel cylinders?|brake (?:hoses?|lines?)|wheel studs?|idler pulleys?|u-?joints?|drive ?shaft|(?:coil|leaf) springs?|flex pipe|exhaust manifold|throttle body|oil pan|(?:rear )?main seal|axle seals?|cv (?:boots?|joints?)|trailing arms?|strut mounts?|(?:cam|crank)(?:shaft)?(?: position)? sensors?|(?:abs|wheel speed|map|tpms|tire pressure) sensors?|door lock actuators?|alternator|starter(?: motor)?|radiator(?: hoses?)?|heater core|(?:cylinder )?head gaskets?|struts?|shocks?(?: absorbers?)?|control arms?|ball joints?|tie rod(?: end)?s?|(?:sway|stabilizer) bar links?|wheel (?:bearings?|hubs?)(?: (?:and bearing )?assembl(?:y|ies))?|hub assembl(?:y|ies)|brake calipers?|calipers?|(?:cv )?axle(?: shaft)?s?|catalytic converters?|muffler|(?:oxygen|o2) sensors?|fuel pump|fuel injectors?|ignition coils?|power steering pump|(?<!(?:roof|bike|ladder|ski|cargo|luggage|kayak|truck|bed|storage) )(?:steering )?rack(?: and pinion)?|(?:a\/?c )?compressor|condenser|window regulator|windshield|(?:engine|motor|transmission) mounts?|(?:belt )?tensioner|valve cover gaskets?|blower motor|master cylinder|clutch(?: kit)?|(?:front |rear )?bumper(?: cover)?|fender|torque converter|transfer case|egr valve|purge valve|mass air ?flow sensor|heater hoses?|exhaust pipe|resonator|turbo(?:charger)?|12v socket|door handle)(?=\.?$| ?[,;(]| (?:with|w\/|and|&|incl|for|replac|instal|assembl|reman|new|oem|\d)|\s?[-–\t])/i;

export const partOf = (text: string): { phrase: string; from: number } | undefined => {
  const found = BIG.exec(text.toLowerCase());
  // The pump of a timing belt kit belongs to the belt.
  return found && !namesPart(text.slice(0, found.index)) ? { phrase: text.slice(found.index, found.index + found[0].length), from: found.index } : undefined;
};

export function othersOf({ told, goods, bought, amounts, trade, shop, hasLabor, isTested, isOffer, hasJobs }: Paper): Said<string>[] {
  const done = told.filter(({ is }) => is === 'did');
  if (trade === 'wash' || trade === 'tow') {
    const all = trade === 'wash' ? washedIn(done, bought, shop) : towedIn(told, amounts);
    if (all.length > 0) return all;
  }
  // A machine or an inspector prints many words that sound like work.
  const own = done.filter(({ item, text }) => !bought.has(item) && !isShop(text, shop) && (!isTested || item.price) && !(isOffer && OPTION.test(item.text)));
  const deeds = own.flatMap((one) => deedsIn(one, hasLabor, isOffer)).map((deed) => ({ ...deed, codes: codesFor(deed, told) }));
  const put = isOffer ? [] : putIn(told);
  const billed = isOffer || isTested ? [] : billedIn(own, deeds, !hasJobs && deeds.length + put.length === 0);
  const all = [...withoutDoubles(withoutStories([...deeds, ...billed, ...put])).filter((deed) => !put.some((one) => isSame(one.text, deed.text))), ...put];
  const isWhy = (deed: Deed) => WHY.test(deed.text) && all.some((other) => other.told.item === deed.told.item && !WHY.test(other.text));
  const main = all.filter((deed) => !isWhy(deed) && (!isMinor(deed.told) || ((deed.told.item.price ?? 0) > 0 && !hasJobs)));
  const titles = (main.length > 0 || hasJobs ? main : all).map(({ text, told: one, isGuess, codes = [] }) => ({ at: one.item.line.at, value: [text, ...codes.map((code) => code.text)].join(', '), from: [...new Set([one, ...codes.map(({ told: { item }, from, text: { length } }) => ({ item, from, to: from + length }))].flatMap(({ item, from, to }) => piecesOf(item, from, to)))], sure: !isGuess && isClear(one.item, one.from, one.to) && (one.zone !== 'unclear' || one.moods.has('done')) }));
  const fitted = hasLabor ? goods.flatMap((good) => fittedBy(good, told)) : [];
  if (titles.length + fitted.length === 0 && !hasJobs && !isOffer && !isTested) {
    const only = onlyWork(own, hasLabor);
    if (only.length > 0) return only;
    if (hasLabor) return mainOf(goods, told);
  }
  return [...titles, ...fitted].sort((a, b) => a.at - b.at).map(({ at: _, value, ...rest }) => ({ value: isOffer ? value.replace(/^(.)(.*) replaced$/, (_all, first: string, name: string) => `Replace ${first.toLowerCase()}${name}`) : value, ...rest }));
}

/** 'P0442', but not 'no P0442' or 'P0442 is gone'. The other letters also begin the numbers of parts. */
const CODE = /(?<!\b(?:no|not|without)\b[^,;]*)\bP[0-3][\dA-F]\d{2}\b(?![^,;]*(?:\b(?:no|not|never|gone)\b|n['’]t\b))/gi;

/** 'Diagnosis  95.00' says little without the code that was found, and that stands in the lines below, before the next price. */
function codesFor({ text, told: own }: Deed, told: readonly Told[]): Code[] {
  if (!DIAGNOSED.test(shapeOf(text)) || text.search(CODE) >= 0) return [];
  const next = told.slice(told.indexOf(own) + 1);
  const end = next.findIndex(({ item, section }) => section !== own.section || (item !== own.item && item.price !== undefined));
  const heard = [own, ...next.slice(0, end < 0 ? undefined : end)].filter(({ is }) => is !== 'none');
  const all = heard.flatMap((one) => [...one.text.matchAll(CODE)].map((found): Code => ({ text: found[0], told: one, from: one.from + found.index })));
  return all.filter((code, index) => isClear(code.told.item, code.from, code.from + code.text.length) && all.findIndex((other) => other.text === code.text) === index).slice(0, 3);
}

/** 'Headlights aimed.' isn't much, but it is all that the paper says about the work. */
function onlyWork(done: readonly Told[], hasLabor: boolean): Said<string>[] {
  const isWork = ({ text, moods, item }: Told) => moods.has('done') && !item.price && /[a-z]{3}.*[^a-z][a-z]{3}/i.test(text) && text.length < 120 && (namesPart(text) || STRONG.test(shapeOf(text)))
    && !isNoWork(text) && !TOWED_IN.test(text) && !/^\W*[a-z]+ed (?:in|by|on|at|with|to|for|per|as)\b/i.test(text);
  return withoutDoubles(done.filter((one) => isWork(one) && !isMinor(one)).map((one) => ({ text: wordsOf(one), told: one, isPast: true })))
    .map(({ text, told: one }) => ({ value: text, from: piecesOf(one.item, one.from, one.to), sure: hasLabor && one.zone !== 'unclear' && isClear(one.item, one.from, one.to) }));
}

/**
 * What somebody has paid for, or has a line among the jobs of an order, although nothing in it is known: 'Backup camera  89.00'.
 * A line without a price only counts if the paper says nothing else about what was done.
 */
function billedIn(done: readonly Told[], deeds: readonly Deed[], isOnly: boolean): Deed[] {
  const isKnown = (item: Item) => areTires(item) || deeds.some(({ told }) => told.item === item) || done.some((one) => one.item === item && mentionsIn(one.text).length > 0);
  const isBilled = ({ price = 0, isCharged, isJob }: Item) => (price > 0 ? isCharged === true || isJob === true : isOnly && isJob === true && price === 0);
  return done.filter(({ item, text }, index) => isBilled(item) && item !== done[index - 1]?.item && !(item.isBelow && item.amount === done[index - 1]?.item.amount) && !isKnown(item) && !isNoWork(text) && /[a-z]{3}/i.test(text))
    .map((one) => ({ text: wordsOf(one), told: one, isPast: one.moods.has('done'), isGuess: !one.item.isJob && !one.moods.has('done') && !STRONG.test(shapeOf(one.text)) && !mentionsDeed(one.text) }))
    // 'Hood  450.00' and 'Nickel  500.00' are the words of a table that means something else.
    .filter(({ text, isGuess }) => !isGuess || (/[a-z]{3}.*[^a-z][a-z]{3}/i.test(text) && !/%/.test(text)));
}

/** When the shop is open. */
export const HOURS = /\b\d{1,2}(?::\d\d)? ?[ap]m\b|\b(?:mon|tue|wed|thu|fri|sat|sun)(?:s|nes|rs|ur)?(?:day)?s?\b[ \d:-]*(?:[ap]m\b|to |-)/i;

const isTalk = (part: string): boolean => NO_WORK.test(shapeOf(part.replace(SOUNDS_LIKE, ' ')));

/** 'Installed two new ones' and 'added a quart': of what? */
const ONLY_THEM = /^\W*(?:(?:and|then|so|we|i|have|has|had)\s+)*[a-z]+(?:\s+(?:on|in|off|up|out))?\s+(?:it|them|both|all|these|those|(?:(?:an?|the|two|three|four|five|six|eight|\d)\s+)?(?:brand\s+)?new\s+ones?|(?:(?:an?|one|two|some|half\s+an?|\d[\d./]*)\s+)?(?:quarts?|qts?|gallons?|gal|pints?|oz))(?:\s+(?:on|in|off|up|out))?(?:\s+today)?\W*$/i;

function isNoWork(text: string): boolean {
  const own = text.replace(CALLED, '');
  return ONLY_THEM.test(text) || HOURS.test(text) || (isTalk(own) && !isForDisposal(shapeOf(own)) && !isWorkBeside(own, isTalk)) || SAYS_NOTHING.test(shapeOf(text)) || PAPER.test(text) || LABOR_FOR.test(text) || LABOR_BEHIND.test(text);
}

/** 'Code P0133 stored. Installed new oxygen sensor.' */
const WHY = /\b(?:codes?|dtcs?|[PBCU]\d{4})\b[^.;]{0,30}?\bstored\b/i;

const isShop = (text: string, shop: string | undefined): boolean => shop !== undefined && lettersOf(text) === lettersOf(shop);
const lettersOf = (text: string): string => text.toLowerCase().replace(/[^a-z]/g, '');

/** On an invoice with numbered jobs, the long sentence of the mechanic tells once more what the title of the job says. */
function withoutStories(deeds: readonly Deed[]): Deed[] {
  const isStory = ({ told: { text, item } }: Deed) => text.length > 60 && !item.price;
  return deeds.filter((deed) => !isStory(deed) || deed.told.section === 0 || !deeds.some((other) => other.told.section === deed.told.section && !isStory(other)));
}

/** '12740011 ENGINE 1': dealers list what they have used with its number and how many, often without a price. */
const USED = /^\W*(?=[A-Z-]*\d)[A-Z\d-]{6,}\s+(?:\([A-Z](?:, ?[A-Z])*\)\s*)?(?:-\s*)?([A-Z][A-Z ]{3,30}?)\s+\d{1,3}\W*$/i;
const LARGE = /^(?:engine|motor|transmission|transaxle|flywheel|clutch|differential|cylinder heads?|(?:short|long) block)$/i;

/** What the mechanic writes about replacing and the list of the parts names as well: 'REPLACE ENGINE' and '12740011 ENGINE 1'. */
function putIn(told: readonly Told[]): Deed[] {
  const all = told.flatMap((one): Deed[] => {
    const name = USED.exec(one.text)?.[1];
    if (!name) return [];
    const rule = new RegExp(`\\b(?:replaced?|install(?:ed)?)\\s+(?:(?:the|an?|new|used|rebuilt|reman\\w*)\\s+)*((?:[a-z]+\\s){0,2}?${name})(?=\\W*$|\\s*[,.;]|\\s(?:and|with|while|when|for|due)\\b)`, 'i');
    const story = told.find((other) => other.section === one.section && other.is !== 'none' && rule.test(other.text));
    const phrase = story && rule.exec(story.text)![1]!;
    return phrase && (LARGE.test(phrase) || partOf(phrase)) ? [{ text: `${sentenceOf(sidesOut(phrase))} replaced`, told: one, isPast: true }] : [];
  });
  return all.filter(({ text }, index) => all.findIndex((other) => other.text === text) === index);
}

/** 'Did the alternator', 'also new struts' */
const IN_FRONT = /^(?:(?:also|and|plus|then|finally|did|had|got|after that)\s+)+(?:the\s+)?/i;

/** What a sentence tells beyond its jobs. */
function deedsIn(one: Told, hasLabor: boolean, isOffer: boolean): Deed[] {
  const { item, text, moods, zone } = one;
  if (zone === 'note') return mentionsIn(text).length > 0 || isOnlyTires(text) || namesPads(text) ? [] : [{ text: sentenceOf(wordsOf(one).replace(IN_FRONT, '')), told: one, isPast: false, isGuess: !moods.has('done') }];
  const shape = shapeOf(text);
  const isCharged = (item.price ?? 0) > 0;
  if (isNoWork(text) && (!DIAGNOSED.test(shape) || LABOR_FOR.test(text) || LABOR_BEHIND.test(text))) return [];
  if (areTires(item) || (!isCharged && TOWED_IN.test(text))) return [];
  // Small print names a lot of work.
  if (!isCharged && text.split(/\s+/).length > 16 && (isOffer || !moods.has('done'))) return [];
  const isStrong = STRONG.test(shape) || SWAPPED.test(text);
  const isNamed = namesPart(text) || WHOLE.test(shape) || DIAGNOSED.test(shape) || DONE_TO.test(text) || (item.price === 0 && !/^\W*[a-z]+ed (?:in|by|on|at|with|to|for|per|as)\b/i.test(text));
  const isFinding = moods.has('bad') && !moods.has('done') && FOUND.test(text);
  const isDeed = isStrong ? isCharged || (isNamed && (item.price === 0 || moods.has('done') || zone === 'work')) : isCharged && !isFinding && (moods.has('done') || mentionsDeed(text) || isDoneTo(text) || (!hasLabor && namesPart(text)));
  if (!isDeed) return [];
  const isPast = moods.has('done') || isDoneTo(text);
  // Whoever paid for the work on a timing belt got one.
  const jobs = mentionsIn(text).filter(({ how, job, isVague }) => !isVague && (how !== 'named' || (isCharged && !isStrong)) && !(DIAGNOSED.test(shape) && job.endsWith('-check')));
  if (jobs.length === 0) return [{ text: wordsOf(one), told: one, isPast }];
  // 'Replaced thermostat, flushed cooling system': the job tells the second half of it.
  const plain = text.replace(/\s*\([^)]*\)?/g, '').replace(TODAY, '');
  const rest = clausesIn(plain).filter((clause) => mentionsIn(clause).length === 0);
  const isPaid = (clause: string) => isCharged && moodsOf(clause).has('done') && ![TRIFLE, MINOR, MINOR_UNPAID, CLEANED, LOOK].some((rule) => rule.test(clause));
  // Pads come with their rotors, and new tires with the wheels they are mounted on.
  const isPartOfIt = (clause: string) => jobs.some(({ job }) => (/\b(?:rotors?|drums?)\b/i.test(clause) && job.endsWith('-pads')) || (WHEELS_ON.test(clause) && /tire|wheel|pads|brake/.test(job)));
  return rest.flatMap((clause): Deed[] => {
    const [isTwo, isNamedHere] = [isPair(clause), namesPart(clause)];
    const isNew = (isTwo || isNamedHere) && isReplacedIn(plain, clause);
    const phrase = isNew ? (isTwo ? (STRONG.test(shapeOf(clause)) ? undefined : clause) : partOf(clause)?.phrase) : undefined;
    if (phrase) return [{ text: `${sentenceOf(sidesOut(sided(phrase, text)))} replaced`, told: one, isPast }];
    if (namesNoThing(clause)) return [];
    if (!/\S\s\S/.test(clause) || ONLY_THEM.test(clause) || WHICH.test(clause) || (OF_FILTER.test(clause) && /\bfilters?\W*$/i.test(plain.slice(0, plain.indexOf(clause)))) || !(isNamedHere || !namesNothing(clause)) || /\b(?:filter|fluid|gasket|washer)\b/i.test(clause) || MINOR.test(clause) || isPartOfIt(clause)) return [];
    return STRONG.test(shapeOf(clause)) || isPaid(clause) ? [{ text: sentenceOf(sidesOut(clause.replace(BY_WHOM, ''))), told: one, isPast }] : [];
  });
}

/** 'Front pads, rotors and both calipers': all of it is in front. */
function sided(phrase: string, text: string): string {
  const [front, rear] = [/\b(?:front|frt)\b/i.test(text), /\b(?:rear|rr)\b/i.test(text)];
  return /caliper/.test(phrase) && !/front|rear|left|right/.test(phrase) && front !== rear ? `${front ? 'front' : 'rear'} ${phrase.replace(/^both /, '')}` : phrase;
}

/** 'Brake pads, front installed' and 'Air filter, engine replaced': that is which of them, and nothing else that was done. */
const WHICH = /^\W*(?:(?:all|both|each|new|front|rear|left|right|upper|lower|inner|outer|driver(?:['’]?s)?|passenger|sides?|set|pair|one|two|three|four|five|six|eight|[lr][fr]|fr|[lr]h|\d)\W+)+(?:[a-z]+ed|new|put (?:in|on))\W*$/i;
const OF_FILTER = /^\W*(?:engine|cabin|interior)\s+[a-z]+ed\W*$/i;

/** What belongs to every oil change and every set of tires. */
const TRIFLE = /\b(?:torqu|lug|greas|lub|fitting|terminal|clean|drain|fill|refill|bled|bleed|reset|relearn|clear|code|top(?:p?ed|ping)?\b|set\b|inflat|pressure|level|wip|dried|appl|sticker|records?\b|paper ?work|weight|valve stem|remov|dispos|discard|hub cap)/i;
const LOOK = /\b(?:inspect|check|test|verif|measur|look)/i;
/** '4 wheels mounted on rims' */
const WHEELS_ON = /\b(?:re-?)?(?:install|mount|dismount|put on|took off)[a-z]*\b.*\b(?:tires|wheels|rims)\b(?! (?:bearing|stud|sensor|speed|lock))|\b(?:tires|wheels|rims)\b(?! (?:bearing|stud|sensor|speed|lock)).*\b(?:re-?)?(?:install|mount|dismount|put on|took off)/i;

/** 'Replace oil, inspect brakes, CV boots': the word before it counts, or else the next one, as in 'Thermostat and hoses replaced'. */
function isReplacedIn(text: string, clause: string): boolean {
  const all = clausesIn(text);
  const at = all.indexOf(clause);
  const deeds = all.map((one) => (REPLACED.test(shapeOf(one)) || SWAPPED.test(one) ? 'replaced' : LOOK.test(one) ? 'looked' : undefined));
  return (deeds.slice(0, at + 1).findLast(Boolean) ?? deeds.slice(at).find(Boolean)) === 'replaced';
}

/** Three offers for the same thing, and only one of them can come true. */
const OPTION = /^\W*(?:good|better|best|option ?(?:\d|[a-c]))(?![a-z\d])/i;

/** Codes and numbers before a deed: 'A  ', '47882 ', 'Labor: '. */
const CODE_BEFORE = /^(?:prep (?:service|dispose)\s+(?=\S+\s+\S)|(?:[A-K]|\d{1,2}[.)]|#\d{3,7}|\d{3}|(?=[A-Z\d-]*\d)[A-Z\d-]{4,}|[•*·»>-])(?:\s*:)?\s+|(?:service call|road call|labor|labour|parts?|correction|resolution|repairs?|work|note|service|done)(?:\s*:\s*| *\t\s*))+(?=[A-Za-z&/]{2})/i;
/** 'Tech also replaced the gasket' */
const BY_WHOM = /^(?:the )?(?:tech(?:nician)?s?|mechanic|we|i)\s+(?:(?:has|have|then|also)\s+)*(?=[a-z]+ed\b)/i;
/** 'TECH(S):677', the hours behind a deed, and a remark that ends in the next line. */
const AFTER = /\s*(?:\t.*|\([^)]*|(?<=[A-Z)]{3})\s\d{6,}|\bw\/? ?svc\b|\btech(?:\(s\))?:?\s*\S+|,?\s+\d+(?:\.\d+)?\s*(?:hrs?|hours?)\.?)$/i;

/** Of no use in a log, where each entry has its day. */
const TODAY = /,?\s+today(?=\W*$)/i;

/** The words of a sentence without the numbers around it. */
function wordsOf({ item, from, to, text }: Told): string {
  const { main } = item;
  // Of a row of a table, only the description counts.
  const own = main.from >= from && main.to <= to && text.includes('\t') ? item.text.slice(main.from, main.to) : text;
  const plain = withoutTalk(own, isTalk).replace(NOTE_OF, '').replace(LABOR_BEFORE, '').replace(/^[A-Z]{2}(?:\/[A-Z]{2})?\s?-\s?(?=[A-Z][a-z])/, '').replace(CODE_BEFORE, '').replace(BY_WHOM, '');
  return sentenceOf(sidesOut(shortened(plain.replace(TODAY, '').replace(AFTER, '').replace(/\t/g, ', ')).replace(/[\s.,;:-]+$/, '')));
}

/** The first thing a long sentence says is enough for a title. */
function shortened(text: string): string {
  const first = firstSentence(text);
  if (first.length <= 80) return first;
  const end = [...first.matchAll(/[,;]\s|\s[-–—]\s|\s(?:and|while|because|due to|according to|so that)\s/gi)].map(({ index }) => index).findLast((at) => at > 20 && at <= 80);
  return end ? first.slice(0, end) : `${first.slice(0, 78).replace(/\s+\S*$/, '')} …`;
}

/** Many shops name a job when it comes in, and once more when it is done. What was wrong may have the most words, but the repair counts. */
function withoutDoubles(deeds: readonly Deed[]): Deed[] {
  const kept: Deed[] = [];
  for (const deed of deeds) {
    const at = kept.findIndex((other) => isSame(deed.text, other.text));
    const other = kept[at];
    if (!other) kept.push(deed);
    else if (isRepair(deed.text) !== isRepair(other.text)) kept[at] = isRepair(deed.text) ? deed : other;
    else if ((deed.isPast && !other.isPast) || (deed.isPast === other.isPast && contentOf(deed.text).words.size > contentOf(other.text).words.size)) kept[at] = deed;
  }
  return kept;
}

/** Clips and rags aren't what a visit was about. */
const WORTH_IT = 15;

/** Somebody was paid for working on the car, and what was bought is all that the paper says about it: 'Seat belt retractor  210.00', 'Labor  90.00'. */
function mainOf(goods: readonly Good[], told: readonly Told[]): Said<string>[] {
  const priceOf = ({ item }: Good) => item.price ?? 0;
  const least = Math.max(WORTH_IT, ...goods.map((good) => priceOf(good) / 4));
  const main = goods.filter((good) => priceOf(good) >= least && isClear(good.item)).toSorted((a, b) => priceOf(b) - priceOf(a)).slice(0, 3);
  return told.flatMap((one, index) => {
    const good = main.find(({ item }) => item === one.item);
    return good && one.item !== told[index - 1]?.item ? [{ value: good.name, from: piecesOf(one.item, one.from, one.to), sure: one.item.isCharged === true }] : [];
  });
}

/** A thermostat on the bill of somebody who worked on the car is in the car now. */
function fittedBy({ item, text, count }: Good, told: readonly Told[]): (Said<string> & { at: number })[] {
  const part = partOf(text);
  // 'Roof rack installed  310.00'
  const one = told.find((other) => other.item === item && /\binstalled\b/i.test(other.text));
  if (!part && one && (item.price ?? 0) >= WORTH_IT && mentionsIn(one.text).length === 0 && !isMinor(one)) return [{ at: item.line.at, value: wordsOf(one), from: piecesOf(item, one.from, one.to), sure: isClear(item, one.from, one.to) }];
  if (!part || part.from > 12 || isPair(text)) return [];
  const words = contentOf(part.phrase).words;
  const isTold = told.some((one) => one.item !== item && one.is === 'did' && [...words].every((word) => contentOf(one.text).words.has(word)));
  if (isTold) return [];
  const name = count > 1 && !/s$/i.test(part.phrase) ? `${part.phrase}s` : part.phrase;
  return [{ at: item.line.at, value: `${sentenceOf(sidesOut(name))} replaced`, from: piecesOf(item), sure: legibilityOf(item) > 0.7 }];
}

function washedIn(done: readonly Told[], bought: ReadonlySet<Item>, shop: string | undefined): Said<string>[] {
  const paid = done.filter(({ item, text }) => (item.price ?? 0) > 0 && !bought.has(item) && !isShop(text, shop));
  if (paid.some(({ text }) => STRONG.test(shapeOf(text)))) return [];
  return paid.slice(0, 1).map(({ item, text, from, to }) => ({ value: `Car wash, ${nameOf(text.split('\t')[0]!)}`, from: piecesOf(item, from, to), sure: isClear(item, from, to) }));
}

/** Where a car was towed from is nobody's business, but how far may matter. */
function towedIn(told: readonly Told[], amounts: readonly Amount[]): Said<string>[] {
  const tow = told.find(({ text, is }) => is !== 'none' && TOWED.test(shapeOf(text)));
  // 'Hook up fee  85.00'
  const fee = tow ? undefined : amounts.find(({ kind, label }) => kind === 'fee' && TOWED.test(shapeOf(label)));
  if (!tow && !fee) return [];
  const far = told.map((one) => ({ one, found: /(?<![\d.])(\d{1,3}(?:\.\d)?) ?(?:mi|miles?)\b/i.exec(one.text) })).find(({ found }) => found);
  const from = [...(tow ? [tow] : []), ...(far ? [far.one] : [])];
  return [{
    value: far ? `Towed ${far.found![1]} mi` : 'Towed', from: [...(fee ? piecesAt(fee) : []), ...from.flatMap(({ item }) => piecesOf(item))],
    sure: from.every(({ item }) => legibilityOf(item) > 0.7) && (!fee || legibility(fee) > 0.7),
  }];
}
