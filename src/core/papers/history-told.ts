import { withoutVin } from '../vin.ts';
import type { Bit } from './history-heads.ts';
import { workIn } from './table-work.ts';
import { sentenceOf } from './visit-text.ts';
import { alike, speller } from './visit-words.ts';

/** What the comments in a report about a used car say. */

/** Two lines like that, and a paper is such a report. */
export const OF_REPORT = /\b(?:carfax|autocheck|vehicle history report|vehicle serviced|vehicle offered for sale|motor vehicle dep\w*|(?:title|registration) (?:issued|or registration|event)|titled or registered|odometer reading reported|purchase reported|owner reported|(?:accident|damage) reported)\b/i;

/**
 * `serviced`: a shop did something, but nobody knows what. `harm`: accidents, damage and thefts. `rollback`: the mileage may be a lie.
 * `filed`: titles, owners and sales. `aside`: what the service tells everybody. `other`: nobody could say.
 */
export type Topic = 'work' | 'serviced' | 'harm' | 'recall' | 'rollback' | 'filed' | 'aside' | 'other';

export interface Item extends Bit {
  topic: Topic;
}

const BULLET = /^[\s•·*▪◦‣+–—.-]+(?=\S)/;
/** Pages from the web leave the names of their pictures behind. */
export const PICTURE = /\S+\.(?:svg|png|gif|jpe?g)\b/gi;
export const isPicture = (text: string): boolean => text.replace(PICTURE, '').trim() === '';
/** One letter is what is left of the picture beside it: 'X Vehicle serviced' */
const ICON = /^\S (?=(?:vehicle|accident|damage|title|registration|manufacturer|salvage|odometer)\b)/i;
/** '(Title #:12345)' */
const REFERENCE = /\((?:[^()]*#[^()]*|leased vehicle)\)/gi;

/** Below a theft stands whom to call. */
const PHONE = /^\W*(?:\d{3}\W{1,2})?\d{3}[-. ]\d{4}(?: ?(?:x|ext)\.? ?\d+)?\W*$/i;

/** The comments about one day. Many of them take more than one line. */
export function itemsIn(lines: readonly Bit[]): Item[] {
  const items: Bit[] = [];
  for (const line of lines) {
    const text = withoutVin(line.text).normalize('NFD').replace(/\p{M}/gu, '').replace(PICTURE, '').replace(REFERENCE, ' ').replace(/\b[QO0]il\b/g, 'Oil').replace(/(?<=[a-z]{2})\.(?= [a-z])/g, '').replace(/\s+/g, ' ').trim().replace(ICON, '');
    // Three letters are what is left of a logo.
    if (!/[a-z]{2}|\d/i.test(text) || /^[A-Z]{1,3}$/.test(text) || PHONE.test(text)) continue;
    const last = items.at(-1);
    if (last && goesOn(last.text, text)) Object.assign(last, { text: `${last.text}${last.text.endsWith('/') ? '' : ' '}${text}`, sure: Math.min(last.sure, line.sure) });
    else items.push({ text: text.replace(BULLET, ''), sure: line.sure });
  }
  return items.map(({ text, sure }) => {
    // A long text is cut off somewhere: '… STEERING WHEEL (V'
    const whole = text.replace(/ ?\(\w{0,3}$/, '');
    return { text: whole, sure, topic: topicOf(whole) };
  });
}

const IN_CAPITALS = /^[^a-z]+$/;
/** In capitals, 'Recall #7Q2 REPLACE WIPER' goes on with 'MOTOR', and 'REGISTRATION' with 'EVENT/RENEWAL'. */
const goesOn = (text: string, next: string): boolean =>
  !BULLET.test(next) && (/^[a-z(]/.test(next) || /(?:[,/&-]|\b(?:and|or|with|of|for|the|to|in|on|a|at|by|from|as|satisfaction))$/i.test(text)
    || (IN_CAPITALS.test(next) && (/#\w+[^a-z]*$/.test(text) || (IN_CAPITALS.test(text) && /^\S+$/.test(next)))));

const WORDS = `vehicle serviced title titled registration registered issued updated reported accident damage collision emissions emission inspection performed completed replace replaced repair repaired check checked change changed rotate rotated balance balanced
  mounted service maintenance recommended manufacturer recall retail safety odometer reading purchase offered listed auction inventory rollback potential mileage flushed cleaned drained aligned adjusted installed inspected tested passed failed available location severity`.split(/\s+/);
const spelling = speller();
for (const word of WORDS) spelling.learn(word);

/** Small letters, and one of them can have been misread: 'Titied or registered' */
const mended = (text: string): string => text.toLowerCase().replaceAll('’', "'").replace(/[a-z|!\d]{5,}/g, (word) => {
  const shape = alike(word);
  return spelling.exact(shape) ?? spelling.almost(shape) ?? word;
});

const ASIDE = /^[\W\d]*(?:click|call|learn|leam|locate|looks like|get (?:this|your)|avoid|there (?:is|are)|tell us|view|status|original window|(?:low|high) mileage|damage (?:severity|location)|have questions|manufacturer recommended|maintenance schedules?|please|or by|carf ?ax|auto ?check|accident (?:&|and) damage$|information$)\b|\btips$/;
/** What a picture of the damage is labeled with. */
const SCALE = /^\W*(?:(?:mi ?nor|moderate|s ?e ?vere|front|rear|left|right)\b\W*)+$/;
const TO_ALL = /\b(?:may|can|will|should|would|usually|you|your|you're|we|i|carfax|autocheck)\b/;
const IS_SO = /\b(?:is|are|has been|have been)\b/;
const ROLLBACK = /\broll ?back\b|\bnot actual mile|\bmileage inconsisten|\bodometer (?:discrepancy|problem|tamper)/;
const RECALL = /\brecall?s?\b|\bnhtsa\b|\b(?:satisfaction|service) (?:program|campaign)\b|\b(?:program|campaign) #/;
/** Sure to be about harm, even if somebody 'inspected' or 'repaired' it. */
const LOSS = /\b(?:total(?:ed)?|insurance) loss\b|\bprior damage\b|\brepairs? found\b/;
const FILED = /\bexempt\b|\btitle[ds]?\b|\bregist(?:ration|ered)\b|\bliens?\b|\bowner (?:reported|change)|\b(?:new|first|second|third) owner\b|\bcolor noted\b|\bfor sale\b|\bsold\b|\bpurchase reported\b|\bretail price\b|\bmanufacturer's suggested\b/;
const DEED = /\b(?:replaced|repaired|fixed|checked|changed|exchanged|rotated|balanced|mounted|performed|completed|flushed|cleaned|reset|serviced|aligned|adjusted|installed|inspected|lubricated|greased|tested|(?:re)?programmed|updated|upgraded|(?:re)?charged|evacuated|resurfaced|machined|drained|(?:re)?filled|topped|bled|tightened|torqued|washed|waxed|polished|detailed|removed|patched|plugged|welded|calibrated|measured|overhauled|(?<=[a-z)] )rebuilt|(?:re)?painted|refinished|tinted|etched|treated|applied|diagnosed|scanned|sealed|secured|swapped|passed|failed)\b/;
const ONLY_SERVICED = /^\W*(?:(?:vehicle|car|truck) )?serviced\W*$/;
const HARM = /\b(?:accidents?|damaged?|collisions?|collided|impact(?:ed)?|air ?bags?|towed|stolen|theft|recovered|flood(?:ed)?|fire|hail|vandali\w+|struck|rollover|overturned|disabling|disabled|drivable)\b/;
const ALSO_FILED = /\b(?:auctions?|inventory|leas(?:e|ed|ing)|rental|fleet|salvaged?|junk\w*|scrap\w*|dismantled|rebuil\w+|reconstructed|manufactured|shipped|export\w*|import\w*|repossess\w*|certified|mechanical limits|correct\w*|odometer|mileage reported|plates?|purchased?|offered|listed|dealer vehicle|donated|abandoned|commercial|taxi|police|government|corporate|lemon|buyback|duplicate|to record)\b/;

function topicOf(text: string): Topic {
  const said = mended(text);
  const isLong = said.split(' ').length > 5;
  if (ASIDE.test(said) || SCALE.test(said) || (isLong && (TO_ALL.test(said) || (IS_SO.test(said) && !HARM.test(said))))) return 'aside';
  if (ROLLBACK.test(said)) return 'rollback';
  if (RECALL.test(said)) return DEED.test(said) ? 'work' : 'recall';
  if (LOSS.test(said)) return 'harm';
  if (FILED.test(said)) return 'filed';
  if (ONLY_SERVICED.test(said)) return 'serviced';
  if (DEED.test(said)) return 'work';
  if (HARM.test(said)) return 'harm';
  if (ALSO_FILED.test(said)) return 'filed';
  return workIn(text).jobs.length > 0 ? 'work' : 'other';
}

export interface Recall {
  /** The number that the manufacturer gave it, and the one of the agency. */
  numbers: string[];
  /** 'Recall 7Q2: replace wiper motor. NHTSA 26V000.' */
  text: string;
}

/** What has to be fixed. `null` if there is no number to ask a dealer about. */
export function recallIn(items: readonly Item[]): Recall | null {
  const texts = items.map(({ text }) => text);
  const [, number, words = ''] = texts.map((text) => /\brecall?\W*(?:(?:no|number)\b\W*)?#\W*([a-z\d-]+)\W*(.*)$/i.exec(text)).find(Boolean) ?? [];
  const campaign = /\bnhtsa\b\D{0,12}?(\d\d[a-z]-?\d{3})/i.exec(texts.join('\n'))?.[1];
  if (!number && !campaign) return null;
  // '2020-2022MY OUTBACK' only says which cars have it.
  const parts = words.replace(/(?<=\b(?:19|20)\d\d) ?MY\b/g, '').split(/, */);
  const what = sentenceOf(parts.filter((part) => parts.length === 1 || !/^(?:19|20)\d\d\b/.test(part)).join(', ')).replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase());
  // Most of them have 'Status: Remedy Available'.
  const status = texts.map((text) => /^\W*status\W+(.*)$/i.exec(text)?.[1]).find((text) => text && !/^remedy (?:is )?available/i.test(text));
  return {
    numbers: [number, campaign].flatMap((one) => one?.toUpperCase() ?? []),
    text: [`Recall${number ? ` ${number}` : ''}${what ? `: ${what}` : ''}`, ...(campaign ? [`NHTSA ${campaign}`] : []), ...(status ? [sentenceOf(status)] : [])].map((text) => text.replace(/\.*$/, '.')).join(' ').slice(0, 500),
  };
}
