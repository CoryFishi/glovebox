import type { JobId } from '../jobs.ts';

/** Names work that no job stands for, in as few of the words of the file as say it. */

/** Things of a car, where no job stands for them. */
const THING = new RegExp(`\\b(?:${`alternator|starter|(?:water|fuel|oil|vacuum) pump|thermostat|radiator|hoses?|struts?|shocks?|shock absorbers?|control arms?|ball joints?|tie rods?|axles?|cv|(?:wheel )?bearings?|hubs?|calipers?|rotors?|dis[ck]s?|drums?
sensors?|catalytic|converter|muffler|exhaust|compressor|condenser|evaporator|window|regulator|door|mirror|windshield|glass|chip|radio|stereo|speakers?|camera|dash ?cam|fuses?|relay|tensioner|pulley|gaskets?|valves?|injectors?|coils?|clutch|flywheel|bushings?|links?
seats?|carpet|paint|dent|scratch|tint|hitch|rack|mats?|bumper|fender|hood|trunk|lift ?gate|tail ?gate|springs?|wires?|wiring|harness|cap|seal|manifold|turbo|tune[- ]?up|service|\\d+k|dash|headliner|antenna|horn|lock|key|flat|tow|car wash|suspension|steering|module|motor|solenoid|line
tank|pan|plugs?|brakes?|tires?|wheels?|belts?|filters?|fluids?|battery|lights?|bulbs?|wipers?|ac|a\\/c|(?:engine|motor|transmission|strut) mounts?|engine|transmission|differentials?|diffs?|transfer case|drive ?shaft|u[- ]?joints?|cylinders?|chain|cooler|heater|blower|fan|handle|latch|hinges?
cables?|switch|actuator|lens|housing|trim|molding|weather ?strip\\w*|sun ?roof|moon ?roof|roof|visor|console|shifter|pedal|booster|air ?bag|alarm|liner|running boards?|tonneau|mud ?flaps?|lift kit|winch|skid plate|sway bar|stabilizer|frame|rust|lug nuts?|tpms|throttle|egr|pcv|evap|canister
carburetor|distributor|ignition|computer|body work|bodywork`.split(/[|\n]/).join('|')})\\b`, 'i');
/** These go with the job that stands next to them: 'Transmission service, pan, filter'. */
const ITS_PARTS = /^(?:(?:new|the|a|its|replaced?|changed?|installed) )*(?:filters?|fluids?|pan|(?:pan )?gaskets?|kit|(?:crush )?washers?|elements?|drain plug|seals?|hardware|clips|labou?r|parts)(?: (?:replaced|replacement|changed?|exchanged?|installed|cleaned|cleaning))?$/i;
const WITH_PADS = /^(?:\W|\b(?:replaced?|resurfaced?|turn(?:ed)?|machined?|cut|new|installed|front|rear|left|right|both|all|two|four|2|4|brakes?|rotors?|s|dis[ck]s?|drums?|hardware|kit|clips|pins|shims?|and|with|the|their|they)\b)+$/i;
/** What somebody looks at who checks the brakes. */
const WITH_BRAKES = /^(?:\W|\b(?:brakes?|pads?|shoes?|linings?|rotors?|dis[ck]s?|drums?|calipers?|lines?|hoses?|hardware|front|rear|and|all)\b)+$/i;
/** 'Hood' in 'Hood and trunk latches lubricated' */
const WITH_HINGES = /^(?:hood|doors?|trunk|(?:tail|lift) ?gate|locks?|latch(?:es)?|hinges?)(?: (?:lubricated|greased))?$/i;
const TURNED = /\b(?:resurfac\w*|turn(?:ed)?|machined?|cut)\b/i;

const ORDERS: readonly [order: RegExp, done: string][] = [
  [/^(?:replace|repl|r ?& ?r|r\/r|rnr|remove (?:and|&) replace)\.? /i, 'replaced'], [/^install /i, 'installed'], [/^repair /i, 'repaired'], [/^(?:resurface|turn) /i, 'resurfaced'], [/^clean /i, 'cleaned'], [/^remove /i, 'removed'], [/^rebuild /i, 'rebuilt'],
];
const WAS_BAD = /[\s,;:–-]+(?:(?:inop(?:erative)?|bad|worn(?: out)?|leaking|broken?|failed|noisy|seized|cracked|dead|stuck)[\s,;:–-]+)?(?=(?:replaced|repaired|fixed|rebuilt)$)/i;

/** Shops write down what to do: 'R&R rear shocks'. In a log it was done: 'Rear shocks replaced'. */
export function asDone(words: string): string {
  const plain = words.replace(WAS_BAD, ' ');
  const [order, done] = ORDERS.find(([is]) => is.test(plain)) ?? [];
  return upper(order && plain.length < 60 && !/[,;:.(]/.test(plain) ? `${plain.replace(order, '')} ${done}` : plain);
}

export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const namesThing = (text: string): boolean => THING.test(text);

/** 'Rear shelf rattle fixed' says enough, whatever it is about. */
const MENDED = /^(?:(?!(?:by|at|in|for|with|on|it|them|was|were|and)\b)[^\s\d]\S* ){2,}(?:(?:replaced|repaired|fixed|rebuilt|installed|welded|patched)(?:\/(?=\w)|$))+$/i;

/** Whether a part of a text is about more than the jobs in it. `isBeside` if one of them is in the same sentence. */
export function isMore(text: string, jobs: readonly JobId[], isBeside: boolean): boolean {
  if ((!THING.test(text) && !MENDED.test(text)) || ITS_PARTS.test(text) || (jobs.includes('hinges') && isBeside && WITH_HINGES.test(text)) || (jobs.includes('brake-check') && isBeside && WITH_BRAKES.test(text))) return false;
  const hasPads = jobs.includes('front-pads') || jobs.includes('rear-pads');
  return !(hasPads && WITH_PADS.test(text) && (isBeside || TURNED.test(text)));
}
