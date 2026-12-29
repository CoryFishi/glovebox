/** Cuts a line where something new begins, but not where one word at the end goes for all: 'left and right struts', 'engine and transmission mounts'. */

const CUT = /(?:,(?!\d)|[;\t])\s*|\s(?:and|&|\+|[-–—])\s/gi;
/** Behind another mark, nothing goes on. */
const isList = (mark: string): boolean => /^(?:,|\s(?:and|&|\+)\s)/i.test(mark);

/** Which one of several it is. Alone, such a word names nothing. */
const SIDE = [
  "front|frt|rear|left|lft|right|rgt|upper|lower|inner|outer|driver(?:['’]?s)?|passenger(?:['’]?s)?|side|high|low|upstream|downstream|[lr][fr]|fr|[lr]h|[flr]",
  '(?<!cylinder )head|tail|fog|cabin|interior|pollen|air|fuel|drive|timing|accessory',
].join('|');
const ENDS_IN_SIDE = new RegExp(`(?<![a-z\\d])(?:${SIDE})\\W*$`, 'i');
const IS_SIDE = new RegExp(`^(?:${SIDE})$`, 'i');
/** What was done, and words that don't tell to what. */
const FILLER = /^(?:|[a-z]{2,}ed|re(?:place|pair|build|set|new)|install|change|swap|fit|put|took|off|out|on|in|new|used|oem|the|both|all|two|four|\d+|of|for|with|sets?|pairs?|we|i|tech|then|also|and)$/i;
const DEED = /^\W*(?:(?:then|also)\s+)?(?:[a-z]{2,}ed|re(?:place|pair|build|set|new|fill|charge)|install|change|clean|adjust|check|inspect|align|balance|rotate|flush|test|top|put|set|did|perform|r ?[&/+] ?[ri])\b/i;

const isOnlySide = (words: string): boolean =>
  ENDS_IN_SIDE.test(words) && words.replace(/\bengine (?=air\b)/i, '').split(/[^a-z\d'’]+/i).every((word) => IS_SIDE.test(word) || FILLER.test(word));

const NEXT = '(?:\\s*,\\s*(?:(?:and|&)\\s+)?|\\s+(?:and|&|\\+)\\s+|\\s+)';
/** What ends in one of the `kinds` could be a thing of its own. With `others` and one of the `things` behind it, it is only which one. */
const sharing = (kinds: string, others: string, things: string) => ({ kind: new RegExp(`(?<![a-z])(?:${kinds})\\W*$`, 'i'), rest: new RegExp(`^${others}(?:${things})(?![a-z])`, 'i') });
const FLUIDS = 'engine|motor|transmission|trans|differential|diff|transfer|case|brake|power|steering|axle|gear';
const LIGHTS = 'brake|turn|signal|stop|marker|license|plate|dome|map|reverse|back ?up|parking|corner|light|lamp|beam|head ?lights?|tail ?lights?';
const SHARED = [
  sharing(FLUIDS, `(?:(?:front|rear|manual|automatic|auto|clutch|${FLUIDS})${NEXT})+`, '(?:fluid|oil|lube|lubricant)s?'),
  sharing('clutch', 'brake\\s+', 'fluids?'),
  sharing('engine', `(?:cabin|pollen)\\s+(?:(?:and|&|air|fuel|oil)\\s+)*`, 'filters?'),
  sharing('(?:cabin|pollen)(?: air)?, engine', `(?:(?:air|fuel|oil)${NEXT})+`, 'filters?'),
  sharing(LIGHTS, `(?:(?:${SIDE}|${LIGHTS})${NEXT})+`, '(?:bulb|light|lamp)s?'),
  // But 'alternator and drive belts' are an alternator and belts.
  sharing('alternator|generator', '(?:(?:power steering|p/s|a/?c|fan)\\s+(?:(?:and|&)\\s+)?){1,2}', 'belts'),
  // Of these, no job asks for more than the words of the paper.
  sharing(
    'engine|motor|transmission|trans|differential|diff|case|brake|clutch|steering|axle|radiator|heater|coolant|oil|battery|starter|alternator|doors?|windows?|trunk|hood|lift ?gate|tail ?gate|hatch|covers?|manifold|intake|exhaust|cam|crank|cam ?shaft|crank ?shaft|vacuum|a/?c|condenser|evaporator|compressor|shifter|parking|oxygen|knock|abs|speed|temperature|temp|pressure|turbo|seat|mirror|sun ?roof|bumper|fender',
    `(?:(?:${SIDE}|${FLUIDS}|radiator|heater|coolant|oil|doors?|windows?|trunk|hood|intake|exhaust|cam ?shaft|crank ?shaft|vacuum)${NEXT})*(?:(?!(?:and|with|for|new|(?!speed)[a-z]{2,}ed|re(?:place|pair|build|set)|install|change|clean|adjust|check|inspect|test)\\s)[a-z\\d/'’-]+\\s+){1,3}`,
    '(?:line|hose|cable|wire|mount|seal|gasket|switch|sensor|motor|handle|hinge|strut|spring|bushing|bearing|boot|latch|lock|pan|bracket|pipe|tube|pump|cap|actuator|regulator|solenoid|module|cooler|shield|panel|glass|relay|connector|harness)(?:e?s)?',
  ),
];

/** The words on both sides of a mark. */
const around = ({ index, input, 0: mark }: RegExpExecArray) => ({ before: input.slice(0, index), behind: input.slice(index + mark.length) });

function isShared(cut: RegExpExecArray): boolean {
  const { before, behind } = around(cut);
  return isList(cut[0]) && SHARED.some(({ kind, rest }) => {
    const [own, found] = [kind.exec(before)?.[0].trim().toLowerCase(), rest.exec(behind)?.[0].toLowerCase()];
    // 'Replaced transmission and transmission fluid'
    return own !== undefined && found !== undefined && !found.split(/[^a-z]+/).includes(own);
  });
}

/** 'Engine and transmission mounts' and 'radiator and heater hoses' are neither about an engine nor about a radiator. */
export const isPair = (text: string): boolean => [...text.matchAll(CUT)].some(isShared);

export function clausesIn(text: string): string[] {
  const goesOn = (cut: RegExpExecArray) => {
    const { before, behind } = around(cut);
    if (!isList(cut[0]) || !ENDS_IN_SIDE.test(before) || DEED.test(behind)) return false;
    // And 'struts left and right'
    return isOnlySide(before.split(CUT).at(-1)!) || (!cut[0].startsWith(',') && isOnlySide(behind.split(CUT)[0]!));
  };
  const cuts = [...text.matchAll(CUT)].filter((cut) => !goesOn(cut) && !isShared(cut));
  return [0, ...cuts.map(({ index, 0: mark }) => index + mark.length)].map((from, at) => text.slice(from, cuts[at]?.index));
}

/** 'Replaced front' */
export const namesNoThing = (clause: string): boolean => isOnlySide(clause) && /\b(?:replac|install|chang|swapp?)/i.test(clause);
