import type { JobId } from '../jobs.ts';
import { plainOf, remembered, respaced, type Plain } from './visit-words.ts';

/**
 * Which jobs the words of a line stand for. Shops name a thing and what they did with it, in either order and mostly in
 * short: 'R&R FRT BRK PADS', 'Air filter checked'. So things and deeds are looked up on their own and then brought together.
 */

export type Deed =
  | 'replace' | 'flush' | 'service' | 'check' | 'top' | 'clean' | 'mend' | 'set' | 'reset'
  | 'rotate' | 'balance' | 'align' | 'mount' | 'swap' | 'grease' | 'wash' | 'charge' | 'update' | 'renew'
  | 'again' | 'handle' | 'keep';

export interface Mention {
  job: JobId;
  /** `named` if only the thing stands there, as it would on a list of parts. */
  how: Deed | 'named';
  /** It says that it was done: 'replaced', and not 'replace'. */
  past: boolean;
  /** Where the words begin and end in the line. */
  from: number;
  to: number;
  /** Something else was done in the same line, and nobody here knows what is said about this. */
  isVague?: true;
}

type Side = 'front' | 'rear';
/** `alone`: only if nothing else stands in the line, because the word is on many forms as well. */
type Meaning = Partial<Record<Deed | 'named' | 'alone', JobId | readonly JobId[]>>;

/** What is renewed when it is replaced, and what a service or a flush of it means as well. */
const renewed = (job: JobId | readonly JobId[]): Meaning => ({ replace: job, service: job, named: job });
const drained = (job: JobId): Meaning => ({ replace: job, flush: job, service: job, named: job });
const checked = (job: JobId): Meaning => ({ check: job });

/** 'Engine and transmission fluid' are two fluids. */
const HOLDS_FLUID = '(?:front|rear|auto|automatic|manual|engine|motor|transmission|differential|transfer case|axle|power steering|brake|clutch|gear)';
const SHARES = `(?=(?:(?: ?(?:,|and|&|/))+ ?${HOLDS_FLUID}(?: ${HOLDS_FLUID})*)+ (?:fluid|oil)(?! leak)(?: |$))`;

const NEXT_ONE = '(?: ?(?:,|and|&|/))+ ?';
/** 'Fuel and air filters', 'air, cabin and oil filters' */
const HAS_FILTER = '(?:engine|air|cabin|pollen|fuel|oil|transmission)';
const SHARES_FILTER = `(?=(?:${NEXT_ONE}${HAS_FILTER}(?: ${HAS_FILTER})*)+ filter(?: |$))`;
/** 'Battery and starter cables', 'oil and coolant lines': none of them is a battery or oil. */
const only = (thing: string, others: string, last: string) => `${thing}(?=${NEXT_ONE}(?:${others})(?: [a-z]+)? (?:${last})(?: |$))`;

/** A size alone says that somebody has bought the tire, but '235/65R17 rotation' doesn't. */
const SIZED: Meaning = { replace: 'new-tires', mount: 'new-tires', named: 'new-tires' };
const TIRE_SIZE = '(?:p|lt)?[12357]\\d[05] ?/ ?\\d\\d ?/? ?(?:z?r|-)? ?(?:1[3-9]|2[0-6])(?: \\d\\d\\d?[h-z]r?)?';
/** Many of them are for the engine. One can be for the oil pan, or for a hole in a tire. */
const PLUGS: Meaning = { replace: 'spark-plugs' };
const VISCOSITY = '(?:0|5|10|15|20) ?w ?(?:- ?)?\\d\\d';
const OILY = `(?:engine|motor|synthetic|blend|full|conventional|premium|mobil 1|high mileage|dexos|${VISCOSITY})`;
const DRIVES = '(?:serpentine|drive|accessory(?: drive)?|fan|alternator|generator|v(?: rib)?|multi rib|poly (?:v|rib)|power steering(?: pump)?|ac(?: compressor)?|compressor|water pump|air pump)';

/** Catalogs and dealers name the thing first: 'FILTER-FUEL', 'BELT, TIMING', 'PLUGS, SPARK'. Behind another word it is only the next one of a list: 'fan belt, timing'. */
const turned = (thing: string, kind: string) =>
  `(?<=^|(?:[|;:).]|\\d[a-z]*|replace|new|each|and|&) )(?:${thing})(?: (?:kit|set|sub|asm|assembly)){0,3}(?: ?[,-])? (?:${kind})(?= ?(?:$|[|(.]|[a-z]{1,3}\\d|\\d{4}))`;
/** To some makers this is the filter of the engine, and to others the one of the cabin. */
const EITHER = renewed('air-filter');

/**
 * What a line can be about, in plain words. The first one that fits takes its words along, so what only sounds like a
 * job stands before it: an oil pan is no oil, and a brake light is no brake.
 */
const THINGS: readonly [words: string, means: Meaning][] = [
  ['check engine(?: light)?', {}],
  ['(?:battery|coolant|temperature|engine|abs|traction|maintenance|service) (?:warning )?light', {}],
  ['(?:engine )?oil (?:or|and|&|/) (?:other |any )?(?:fluid )?leak', {}],
  ['(?:engine )?oil level(?! (?:sensor|sender|switch|gauge|light|lamp|indicator|float))', { top: 'oil-top-up' }],
  ['(?:engine )?oil (?:filter )?(?:pan|leak|pressure|cooler|light|lamp|level|life|drain|plug|cap|filler|pump|seal|gasket|housing|line|sensor|switch|disposal|fee|consumption|monitor|separator|stain|spill|undercoat|recycle|absorbent|funnel|wrench|additive|treatment|filter wrench|city)(?: (?:light|switch|sensor|monitor|gasket|plug|line|fee|pan))*', {}],
  ['(?:used|waste|gear shift) oil(?: (?:disposal|fee|recycle))*', {}],
  // 'Changed oil in rear differential'
  ['(?:gear )?(?:oil|fluid|lube|lubricant) (?:in|of|for|to|from)(?: (?:the|both|all|front|rear|center|and|&))* (?:differential|transfer case|axle|rear end)(?:(?: ?(?:,|/|and|&|the|front|rear))+ ?(?:differential|transfer case|axle))*', { ...drained('axle-fluid') }],
  ['(?:oil|fluid|lube) (?:in|of|for|to|from)(?: (?:the|auto|automatic|manual))* transmission', { ...drained('transmission-fluid') }],
  [only('(?:engine )?oil', 'coolant|transmission|fuel|water|turbo|vacuum|power steering|brake', 'line|hose|cooler|pipe|tube'), {}],
  [only('(?:engine )?coolant', 'heater|radiator|oil|transmission|fuel|vacuum|brake|bypass', 'line|hose|pipe|tube'), {}],
  [only('power steering', 'ac|alternator|serpentine|drive|fan|timing|water|brake|transmission|fuel|coolant|heater|radiator', 'belt|hose|line|pump|cooler|seal'), {}],
  [only('battery', 'starter|alternator|solenoid', 'cable|wire'), {}],
  [only('wiper', 'washer|window|door|head light|turn', 'motor|switch'), {}],
  ['oil undercoat', {}],
  ['leak (?:engine )?oil', {}],
  ['gas ?,? oil ?,? ?(?:&|and)? ?lube', {}],
  ['(?:(?:coolant|radiator|transmission|differential|transfer case|engine) )?(?:drain|freeze|glow|heater) plug(?: (?:gasket|washer))?', {}],
  // 'PLUG,ENG OIL DRN'
  [turned('plug', '(?:(?:engine|oil|coolant|radiator|transmission|differential|transfer case|axle|fluid) )*(?:drain|fill|filler|freeze|glow|heater|hole)'), {}],
  ['washer(?=(?: [.:|;,-])* (?:fill|topoff)(?: |$))', { top: 'washer-fluid', set: 'washer-fluid' }],
  ['(?<=(?:fill|topoff) (?:the |up )?)washer(?! [a-z])', { top: 'washer-fluid', set: 'washer-fluid' }],
  ['(?:brake|break) (?:light|lamp|tail light) switch', {}],
  ['(?:head light|tail light|fog light|brake light|break light|light|lamp) (?:assembly|housing|lens|restore|restoration|module|ballast|bracket|switch|relay|harness)', {}],
  ['(?:parking|emergency|hand) brake(?: (?:cable|shoe))?', { check: 'brake-check' }],
  ['brake (?:line|hose|pedal|master cylinder|booster|cleaner|dust|hardware|sensor|cable|controller|assist|wheel cylinder|caliper|fluid leak)(?: (?:kit|sensor))?', {}],
  ['(?:master|wheel|slave) cylinder', {}],
  ['battery (?:cable|terminal|tray|hold down|clamp|fee|core|connection|post|protector|cover|box|maintainer|charger|disposal|recycle)(?: (?:fee|charge|end))*', {}],
  ['(?:hybrid|hv|high voltage|traction) battery(?: pack)?', {}],
  ['(?:(?:tpms|tire pressure|tire|wheel) )?(?:sensor|alarm|remote start|remote starter|dash ?cam|camera|tracker|gps|opener) battery', {}],
  ['battery (?:in|for|of|inside) (?:(?:the|his|her|their|a|both|customer|spare|car) )*(?:key fob|smart key|key|fob|remote(?! start)|transmitter)', renewed('key-battery')],
  ['(?:key fob|key|fob|remote|smart key|transmitter) battery', renewed('key-battery')],
  // 'BATTERY, TRANSMITTER CR2450' and 'BATTERY,KEYLESS ENTRY'
  ['battery ?[,(]? ?(?:for )?(?:key fob|smart key|key(?! (?:in|at|on|under|inside|left|drop)(?![^ ]))|fob|remote(?! start)|transmitter|keyless(?: entry)?(?: (?:transmitter|remote|fob))?)(?: cr ?\\d{4})?', renewed('key-battery')],
  ['battery ?[,(]? ?(?:(?:lithium|coin|cell|3 ?v) )*cr ?\\d{4}', renewed('key-battery')],
  ['onstar (?:back ?up )?battery|battery ?,? ?onstar', {}],
  ['(?:key fob|key|remote|fob|transmitter) (?:battery )?cr ?\\d{4}', renewed('key-battery')],
  ['cr ?(?:1[26]\\d\\d|20(?:16|25|32)|24(?:30|50))(?: battery)?', renewed('key-battery')],
  ['wiper arm ?(?:and|&|,|/) ?(?:wiper )?blade', { replace: 'wipers', named: 'wipers' }],
  ['wiper (?:motor|arm|transmission|linkage|switch|module|relay)', {}],
  ['(?:windshield |wiper |window )?washer (?:tank|reservoir|bottle)', { top: 'washer-fluid', set: 'washer-fluid' }],
  ['(?:windshield |wiper |window )?washer (?:pump|nozzle|hose|jet|motor|leak)', {}],
  ['(?:windshield )?(?:washer|wash) (?:fluid|solvent|fl)', { ...drained('washer-fluid'), top: 'washer-fluid', set: 'washer-fluid' }],
  ['wiper fluid', { ...drained('washer-fluid'), top: 'washer-fluid', set: 'washer-fluid' }],
  ['air (?:bag|pump|flow|hose|tube|duct|compressor|suspension|spring|shock|ride|intake hose|box|gun|line|door)(?: (?:light|sensor|module))*', {}],
  ['tire (?:repair|patch|plug|gauge|disposal|fee|tax|recycle|hazard|protection|sealant|shine|tread|wear|warranty|certificate|storage|scrap|iron|rod)(?: (?:fee|tax|plan|warranty|kit|depth))*', {}],
  ['(?:tpms|tire pressure(?: monitor)?|tire) (?:sensor|valve|kit|service kit|rebuild kit|repair kit|module|stem)(?: kit)?', {}],
  // Whatever stands between them, a kit is only a part.
  ['tpms (?:[a-z]+ ){0,3}kit', {}],
  ['tpms (?:programmable|universal|smart|multi application) sensor', {}],
  ['valve stem', {}],
  ['(?:tpms|tire pressure(?: monitor)?(?: system| light)?|tire light|tire inflation|low tire)', { check: 'tire-pressure', set: 'tire-pressure', reset: 'tire-pressure', top: 'tire-pressure', service: 'tire-pressure', named: 'tire-pressure' }],
  ['air check', { named: 'tire-pressure' }],
  ['tire (?:condition|wear)? ?(?:and|&) (?:air )?(?:pressure|inflation)', { check: 'tire-pressure', set: 'tire-pressure', named: 'tire-pressure' }],
  ['wheel (?:bearing|hub|lock|nut|stud|speed sensor|seal|weight|cover|cap|well|liner)(?: assembly)?', { check: 'chassis-check' }],
  ['(?:timing|cam|balance) (?:chain|cover|tensioner|gear|advance)(?: (?:cover|gasket|tensioner|kit))*', {}],
  ['(?:(?:serpentine|drive|accessory|fan|alternator|timing|cam|v|multi rib|poly v|power steering|ac) )?belt (?:tensioner|idler|pulley)(?: (?:pulley|assembly))*', {}],
  ['(?:seat|safety) belt', checked('seat-belts')],
  [`(?:(?:timing|cam) ?belt|t ?/? ?belt)(?: kit)?|${turned('belt', 'timing|cam')}`, renewed('timing-belt')],
  [`(?:timing|cam)(?=${NEXT_ONE}${DRIVES} belt(?: |$))`, renewed('timing-belt')],
  [`(?:serpentine|(?<!wheel )drive|accessory)(?=${NEXT_ONE}(?:timing|cam) belt(?: |$))`, renewed('drive-belt')],
  [`${DRIVES} belt(?: (?:and|&) tensioner)?|${turned('belt', `${DRIVES}(?: (?:and|&) ${DRIVES})*`)}`, { ...renewed('drive-belt'), check: 'belt-check' }],
  ['serpentine', { ...renewed('drive-belt'), check: 'belt-check' }],
  ['belt', { replace: 'drive-belt', check: 'belt-check' }],

  [`(?:engine|motor)${SHARES}`, { replace: 'oil', flush: 'oil', service: 'oil' }],
  [`(?:auto |automatic |manual )?transmission${SHARES}`, { replace: 'transmission-fluid', flush: 'transmission-fluid', service: 'transmission-fluid' }],
  [`(?:differential|transfer case)${SHARES}`, { replace: 'axle-fluid', flush: 'axle-fluid', service: 'axle-fluid' }],
  [`power steering${SHARES}`, { replace: 'steering-fluid', flush: 'steering-fluid', service: 'steering-fluid' }],
  [`(?:brake|break)${SHARES}`, { replace: 'brake-fluid', flush: 'brake-fluid' }],

  ['(?:hybrid|inverter|electric drive|power control unit|hev|ev|motor electronics) (?:system )?coolant', { ...drained('hybrid-coolant') }],
  ['inverter cooling system', { ...drained('hybrid-coolant') }],
  ['(?:coolant|cooling|radiator) (?:system )?(?:conditioner|sealer|stop leak|additive|dye)', {}],
  ['(?:coolant|radiator|cooling) (?:leak|loss|temp|temperature|sensor|hose|cap|fan|pipe|line|thermostat|mount|support|bypass)(?: (?:tank|sensor|switch|hose|motor|assembly))*', { check: 'cooling-check' }],
  ['(?:coolant|radiator) (?:(?:overflow|recovery|expansion) )?(?:reservoir|tank|bottle|overflow)(?: (?:sensor|hose|cap|tank))*', { check: 'cooling-check', top: 'coolant-top-up', set: 'coolant-top-up' }],
  ['dex ?cool(?: coolant)?', { ...drained('coolant'), set: 'coolant', top: 'coolant-top-up', check: 'cooling-check' }],
  ['(?:engine )?coolant(?: system)?', { ...drained('coolant'), top: 'coolant-top-up', check: 'cooling-check' }],
  // Whoever fills it again has let the old coolant out.
  ['cooling system', { flush: 'coolant', service: 'coolant', set: 'coolant', check: 'cooling-check' }],
  ['radiator', { flush: 'coolant', service: 'coolant', top: 'coolant-top-up', check: 'cooling-check' }],

  ['(?:auto |automatic |manual )?transmission (?:cooler|line|mount|pan|gasket|leak|range|control|module|sensor|solenoid|seal|computer|cable|shift)(?: (?:line|gasket|module|sensor|switch|leak))*', {}],
  ['power steering (?:pump|hose|rack|leak|line|reservoir|cooler|motor|module|belt|switch|gear)(?: (?:pump|hose|assembly))*', {}],
  // The ATF in a steering pump or a transfer case is only the kind of its fluid.
  ['power steering(?: system)?(?: fluid)?(?: ?,? ?(?:atf|dexron|mercon)(?: (?:ii|iii|v|vi|lv|sp))?)?', { replace: 'steering-fluid', flush: 'steering-fluid', service: 'steering-fluid' }],
  ['(?:front|rear|limited slip|transfer case|awd)?(?: ?(?:and|&|/) ?(?:front|rear))? ?(?:differential|transfer case|rear axle|front axle|power transfer unit|ptu)(?:(?: ?(?:and|&|/|,))+ ?(?:transfer case|differential))? (?:cover|seal|gasket|leak|mount|bearing|motor|actuator|bushing)', {}],
  ['(?:differential|transfer case|power transfer unit|ptu|haldex|rear axle|axle|gear)(?: (?:fluid|oil|lube))(?: ?,? ?(?:atf|dexron|mercon)(?: (?:ii|iii|v|vi|lv|sp))?)?', { ...drained('axle-fluid') }],
  [`${turned('fluid|lubricant|oil', '(?:(?:front|rear) )?(?:axle|differential|transfer case|gear)')}|dual pump(?: (?:ii|2))?(?: fluid)?(?: (?:ii|2))?`, { ...drained('axle-fluid') }],
  ['(?:differential|transfer case|power transfer unit|ptu|haldex)', { flush: 'axle-fluid', service: 'axle-fluid' }],
  ['(?:oil ,? ?)?(?:75|80|85) ?w ?-? ?(?:85|90|110|140)(?: gear)?(?: (?:oil|lube))?', { ...drained('axle-fluid') }],
  ['auto ?-? ?tra[ck]k?(?: (?:ii|2))?(?: fluid)?', { ...drained('axle-fluid') }],
  ['(?:auto |automatic |manual )?transmission(?: system)? (?:fluid|oil|filter)(?:(?: ?(?:and|&) ?)filter)?', { ...drained('transmission-fluid') }],
  [turned('fluid|filter', '(?:(?:a /|auto|automatic|manual) )?transmission|cvt|dct'), { ...drained('transmission-fluid') }],
  ['(?:auto |automatic |manual )?transmission', { flush: 'transmission-fluid', service: 'transmission-fluid' }],
  ['(?:atf|cvt fluid|dct fluid|mtf|dexron|mercon)(?: (?:ii|iii|v|vi|lv|ulv|sp))?(?: fluid)?', { ...drained('transmission-fluid') }],
  ['(?:cvt|dct)', { flush: 'transmission-fluid', service: 'transmission-fluid' }],

  [`(?:(?:engine )?air|engine(?=${NEXT_ONE}cabin))${SHARES_FILTER}|(?<=cabin(?: air)?${NEXT_ONE})engine(?: filter|${SHARES_FILTER})`, renewed('air-filter')],
  [`(?:cabin|pollen)(?: air)?${SHARES_FILTER}`, renewed('cabin-filter')],
  [`fuel${SHARES_FILTER}`, renewed('fuel-filter')],
  ['(?:engine|air) (?:air )?(?:(?:filter )?(?:and|&|/)|,) cabin (?:air )?filter', renewed(['air-filter', 'cabin-filter'])],
  ['cabin (?:air )?(?:(?:filter )?(?:and|&|/)|,) (?:engine )?(?:air )?filter', renewed(['cabin-filter', 'air-filter'])],
  ['(?:dust (?:and|&) )?(?:cabin|pollen|hvac|interior|ac|micro|passenger compartment)(?: ventilation)? ?(?:air )?(?:filter|element)', renewed('cabin-filter')],
  ['micro ?filter', renewed('cabin-filter')],
  // 'ELEMENT, CABIN AIR' is what catalogs say.
  [`(?:filter|element) ?, ?(?:cabin|pollen|hvac|air cabin)(?: air)?|${turned('filter|element', '(?:cabin|pollen|hvac|air cabin|passenger compartment)(?: air)?')}`, renewed('cabin-filter')],
  [turned('filter', 'air(?! \\( ?engine)'), EITHER],
  // 'Replaced oil filter, air, cabin'
  [`(?:filter|element) ?, ?(?:engine )?air(?= ?(?:$|[,|]|[a-z]?\\d))|${turned('filter|element', '(?:engine )?air')}`, renewed('air-filter')],
  [`filter ?, ?(?:fuel|gas)(?= ?(?:$|[,|]|[a-z]?\\d))|${turned('filter', 'fuel|gas')}`, renewed('fuel-filter')],
  ['(?:engine |intake )?air (?:filter|cleaner|element)(?: (?:element|filter))?', renewed('air-filter')],
  ['(?:fuel|gas|diesel)(?: (?:/ )?(?:water|line|inline))?(?: separator)? filter|(?:fuel|diesel) (?:/ )?water separator', renewed('fuel-filter')],
  ['(?:fuel|gas) (?:cap|door|gauge|saver|point|reward|pressure)(?: (?:seal|gasket|sensor|pressure))*', {}],
  ['(?:fuel|gas) (?:pump|injector|injection|tank|rail|system)(?: (?:pump|system|sensor|fee|package))*', { check: 'exhaust-check' }],
  ['(?:fram|super ?tech) ?(?:ph|xg|tg|eg|st) ?\\d{4,5}[a-z]?', renewed('oil')],
  ['fram ?ca ?\\d{4,5}[a-z]?', renewed('air-filter')],
  ['fram ?cf ?\\d{4,5}[a-z]?', renewed('cabin-filter')],
  ['oil (?:and |& |/ ?|, ?)*filter', { ...drained('oil'), top: 'oil-top-up' }],
  [`(?:${OILY} )*oil`, { ...drained('oil'), top: 'oil-top-up' }],
  [VISCOSITY, { ...drained('oil'), top: 'oil-top-up' }],

  ['(?:plug|ignition) (?:wire|coil|boot|cable|switch|lock)(?: (?:pack|set|boot))*', {}],
  ['spark plug (?:wire|boot|tube|well|cable)(?: (?:set|seal))*', {}],
  [`spark plug|${turned('plug', 'spark')}`, renewed('spark-plugs')],
  ['plug', PLUGS],
  ['throttle body (?:gasket|assembly|motor|sensor|position)', {}],
  ['(?:upper |lower )?intake (?:manifold|gasket|plenum|valve|hose|tube|boot|runner)(?: (?:gasket|set))*', {}],
  ['(?:throttle(?: body| plate)?|induction(?: system)?|(?:air )?intake(?: system)?)', { clean: 'throttle-cleaning', service: 'throttle-cleaning', flush: 'throttle-cleaning' }],

  [`(?:brake|break) (?:fluid|hydraulic|hydraulic system|hydraulic fluid)|${turned('fluid', 'brake')}`, { ...drained('brake-fluid') }],
  ['(?:brake|break) system', { flush: 'brake-fluid', check: 'brake-check' }],
  ['dot ?[34]', drained('brake-fluid')],

  ['(?:car |auto |12 ?v |12 ?volt |agm )*battery(?: (?:and|&|/) ?(?:charging|starting)(?: system)?)?', { replace: 'battery', check: 'battery-check', named: 'battery' }],
  ['(?:(?:starting|starter)(?: ?(?:and|&|/) ?))?(?:charging|starting)(?: ?(?:and|&|/) ?charging)? system', checked('battery-check')],
  ['(?<=check (?:the )?)charging', checked('battery-check')],
  ['(?:head light|tail light|fog light|brake light|break light|turn signal|marker light|marker|license plate light|license plate|license light|dome light|back up light|reverse light|side marker|map light|corner light|stop light|light|lamp|led)(?: ?(?:and|&|/) ?(?:tail light|brake light|turn signal))? bulb', renewed('bulb')],
  ['bulb', renewed('bulb')],
  ['(?:head light )?(?:high|low) beam (?:head light|light|lamp)', renewed('bulb')],
  ['(?:head light )?(?:high|low) beam', { replace: 'bulb' }],
  ['(?:head light|tail light|fog light|brake light|break light|turn signal)', { replace: 'bulb' }],
  ['(?:h ?1|h ?4|h ?7|h ?8|h ?9|h ?11|h ?13|h ?16|9003|9004|9005|9006|9007|9012|3157|1157|7443|7440|194)(?: (?:head light|halogen|bulb|lamp|light))+', renewed('bulb')],

  ['(?:(?:front|rear|driver|passenger|wind ?shield|back) )*(?:wiper|wipe(?= blade)|wier(?= blade))(?: blade| insert)*', { replace: 'wipers', named: 'wipers', service: 'wipers' }],
  // Honda and GM write 'BLADE, WSW'. On a tire, WSW is a white wall.
  [turned('blade', 'wsw'), renewed('wipers')],
  ['(?:door |hood |trunk |lift ?gate )*(?:hinge|latch|lock)(?:(?: ?(?:,|/|and|&))+ ?(?:hinge|latch|lock))*', { grease: 'hinges' }],
  ['(?:under ?body|under ?carriage|under chassis)', { wash: 'underbody', flush: 'underbody' }],

  ['ac (?:compressor|condenser|evaporator|system|refrigerant|clutch|line|leak)(?: (?:clutch|system))*', { replace: 'air-conditioning', charge: 'air-conditioning', service: 'air-conditioning', mend: 'air-conditioning' }],
  ['ac', { charge: 'air-conditioning', service: 'air-conditioning', mend: 'air-conditioning' }],
  ['(?:refrigerant|freon|r ?-? ?134 ?a|r ?-? ?1234 ?yf|r ?-? ?12)(?: refrigerant)?', { charge: 'air-conditioning', replace: 'air-conditioning', service: 'air-conditioning', top: 'air-conditioning', named: 'air-conditioning' }],

  ['(?:key|remote|fob|smart key|transmitter)', {}],
  ['(?:software|firmware)', { update: 'software', replace: 'software', named: 'software', set: 'software' }],
  ['(?:pcm|ecm|tcm|bcm|ecu|control module|module|computer|infotainment|map|maps|navigation)(?: software)?', { update: 'software' }],

  ['(?:snow|winter|summer|seasonal) (?:tire|wheel)(?: ?(?:/|and|&) ?(?:snow|winter|summer) tire)?', { mount: 'tire-swap', swap: 'tire-swap', again: 'tire-swap', replace: 'tire-swap', named: 'tire-swap', rotate: 'tire-rotation', balance: 'wheel-balance' }],
  // It lies in the trunk, whoever puts it there.
  [`spare (?:tire|wheel)(?: ?,? ?${TIRE_SIZE})?`, { set: 'tire-pressure', top: 'tire-pressure' }],
  // Most cars drive on them the whole year. Mounted ones can be new or the ones of last year.
  ['all season(?: tire|(?! [a-z]))', { swap: 'tire-swap', again: 'tire-swap', replace: 'new-tires', named: 'new-tires', rotate: 'tire-rotation', balance: 'wheel-balance' }],
  [TIRE_SIZE, SIZED],
  // 'Check all tires, 35 lbs'
  ['tire(?=.* \\d\\d ?(?:pressure|lb|lbs|pound)(?: |$))', { check: 'tire-pressure', set: 'tire-pressure', replace: 'new-tires', mount: 'new-tires', rotate: 'tire-rotation', balance: 'wheel-balance' }],
  ['tire', { replace: 'new-tires', mount: 'new-tires', rotate: 'tire-rotation', balance: 'wheel-balance', set: 'tire-pressure', top: 'tire-pressure' }],
  ['(?:4 |four |2 |two |all )?wheel', { rotate: 'tire-rotation', balance: 'wheel-balance', align: 'alignment' }],
  ['(?:4 wd|awd|four wheel drive|all wheel drive)', {}],

  ['(?:suspension|steering|strut|shock|ball joint|tie rod|cv boot|cv axle|cv joint|control arm|bushing|sway bar|stabilizer|front end|rack|drive ?shaft|chassis)(?: (?:link|end|assembly|system|component|boot|mount))*', { check: 'chassis-check', align: 'alignment' }],
  ['(?:water pump|thermostat|alternator|starter|heater core|(?:engine|motor) mount|head gasket|valve cover|(?:intake|exhaust) manifold|catalytic converter|catalyst|(?:oxygen|o2) sensor|(?:cam|crank) ?(?:shaft)? sensor|blower motor|window (?:regulator|motor)|mirror|door handle|bumper|fender|windshield|glass)(?: (?:gasket|assembly|glass|pulley))*', {}],
  ['(?:exhaust|muffler|tail ?pipe|fuel line)(?: (?:system|leak|pipe|component))*', checked('exhaust-check')],
  // 'Reg' alone is regular gas, the regular price or a window regulator.
  ['(?:vehicle |auto |car )?registration(?: tag)?|(?:vehicle|veh|auto|car|license|plate|dmv) reg|reg(?= (?:fee|renew|sticker|tag|card|tax))', { renew: 'registration', replace: 'registration', alone: 'registration' }],
  ['(?:license )?tag', { renew: 'registration' }],
  ['(?:auto |car |vehicle )?insurance (?:premium|renewal|policy)', { ...renewed('insurance'), renew: 'insurance' }],
  ['(?:auto |car |vehicle )?insurance', { renew: 'insurance', alone: 'insurance' }],
];

/** They only carry the name of another part: the housing of a filter is no filter. */
const CARRIES = [
  'adapter|arm|bag|bead|blanket|bolt|bottle|box|bracket|cable|camera|cap|carrier|case|chain|charger|clamp|cleaner|clip|connector|cooler|cover|crossover|dipstick|disconnect|door|dressing|duct|elbow|fitting|flange|frame|fuse|gasket|gauge|guard|guide|handle|hardware|harness|heater|hoist|hold down|holder|hose|housing',
  'indicator|inflator|inlet|insulator|iron|isolator|jack|jumper|latch|lid|light|line|lock|maintainer|module|monitor|motor|nozzle|nut|o ?ring|outlet|pan|panel|pigtail|pipe|pocket|post|pulley|pump|rack|relay|relocation|reservoir|retainer|rod|saver|screw|seal|sensor|shield|shroud|sleeve|socket|solenoid|spring|stem|strap|stud|support|switch',
  'tank|tender|tensioner|terminal|thread|tool|tray|tube|valve|warmer|well|winch|wire|wiring|wrench|(?:wear|level|temp|temperature|pressure) (?:sensor|indicator|switch|gauge)',
].join('|');
const carriesRule = new RegExp(`^ (?:${CARRIES})(?:e?s)?(?![^ ])`);
/** 'SENSOR, BRAKE PAD' is how catalogs say it. */
const carriedRule = new RegExp(`(?:^|[|;] )(?:[a-z]*\\d[a-z\\d]* )*(?:${CARRIES})(?:e?s)? (?:[,-]|for(?: the)?) $`);
const HEADS = `(?:${CARRIES}|rotor|disc|drum|caliper|cylinder|pedal|booster|piston|hub|plate|lever|actuator|adjuster|pin|shim|link|linkage|sprocket|idler)`;
/** In a catalog the first word is the thing, and the rest only tells which one: 'HOSE ASM,FRT BRK', 'CABLE,BAT NEG'. */
const headRule = new RegExp([
  '(^|[|;:-] )((?:(?:[a-z]*\\d[a-z\\d]*|replace|remove|and|&|clean|check|service|the|left|right|front|rear|upper|lower|inner|outer|driver|passenger|[.]) )*)',
  `(${HEADS}(?: ${HEADS})?)`,
  '((?: (?:kit|set|sub|asm|assembly))*(?:(?: {1,6}(?:[.] )?[,-]|(?<= (?:kit|set|asm|assembly))) |-(?!(?:over|out|up|off|on|in|down|back|duty|free|less|to)(?![a-z]))))([^|;,]+)',
].join(''), 'g');
/** Nobody has pads for one of these, so there they are two things: 'rotor, brake pad'. */
const isBeside = /^(?:rotor|disc|drum|caliper|cylinder|pedal|booster|piston|hub)$/;
const LEAKS = /^ (?:leak|loss|smell|stain|residue|contamination)(?![^ ])/;

/** What a house needs. Only on the short lines of a store does it sound like a car. */
const HOUSE = [
  '(?:olive|canola|vegetable|coconut|cooking|baby|fish|corn|sunflower|peanut|sesame|avocado|castor|teak|lamp|linseed|massage|chain|bar (?:and|&) chain|(?:2|two) ?-? ?cycle|sewing machine|essential) oil',
  '(?:aaa?|9 ?v(?:olt)?|watch|hearing aid|laptop|phone|camera|tool|mower|alkaline|lithium aa|18 ?v|20 ?v)(?: size)? battery', 'battery ?,? (?:aaa?|9 ?v(?:olt)?|alkaline)', '(?<![^ ])[cd] ?(?:cell)? battery', 'battery ?,? [cd](?= (?:cell|\\d+ ?(?:pk|pack|ct)))',
  '(?:coffee|furnace|water|vacuum|pool|aquarium|humidifier|refrigerator) filter', '(?:air |furnace |hvac |ac |pleated )*filter(?=.* \\d\\dx\\d\\dx\\d)', '(?<=(?:^| )\\d\\dx\\d\\dx\\d.* )(?:air |furnace |hvac |ac |pleated )*filter',
  '(?:light |led )*bulb(?=.* (?:a19|a21|br30|br40|par38|e26|candelabra|soft white))', '(?:leather|mens|womens|dress) belt',
].join('|');

/** What hangs on a car and can be crooked, but has no wheels. */
const PANELS = '(?:head light|fog light|tail light|light|lamp|beam|door|hood|fender|bumper|trunk|deck ?lid|lid|(?:tail ?|lift ?)?gate|hatch|panel|trim|grille|camera|radar|sensor|belt|pulley|timing(?: mark)?|gear|mirror|window|glass|seat|sunroof|cover|latch|striker|hitch|exhaust|pipe)s?(?: assembly)?';

const NO_NEW = '(?= |$)(?!.* (?:replace|bought))';

/** They stand for a job all by themselves. */
const WHOLE: readonly [words: string, jobs: JobId[], how: Deed][] = [
  ['no (?:open |outstanding |safety |known |active )*(?:recall|campaign)(?: (?:found|due|reported))?', [], 'check'],
  ['(?:check(?:ed)? for|recall check|check) (?:open |outstanding |safety |any )*recall', [], 'check'],
  ['(?:safety |open |manufacturer |factory |service |field |emission )*(?:recall|campaign)|(?:safety|service|field|emission|recall) camp|camp(?= (?:# ?|no |number )?[a-z]{0,3}\\d)', ['recall'], 'mend'],
  ['lube ?(?:,|/|&|and|-)? ?(?:engine )?oil ?(?:,|/|&|and|-)* ?(?:change )?(?:(?:&|and|,|/)? ?filter)?(?: (?:replace|service))?', ['oil'], 'replace'],
  ['oil ?(?:,|/|&|and|-)* ?lube ?(?:,|/|&|and|-)* ?filter(?: (?:replace|service))?', ['oil'], 'replace'],
  ['(?:oil (?:&|and|/) lube|lof|(?:quick|express|full service|10 minute) lube)(?: (?:replace|service))?', ['oil'], 'replace'],
  ['(?:multi ?(?:- ?)?point|\\d\\d\\d? ?(?:- ?)?(?:point|pt)|courtesy|complimentary|vehicle health|health|digital(?: vehicle)?|bumper to bumper|general|visual|maintenance|full vehicle)(?: (?:multi ?(?:- ?)?point|vehicle|safety|maintenance|visual|car|courtesy|\\d\\d\\d? ?(?:- ?)?point))* (?:check|report)(?: (?:check|report|up))*', ['look-over'], 'check'],
  ['(?:mpi|mpvi|dvi)', ['look-over'], 'check'],
  ['(?:state|nys?|pa|va|tx|ma|nh|me|nc|la|mo|ut|hi|de|ri|vt|wv|annual|yearly|emission|smog|safety|vehicle safety|dot)(?: ?(?:(?:and|&|/|,) ?)?(?:state|safety|emission|smog|vehicle))* (?:check|certificate|cert)(?: sticker)?', ['inspection'], 'check'],
  ['(?:check|state) sticker', ['inspection'], 'check'],
  ['(?:check (?:wheel |the |for )*align|(?:wheel )?align check)', [], 'check'],
  ['(?:computer |high speed |dynamic )*(?:spin|road force|dynamic|computer) balance', ['wheel-balance'], 'balance'],
  ['(?<!all )season(?:al)? (?:tire |wheel )?(?:swap|change ?over|replace)', ['tire-swap'], 'swap'],
  ['(?:(?:tire|wheel) )?swap(?: (?:the|all|both|4|four|tire|wheel|from))* (?:front (?:to|and|with|for|/|&|-) rear|rear (?:to|and|with|for|/|&|-) front|side to side)', ['tire-rotation'], 'rotate'],
  // Whoever bought new ones has a line for them, and 'swapped tires for new ones' says so.
  [`(?:tire|wheel) (?:swap|(?:change|replace) ?over|changeover)${NO_NEW}`, ['tire-swap'], 'swap'],
  [`swap (?:(?:the|all|both|my|4|four|set of) )*(?:tire|wheel)(?! (?:pressure|sensor|valve|stem|mount|balance|rotate|bearing|hub|stud|lock|nut|lug|seal|speed|cylinder))${NO_NEW}`, ['tire-swap'], 'swap'],
  ['set of (?:4 |four |2 |two )?(?:replace )?tire', ['new-tires'], 'replace'],
  // Behind a comma, the word 'set' has already been taken away.
  ['(?:(?:snow|winter|summer|all season) )?tire(?: *[(,.:;-])*(?: ?set| {4,}) of (?:4|four|2|two)', ['new-tires'], 'replace'],
  ['(?:set|adjust|inflate)(?: (?:all|the|cold|both|air|correct))* pressure(?! (?:plate|regulator|relief|switch|sensor|cap|valve|line|washer))', ['tire-pressure'], 'set'],
  // Nobody tops up so much.
  [`fill (?:(?:up|with|engine|crankcase|it|the|to|new|replace) )*(?:[3-9]|1\\d)(?:\\.\\d+)? ?(?:quart|qt|liter|l) (?:of )?(?:${OILY} )*(?:oil|${VISCOSITY})`, ['oil'], 'replace'],
  // 'Set to 35/33 psi'
  ['(?:set|adjust|inflate|fill)(?: (?:all|both|each|four|4|front|rear|cold|to|at))* \\d\\d(?: ?/ ?\\d\\d)? ?pressure', ['tire-pressure'], 'set'],
  ['(?:smog|mot)(?: (?:check|test|certificate|cert))?', ['inspection'], 'check'],
  // Lead for the rims, whoever puts it there.
  ['weight(?: (?:kit|set))?(?: ?[,-])? wheel balance', [], 'check'],
  ['(?:evac|evacuate)(?: ?(?:,|&|and|/) ?(?:charge|fill|flush|recover))+', ['air-conditioning'], 'charge'],
  // This lets the air out, and the coolant stays.
  ['(?:bleed (?:(?:the|air|from|out|of) )*(?:cooling system|coolant|radiator)|(?:cooling system|coolant|radiator) bleed)', [], 'check'],
  ['(?:set|adjust|correct|corrected) (?:(?:the|front|rear|left|right|both|all|wheel) )*(?:toe|camber|caster)(?: ?(?:,|and|&|/) ?(?:toe|camber|caster))*', ['alignment'], 'align'],
  // Only wheels make an alignment.
  [`(?:${PANELS})(?: (?:and|&|/) (?:${PANELS}))* (?:(?:was|were|is|are|re|now|not|gap) )*align`, [], 'check'],
  [`align (?:(?:the|left|right|front|rear|both|all|driver|passenger|upper|lower) )*(?:${PANELS})`, [], 'check'],
];

/** Honda's codes, with what its manuals have done then. In src/core/models they stand with their pages. 6 is for cars with all-wheel drive. */
const CODES: Readonly<Record<string, readonly JobId[]>> = {
  '0': ['oil'], a: ['oil'], b: ['oil', 'brake-check', 'chassis-check', 'exhaust-check', 'cooling-check'],
  '1': ['tire-rotation'], '2': ['air-filter', 'cabin-filter'], '3': ['transmission-fluid'], '4': ['spark-plugs'], '5': ['coolant'], '6': ['axle-fluid'], '7': ['brake-fluid'],
};

/** What has one of these with it is a job for the pads of one side, or of both. */
const PADS = '(?:(?:disc|ceramic|organic|metallic|semi ?(?:- ?)?metallic) )*(?:brake|break)? ?(?:(?:disc|ceramic|organic) )?(?:pad|shoe|lining)|(?:brake|break)(?: job)?';
const DISCS = '(?:brake |break |disc )?(?:rotor|drum|disc(?! pad)|caliper)';
/** How a thing is, so nobody has said that it is new. */
const TROUBLES = 'dirty|dark|discolored|contaminated|burnt|worn|bad|weak|low|dead|leak|crack(?:s|ed|ing)?|squeal|squeak|noise|noisy|grind|grinding|shake|vibrate|vibration|pulsate|soft|fail|failed|streak|thin|old|rust|rusty|torn|broken|seized|stuck|\\d{0,2}mm|\\d+ / 32';
const STATES = `${TROUBLES}|need|needs|due|ok|okay|good|pass|passed|fine|normal|thickness|condition`;
/** In 'pads front, rear good', only the front ones are meant. */
const NEXT_SIDE = `(?:(?:and|&|/)|,(?! ?(?:front|rear) (?:${STATES})(?: |$)))`;
const SIDES = `(?:left |right |driver |passenger )?(?:front ?${NEXT_SIDE} ?rear|rear ?${NEXT_SIDE} ?front|front(?! end)|rear|all 4 wheel|all four wheel|all 4|all four|all around|both axle|4 wheel|four wheel|all wheel)`;

/** What leaves a part as old as it was. */
const HANDLED = [
  'remove|removal|(?:dis|re)connect(?:ed|ing)?|unplug(?:ged)?|unhooked|unbolted|unclipped|reseated|repositioned|relocated?|moved|lifted|raised|pull(?:ed)?|secured|(?:re)?tighten(?:ed)?|torqued|loosen(?:ed)?|released|(?:re)?routed|(?:re)?gapped|saved(?! \\d)|returned|discarded|tossed|recycled?|disposed|stored',
  'jumped|jump ?start(?:ed)?|boosted|isolated|insulated|accessed|ordered(?! (?:by|on|from|date|qty|\\d))|quoted|located|sanded|scuffed|shimmed|polished|buffed|centered|straightened|wiped|dried|oiled|sprayed|transferred|vacuumed|tapped|collected|captured|salvaged|inventoried|photographed|documented',
  '(?:took|taken?)(?= (?:[^ ,;.]+ ){0,4}(?:off|out|apart|down)(?: |$))|blown? (?:out|off)|blew|kept|found|noticed|threw|thrown',
].join('|');

const DEEDS: readonly [words: string, deed: Deed][] = [
  ['(?:check|diagnose|pressure check|load check)', 'check'],
  ['(?:topoff|add)', 'top'],
  ['(?:drain ?(?:and|&|/)? ?fill|flush ?(?:and|&|/)? ?fill|flush|drain|exchange|bleed|dnf)', 'flush'],
  ['(?:remove (?:and|&) )?replace', 'replace'],
  ['up to(?= \\d)', 'replace'],
  ['(?:reused?|same(?= (?:coolant|fluid|oil)(?! (?:type|brand|kind|spec|weight|as)(?: |$))))', 'keep'],
  ['(?:rni|reinst|reattach(?:ed)?|refit(?:ted)?|put(?= (?:[^ ,;.]+ ){0,5}back(?: |$))|back (?:on|in|together))', 'again'],
  [HANDLED, 'handle'],
  ['service', 'service'],
  ['clean', 'clean'],
  ['(?:repair|patch|rebuild|resurface|weld)', 'mend'],
  ['(?:set|adjust|inflate|fill|fill up|pump up|air up)', 'set'],
  ['(?:reset|relearn|calibrate)', 'reset'],
  ['rotate', 'rotate'],
  ['balance', 'balance'],
  ['align', 'align'],
  ['mount', 'mount'],
  ['(?:swap|changeover|put on|put|on(?= (?:[^a-z\\d ]|and )|$))', 'swap'],
  ['(?:grease|lube)', 'grease'],
  ['(?:wash|rinse)', 'wash'],
  ['charged?(?! (?:to|for|by|at|per)(?: |$))', 'charge'],
  ['(?:update|program|reflash)', 'update'],
  ['renew', 'renew'],
];

/** Of several deeds with one thing, the one that changes the most counts. */
const WEIGHT: readonly Deed[] = ['replace', 'flush', 'charge', 'mount', 'swap', 'renew', 'update', 'service', 'top', 'clean', 'grease', 'wash', 'mend', 'reset', 'set', 'check', 'again'];
/** These say nothing about how old a part is, so whatever else is named with it stays as it was, too. */
const IDLE: readonly Deed[] = ['check', 'again', 'handle', 'keep'];
/** After these it is another one than before. */
const RENEWING: readonly Deed[] = ['replace', 'swap', 'mount', 'flush'];
/** What stands in front of a list: 'Replaced: air filter, wipers'. */
const LISTING: readonly Deed[] = ['replace', 'flush', 'top'];
/** Words beside a deed that name nothing: 'and put in a new one of the same kind'. */
const NEUTRAL = /^(?:one|ones|a|an|the|it|them|both|all|same|new|set|pair|in|on|with|of|oem|unit|part|its|their|place|kind|type|old|then|back)$/;
const SKIPPED = /^(?:replace|left|right|front|rear|upper|lower|inner|outer|driver|passenger|two|three|four|five|six|eight|customers?)$/;
/** Parts that no job is about. What was done to them wasn't done to the thing before: 'tires worn, replaced clockspring'. */
const ELSE = new RegExp(`^(?:${[
  CARRIES,
  'clock ?spring|hitch|window|carpet|headliner|seat|console|dash(?:board)?|visor|actuator|hood|trunk|(?:tail|lift)gate|splash|skid|grill?e|emblem|antenna|radio|stereo|speaker|amplifier|subwoofer|alarm|horn|clock|cluster|(?:speed|od)ometer|ignition|coil|distributor|ballast|lens|(?:air)?bag|buckle|retractor|canister|injector|carburetor|pedal|manifold|resonator|converter|hanger',
  'supercharger|turbo(?:charger)?|intercooler|fan|condenser|compressor|evaporator|accumulator|drier|blower|resistor|idler|balancer|engine|motor|mount|clutch|flywheel|shifter|linkage|u-?joint|joint|bearing|hub|axle|shaft|boot|link|gear|(?:sub)?frame|crossmember|booster|rim|flap|mat|weather-?strip|trim|mou?lding|(?:sun|moon)roof|glass|fastener|rivet|hook|snorkel|liner',
  'bar|inverter|outlet|port|lighter|armrest|knob|tumbler|decal|plate|piston|crankshaft|camshaft|lifter|pushrod|rocker|sender|egr|pcv|radiator|alternator|starter|thermostat|muffler|mirror|bumper|fender|windshield|caliper|strut|shock|bushing|arm|regulator|solenoid|ecu|ecm|pcm|bcm|tcm|computer|ball|tie|rotor|drum|handle|striker|cowl|vent|filler|yoke|differential|gearbox|gauge',
].join('|')})(?:e?s)?$`);
/** Behind these words nothing is said about what it was done to. */
const ASIDE = /^(?:in|on|at|with|w|for|by|under|per|to|from|due|because|as|after|before|during|while|when|since|until|using|via|where|if|so|that|which)$/;
/** Who makes batteries, wipers, filters, tires, pads and belts. Their products have all kinds of names. */
const BRANDS = [
  'interstate|die ?hard|duralast|ever ?start|optima|exide|ac ?delco|delco|motorcraft|mopar|napa|bosch|denso|ngk|champion|autolite|rain-?x|anco|trico|valeo|sylvania|philips|michelins?|goodyears?|bridgestones?|firestones?|continentals?|pirellis?|coopers?|hankooks?|yokohamas?|falkens?|toyos?|kumhos?|nexens?|general|bf ?goodrich|uniroyals?|nittos?|nokians?|sumitomos?|dunlops?|kellys?|mastercraft|bfg',
  'wagner|raybestos|akebonos?|ebc|hawk|power ?stop|brembos?|centric|bendix|carquest|wix|fram|purolator|mann|hastings|mobil|castrol|valvoline|pennzoil|quaker|havoline|gates|dayco|aisin',
].join('|');
export const isBrand = new RegExp(`^(?:${BRANDS})$`);
/** What can stand behind a deed that is about the thing in front of it: 'Battery good, replaced last year', 'battery ok, installed Interstate'. */
const BEHIND = new RegExp(`^(?:${[
  'under|per|for|at|by|as|to|from|after|before|during|until|while|because|since|today|now|also|again|immediately|asap|completely?|successfully|properly|correctly|professionally|together|already|only|without|w|via|using|if|when|where|due|this|that|these|those|and|or|but|no|not|yes|xx|noc|test|tested|tstdrv|good',
  'customers?|cust|owner|shop|tech|technician|we|i|he|she|they|warranty|sides?|driver|passenger|front|rear|left|right|upper|lower|inner|outer|axles?|wheels?|corners?|two|three|four|five|six|eight|pcs|pieces?|qty|total|labor|parts?|hardware|clips|kits?|assembly|assemblies|blades?|refills?',
  'synthetic|conventional|blend|premium|ceramic|organic|metallic|heavy|duty|quality|grade|factory|genuine|aftermarket|original|replacement|spare|reman|remanufactured|refurbished|rebuilt|matching|fresh|better|correct|different|another|bigger|larger|smaller|high|low|mileage|output|year|month|free|size|gold|platinum|iridium|black|white|winter|summer|season|all-season|snow',
  'half|quarter|gallons?|gal|quarts?|qts?|pints?|ounces?|liters?|some|more|little|bit|few|couple|several|enough|last|full|fully|entire|whole|complete|thoroughly|twice|same|own|pair|set|type|version|brand|model',
  BRANDS, 'honda|acura|gm|chevrolet|chevy|gmc|pontiac|buick|cadillac|toyota|lexus|ford|nissan|mazda|subaru|hyundai|kia|vw|volkswagen|audi|bmw|mercedes|volvo|jeep|dodge|chrysler|ram',
].join('|')})$`);
/** Each of these is a job of its own when a shop does several of them to the same tires. */
const BESIDE: readonly Deed[] = ['rotate', 'balance', 'align'];

const whole = (words: string, flags = 'g') => new RegExp(`(?<![^ ])(?:${words})(?![^ ])`, flags);
const wholeRules = WHOLE.map(([words, jobs, how]) => ({ rule: whole(words), jobs, how }));
const thingRules = THINGS.map(([words, means]) => ({ rule: whole(words), means }));
/** 'Rebuild' and 'add' only look like it. */
const PAST = /^(?!(?:add|weld|build|rebuild)$).*(?:[ecf][do0]|[b-df-hj-np-tv-z]['’]?d|['’]d)$|^(?:set|reset|put|bled|rebuilt|built|done|swapt)$/i;
const deedRules = DEEDS.map(([words, deed]) => ({ rule: whole(words), deed }));
const [padsRule, discsRule, sideRule, bothRule, stopRule, houseRule] = [whole(PADS), whole(DISCS), whole(SIDES), whole('(?<!(?:oil|fluid|lube) (?:in|of|for|to|from) (?:(?:the|both|all) )*)(?:front ?(?:and|&|/|,) ?rear|rear ?(?:and|&|/|,) ?front)'), whole('[,;.|/:()&-]|and'), whole(HOUSE)];
const isFine = whole('ok|okay|good|pass|passed|fine|normal', '');
const [hasPads, hasState, hasTrouble, isWanted, isLow, isOil, isByTheQuart] = [
  whole('brake|break|pad|shoe', ''), whole(STATES, ''), whole(TROUBLES, ''), whole('replace (?:soon|now|today|asap|it|them|before|by|at|next|when)', ''), whole('low', ''), whole(`(?:.* )?(?:oil|${VISCOSITY})(?: .*)?`, ''), /(?<![^ ])\d+(?:\.\d+)? ?(?:quart|gallon|liter|qt|gal|oz|l|q)(?![^ ])/,
];

type Item = { from: number; to: number } & (
  /** `of`: the part whose name it carries, and where that name ends. */
  | { is: 'thing' | 'pads'; means: Meaning; of?: { means: Meaning; to: number } }
  | { is: 'whole'; jobs: readonly JobId[]; how: Deed }
  | { is: 'deed'; deed: Deed }
  | { is: 'side'; sides: readonly Side[] }
  | { is: 'stop'; mark: string }
);

const isThing = (item: Item | undefined): item is Extract<Item, { is: 'thing' | 'pads' }> => item?.is === 'thing' || item?.is === 'pads';
const markAt = (items: readonly Item[], at: number): string => {
  const item = items[at];
  return item?.is === 'stop' ? item.mark : '';
};
const joins = (item: Item | undefined): boolean => item?.is === 'stop' && /^(?:and|&|,|\/)$/.test(item.mark);

/** Everything in a line that means something, from left to right. Each word belongs to one of them only. */
const itemsOf = remembered((text: string): readonly Item[] => {
  const items: Item[] = [];
  const taken = new Uint8Array(text.length);
  const take = (rule: RegExp, make: (found: string, from: number, to: number) => { is: Item['is']; to?: number } & object) => {
    rule.lastIndex = 0;
    for (let found = rule.exec(text); found; found = rule.exec(text)) {
      const [from, to] = [found.index, found.index + found[0].length];
      if (to === from || taken.subarray(from, to).includes(1)) {
        // 'Pressure check' is gone if the pressure belongs to the tires, but the check is still there.
        rule.lastIndex = from + 1;
        continue;
      }
      const item = { from, to, ...make(found[0], from, to) } as Item;
      taken.fill(1, from, item.to);
      items.push(item);
    }
  };
  take(houseRule, () => ({ is: 'stop', mark: 'house' }));
  // Without pads, 'front and rear' are the two differentials of a car.
  take(hasPads.test(text) ? sideRule : bothRule, (found) => ({ is: 'side', sides: sidesIn(found) }));
  for (const { rule, jobs, how } of wholeRules) take(rule, () => ({ is: 'whole', jobs, how }));
  const named = (means: Meaning, from: number, to: number): { means: Meaning; to: number; of?: { means: Meaning; to: number } } => {
    if (!isRenewed(means)) return { means, to };
    const more = carriesRule.exec(text.slice(to))?.[0] ?? (means.flush || means.charge ? LEAKS.exec(text.slice(to))?.[0] : undefined);
    if (more && !taken.subarray(to, to + more.length).includes(1)) return { means: /reservoir|tank|bottle/.test(more) && means.top ? { top: means.top, set: means.top } : {}, to: to + more.length, of: { means, to } };
    return { means: /^ ?(?:$|[|(]|[a-z]*\d)/.test(text.slice(to)) && carriedRule.test(text.slice(0, from)) ? {} : means, to };
  };
  for (const { rule, means } of thingRules) take(rule, (_, from, to) => ({ is: 'thing', ...named(means, from, to) }));
  take(discsRule, () => ({ is: 'thing', means: {} }));
  take(padsRule, (_, from, to) => {
    const own = named({ replace: 'front-pads' }, from, to);
    return { is: own.means.replace ? 'pads' : 'thing', means: {}, to: own.to };
  });
  for (const { rule, deed } of deedRules) take(rule, () => ({ is: 'deed', deed }));
  take(stopRule, (mark) => ({ is: 'stop', mark }));
  return items.sort((a, b) => a.from - b.from);
});

/** The same for a line, without what only tells which one the first thing is. In 'rotors, front brakes' both of them count. */
function itemsIn(line: string, { text, at, end }: Plain): readonly Item[] {
  const items = itemsOf(text);
  const areMany = (from: number, to: number) => /[^s]s$/i.test(line.slice(at(from), end(to)));
  // 'HOSE-RR BRAKE': in the plain text, a mark between two words is gone.
  const marked = /[a-z]-[a-z]/i.test(line) ? text.replace(/(?<=[a-z]) (?=[a-z])/g, (gap, index: number) => (line.slice(end(index), at(index + 1)) === '-' ? '-' : gap)) : text;
  const heads = [text, ...(marked === text ? [] : [marked])].flatMap((words) => [...words.matchAll(headRule)]).flatMap(({ index, 0: found, 1: mark = '', 2: lead = '', 3: head = '', 5: rest = '' }) => {
    const [own, to] = [index + mark.length + lead.length, index + found.length];
    const inside = ({ from, to: last }: Item) => from >= to - rest.length && last <= to;
    return areMany(own, own + head.length) || items.some((item) => item.is === 'deed' && inside(item)) ? [] : [{ head, inside, isDone: /replace|clean|check|service/.test(lead) }];
  });
  if (heads.length === 0) return items;
  const isBrake = ({ from, to }: Item) => /^(?:brake|break)$/.test(text.slice(from, to).trim());
  return items.map((item) => {
    const over = isThing(item) && !areMany(item.from, item.to) && heads.find(({ inside }) => inside(item));
    // 'Replaced tensioner, serpentine belt' are two things as well.
    return over && (isBrake(item) || !(over.isDone || isBeside.test(over.head))) ? { is: 'thing', means: {}, from: item.from, to: item.to } : item;
  });
}

/** Whether it is about a new part or a new fluid at all. */
const isRenewed = ({ replace, named, service, flush, charge }: Meaning): boolean => Boolean(replace ?? named ?? service ?? flush ?? charge);

function sidesIn(words: string): Side[] {
  const [front, rear] = [words.includes('front'), words.includes('rear')];
  return front === rear ? ['front', 'rear'] : [front ? 'front' : 'rear'];
}

/** What a deed means for this thing. Whoever swaps or renews something has replaced it too. */
function meant({ is, means }: Extract<Item, { is: 'thing' | 'pads' }>, deed: Deed | 'named' | 'alone'): readonly JobId[] {
  if (is === 'pads') return [];
  const job = means[deed] ?? (deed === 'swap' || deed === 'renew' ? means.replace : undefined);
  return job === undefined ? [] : typeof job === 'string' ? [job] : job;
}

/** The deeds right next to a thing, going one way. 'Rotate and balance' are two of them. */
function deedsBeside(items: readonly Item[], at: number, step: 1 | -1, text: string): number[] {
  const found: number[] = [];
  for (let next = at + step; ; next += step) {
    const item = items[next];
    if (item?.is === 'side') continue;
    if (item?.is === 'deed') {
      // The thing on its other side has a better claim to it.
      if (found.length > 0 && isNextToThing(items, next, step)) return found;
      found.push(next);
    } else if (found.length === 0 || !joins(item) || !areTogether(items, next, step, text)) return found;
  }
}

/** 'Rotate & balance', but not 'replaced pump, checked': there the first deed belongs to the pump. */
function areTogether(items: readonly Item[], join: number, step: 1 | -1, text: string): boolean {
  const [one, mark, other] = [items[join - step], items[join]!, items[join + step]];
  if (one?.is !== 'deed' || other?.is !== 'deed') return false;
  const between = text.slice(Math.min(one.to, other.to), mark.from) + text.slice(mark.to, Math.max(one.from, other.from));
  return between.trim().split(' ').every((word) => word === '' || hasState.test(word));
}

function isNextToThing(items: readonly Item[], at: number, step: 1 | -1): boolean {
  let next = at + step;
  while (items[next]?.is === 'side') next += step;
  return isThing(items[next]);
}

/** Whether one of the words is a part that no job is about, before something is said about how or where. */
function namesElse(words: readonly string[]): boolean {
  const aside = words.findIndex((word) => ASIDE.test(word));
  return words.slice(0, aside === -1 ? undefined : aside).some((word) => ELSE.test(word) && !BEHIND.test(word));
}

/** What stands before a deed if a letter of 'oil' is missing. */
const UNREAD = /(?<![^ ])(?:[io]l|oi|filter) $/;

/** What a thing of its own says behind its name: 'alignment recommended'. */
const TOLD = /^ (?:(?:is|are|was|were) )?(?:recommended|suggested|declined|needed|dark|black|discolored|contaminated)(?: |$)/;

/** What was done with each thing: the places of the deeds, by the place of the thing. */
function doneWith(items: readonly Item[], text: string, isOver: (deed: Item) => boolean = () => false): Map<number, readonly number[]> {
  const done = new Map<number, readonly number[]>();
  const isBefore = new Map<number, boolean>();
  const deedAt = (at: number) => (items[at] as Extract<Item, { is: 'deed' }>).deed;
  const verbFirst = items.find((item) => item.is === 'deed' || isThing(item))?.is === 'deed';
  // 'Replaced oil filter, tires good': nobody has replaced the tires.
  const isStill = (at: number) => hasState.test(text.slice(items[at]!.to, items.slice(at + 1).find((item) => item.is === 'stop' && item.mark !== '/')?.from));
  // 'Battery tested good, replaced clockspring': that was done to something that is nothing known here.
  const hasOther = (at: number): boolean => {
    const end = items.slice(at + 1).find(({ is }) => is !== 'deed' && is !== 'side');
    if (deedAt(at) === 'check' || (end && end.is !== 'stop')) return false;
    const own = items.slice(0, at).findLast(isThing);
    const words = text.slice(items[at]!.to, end?.from).split(' ').filter((word) => word !== '' && !SKIPPED.test(word) && !NEUTRAL.test(word) && !(own && text.slice(own.from, own.to).endsWith(word)));
    // Whoever fills the reservoir tops off what is in it.
    if (!['top', 'set'].includes(deedAt(at)) && !words.some((word) => isBrand.test(word)) && namesElse(words)) return true;
    // Something worn was put right by it, whatever brand that was. Something good wasn't touched, and 'battery not charging' can be anything.
    const said = own && text.slice(own.to, items[at]!.from);
    return said !== undefined && (isFine.test(said) || COMPLAINT.test(said)) && words[0] !== undefined && /^[a-z]{3,}$/.test(words[0]) && !BEHIND.test(words[0]) && !hasState.test(words[0]);
  };
  // 'Replaced clockspring rotated tires' and 'battery tested good clockspring replaced'. A radiator is drained and filled for its coolant.
  const hasElse = (one: number, other: number) => {
    const [from, to] = [items[Math.min(one, other)]!.to, items[Math.max(one, other)]!.from];
    return namesElse(text.slice(from, to).split(' ').filter((word) => word !== '' && !SKIPPED.test(word) && !NEUTRAL.test(word) && !hasState.test(word)));
  };
  const isTold = (at: number) => isStill(at) || TOLD.test(text.slice(items[at]!.to));
  const isForElse = (deed: number, place: number, all: readonly number[]) => place > 0 && deedAt(deed) !== 'flush' && hasElse(deed, all[place - 1]!);
  // 'Filter change, rotate tires' and 'ol change with tire rotation', where nobody can read what was changed: not the tires.
  const hasOwn = (deed: number) => UNREAD.test(text.slice(0, items[deed]!.from));
  items.forEach((item, at) => {
    if (!isThing(item)) return;
    // Between two things, a deed belongs to one of them. Which one, the rest of the line tells.
    const after = deedsBeside(items, at, 1, text).filter((deed, place, all) => (!verbFirst || !isNextToThing(items, deed, 1)) && !isForElse(deed, place, all) && !(place > 0 && hasOther(deed)) && !(hasState.test(text.slice(item.to, items[deed]!.from)) && (hasOther(deed) || hasElse(at, deed))));
    // 'Installed trailer hitch battery tested good'
    const before = deedsBeside(items, at, -1, text).filter((deed, place, all) => (verbFirst || !isNextToThing(items, deed, -1)) && !isForElse(deed, place, all) && !((place > 0 || after.length > 0) && hasOwn(deed)) && !(place === 0 && (after.length > 0 || isTold(at)) && hasElse(deed, at)));
    if (before.length + after.length === 0) return;
    done.set(at, [...before, ...after]);
    isBefore.set(at, before.length > 0);
  });
  const taken = new Set([...done.values()].flat());
  const isOnlyHandled = (at: number) => done.get(at)?.every((deed) => deedAt(deed) === 'handle') === true;
  const isOnlySeen = (at: number) => done.get(at)?.every((deed) => deedAt(deed) === 'check') === true;
  // 'Removed the old battery, installed a new one', 'took out the air filter and put in a new filter' and 'tested battery, failed, replaced it'
  items.forEach((item, at) => {
    if (!isThing(item) || !(isOnlyHandled(at) || isOnlySeen(at))) return;
    const own = text.slice(item.from, item.to).split(' ').at(-1)!;
    const after = items.slice(at + 1);
    const next = after.findIndex((other) => isThing(other) || other.is === 'whole' || (other.is === 'stop' && other.mark === '.'));
    const later = after.slice(0, next === -1 ? undefined : next).flatMap((deed, place) => {
      if (deed.is !== 'deed' || !(RENEWING.includes(deed.deed) || (isOnlySeen(at) && deed.deed === 'top')) || taken.has(at + 1 + place)) return [];
      const stop = after.slice(place + 1).findIndex(({ is }) => is !== 'deed');
      const rest = text.slice(deed.to, stop === -1 ? undefined : after[place + 1 + stop]!.from);
      // 'Installed new tray' is about something else.
      return rest.split(' ').every((word) => word === '' || word === own || word === 'replace' || NEUTRAL.test(word) || (isOnlySeen(at) && word !== 'again' && (BEHIND.test(word) || !/[a-z]/.test(word)))) ? [at + 1 + place] : [];
    });
    if (later.length > 0) done.set(at, [...done.get(at)!, ...later]);
  });
  // 'Changed oil, air filter dirty, replaced': there somebody has.
  items.forEach((item, at) => {
    const [mark, deed, next] = items.slice(at + 1);
    if (!isThing(item) || (done.has(at) && !isOnlyHandled(at)) || mark?.is !== 'stop' || deed?.is !== 'deed' || !(next === undefined || next.is === 'stop') || !isStill(at)) return;
    if (text.slice(mark.to, deed.from).trim() !== '' || !isOver(deed) || hasOther(at + 2)) return;
    // 'Plugs worn, gapped and installed new set'
    const all = [at + 2];
    for (let more = at + 3; items[more]?.is === 'deed' || (joins(items[more]) && areTogether(items, more, 1, text)); more += 1) if (items[more]!.is === 'deed') all.push(more);
    done.set(at, all);
    isBefore.set(at, false);
  });
  for (const deed of [...done.values()].flat()) taken.add(deed);
  // 'Changed oil, checked fluids, tires': what was done to something unknown ends what was done before, and only looking goes on.
  // 'Replaced air filter, cabin filter and wipers', and the other way round 'pads and rotors replaced'.
  const spread = (order: readonly number[], forward: boolean) => {
    let last: readonly number[] | undefined;
    for (const at of order) {
      const item = items[at]!;
      if (item.is === 'whole' || (item.is === 'deed' && !forward) || (item.is === 'stop' && !joins(item) && (!forward || item.mark === '.'))) last = undefined;
      // 'Replaced pump and belt': both of them.
      if (forward && item.is === 'deed' && !taken.has(at)) last = item.deed === 'check' || (/^(?:and|&)$/.test(markAt(items, at + 1)) && isThing(items[at + 2]) && /^ (?:(?:the|a|both) )?[a-z]+ $/.test(text.slice(item.to, items[at + 1]!.from))) ? [at] : undefined;
      // 'Battery, belts and hoses checked': the last of them is nothing that is known here.
      if (!forward && item.is === 'deed' && !taken.has(at) && joins(items[at - 1]) && isThing(items[at - 2]) && /^ [a-z]+ (?:(?:was|were|all) )?$/.test(text.slice(items[at - 1]!.to, item.from))) last = [at];
      if (!isThing(item)) continue;
      if (!done.has(at) && last?.some((deed) => deedAt(deed) !== 'check') && isStill(at)) last = undefined;
      const fits = last?.some((deed) => item.is === 'pads' ? deedAt(deed) !== 'mend' : IDLE.includes(deedAt(deed)) || (deedAt(deed) === 'top' && item.means.flush !== undefined) || meant(item, deedAt(deed)).length > 0 || Object.keys(item.means).length === 0);
      if (done.has(at)) last = isBefore.get(at) === forward ? done.get(at) : undefined;
      else if (last && fits) {
        done.set(at, last);
        isBefore.set(at, forward);
      }
    }
  };
  const order = items.map((_, at) => at);
  spread(order, true);
  spread(order.toReversed(), false);
  // 'Performed 30k service: oil and filter, cabin and air filters' and 'Fluids changed: oil, coolant'
  const list = items.findIndex((item, at) => item.is === 'deed' && markAt(items, at + 1) === ':' && !taken.has(at)
    && (item.deed === 'service' ? /(?<![^ ])(?:did|performed|completed?|done)(?: [^ ]+){0,3} $/.test(text.slice(0, item.from)) : LISTING.includes(item.deed)));
  if (list >= 0) for (const at of order.slice(list + 2)) {
    if (markAt(items, at) === '.') break;
    const item = items[at]!;
    // 'Air filters, brake inspection': only the brakes were inspected.
    const isOwn = done.get(at)?.some((deed) => deedAt(deed) !== 'check' || deed === at + 1 || isOver(items[deed]!)) ?? false;
    if (isThing(item) && !isOwn && (item.is === 'pads' || meant(item, deedAt(list)).length > 0) && !isStill(at)) done.set(at, [list]);
  }
  // 'Air filter: replaced'. And 'Coolant DEX-COOL, topped off' says twice what was topped off.
  const used = new Set([...done.values()].flat());
  const things = order.filter((at) => isThing(items[at]) && (items[at]!.is === 'pads' || Object.keys((items[at] as { means: Meaning }).means).length > 0));
  // 'Repl. air filter', but in 'topped off fluids. rear tires 4/32' nobody has filled the tires.
  const isApart = (at: number) => at < things[0]! && /[a-z].* \. /.test(text.slice(items[at]!.to, items[things[0]!]!.from));
  // 'Trans leaking, customer to come back for service': so far away, the word can mean anything.
  const isElse = (at: number) => deedAt(at) === 'service' && !/(?<![^ ])(?:did|perform(?:ed)?|complete[d]?|done)(?: [a-z]+)? $/.test(text.slice(0, items[at]!.from)) && things.every((thing) => {
    const [one, other] = [items[Math.min(thing, at)]!, items[Math.max(thing, at)]!];
    const between = text.slice(one.to, other.from).trim();
    return between.split(' ').length > 3 || /[,;.] .*[a-z]|[a-z].* [,;.]/.test(between);
  });
  const free = order.filter((at) => items[at]!.is === 'deed' && !used.has(at) && !isApart(at) && !isElse(at) && !(at > things[0]! ? hasOther(at) : things.length > 0 && isTold(things[0]!) && hasElse(at, things[0]!)));
  const names = things.map((at) => String((items[at] as { means: Meaning }).means.named));
  const isOne = things.length === 1 || (new Set(names).size === 1 && names[0] !== 'undefined');
  if (isOne && !things.some((at) => done.has(at)) && free.length > 0 && items.every(({ is }) => is !== 'whole')) for (const at of things) done.set(at, free);
  return done;
}

/** Which side of the car the pads are on. Shops put it before them or behind. */
function sidesOf(items: readonly Item[], at: number): readonly Side[] {
  const [before, behind] = [items[at - 1], items[at + 1]];
  if (before?.is !== 'side' && behind?.is === 'side' && items[at + 2]?.is !== 'pads') return behind.sides;
  for (let next = at - 1; next >= 0; next -= 1) {
    const item = items[next]!;
    if (item.is === 'side') return item.sides;
    if (item.is === 'pads' || item.is === 'whole' || (isThing(item) && Object.keys(item.means).length > 0)) break;
  }
  for (let next = at + 1; next < items.length; next += 1) {
    const item = items[next]!;
    // 'Pads, rear shoes': this one belongs to the shoes.
    if (item.is === 'side') return items[next + 1]?.is === 'pads' ? [] : item.sides;
    if (item.is === 'pads' || item.is === 'whole') break;
  }
  // 'Front pads low, replace pads' names the same ones twice.
  const others = items.flatMap((item, place) => (item.is === 'pads' && place < at ? [place] : []));
  return others.length === 1 ? sidesOf(items, others[0]!) : [];
}

function padsIn(items: readonly Item[], at: number, deeds: readonly Deed[], text: string): { job: JobId; how: Mention['how'] }[] {
  const { from, to } = items[at]!;
  const words = text.slice(from, to);
  const isPads = /pad|shoe|lining|job/.test(words);
  const isJob = /job/.test(words);
  if (deeds.includes('replace') || deeds.includes('swap') || (isJob && !deeds.includes('check'))) return sidesOf(items, at).map((side) => ({ job: `${side}-pads`, how: 'replace' }));
  if (deeds.includes('flush') && !isPads) return [{ job: 'brake-fluid', how: 'flush' }];
  if (deeds.includes('check')) return [{ job: 'brake-check', how: 'check' }];
  return deeds.length === 0 && !hasState.test(text) ? sidesOf(items, at).map((side) => ({ job: `${side}-pads`, how: 'named' })) : [];
}

const DIGITS = '(?: ?(?:[,&/-] ?)?[1-7])';
const AHEAD = '(?:service|maintenance|minder|code|honda|acura|schedule)(?: (?:minder|code|service|maintenance|type|item|:|-))*';
const codeRules = [whole(`${AHEAD} (?<code>[ab]${DIGITS}*|0${DIGITS}+)`, ''), whole(`(?<code>[ab]${DIGITS}*) (?:service|maintenance|package|minder)`, '')];
const isHondas = whole('minder|honda|acura|code', '');

/** 'B12 service'. A letter alone may also be the name of a line, or a service of another maker. */
function codesIn(text: string): { jobs: readonly JobId[]; from: number; to: number } | null {
  const found = codeRules.map((rule) => rule.exec(text)).find((match) => match !== null);
  const code = found?.groups?.code?.replace(/[^ab\d]/g, '') ?? '';
  if (!found || new Set(code).size !== code.length) return null;
  const isHonda = isHondas.test(text);
  const rest = text.replace(found[0], ' ').replace(whole('honda|acura|service|maintenance|package|the|noc'), ' ');
  if ((code.length === 1 && /[a-z]{2}/.test(rest)) || (code.startsWith('0') && !isHonda)) return null;
  // Every maker's A and B change the oil. The rest of B is Honda's.
  const jobs = code === 'b' && !isHonda ? CODES.a! : [...code].flatMap((sign) => CODES[sign] ?? []);
  return { jobs, from: found.index, to: found.index + found[0].length };
}

/** With new tires, many shops sell all rotations to come: 'mount, balance, lifetime rotation'. */
const PROMISED = /(?<![^ ])(?:lifetime|unlimited|free)(?: (?:free|tire|wheel|balance|and|&|,|\/|repair|flat))* rotate(?![^ ])/;

/** 'Installed four new winter tires': they were bought, and not only put on for the season. */
const NEW_FOR_SEASON = /\b(?:new|bought|purchased?)\b(?:[ -]+(?!(?:and|with|for|on|to|off)\b)[\w'’/.]+){0,6}?[ -]+(?:snow|winter|summer)[ -]+(?:[\w/]+[ -]+){0,2}?(?:tires?|wheels?)\b|\b(?:snow|winter|summer) tires?\W+(?:brand )?new\b(?=\W*(?:$|[,.;(\d]))/i;

/** Where the word only counts, and nobody has set anything. But 'tires set to 35' and 'plugs set .044' */
const SETS = new RegExp([
  // 'Wiper refill'
  '(?<=(?<![^ ])(?:wiper|blade) )fill(?= |$)',
  // 'Drive belts, set', 'sold by the set'
  '(?<=, |(?:^| )(?:by the|per|one|full|complete) )set(?= of | \\||$)',
  // '2 sets'
  '(?<=(?:^|[ |])\\d{1,2} (?:\\| )?)sets?(?= )', '(?<= \\d )sets?$',
  // 'Set of pads', 'set ceramic pads'
  '(?<![^ ])sets?(?= (?:of(?! (?:4|four)\\b)|(?:(?:front|rear|brake|disc|ceramic) )*(?:pad|shoe)) )',
  // 'Front brake pad set', 'wiper blades (set)'
  '(?<=(?<![^ ])(?:pad|shoe|plug|belt|blade|wiper|filter|rotor|drum|strut|shock|hose|seal|gasket|bulb|chain|cable|wire|mat|spring|bushing|bearing|(?:front|rear) brake) (?:[(-] )?)sets?(?= |$)(?! (?:to|at|on|off|up|in|back|aside|by|per|correct|proper|\\. ?\\d|0\\.\\d))',
  '(?<=(?<![^ ])(?:tire|wheel|rim) (?:[(-] )?)sets?(?= |$)(?! (?:to|at|on|off|up|in|back|aside|by|per|correct|proper|(?:and |& )?(?:tire |air )?(?:pressure|tpms)|\\d\\d ?(?:pressure|lb|lbs|pound|/)))',
].join('|'), 'g');

/** What is wrong with a thing: 'battery not charging', 'wipers chatter', 'losing coolant'. */
const COMPLAINT = whole([
  '(?:customers?|cust|owner|he|she|they) (?:did|does|do|will)|not|no|never|won|doesn|didn|don|can|cannot|isn|wouldn|couldn|keeps?|kept|only|found|shows?|sounds?|feels?|makes?|making|gets?|getting|got|goes|going|gone|came|comes|fell|falls?|stays?|sometimes|constant(?:ly)?|intermittent(?:ly)?|occasional(?:ly)?|overnight|when|while|erratic|light|lamp|gauge|warning|fault|problem|issue|trouble|concern|complain(?:t|s)?|reads?|reading',
  'drain|discharg[a-z]*|draw|los(?:es?|ing|s|t)|corrod[a-z]*|corrosion|overcharg[a-z]*|chatter[a-z]*|skip[a-z]*|mixed|mixing|boil[a-z]*|burn[a-z]*|consum[a-z]*|smell[a-z]*|smok[a-z]*|foul(?:ed|ing)?|strip(?:s|ped|ping)?|foam[a-z]*|slip[a-z]*|jump[a-z]*|fray[a-z]*|cup(?:s|ped|ping)?|scallop[a-z]*|rub(?:s|bed|bing)?|hum(?:s|ming)?|hit|soak[a-z]*|wet|clog[a-z]*|cycl(?:es?|ing)|flicker[a-z]*|haz[ey]|yellow[a-z]*',
  'pull[a-z]*|drag[a-z]*|uneven(?:ly)?|taper[a-z]*|stick[a-z]*|jerk[a-z]*|wander[a-z]*|drift[a-z]*|loud|hot|warm|cold|spong[a-z]*|full(?= of)|cover(?:ed|ing)|bent|loose|missing|swollen|bulg[a-z]*|leaving|causing|caused|scor(?:ed|ing)|glaz[a-z]*|overheat[a-z]*|frozen|mushy|locked|locking|binding|hesitat[a-z]*|misfir[a-z]*|surg(?:es?|ing)|stall[a-z]*',
].join('|'), '');
/** What stands around a thing that was simply done: 'did the oil, rotated the tires'. */
const SIMPLY = /^(?:did|done|performed|completed|finished|gave|put|too|plus|usual|regular|routine|normal)$/;
/** Nor do these say anything against it: 'finally the wipers while I was at it', 'coolant, super long life'. */
const HARMLESS = /^(?:finally|while|was|were|went|had|took|care|time|day|myself|switched|incl|included|including|super|long|life|extended|universal|green|orange|red|blue|pink|miles?|kms?|kilometers?|odometer|dates?|codes?)$/;
/** 'Oil on belt' and 'coolant in cylinder 2': there it has no business. */
const STRAY = [/^ (?:in|into|inside|on|onto|over|under|from)(?: |$)/, /(?<![^ ])(?:with|of|in|into|on|onto|from|by) $/];

/** The jobs a line names, and what it says was done. One job can be in it more than once. */
export function mentionsIn(line: string): Mention[] {
  const plain = plainOf(line);
  const { text: words, at: beginOf, end: endOf } = plain;
  // 'Wipers adjusted' and 'tires inflated' are 'set' here as well, but those are deeds.
  const text = words.replace(SETS, (set, at: number) => (/^(?:sets?|refills?)$/i.test(line.slice(beginOf(at), endOf(at + set.length))) ? ' '.repeat(set.length) : set));
  const mentions: Mention[] = [];
  const isOver = ({ from, to }: Item) => line.slice(beginOf(from), endOf(to)).split(/[^\w'’]+/).some((word) => PAST.test(word));
  const add = (jobs: readonly JobId[], how: Mention['how'], { from, to }: { from: number; to: number }, deeds: readonly Item[] = [], isVague = false) => {
    for (const job of jobs) mentions.push({ job, how, past: deeds.some(isOver), from: beginOf(from), to: endOf(to), ...(isVague ? { isVague } : {}) });
  };
  const codes = codesIn(text);
  if (codes) add(codes.jobs, 'service', codes);
  const items = itemsIn(line, { ...plain, text }).filter(({ from, to }) => !codes || to <= codes.from || from >= codes.to);
  const done = doneWith(items, text, isOver);
  // 'Battery not charging, replaced alternator' only tells what was wrong. In 'battery, cleaned terminals' it is new.
  const isListed = (item: Item, at: number): boolean | undefined => {
    const isEnd = (one: Item, place: number) => one.is === 'stop' && (/^[,;.|:-]$/.test(one.mark) || (/^(?:and|&)$/.test(one.mark) && items[place + 1]?.is === 'deed'));
    const from = items.findLast((one, place) => place < at && isEnd(one, place))?.to ?? 0;
    const to = items.find((one, place) => place > at && isEnd(one, place))?.from ?? text.length;
    // 'Signature Service, full synthetic 5W-20' is only a name.
    const isWork = (one: Item) => one.is === 'deed' && (isOver(one) || ['replace', 'mend', 'clean', 'handle'].includes(one.deed));
    if (!items.some((one) => isWork(one) && (one.to <= from || one.from >= to))) return true;
    const [before, behind] = [text.slice(from, item.from), text.slice(item.to, to)];
    if (COMPLAINT.test(`${before} ${behind}`) || STRAY[0]!.test(behind) || STRAY[1]!.test(before)) return false;
    const words = `${before} ${behind}`.split(' ').filter((word) => /^(?:[a-z]{3,}|is)$/.test(word));
    return words.some((word) => isBrand.test(word)) || words.every((word) => BEHIND.test(word) || NEUTRAL.test(word) || SKIPPED.test(word) || SIMPLY.test(word)) || undefined;
  };
  // 'Changed the oil, cabin filter would not come off': the verb of the oil isn't the one of the filter.
  const isCarried = (item: Item, at: number): boolean => {
    const places = done.get(at) ?? [];
    if (places.length === 0 || !places.every((place) => items.slice(Math.min(place, at) + 1, Math.max(place, at)).some(isThing))) return false;
    const from = items.findLast((one, place) => place < at && one.is !== 'side')?.to ?? 0;
    const to = items.find((one, place) => place > at && one.is !== 'side')?.from ?? text.length;
    return !`${text.slice(from, item.from)} ${text.slice(item.to, to)}`.split(' ').filter((word) => /^(?:[a-z’']{3,}|is|no|i)$/.test(word)).every((word) => isBrand.test(word) || [BEHIND, NEUTRAL, SKIPPED, SIMPLY, HARMLESS].some((rule) => rule.test(word)));
  };
  const used = new Set<Item>();
  items.forEach((item, at) => {
    if (item.is === 'whole') add(item.jobs, item.how, item);
    if (!isThing(item)) return;
    const here = (done.get(at) ?? []).map((place) => items[place] as Extract<Item, { is: 'deed' }>);
    const deeds = here.map(({ deed }) => deed);
    // 'Ordered new battery': new it is, but nobody says that it is in the car.
    const isNew = ({ from, to }: Item) => to <= item.from && text.slice(to, item.from).trim() === '' && /^new$/i.test(line.slice(beginOf(from), endOf(to)));
    if (item.means === PLUGS && !/s$/i.test(line.slice(beginOf(item.from), endOf(item.to)))) return;
    if (deeds.includes('keep') || (deeds.includes('handle') && here.filter(({ deed }) => RENEWING.includes(deed)).every(isNew))) return;
    const isSure = isListed(item, at);
    if (item.is === 'pads') return padsIn(items, at, deeds, text).forEach(({ job, how }) => how !== 'named' ? add([job], how, item, here, isCarried(item, at)) : isSure !== false && add([job], how, item, [], isSure === undefined));
    for (const one of here) if (meant(item, one.deed).length > 0) used.add(one);
    const best = WEIGHT.find((deed) => deeds.includes(deed) && meant(item, deed).length > 0);
    if (best) add(meant(item, best), best === 'again' ? 'swap' : best, item, here, isCarried(item, at));
    for (const deed of BESIDE) if (deeds.includes(deed)) add(meant(item, deed), deed, item, here);
    if (deeds.length > 0) return;
    if (items.length === 1 && !/[a-z]{2}/.test(text.slice(0, item.from) + text.slice(item.to))) add(meant(item, 'alone'), 'named', item);
    // Oil by the quart says that somebody has bought it.
    if (item.means === SIZED && items.some(({ is }) => is === 'deed')) return;
    if (hasState.test(text) || (isOil.test(text.slice(item.from, item.to)) && isByTheQuart.test(text))) return;
    if (isSure !== false) add(meant(item, 'named'), 'named', item, [], isSure === undefined || item.means === EITHER);
  });
  const left = items.flatMap((item) => (item.is === 'deed' && !used.has(item) ? [item] : []));
  const has = (deed: Deed) => left.some((item) => item.deed === deed);
  const hasTires = items.some((item) => (isThing(item) ? item.means.balance !== undefined : item.is === 'whole' && item.jobs.includes('tire-swap')));
  for (const item of left) {
    // Without a word about what they were done to, these still can only mean the wheels.
    if (item.deed === 'rotate') add(['tire-rotation'], 'rotate', item, [item]);
    // 'Alignment off, replaced tie rod' doesn't say that somebody has done it.
    if (item.deed === 'align' && !(isAlignmentOff.test(text) && !/ (?:set|adjust|correct(?:ed)?|align|repair)(?= |$)/.test(text.slice(item.to)))) add(['alignment'], 'align', item, [item]);
    if (item.deed === 'mount' && has('balance')) add(['new-tires'], 'mount', item, [item]);
    if (item.deed === 'balance' && (hasTires || has('mount') || has('rotate') || has('align') || /(?<![^ ])valve stem(?![^ ])/.test(text))) add(['wheel-balance'], 'balance', item, [item]);
    // Nothing else in a car is tested under load.
    if (item.deed === 'check' && text.slice(item.from, item.to) === 'load check') add(['battery-check'], 'check', item, [item]);
  }
  // 'Drained coolant, replaced hose, refilled with same coolant'
  const kept = new Set(items.flatMap((item, at) => (isThing(item) && done.get(at)?.some((place) => (items[place] as Extract<Item, { is: 'deed' }>).deed === 'keep') ? meant(item, 'replace') : [])));
  if (kept.size > 0) return mentions.filter(({ job }) => !kept.has(job));
  const names = (job: JobId) => mentions.some((mention) => mention.job === job);
  if (names('new-tires') && PROMISED.test(text)) return mentions.filter(({ job }) => job !== 'tire-rotation');
  if (NEW_FOR_SEASON.test(respaced(line).text)) return mentions.map((mention) => (mention.job === 'tire-swap' ? { ...mention, job: 'new-tires' } : mention));
  // 'Winter tires removed, all-season tires installed'
  const isOff = items.some((item, at) => isThing(item) && item.means.swap === 'tire-swap' && done.get(at)?.every((place) => (items[place] as Extract<Item, { is: 'deed' }>).deed === 'handle'));
  if (isOff && mentions.length === 0) for (const item of left) if (item.deed === 'swap' || item.deed === 'mount' || item.deed === 'replace') add(['tire-swap'], 'swap', item, [item]);
  if (isOff && !/\b(?:new|bought)\b/i.test(respaced(line).text)) return mentions.map((mention) => (mention.job === 'new-tires' ? { ...mention, job: 'tire-swap' } : mention));
  // Whoever puts on the winter tires hasn't bought them, whatever size stands beside.
  return names('tire-swap') ? mentions.filter(({ job }) => job !== 'new-tires') : mentions;
}

/**
 * The jobs a line of a receipt or a history stands for. Rather none than a wrong one, because nobody may look it over.
 * It only knows words: whether the work was done or only recommended is up to whoever asks.
 */
export const jobsIn = (line: string): JobId[] => [...new Set(mentionsIn(line).flatMap(({ job, isVague }) => (isVague ? [] : [job])))];

/** Words that can stand beside the work and leave it as it is. */
const BESIDES = /^(?:[\s,.;&|/()-]|\b(?:and|with|of|the|all|both|each|set|pair|perform(?:ed)?|new|front|rear|left|right|engine|motor|oil|filter|wheel|tire|full|conventional|synthetic|blend|premium|standard|regular|complete|quart|[1-9]|[05]w|[1-4][05])\b)*$/;

/** Whether a line says nothing but the work. Anything else in it can be a 'no' that nobody here knows. */
export function isOnlyWork(line: string): boolean {
  const { text } = plainOf(line);
  const rest = itemsOf(text).reduce((left, { from, to }) => left.slice(0, from) + ' '.repeat(to - from) + left.slice(to), text);
  return !/[^\w\s,.;&+|/()*•·–—'’#-]|_|-\s*$/.test(line) && BESIDES.test(rest);
}

/** Then new fluid or a flush doesn't help: 'transmission slipping', 'differential noisy'. */
const BROKEN = /\b(?:nois|slip|jerk|shudder|rough|grind|whin|clunk|hesita|vibrat|worn|broken|bad\b|fail|repair|rebuil|replac|overhaul)/i;

const isAlignmentOff = /(?<![^ ])align (?:(?:is|was) )?(?:(?:off|out|bad)(?: of spec)?(?= [,;.&-]|$| and )|(?:pull|wander|drift)[a-z]*(?![^ ]))/;

/** What things in bad shape ask for: 'Air filter, dirty' is about a new one, and 'needs front brakes' about new pads. */
export function jobsWanted(line: string): JobId[] {
  const plain = plainOf(line);
  const { text } = plain;
  const items = itemsIn(line, plain);
  const done = doneWith(items, text);
  // 'Battery tested 390 CCA, replace soon'
  const isBad = hasTrouble.test(text) || isWanted.test(text);
  const wanted = items.flatMap((item, at): readonly JobId[] => {
    if (item.is === 'whole') return item.jobs;
    if (!isThing(item)) return [];
    const deeds = (done.get(at) ?? []).map((place) => (items[place] as Extract<Item, { is: 'deed' }>).deed);
    if (item.is === 'pads') {
      if (deeds.includes('flush')) return ['brake-fluid'];
      return deeds.includes('check') && !isBad ? ['brake-check'] : sidesOf(items, at).map((side): JobId => `${side}-pads`);
    }
    if (isLow.test(text) && typeof item.means.top === 'string') return [item.means.top];
    const beside = BESIDE.filter((one) => deeds.includes(one)).flatMap((one) => meant(item, one));
    if (beside.length > 0) return beside;
    const deed = WEIGHT.find((one) => one !== 'check' && deeds.includes(one) && meant(item, one).length > 0);
    const { replace, named, service, flush } = item.means;
    // Snow tires that are worn aren't about the change of season.
    if (replace === 'tire-swap' && (isBad || !deed || NEW_FOR_SEASON.test(respaced(line).text))) return ['new-tires'];
    if (deed) return meant(item, deed);
    if (deeds.length > 0 && deeds.every((one) => IDLE.includes(one) && one !== 'check') && !/(?<![^ ])(?:quoted|ordered)(?![^ ])/.test(text)) return [];
    // 'Brake fluid tested at 4% moisture, flush suggested'
    const asked = items.find((one, place) => one.is === 'deed' && one.deed !== 'check' && ![...done.values()].flat().includes(place) && meant(item, one.deed).length > 0);
    if (deeds.includes('check') && !isBad) return meant(item, asked?.is === 'deed' ? asked.deed : 'check');
    const job = replace ?? named ?? (BROKEN.test(line) ? undefined : service ?? flush) ?? [];
    return typeof job === 'string' ? [job] : job;
  });
  return [...new Set([...wanted, ...mentionsIn(line).filter(({ how }) => how === 'rotate' || how === 'align').map(({ job }) => job), ...(isAlignmentOff.test(text) ? ['alignment' as const] : [])])];
}

/** What a line is about, whatever was done to it: the battery in 'battery took a beating', and the filter in 'leaves in the filter box'. */
export function subjectsIn(line: string): { job: JobId; from: number; to: number }[] {
  const plain = plainOf(line);
  return itemsIn(line, plain).flatMap((item) => {
    if (!isThing(item)) return [];
    const { means: { named, replace }, to } = item.of ?? item;
    const job = named ?? replace;
    return typeof job === 'string' ? [{ job, from: plain.at(item.from), to: plain.end(to) }] : [];
  });
}

/** Whether a line names something of a car at all, with or without a job for it. */
export const namesPart = (line: string): boolean => itemsOf(plainOf(line).text).some((item) => isThing(item) || item.is === 'whole');

export const arePads = (line: string): boolean => mentionsIn(line).some(({ job, isVague }) => job.endsWith('-pads') && !isVague);
const SIDELESS = /\b(?:(?:brake|disc|ceramic) )*(?:pads|shoes)\b|\bbrakes\b/i;
/** Whether owners mean new pads without saying where: 'pads and rotors', 'did the brakes' */
export const namesPads = (line: string): boolean => SIDELESS.test(line) && !/\b(?:clean|lub|adjust|inspect|check|measur|sensor)/i.test(line) && !arePads(line) && arePads(line.replace(SIDELESS, 'front $&'));

/** Whether it names any part of a car, also one that no job is about: 'clockspring'. */
export const namesAnyPart = (line: string): boolean => namesPart(line) || plainOf(line).text.split(' ').some((word) => ELSE.test(word));

/** The things of a car that a line names, in plain words. */
export function partsNamed(line: string): string[] {
  const { text } = plainOf(line);
  return itemsOf(text).filter(isThing).map(({ from, to }) => text.slice(from, to));
}

/** Where they stand in it. */
export function placesNamed(line: string): { from: number; to: number }[] {
  const { text, at, end } = plainOf(line);
  return itemsOf(text).filter(isThing).map(({ from, to }) => ({ from: at(from), to: end(to) }));
}

/** Where the last thing or job of a line begins and ends. */
export function lastNamed(line: string): { from: number; to: number } | undefined {
  const all = [...placesNamed(line), ...mentionsIn(line)];
  const last = all.toSorted((a, b) => b.to - a.to)[0];
  return last && { from: Math.min(...all.filter(({ from, to }) => to > last.from && from < last.to).map(({ from }) => from)), to: last.to };
}
