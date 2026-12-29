import type { JobId } from '../jobs.ts';
import { mentionsIn, type Mention } from './job-words.ts';
import { spelledOut } from './table-pairs.ts';
import { asDone, isMore, namesThing, upper } from './table-title.ts';
import { plainOf } from './visit-words.ts';

/** What somebody wrote about a visit, or about the car. */
export interface Told {
  jobs: JobId[];
  /** Work that no job stands for, in the words of the file. */
  title?: string;
  /** All of its words, if they say more than the jobs and the title. */
  text?: string;
}

/** After these words nothing was done yet, up to the end of the sentence. An AC that is 'not cold' is another matter. */
const NOT_YET = /\b(?:needs?|needed|should|recommend\w*|rec['’]?d|suggest\w*|advis\w+|next|due|soon|quot\w+|estimate[ds]?|declin\w+|did ?n['’]?t|did not|was ?n['’]?t|not(?! (?:cold|cool|hot|warm|heat|work|charg|hold|start|open|clos|lock|turn|blow|run|shift|latch|seal|light|spin)\w*)|never|will|going to|have to|want(?:s|ed)? to|plan(?:s|ned|ning)? (?:to|for|on)|to[- ]?do|later|appointment|pending|postpone\w*|skipped|remind\w*|upcoming|coming up|consider|look into|keep an eye|price[ds]? for|(?:open|outstanding|unrepaired) (?:safety )?recalls?|recalls? (?:(?:was|were|has been|have been|is|are) )?(?:issued|announced|open|outstanding|notice|letter))\b(?! (?:day|time|morning)\b)/i;
/** These only say that something has to be done, or was bought, if no word about work stands next to them. */
const ONLY_SEEN = /\b(?:bought|purchased|order(?:ed)?|picked up|worn|wearing|getting low|low|bad|weak|dead|died|dying|leak(?:s|ing|ed)?|broke(?:n)?|crack(?:s|ed)?|nois[ey]\w*|squeal\w*|squeak\w*|grind\w*|rattl\w*|\d+ ?(?:mm|\/ ?32\w*|%)|light (?:is |came |went |was )?on|failed)\b/i;
const DEED = /\b(?:re-?plac\w*|r ?& ?r|(?:re-?)?install\w*|chang\w*|chg\w*|put|mount(?:ed|ing)?|swapp?\w*|fix\w*|repair\w*|rebuil\w*|new|add(?:ed)?|clean\w*|flush\w*|rotat\w*|balanc\w*|align\w*|patch\w*|plugged|did|done|perform\w*|complet\w*|renew\w*|adjust\w*|topp?\w* (?:off|up)|refill\w*|fill(?:ed)?|weld\w*|paint\w*|wash\w*|wax\w*|detail\w*|greas\w*|lub\w*|charg\w*|re-?charg\w*|reset|updat\w*|remov\w*|tighten\w*|upgrad\w*|inspect\w*|check\w*|test\w*|tow\w*|jump\w*|resurfac\w*|turned|bled|drain\w*|serviced?|tun\w*)\b/i;
/** Deeds that are worth a title of their own. */
const STRONG = /\b(?:replac\w*|r ?& ?r|install\w*|repair\w*|rebuil\w*|fixed|resurfac\w*|weld\w*|patch\w*)\b/i;
/** What happens to cars and what they are made of. 'Engine' and 'transmission' aren't here, because people also write down how their car is built. */
const WORKED_ON = /\b(?:alternator|starter|(?:water|fuel|oil|vacuum) pump|thermostat|radiator|hoses?|struts?|shocks?|control arms?|ball joints?|tie rods?|axles?|cv|(?:wheel )?bearings?|hubs?|calipers?|rotors?|dis[ck]s?|drums?|sensors?|catalytic|converter|muffler|exhaust|compressor|condenser|window|regulator|door|mirror|windshield|glass|radio|stereo|speakers?|camera|fuses?|relay|tensioner|pulley|gaskets?|valves?|injectors?|coils?|clutch|mounts?|bushings?|links?|seats?|carpet|paint|dent|scratch|tint|hitch|rack|mats?|bumper|fender|hood|trunk|spring|wires?|cap|seal|manifold|turbo|tune[- ]?up|service|\d+k|dash|headliner|antenna|horn|lock|key|flat|tow|car wash|suspension|steering|module|motor|solenoid|line|tank|pan|plugs?|brakes?|tires?|wheels?|belts?|filters?|fluids?|battery|lights?|bulbs?|wipers?|ac|a\/c)\b/i;

/** What says enough in a list of work, although it could be anything on a receipt. */
const IN_LISTS: readonly [words: RegExp, job: JobId][] = [
  [/^(?:(?:\d+|all|new|changed|replaced) )*plugs$/i, 'spark-plugs'],
  [/^(?:(?:new|set of|all) )*(?:4|four|2|two|a pair of) (?:new )?tires$|^(?:(?:a|new|used|full|complete|first|second|third|another|next|2nd|3rd) )*(?:set|pair) of (?:(?:4|four|new|used) )*tires$|^(?:new )?tires \W*(?:x ?|all |set of )?(?:4|four|2|two)\)?$/i, 'new-tires'],
  [/^(?:(?:changed|flushed|new) )?(?:power )?steering (?:fluid|flush)(?: (?:flush|exchange|change|service))?$/i, 'steering-fluid'],
  [/^(?:passed )?(?:(?:state|annual|yearly) )?(?:emissions?|smog)(?: (?:test|testing|check|inspection|certificate|passed|ok))*$/i, 'inspection'],
  [/^(?:(?:vehicle|car|state|safety|annual|official) )*(?:test|inspection|smog|emissions?|mot|e-?check)(?: (?:test|check|inspection))? (?:history|results?|records?|log)$/i, 'inspection'],
  [/^(?:(?:new|renewed|annual|yearly|car|auto|vehicle|paid) )*(?:(?:license )?(?:tags?|tabs|plates?|renewal)|registration|dmv)(?: (?:renewal|renewed|fees?|sticker|tags?|tabs|paid|registration))*$/i, 'registration'],
  [/^(?:(?:new|state|vehicle|car|duplicate|certificate of) )*title(?: (?:\([^)]*\)|issued|updated|transfer(?:red)?|event|or|and|&|registration|renewed|fees?|reported|recorded|paid|corrected))*$/i, 'registration'],
  [/^(?:(?:car|auto|vehicle|paid) )*insurance\b/i, 'insurance'],
  [/^(?:swap(?:ped)?|switch(?:ed)?|put|chang(?:e|ed)|mount(?:ed)?)(?: (?:on|to|the|back|over|out|in))* (?:winters?|summers?|snows?|all[- ]seasons?)(?: (?:tires|wheels|set|on|off))*$|^(?:(?:seasonal|winter|summer|snow) )*(?:tires?|wheels?) (?:swap(?:ped)?|change[- ]?over)$/i, 'tire-swap'],
  [/^(?:(?:new|fan|accessory) )*belts?$/i, 'drive-belt'],
  [/^(?:(?:my|car|new) )*tires? (?:log|history|sets?|purchases?|records?|list|tracker)$/i, 'new-tires'],
  [/^(?:(?:tire|air) )?pressures? (?:(?:was|were|is) )?(?:set|adjusted|corrected|topped)\b/i, 'tire-pressure'],
];

/** Words that every job has in it, or that say nothing about the car. */
const SMALL = new Set(`we a an the and & with w of on in at to for from by my it its was were is are been had has have did do done also as per all both each set pair new old x n
out off up only just some more again complete completed performed perform maintenance maint job jobs work stuff thing things regular routine scheduled preventive preventative pm standard basic normal myself diy`.split(/\s+/));
const PLAIN = new Set(`replace exchange flush drain fill bleed service check clean repair set rotate balance align mount swap grease lube renew update top topoff add put remove rnr
oil filter engine motor air cabin pollen element brake pad shoe lining disc disk wheel tire fluid coolant antifreeze cooling system radiator transmission automatic blade wiper belt serpentine drive accessory timing battery
bulb light head tail plug spark differential axle axles transfer case power steering throttle body key fob registration license plate state inspection mot emission smog insurance policy renewal recall campaign software program washer windshield windscreen ac recharge charge
refrigerant hinge latch hood door underbody alignment rotation balancing install multi point vehicle courtesy season seasonal warranty lof break`.split(/\s+/));

const SEASONS = [/\b(?:winters?|snows?)\b/i, /\b(?:summers?|seasons?)\b/i];

interface Part {
  text: string;
  from: number;
  to: number;
}

function split(words: string, at: RegExp, base = 0): Part[] {
  const parts: Part[] = [];
  let from = 0;
  for (const found of [...words.matchAll(at), { index: words.length, 0: '' }]) {
    const text = words.slice(from, found.index);
    const start = base + from + text.length - text.trimStart().length;
    if (text.trim()) parts.push({ text: text.trim(), from: start, to: start + text.trim().length });
    from = found.index + found[0].length;
  }
  return parts;
}

const LINES = /\s*[\n;•]+\s*/g;
/** A period also ends short forms such as 'approx.' and 'trans.', and then no new sentence begins. */
const SENTENCES = /(?<!\b(?:approx|appx|qts?|no|vs|inc|co|ft|lbs?|st|ave|dr|mi|gal|trans|eng|frt|rr|lf|rf|lr|incl?|misc|assy|repl|chg|sync?|synth|mr|mrs|jr))[.!?]+(?:\s+|$)|\s*[\n;•]+\s*/gi;
/** 'Inspect and adjust all fluid levels' is one thing. */
const PARTS = /\s*(?:[+|·]|,(?!(?<=\d,)\d{3}\b)|(?<!\br ?)&(?! ?[ri]\b))\s*|\s+\/\s*|\s*\/\s+|(?<!(?:^|[,;] )(?:inspect|check|clean|remove|test|drain|adjust|lube|lubricate)(?:e?d)?|\b(?:left|right|front|rear|inner|outer|upper|lower))\s+(?:and|with|w\/|plus|also|then)\s+(?:also\s+)?|\s+[-–—]+\s+|:\s+/gi;

/** 'Oil/filter' are two things, but 'Engine computer/module' is one. */
function sidesOf(part: Part): Part[] {
  const sides = split(part.text, /(?<=[a-z]{3})\/(?=[a-z]{3})(?!modules?\b)/gi, part.from);
  return sides.length > 1 && (sides.some(({ text }) => listedAs(text)) || mentionsIn(part.text).length > 0) ? sides : [part];
}

/** The sentences of a text, each with its parts: 'Oil change', 'new wipers'. */
const sentencesOf = (words: string): Part[][] => split(words, SENTENCES).map(({ text, from }) => split(text, PARTS, from).flatMap(sidesOf));

/** Where a text says what wasn't done: 'Shop recommended new tires, brake flush.' */
function notDoneIn(words: string): (part: Pick<Part, 'from' | 'to'>) => boolean {
  const spans = sentencesOf(words).flatMap((parts) => {
    const first = parts.findIndex(({ text }) => NOT_YET.test(text));
    return parts.filter(({ text }, index) => (first >= 0 && index >= first && !(index > first && /\b(?:did|done|replaced|installed|changed|rotated|fixed)\b/i.test(text))) || (ONLY_SEEN.test(text) && !DEED.test(text)));
  });
  return (part) => spans.some((span) => part.from < span.to && part.to > span.from);
}

const BODY = '(?:doors?|hood|trunk|(?:tail|lift) ?gate|bumpers?|fenders?|panels?|head ?(?:lights?|lamps?))';
/** A 'dash cam' has nothing to do with the engine, and a door that was aligned nothing with the wheels. */
const NOT_MEANT = new RegExp([
  '\\b(?:dash|back-?up|rear|trail|reverse)[ -]?cams?\\b', '\\b(?:tpms |tire pressure )?(?:tpms|sensors?|alarm|trailer|mower|jump ?(?:pack|box|starter)) batter(?:y|ies)\\b', `(?<=(?<!\\d[ -]?)\\b${BODY}(?: (?:assembly|lid|panels?|cover))? )align\\w*`,
  `\\balign(?:ed|ing)?(?= (?:(?:the|a|both|all|front|rear|left|right|driver['’]?s?|passenger|side) ){0,4}${BODY}\\b)`,
].join('|'), 'gi');

/** A period behind a short form keeps its word from being understood: 'trans. fluid'. */
const plainly = (words: string) => words.replace(/(?<=\b[a-z]{2,6})\.(?= \w)/gi, (_, at: number) => (split(words, SENTENCES).some(({ from }) => from > at && !/\w/.test(words.slice(at + 1, from))) ? '.' : ' '))
  .replace(NOT_MEANT, (other) => '_'.repeat(other.length))
  .replace(/(?<=\b(?:pads?|dis[ck]s?|rotors?|shoes?|linings?|filters?|fluid|plugs?|belts?|wipers?|blades?)\b[^.;]*)\brenewed\b/gi, 'changed');

const listedAs = (part: string): JobId | undefined => IN_LISTS.find(([is]) => is.test(part))?.[1];

type Found = Pick<Mention, 'job' | 'from' | 'to'>;
const isIn = ({ from, to }: Pick<Part, 'from' | 'to'>, found: readonly Pick<Part, 'from' | 'to'>[]): boolean => found.some((one) => one.from < to && one.to > from);

const LOOKED = /\b(?:check\w*|chk\w*|inspect\w*|look\w*|ok(?:ay)?|good|fine)\b/i;
const TESTED = /\btested (?:ok(?:ay)?|good|fine)\b/gi;
/** 'Replaced front brake pads and rotors': the first word goes for both. */
const FOR_ALL = /^(?:replaced?|installe?d?|changed?|new|fix(?:ed)?|repair(?:ed)?|clean(?:ed)?|check(?:ed)?|inspect(?:ed)?)\b/i;
const AT_END = /\b(?:replaced|installed|changed|fixed|repaired|cleaned|checked|inspected|tested|flushed|lubricated|greased|serviced|adjusted|tightened|resurfaced|removed|topp?ed (?:off|up)|(?:(?:all|are|is|were|was|looks?|looked) )*(?:ok(?:ay)?|good|fine))\W*$/i;

/** The word that says what was done to a part of a sentence, if it stands before or after another one: 'Checked battery and belts', 'Belts, hoses and fluids checked'. */
function sharedBy(words: string, parts: readonly Part[], index: number): readonly [before: string, after: string] {
  const says = ({ text }: Part) => DEED.test(text) || LOOKED.test(text);
  if (says(parts[index]!)) return ['', ''];
  const [first = ''] = FOR_ALL.exec(parts.slice(0, index).findLast(says)?.text ?? '') ?? [];
  if (LOOKED.test(first)) return [first, ''];
  const last = parts.findIndex((part, at) => at > index && says(part));
  if (last < 0) return ['', ''];
  const [before, end] = [parts[last - 1]!, parts[last]!];
  // In a list that has only commas, each thing can stand for itself: 'Oil, wipers replaced'. But then nobody should count what may only have been looked at.
  const isJoined = /^\s*(?:and|&|\/)\s*$/i.test(words.slice(before.to, end.from)) || LOOKED.test(end.text.replace(TESTED, ''));
  return ['', isJoined ? (AT_END.exec(end.text)?.[0] ?? '') : ''];
}

/** 'Fuel filter housing' and 'battery tray' are other parts than the filter and the battery. */
const OTHER_PART = /^ (?:belt )?(?:(?:level|pressure|temperature|wear|warning|idler) )?(?:belts?|reservoir|tank|housing|cover|tensioner|pulley|idler|hold[- ]?down|box|tray|bracket|cables?|terminals?|sensors?|switch|pump|hoses?|lines?|cap|lights?|gauge|cooler|pan|gasket|seals?|tubes?|boots?|wires?|coils?|sockets?|clamps?|lid|case|door|motor|arms?|linkage|actuator|tender|charger|maintainer|carrier|jack|chains?)\b/i;
/** 'Battery charged' and 'gapped the plugs' are about the old ones. */
const STILL_OLD = /\b(?:charg(?:ed|ing)|jump(?:ed|(?:ing|[- ]?start\w*))?|on (?:a |the )?charger|(?:dis|re)-?connect\w*|removed|relocated|moved|secured|tightened|looked at|returned|refund\w*|sold|recycled|stored|dried|delivered|shipped|arrived|painted|polished|restored|aimed|gapped|torqued)\b/i;
const NEW_ONE = /\bnew (?:ones?|set|pair)\b|\breplacements?\b/i;

/** The jobs in a line, without those that only its words sound like. */
function meantIn(line: string): Mention[] {
  const sentences = sentencesOf(line);
  return mentionsIn(line).filter((one) => {
    if (one.job !== 'air-conditioning' && OTHER_PART.test(line.slice(one.to))) return false;
    const parts = sentences.find((some) => isIn(one, some)) ?? [];
    return one.how !== 'named' || one.job === 'tire-swap' || parts.some(({ text }) => NEW_ONE.test(text)) || !parts.some((part) => isIn(one, [part]) && STILL_OLD.test(part.text));
  });
}

/** 'Belts and hoses checked': nobody has replaced them. */
const isLeft = (job: JobId, deed: string): boolean => ['spark-plugs', 'drive-belt', 'new-tires'].includes(job) && deed !== '' && !/replaced|installed|changed|fixed|repaired|serviced/i.test(deed);

/** The jobs in a text and where they stand, whether they were done or not. */
function foundIn(words: string): Found[] {
  const listed = sentencesOf(words).flatMap((parts) => parts.flatMap(({ text, from, to }, index): Found[] => {
    const job = listedAs(text);
    return job && !isLeft(job, sharedBy(words, parts, index).join('')) ? [{ job, from, to }] : [];
  }));
  // What was done in one line says nothing about the next one.
  const others = split(plainly(words), LINES).flatMap(({ text, from: at }) => {
    const shared = sentencesOf(text).flatMap((parts) => parts.filter((_, index) => sharedBy(text, parts, index).some(Boolean)));
    const found: Found[] = meantIn(text).filter((one) => one.how !== 'named' || !isIn(one, shared));
    return [...found, ...aloneIn(text, found)].map(({ job, from, to }) => ({ job, from: at + from, to: at + to }));
  });
  return [...listed, ...others.filter((one) => !isIn(one, listed))].sort((a, b) => a.from - b.from);
}

/** 'The drain plug is getting rounded off' tells how something is, and not what was done. */
const IS_SO = /\b(?:is|are|was|were|seems?|looks?|feels?|has|have)\b(?! (?:been |being )?(?:\w+ed|rebuilt|done|new)\b)/i;

/** What stands in a list all by itself, as the oil does in 'Oil, battery tested ok' and 'Oil + rotation'. */
function aloneIn(line: string, found: readonly Found[]): Found[] {
  return sentencesOf(line).flatMap((parts) => {
    const last = parts.findLastIndex((part) => namesThing(part.text) || isIn(part, found));
    // 'Transfer case and differentials, drain and fill'
    const after = parts.slice(last + 1);
    const deeds = after.length > 0 && after.every(({ text }) => DEED.test(text)) ? after.map(({ text }) => text).join(' and ') : '';
    const isLooked = parts.some(({ text }) => LOOKED.test(text.replace(TESTED, '')));
    return parts.slice(0, deeds ? last + 1 : Math.max(0, last)).flatMap((part, index) => {
      const [before, after] = deeds ? ['', deeds] : sharedBy(line, parts, index);
      return isIn(part, found) || (!before && !after && isLooked) ? [] : meantIn(`${before} ${part.text} ${after}`.trim()).map(({ job }) => ({ job, from: part.from, to: part.to }));
    });
  });
}

const ONLY_DONE = /^(?:(?:was|were|has been|and) )*(?:replaced|repaired|fixed|rebuilt|installed)$/i;

/** What a cell or a line about work says. Its words are kept if they say more than the jobs. */
export function workIn(words: string): Told {
  const said = words.trim();
  const whole = spelledOut(said);
  const isNotDone = notDoneIn(whole);
  const found = foundIn(whole).filter((one) => !isNotDone(one));
  const jobs = [...new Set(found.map(({ job }) => job))];
  if (jobs.length === 0) return { jobs, ...titled(said) };

  const sentences = sentencesOf(whole);
  // 'Service and MOT', but not 'Service: new oil'
  const isService = ({ text, to }: Part) => /^(?:(?:full|major|minor|annual|yearly|interim|big|small) )?service$/i.test(text) && whole[to] !== ':';
  const more = sentences.flatMap((parts) => {
    const isBeside = parts.some((part) => isIn(part, found));
    const deed = isBeside && isIn(parts[0]!, found) ? (FOR_ALL.exec(parts[0]!.text)?.[0] ?? '') : '';
    return parts.flatMap((part, index) => {
      if (isIn(part, found) || isNotDone(part) || NEW_ONE.test(part.text) || !(isService(part) || (!isSmall(part.text) && !isTrouble(part.text) && !IS_SO.test(part.text) && isMore(part.text, jobs, isBeside)))) return [];
      const next = parts[index + 1]?.text ?? '';
      const thing = part.text.replace(/^(?:(?:and|then|also|they|we|i|had|got) )+/i, '');
      const isBoth = DEED.test(thing) && isBareDeed(next);
      const [before, after] = sharedBy(whole, parts, index);
      const front = before || after || DEED.test(thing) ? before : deed;
      const both = ONLY_DONE.test(next) ? `${thing} - ${next}` : isBoth ? `${thing} and ${next}` : `${front} ${thing} ${after}`.trim();
      return [{ parts: isBoth ? [part, parts[index + 1]] : [part], title: asDone(both) }];
    });
  });
  const [title, isCut] = fitting(more.map((one) => one.title));
  const isTold = sentences.flat().every((part) => more.some((one) => one.parts.includes(part)) || (isIn(part, found) ? isPlain(part.text, jobs) : isSmall(part.text)));
  return { jobs, ...(title && { title: upper(title) }), ...((!isTold || isCut) && { text: said }) };
}

/** As much of a list as a title has room for, and whether something is missing in it. */
function fitting(things: readonly string[]): [title: string, isCut: boolean] {
  let title = '';
  for (const thing of things) {
    const longer = title ? `${title}, ${thing}` : thing;
    if (longer.length > 120) return [title, true];
    title = longer;
  }
  return [title, false];
}

export const isWork = (text: string): boolean => DEED.test(text) || WORKED_ON.test(text);

/** 'Mounted' or 'Done' don't tell what it was. */
export const isBareDeed = (text: string): boolean => DEED.test(text) && isSmall(text.replace(new RegExp(DEED, 'gi'), ' '));

/** 'and complete service' */
const isSmall = (text: string): boolean => (text.toLowerCase().match(/[a-z&]+|\d+/g) ?? []).every((word) => SMALL.has(word) || /^(?:service|vehicle)$/.test(plainOf(word).text));

/** Whether a part only says what the jobs say anyway. */
function isPlain(text: string, jobs: readonly JobId[]): boolean {
  const words = text.toLowerCase().replace(/\ba\/c\b/g, 'ac').replace(/\b(?:4|four)[- ](?=wheel align)/g, '').match(/[a-z&]+|\d+/g) ?? [];
  const isSided = jobs.includes('front-pads') || jobs.includes('rear-pads');
  const isFuel = jobs.includes('fuel-filter');
  // 'Winter tires on' also says which ones are on now.
  const isSwap = SEASONS.every((one) => one.test(text));
  return words.every((word) => {
    const plain = plainOf(word).text;
    return SMALL.has(word) || plain.split(' ').every((one) => PLAIN.has(one)) || (isSided && (plain === 'front' || plain === 'rear')) || (isFuel && plain === 'fuel') || (isSwap && SEASONS.some((one) => one.test(word)));
  });
}

/** The words themselves are the title. A long story only lends its first words, and a list those that say what was done. */
export function titled(words: string): Pick<Told, 'title' | 'text'> {
  const all = split(words, LINES).map(({ text }) => text);
  // 'Vehicle serviced' stands above what was done.
  const telling = all.filter((line) => !isSmall(line));
  const lines = telling.length > 0 ? telling : all;
  const title = lines.join(', ');
  if (title === '') return {};
  const sentences = split(words, SENTENCES).map(({ text }) => text);
  const done = lines.length > 1 ? sentences.filter((text) => STRONG.test(text) && namesThing(text) && !NOT_YET.test(text)) : [];
  const [short, isCut] = fitting(done.map(asDone));
  if (short && (isCut || done.length < sentences.length)) return { title: short, text: words };
  if (title.length <= 120) {
    const named = asDone(title);
    return { title: named, ...(named.length < title.length - 3 && !/^r ?& ?r/i.test(title) && { text: words }) };
  }
  const [first] = fitting(lines.length > 1 ? lines.map(asDone) : sentences.slice(0, 1));
  return { title: upper(first || `${sentences[0]!.slice(0, 118).replace(/\W*\s\S*$/, '')}…`), text: words };
}

/** Whether nothing was done, because it is only wanted, planned or recommended. */
export const isWish = (words: string): boolean => {
  const isNotDone = notDoneIn(words);
  const isOpen = (parts: readonly Part[]) => parts.some(({ text }) => NOT_YET.test(text)) && parts.every(isNotDone);
  const sentences = sentencesOf(words);
  return sentences.some(isOpen) && sentences.every((parts) => isOpen(parts) || !parts.some(({ text }) => isWork(text)));
};

const TROUBLE = /\b(?:noise|noisy|squeal\w*|squeak\w*|grind(?:s|ing)|rattl(?:e|es|ing)|clunk\w*|knock\w*|vibrat\w*|shak(?:e|es|ing|y)|leak(?:s|ing)?|smell\w*|smok(?:e|es|ing)|stall(?:s|ed|ing)?|overheat\w*|misfir\w*|(?:check engine|warning|oil|abs|airbag|tpms|battery|brake) (?:light|lamp)|cel|mil|won['’]?t start|would ?n['’]?t start|no start|hard to start|died|dead|flat tire|pulls? to|rough idle|(?:not|blow(?:s|ing)) (?:cold|cool(?:ing)?|warm|hot|working|charging)|stopped working|broke(?:n)?|cracked)\b/i;
/** What somebody noticed about the car, without a word about what was done. */
export const isTrouble = (words: string): boolean => TROUBLE.test(words) && !DEED.test(words.replace(/\b(?:new|charging|check) (?=noise|light|engine)/gi, ''));
