import type { SupplyId } from './supplies.ts';

/** Where to buy parts. Glovebox only opens the store's own search in the browser. It asks for no prices itself. */
export interface Store {
  id: string;
  /** 'RockAuto' */
  name: string;
  /** What it is good for, in a few words: 'Large choice, ships to your door'. */
  what: string;
  /** What to do there first, so that it shows only what fits. */
  tip?: string;
  /** Of which country its shelves are: 'US'. Missing if it ships almost everywhere. */
  country?: string;
  /** Only for cars of these makes, in lower case. */
  makes?: string[];
  /** The address of its search, with the car and the part filled in as far as the store can take them. `null` if it has nothing for this. */
  link: (wanted: Wanted) => string | null;
}

/** What goes into the address. Nothing else about the car or its owner ever does. */
export interface Wanted {
  /** A model without a make can be a nickname, so it stays out of every address. */
  car: { year?: string; make?: string; model?: string };
  /** '3.4-liter V6' */
  engine?: string;
  /** 'Oil filter', or what the owner typed. */
  part: string;
  /** If it is one from supply-list.ts. With it, some stores open the right shelf instead of a search. */
  supply?: SupplyId;
  /** 'ACDelco PF47', if it is known what fits. */
  fits?: string;
}

/** Without the characters that break an address, and not endlessly long. */
const clean = (text = '') => text.slice(0, 80).replace(/\p{C}/gu, ' ').trim().replace(/\s+/g, ' ');
const asked = (...words: (string | undefined)[]) => encodeURIComponent(words.map(clean).filter(Boolean).join(' '));
/** One piece of a path: 'Silverado 1500' as 'silverado-1500' */
const piece = (text: string, gap = '-') => clean(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(' ').map(encodeURIComponent).join(gap);

const FULL: Record<string, string> = { chevy: 'Chevrolet', vw: 'Volkswagen', mercedes: 'Mercedes-Benz' };

/** The car as the stores know it, or `null` if its name doesn't say enough. */
function known({ car: { year, make, model } }: Wanted) {
  if (!year || !make || !model) return null;
  // Most stores have a hybrid as one of the engines of the plain model.
  return { year, make: FULL[make.toLowerCase()] ?? make, model: clean(model).replace(/ hybrid$/i, '') };
}
const inWords = ({ car: { year, make, model } }: Wanted) => (make && model ? `${year ?? ''} ${make} ${model}` : '');

/** 'PF47' out of 'ACDelco PF47'. Oil grades and lengths are no numbers to look for. */
const numberIn = (fits = '') => /(?:^| )((?=.*\d.*\d)(?!\d+W)[A-Z\d][A-Z\d-]{2,})$/.exec(clean(fits))?.[1];

export const STORES: readonly Store[] = [
  {
    id: 'discount-tire',
    name: 'Discount Tire',
    what: 'Tires, put on at one of its shops',
    tip: 'Compare the size with the label on the driver’s door.',
    country: 'US',
    link: (wanted) => {
      if (wanted.supply !== 'tires') return null;
      const [, width, height, wheel] = /(\d{3})\/(\d{2}) ?Z?R(\d{2})/i.exec(wanted.fits ?? '') ?? [];
      if (wheel) return `https://www.discounttire.com/fitmentresult/tires/size/${width}-${height}-${wheel}`;
      const car = known(wanted);
      return car && `https://www.discounttire.com/vehicle-tires/${piece(car.make)}/${piece(car.model)}/${piece(car.year)}`;
    },
  },
  {
    id: 'rockauto',
    name: 'RockAuto',
    what: 'Large catalog sorted by car, ships to your door',
    link: (wanted) => {
      const shelf = wanted.supply && ROCKAUTO[wanted.supply];
      if (wanted.supply && !shelf) return null;
      const number = numberIn(wanted.fits);
      if (number) return `https://www.rockauto.com/en/partsearch/?partnum=${encodeURIComponent(number)}`;
      const car = known(wanted);
      if (!car) return null;
      const engine = ROCKAUTO_ENGINES[`${inWords(wanted)} ${/\d\.\d/.exec(wanted.engine ?? '') ?? ''}`.trim().toLowerCase()];
      const page = `https://www.rockauto.com/en/catalog/${piece(car.make, '+')},${piece(car.year)},${piece(car.model, '+')}`;
      return engine && shelf ? `${page},${engine},${shelf}` : page;
    },
  },
  {
    id: 'autozone',
    name: 'AutoZone',
    what: 'Pick it up today at a store near you',
    tip: 'If it asks for your car, choose it. Then it shows only what fits.',
    country: 'US',
    link: (wanted) => {
      if (wanted.supply === 'tires') return null;
      const car = known(wanted);
      const shelf = wanted.supply && AUTOZONE[wanted.supply];
      // It writes F-150 as 'f150' and CR-V as 'crv' or 'cr-v', so only plain names are sure to be right.
      if (car && shelf && /^[a-z]+$/i.test(car.model)) return `https://www.autozone.com/${shelf}/${piece(car.make)}/${piece(car.model)}/${piece(car.year)}`;
      return `https://www.autozone.com/searchresult?searchText=${asked(inWords(wanted), wanted.part)}`;
    },
  },
  {
    id: 'oreilly',
    name: 'O’Reilly Auto Parts',
    what: 'Pick it up today at a store near you',
    tip: 'Choose your car there, so that it shows only what fits.',
    country: 'US',
    link: (wanted) => (wanted.supply === 'tires' ? null : `https://www.oreillyauto.com/search?q=${asked(inWords(wanted), wanted.part)}`),
  },
  {
    id: 'napa',
    name: 'NAPA',
    what: 'Pick it up today at a store near you',
    tip: 'Choose your car there, so that it shows only what fits.',
    country: 'US',
    // It finds less with every word more, so it gets only the part.
    link: ({ supply, part }) => (supply === 'tires' ? null : `https://www.napaonline.com/en/search?text=${asked(part)}&referer=v2`),
  },
  {
    id: 'amazon',
    name: 'Amazon',
    what: 'Many brands, ships to your door',
    tip: 'Let it filter the results by your vehicle. Otherwise it shows parts for other cars too.',
    country: 'US',
    link: (wanted) => `https://www.amazon.com/s?k=${wanted.fits ? asked(wanted.fits) : asked(inWords(wanted), wanted.part)}&i=automotive`,
  },
  {
    id: 'ebay',
    name: 'eBay',
    what: 'New and used, also for old and rare cars',
    tip: 'Each offer has a list of the cars it fits. Look for your year and engine.',
    link: (wanted) => `https://www.ebay.com/sch/6028/i.html?_nkw=${wanted.fits ? asked(wanted.fits) : asked(inWords(wanted), wanted.part)}`,
  },
  {
    id: 'gm-parts',
    name: 'GM Parts',
    what: 'Original parts, from a GM dealer',
    tip: 'Choose your car there, so that it shows only what fits.',
    country: 'US',
    makes: ['buick', 'cadillac', 'chevrolet', 'chevy', 'gmc', 'hummer', 'oldsmobile', 'pontiac', 'saturn'],
    link: ({ supply, part, fits }) => (supply === 'tires' ? null : `https://parts.gmparts.com/search?query=${asked(numberIn(fits) ?? part)}`),
  },
  {
    id: 'honda-parts',
    name: 'HondaPartsNow',
    what: 'Original Honda parts, shipped to your door',
    country: 'US',
    makes: ['honda'],
    link: ({ supply, car: { year, make, model } }) => {
      const shelf = supply && HONDA[supply];
      return year && make && model && shelf ? `https://www.hondapartsnow.com/oem-${piece(year)}-${piece(make)}-${piece(model.replaceAll('-', ' '), '_')}-${shelf}.html` : null;
    },
  },
  {
    id: 'hollander',
    name: 'Hollander',
    what: 'Used parts from junkyards, sorted by car',
    country: 'US',
    link: (wanted) => {
      const car = known(wanted);
      const shelf = wanted.supply && HOLLANDER[wanted.supply];
      return car && shelf ? `https://www.hollanderparts.com/used-auto-parts/${piece(car.year)}/${piece(car.make)}/${piece(car.model)}/${shelf}` : null;
    },
  },
];

/** The group, the kind of part and its number in the catalog of RockAuto. It has nothing for what is missing here. */
const ROCKAUTO: Partial<Record<SupplyId, string>> = {
  'oil-filter': 'engine,oil+filter,5340',
  'drain-washer': 'engine,oil+drain+plug+gasket,5428',
  coolant: 'cooling+system,coolant+/+antifreeze,11393',
  'brake-fluid': 'brake+&+wheel+hub,brake+fluid,11389',
  'transmission-fluid': 'transmission-automatic,transmission+fluid,11387',
  'steering-fluid': 'steering,power+steering+fluid,11395',
  'axle-fluid': 'drivetrain,gear+oil,11394',
  'transfer-fluid': 'drivetrain,transfer+case+fluid,14226',
  'air-filter': 'fuel+&+air,air+filter,6192',
  'cabin-filter': 'heat+&+air+conditioning,cabin+air+filter,6832',
  'fuel-filter': 'fuel+&+air,fuel+filter,6200',
  'spark-plugs': 'ignition,spark+plug,7212',
  'ignition-coil': 'ignition,ignition+coil,7060',
  'drive-belt': 'belt+drive,belt,8900',
  'belt-tensioner': 'belt+drive,belt+tensioner,11659',
  'timing-belt': 'engine,timing+belt,5716',
  'crank-sensor': 'ignition,crankshaft+position+sensor,7196',
  'cam-sensor': 'ignition,camshaft+position+sensor,7192',
  'valve-timing-solenoid': 'engine,variable+valve+timing+(vvt)+solenoid+/+actuator,12910',
  'knock-sensor': 'exhaust+&+emission,knock+/+detonation+sensor,5108',
  'oil-sensor': 'electrical-switch+&+relay,oil+pressure+sender+/+switch,4588',
  'air-flow-sensor': 'exhaust+&+emission,mass+air+flow+(maf)+sensor,5128',
  'throttle-body': 'fuel+&+air,throttle+body,6472',
  'intake-gasket': 'engine,intake+manifold+gasket,5424',
  'pressure-sensor': 'exhaust+&+emission,manifold+pressure+(map)+sensor,11207',
  'gas-cap': 'fuel+&+air,fuel+tank+cap,5900',
  'fuel-pump': 'fuel+&+air,fuel+pump+&+housing+assembly,10147',
  'fuel-injector': 'fuel+&+air,fuel+injector,6224',
  'purge-valve': 'exhaust+&+emission,vapor+canister+purge+valve+/+solenoid,4936',
  'vapor-canister': 'exhaust+&+emission,vapor+canister,5180',
  'front-oxygen-sensor': 'exhaust+&+emission,oxygen+(o2)+sensor,5132',
  'rear-oxygen-sensor': 'exhaust+&+emission,oxygen+(o2)+sensor,5132',
  'catalytic-converter': 'exhaust+&+emission,catalytic+converter,5808',
  muffler: 'exhaust+&+emission,muffler,5872',
  'recirculation-valve': 'exhaust+&+emission,egr+valve,4968',
  thermostat: 'cooling+system,thermostat,2200',
  'coolant-sensor': 'cooling+system,temperature+sender+/+sensor,4748',
  'water-pump': 'cooling+system,water+pump,2208',
  radiator: 'cooling+system,radiator,2172',
  'radiator-hose': 'cooling+system,radiator+hose,10068',
  'coolant-tank': 'cooling+system,coolant+reservoir,10457',
  'cooling-fan': 'cooling+system,radiator+fan+assembly,2181',
  battery: 'electrical,battery,2476',
  'battery-terminals': 'electrical,battery+terminal,154',
  alternator: 'electrical,alternator+/+generator,2412',
  starter: 'electrical,starter+motor,4152',
  fuses: 'electrical,fuse,2676',
  'headlight-bulb': 'electrical-bulb+&+socket,headlamp+bulb,11701',
  'front-signal-bulb': 'electrical-bulb+&+socket,turn+signal+lamp+bulb,13675',
  'taillight-bulb': 'electrical-bulb+&+socket,tail+lamp+bulb,13662',
  'side-marker-bulb': 'electrical-bulb+&+socket,side+marker+light+bulb,13676',
  'plate-bulb': 'electrical-bulb+&+socket,license+plate+lamp+bulb,13661',
  'front-pads': 'brake+&+wheel+hub,brake+pad,1684',
  'front-rotors': 'brake+&+wheel+hub,rotor,1896',
  'rear-pads': 'brake+&+wheel+hub,brake+pad,1684',
  'rear-rotors': 'brake+&+wheel+hub,rotor,1896',
  'brake-caliper': 'brake+&+wheel+hub,caliper,1704',
  'tire-sensor': 'wheel,tire+pressure+monitoring+system+(tpms)+sensor,12036',
  'wheel-nuts': 'wheel,lug+nut,7676',
  'wheel-speed-sensor': 'brake+&+wheel+hub,abs+wheel+speed+sensor,1912',
  'wheel-bearing': 'brake+&+wheel+hub,wheel+bearing+&+hub,1636',
  'front-struts': 'suspension,shock+/+strut,7556',
  'rear-shocks': 'suspension,shock+/+strut,7556',
  'stabilizer-links': 'suspension,sway+bar+link,7580',
  'control-arm': 'suspension,control+arm,10401',
  'tie-rod-end': 'steering,tie+rod+end,7428',
  'cv-axle': 'drivetrain,cv+axle,2288',
  'wiper-blades': 'wiper+&+washer,wiper+blade,8852',
  'rear-wiper': 'wiper+&+washer,wiper+blade,8852',
  'washer-pump': 'wiper+&+washer,washer+pump,8840',
};

/** Its numbers for the cars that have a manual here. Any other car opens one step earlier, at the choice of its engine. */
const ROCKAUTO_ENGINES: Record<string, string> = {
  '2008 pontiac torrent 3.4': '3.4l+v6,1441011',
  '2008 pontiac torrent 3.6': '3.6l+v6,1441015',
  '2026 honda civic hybrid': '2.0l+l4+electric/gas,3459115',
};

/** Its pages that already show only what fits a car. */
const AUTOZONE: Partial<Record<SupplyId, string>> = {
  'oil-filter': 'filters-and-pcv/oil-filter',
  'air-filter': 'filters-and-pcv/air-filter',
  'cabin-filter': 'filters-and-pcv/cabin-air-filter',
  'ignition-coil': 'ignition-tune-up-and-routine-maintenance/ignition-coil',
  'drive-belt': 'cooling-heating-and-climate-control/belt',
  'front-oxygen-sensor': 'engine-management/oxygen-sensor',
  'rear-oxygen-sensor': 'engine-management/oxygen-sensor',
  thermostat: 'cooling-heating-and-climate-control/thermostat',
  'water-pump': 'cooling-heating-and-climate-control/water-pump',
  'cooling-fan': 'cooling-heating-and-climate-control/radiator-fan-assembly',
  battery: 'batteries-starting-and-charging/battery',
  alternator: 'batteries-starting-and-charging/alternator',
  starter: 'batteries-starting-and-charging/starter',
  'front-pads': 'brakes-and-traction-control/brake-pads',
  'front-rotors': 'brakes-and-traction-control/brake-rotor',
  'rear-pads': 'brakes-and-traction-control/brake-pads',
  'rear-rotors': 'brakes-and-traction-control/brake-rotor',
  'wheel-bearing': 'suspension-steering-tire-and-wheel/wheel-bearing-hub-assembly-front',
  'front-struts': 'suspension-steering-tire-and-wheel/shock-strut',
  'rear-shocks': 'suspension-steering-tire-and-wheel/shock-strut-rear',
  'stabilizer-links': 'suspension-steering-tire-and-wheel/sway-bar-link',
  'control-arm': 'suspension-steering-tire-and-wheel/control-arms',
  'tie-rod-end': 'suspension-steering-tire-and-wheel/tie-rod-end',
  'cv-axle': 'drivetrain/cv-axle',
  'wiper-blades': 'ignition-tune-up-and-routine-maintenance/wiper-blade-windshield',
};

/** Its pages for one kind of part and one car. Hybrids are models of their own there. */
const HONDA: Partial<Record<SupplyId, string>> = {
  'oil-filter': 'oil_filter',
  'drain-washer': 'drain_plug_washer',
  'air-filter': 'air_filter',
  'cabin-filter': 'cabin_air_filter',
  'spark-plugs': 'spark_plug',
  'ignition-coil': 'ignition_coil',
  battery: 'car_batteries',
  'coolant-sensor': 'coolant_temperature_sensor',
  'front-pads': 'brake_pad_set',
  'rear-pads': 'brake_pad_set',
  'brake-caliper': 'brake_caliper',
  'wheel-bearing': 'wheel_bearing',
  'control-arm': 'control_arm',
  'cv-axle': 'axle_shaft',
  'wiper-blades': 'wiper_blade',
  'rear-wiper': 'wiper_blade',
};

/** Only what is worth buying used. Brakes, belts, hoses, struts and whatever else wears out stay off this list. */
const HOLLANDER: Partial<Record<SupplyId, string>> = {
  'air-flow-sensor': 'air-and-fuel/336-air-flow-meter',
  'throttle-body': 'air-and-fuel/337-throttle-body',
  'fuel-pump': 'air-and-fuel/323-fuel-pump',
  'vapor-canister': 'air-and-fuel/375-fuel-vapor-canister',
  'recirculation-valve': 'engine-accessories/608-egr',
  'ignition-coil': 'engine-accessories/610-coil-ignitor',
  radiator: 'cooling-and-heating/675-radiator',
  'coolant-tank': 'cooling-and-heating/671-coolant-reservoir',
  'cooling-fan': 'cooling-and-heating/674-radiator-fan-motor',
  alternator: 'electrical/601-alternator',
  starter: 'engine-accessories/604-starter-motor',
  'control-arm': 'suspension-steering/512-lower-control-arm-front',
  'cv-axle': 'axle/447-axle-shaft',
  'washer-pump': 'front-body/622-windshield-washer-motor',
};
