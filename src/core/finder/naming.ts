import type { Model } from '../models/index.ts';
import { plainOf } from '../papers/visit-words.ts';
import { valuesOf } from './fits.ts';
import { ALL_SUPPLIES, type SupplyId } from './supplies.ts';

/**
 * Which parts the words of a receipt or of an owner name: 'STP S3593A ENG AIR FLTR', 'front pads and rotors'. Like
 * papers/job-words.ts, but for the thing itself, whatever was done with it.
 */

interface Named {
  /** What it can be. Empty if it is something else, such as a tool. */
  means: readonly SupplyId[];
  /** The word alone doesn't say it. Only the job, the number or the list next to it does. */
  vague: boolean;
}

const VISCOSITY = '(?:0|5|10|15|20) ?w ?-? ?(?:8|12|16|20|30|40|50|60)';
const OILY = `(?:engine|motor|full|synthetic|blend|conventional|high mileage|mobil 1|dexos|${VISCOSITY})`;
const TIRE_SIZE = '(?:p|lt)?[123]\\d5 ?/ ?\\d\\d ?/? ?z?r? ?(?:1[3-9]|2[0-6])';
/** What follows a part if the line is about something else that only goes with it: an oil filter wrench. */
const GOES_WITH = `(?:wrench|socket|tool|puller|remover|installer|compressor|pliers|gauge|tester|charger|maintainer|tender|jumper|funnel|cap|pan|housing|cover|case|box|bag|gasket|seal|ring|washer|clip|clamp
  |bracket|mount|mounting|bolt|nut|stud|pin|bushing|boot|bearing|wire|wiring|cable|harness|terminal|connector|pigtail|switch|relay|fuse|motor|arm|linkage|cleaner|cleaning|clean|conditioner|additive|treatment
  |stop leak|sealer|spray|paint|dye|grease|lube|lubricant|sensor|hose|line|pipe|tube|tank|reservoir|pump|cooler|adapter|holder|tray|hold down|hardware|spring|shim|pulley|idler|core|fee|tax|deposit
  |disposal|recycle|recycling|warranty|protection|plan|repair|restoration|restore|patch|plug|valve|solenoid|stem|rebuild|service|test|check|inspection|label|sticker|book|manual|key|lock set)`
  .replace(/\n\s*/g, '');

const OILS: SupplyId[] = ['axle-fluid', 'transfer-fluid'];
const BULBS: SupplyId[] = ['headlight-bulb', 'front-signal-bulb', 'taillight-bulb', 'side-marker-bulb', 'plate-bulb'];

/** Something that sounds like a part, but isn't one of the list. */
const NOTHING: readonly SupplyId[] = [];

/** The first one that fits takes its words along, so what is named more exactly stands before the rest. */
const NAMES: readonly [words: string, means: SupplyId | readonly SupplyId[], how?: 'vague' | 'any end'][] = [
  ['(?:jump starter|starting fluid|bearing grease|brake grease|dielectric grease|distributor (?:cap|rotor)|spare tire|tire iron)', NOTHING, 'any end'],
  ['(?:hood|trunk|lift ?gate|tail ?gate|hatch|lift) (?:strut|support|shock|lift)', NOTHING, 'any end'],
  ['(?:aa|aaa|9 ?v|alkaline|hybrid|hv|high voltage|tool|drill|18 ?v|20 ?v|phone) battery', NOTHING, 'any end'],
  ['(?:floor|knee|seat|buffing|polishing|applicator|wax|scrub|sanding|mouse|kneeling) pad', NOTHING, 'any end'],
  ['(?:penetrating|gear shift|2 cycle|2 stroke|two cycle|two stroke|hydraulic|compressor|chain|used|waste) oil', NOTHING, 'any end'],

  // Fluids
  ['throttle (?:body )?(?:(?:&|and) ?(?:air )?intake )?cleaner', 'throttle-cleaner', 'any end'],
  ['(?:75|80|85) ?w ?-? ?(?:85|90|140)(?: \\w+)?(?: gear)?(?: (?:oil|lube))?', OILS, 'any end'],
  ['(?:rear )?(?:differential|axle) (?:fluid|oil|lube)', 'axle-fluid', 'any end'],
  ['(?:transfer case|versatrak) (?:fluid|oil|lube)', 'transfer-fluid', 'any end'],
  ['gear (?:oil|lube|fluid)', OILS, 'any end'],
  ['power steering (?:fluid|oil)', 'steering-fluid', 'any end'],
  ['(?:auto |automatic |manual |cvt )?transmission (?:fluid|oil)|(?:atf|cvt|dct) (?:fluid|oil)|atf|dexron|mercon|hevf|t iv', 'transmission-fluid', 'any end'],
  ['brake fluid|dot ?[34]', 'brake-fluid', 'any end'],
  ['(?:washer|wash|wiper) (?:fluid|solvent)', 'washer-fluid', 'any end'],
  ['(?:white )?lithium grease|white lithium', 'grease', 'any end'],
  ['(?:coolant|radiator|expansion|overflow) (?:recovery |expansion |overflow )?(?:tank|reservoir|bottle)', 'coolant-tank'],
  ['(?:coolant|engine|water)(?: temp| temperature)? (?:sensor|sender|sending unit)|ect sensor', 'coolant-sensor', 'any end'],
  ['(?:water|coolant) pump', 'water-pump'],
  ['heater hose', NOTHING, 'any end'],
  ['(?:radiator|coolant|upper|lower) (?:radiator |coolant )?hose', 'radiator-hose'],
  ['(?:radiator|cooling|condenser) fan(?: (?:assembly|motor|shroud))*|fan (?:assembly|motor)', 'cooling-fan', 'any end'],
  ['(?:coolant|dex ?cool)', 'coolant'],
  ['oil (?:&|and|/|,)+ ?filter', ['engine-oil', 'oil-filter']],
  ['oil filter', 'oil-filter'],
  ['oil pressure (?:sensor|switch|sender|sending unit)|oil (?:sender|sending unit)', 'oil-sensor', 'any end'],
  ['(?:crush washer|(?:oil )?drain (?:plug|bolt) (?:washer|gasket|seal|ring))', 'drain-washer', 'any end'],
  ['(?:oil )?drain (?:plug|bolt|pan)', NOTHING, 'any end'],
  ['oil control valve|oil control solenoid', 'valve-timing-solenoid', 'any end'],
  ['(?:engine )?oil (?:replace|flush|service|leak|absorbent|stain|undercoat|extractor|level|life|light|additive|treatment|stabilizer|filler)', NOTHING, 'any end'],
  [`(?:${OILY} )*oil`, 'engine-oil'],
  [VISCOSITY, 'engine-oil', 'any end'],

  // Filters. Many receipts have only the brand and its number, and each brand begins the numbers of one kind alike.
  ['fram (?:\\w+ ){0,3}(?:ph|ch|tg|xg|hm)\\d{4,5}\\w?|stp (?:\\w+ ){0,2}s\\d{4,5}\\w*|(?:acdelco|ac delco|acd) pf ?\\d{2,4}\\w?|mobil 1 m1c? \\d{3}\\w?|k & n (?:hp|ps) \\d{4}|motorcraft fl \\d{3,4} ?s?', 'oil-filter', 'any end'],
  ['fram (?:\\w+ ){0,3}ca\\d{4,5}\\w?|stp (?:\\w+ ){0,2}sa\\d{4,5}\\w*|(?:acdelco|ac delco|acd) a ?\\d{3,4} ?c|motorcraft fa \\d{4}', 'air-filter', 'any end'],
  ['fram (?:\\w+ ){0,3}cf\\d{4,5}\\w?|stp (?:\\w+ ){0,2}caf\\d{4}\\w*|(?:acdelco|ac delco|acd) cf ?\\d{3,4}|k & n vf ?\\d{4}|motorcraft fp \\d{2,3}', 'cabin-filter', 'any end'],
  ['fram g\\d{4,5}\\w?|(?:acdelco|ac delco|acd) gf ?\\d{3,4}|motorcraft fg \\d{3,4}', 'fuel-filter', 'any end'],
  ['(?:transmission|hydraulic|pcv|water|vacuum|power steering) filter', NOTHING, 'any end'],
  ['(?:cabin|pollen|hvac|interior|ac|micro|dust|charcoal)(?: ventilation)? ?(?:air )?(?:filter|element)', 'cabin-filter'],
  ['(?:engine |intake )?air (?:filter|cleaner element|element)', 'air-filter'],
  ['(?:fuel|gas|diesel)(?: water| inline)? filter', 'fuel-filter'],
  ['filter', ['oil-filter', 'air-filter', 'cabin-filter', 'fuel-filter'], 'vague'],

  // Engine
  ['spark plug', 'spark-plugs'],
  ['(?:iridium|platinum|glow|heater|freeze|trailer) plug', NOTHING, 'any end'],
  ['plug', 'spark-plugs', 'vague'],
  ['ignition coil(?: pack)?|coil (?:pack|on plug)', 'ignition-coil', 'any end'],
  ['timing (?:chain|cover|belt (?:tensioner|idler))', NOTHING, 'any end'],
  ['timing belt(?: kit)?', 'timing-belt'],
  ['(?:drive |serpentine |accessory |fan )?(?:belt )?tensioner', 'belt-tensioner', 'any end'],
  ['(?:seat|safety|tool) belt', NOTHING, 'any end'],
  ['(?:serpentine|drive|accessory|fan|alternator|v|multi rib|poly v|micro v) belt|serpentine', 'drive-belt'],
  ['belt', ['drive-belt', 'timing-belt'], 'vague'],
  ['crank(?:shaft)?(?: position)? sensor|ckp(?: sensor)?', 'crank-sensor', 'any end'],
  ['cam(?:shaft)?(?: position)? sensor|cmp(?: sensor)?', 'cam-sensor', 'any end'],
  ['(?:vvt|variable valve timing|valve timing|camshaft actuator)(?: control)?(?: (?:solenoid|valve|actuator))*', 'valve-timing-solenoid', 'any end'],
  ['knock sensor', 'knock-sensor', 'any end'],
  ['(?:mass )?air ?flow (?:sensor|meter) cleaner|maf(?: sensor)? cleaner', NOTHING, 'any end'],
  ['(?:mass )?air ?flow (?:sensor|meter)|maf(?: sensor)?', 'air-flow-sensor', 'any end'],
  ['(?:air )?intake (?:air )?(?:hose|boot|tube|duct)|air (?:hose|tube|duct)', 'intake-hose', 'any end'],
  ['(?:upper |lower )?(?:intake(?: manifold)?|plenum) gasket(?: set)?', 'intake-gasket', 'any end'],
  ['(?:map|manifold(?: absolute)? pressure|intake pressure) sensor', 'pressure-sensor', 'any end'],
  ['throttle body', 'throttle-body'],
  ['(?:locking )?(?:gas|fuel|filler) cap', 'gas-cap', 'any end'],
  ['(?:fuel|gas) pump(?: (?:module|assembly))*', 'fuel-pump'],
  ['fuel injector', 'fuel-injector'],
  ['(?:canister|evap|vapor)? ?vent (?:valve|solenoid)', NOTHING, 'any end'],
  ['(?:canister |evap |vapor )*(?:bleed|purge) (?:valve|solenoid|control valve)(?: solenoid)?', 'purge-valve', 'any end'],
  ['(?:vapor|charcoal|evap|emission) canister', 'vapor-canister'],

  // Exhaust
  ['(?:front|upstream|air fuel ratio|air fuel) (?:heated )?(?:oxygen |o2 )?sensor|(?:oxygen|o2) sensor (?:front|upstream)', 'front-oxygen-sensor', 'any end'],
  ['(?:rear|downstream) (?:heated )?(?:oxygen|o2) sensor|(?:oxygen|o2) sensor (?:rear|downstream)', 'rear-oxygen-sensor', 'any end'],
  ['(?:oxygen|o2|lambda) sensor', ['front-oxygen-sensor', 'rear-oxygen-sensor'], 'any end'],
  ['catalytic converter', 'catalytic-converter'],
  ['muffler', 'muffler'],
  ['(?:egr|exhaust gas recirculation) valve', 'recirculation-valve'],

  // Cooling
  ['thermostat(?: housing| assembly)?', 'thermostat'],
  ['radiator', 'radiator'],

  // Electrical
  ['(?:key fob|key|fob|remote|coin cell|coin) battery|cr ?20(?:16|25|32)(?: (?:coin |lithium |key )*battery)?', 'key-battery', 'any end'],
  ['battery (?:terminal|clamp|cable end|post)(?: (?:end|clamp|kit))*', 'battery-terminals'],
  ['(?:car |auto |automotive |12 ?v |12 ?volt |agm )*battery', 'battery'],
  ['alternator', 'alternator'],
  ['starter(?: motor)?', 'starter'],
  ['(?:blade |mini |micro )*fuse', 'fuses'],
  ['(?:head light|low beam|high beam)(?: \\w+)? (?:bulb|capsule)|(?:halogen|led|xenon) head light(?: bulb)?', 'headlight-bulb', 'any end'],
  ['(?:rear turn signal|tail light|brake light|stop light|back up light|reverse light)(?: \\w+)? bulb', 'taillight-bulb', 'any end'],
  ['front turn signal(?: light)? bulb', 'front-signal-bulb', 'any end'],
  ['turn signal(?: light)? bulb', ['front-signal-bulb', 'taillight-bulb'], 'any end'],
  ['(?:side )?marker(?: light)? bulb', 'side-marker-bulb', 'any end'],
  ['license(?: plate)?(?: light)? bulb', 'plate-bulb', 'any end'],
  ['bulb', BULBS, 'vague'],

  // Brakes and wheels
  ['brake (?:light|cleaner|line|hose|switch|dust|hardware|controller|booster|shoe spring)', NOTHING, 'any end'],
  ['(?:brake |disc |ceramic |metallic |organic )+pad|brake (?:shoe|lining)', ['front-pads', 'rear-pads']],
  ['pad', ['front-pads', 'rear-pads'], 'vague'],
  ['(?:brake |disc |drum )*(?:rotor|disc|drum)', ['front-rotors', 'rear-rotors']],
  ['(?:brake )?caliper', 'brake-caliper'],
  ['(?:tpms|tire pressure(?: monitor)?)(?: system)? sensor|tpms', 'tire-sensor'],
  ['(?:lug|wheel) (?:nuts?|bolts?|locks?)', 'wheel-nuts'],
  ['(?:abs|wheel speed)(?: wheel)?(?: speed)? sensor', 'wheel-speed-sensor', 'any end'],
  ['wheel (?:hub )?bearing(?: (?:&|and) hub)?(?: assembly)?|(?:wheel )?hub(?: bearing)?(?: assembly)?', 'wheel-bearing'],
  [`${TIRE_SIZE}(?: \\d\\d\\d?[h-z]r?)?`, 'tires', 'any end'],
  ['(?:all season |winter |snow |summer )tire', 'tires'],
  ['tire', 'tires', 'vague'],

  // Suspension and steering
  ['(?:loaded |quick |complete )*strut(?: (?:&|and) (?:coil )?spring)?(?: assembly)?', ['front-struts', 'rear-shocks']],
  ['shock(?: absorber)?', ['front-struts', 'rear-shocks']],
  ['(?:sway bar|stabilizer(?: bar)?|anti roll bar) (?:end )?link|end link', 'stabilizer-links', 'any end'],
  ['control arm|ball joint', 'control-arm'],
  ['(?:inner |outer )?tie rod(?: end)?', 'tie-rod-end', 'any end'],
  ['(?:cv|half|drive) (?:axle|shaft|joint)(?: (?:shaft|assembly))*|cv boot|axle (?:shaft|assembly)', 'cv-axle', 'any end'],

  // Body
  ['washer pump', 'washer-pump', 'any end'],
  ['(?:rear|back) (?:window )?wiper(?: (?:blade|insert|refill))*', 'rear-wiper'],
  ['wiper(?: (?:blade|insert|refill))+', 'wiper-blades'],
  ['wiper|blade', 'wiper-blades', 'vague'],
];

const PATTERNS = NAMES.map(([words, means, how]) => ({
  is: new RegExp(`(?<![\\w-])(?:${words})(?!\\w)${how === 'any end' ? '()' : `( ${GOES_WITH}\\b)?`}`, 'g'),
  means: typeof means === 'string' ? [means] : means,
  vague: how === 'vague',
}));

/** 'Oil and filter' are two things. Any other pair of names is one thing that can be either. */
const isBoth = (means: readonly SupplyId[]) => means.includes('engine-oil') && means.includes('oil-filter');

const SIDES: readonly [side: RegExp, supplies: readonly SupplyId[]][] = [
  [/\bfront\b/, ['front-pads', 'front-rotors', 'front-struts', 'front-signal-bulb', 'front-oxygen-sensor']],
  [/\brear\b|\bshoe\b|\bdrum\b/, ['rear-pads', 'rear-rotors', 'rear-shocks', 'taillight-bulb', 'rear-oxygen-sensor']],
];

function namedIn(text: string): Named[] {
  const found: Named[] = [];
  // What has been understood is blanked out, so that nothing else is made of its words.
  let left = text;
  for (const { is, means, vague } of PATTERNS) {
    left = left.replace(is, (words, goesWith) => {
      if (goesWith) found.push({ means: NOTHING, vague: false });
      else if (isBoth(means)) found.push(...means.map((one) => ({ means: [one], vague: false })));
      else found.push({ means, vague });
      return '#'.repeat(words.length);
    });
  }
  return found.flatMap((one) => onSides(one, text));
}

/** 'Front and rear pads' are two things, and 'front pads' are no other pads than those of the brakes. */
function onSides(one: Named, text: string): Named[] {
  if (one.means.length < 2) return [one];
  const said = SIDES.flatMap(([side, supplies]) => (side.test(text) ? one.means.filter((id) => supplies.includes(id)) : []));
  return said.length > 0 ? said.map((id) => ({ means: [id], vague: false })) : [one];
}

/** What is known to fit one model, to know a part by its number alone: 'PF-47' */
export interface KnownNumber {
  supply: SupplyId;
  is: RegExp;
}

const known = new Map<Model | null, KnownNumber[]>();

export function numbersFor(model: Model | null): KnownNumber[] {
  const before = known.get(model);
  if (before) return before;
  const numbers = ALL_SUPPLIES.flatMap((supply) => numbersIn(supply.id, valuesOf(supply, { model })));
  known.set(model, numbers);
  return numbers;
}

/** `values` as in fits.ts: 'ACDelco PF47', 'T-IV (GM 88900925)'. Grades, lengths and sizes are no numbers of a part. */
function numbersIn(supply: SupplyId, values: readonly string[]): KnownNumber[] {
  const isBulb = supply.endsWith('-bulb');
  return values.flatMap((value) => [...value.matchAll(/(?<![\w-])(?:([A-Za-z]{3,}) )?(?=[A-Z\d-]*\d)([A-Z\d][A-Z\d-]*)(?![\w-])/g)]).flatMap(([, brand, number = '']): KnownNumber[] => {
    const signs = number.replace(/-|(?<=[A-Z])(?=\d)|(?<=\d)(?=[A-Z])/g, '[ -]?');
    const alone = `(?<![A-Z\\d])${signs}(?![A-Z\\d])`;
    // '194' and '51040' can be a price or an amount, but not next to a bulb or behind a brand.
    const is = isBulb && number.length < 6 ? `(?=.*(?:bulb|lamp|blb|light)).*(?<![\\w.-])${signs}(?![\\w.-])`
      : !/^(?:\d{1,5}|.{1,3})$/.test(number) ? alone
      : brand && /^\d{4,5}$/.test(number) ? `(?<![A-Z\\d])${brand} (?:[A-Z]+ ){0,2}${alone}`
      : null;
    return is && !gradeIn(number) ? [{ supply, is: new RegExp(is, 'i') }] : [];
  });
}

/**
 * The parts that a line surely names. `taken` are those that its job takes. They decide where the words leave several
 * open. What is `listed` on the shopping list only decides between the front and the rear, because 'filter' alone can
 * be one that isn't on the list.
 */
export function suppliesIn(line: string, taken: readonly SupplyId[], numbers: readonly KnownNumber[], listed: readonly SupplyId[] = []): SupplyId[] {
  const byNumber = numberedIn(line, numbers).flatMap((means) => {
    const open = means.length === 1 ? means : means.filter((id) => listed.includes(id));
    return open.length === 1 ? open : [];
  });
  const byName = namedIn(plainOf(line).text).flatMap(({ means, vague }): readonly SupplyId[] => {
    if (means.length === 1 && !vague) return means;
    if (means.some((id) => byNumber.includes(id))) return [];
    const can = means.filter((id) => taken.includes(id));
    const wanted = can.length > 0 || vague ? can : means.filter((id) => listed.includes(id));
    return wanted.length === 1 ? wanted : [];
  });
  return [...new Set([...byNumber, ...byName])];
}

/** What each number in the line can be. A bulb 194 lights the license plate as well as the side of the car. */
function numberedIn(line: string, numbers: readonly KnownNumber[]): SupplyId[][] {
  const found = new Map<string, Set<SupplyId>>();
  for (const { supply, is } of numbers) if (is.test(line)) found.set(is.source, (found.get(is.source) ?? new Set()).add(supply));
  return [...found.values()].map((means) => [...means]);
}

/** Whether a line says what it is about, even if that isn't clear or isn't a part. 'STP SA9876' doesn't. */
export const saysWhat = (line: string, numbers: readonly KnownNumber[]): boolean => numbers.some(({ is }) => is.test(line)) || namedIn(plainOf(line).text).length > 0;

/** 'SAE 5W-30' as '5w30', to tell whether somebody bought another grade than the one that fits. */
export function gradeIn(text: string): string | null {
  const [, winter, summer] = /\b(\d{1,2}) ?w ?-? ?(\d{1,3})\b/i.exec(text) ?? [];
  return winter && summer ? `${winter}w${summer}` : null;
}
