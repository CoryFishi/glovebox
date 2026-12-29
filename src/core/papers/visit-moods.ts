import { mentionsIn, namesPart } from './job-words.ts';
import { says, shapeOf } from './visit-lines.ts';

/** These stand for each sign of a day or a mileage from before this visit, and of one that is still to come. */
export const [PAST, COMING] = ['\u0000', '\u0001'];

/** What a sentence says about the work: that it was done, that it should be, that nobody wanted it, or nothing at all. */
export type Mood =
  /** What the customer told the shop or asked for. */
  | 'said'
  /** Small print, thanks and advertising. */
  | 'terms'
  /** Offered, but nobody wanted it. */
  | 'not'
  /** Not looked at or not there, so there is nothing to say about it. */
  | 'never'
  /** Done at another time or by somebody else. */
  | 'before'
  /** Recommended or due. */
  | 'wish'
  /** Something is different now: replaced, cleaned, filled. */
  | 'done'
  /** Only looked at: checked, measured, tested. */
  | 'looked'
  /** Worn, dirty, leaking. */
  | 'bad'
  | 'fine'
  | 'plain';

const SAID = says(
  'customer states', 'cust states', 'customer stated', 'customer says', 'customer said there', 'customer reports', 'customer requests', 'customer requested', 'customer request', 'cust requests', 'cust req', 'customer asks', 'customer asked', 'customer complains', 'customer complaint', 'customer concern', 'customer concerned', 'customer hears',
  'customer feels', 'customer notices', 'customer would like', 'customer brought', 'cust says', 'c s', 'complaint', 'owner states', 'owner says', 'owner reports', 'guest states', 'guest says', 'client states', 'client says', 'states that', 'driver states', 'driver says', 'complains', 'complained', 'complaining', 'per customer', 'what was wrong', 'what s wrong', 'and advise', 'please advise', 'pls advise', 'please check and', 'reason for visit', 'reason for your visit', 'you told us', 'you asked',
);
const TERMS = says(
  'guarantee', 'guaranteed', 'guarantees', 'limited warranty', 'lifetime warranty', 'month warranty', 'months warranty', 'year warranty', 'years warranty', 'no warranty', 'any claim', 'all claims', 'warranty is', 'warranty on', 'warranty against', 'warranty covers', 'warranty information', 'warranties', 'warranted', 'factory warranty', 'repair warranty', 'hereby', 'herein', 'authorize', 'authorized signature', 'authorization', 'lien', 'liability', 'liable', 'not responsible',
  'responsible for', 'disclaims', 'disclaimer', 'seller', 'merchantability', 'return policy', 'returns', 'refund', 'refunds', 'exchanges', 'thank you', 'thanks', 'appreciate', 'we accept', 'we take', 'pursuant', 'certify', 'unless', 'your records', 'customer copy', 'subject to', 'storage charges', 'abandoned', 'visit us', 'call us', 'book online', 'book your',
  'survey', 'tell us', 'how did we do', 'review us', 'refer a friend', 'every visit', 'for the purpose', 'original estimate', 'revised estimate', 'we recycle', 'do not pour', 'also bought', 'people who', 'if you', 'when you', 'after you', 'whichever comes first', 'whichever is first', 'see store', 'ask us', 'ask about', 'ask for', 'ask your', 'save', 'saved', 'savings', 'coupon', 'coupons', 'valid', 'restocking',
  'off any', 'most vehicles', 'most cars', 'rewards', 'loyalty', 'points', 'free with', 'is free', 'are free', 'for free', 'dear', 'sincerely', 'kind regards', 'questions', 'www', 'contact', 'privacy', 'federal', 'state law', 'by law', 'acknowledge', 'acknowledges', 'parts installed are', 'all parts', 'used parts', 'replaced parts', 'old parts', 'discarded', 'prices', 'price is good', 'good for', 'we will', 'please check', 'please keep',
  'keep this', 'i agree', 'i do agree', 'i understand', 'fully understand', 'you consent', 'you agree', 'text messages', 'opt out', 'your car', 'your vehicle', 'of our', 'our work', 'our word', 'we offer', 'we also', 'most models', 'some models', 'for models', 'models without', 'sold as is', 'as is', 'no returns', 'policy', 'agreement', 'owner s manual', 'owners manual', 'recommended by', 'per month', 'a month', 'customers', 'unlimited', 'open 7 days', 'since', 'proudly', 'break them in', 'break in', 'you need it', 'you need this', 'you will need it', 'receipt needed', 'original receipt', 'treadwear warranty', 'mileage warranty',
);
/** 'We recommend an oil change every 5,000 miles' is a tip for everybody. */
const TIP = /\bevery (?:\d[\d,.]*|other|few|two|three|six|\w+ to \w+) ?(?:k\b|mi|mile|month|km|year|oil|fill|week|day)/i;
/** Not in 'cabin filter as well' */
const WE_WILL = /\bwe(?:[’'`´] ?| )ll\b/i;
/** 'Signature service' is what some call their oil change. */
const SIGNED = /\bsignature\b(?! (?:service|series|oil|package|wash|detail|plus|premium|full|synthetic)\b)/i;
/** 'Repair complete', but 'complete auto repair' is only what a shop offers. */
const COMPLETE = /\bcomplete\b(?=\W*$|\s*[,.;)\t]|\s(?:on|by|at|and|per)\b)/i;
/** 'Washer fluid: full', but 'full synthetic' and 'full service' don't tell how a thing is. */
const FULL = /\bfull\b(?=\W*$|\s*[,.;)\t]|\s(?:and|ok|at|on)\b)/i;
/** Nobody wanted it, or nobody got to it. */
const UNDONE = says(
  'declined', 'declines', 'decline', 'decl', 'declnd', 'refused', 'deferred', 'defer', 'not done', 'not performed', 'not replaced', 'not serviced', 'not authorized', 'not approved', 'not at this time', 'not today', 'not yet',
  'said no', 'no thanks', 'opted out', 'on order', 'backordered', 'back ordered', 'cancelled', 'canceled', 'skipped', 'postponed', 'wants to wait', 'wants to think', 'will think', 'thinks about it', 'no approval',
  ...['did not', 'didn t', 'could not', 'couldn t'].flatMap((no) => ['do', 'get to', 'have time', 'want', 'authorize', 'approve', 'perform', 'complete', 'finish', 'replace', 'install', 'repair', 'fix'].map((deed) => `${no} ${deed}`)),
);
/** Somebody will see to it another time. */
const LATER = says('will return', 'will wait', 'waiting for parts', 'waiting on parts', 'awaiting parts', ...['customer', 'cust', 'owner', 'guest', 'client'].flatMap((who) => ['will', 'to return', 'to come back', 'to bring', 'returning', 'is returning'].map((what) => `${who} ${what}`)));
const NO_DEED = '(?:do|done|replaced?|changed?|install(?:ed)?|rotated?|flush(?:ed)?|serviced?|swap(?:ped)?|repair(?:ed)?|fix(?:ed)?|touch(?:ed)?|fit|fitted|put|perform(?:ed)?|mount(?:ed)?|balanced?|align(?:ed)?|top|topped|fill(?:ed)?|drain(?:ed)?|finish(?:ed)?|completed?)';
/** 'Cabin filter was not changed', 'haven’t done the plugs' */
const NEGATED = new RegExp(`\\b(?:(?:(?:was|were|is|are|did|do|does|could|can|would|will|have|has) not|(?:was|were|is|are|did|do|does|could|ca|would|wo|have|has)n[’']?t|cannot)(?: (?:yet|be|get|got|gotten|getting|able|to|actually|really|even|both|all|also|it|them|any|the))* ${NO_DEED}|(?:never|did not|didn[’']?t) (?:ever )?(?:got|get)(?: around)?(?: to)?)\\b`, 'i');
/** 'Air filter had not been changed in years': it is old. */
const NEVER_DONE = new RegExp(`\\b(?:(?:has|have|had)(?:n[’']?t| not| never)|never)(?: (?:ever|yet|once))* been(?: (?:ever|yet|once))* ${NO_DEED}\\b`, 'gi');
/** What somebody still has in mind, if nothing else is said: 'gotta do the plugs', 'cabin filter later', 'waiting for the pads'. */
const PLANNED = new RegExp([
  // 'Remaining: X', 'still open - X'
  '^\\W*(?:still )?(?:to[ -]?do|to (?:change|replace|install|buy|get|order|fix)|open|pending|remaining|left(?: to do)?|what[’\']?s (?:still )?left|next|next up|later|missing|remember|reminders?|don[’\']?t forget|on (?:my|the) list|(?:wish|shopping|to[ -]?do) ?list|plans?|planned|maybe|ideas?|coming up|waiting)\\s*[:=–—-]+>?\\s*[a-z]',
  // 'X at 160,000' and 'X in October' if that is still to come
  COMING,
  // 'I’ll do the X', 'thinking about new X'
  '^\\W*(?:(?:and|but|then|also|so|i|we|now|just|probably|still|only|really|next|time|or)\\s+)*(?:(?:i|we)[’\']?ll|gave up on|wrong|will|going to|gonna|gotta|got to|have to|has to|want(?:s|ed)? to|wanna|(?:plan(?:s|ning)?|hop(?:e|ing)|ought|supposed|meant|forgot|like|would like|time|trying) (?:to|on)|might|maybe|perhaps|remember|reminder|don[’\']?t forget|forgot|waiting (?:on|for)|saving|thinking (?:about|of)|look(?:ing)? (?:into|for)|research(?:ing)?|shopping|find(?:ing)? an?|ask(?:ed|ing)? (?:about|for|them)|quotes? (?:for|on)|got a (?:quote|price)|prices? (?:for|on)|how much|appointment|booked|to[ -]?(?:do|change|replace|install|buy|get|order|fix)|taking it|tak(?:e|ing) (?:it|the car) (?:in|to)|let the shop)\\b',
  // 'Shop says X'
  '^\\W*(?:(?:and|but|the|my|our|a|local|tire|oil|parts|quick)\\s+)*(?:shop|dealer(?:ship)?|mechanic|garage|guys?|tech|dad|friend|neighbor|brother|they|he|she|advisor|store)\\s+(?:also |still |now )*(?:says?|said|thinks?|wants?|told|mentions?|mentioned|was out|is out)\\b',
  // 'X later', 'X on my list', 'X - no'
  '[a-z]{2}[^a-z]{1,4}(?:(?:is|are|still|then|hopefully|maybe|for|the|just|will be|has to be|have to be)\\s+)*(?:later(?: on)?|tomorrow|an?other (?:day|time)|some ?(?:other )?(?:day|time)|eventually|at some point|open|pending|remaining|outstanding|yet|still|(?:left )?to[ -]?(?:do|change|replace|install|buy|get|order|fix|go|come)|to be (?:done|changed|replaced|installed|fixed|ordered)|(?:will |would )?(?:have|has|had|need|needs) to wait|(?:scheduled|booked)(?: (?:for|on) [^.;]{2,20})?|at home|in (?:the|my) (?:garage|trunk|shed|basement|closet)|on (?:the|its|their) way|on (?:my|the|our) (?:to[ -]?do )?list|on (?:back)?order|out of stock|coming(?: up| next)?|up next|(?:when|once|until|if|as soon as) (?:(?:the|my|more|new) )?(?:i|we|it|they|there|he|she|parts?|money|weather)\\b[^.;]{2,40}|(?:this|on the|over the|next|by the|before the|after the) (?:weekend|trip|holidays?|winter|summer|vacation)|(?:in|by|before|after) (?:the )?(?:spring|summer|fall|autumn|winter|january|february|march|april|may|june|july|august|september|october|november|december)|in (?:a (?:few|couple(?: of)?)|\\d+|two|three|four|six) (?:days?|weeks?|months?|miles?)|for (?:later|now|another [a-z]+))\\W*$',
  '[a-z]{2}\\s*[:=–—>-]+\\s*(?:not yet|next|later)\\W*$',
  // 'X still original', 'old X still in there', 'left the X alone', 'X in the box'
  '\\b(?:still|is|are) (?:the |on the |has the |have the )?(?:original|old|stock) ?(?:ones?|[a-z]+)?\\W*$|\\b(?:old|original) (?:[a-z]+ ){1,4}(?:(?:is|are) )?still\\b|\\bleft (?:the |my |both |all |old |original )*(?:[a-z]+ ){1,4}(?:alone|as (?:is|it was|they were)|for (?:later|next|another|now))\\b|\\b(?:sitting|still|lying|waiting) in the (?:box|garage|trunk|shed|basement|closet)\\b|\\bjob for the (?:shop|dealer|mechanic)\\b|\\bgetting (?:old|worn|thin|low)\\b|\\bwon[’\']?t last\\b',
  // 'No X yet', 'no luck with the X'
  '^\\W*(?:(?:and|but|still)\\s+)*no (?:(?:new (?!noise|leak|code|damage)|luck|time|money|more time)[a-z]*|(?:[a-z]+ ){1,4}(?:in stock|left|available|anywhere)\\b)',
  // 'In July: X'
  '^\\W*in (?:january|february|march|april|may|june|july|august|september|october|november|december)\\s*[:–—-]',
].join('|'), 'i');
/** 'Rotate tires: no' */
const SAYS_NO = /[a-z]{2}\s*[:=–—>-]+\s*(?:no|nope|n\/?a)\W*$/i;
/** It can also be about something else: 'Labor not included'. */
const NOT = says('offered', 'could not', 'couldn t', 'did not', 'didn t', 'not included');
const NEVER = says(
  'n a', 'not applicable', 'not possible', 'isn t possible', 'wasn t possible', 'impossible', 'did not need', 'didn t need', 'does not need', 'doesn t need', 'do not need', 'don t need', 'not tested', 'not checked', 'not inspected', 'not needed', 'not necessary', 'not required', 'not fitted', 'not equipped', 'not installed', 'not present', 'not accessible', 'not visible', 'not measured', 'not seen', 'not available', 'not purchased', 'elsewhere', 'unable to', 'void', 'voided', 'none', 'does not apply', 'no charge for',
);
const WISH = says(
  'recommend', 'recommends', 'recommended', 'recommending', 'recommendation', 'recommendations', 'rec', 'further work', 'additional work', 'be necessary', 'suggest', 'suggests', 'suggested', 'suggestion', 'advise', 'advised', 'advises', 'should', 'must', 'need', 'needs', 'needed', 'needing', 'will need', 'due', 'overdue', 'soon', 'next', 'plan on', 'consider', 'monitor', 'watch', 'keep an eye', 'future', 'upcoming', 'schedule', 'come back', 'bring it back', 'bring back',
  'return for', 'return to us', 'return to our', 'return to shop', 'return to the shop', 'return to dealer', 'return to the dealer', 'return to your dealer', 'return to have', 'return to re', 'let s talk', 'may require', 'requires', 'require', 'required', 'quoted', 'quote', 'approaching', 'again at', 'again in', 'again after', 'close to', 'nearing', 'within', 'before winter', 'by fall', 'by spring', 'by winter', 'by summer', 'in spring', 'in the spring', 'in fall', 'in the fall', 'when ready', 'can wait', 'at your earliest', 'as soon as', 'time for', 'good idea', 'would like to see', 'est', 'estimated', 'to be done', 'to do', 'expires', 'recheck', 'could use', 'getting', 'about to', 'would be', 'we d be', 'we d need', 'would cost', 'would run',
  'replace by', 'replace at', 'replace before', 'change at', 'change by', 're torque', 'retighten', 'retightened', 'retorque', 'retorqued', 're torqued', 'about time', 'runs out', 'run out', 'have your',
);
const DONE = says(
  'replaced', 'rplcd', 'repl d', 'r r d', 'installed', 'instld', 'removed', 'repaired', 'bypassed', 'reconnected', 'connected', 'resealed', 'painted', 'poured', 'stored', 'towed', 'welded', 'tightened', 'adjusted', 'cleaned', 'lubricated', 'lubed', 'greased', 'programmed', 'reprogrammed', 'reflashed', 'calibrated', 'recalibrated', 'secured', 'straightened', 'refinished',
  'repainted', 'blended', 'swapped', 'plugged', 'patched', 'rebuilt', 'machined', 'resurfaced', 'turned', 'washed', 'vacuumed', 'detailed', 'shampooed', 'polished', 'waxed', 'recharged', 'evacuated', 'bled', 'flushed', 'drained', 'refilled', 'filled', 'topped', 'set to', 'set them to', 'set it to', 'set both to', 'set all', 'were set', 'all set', 'rotated', 'balanced', 'aligned', 'mounted', 'remounted',
  'performed', 'completed', 'updated', 'fixed', 'aimed', 'freed', 'soldered', 'spliced', 'taped', 'reattached', 'attached', 'fitted', 'refitted', 'jump started', 'jumped', 'serviced', 'changed', 'exchanged', 'renewed', 'corrected', 'torqued', 'inflated', 'added', 'put in', 'put on', 'put new', 'put a new', 'aired up', 'aired them up', 'took off',
  'transferred', 'cleared', 'treated', 'sprayed', 'applied', 'coated', 'inserted', 'done', 'winched', 'unlocked', 'reset', 'duplicated', 'cut and programmed', 'swept', 'relearned', 'mounted and balanced', 'winterized', 'summerized', 'undercoated', 'rustproofed', 'trimmed', 'glued', 'bolted', 'reinstalled',
);
const LOOKED = says(
  'diagnosed', 'tested', 'scanned', 'inspected', 'checked', 'ckd', 'chkd', 'measured', 'verified', 'load tested', 'pressure tested', 'road tested', 'test drove', 'confirmed', 'found', 'looked at', 'traced', 'examined', 'evaluated', 'smoke tested',
);
const BAD = says(
  'worn', 'worn out', 'bald', 'wearing', 'dirty', 'cracked', 'cracks', 'cracking', 'crack', 'leak', 'leaks', 'leaking', 'leaked', 'seep', 'seeps', 'seeping', 'seepage', 'sweats', 'sweating', 'thin', 'low', 'weak', 'contaminated', 'corroded', 'corrosion', 'noisy', 'noise', 'loose', 'torn', 'split', 'bulge', 'bulging', 'hole', 'holes', 'cupped', 'cupping', 'feathered', 'uneven', 'dry rot', 'dry rotted',
  'rotted', 'rust', 'rusted', 'rusty', 'bent', 'broken', 'missing', 'failed', 'failing', 'fail', 'fails', 'inoperative', 'inop', 'burned out', 'burnt out', 'is out', 'are out', 'not working', 'does not work', 'streaking', 'streaks', 'chattering', 'bad', 'poor', 'marginal', 'critical', 'squeal', 'squeals', 'squeaks', 'grinding', 'vibration', 'pulsation', 'years old', 'aged', 'damaged', 'faulty', 'defective', 'obstructed', 'clogged', 'swollen', 'frayed', 'glazed', 'moisture', 'a little play', 'some play',
  'play in', 'excessive', 'past due', 'attention', 'wet', 'damp', 'drips', 'dripping', 'end of life', 'out of spec', 'below spec', 'at minimum', 'below minimum', 'at limit',
  'fouled', 'warped', 'pitted', 'pitting', 'seized', 'stuck', 'sticking', 'scored', 'brittle', 'stripped', 'pinched', 'shorted', 'slipping', 'separating', 'rubbing', 'overheating',
  'dead', 'light out', 'lights out', 'lamp out', 'bulb out', 'beam out', 'headlight out', 'headlamp out', 'taillight out', 'not cold', 'not cooling', 'blows warm', 'blowing warm',
);
/** Three millimeters of a pad or 4/32 inch of a tire are little. */
const LITTLE = /(?<![\d./])[1-4](?:\.\d)? ?mm\b|(?<![\d./])[2-4] ?\/ ?32/i;
const FINE = says(
  'look new', 'looks new', 'looked new', 'is new', 'are new', 'still new', 'reused', 're used', 'ok', 'okay', 'good', 'pass', 'passed', 'passes', 'fine', 'fair', 'normal', 'clean', 'clear', 'no leak', 'no leaks', 'no visible leaks', 'no concerns', 'no concern', 'no issues', 'no issue', 'no problems', 'no problem', 'no codes', 'no play', 'no noise', 'no damage', 'not leaking', 'within spec', 'within specs', 'in spec', 'to spec', 'tight', 'like new', 'green', 'satisfactory', 'acceptable', 'sat', 'excellent', 'even wear', 'is gone', 'works', 'working', 'operational', 'no recalls', 'no open recalls',
);
/** Of a fluid that says something. Cars and tires are black as well. */
const DARK = /\b(?:dark|brown|black|burnt|discolored)\b/i;
const FLUID = /\b(?:fluid|fl|coolant|antifreeze|oil(?! filter))\b/i;
/** 'No visible leak' has a leak in it. */
const NO_TROUBLE = /\b(?:no|not|without|zero)\s(?:\w+\s){0,2}(?:leak|play|noise|damage|crack|code|concern|issue|problem|fault|dropout|metal|recall|misfire|vibration|corrosion|wear)/i;
/** 'NOISE IS GONE' */
const GONE = /\b(?:noise|leak|vibration|rattle|problem|concern|issue|squeal|smell|pull)s?\s(?:(?:is|are|was|were|has been)\s)?(?:now\s)?(?:gone|fixed|solved|resolved|corrected|eliminated)\b/i;
/** What was worn before the work isn't any more. */
const BEFORE = /\b(?:was|were)\s(?:\w+\s)?(?:worn|bald|dirty|dark|black|brown|cracked|leaking|low|bad|weak|loose|broken|burnt|seized|stuck|dry|torn|corroded|contaminated|empty|dead)\b/i;
/** Only a mark on a check list means that it can't be opened. Whoever sealed a leak has repaired it. */
const SEALED = /(?<![a-z])(?:is |are )?sealed\W*$/i;

/** 'Low beam - CHECKED' and 'Oil life monitor - RESET': before the dash stands only the name. 'Alignment recommended - replaced alternator' says two things. */
const POINT = /^\W*[A-Za-z][^\t:.]{2,45}?\s?-\s?(?=(?:che ?cked|completed?|tested|filled|replaced|installed|reset|declined|not (?:applicable|needed|replaced|available|equipped)|ok|good|added|adjusted|cleaned|lubricated|inflated)(?:\W*$|\s*[,.;:(\t-]|\s+(?:ok|okay|good|bad|to|at|on|by|with|per|and|today|as)\b|\s+(?:both|all|front|rear|left|right)(?:\W*$|\s*[,.;:(\t-])))/i;
/** 'Needs to be replaced', 'must be cleaned', 'have them checked' and 'we recommend that it be replaced' tell what is missing, and 'a note will be written' tells nothing. 'Had to be replaced' was done. */
const ASKED = '(?:(?:must|should|needs?|ha(?:ve|s) to|ought to|due to)(?= )(?: (?:to|be|get|also|both|all|soon))*|(?<=(?:^\\W*|[.,;] |\\b(?:please|to|should|must|then|and) ))h?ave (?:it|them|both|these|those|your [a-z]+|the [a-z]+))';
const OPEN = new RegExp(`(?<!\\b(?:had|needed|was|were) )\\b(?:(?<asked>${ASKED})|(?:will|can|may|might|could|would|shall|cannot|to)(?: not| also)? be(?: \\w+)?|(?<=(?:recommend|suggest|advis|request)\\w* [^.;]{2,60})be) (?<deed>[a-z-]+ed|done|set|reset|rebuilt)\\b`, 'gi');
/** It is only the value that it was set to. */
const BY_MAKER = /\b(?:factory|manufacturers?|makers?|oem|mfg|mfr)(?:[’']?s)?[ -](?:recommended|suggested|required)\b/gi;

/** In 'low beam bulb' and 'low profile tire', nothing is low. */
const LOW = /\blow[ -](?=(?:beams?|profile|mileage|ash|dust|metallic|viscosity|maintenance|(?:pressure|side) (?:hose|line|switch|port|pump|pipe|valve))\b)/gi;
/** The name of a fault isn't what somebody has found: 'P0128 (coolant temperature too low)' */
const FAULT = /\b([PBCU]\d{4})\b[ -]*\([^)]*\)/g;

export const DID = '(?:replaced|changed|installed|rotated|done|did(?! ?n[o’\']t)|repaired|flushed|serviced|fixed|put|swapped|filled|added|topped|aligned|balanced|performed)';
const JOINED = '(?:(?:on|in|at|around|about|of|by|the|early|late|back|again)\\s)*';
const DID_THEN = `(?:${DID}|rebuilt|re-?surfaced|overhauled|redone|cleaned|(?:re-?)?sealed|welded|patched|painted|refinished|tested|checked|inspected|charged|bled|lubed|greased|towed|updated|re-?programmed)`;
/** 'Tires were rotated last month at another shop', 'battery replaced by owner' */
const EARLIER = new RegExp([
  // 'Battery replaced by us on 12/02/2025', but not 'Replaced battery bought in 2024' and 'Repaired damage from accident on 12/02/2025'
  `^(?:(?!\\b${DID_THEN}\\b)[^${PAST}])*\\b${DID_THEN}\\b(?:[\\s,(]+(?!(?:${DID_THEN}|from|bought|purchased|made|built|manufactured|dated|sold|released|registered|issued|accident|collision|loss|incident|hail|storm|theft|bulletin|recall|due|code|model)\\b)[^\\s,(${PAST}]+){0,6}[\\s,(]*${PAST}`,
  // 'On 12/02/2025 we replaced the battery'
  `^[^\\w${PAST}]*${JOINED}${PAST}+(?:[^\\w${PAST}]+${PAST}+)*[^\\w${PAST}]*(?:[^\\s.;,${PAST}]+\\s){0,6}?${DID_THEN}\\b`,
  `\\blast (?:[a-z]+ ){0,2}?${DID}\\b`, '\\b(?:last|previous|prior) (?:[a-z]+ ){1,3}?(?:changes?|flush|rotation|replacement|inspection|alignment|repairs?)\\b',
  `\\b(?:was|were|been)\\b[^.;,]{0,40}\\b${DID}\\b[^.;,]{0,40}\\bin (?:the |early |late |mid-? ?)*(?:spring|summer|fall|autumn|winter|january|february|march|april|may|june|july|august|september|october|november|december)\\b(?! \\d{1,2}\\b)`,
  '\\b(?:last|previous|prior|past) (?:week|month|year|spring|summer|fall|winter|time|visit|service|owner|shop|garage|dealer(?:ship)?|mechanic)\\b', '\\b(?:days?|weeks?|months?|mos?|years?|yrs?|miles?|mi|k) ago\\b',
  '\\b(?:an)?other (?:shop|garage|dealer(?:ship)?|mechanic|place|facility|store)\\b', '\\bsomewhere else\\b', '\\b(?:recently|previously)\\b', `\\b(?:was|were|has been|have been|had been) already ${DID}`,
  // 'Repaired on work order #4410' tells of another visit.
  `\\b${DID}\\b[^.;]{0,60}\\bon (?:the |our |your |their |a )?(?:(?:work|repair) ?order|order|invoice|ticket|[rw]\\.? ?o\\b\\.?)(?: (?:no|number|num)\\b\\.?)?\\W{0,3}\\d`,
  `\\b${DID} by (?:the |previous )?(?:customer|cust|owner|guest|client)\\b`, `\\b(?:customer|cust|owner|guest|client)\\.? (?:has|had) (?:already )?(?:[a-z]+ ){1,5}${DID}\\b`, `\\b(?:customer|cust|owner|guest|client)\\.? (?:(?:has|had|already|just|also) )*${DID}\\b`,
].join('|'), 'i');
/** Nobody can have built it in yet: 'Ordered front pads'. 'Ordered by' and 'Qty ordered' are on forms. */
const ORDERED = /\b(?:order(?:ed|ing)|(?:will|to|must) order)\s+(?!(?:by|on|date|shipped|qty|quantity|at|from|in|and|for|to|no|number|online)\b)[a-z]|\b(?:parts?|pads?|rotors?|tires?|filters?|battery|wipers?|bulbs?|belts?|pump|sensors?|it|them|one|both) (?:(?:was|were|is|are|has been|have been|had to be|will be) )?ordered\b(?! (?:by|from|and|then)\b)/i;
/** 'Did a wheel alignment' */
const DID_IT = /^\W*(?:(?:we|i|tech|also|then|and)\s+)*did (?!not\b|n[’']?t\b|you\b|they\b|he\b|she\b|it\b|customer\b)[a-z]/i;

/** More of what mechanics do. It only counts at the beginning, because in the name of a thing such words tell what it is like: 'Drilled rotors'. */
const BEGINS = new RegExp(`^\\W*(?:(?:we|i|tech|also|then|and)\\s+)*(?:${[
  '(?:drilled|hammered|dried|pressed|punched|cut|sanded|bent|pried|blew|rolled) (?:out|off|down|in|back|open|apart)', 'drilled and tapped', 'tapped', 'freed', 'hooked up', 'wired (?:in|up)', 'zip[ -]?tied', 'heli-?coiled', 'stopped(?= (?:[a-z]+ ){0,3}(?:leak|noise|rattle|squeal|squeak|drip|vibration)s?\\b)',
  're-?(?:pinned|crimped|clamped|wrapped|wired|secured|positioned|aligned|routed|glued|seated|hung|keyed|tapped|taped|packed|stored)', 'un(?:clogged|stuck|seized|jammed)',
  'honed|shimmed|burped|purged|crimped|wrapped|clamped|capped|s[iy]phoned|thawed|buffed|sanded|degreased|descaled|fabricated|lowered|popped|synchronized|synced|paired|initiali[sz]ed|zeroed|retrieved|extracted|overhauled|upgraded|resolved|eliminated|cured|silenced|quieted|trued|deodori[sz]ed',
].join('|')})\\s+(?!(?:by|at|for|to|as|per|from|switch|valve|relay|wheel)\\b)[a-z\\d]`, 'i');

/** 'Per records, spark plugs were replaced': somebody else wrote it down, about another time. 'Changed oil per sticker' was done. */
const FROM_RECORDS = new RegExp([
  '\\b(?:records?|history|car ?fax|auto ?check|paperwork|stickers?|log ?book|previous invoice)\\s(?:shows?|says?|indicates?|states?|confirms?|reflects?)\\b',
  `^(?!\\W*(?:(?:we|i|then|and|also)\\s)?${DID}\\b).*\\b(?:per|according to) (?:[a-z’']+ ){0,3}?(?:records|history|car ?fax|paperwork|stickers?|customer|owner)\\b`,
].join('|'), 'i');

/** What a bought thing can be like. */
const LIKE = new RegExp(`^(?:pre-?(?!ss)[a-z]+|(?:semi-?|un|cross-?)?(?:load|paint|heat|thread|drill)|re(?:manufactur|condition|furbish|tread|inforc|vis|design|commend|quir)|(?:powder-?)?coat|${[
  'slott|vent(?:ilat)?|tint|braid|shield|insulat|studd|ribb|groov|mou?ld|extend|assort|limit|lead|flang|serrat|plat|galvaniz|anodiz|chrom|polish|machin|forg|pressuriz|concentrat|certifi|approv|combin|integrat|gear|padd|perforat|lin|bond|rivet|fus|color',
  'corrugat|curv|angl|splin|key|weight|hood|prim|textur|direct|flut|bead|magnetiz|wir|cord|improv|taper|notch|harden|laminat|pleat|illuminat|flar|bevel|hing|frost|aluminiz|port|bush',
].join('|')})ed$`, 'i');
/** 'Shimmed starter': whatever it means, it was done to something, and nobody has bought it. */
export function isDoneTo(text: string): boolean {
  if (BEGINS.test(text)) return true;
  const word = /^\W*([a-z]+(?:-[a-z]+)?)\s+[a-z]{2}/i.exec(text)?.[1];
  return word !== undefined && /[a-z]{2}[^e]ed$/i.test(word) && !LIKE.test(word) && !/^\W*sealed (?:beam|bearing|unit|lead|connector|battery)/i.test(text);
}

const RULES: readonly [Mood, RegExp][] = [['said', SAID], ['terms', TERMS], ['not', UNDONE], ['not', LATER], ['not', NOT], ['never', NEVER], ['wish', WISH], ['done', DONE], ['looked', LOOKED], ['bad', BAD], ['fine', FINE]];

/** The computer of a car stores codes, a shop stores tires. */
const STORED = /(\b(?:codes?|dtcs?|[PBCU]\d{4})\b[^.;]{0,30}?)\bstored\b/gi;

/** 'Could not duplicate the noise' and 'did not find any leaks' say that nothing is wrong. Without the key for the wheels, something is. */
const UNHEARD = /\b(?:could|did|can|does)(?: ?not|n['’ ]?t) (?:duplicate|reproduce|replicate|recreate|verify|confirm|hear|see|notice|feel|detect|observe|(?:find|locate)(?!\s(?:\w+\s){0,3}(?:keys?|locks?|parts?|tools?)\b))(?![a-z])/gi;
/** Where the customer is while somebody works on the car, and how they pay. 'Will wait until spring' is about the car. */
const MEANWHILE = /\b(?:customer|cust|owner|guest|client|driver)\b\.? will (?:be )?(?![^.;]*\b(?:(?:him|her|it)?self|themselves|later|next|parts?)\b)(?:wait(?:ing)?(?=\W*$|\s*[.,;]|\s(?:here|in|at|inside)\b)|(?:pick|drop|pay|sign|leave (?:the |his |her |their )?(?:keys?|car|vehicle|truck)|back (?:at|by|around)|here|return (?:at|by|around|before) (?:\d|noon|lunch|closing))\b[^.,;]*)/gi;
/** 'Come back soon' is what shops say to everybody. With a day or a thing in it, it means something. */
const GREETING = /^(?:\W*\b(?:we|and|please|hope|hoping|to|look(?:ing)? forward|see(?:ing)?|you|come|back|again|us|soon|real|very|any ?time|all|have|a|nice|great|good|day|drive|safe(?:ly)?)\b)+\W*$/i;
export const isGreeting = (sentence: string): boolean => GREETING.test(sentence) && /\b(?:see(?:ing)? you|come (?:back|again|see))\b/i.test(sentence) && /\b(?:soon|hop(?:e|ing)|please|forward|any ?time)\b/i.test(sentence);

/** Loaners, payments and papers. */
const OFFICE = says('loaner', 'loan car', 'rental', 'shuttle', 'ride', 'valet', 'survey', 'warranty', 'roadside', 'plan', 'contract', 'membership', 'club', 'card', 'paid', 'payment', 'balance', 'receipt', 'coupon', 'discount', 'tax', 'prices', 'old parts', 'signature', 'deposit', 'insurance', 'tip', 'wash', 'financing', 'credit', 'appointment');
const WORK = says('services', 'repair', 'repairs', 'work', 'items');
/** 'Loaner declined' and 'balance not yet paid' say nothing about what was done to the car. */
export const isOffice = (sentence: string): boolean => OFFICE.test(shapeOf(sentence)) && !WORK.test(shapeOf(sentence));

/** Whether it says that something wasn't done: in so many words, or only that somebody will see to it another time. */
export function refusalIn(sentence: string): 'no' | 'later' | undefined {
  if (isOffice(sentence) || /\b(?:arrived|received|came in)\b/i.test(sentence)) return undefined;
  const shape = shapeOf(sentence.replace(UNHEARD, 'found no').replace(MEANWHILE, ' '));
  return UNDONE.test(shape) ? 'no' : LATER.test(shape) ? 'later' : undefined;
}

/** 'Installed used tire at customer’s request' was done. Without a deed, it is only what somebody has asked for. */
const ON_REQUEST = /\b(?:at|per|by|upon|on|with)\s+(?:the\s+)?(?:customer|cust|owner|guest|client)(?:['’]?s)?\.?(?:\s+(?:request|approval|authorization|permission|consent|okay|ok)\b|(?=\s*[.,;]?\s*$))/gi;

/** 'Find a good price on struts' doesn't call them good. */
const BARGAIN = /\b(?:good|great|better|best) (?=(?:price|deal)s?\b)/gi;

/** 'We also offer' is advertising, and 'we also replaced' isn't. */
const ALSO = /\bwe also (?=[a-z]+ed\b|(?:put|set|found|saw|did|took|recommend|suggest|advise|need)\b)/gi;

/** Everything a sentence sounds like. Small print sounds like many things. */
export function moodsOf(words: string): Set<Mood> {
  if (isGreeting(words)) return new Set(['terms']);
  const own = words.replace(ON_REQUEST, ' ');
  const sentence = own !== words && DONE.test(shapeOf(own)) ? own : words;
  let isAsked = false;
  const isUnheard = sentence.search(UNHEARD) >= 0;
  const told = (SAID.test(shapeOf(sentence)) ? sentence : sentence.replace(POINT, '')).replace(UNHEARD, 'found no').replace(NEVER_DONE, 'is worn').replace(MEANWHILE, ' ').replace(ALSO, 'we ').replace(BARGAIN, '').replace(BY_MAKER, ' ').replace(FAULT, '$1').replace(LOW, '').replace(STORED, '$1found');
  const text = told.replace(OPEN, (words, ...found) => {
    const { asked, deed } = found.at(-1) as { asked?: string; deed: string };
    if (!DONE.test(shapeOf(deed)) && !LOOKED.test(shapeOf(deed))) return words;
    isAsked ||= asked !== undefined;
    return ' ';
  });
  const shape = shapeOf(text);
  const moods = new Set(RULES.filter(([, rule]) => rule.test(shape)).map(([mood]) => mood));
  if (isAsked) moods.add('wish');
  if (TIP.test(text) || SIGNED.test(text) || WE_WILL.test(text)) moods.add('terms');
  if (COMPLETE.test(text) || DID_IT.test(text) || BEGINS.test(text)) moods.add('done');
  if (EARLIER.test(text)) moods.add('before');
  if (FROM_RECORDS.test(text)) moods.add('said');
  if (ORDERED.test(text) || NEGATED.test(text)) moods.add('not');
  if (FULL.test(text)) moods.add('fine');
  if (SEALED.test(text)) moods.add('never');
  if (LITTLE.test(text)) moods.add('bad');
  // 'No maintenance due today'
  if (moods.has('wish') && /^\W*no\s(?:\w+\s){1,4}(?:due|needed|required|recommended)\b/i.test(text)) return new Set(['fine']);
  if (DARK.test(text) && FLUID.test(text)) moods.add('bad');
  if (NO_TROUBLE.test(text) || GONE.test(text) || isUnheard) {
    moods.delete('bad');
    moods.add('fine');
  }
  if (moods.has('bad') && BEFORE.test(text) && !moods.has('wish')) return new Set([...moods].filter((mood) => mood !== 'bad'));
  if (/^\W*(?:if\b|(?:(?:limited|parts|labor|our|shop|nationwide)[ ,&/]*(?:and )?)*warranty\W{0,3}\d)/i.test(text)) moods.add('terms');
  if (moods.size === 0 && SAYS_NO.test(told)) moods.add('never');
  if (moods.size === 0 && (PLANNED.test(told) || /[a-z]{2}\)?\s?\?\W*$/.test(told))) moods.add('wish');
  return moods;
}

/** What counts if a sentence, or a part of it, sounds like several things. */
const ORDER: readonly Mood[] = ['said', 'terms', 'not', 'never', 'before', 'done', 'wish', 'bad', 'looked', 'fine'];
export const strongest = (moods: ReadonlySet<Mood>): Mood => ORDER.find((mood) => moods.has(mood)) ?? 'plain';

/** Where something begins that only comes along with the work before it. */
const LINK = /[,;(]\s*|\s[-–—+]\s|\s+(?=(?:incl(?:udes|uded|uding)?|with|plus|per|under|by|for(?! (?:disposal|recycling|scrap))|as|at|on|through|via|from|covered|billed|free|no)(?![a-z])|w\/)/gi;
const COMES_ALONG = /^[\s,;(–—-]*(?:(?:incl(?:udes|uded|uding)?|with|plus|free|no)(?![a-z])|w\/|\+)|\b(?:incl(?:\.|uded)?|exempt|waived|none)\W*$|^[\s,;(–—-]*(?:\d[\d,]* ?-?(?:k|miles?|mi|months?|mos?|years?|yrs?)\b[\s/,&]*|(?:and|limited|life ?time|parts?|labor|nationwide)\b[\s/&]*)+warr(?:anty)?\b|^[\s,;(–—-]*insurance claim\W*$/i;
const PAID_BY = /^[\s,;(–—-]*(?:per|under|by|covered|billed|paid by)(?![a-z])/i;
/** 'Replace alternator, core returned' and 'Oil change - coupon used', but not 'Tires, recycling fee charged' */
const IS_DONE = /^[\s,;(–—-]*(?:\$?\d[\d.]*%? )?(?:[a-z’']+ ){1,3}[a-z]+(?:ed|en)\W*$/i;
const CHARGED = /\b(?:charged|collected|received|issued|assessed|added|owed)\W*$/i;
/** Things of a car that sound like something else: a heater core isn't what the store pays for the old battery. */
export const SOUNDS_LIKE = /\b(?:heater|evap(?:orator)?|radiator|condenser|(?:inter)?cooler|a\/?c) cores?\b|\bcore (?:support|plug)s?\b|\b(?:paint|rust|skid plate|underbody|fabric|leather|surface) protection\b|\bprotection film\b/gi;
/** Where a part of the text could end that has nothing of what `isElse` looks for. */
const endsIn = (text: string, isElse: (part: string) => boolean): number[] => [...text.matchAll(LINK)].map(({ index }) => index).filter((index) => index > 0 && !isElse(text.slice(0, index)));

/** 'Battery 94R' of 'Battery 94R incl. recycling fee' */
export function aheadOf(text: string, isElse: (part: string) => boolean): string | undefined {
  const end = endsIn(text, isElse).find((index) => COMES_ALONG.test(text.slice(index)) && /[a-z]{3}/i.test(text.slice(0, index)));
  return end === undefined ? undefined : text.slice(0, end);
}

/** Beside a deed, these don't tell what it was done to. */
const NOTHING = /^(?:|[a-z]|parts?|items?|services?|work|repairs?|jobs?|it|them|all|both|above|following|same|new|old|the|an|and|or|we|was|were|is|are|been|has|have|had|customer|cust|owner|vehicle|car|truck|unit|today)$/i;

/** Where one half of a sentence ends and the other begins. */
const HALVES = /[.,;:]\s+|\s[-–—+]\s|\s(?:and|&)\s/i;
const MONEY = /\b(?:balance|amount|account|funds?|points|totals?|credit(?:ed)?|payments?|refund|cash|check|cheque|card|charge[ds]?|fees?|applied)\b/i;

/**
 * Whether a text names work, and what `isElse` finds in it only comes along: 'Tires incl. mounting and disposal', 'Fuel pump
 * replaced under warranty', 'Estimate approved, replaced alternator'. 'Tires - disposal fee' is about the fee.
 */
export function isWorkBeside(text: string, isElse: (part: string) => boolean): boolean {
  const isNamed = (words: string) => namesPart(words) || mentionsIn(words).length > 0;
  const isWork = (words: string) => strongest(moodsOf(words)) === 'done' && (isNamed(words) || words.split(/[^A-Za-z]+/).some((word) => !NOTHING.test(word) && !DONE.test(shapeOf(word))));
  if (text.split(HALVES).some((half) => !isElse(half) && !MONEY.test(half) && isWork(half))) return true;
  const isRemark = (words: string) => COMES_ALONG.test(words) || PAID_BY.test(words) || (IS_DONE.test(words) && !CHARGED.test(words));
  // 'Estimate approved - replace alternator'
  const own = withoutTalk(text, (part) => isElse(part) && isRemark(part));
  if (own !== text && !isElse(own) && isNamed(own) && mentionsIn(own).every(({ how }) => how !== 'named')) return true;
  const ends = endsIn(text, isElse);
  if (ends.length === 0) return false;
  const work = text.slice(0, ends.at(-1));
  return strongest(moodsOf(work)) === 'done' ? isWork(work) : ends.some((end) => isRemark(text.slice(end)) && isNamed(text.slice(0, end)));
}

/** 'Replaced alternator' of 'Estimate approved, replaced alternator' */
export function withoutTalk(text: string, isTalk: (part: string) => boolean): string {
  let rest = text;
  for (let end = HALVES.exec(rest); end && isTalk(rest.slice(0, end.index)); end = HALVES.exec(rest)) rest = rest.slice(end.index + end[0].length);
  return rest;
}
