import { distanceIn, volumeIn, type Distance, type Volume } from './table-numbers.ts';

/** What the columns of a table are called. Every app and every owner has other words for the same few things. */

export type Field =
  | 'day' | 'date' | 'month' | 'year' | 'until' | 'due' | 'every'
  | 'odometer' | 'start' | 'trip' | 'volume' | 'price' | 'cost'
  /** A part of the cost: labor, parts, tax. */
  | 'share'
  | 'economy' | 'full' | 'partial' | 'missed' | 'status'
  | 'what' | 'kind' | 'notes' | 'shop' | 'by' | 'parts' | 'grade'
  /** Whose gas it was. Many exports have the address of the station next to it. */
  | 'station'
  /** Whether the row is about money that came in, or about a model for later rows. */
  | 'income' | 'template'
  | 'car' | 'make' | 'model' | 'car-year'
  | 'distance-unit' | 'volume-unit' | 'currency'
  /** Named after one kind of work, with a mark or its price below. */
  | 'job'
  /** Something about the visit that has no field of its own. */
  | 'detail'
  /** Only a computer needs it, or it follows from the others. */
  | 'nothing';

export interface Head {
  /** As it stands there: 'Price/gal' */
  text: string;
  /** 'price per gal' */
  words: string;
  /** What it can mean, the likeliest first. What stands below it decides. Empty if nobody knows the words. */
  means: readonly Field[];
  distance: Distance | undefined;
  volume: Volume | undefined;
}

const UNIT = '(?:gallons?|gals?|g|lit(?:er|re)s?|ltrs?|l|units?|kwh)';
const ODO = '(?:odo(?:meter|metre)?|meter|mileage|milage|miles?|mi|kms?|k s|kilomet(?:er|re)s?|(?:odometer |mileage )?reading|speedometer)';
const VISIT = '(?:service|repair|maintenance|work|visit|invoice|transaction|purchase|entry|log|order|expense|receipt|install(?:ation)?|fuel|fuel ?up|fill ?up|fill|refuel(?:ing)?|gas|posting|start|departure|event|ro|wo|ticket|shop|fix|change|oil change|today s)';
const DONE = '(?:done|did|performed|completed|serviced|repaired|fixed|installed|replaced|changed)';
const PLACE = '(?:[a-z]+ )?(?:shop|garage|dealer(?:ship)?|vendor|provider|facility|station|merchant|store|company|workshop|center|payee|supplier|business|retailer)';
const PERSON = '(?:tech(?:nician)?|mechanic|installer|contractor|person|diy|self|owner|me|home)';
const NUMBER = '(?:#|no|nr|id)';
const PAPER = '(?:invoice|receipt|ticket|ro|wo|repair order|work order|order|ref|reference|confirmation|claim|check)';

/** The first line that fits counts, so what only sounds like another heading stands before it. */
const HEADS: readonly [means: string, words: string][] = [
  ['day', 'date ?(?:& |and )?time|date ?stamp|arrival day|trip date'],
  ['odometer', `${ODO} at(?: .*)?`],
  ['month', 'arrival month'],
  ['year', 'arrival year'],
  ['income', 'is income'],
  ['template', 'is template'],
  ['car', `(?:vehicle|car|truck|unit|fleet|asset) ${NUMBER}`],
  ['car', 'vehicle(?: name| description)?|car(?: name)?|auto(?:mobile)?|truck|(?:which|what|whose|who s) (?:car|vehicle|truck)|whose|(?:car|vehicle|truck) (?:used|driven)'],
  ['make', '(?:car |vehicle )?make|manufacturer|car brand'],
  ['model', '(?:car |vehicle )?model'],
  ['car-year', '(?:model|mod|car|vehicle) year'],
  ['nothing', '#|index|row(?: number)?|(?:[a-z]+ )*(?:id|guid|uuid)|id r|(?:[a-z]+ )*(?:latitude|longitude|latitiude|lat|lon|lng|path)|gps.*|coordinates|pictures?|photos?|images?|attachments?|flags?|colou?r|read|reset|exclude distance|tank (?:#|calc|count)|currency rate|value km|departure (?:day|month|year)|(?:city|highway)(?: driving)? (?:percentage|percent|%)'],
  ['nothing', '(?:date |time |last )*(?:added|created|modified|updated|edited)(?: (?:on|at|date))?|(?:[a-z]+ )*(?:time|hours?|hrs?|min|minutes?)|vin(?: #)?|(?:license |licence |# )?plate(?: #)?|lic(?:ense)?(?: #)?|insurance #|policy #|(?:starting|ending) soc'],
  ['nothing', 'running .*|cumulative.*|.*\\bto date|ytd.*|.* ytd|balance|(?:total )?(?:cost|price|\\$|cents|fuel cost) per (?:mile|mi|km|day|month|year)|(?:avg|average) (?:cost|price|miles|\\$).*|(?:days|weeks|months|years|time) (?:since|between).*|miles per (?:day|month|year)|currency rate'],
  ['distance-unit', '(?:distance|odometer|mileage) units?|dist ?unit'],
  ['volume-unit', '(?:volume|fuel|fill|quantity) units?'],
  ['distance-unit volume-unit', 'units?'],
  ['currency', 'currency(?: code)?'],
  ['economy', '(?:[a-z]+ )*(?:mpgs?|mpge)(?: .*)?|(?:avg |average )?(?:gas|fuel) (?:mileage|economy|efficiency|consumption|usage|eff)|(?:avg |average )?(?:economy|efficiency|eff|consumption|usage)|(?:miles?|mi|kms?|kilometers?) per (?:gallon|gal|g|l|lit(?:er|re)|kwh)|(?:l|lit(?:er|re)s?|gal|gallons|kwh) per 100 ?(?:km|mi|miles)?|bc .*'],
  ['day', 'date ?(?:out|closed)|out date|(?:close[sd]?|completion|pick(?:ed)?[- ]?up) date|date (?:picked up|returned)|(?:date ?in|in date|(?:open(?:ed)?|drop(?:ped)?[- ]?off|check[- ]?in) date|date (?:opened|dropped off))'],
  ['until', '(?:end(?:ing)?|arrival|return) (?:date|day)'],
  ['due', 'next.*|.*\\bdue\\b.*|due.*|remind(?:er)?s?(?: (?:date|odo.*|at|me|mileage|miles|on))?|expir.*|(?:valid|good|lasts?) (?:until|till?|thru|through)|renew(?:al)? (?:date|by)|(?:do|change|replace|repeat) (?:it )?again.*'],
  ['every', '(?:[a-z]+ )*(?:intervals?|frequency)(?: .*)?|every(?: .*)?|how often|repeat .*|recurring|reminder distance|notification .*|miles between.*'],
  ['price cost', `(?:[a-z$]+ )*(?:price|cost|\\$|rate|paid|usd|dollars?|amount|total) (?:[a-z]+ )?per ${UNIT}|per ${UNIT}(?: (?:price|cost|rate))?|\\$ per ${UNIT}|ppg|unit (?:price|cost|\\$)|volume price|price (?:an? )?${UNIT}|${UNIT} (?:price|cost|rate|\\$)|(?:gas|fuel|pump) (?:price|rate)|price (?:of (?:the )?(?:gas|fuel)|at (?:the )?pump)|(?:price|cost) each|each|rate`],
  ['start', `(?:start(?:ing)?|initial|begin(?:ning)?|departure|previous|prev|old|from) ${ODO}(?: .*)?|${ODO} (?:start|begin\\w*|before|previous|from)|last odo(?:meter)?`],
  ['start day detail', 'start(?:ing)?|begin(?:ning)?|from'],
  ['until odometer detail', 'end(?:ing)?|stop|to'],
  ['trip odometer', `trip(?: .*)?|distance(?: .*)?|${ODO} (?:driven|travell?ed|since.*|on (?:this |the )?tank|per tank|this tank|gone|between.*)|(?:driven|tank) ${ODO}|driven|difference|delta|travell?ed`],
  ['volume', `(?:total |fuel |gas |fill |added |purchased )?(?:gallons|gals?|lit(?:er|re)s?|ltrs?|l)(?: .*)?|volume|fuel (?:amount|volume|qty|quantity|added|purchased|used|consumed|filled|in|pumped)|(?:fill|pump|purchased) (?:amount|volume)|amount of (?:fuel|gas)|how (?:much|many) (?:gas|fuel|gallons)(?: .*)?|kwh(?: .*)?|energy(?: .*)?`],
  ['odometer trip economy', `(?:current |end(?:ing)? |final |arrival |vehicle |car |truck |van |engine |actual |total |service |new |at |approx |the )?${ODO}(?: (?:on|in|when|reading|of|end|now|approx).*)?|odo ?reading|${ODO} (?:per )?${ODO}|clock`],
  ['odometer price shop', 'at'],
  ['volume cost grade what', 'fuel'],
  ['volume cost shop grade', 'gas(?:oline)?|petrol|diesel'],
  ['volume detail', 'qty|quantity'],
  ['kind what', 'cost (?:type|category)'],
  ['what', 'cost title|(?:parts?|work|services?|repairs?) (?:(?:&|and|or) )?(?:services?|work|repairs?|parts?)'],
  ['detail', `${PAPER}(?: (?:(?:or|and|&) )?${PAPER})?(?: ${NUMBER})?|bill ${NUMBER}`],
  ['full', '(?:is )?(?:full|fill(?:ed)?)(?: (?:tank|up|fill|fill up|to full|to the top|completely))?|(?:is )?fill to full|full or partial|full partial|tank full|top(?:ped)? ?off|to the top|full tank or .*|fill ?up type'],
  ['partial', '(?:is )?(?:partial|partly|not full)(?: .*)?'],
  ['missed', '(?:is )?(?:previous(?:ly)? )?(?:missed|skipped)(?: .*)?|forg[eo]t(?:ten)? last|missed fuel ?up'],
  ['grade', 'octane(?: .*)?|(?:fuel|gas)(?:oline)? (?:type|grade|kind|octane)|grade|type of (?:fuel|gas)|tank type'],
  ['share parts notes', '(?:total )?(?:(?:spare )?parts?|spares?|labou?r|tax(?:es)?|sales tax|shipping|(?:shop |other )?fees?|materials?|supplies|disposal|sub ?total)(?: (?:cost|costs|price|\\$|total|amount|charges?|usd|only))?|(?:cost|price|\\$) (?:of |for )?(?:parts|labou?r|materials|tax)|\\$ (?:parts|labou?r)|(?:parts|labou?r) & (?:parts|labou?r)|discount|tip|coupon'],
  ['parts grade', 'products?'],
  ['parts', '(?:(?:spare|replacement|new) )?parts? .*|(?:replacement|new) parts?|part #|(?:oil|filter|fluid|tire|battery|air filter|oil filter|cabin filter) (?:used|type|brand|weight|grade|number|#|size|part #|part number)|products? used|brand (?:& |and |or )?(?:model|name|type|size)|(?:brand|parts?) used|materials? used|what i used|part (?:supplier|quantity)|(?:oil )?(?:weight|viscosity)|quarts|qts|oil (?:amount|capacity)'],
  ['cost price', '(?:[a-z$]+ )?(?:total|grand|invoice|out of pocket)(?: (?:cost|costs|price|paid|\\$|amount|spent|bill|due|charge))?(?: .*)?|(?:[a-z]+ )?(?:cost|costs|price|amount|amt|charges?|paid|spent|spend|bill|billed|dollars|usd|cad|eur|\\$+|€|£)(?: (?:(?:with|w|incl\\w*|after) )?(?:[a-z$]+))?|net|otd|out the door|sum|how much(?: .*)?|what (?:(?:did|does|do|it|you|i|we|was|the) )+(?:cost|pay|paid|price|total)(?: .*)?|cash|what it cost|money'],
  ['cost detail', 'damage'],
  ['station', '(?:gas|fuel|station) brand|brand of (?:gas|fuel)'],
  ['odometer shop', `${DONE} at`],
  ['shop', `${PLACE}(?: (?:name|location|used|address|city))?|(?:name of (?:the )?)?(?:${PLACE}(?: (?:or|and|&))? (?:${PLACE}|${PERSON})|${PERSON} (?:or|and|&) ${PLACE})(?: name)?|name of (?:the )?(?:shop|garage|place|dealer(?:ship)?|store|station)|where(?: .*)?|(?:event |service )?location(?: name)?|place(?: .*)?|local|city|bought (?:at|from)|purchased (?:at|from)|(?:data |information )?source|address`],
  ['by', '(?:[a-z]+ ){0,3}by(?: who(?:m)?)?|who(?: .*)?|(?:mechanic|tech(?:nician)?)(?: name)?|installer|contractor|diy(?: .*)?|self(?: or shop)?'],
  ['day status what', '(?:opened|closed|completed|done|finished|performed|installed|replaced|changed|last (?:done|changed|service(?:d)?|replaced|completed|performed))(?: on| date)?'],
  ['day', `(?:${VISIT} )?(?:dates?|day|data)(?: (?:of|${DONE}|in|on|paid|purchased|bought|taken|time|& time|and time|filled|last|ordered|reported|recorded|start\\w*).*)?|(?:day|date) (?:& |and |or )?(?:date|day)|when(?: .*)?|date ?time|time ?stamp|last date|(?:month|mo) (?:& |and )?(?:year|yr)|(?:year|yr) (?:& |and |per )?(?:month|mo)|m+ d+(?: y+)?`],
  ['month', 'month|mo|(?:[a-z]+ )?month'],
  ['year', 'year|yr'],
  ['status', 'status|progress|state|complete|open|is done'],
  ['kind what grade', '(?:record |expense |ticket |service |entry |event |maintenance |repair |sub ?|fill ?up )?(?:type|types|category|kind|class|group)(?: (?:of (?:service|work|expense|maintenance|repair|entry|record)|id|name))?|subtype'],
  ['detail', '(?:[a-z]+ )*(?:declined|deferred|refused|postponed|suggested|recommended|advised|not (?:done|performed|completed|approved))(?: .*)?|recommendations?'],
  ['kind what', 'component|system'],
  ['detail', '(?:(?:known|the) )?(?:problems?|issues?|complaints?|symptoms?|concerns?)|what (?:was|is|s) wrong|results?|outcome|findings?'],
  ['what', '(?:[a-z]+ )?(?:services?|works?|jobs?|tasks?|repairs?|maintenance|procedures?|operations?|upgrades?|mods?|modifications?|fix(?:es)?|projects?)(?: (?:that|was|were|has|been|got|i|we|did|performed|done|completed|description|desc|details?|name|items?|type|rendered|notes?|made|provided|needed|record|title|repairs?|maintenance|services?|work))*(?: (?:&|and|or).*)?|what(?: .*)?|items?(?: .*)?|actions?(?: taken)?|activity|events?|(?:cost |expense |income )?(?:title|name)|expenses?|subject|record desc(?:ription)?|description of .*|work order|did(?: what)?|(?:things?|stuff)(?: (?:done|i did|we did))?|purchase'],
  ['what notes', '(?:[a-z]+ )?(?:description|desc|descr|details?|particulars)|reason(?: .*)?|purpose(?: .*)?'],
  ['notes', '(?:[a-z]+ )?(?:notes?|comments?|remarks?|memo|observations?|info(?:rmation)?|explanation|thoughts)(?: .*)?|(?:other|misc(?:ellaneous)?|extra|more|additional)(?: .*)?|fyi|etc|remember'],
  ['station detail', 'brand'],
  ['detail', '(?:payment|pay)(?: .*)?|card|tags?|labels?|categories|warranty(?: .*)?|priority|tire pressure|psi|conditions?|weather|driver|highway|roads?|driving .*|area|country|coupon|links?|url|(?:average|avg|top) speed|temp(?:erature)?|progress|season|size|is equipped'],
];

/** What people shorten. */
const SHORT: readonly [short: RegExp, long: string][] = [
  [/\bdt\b/g, 'date'], [/\b(?:svce?|srvc?|serv)\b/g, 'service'], [/\b(?:maint|mtn?ce|mntc)\b/g, 'maintenance'], [/\bodom\b/g, 'odometer'], [/\bmls\b/g, 'miles'], [/\b(?:tot|ttl)\b/g, 'total'], [/\brmks?\b/g, 'remarks'], [/@/g, ' at '], [/\(s\)/g, 's'],
];

const RULES = HEADS.map(([means, words]) => [new RegExp(`^(?:${words})$`), means.split(' ') as Field[]] as const);

/** 'Price/gal' becomes 'price per gal', and 'IsFillToFull' 'is fill to full'. */
function wordsOf(text: string): string {
  const calm = text.replace(/kWh/g, 'kwh').replace(/([a-z])([A-Z$€£])/g, '$1 $2').toLowerCase().replace(/\b([rw])\/o\b/g, '$1o').replace(/\(optional\)|[*:?]+/g, ' ').replace(/_|\s+/g, ' ');
  const long = SHORT.reduce((words, [short, whole]) => words.replace(short, whole), calm);
  // '# of gallons' is how many.
  const spelled = long.replace(/\bno\.|\bnum(?:ber)?\b\.?|#/g, ' # ').replace(new RegExp(`^ *# *(?:of )?(?=(?:${UNIT}|miles)\\b)`), '').replace(new RegExp(` ?/ ?(?=(?:${UNIT}|mi(?:les?)?|km|100 ?km|day|month)\\b)`, 'g'), ' per ');
  // A unit in brackets isn't part of the name.
  const named = spelled.replace(/[([{]([^)\]}]*)[)\]}]?/g, (_, inside: string) => (isUnit(inside) ? ' ' : ` ${inside} `));
  const plain = (words: string) => words.replace(/[^\p{L}\p{N}$€£#%&]+/gu, ' ').trim();
  return plain(named) || plain(spelled);
}

const isUnit = (words: string): boolean => /^\s*(?:(?:(?:imp|imperial|in|the)\s*)?(?:mi|miles?|kms?|kilomet(?:er|re)s?|gal(?:lon)?s?|lit(?:er|re)s?|ltrs?|l|qts?|quarts?|us|uk|usd|cad|eur|gbp|dollars?|[$€£]|k|thousands?|1,?000s?|mm\/dd\/yy(?:yy)?|m\/d\/y+|dd\/mm\/yy(?:yy)?|y+-m+-d+|x|y\/n|yes\/no|%|psi)[\s./]*)+$/i.test(words);

export function headOf(text: string): Head {
  const words = wordsOf(text);
  // 'Odometer mi' and 'Cost $' are what they are without their unit.
  const bare = words.replace(/ (?:in )?(?:mi|miles|kms?|kilometers|gal(?:lon)?s?|lit(?:er|re)s?|l|usd|cad|eur|dollars|[$€£])$/, '');
  const spaced = text.replaceAll('_', ' ');
  const volume = volumeIn(spaced);
  const means = words === '' ? [] : (meaningOf(words) ?? meaningOf(bare) ?? []);
  // 'Amount (gal)' is no money, and 'Price (gal)' is that of one.
  const measured: Field[] = !volume ? [] : /^(?:amount|total|qty|quantity|used|added|bought|purchased)$/.test(words) ? ['volume'] : /^(?:price|cost|\$)$/.test(words) ? ['price'] : [];
  return { text: text.replace(/\s+/g, ' ').trim(), words, means: [...measured, ...means.filter((field) => !measured.includes(field))], distance: distanceIn(words === '' ? '' : spaced), volume };
}

const meaningOf = (words: string) => RULES.find(([rule]) => rule.test(words))?.[1];

/** A column nobody has named. */
export const UNNAMED: Head = { text: '', words: '', means: [], distance: undefined, volume: undefined };
