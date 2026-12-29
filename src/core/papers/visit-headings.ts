import { namesPart } from './job-words.ts';
import { says, saysOnly, shapeOf } from './visit-lines.ts';
import { isGreeting, isOffice, moodsOf } from './visit-moods.ts';

/** What the headings of a paper say about everything that stands below them. */
export type Zone = 'work' | 'parts' | 'advice' | 'checks' | 'said' | 'terms' | 'money'
  /** It is a bare name in what somebody wrote down for themselves. */
  | 'note'
  /** Nobody could read the heading, or it stands below a sum that doesn't add up. */
  | 'unclear';

const RULES: readonly [Zone, readonly RegExp[]][] = [
  ['advice', [
    says(
      'recommendations', 'recommendation', 'recommended', 'recommended services', 'recommend', 'suggestions', 'suggested', 'suggest', 'suggests', 'future', 'upcoming', 'needs attention', 'attention needed', 'attention', 'we suggest', 'we recommend', 'declined', 'deferred', 'not done', 'said no', 'no thanks', 'next visit', 'next time', 'not today', 'not yet', 'can wait', 'could wait', 'next service', 'due soon', 'coming up', 'also bought', 'see you again',
      'decline jobs', 'decline services', 'decline work', 'decline repairs', 'decline items', 'needs work', 'please remember', 'please note', 'think about', 'for your safety', 'follow up', 'open items', 'to do', 'still needed', 'work needed', 'needed repairs', 'needs repair', 'maintenance due', 'services due', 'due now', 'overdue', 'keep an eye', 'watch list', 'when you come back', 'come back',
      'optional services', 'optional work', 'optional repairs', 'proposed', 'proposal', 'awaiting approval', 'waiting for approval', 'waiting on approval', 'needs approval', 'on hold', 'outstanding items', 'outstanding work', 'outstanding repairs', 'outstanding services', 'remaining work', 'remaining repairs', 'remaining items', 'unsold', 'unfinished',
      'not performed', 'not approved', 'not authorized', 'refused', 'services waived', 'waived services', 'postponed', 'back ordered', 'backordered', 'on order', 'wish list', 'when you are ready', 'when you re ready', 'customer to schedule', 'call to schedule', 'schedule soon', 'urgent', 'further work', 'further repairs', 'also needed', 'also needs',
      'vehicle needs', 'car needs', 'truck needs', 'not included in total', 'not included in the total', 'advisories', 'recommends', 'should be done', 'to be done', 'safety concerns', 'items of concern', 'service alerts', 'health alerts', 'no thank you',
    ),
    saysOnly(
      'quoted', 'quoted today', 'quoted work', 'quoted services', 'quoted repairs', 'we quoted', 'also quoted', 'offered', 'offered today', 'services offered', 'offered services', 'also offered', 'pending', 'pending work', 'pending repairs', 'pending services', 'pending items', 'pending approval', 'options',
      'red', 'yellow', 'amber', 'red items', 'yellow items', 'needs', 'watch', 'monitor', 'caution', 'later', 'high priority', 'priority', 'soon',
    ),
  ]],
  ['said', [says('customer concern', 'customer concerns', 'customer states', 'customer request', 'customer requests', 'customer comments', 'reason for visit', 'problem description', 'you told us', 'what you told us', 'service requested', 'services requested', 'work requested', 'requested'), saysOnly('concern', 'concerns', 'complaint', 'complaints', 'symptom', 'symptoms', 'problem', 'cause', 'ause', 'cuse', 'case', 'caue', 'caus', 'request', 'state', 'reason')]],
  ['checks', [
    says(
      'multi point', 'checklist', 'check list', 'what we checked', 'we checked', 'checked for you', 'courtesy check', 'courtesy inspection', 'vehicle health', 'health check', 'health report', 'safety items', 'emissions items', 'report card', 'tire pressures', 'tread depth', 'fluids checked', 'under the hood', 'under the car', 'under the vehicle', 'under hood', 'under vehicle', 'fluid levels',
      'brakes and tires', 'tires and brakes', 'points checked', 'we looked at', 'test results', 'inspection results', 'inspection report', 'vehicle inspection', 'inspected', 'life percentages', 'lights wipers', 'inside and', 'interior exterior', 'what we saw', 'what we found', 'findings',
    ), saysOnly('inspection', 'inspections', 'lights', 'fluids', 'tires', 'brakes', 'checks', 'results', 'interior', 'exterior', 'inside', 'outside', 'comments', 'notes', 'remarks', 'technician notes', 'tech notes'),
  ]],
  ['work', [
    says(
      'services performed', 'service performed', 'work performed', 'work done', 'done today', 'work completed', 'completed work', 'services completed', 'today s services', 'todays services', 'services today', 'what we did', 'what was done', 'what i did', 'services rendered', 'service rendered', 'labor performed', 'repairs performed', 'repairs made', 'description of work', 'description of service', 'description of services', 'description of repair', 'description of repairs',
      'service description', 'work description', 'job description', 'labor description', 'description of labor', 'in the car today', 'labor and services', 'operations performed',
    ), saysOnly('service includes', 'this service includes', 'package includes', 'correction', 'corrections', 'resolution', 'labor', 'labour', 'services', 'service', 'repairs', 'repair', 'work', 'job', 'jobs', 'completed', 'performed', 'today', 'operations', 'operation', 'we did', 'service items', 'maintenance'),
  ]],
  ['parts', [says('parts used', 'parts installed', 'parts list', 'parts and materials', 'parts description', 'part description', 'parts fitted'), saysOnly('parts', 'part', 'materials', 'products', 'merchandise', 'part number', 'part no', 'parts what', 'part what')]],
  ['money', [says('totals', 'summary of charges', 'payment summary', 'payment details', 'how you paid'), saysOnly('payment', 'payments', 'summary', 'charges')]],
  ['terms', [says('terms and conditions', 'disclaimer', 'warranty information', 'return policy', 'terms of'), saysOnly('authorization', 'terms', 'conditions', 'warranty', 'warranties', 'limited warranty', 'notice', 'important')]],
];

/** 'Failed state inspection for:' */
export const isFailure = (text: string): boolean => /^\W*(?:failed\b.*\b(?:for|because of|due to)|(?:reasons? for|cause of) (?:failure|rejection)|failed items|items failed)\W*$/i.test(text);

/** 'Customer states it rattles' and 'Reason for visit: pulls left' are what somebody said, and no headings for the work below them. */
const SPOKEN = /\b(?:states?\W+|(?:concerns?|requests?|requested|comments?|visit|description|us)\s*:\s*|requests?\s+(?=(?:an?|that|to|us)\s))(?!(?:and|or|the following|following|these|below|requests?|concerns?|comments?)\b)[a-z]/i;

const WORK = "we|the|your|all|other|additional|factory|manufacturer(?:['’]?s)?|maker(?:['’]?s)?|dealer|shop|tech(?:nician)?|services?|repairs?|work|maintenance|items?|jobs?|and|or|of|for|this|vehicle|car|visit|today|now";
const [WISHED, SETTLED] = ['recommend(?:ed|s|ations?)?|suggest(?:ed|s|ions?)?|needed|needs|required|overdue|due|proposed|advised|optional', 'performed|completed|done|accepted|approved'];
/** Any other word can be a 'not' that was misread, or tell that it is about something else: 'Recommended by a friend'. */
const madeOf = (...kinds: string[]): ((words: string) => boolean) => {
  const [all, last] = [new RegExp(`^\\W*(?:(?:${[WORK, ...kinds].join('|')})(?![a-z])\\W*)+$`, 'i'), new RegExp(`\\b(?:${kinds.at(-1)})\\b`, 'i')];
  return (words) => all.test(words) && last.test(words);
};
/** 'Recommended repairs' and nothing else. */
export const isWishList = madeOf(WISHED);
/** 'Recommended services performed today' */
const isSettled = madeOf(WISHED, SETTLED);

/** What a few words say if they are a heading. */
export function zoneOf(text: string, isEstimate: boolean): Zone | undefined {
  const words = text.replace(/[-=_*]{3,}.*$/, '').trim();
  if (words.length < 3 || words.split(/\s+/).length > 9) return undefined;
  if (isFailure(words)) return 'advice';
  const shape = shapeOf(words);
  // An offer in the middle of an invoice is about something else than what was done.
  if (!isEstimate && /^(?:estimate|quote|quotation|estlmate)(?![a-z])/.test(shape) && !/total/.test(shape)) return 'advice';
  const zone = RULES.find(([, rules]) => rules.some((rule) => rule.test(shape)))?.[0];
  if (zone === 'advice' && isSettled(words)) return 'work';
  // 'Loaner declined' and 'Come back soon' stand on many bills, and nothing below them is only recommended.
  const isNone = zone === 'said' ? SPOKEN.test(words) : zone === 'advice' && (isGreeting(words) || isOffice(words));
  return isNone ? undefined : zone;
}

/** It points to what stands below it. */
const POINTS = /\b(?:these|following|below|items|things|services|repairs|what)\b|:\s*$/i;

/** 'Your maker suggests these at your mileage. You said no thanks today.' */
export function opensAdvice(text: string): boolean {
  if (text.length > 110 || !POINTS.test(text) || namesPart(text) || /\d{3}/.test(text)) return false;
  const moods = moodsOf(text);
  return !moods.has('terms') && !moods.has('said') && (moods.has('not') || moods.has('wish')) && !/\b(?:all|above)\b/i.test(text);
}

/** Whether these words stand above something, and aren't the first half of 'We recommend replacing it'. */
export const isAbove = (text: string): boolean => !namesPart(text) && !/^(?!\W*what\b).*(?:recommend|suggest|advise)\W*$/i.test(text) && (zoneOf(text, true) !== undefined || opensAdvice(text));
