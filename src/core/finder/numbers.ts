import type { SupplyId } from './supplies.ts';

/**
 * Which part numbers fit which car. What the owner's manual names stands in src/core/models. Here is what it doesn't
 * name, each looked up in the catalog of a maker, never concluded from a similar car.
 */
export interface PartNumber {
  supply: SupplyId;
  /** Brand and number, as somebody would ask for it: 'ACDelco 17D1037CH'. */
  value: string;
  /**
   * What the manual names for it, word for word as in the model. This one is its new number then, or what another brand
   * has for it, and nothing to buy on top.
   */
  insteadOf?: string;
  /** Only for this engine, as in the model. */
  engine?: string;
  /** Only with this drive. */
  drive?: 'two-wheel' | 'four-wheel';
  /** Where it goes, if there are different ones: 'Driver’s side'. */
  where?: string;
  /**
   * How many the car takes, or how much: '6', '5.5 qt (5.2 L)'. Only for what is changed all at once, because the page
   * says '6 × …'. Of the sensors and the like, an owner needs the one that is broken.
   */
  amount?: string;
  /** What to mind when buying it, in one short sentence. */
  note?: string;
  /** For the junkyard: every car that takes this very number, as its maker lists them. The car itself is among them. */
  sharedWith?: SharedCar[];
  /** Who says so. The first one is the maker of the car or of the part. */
  sources: { name: string; url: string }[];
}

export interface SharedCar {
  make: string;
  model: string;
  /** The first and the last year. */
  from: number;
  to: number;
  /** Only with this engine, by its name. */
  engine?: string;
}

/** The day all of them were looked up. */
export const LOOKED_UP = '2026-12-28';

/** DRiV, which makes these brands, has a page for each part that lists every car it fits. */
const driv = (brand: string, code: string) => (number: string) => ({
  name: `${brand}’s catalog`, url: `https://www.drivparts.com/part-details.html?brand_code=${code}&part_number=${encodeURIComponent(number)}`,
});
const champion = driv('Champion', 'BBKH');
const felPro = driv('Fel-Pro', 'BCWV');
const monroe = driv('Monroe', 'BCZC');
const moog = driv('MOOG', 'BCCH');
const moogHub = driv('MOOG', 'FLLJ');
const wagner = driv('Wagner', 'BCSJ');
const wagnerBulb = driv('Wagner', 'BDCM');
const wagnerRadiator = driv('Wagner', 'T03454');

const AKEBONO = { name: 'Akebono’s catalog', url: 'https://akebonobrakes.mypartfinder.com/' };
const NGK = { name: 'NGK’s catalog', url: 'https://ngk.mypartfinder.com/' };
const NTK = { name: 'NTK’s catalog', url: 'https://ngk.mypartfinder.com/' };
const WIX = { name: 'WIX’s catalog', url: 'https://www.wixfilters.com/en-us/filter-finder.html' };
const wixFor = (number: string) => ({ name: 'WIX’s list of other brands’ numbers', url: `https://www2.wixfilters.com/Lookup/NewInterchangeMultiSearch.aspx?q=${number}&o=me` });
const gmb = (engine: number) => ({ name: 'GMB’s catalog', url: `https://gmb.net/catalog/?selected_year=2008&selected_make=52&selected_model=28782&selected_engine=${engine}` });
const GMB_34 = gmb(380);
const GMB_36 = gmb(5851);

// These shops turn robots away, so what they say was read in the index of a search engine and never on the page itself.
const gm = (page: string) => ({ name: 'GM’s parts store', url: `https://parts.gmparts.com/product/${page}` });
const gmGiant = (page: string) => ({ name: 'GM’s catalog at GMPartsGiant', url: `https://www.gmpartsgiant.com/${page}.html` });
const gmDirect = (page: string) => ({ name: 'GM’s catalog at GMPartsDirect', url: `https://www.gmpartsdirect.com/${page}` });
const honda = (page: string) => ({ name: 'Honda’s catalog at HondaPartsNow', url: `https://www.hondapartsnow.com/${page}.html` });
const hondaOnline = (page: string) => ({ name: 'Honda’s catalog at OEMPartsOnline', url: `https://honda.oempartsonline.com/${page}` });
const hondaConnection = (page: string) => ({ name: 'Honda’s catalog at Honda Parts Connection', url: `https://www.hondapartsconnection.com/oem-parts/${page}` });
const HONDA_STRUTS = hondaOnline('v-2026-honda-civic--hybrid-sport--2-0l-l4-electric-gas/suspension--struts-and-components');

const V6_34 = '3.4-liter V6';
const V6_36 = '3.6-liter V6';
const cars = (make: string, model: string) => (from: number, to: number, engine?: string): SharedCar => ({ make, model, from, to, ...(engine && { engine }) });
const captiva = cars('Chevrolet', 'Captiva Sport');
const equinox = cars('Chevrolet', 'Equinox');
const terrain = cars('GMC', 'Terrain');
const torrent = cars('Pontiac', 'Torrent');
const vue = cars('Saturn', 'Vue');
const xl7 = cars('Suzuki', 'XL-7');

const SAME_BRAKES = [torrent(2007, 2009), equinox(2007, 2009), vue(2008, 2010), xl7(2007, 2009), captiva(2012, 2015)];
const SAME_REAR_CALIPERS = [torrent(2007, 2009), equinox(2007, 2017), terrain(2010, 2017), vue(2008, 2010), captiva(2012, 2015)];
const SAME_FRONT_34 = [torrent(2006, 2009, V6_34), equinox(2005, 2009, V6_34), vue(2002, 2007)];
const SAME_FRONT_LINKS_36 = [torrent(2008, 2009, V6_36), equinox(2008, 2009, V6_36), equinox(2010, 2017), terrain(2010, 2017), vue(2008, 2010), xl7(2007, 2009), captiva(2012, 2015)];

const BOTH_BANKS = 'It is the same on both sides of the engine.';
const BOTH_SIDES = 'It is the same on the left and on the right.';
const NO_SPRING = 'It comes without the spring, so changing it is a job for a shop.';
const RELEARN = 'The engine may have to learn it with a scan tool.';
const WITH_BRACKET = 'It comes with its bracket.';
const WITH_HUB = 'One piece with the hub, and the same on both sides.';
const WITH_JOINT = 'The ball joint and the bushings are in it.';
const WITH_SPRING = 'Complete with the spring.';

const TORRENT: PartNumber[] = [
  { supply: 'oil-filter', value: 'ACDelco PF47E', insteadOf: 'ACDelco PF47', engine: '3.4', note: 'ACDelco sells the PF47 from the manual as PF47E today.', sources: [gm('acdelco-gm-original-equipment-oil-filter-12737092'), wixFor('PF47E')] },
  { supply: 'oil-filter', value: 'WIX 51040', insteadOf: 'ACDelco PF47', engine: '3.4', sources: [WIX, wixFor('PF47')] },
  { supply: 'oil-filter', value: 'WIX 57060', insteadOf: 'ACDelco PF48', engine: '3.6', sources: [WIX, wixFor('PF48')] },
  { supply: 'air-filter', value: 'WIX 46902', insteadOf: 'ACDelco A1627C', sources: [WIX, wixFor('A1627C')] },
  { supply: 'cabin-filter', value: 'WIX 24872', insteadOf: 'ACDelco CF137', note: 'Some stores list ACDelco CF197, which is another filter to WIX, so compare the size.', sources: [WIX, wixFor('CF137')] },
  { supply: 'transfer-fluid', value: 'ACDelco 10-4058', insteadOf: 'VERSATRAK fluid, GM 12378514', engine: '3.4', drive: 'four-wheel', sources: [gm('acdelco-gm-original-equipment-versatrak-fluid-169-oz-12378514')] },

  { supply: 'spark-plugs', value: 'NGK ITR4A15', insteadOf: 'ACDelco 41-101', engine: '3.4', note: 'Some stores list it by its stock number, 5599.', sources: [NGK] },
  { supply: 'spark-plugs', value: 'Champion 9901', insteadOf: 'ACDelco 41-990', engine: '3.6', note: 'It has the gap from the manual, 0.040 in.', sources: [champion('9901')] },
  { supply: 'ignition-coil', value: 'NGK U2081', engine: '3.4', note: 'One piece for all six cylinders.', sources: [NGK] },
  { supply: 'ignition-coil', value: 'NGK U5130', engine: '3.6', note: 'Each cylinder has its own, and a box with all six is U5130-6.', sources: [NGK] },
  { supply: 'drive-belt', value: 'GM 12576750', engine: '3.4', sources: [gmDirect('oem-parts/gm-serpentine-belt-12576750'), gmGiant('parts/gm-belt-12576750')] },
  { supply: 'drive-belt', value: 'GM 12584310', engine: '3.6', note: 'A dealer lists it as discontinued, but a store can look up another brand’s belt by it.', sources: [gmDirect('v-2008-pontiac-torrent--gxp--3-6l-v6-gas/maintenance-and-lubrication--belts-and-pulleys'), gmGiant('parts/gm-belt-12584310')] },
  { supply: 'belt-tensioner', value: 'GMB 430-2048', engine: '3.4', sources: [GMB_34] },
  { supply: 'intake-gasket', value: 'Fel-Pro MS 98003 T-1', engine: '3.4', note: 'Fel-Pro recommends new bolts, which aren’t in the box.', sources: [felPro('MS 98003 T-1')] },
  { supply: 'intake-gasket', value: 'Fel-Pro MS 96969', engine: '3.6', sources: [felPro('MS 96969')] },

  { supply: 'crank-sensor', value: 'NTK EH0408', engine: '3.4', note: RELEARN, sources: [NTK] },
  { supply: 'crank-sensor', value: 'NTK EH0406', engine: '3.6', note: RELEARN, sources: [NTK] },
  { supply: 'cam-sensor', value: 'NTK EC0320', engine: '3.4', note: RELEARN, sources: [NTK] },
  { supply: 'cam-sensor', value: 'NTK EC0332', engine: '3.6', note: 'All four are the same, and the engine may have to learn a new one with a scan tool.', sources: [NTK] },
  { supply: 'valve-timing-solenoid', value: 'NTK VV0013', engine: '3.6', note: 'All four are the same.', sources: [NTK] },
  { supply: 'knock-sensor', value: 'NTK ID0300', engine: '3.4', note: 'Both are the same.', sources: [NTK] },
  { supply: 'air-flow-sensor', value: 'NTK MG0022', engine: '3.4', note: 'It comes in its housing, and the sensor alone is MG0010.', sources: [NTK] },
  { supply: 'pressure-sensor', value: 'NTK MA0090', engine: '3.4', sources: [NTK] },
  { supply: 'pressure-sensor', value: 'NTK MA0097', engine: '3.6', sources: [NTK] },
  { supply: 'front-oxygen-sensor', value: 'NTK 21546', engine: '3.4', sources: [NTK] },
  { supply: 'front-oxygen-sensor', value: 'NTK 21575', engine: '3.6', note: BOTH_BANKS, sources: [NTK] },
  { supply: 'rear-oxygen-sensor', value: 'NTK 21568', engine: '3.4', sources: [NTK] },
  { supply: 'rear-oxygen-sensor', value: 'NTK 21571', engine: '3.6', note: BOTH_BANKS, sources: [NTK] },

  { supply: 'thermostat', value: 'ACDelco 131-204', engine: '3.4', note: 'It opens at 195 °F, and dealers know it as GM 19435095.', sources: [gm('gm-genuine-parts-engine-coolant-thermostat-19435095'), gmGiant('oem-2008-pontiac-torrent-thermostat')] },
  { supply: 'thermostat', value: 'GM 12681132', engine: '3.6', note: 'One piece with its housing.', sources: [gmGiant('oem-2008-pontiac-torrent-thermostat')] },
  { supply: 'coolant-sensor', value: 'NTK EF0075', engine: '3.4', sources: [NTK] },
  { supply: 'coolant-sensor', value: 'NTK EF0155', engine: '3.6', sources: [NTK] },
  { supply: 'water-pump', value: 'GMB 130-9700', engine: '3.4', sources: [GMB_34] },
  { supply: 'water-pump', value: 'GMB 130-5130', engine: '3.6', sources: [GMB_36] },
  { supply: 'radiator', value: 'Wagner RD1262', engine: '3.4', sources: [wagnerRadiator('RD1262')] },
  { supply: 'radiator', value: 'Wagner RD150', engine: '3.6', note: 'Hoses with quick connectors have to be new once they were off.', sources: [wagnerRadiator('RD150')] },

  { supply: 'headlight-bulb', value: 'Wagner 9008', insteadOf: 'H13', note: '9008 and H13 are two names for the same bulb.', sources: [wagnerBulb('9008')] },
  { supply: 'front-signal-bulb', value: 'Wagner 5702AK', insteadOf: '5702A', sources: [wagnerBulb('5702AK')] },
  { supply: 'plate-bulb', value: 'Wagner 194', insteadOf: '9421330', note: 'The manual only gives GM’s own number for it.', sources: [wagnerBulb('194')] },

  { supply: 'front-pads', value: 'Wagner OEX1264', note: 'Other brands’ pads for it have the same shape number, D1264.', sources: [wagner('OEX1264'), AKEBONO], sharedWith: SAME_BRAKES },
  {
    supply: 'rear-pads', value: 'Wagner OEX1275', note: 'Other brands’ pads for it have the same shape number, D1275.', sources: [wagner('OEX1275'), AKEBONO],
    sharedWith: [torrent(2006, 2009), equinox(2007, 2017), terrain(2010, 2017), vue(2008, 2010), xl7(2007, 2009), captiva(2012, 2015)],
  },
  { supply: 'front-rotors', value: 'Wagner BD126479PR', amount: '2', note: 'They are 297 mm (11.7 in) across.', sources: [wagner('BD126479PR')], sharedWith: SAME_BRAKES },
  { supply: 'rear-rotors', value: 'Wagner BD126502PR', amount: '2', note: 'They are 303 mm (11.9 in) across.', sources: [wagner('BD126502PR')], sharedWith: SAME_BRAKES },
  { supply: 'brake-caliper', value: 'Wagner CN11919SC', where: 'Front, driver’s side', note: WITH_BRACKET, sources: [wagner('CN11919SC')], sharedWith: SAME_BRAKES },
  { supply: 'brake-caliper', value: 'Wagner CN11920SC', where: 'Front, passenger’s side', note: WITH_BRACKET, sources: [wagner('CN11920SC')], sharedWith: SAME_BRAKES },
  { supply: 'brake-caliper', value: 'Wagner CN11921SC', where: 'Rear, driver’s side', note: WITH_BRACKET, sources: [wagner('CN11921SC')], sharedWith: SAME_REAR_CALIPERS },
  { supply: 'brake-caliper', value: 'Wagner CN11922SC', where: 'Rear, passenger’s side', note: WITH_BRACKET, sources: [wagner('CN11922SC')], sharedWith: SAME_REAR_CALIPERS },
  { supply: 'wheel-speed-sensor', value: 'NTK AB2029', where: 'Front', note: BOTH_SIDES, sources: [NTK] },
  { supply: 'wheel-speed-sensor', value: 'NTK AB2030', where: 'Rear', note: BOTH_SIDES, sources: [NTK] },
  { supply: 'wheel-bearing', value: 'MOOG 513276', where: 'Front', note: WITH_HUB, sources: [moogHub('513276')], sharedWith: SAME_BRAKES },
  { supply: 'wheel-bearing', value: 'MOOG 512358', where: 'Rear', note: WITH_HUB, sources: [moogHub('512358')], sharedWith: SAME_BRAKES },

  // The 3.6-liter V6 only came in the GXP, which stands lower on other springs. Monroe has no complete ones for it.
  { supply: 'front-struts', value: 'Monroe 672527', engine: '3.4', where: 'Driver’s side', note: WITH_SPRING, sources: [monroe('672527')] },
  { supply: 'front-struts', value: 'Monroe 672526', engine: '3.4', where: 'Passenger’s side', note: WITH_SPRING, sources: [monroe('672526')] },
  {
    supply: 'rear-shocks', value: 'Monroe 911258', amount: '2', sources: [monroe('911258')],
    sharedWith: [torrent(2006, 2009), equinox(2005, 2017), terrain(2010, 2017), vue(2002, 2010), xl7(2007, 2009)],
  },
  { supply: 'stabilizer-links', value: 'MOOG K80461', engine: '3.4', where: 'Front, driver’s side', sources: [moog('K80461')], sharedWith: SAME_FRONT_34 },
  { supply: 'stabilizer-links', value: 'MOOG K80460', engine: '3.4', where: 'Front, passenger’s side', sources: [moog('K80460')], sharedWith: SAME_FRONT_34 },
  {
    supply: 'stabilizer-links', value: 'MOOG K750200', engine: '3.4', where: 'Rear', note: BOTH_SIDES, sources: [moog('K750200')],
    sharedWith: [torrent(2007, 2009, V6_34), equinox(2007, 2009, V6_34), vue(2008, 2010), xl7(2007, 2009), captiva(2012, 2015)],
  },
  { supply: 'stabilizer-links', value: 'MOOG K750188', engine: '3.6', where: 'Front, driver’s side', sources: [moog('K750188')], sharedWith: SAME_FRONT_LINKS_36 },
  { supply: 'stabilizer-links', value: 'MOOG K750189', engine: '3.6', where: 'Front, passenger’s side', sources: [moog('K750189')], sharedWith: SAME_FRONT_LINKS_36 },
  {
    supply: 'stabilizer-links', value: 'MOOG K750427', engine: '3.6', where: 'Rear', note: BOTH_SIDES, sources: [moog('K750427')],
    sharedWith: [torrent(2008, 2009, V6_36), equinox(2008, 2009, V6_36), equinox(2010, 2017), terrain(2010, 2017)],
  },
  { supply: 'control-arm', value: 'MOOG RK621129', engine: '3.4', where: 'Front, driver’s side', note: WITH_JOINT, sources: [moog('RK621129')], sharedWith: SAME_FRONT_34 },
  { supply: 'control-arm', value: 'MOOG RK621136', engine: '3.4', where: 'Front, passenger’s side', note: WITH_JOINT, sources: [moog('RK621136')], sharedWith: SAME_FRONT_34 },
  {
    supply: 'tie-rod-end', value: 'MOOG ES800030', where: 'Outer', note: BOTH_SIDES, sources: [moog('ES800030')],
    sharedWith: [
      torrent(2006, 2009), equinox(2005, 2009), vue(2002, 2009), cars('Saturn', 'Ion')(2003, 2007), cars('Chevrolet', 'Cobalt')(2005, 2010), cars('Chevrolet', 'HHR')(2006, 2011),
      cars('Pontiac', 'G5')(2007, 2010), cars('Pontiac', 'Pursuit')(2005, 2006),
    ],
  },
  { supply: 'tie-rod-end', value: 'MOOG EV80443', engine: '3.4', where: 'Inner', note: BOTH_SIDES, sources: [moog('EV80443')], sharedWith: [torrent(2008, 2009, V6_34), equinox(2008, 2009, V6_34), vue(2002, 2007)] },
  {
    supply: 'tie-rod-end', value: 'MOOG EV800330', engine: '3.6', where: 'Inner', note: BOTH_SIDES, sources: [moog('EV800330')],
    sharedWith: [torrent(2008, 2009, V6_36), equinox(2008, 2009, V6_36), vue(2008, 2010), xl7(2007, 2009), captiva(2012, 2015)],
  },
];

const CIVIC_HYBRID: PartNumber[] = [
  { supply: 'oil-filter', value: 'Honda 15400-PLM-A02', sources: [honda('oem-2026-honda-civic_hybrid-oil_filter'), wixFor('15400PLMA02')] },
  { supply: 'oil-filter', value: 'WIX 57356', sources: [WIX, wixFor('15400PLMA02')] },
  { supply: 'drain-washer', value: 'Honda 94109-14000', note: 'It is the 14 mm one.', sources: [honda('oem-2026-honda-civic_hybrid-drain_plug_washer')] },
  { supply: 'air-filter', value: 'Honda 17220-6MA-J01', note: 'Other Civics of 2026 take a different one.', sources: [honda('oem-2026-honda-civic_hybrid-air_filter'), hondaOnline('oem-parts/honda-air-filter-172206maj01'), wixFor('172206MAJ01')] },
  { supply: 'air-filter', value: 'WIX WA11996', sources: [WIX, wixFor('172206MAJ01')] },
  { supply: 'cabin-filter', value: 'Honda 80291-TF3-E01', note: 'It replaced 80292-TBA-A11.', sources: [honda('oem-honda-civic_hybrid-cabin_air_filter'), wixFor('80291TF3E01')] },
  { supply: 'cabin-filter', value: 'WIX 24201', sources: [WIX, wixFor('80291TF3E01')] },
  {
    supply: 'spark-plugs', value: 'Honda 12290-6MA-J01', insteadOf: 'NGK DILZKAR7G11Y', amount: '4', note: 'It is Honda’s own number for the NGK plug in the manual.',
    sources: [honda('genuine/honda~s~plg~dilzkar7g11y~12290-6ma-j01'), hondaOnline('oem-parts/honda-spark-plug-122906maj01')],
  },
  { supply: 'ignition-coil', value: 'Honda 30520-6Y0-J02', sources: [hondaOnline('oem-parts/honda-ignition-coil-305206y0j02')] },
  { supply: 'thermostat', value: 'Honda 06193-6C1-305', sources: [honda('genuine/honda~thermostat~assy~06193-6c1-305')] },
  { supply: 'coolant-sensor', value: 'Honda 37870-RWC-A01', sources: [honda('oem-2026-honda-civic_hybrid-coolant_temperature_sensor')] },
  { supply: 'battery', value: 'Honda 31500-SB2-100M', note: 'It is group 51, and a 51R has its posts the other way around.', sources: [honda('oem-2026-honda-civic_hybrid-car_batteries')] },
  { supply: 'front-pads', value: 'Honda 45022-T50-J00', sources: [honda('oem-2026-honda-civic_hybrid-brake_pad_set'), hondaConnection('honda-front-pads-45022t50j00')] },
  { supply: 'wheel-bearing', value: 'Honda 44300-T20-A02', where: 'Front', note: 'The hub is a separate part, 44600-TBC-A00.', sources: [honda('oem-2026-honda-civic_hybrid-wheel_bearing')] },
  { supply: 'wheel-bearing', value: 'Honda 42200-T20-A01', where: 'Rear', note: 'One piece with the hub.', sources: [honda('oem-2026-honda-civic_hybrid-wheel_bearing')] },
  { supply: 'front-struts', value: 'Honda 51621-T61-A02', where: 'Sedan, driver’s side', note: NO_SPRING, sources: [HONDA_STRUTS] },
  { supply: 'front-struts', value: 'Honda 51611-T61-A02', where: 'Sedan, passenger’s side', note: NO_SPRING, sources: [HONDA_STRUTS] },
  { supply: 'front-struts', value: 'Honda 51621-T65-A02', where: 'Hatchback, driver’s side', note: NO_SPRING, sources: [HONDA_STRUTS] },
  { supply: 'front-struts', value: 'Honda 51611-T65-A02', where: 'Hatchback, passenger’s side', note: NO_SPRING, sources: [HONDA_STRUTS, hondaConnection('honda-suspension-strut-51611t65a02')] },
  { supply: 'rear-shocks', value: 'Monroe 5425', amount: '2', sources: [monroe('5425')] },
  { supply: 'wiper-blades', value: 'Honda 76620-T20-A01', where: 'Driver', note: 'It is 600 mm (24 in) long.', sources: [honda('oem-2026-honda-civic_hybrid-windshield_wiper')] },
  { supply: 'wiper-blades', value: 'Honda 76630-T20-A01', where: 'Passenger', note: 'It is 475 mm (19 in) long.', sources: [honda('oem-2026-honda-civic_hybrid-windshield_wiper')] },
  { supply: 'rear-wiper', value: 'Honda 76730-T43-003', where: 'Hatchback', note: 'It is 300 mm (12 in) long.', sources: [honda('oem-2026-honda-civic_hybrid-windshield_wiper')] },
];

/** By the name of the model in src/core/models. Of several for the same place, the owner takes one. */
export const NUMBERS: Record<string, PartNumber[]> = {
  '2008 Pontiac Torrent': TORRENT,
  '2026 Honda Civic Hybrid': CIVIC_HYBRID,
};
