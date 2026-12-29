import type { Rule } from './compare.ts';
import type { PlaceId, Problem, SystemId } from './places.ts';

/**
 * What codes and rules of thumb mean for an owner, and the usual suspects.
 *
 * To correct or add something: a code belongs to the story with the narrowest
 * range that has it, so 'P0128' beats 'P0100-P02FF' wherever it stands. Codes
 * count in hexadecimal: after P2139 comes P213A, not P2140. The suspects are
 * common causes, the easiest and cheapest to check first. They say what to
 * look at, never what to buy. When two problems are equally serious, the one
 * higher up here comes first on the page.
 */
export interface Story {
  /** Single codes and ranges: 'P0171 P2177-P2179'. */
  codes: string;
  rule?: Rule;
  /** Stories of a group are told as one, by the one that comes first here. */
  group?: string;
  /** Two to five words. */
  title: string;
  /** The title when only one cylinder is meant. */
  cylinder?: string;
  means: string;
  /** Added to `means` when a reading gave it away. */
  measured?: string;
  /** Where the car points. Of several, the first one the car has. */
  place: PlaceId | PlaceId[] | null;
  /** Where it belongs if it has no place. Several if it could be any of them, 'any' if nobody can tell. */
  system?: SystemId | SystemId[] | 'any';
  /** The most telling first. '#' is the side of the engine. */
  readings?: string[];
  suspects?: Usual[];
  driving?: Problem['driving'];
  /** One sentence. */
  note?: string;
}

type Usual = [text: string, place: PlaceId | null];

// Suspects that several stories share. One wording each, so two codes that belong together don't name the same thing twice.
const LOW_OIL: Usual = ['Low or old engine oil. Check the level', 'engine'];
const OIL_SENSOR: Usual = ['The oil pressure sensor itself', 'oil-sensor'];
const LOW_COOLANT: Usual = ['Low coolant. Check it only when the engine is cold', 'coolant-tank'];
const COOLANT_HOSE: Usual = ['Leaking or loose coolant hose', 'coolant-hoses'];
const FAN: Usual = ['Cooling fan that doesn’t start', 'fan'];
const THERMOSTAT: Usual = ['Sticking thermostat', 'thermostat'];
const WATER_PUMP: Usual = ['Worn water pump', 'engine'];
const FUSE: Usual = ['Blown fuse or bad relay', 'fuses'];
const TERMINALS: Usual = ['Loose or corroded battery terminals', 'battery'];
const WEAK_BATTERY: Usual = ['Weak battery or loose terminals', 'battery'];
const GROUND: Usual = ['Loose or rusty ground cable', 'ground'];
const ALTERNATOR: Usual = ['The alternator itself', 'alternator'];
const CONVERTER: Usual = ['The converter that charges the 12-volt battery', 'inverter'];
const DEVICE: Usual = ['Device left in the diagnostic socket', 'diagnostic-plug'];
const CONNECTOR: Usual = ['Loose or corroded connector', 'wiring'];
const COIL_CONNECTOR: Usual = ['Loose or corroded connector on an ignition coil', 'coils'];
const COIL: Usual = ['The ignition coil itself', 'coils'];
const SPARK_PLUGS: Usual = ['Worn spark plugs', 'coils'];
const INJECTOR_CONNECTOR: Usual = ['Loose or corroded connector on an injector', 'injectors'];
const CLOGGED_INJECTOR: Usual = ['Clogged fuel injector', 'injectors'];
const LEAKING_INJECTOR: Usual = ['Leaking fuel injector', 'injectors'];
const OIL_VALVE: Usual = ['Sticking or dirty oil valve of the valve timing', 'valve-timing'];
const TIMING_CHAIN: Usual = ['Stretched timing chain or worn belt', 'valve-timing'];
const INTAKE_HOSE: Usual = ['Loose or cracked hose between air filter and engine', 'intake-hose'];
const VACUUM_HOSE: Usual = ['Loose or cracked vacuum hose', 'intake-manifold'];
const VACUUM_LEAK: Usual = ['Vacuum hose that slipped off, or a leaking gasket', 'intake-manifold'];
const AIR_FLOW_DIRT: Usual = ['Dirt on the air flow sensor', 'air-flow-sensor'];
const THROTTLE_DIRT: Usual = ['Dirt in the throttle', 'throttle'];
const THROTTLE_CONNECTOR: Usual = ['Loose or corroded connector at the throttle', 'throttle'];
const LOW_FUEL: Usual = ['Almost empty tank. The gauge can be wrong', 'fuel-tank'];
const FUEL_SUPPLY: Usual = ['Weak fuel pump or clogged fuel filter', 'fuel-pump'];
const FUEL_CAP: Usual = ['Loose or cracked fuel cap', 'fuel-cap'];
const VAPOR_HOSE: Usual = ['Loose or cracked vapor hose', 'vapor-lines'];
const BLOCKED_HOSE: Usual = ['Pinched or blocked vapor hose', 'vapor-lines'];
const PURGE_VALVE: Usual = ['Sticking purge valve', 'purge-valve'];
const BLOCKED_VENT: Usual = ['Dust or spider webs in the vent', 'vapor-canister'];
const VENT_VALVE: Usual = ['Sticking vent valve', 'vapor-canister'];
const EXHAUST_LEAK: Usual = ['Leak in the exhaust near the sensors', 'exhaust-pipe'];
const GEAR_FLUID: Usual = ['Low or old transmission fluid', 'transmission'];
const GEAR_CONNECTOR: Usual = ['Loose or corroded connector at the transmission', 'transmission'];
const SHIFT_VALVE: Usual = ['Sticking shift valve', 'transmission'];
const BATTERY_VENT: Usual = ['Blocked air vent of the battery, often by the back seat', 'hybrid-battery'];
const BATTERY_CONTACTS: Usual = ['Corroded connections inside the battery', 'hybrid-battery'];
const INVERTER_COOLANT: Usual = ['Low coolant in the tank of the inverter', 'inverter'];

const sensorAt = (place: PlaceId): Usual[] => [
  ['Loose or corroded connector on the sensor', place],
  ['Damaged wire to the sensor', 'wiring'],
  ['The sensor itself', place],
];

const TRIMS = ['long_trim_#', 'short_trim_#'];
const VOLTS = ['voltage', 'plug_voltage'];
const FUEL_PRESSURE = ['fuel_rail_pressure', 'fuel_pressure'];

const MISFIRES: Problem['driving'] = {
  advice: 'soon',
  text: 'If the warning light flashes, ease off the gas right away and stop where it is safe. Misfires can ruin the catalytic converter.',
};
const HYBRID: Problem['driving'] = {
  advice: 'soon',
  text: 'Read the message in the display. Drive on only if it doesn’t tell you to stop, and then straight to a shop trained for hybrids.',
};
const CHARGING: Problem['driving'] = {
  advice: 'stop',
  text: 'If the battery isn’t being charged, the car stops once it is empty, even in traffic. Have that checked before you drive. With the battery light on, stop where it is safe.',
};

const HOT_SOON: Problem['driving'] = {
  advice: 'soon',
  text: 'If the gauge climbs or the car warns about the temperature, stop where it is safe, switch the car off and let it cool down. Driving on can ruin the engine.',
};

const FEDERAL_WARRANTY = 'In the US, this part has a federal warranty of 8 years or 80,000 miles, whichever comes first.';
const AFTER_THE_CAP = 'Some newer cars have a flap instead of a cap, and after a fix the warning light can take a few days of driving to go off.';

export const STORIES: Story[] = [
  // Engine
  {
    codes: 'P0217',
    rule: 'overheating',
    group: 'overheating',
    title: 'Engine too hot',
    means: 'The engine got hotter than it should.',
    measured: 'The coolant is at {}.',
    place: 'radiator',
    readings: ['coolant', 'oil_temperature', 'load', 'outside_temperature'],
    suspects: [LOW_COOLANT, COOLANT_HOSE, FAN, THERMOSTAT, WATER_PUMP],
    driving: {
      advice: 'stop',
      text: 'Stop, switch the car off and let it cool down. Never open the hot cooling system, and don’t drive until the cause is found.',
    },
  },
  {
    codes: 'P00B7 P2181',
    group: 'overheating',
    title: 'Engine temperature is off',
    means: 'The engine doesn’t warm up or cool down the way the computer expects.',
    place: 'thermostat',
    readings: ['coolant', 'outside_temperature', 'run_time'],
    suspects: [LOW_COOLANT, THERMOSTAT, FAN, ['The temperature sensor itself', 'coolant-sensor'], WATER_PUMP],
  },
  {
    codes: 'P0524',
    group: 'oil',
    title: 'Oil pressure too low',
    means: 'Oil keeps the moving parts of the engine apart, and the car measured too little pressure in it.',
    place: 'oil-sensor',
    readings: ['oil_temperature', 'rpm'],
    suspects: [LOW_OIL, OIL_SENSOR, ['Worn oil pump or clogged oil passages', 'engine']],
    driving: {
      advice: 'stop',
      text: 'Check the oil level before you start the engine again. If the oil light doesn’t go out within ten seconds, switch the car off at once, because without oil pressure the engine can be ruined within minutes.',
    },
  },
  {
    codes: 'P0520-P0523',
    group: 'oil',
    title: 'Oil pressure signal',
    means: 'The signal from the oil pressure sensor doesn’t look right. It may be only the sensor, but check the oil level first.',
    place: 'oil-sensor',
    readings: ['oil_temperature', 'rpm'],
    suspects: [LOW_OIL, ...sensorAt('oil-sensor').slice(0, 2), OIL_SENSOR],
  },
  {
    codes: 'P06DA-P06DE',
    group: 'oil',
    title: 'Oil pressure control',
    means: 'The computer can switch the oil pump between low and high pressure, and that doesn’t work as expected.',
    place: 'engine',
    readings: ['oil_temperature', 'rpm'],
    suspects: [LOW_OIL, ['Loose or corroded connector on the oil pump valve', 'engine'], ['Sticking oil pump valve', 'engine']],
  },
  {
    codes: 'P250A-P250F P252A-P252F P253F',
    group: 'oil',
    title: 'Oil level or age',
    means: 'The sensor for the engine oil noticed something about its level or its age.',
    place: 'engine',
    readings: ['oil_temperature'],
    suspects: [LOW_OIL, ['Loose or corroded connector on the oil level sensor', 'engine']],
  },
  {
    codes: 'P0350-P0362 P06D1 P2300-P2335',
    group: 'misfire',
    title: 'Ignition coil signal',
    means: 'The computer doesn’t see an ignition coil react as it should, so a cylinder may miss its spark.',
    place: 'coils',
    readings: ['rpm', 'load'],
    suspects: [COIL_CONNECTOR, COIL, ['Damaged wire to the coil', 'wiring']],
    driving: MISFIRES,
  },
  {
    codes: 'P0200-P0214 P021A-P021F P0261-P0296 P029A-P02C9 P02CC-P02DF P02EE-P02F9 P062D-P062E P2146-P2157 P216A-P216F P217A-P217F P268A P268C-P2696',
    group: 'misfire',
    title: 'Fuel injector signal',
    cylinder: 'Injector on cylinder #',
    means: 'The computer doesn’t see a fuel injector react as it should, so a cylinder may miss its fuel.',
    place: 'injectors',
    readings: ['rpm', ...TRIMS],
    suspects: [INJECTOR_CONNECTOR, ['Damaged wire to the injector', 'wiring'], ['The injector itself', 'injectors']],
    driving: MISFIRES,
  },
  {
    codes: 'P0263 P0266 P0269 P0272 P0275 P0278 P0281 P0284 P0287 P0290 P0293 P0296',
    group: 'misfire',
    title: 'Cylinders work unevenly',
    cylinder: 'Cylinder # works unevenly',
    means: 'All cylinders should push equally hard, and one doesn’t. The engine may shake.',
    place: 'injectors',
    readings: ['rpm', 'load', ...TRIMS],
    suspects: [INJECTOR_CONNECTOR, CLOGGED_INJECTOR, ['Worn cylinder that loses pressure', 'engine']],
  },
  {
    codes: 'P0313',
    group: 'misfire',
    title: 'Misfires with low fuel',
    means: 'The engine misfired while the tank was almost empty.',
    place: 'fuel-tank',
    readings: ['fuel_level', 'rpm', ...FUEL_PRESSURE],
    suspects: [LOW_FUEL, ['Water or dirt in the fuel', 'fuel-tank'], FUEL_SUPPLY],
    driving: MISFIRES,
  },
  {
    codes: 'P0300-P0312 P0314 P0316 P0363',
    group: 'misfire',
    title: 'Engine misfires',
    cylinder: 'Cylinder # misfires',
    means: 'The fuel in a cylinder doesn’t always burn when it should. The engine may shake or feel weak.',
    place: 'coils',
    readings: ['rpm', 'load', ...TRIMS],
    suspects: [COIL_CONNECTOR, SPARK_PLUGS, COIL, VACUUM_HOSE, CLOGGED_INJECTOR],
    driving: MISFIRES,
  },
  {
    codes: 'P0008 P0009 P0016-P0019',
    group: 'valve-timing',
    title: 'Valves out of step',
    means: 'The valves have to move in step with the pistons, and the sensors say they don’t. The chain or belt between them may have stretched or slipped.',
    place: 'valve-timing',
    readings: ['rpm', 'timing'],
    suspects: [LOW_OIL, OIL_VALVE, ['The camshaft sensor itself', 'cam-sensor'], TIMING_CHAIN],
    driving: {
      advice: 'soon',
      text: 'If the chain or belt has slipped, driving on can damage the engine. Have it checked before longer drives.',
    },
  },
  {
    codes:
      'P000A-P000D P0010-P0015 P001A-P001F P0020-P002F P003C-P003F P005A-P005D P0075-P0079 P0080-P0086 P052A-P052D P054A-P054D ' +
      'P2088-P2089 P2090-P2095 P2645-P2664 P266A-P266E P267A-P267E',
    group: 'valve-timing',
    title: 'Valve timing is off',
    means: 'The valves don’t open when the computer wants them to. Engine oil usually moves this system, so start with the oil.',
    place: 'valve-timing',
    readings: ['rpm', 'load', 'timing', 'oil_temperature'],
    suspects: [LOW_OIL, ['Loose or corroded connector on the oil valve', 'valve-timing'], OIL_VALVE, TIMING_CHAIN],
  },
  {
    codes: 'P0320-P0323 P0335-P0339 P0370-P0379 P0385-P0389',
    title: 'Crankshaft sensor signal',
    means: 'The computer can’t see clearly how the engine turns, so it may stall or not start.',
    place: 'crank-sensor',
    readings: ['rpm'],
    suspects: sensorAt('crank-sensor'),
  },
  {
    codes: 'P0315',
    title: 'Crankshaft sensor not learned',
    means: 'The computer hasn’t learned yet how this engine turns, often after a repair. Until a shop teaches it, it may not notice misfires.',
    place: 'crank-sensor',
    readings: ['rpm'],
  },
  {
    codes: 'P0340-P0349 P0365-P0369 P0390-P0394',
    title: 'Camshaft sensor signal',
    means: 'The computer can’t see clearly when the valves open, so the engine may start slowly or run rough.',
    place: 'cam-sensor',
    readings: ['rpm'],
    suspects: [...sensorAt('cam-sensor'), TIMING_CHAIN],
  },
  {
    codes: 'P0324-P0334 P033A-P033E P06B6 P06B7',
    title: 'Knock sensor signal',
    means: 'The sensor that listens for knocking doesn’t send a clear signal. The engine may hold back some power to be safe.',
    place: 'knock-sensor',
    readings: ['timing', 'load'],
    suspects: sensorAt('knock-sensor'),
  },
  {
    codes: 'P2336-P2347',
    title: 'Engine knocks',
    cylinder: 'Cylinder # knocks',
    means: 'The knock sensor hears fuel burning at the wrong moment, which wears the engine.',
    place: 'knock-sensor',
    readings: ['timing', 'load', 'coolant'],
    suspects: [
      ['Gas with a lower octane number than the car needs', 'fuel-tank'],
      LOW_COOLANT,
      ['Worn or wrong spark plugs', 'coils'],
      ['Soot built up in the cylinders', 'engine'],
    ],
  },
  {
    codes: 'P037D-P037F P0380-P0384 P064C P066A-P066F P0670-P067F P0680-P0684 P068C-P068F P069A-P069D P06B9-P06D0',
    title: 'Glow plugs',
    means: 'Diesel engines warm their cylinders with glow plugs before a cold start, and one of them doesn’t react as it should.',
    place: null,
    system: 'engine',
    readings: ['coolant', 'outside_temperature'],
    suspects: [FUSE, ['Loose or corroded connector on a glow plug', null], ['The glow plug itself', null]],
  },
  {
    codes: 'P04DB P051A-P051F P052E P052F P053A-P053C',
    title: 'Crankcase ventilation',
    means: 'Hoses lead the gases that gather inside the engine back into its intake, and something about them is off.',
    place: 'engine',
    readings: TRIMS,
    suspects: [['Loose or cracked breather hose', 'engine'], ['Sticking ventilation valve', 'engine']],
  },
  {
    codes: 'P0195-P0199 P0298',
    title: 'Oil temperature',
    means: 'The engine oil got too hot, or its temperature sensor sends a signal that doesn’t make sense.',
    place: 'engine',
    readings: ['oil_temperature', 'coolant'],
    suspects: [LOW_OIL, ...sensorAt('engine')],
  },
  {
    codes: 'P0219',
    title: 'Engine revved too high',
    means: 'The engine turned faster than it should, for example after a shift into too low a gear.',
    place: 'engine',
    readings: ['rpm'],
  },
  {
    codes: 'P0297',
    title: 'Car went too fast',
    means: 'The car went faster than its maker allows.',
    place: null,
    system: 'engine',
    readings: ['speed'],
  },
  {
    codes: 'P3400-P34FF',
    title: 'Cylinder shut-off',
    means: 'To save fuel, this engine can rest some of its cylinders, and that doesn’t work as expected. Oil moves this system, so start with the oil.',
    place: 'engine',
    readings: ['rpm', 'load', 'oil_temperature'],
    suspects: [LOW_OIL, ['Sticking oil valve of the cylinder shut-off', 'engine']],
  },

  // Cooling
  {
    codes: 'P0125 P0126 P0128',
    title: 'Engine warms up too slowly',
    means: 'The engine doesn’t get as warm as it should. It uses more fuel, and the heater may stay lukewarm.',
    place: 'thermostat',
    readings: ['coolant', 'outside_temperature', 'run_time'],
    suspects: [LOW_COOLANT, ['Thermostat stuck open', 'thermostat'], ['The temperature sensor itself', 'coolant-sensor']],
  },
  {
    codes: 'P0597-P0599',
    title: 'Thermostat circuit',
    means: 'The computer can open this thermostat with a small heater, and that circuit doesn’t react as it should.',
    place: 'thermostat',
    readings: ['coolant'],
    suspects: [
      ['Loose or corroded connector on the thermostat', 'thermostat'],
      ['Damaged wire to the thermostat', 'wiring'],
      ['The thermostat itself', 'thermostat'],
    ],
  },
  {
    codes: 'P008F P00B1-P00B6 P0115-P0119 P011A P011B P2182-P2186',
    title: 'Coolant temperature signal',
    means: 'The sensor for the engine temperature sends a signal that doesn’t make sense. The gauge may be wrong too.',
    place: 'coolant-sensor',
    readings: ['coolant', 'intake_temperature', 'outside_temperature'],
    suspects: [LOW_COOLANT, ...sensorAt('coolant-sensor')],
  },
  {
    codes: 'P0480-P0485 P0493-P0495 P0526-P0529 P0691-P0696',
    title: 'Cooling fan',
    means: 'The computer can’t run the cooling fan as it wants. The engine can get too hot in slow traffic.',
    place: 'fan',
    readings: ['coolant'],
    suspects: [FUSE, ['Loose or corroded connector at the fan', 'fan'], ['The fan motor itself', 'fan']],
    driving: HOT_SOON,
  },
  {
    codes: 'P2556-P2559 P2560',
    group: 'overheating',
    title: 'Coolant may be low',
    means: 'The sensor in the coolant tank says there is too little, or its signal doesn’t make sense.',
    place: 'coolant-tank',
    readings: ['coolant'],
    suspects: [LOW_COOLANT, COOLANT_HOSE, ['Leaking radiator', 'radiator'], ['The sensor itself', 'coolant-tank']],
    driving: {
      advice: 'soon',
      text: 'Let the engine cool down and check the level before you drive on. If coolant drips out, don’t start the engine, because it can overheat and even catch fire.',
    },
  },
  {
    codes: 'P2600-P2603 P261A-P261D P2678-P2683 P26CA-P26CC',
    title: 'Electric coolant pump',
    means: 'The computer can’t run the electric pump that moves the coolant. Without it, the engine can get too hot.',
    place: null,
    system: 'cooling',
    readings: ['coolant'],
    suspects: [FUSE, ['Loose or corroded connector at the pump', null], ['The pump itself', null]],
    driving: HOT_SOON,
  },

  // Electrical
  {
    codes: 'P0562 P0620-P0623 P0625 P0626 P063A-P063D P065A-P065C P2500-P2503',
    rule: 'not-charging',
    group: 'charging',
    title: 'Battery may not be charging',
    means: 'While the engine runs, the 12-volt battery should be charged, and that may not happen.',
    measured: 'The 12-volt system is at only {}.',
    place: ['alternator', 'inverter'],
    readings: VOLTS,
    suspects: [TERMINALS, ['Loose or worn drive belt', 'alternator'], GROUND, ALTERNATOR, CONVERTER],
    driving: CHARGING,
  },
  {
    codes: 'P0A08 P0A09 P0A10-P0A13 P0A86-P0A8F P0A94 P0AF7 P0C38-P0C41',
    group: 'charging',
    title: '12-volt charging of the hybrid',
    means: 'The big hybrid battery also charges the small 12-volt battery, through a converter, and that doesn’t work as expected.',
    place: ['inverter', 'battery'],
    readings: VOLTS,
    suspects: [TERMINALS, GROUND, CONVERTER],
    driving: CHARGING,
  },
  {
    codes: 'P0560 P0561 U3003',
    group: 'charging',
    title: 'Unsteady 12-volt supply',
    means: 'The voltage of the 12-volt system isn’t what the computer expects.',
    place: 'battery',
    readings: VOLTS,
    suspects: [TERMINALS, ['Old or empty battery', 'battery'], GROUND, ALTERNATOR, CONVERTER],
  },
  {
    codes: '',
    rule: 'low-battery',
    group: 'charging',
    title: '12-volt battery is low',
    means: 'The battery may be too weak to start the car.',
    measured: 'With the engine off it has {}, and a full one has about 12.6 V.',
    place: 'battery',
    readings: ['plug_voltage', 'voltage'],
    suspects: [
      ['Light left on, or the car stood for weeks', 'battery'],
      ['Adapter or other device left in the diagnostic socket', 'diagnostic-plug'],
      TERMINALS,
      ['Old or empty battery', 'battery'],
    ],
  },
  {
    codes: 'P0563 P2504',
    rule: 'overcharging',
    title: 'Battery gets too much voltage',
    means: 'The 12-volt battery gets more than it can take, which wears it out and can damage electronics.',
    measured: 'The 12-volt system is at {}.',
    place: ['alternator', 'inverter'],
    readings: VOLTS,
    suspects: [
      ['Battery charger or jump start shortly before', 'battery'],
      TERMINALS,
      ['Voltage regulator of the alternator', 'alternator'],
      CONVERTER,
    ],
    driving: { advice: 'soon', text: 'Have it looked at this week. If the battery is hot, swollen or smells like rotten eggs, don’t drive, because it can burst.' },
  },
  {
    codes: 'P0512 P0615-P0617',
    title: 'Starter circuit',
    means: 'The computer can’t switch the starter as it wants, so the engine may not start.',
    place: 'starter',
    system: 'electrical',
    readings: VOLTS,
    suspects: [WEAK_BATTERY, FUSE, ['The starter itself', 'starter']],
  },
  {
    codes: 'P0601-P0614 P061A-P061F P062B P062C P062F P0630-P0632 P0634 P064D-P064F P0666-P0669 P06AA-P06AF P06B8 P2610 U3000-U3002',
    title: 'Fault in the engine computer',
    means: 'The engine computer found a problem with itself or its memory. A weak battery can cause that too.',
    place: 'engine-computer',
    readings: VOLTS,
    suspects: [
      WEAK_BATTERY,
      GROUND,
      ['Moisture in the connector of the computer', 'engine-computer'],
      ['Software that needs an update', 'engine-computer'],
    ],
    note: FEDERAL_WARRANTY,
  },
  {
    codes: 'P0641-P0643 P0651-P0653 P0657-P0659 P0697-P0699 P06A3-P06A9 P06B0-P06B5 P2669-P2671 P2684-P2686',
    title: 'Power for the sensors',
    means: 'Several sensors share one power supply, and its voltage is off. Other codes may come from this one.',
    place: 'wiring',
    readings: VOLTS,
    suspects: [['Loose or corroded connector on a sensor', 'wiring'], ['Chafed wire', 'wiring'], ['Short circuit inside one of the sensors', null]],
  },
  {
    codes: 'P0685-P068B P0690 P2505-P2511 P2530-P2538 U3004-U3FFF',
    title: 'Power for the engine computer',
    means: 'The engine computer doesn’t get steady power, so the engine may stall or not start.',
    place: 'fuses',
    readings: VOLTS,
    suspects: [WEAK_BATTERY, FUSE, ['Damaged wire to the computer', 'wiring']],
  },
  {
    codes: 'U0300-U03FF',
    title: 'Software doesn’t match',
    means: 'The software of two of the car’s computers doesn’t fit together. That can happen after a repair or an update, so ask the shop that did it.',
    place: null,
    system: 'electrical',
  },
  {
    codes: 'P0600 U0000-U02FF U0400-U0FFF',
    group: 'network',
    title: 'Computers lost contact',
    means: 'The car’s computers talk to each other over shared wires, and one of them went quiet or sent something that made no sense.',
    place: 'wiring',
    readings: VOLTS,
    suspects: [WEAK_BATTERY, DEVICE, ['Blown fuse of the computer that went quiet', 'fuses'], CONNECTOR],
  },
  {
    codes: 'U1000-U2FFF',
    group: 'network',
    title: 'Link between the computers',
    means: 'The code is about how the car’s computers talk to each other, but every make uses it for something else. Look it up with your make, model and year, or ask Claude.',
    place: 'wiring',
    readings: VOLTS,
    suspects: [WEAK_BATTERY, DEVICE, CONNECTOR],
  },
  {
    codes: 'P0650',
    title: 'Warning light circuit',
    means: 'The computer can’t switch the warning light in the dashboard as it wants. The light may stay dark even if something is wrong.',
    place: null,
    system: 'electrical',
    suspects: [FUSE, ['The warning light itself', null]],
  },
  {
    codes: 'P0600-P06FF P2500-P26FF',
    title: 'Engine electronics',
    means: 'Something the engine computer switches or measures doesn’t react as expected.',
    place: 'wiring',
    readings: VOLTS,
    suspects: [CONNECTOR, FUSE],
  },

  // Air and fuel
  {
    codes: 'P2279-P2281',
    group: 'lean',
    title: 'Air leak in the intake',
    means: 'Air gets into the engine where it shouldn’t, so the mix with the fuel is off.',
    place: 'intake-hose',
    readings: [...TRIMS, 'air_flow'],
    suspects: [INTAKE_HOSE, ['Air filter box that isn’t closed properly', 'air-filter'], VACUUM_LEAK],
  },
  {
    codes: 'P2282',
    group: 'lean',
    title: 'Air leak in the intake',
    means: 'Air gets into the engine between the throttle and the valves, where it shouldn’t.',
    place: 'intake-manifold',
    readings: [...TRIMS, 'manifold_pressure', 'air_flow'],
    suspects: [VACUUM_LEAK],
  },
  {
    codes: 'P0171 P0174 P2177 P2179 P2187 P2189 P2191 P2193',
    rule: 'lean',
    group: 'lean',
    title: 'Engine runs lean',
    means: 'The engine gets more air or less fuel than it should.',
    measured: 'The computer makes up for that with {} more fuel.',
    place: 'intake-hose',
    readings: [...TRIMS, 'air_flow', 'manifold_pressure', ...FUEL_PRESSURE, 'lambda_1'],
    suspects: [INTAKE_HOSE, VACUUM_LEAK, AIR_FLOW_DIRT, FUEL_SUPPLY, CLOGGED_INJECTOR],
  },
  {
    codes: 'P0172 P0175 P2178 P2180 P2188 P2190 P2192 P2194',
    rule: 'rich',
    group: 'rich',
    title: 'Engine runs rich',
    means: 'The engine gets more fuel or less air than it should.',
    measured: 'The computer makes up for that with {} less fuel.',
    place: 'injectors',
    readings: [...TRIMS, 'air_flow', ...FUEL_PRESSURE, 'lambda_1'],
    suspects: [AIR_FLOW_DIRT, PURGE_VALVE, LEAKING_INJECTOR, ['Fuel pressure that is too high', 'fuel-line']],
  },
  {
    codes: 'P0170 P0173',
    group: 'lean',
    title: 'Fuel mixture is off',
    means: 'The mix of air and fuel is further off than the computer can make up for.',
    place: 'injectors',
    readings: [...TRIMS, 'air_flow', ...FUEL_PRESSURE],
    suspects: [INTAKE_HOSE, VACUUM_LEAK, AIR_FLOW_DIRT, FUEL_SUPPLY],
  },
  {
    codes: 'P219A-P21A1',
    title: 'Uneven fuel mixture',
    cylinder: 'Uneven mixture on cylinder #',
    means: 'Not every cylinder gets the same mix of air and fuel.',
    place: 'injectors',
    readings: TRIMS,
    suspects: [VACUUM_LEAK, CLOGGED_INJECTOR, SPARK_PLUGS, ['The oxygen sensor itself', 'front-oxygen']],
  },
  {
    codes: 'P0068 P00BC-P00BF P0100-P0104 P010A-P010F P2073 P2074',
    title: 'Air flow sensor signal',
    means: 'The sensor that measures the air for the engine sends a signal that doesn’t fit the rest.',
    place: 'air-flow-sensor',
    readings: ['air_flow', 'load', ...TRIMS],
    suspects: [
      INTAKE_HOSE,
      ['Clogged or badly seated air filter', 'air-filter'],
      AIR_FLOW_DIRT,
      ['Loose or corroded connector on the sensor', 'air-flow-sensor'],
      ['The sensor itself', 'air-flow-sensor'],
    ],
  },
  {
    codes: 'P0069 P006A P00B8 P0105-P0109 P0129 P2226-P2230',
    title: 'Air pressure signal',
    means: 'A sensor for the air pressure at the engine sends a signal that doesn’t fit the rest.',
    place: 'pressure-sensor',
    readings: ['manifold_pressure', 'outside_pressure', 'load'],
    suspects: [VACUUM_HOSE, ...sensorAt('pressure-sensor')],
  },
  {
    codes: 'P0095-P0099 P009A P00A5-P00AE P0110-P0114 P0127 P2199',
    title: 'Intake air temperature signal',
    means: 'The sensor for the temperature of the incoming air sends a signal that doesn’t make sense.',
    place: 'air-flow-sensor',
    readings: ['intake_temperature', 'outside_temperature'],
    suspects: [
      ['Connector left off after an air filter change', 'air-flow-sensor'],
      ['Damaged wire to the sensor', 'wiring'],
      ['The sensor itself', 'air-flow-sensor'],
    ],
    note: 'On many cars this sensor is part of the air flow sensor, on others it sits in the hose or the manifold.',
  },
  {
    codes: 'P0638 P0639 P2072 P2100-P2119 P2163-P2168 P2172-P2176',
    group: 'throttle',
    title: 'Throttle doesn’t follow',
    means: 'The throttle doesn’t move the way the computer wants. The car may limit its power to be safe.',
    place: 'throttle',
    readings: ['throttle', 'rpm', 'load'],
    suspects: [THROTTLE_DIRT, THROTTLE_CONNECTOR, WEAK_BATTERY, ['The throttle motor itself', 'throttle']],
  },
  {
    codes: 'P0120-P0124 P0220-P0229 P0510 P212A-P212E P2135-P2137',
    group: 'throttle',
    title: 'Throttle position signal',
    means: 'The sensors at the throttle don’t agree or don’t send a clear signal. The car may limit its power to be safe.',
    place: 'throttle',
    readings: ['throttle', 'rpm', 'load'],
    suspects: [THROTTLE_CONNECTOR, ['Damaged wire to the throttle', 'wiring'], ['The throttle sensor itself', 'throttle']],
  },
  {
    codes: 'P2120-P2129 P2130-P2134 P2138 P2139 P2140',
    title: 'Gas pedal signal',
    means: 'The sensors at the gas pedal don’t agree or don’t send a clear signal. The car may limit its power to be safe.',
    place: null,
    system: 'air',
    readings: ['throttle'],
    suspects: [['Loose or corroded connector at the pedal', null], ['Damaged wire to the pedal', 'wiring'], ['The pedal sensor itself', null]],
  },
  {
    codes: 'P0505-P0509 P050A P050D P0511 P0518 P0519',
    title: 'Idle speed is off',
    means: 'With your foot off the gas, the engine turns faster or slower than the computer wants.',
    place: 'throttle',
    readings: ['rpm', 'throttle', 'air_flow'],
    suspects: [VACUUM_HOSE, THROTTLE_DIRT, ['Sticking idle valve, on older cars', 'throttle']],
  },
  {
    codes: 'P065E P065F P0660-P0665 P2004-P200B P2010-P2019 P2020-P2023 P206E P206F P2070 P2071 P2075-P2079 P207A-P207E',
    title: 'Flaps in the intake',
    means: 'Flaps in the intake manifold guide the air into the cylinders, and they don’t move as expected.',
    place: 'intake-manifold',
    readings: ['manifold_pressure', 'rpm'],
    suspects: [VACUUM_HOSE, ['Loose or corroded connector on the flap motor', 'intake-manifold'], ['Flaps stuck with soot', 'intake-manifold']],
  },
  {
    codes:
      'P0033-P0035 P0039-P003B P0045-P004F P005E P005F P006C-P006F P007A-P007F P00A0-P00A4 P00AF P00B0 P011C P011D P012A-P012E P022A-P022F ' +
      'P0234-P023E P0240-P0250 P0299 P02CA P02CB P2261-P2263 P226B P2562-P2566 P2578 P2579 P2580-P2582 P2586-P2589 P2590',
    title: 'Turbo pressure is off',
    means: 'The turbo pushes more or less air into the engine than the computer wants, so the engine may feel weak.',
    place: null,
    system: 'air',
    readings: ['manifold_pressure', 'air_flow'],
    suspects: [
      ['Loose or cracked hose between turbo and engine', 'intake-hose'],
      ['Clogged air filter', 'air-filter'],
      ['Sticking valve at the turbo', null],
      ['The turbo itself', null],
    ],
  },
  {
    codes: 'P0093 P0094',
    group: 'fuel-pressure',
    title: 'Fuel may be leaking',
    means: 'The fuel system loses pressure as if it had a leak.',
    place: 'fuel-line',
    readings: FUEL_PRESSURE,
    suspects: [['Loose or cracked fuel line', 'fuel-line'], LEAKING_INJECTOR],
    driving: { advice: 'stop', text: 'If you smell fuel or see it drip, switch the car off and don’t drive.' },
  },
  {
    codes: 'P0001-P0004 P000E P000F P0087-P008B P0090-P0092 P009B-P009F P00B9-P00BB P018A-P018F P0190-P0194 P2283-P2296 P229A-P229D P2539 P2540-P2543',
    group: 'fuel-pressure',
    title: 'Fuel pressure is off',
    means: 'The fuel reaches the engine with too much or too little pressure, or its sensor says so.',
    place: 'fuel-pump',
    readings: [...FUEL_PRESSURE, ...TRIMS],
    suspects: [LOW_FUEL, FUEL_SUPPLY, ['The fuel pressure sensor itself', 'injectors']],
  },
  {
    codes: 'P0230-P0233 P023F P025A-P025D P0627-P0629 P062A P064A P069E P213F P2632-P2636',
    group: 'fuel-pressure',
    title: 'Fuel pump circuit',
    means: 'The computer can’t switch the fuel pump as it wants, so the engine may stall or not start.',
    place: 'fuel-pump',
    readings: FUEL_PRESSURE,
    suspects: [FUSE, ['Loose or corroded connector at the tank', 'fuel-pump'], ['The fuel pump itself', 'fuel-pump']],
  },
  {
    codes: 'P0460-P0464 P0656 P2065-P2069',
    title: 'Fuel level signal',
    means: 'The sensor in the tank sends a signal that doesn’t make sense, so the fuel gauge may be wrong.',
    place: 'fuel-tank',
    readings: ['fuel_level'],
    suspects: [['Loose or corroded connector at the tank', 'fuel-tank'], ['Sticking or worn float in the tank', 'fuel-tank']],
  },
  {
    codes: 'P0168 P0169 P0176-P0189 P2264-P2269',
    title: 'Fuel sensor signal',
    means: 'A sensor for the temperature or the makeup of the fuel noticed something, or its signal doesn’t make sense.',
    place: 'fuel-line',
    suspects: [['Old or watery fuel', 'fuel-tank'], ['Loose or corroded connector at the fuel line', 'fuel-line'], ...sensorAt('fuel-line').slice(1)],
  },
  {
    codes: 'P0000-P02FF P2000-P22FF P2A00-P2AFF',
    title: 'Fuel, air or exhaust',
    means: 'The car noticed something about its fuel, its air or its exhaust. Look the code up with your make, model and year, or ask Claude.',
    place: null,
    system: ['air', 'fuel', 'exhaust'],
    readings: TRIMS,
  },

  // Transmission
  {
    codes: 'P0218',
    group: 'transmission',
    title: 'Transmission too hot',
    means: 'The fluid in the transmission got too hot, for example from towing or steep hills.',
    place: 'transmission',
    readings: ['coolant', 'load'],
    suspects: [GEAR_FLUID, ['Blocked radiator or cooler', 'radiator']],
    driving: {
      advice: 'soon',
      text: 'If the car warns about it, stop where it is safe, shift to Park and let the engine idle until it has cooled down.',
    },
  },
  {
    codes: 'P0729-P0736 P073A-P073F P074A-P074F P076F P0780-P0784 P079A-P07B1 P0829 P0893-P0896 P2711',
    group: 'transmission',
    title: 'Gears slip or shift wrong',
    means: 'The engine and the wheels don’t turn at speeds that fit the gear.',
    place: 'transmission',
    readings: ['rpm', 'speed'],
    suspects: [GEAR_FLUID, SHIFT_VALVE, ['Worn clutches inside', 'transmission']],
  },
  {
    codes: 'P0740-P0744 P2756-P2764 P2769 P2770',
    group: 'transmission',
    title: 'Torque converter clutch',
    means: 'A clutch in the transmission saves fuel at steady speeds, and it doesn’t lock or let go as expected.',
    place: 'transmission',
    readings: ['rpm', 'speed'],
    suspects: [GEAR_FLUID, GEAR_CONNECTOR, ['Sticking clutch valve', 'transmission']],
  },
  {
    codes: 'P0745-P0779 P0785-P0789 P078A-P078E P0795-P0799 P0960-P0986 P0997-P099F P2700-P273F P2807-P2809 P280C-P2830',
    group: 'transmission',
    title: 'Shift valve in the transmission',
    means: 'Small electric valves steer the fluid that shifts the gears, and one doesn’t do what the computer wants.',
    place: 'transmission',
    readings: ['speed', 'rpm'],
    suspects: [GEAR_FLUID, GEAR_CONNECTOR, SHIFT_VALVE],
  },
  {
    codes: 'P070A-P070F P0710-P0714 P075F P088A P088B P0897 P2740-P2744 P2753-P2755',
    group: 'transmission',
    title: 'Transmission fluid',
    means: 'A sensor noticed something about the transmission fluid, such as its level or its temperature.',
    place: 'transmission',
    suspects: [GEAR_FLUID, GEAR_CONNECTOR, ['The fluid sensor itself', 'transmission']],
  },
  {
    codes: 'P0705-P0709 P0850-P0855 P2800-P2806 P280A P280B',
    group: 'transmission',
    title: 'Gear selector signal',
    means: 'The computer can’t tell for sure which gear is selected, so the car may shift oddly or not start.',
    place: 'transmission',
    suspects: [['Selector cable or sensor out of place', 'transmission'], GEAR_CONNECTOR],
  },
  {
    codes: 'P0715-P0718 P0720-P0723 P077A P077B P0791-P0794 P2745-P2752 P2765-P2768 P2784',
    group: 'transmission',
    title: 'Speed sensor in the transmission',
    means: 'The computer can’t see clearly how fast the transmission turns, so it may shift hard or stay in one gear.',
    place: 'speed-sensor',
    readings: ['speed', 'rpm'],
    suspects: sensorAt('speed-sensor'),
  },
  {
    codes: 'P0700-P09FF P2700-P29FF',
    group: 'transmission',
    title: 'Transmission reports a fault',
    means: 'The car noticed something about its transmission. A shop can often read more than a standard adapter shows.',
    place: 'transmission',
    readings: ['speed', 'rpm'],
    suspects: [GEAR_FLUID, WEAK_BATTERY, GEAR_CONNECTOR],
  },
  {
    codes: 'P0500-P0503 P2158-P2162',
    title: 'Vehicle speed signal',
    means: 'The computer can’t see clearly how fast the car is going. The speedometer or the shifting may be off.',
    place: 'speed-sensor',
    readings: ['speed'],
    suspects: sensorAt('speed-sensor'),
    note: 'Many cars have no such sensor and take their speed from the ones at the wheels.',
  },

  // Hybrid. Nothing here sends owners to the high-voltage parts.
  {
    codes: 'P0AA6-P0AAB',
    title: 'High-voltage insulation fault',
    means: 'Current from the high-voltage system may reach metal parts of the car. Keep away from the orange cables and leave this to a trained shop.',
    place: 'high-voltage-cables',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    driving: { advice: 'stop', text: 'Don’t drive until a shop that is trained for hybrids has looked at it, because it is about high voltage.' },
  },
  {
    codes: 'P0A0A-P0A0E P0B33-P0B37',
    title: 'High-voltage safety circuit',
    means: 'A safety circuit checks that the high-voltage covers and connectors are closed, and it noticed something. Leave this to a trained shop.',
    place: 'high-voltage-cables',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    driving: HYBRID,
  },
  {
    codes: 'P0A7F P0A80',
    group: 'hybrid-battery',
    title: 'Hybrid battery looks worn',
    means: 'By its own measure, the hybrid battery holds clearly less than it used to.',
    place: 'hybrid-battery',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    suspects: [BATTERY_VENT, BATTERY_CONTACTS, ['Worn battery modules', 'hybrid-battery']],
    driving: HYBRID,
    note: 'Many hybrid batteries have a warranty of 8 years or 100,000 miles, some even longer, so look yours up first.',
  },
  {
    codes:
      'P0A27-P0A29 P0A7D P0A7E P0A81-P0A85 P0A95-P0AA5 P0AAC-P0AB5 P0ABA-P0AC3 P0AC5-P0AEC P0AF8-P0AFF P0B0E-P0B32 P0B3B-P0BCB P0C30 P0C32-P0C37 P0C42-P0C4D ' +
      'P0C6E-P0C72 P0C75-P0C78 P0C7C-P0C87',
    group: 'hybrid-battery',
    title: 'Hybrid battery',
    means: 'The hybrid battery noticed something about its charge, its temperature or its connections.',
    place: 'hybrid-battery',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    suspects: [BATTERY_VENT, BATTERY_CONTACTS],
    driving: HYBRID,
  },
  {
    codes: 'P0A17-P0A1C P0A20-P0A26 P0A2A-P0A3B P0A3F-P0A77 P0A90-P0A92 P0BE5-P0C0A P0C17-P0C1A P0C4E-P0C6D',
    title: 'Electric motor',
    means: 'An electric motor or one of its sensors doesn’t do what the computer expects. Leave this to a shop that is trained for hybrids.',
    place: 'motor',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    driving: HYBRID,
  },
  {
    codes: 'P0A3C-P0A3E P0A78-P0A7A P0A7C P0AED-P0AF6 P0BCC-P0BE4 P0C0B-P0C16 P0C79-P0C7B',
    title: 'Inverter of the hybrid',
    means: 'The inverter, which feeds the electric motor, doesn’t work as expected. Leave this to a shop that is trained for hybrids.',
    place: 'inverter',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    suspects: [INVERTER_COOLANT],
    driving: HYBRID,
  },
  {
    codes: 'P0A00-P0A07 P0A93 P0B38-P0B3A P0C31 P0C73 P0C74',
    title: 'Cooling of the hybrid drive',
    means: 'The electronics of the hybrid drive have cooling of their own, and it doesn’t work as expected.',
    place: 'inverter',
    system: 'hybrid',
    readings: ['hybrid_battery'],
    suspects: [INVERTER_COOLANT, FUSE, ['Worn coolant pump of the inverter', 'inverter']],
    driving: HYBRID,
  },
  {
    codes: 'P0A0F',
    title: 'Engine failed to start',
    means: 'The hybrid drive tried to start the engine, but it didn’t run.',
    place: 'engine',
    readings: ['fuel_level', 'rpm', ...VOLTS],
    suspects: [LOW_FUEL, WEAK_BATTERY, INTAKE_HOSE, THROTTLE_DIRT, SPARK_PLUGS],
  },
  {
    codes: 'P0A00-P0EFF',
    title: 'Hybrid drive reports a fault',
    means: 'The hybrid drive noticed something. A shop that is trained for hybrids can read more than a standard adapter shows.',
    place: null,
    system: 'hybrid',
    readings: ['hybrid_battery'],
    driving: HYBRID,
  },

  // Exhaust and fuel vapor
  {
    codes: 'P0420-P0424 P0430-P0434',
    title: 'Exhaust not cleaned well enough',
    means: 'The sensor behind the catalytic converter sees exhaust that isn’t as clean as it should be.',
    place: 'catalyst',
    readings: ['rear_oxygen_#', 'front_oxygen_#', 'catalyst_#'],
    suspects: [
      EXHAUST_LEAK,
      ['The rear oxygen sensor itself', 'rear-oxygen'],
      ['Misfires or burned oil that wear the converter', 'engine'],
      ['Worn catalytic converter', 'catalyst'],
    ],
    note: FEDERAL_WARRANTY,
  },
  {
    codes: 'P200E P200F',
    title: 'Catalytic converter too hot',
    means: 'The catalytic converter got hotter than it should. Misfires can do that, because they send unburned fuel into it.',
    place: 'catalyst',
    readings: ['catalyst_#', 'rpm', 'load'],
    suspects: [COIL_CONNECTOR, SPARK_PLUGS, COIL, LEAKING_INJECTOR],
    driving: MISFIRES,
    note: FEDERAL_WARRANTY,
  },
  {
    codes:
      'P0030-P0032 P0040 P0050-P0053 P0059 P0130-P0135 P014C-P014F P0150-P0155 P015A-P015D P2195-P2198 P2231 P2234 P2237-P2256 P2297 P2298 ' +
      'P2414 P2415 P2626-P2631 P2A00 P2A03 P2A06 P2A09',
    title: 'Front oxygen sensor signal',
    means: 'The sensor in front of the catalytic converter tells the computer how to mix air and fuel, and its signal doesn’t look right.',
    place: 'front-oxygen',
    readings: ['front_oxygen_#', 'lambda_1', ...TRIMS],
    suspects: [
      ['Damaged wire or connector near the hot exhaust', 'front-oxygen'],
      ['Blown fuse of the sensor heater', 'fuses'],
      ['Leak in the exhaust ahead of the sensor', 'exhaust-manifold'],
      ['The sensor itself', 'front-oxygen'],
    ],
  },
  {
    codes:
      'P0036-P0038 P0041-P0044 P0054-P0058 P0060-P0064 P0136-P0147 P013A-P013F P014A P014B P0156-P0159 P0160-P0167 P2232 P2233 P2235 P2236 ' +
      'P2270-P2278 P2416 P2417 P2A01 P2A02 P2A04 P2A05 P2A07 P2A08 P2A10 P2A11',
    title: 'Rear oxygen sensor signal',
    means: 'The sensor behind the catalytic converter checks how well it cleans, and its signal doesn’t look right.',
    place: 'rear-oxygen',
    readings: ['rear_oxygen_#', 'catalyst_#'],
    suspects: [
      ['Damaged wire or connector near the hot exhaust', 'rear-oxygen'],
      ['Blown fuse of the sensor heater', 'fuses'],
      EXHAUST_LEAK,
      ['The sensor itself', 'rear-oxygen'],
    ],
  },
  {
    codes: 'P2096-P2099',
    title: 'Mixture behind the converter',
    means: 'The sensor behind the catalytic converter sees too much or too little air in the exhaust.',
    place: 'rear-oxygen',
    readings: ['rear_oxygen_#', ...TRIMS],
    suspects: [EXHAUST_LEAK, INTAKE_HOSE, ['The front oxygen sensor itself', 'front-oxygen'], ['The rear oxygen sensor itself', 'rear-oxygen']],
  },
  {
    codes:
      'P0400-P040F P041A-P041E P042E P042F P044A-P044E P045A-P045F P046C-P046F P0486-P0489 P0490 P049A-P049E P213A-P213D P2141-P2145 P2413 ' +
      'P2425-P2427 P2457 P245A-P245D',
    title: 'Exhaust recirculation is off',
    means: 'A valve feeds a little exhaust back into the engine so it burns less hot, and too much or too little gets through.',
    place: 'recirculation',
    readings: ['recirculation', 'manifold_pressure'],
    suspects: [VACUUM_HOSE, ['Loose or corroded connector on the valve', 'recirculation'], ['Soot in the valve or its pipe', 'recirculation']],
  },
  {
    codes: 'P0410-P0419 P041F P044F P0491 P0492 P2257-P2260 P2430-P2449',
    title: 'Secondary air flow is off',
    means: 'After a cold start, a pump blows fresh air into the exhaust to clean it sooner, and too much or too little gets there.',
    place: 'air-pump',
    suspects: [FUSE, ['Loose or cracked hose at the pump', 'air-pump'], ['Sticking valve or worn pump', 'air-pump']],
  },
  {
    codes: 'P0496',
    group: 'vapor',
    title: 'Too much fuel vapor flows',
    means: 'Fuel vapor flows from the tank to the engine even when the valve for it should be closed. The engine may start badly right after you fill up.',
    place: 'purge-valve',
    readings: ['purge', ...TRIMS, 'fuel_level'],
    suspects: [PURGE_VALVE, ['Loose hose or connector at the purge valve', 'purge-valve']],
  },
  {
    codes: 'P0457 P2408-P2412',
    group: 'vapor',
    title: 'Fuel cap may be loose',
    means: 'Fuel vapor gets out of the tank, maybe at the cap. The car drives as usual.',
    place: 'fuel-cap',
    readings: ['fuel_level', 'purge'],
    suspects: [FUEL_CAP, VAPOR_HOSE, PURGE_VALVE],
    note: AFTER_THE_CAP,
  },
  {
    codes: 'P0440 P0442 P0455 P0456',
    group: 'vapor',
    title: 'Fuel vapor leak',
    means: 'Somewhere between the tank and the engine, fuel vapor gets out. The car drives as usual.',
    place: 'vapor-lines',
    readings: ['fuel_level', 'purge'],
    suspects: [FUEL_CAP, VAPOR_HOSE, PURGE_VALVE, VENT_VALVE],
    note: AFTER_THE_CAP,
  },
  {
    codes: 'P0497',
    group: 'vapor',
    title: 'Too little fuel vapor flows',
    means: 'Less fuel vapor gets from the tank to the engine than the computer asks for. The car drives as usual.',
    place: 'purge-valve',
    readings: ['purge', 'fuel_level'],
    suspects: [BLOCKED_HOSE, PURGE_VALVE, BLOCKED_VENT, VENT_VALVE],
  },
  {
    codes: 'P0441',
    group: 'vapor',
    title: 'Fuel vapor flow is off',
    means: 'More or less fuel vapor flows from the tank to the engine than the computer wants.',
    place: 'purge-valve',
    readings: ['purge', 'fuel_level'],
    suspects: [FUEL_CAP, VAPOR_HOSE, PURGE_VALVE],
  },
  {
    codes: 'P0443-P0445 P0458 P0459',
    group: 'vapor',
    title: 'Purge valve circuit',
    means: 'The computer can’t switch the valve that lets fuel vapor from the tank into the engine.',
    place: 'purge-valve',
    readings: ['purge'],
    suspects: [
      ['Loose or corroded connector on the purge valve', 'purge-valve'],
      ['Damaged wire to the purge valve', 'wiring'],
      ['The purge valve itself', 'purge-valve'],
    ],
  },
  {
    codes: 'P043E P043F P0446-P0449 P0498 P0499 P2400-P2407 P240A-P240C P2418-P2422 P2450 P2451',
    group: 'vapor',
    title: 'Vent of the fuel tank',
    means: 'A valve at the charcoal canister lets fresh air into the fuel vapor system, and it doesn’t work as expected.',
    place: 'vapor-canister',
    readings: ['purge', 'fuel_level'],
    suspects: [BLOCKED_VENT, ['Loose or corroded connector on the vent valve', 'vapor-canister'], VENT_VALVE],
  },
  {
    codes: 'P0450-P0454',
    group: 'vapor',
    title: 'Tank pressure signal',
    means: 'The sensor for the vapor pressure in the tank sends a signal that doesn’t make sense.',
    place: 'fuel-tank',
    readings: ['fuel_level', 'purge'],
    suspects: [BLOCKED_HOSE, ['Loose or corroded connector at the tank', 'fuel-tank'], ...sensorAt('fuel-tank').slice(1)],
  },
  {
    codes:
      'P0425-P0429 P042A-P042D P0435-P0439 P043A-P043D P046A P046B P0470-P047F P048A-P048F P04A0-P04AF P0544-P0549 P2000-P20FF P2200-P2225 ' +
      'P242A-P2489 P2BA7-P2BAE',
    title: 'Exhaust sensor or filter',
    means: 'On its way out, the exhaust passes sensors and on some cars a soot filter, and one of them noticed something.',
    place: 'exhaust-pipe',
    readings: ['catalyst_#'],
    suspects: [
      ['Damaged wire or connector near the hot exhaust', 'exhaust-pipe'],
      ['Soot filter that needs a longer drive, on diesels', 'exhaust-pipe'],
      ['Low or old exhaust fluid, on diesels', null],
    ],
  },
  {
    codes: 'P0400-P04FF P2024-P2028 P2400-P24FF',
    title: 'Exhaust or vapor control',
    means: 'One of the systems that keep the exhaust and the fuel vapor clean noticed something. Look the code up with your make, model and year, or ask Claude.',
    place: null,
    system: ['fuel', 'exhaust'],
  },

  // Things the 3D car doesn't have
  {
    codes: 'P0504 P0571-P0573 P0703 P0719 P0724 P2299',
    title: 'Brake pedal switch',
    means: 'The switch that tells the car you are braking sends an odd signal. Ask someone to watch if the brake lights come on and go off.',
    place: null,
    system: 'electrical',
    suspects: [['Switch at the pedal that is out of place', null], FUSE],
  },
  {
    codes: 'P0525 P0564-P0570 P0574-P0596 P0649',
    title: 'Cruise control',
    means: 'The cruise control sends a signal that doesn’t make sense, so it may not switch on.',
    place: null,
    system: 'electrical',
    readings: ['speed'],
  },
  {
    codes: 'P0530-P0539 P0645-P0647 P2515-P2519 P2520-P2523 P2561 P2611-P2613',
    title: 'Air conditioning',
    means: 'The air conditioning sends a signal that doesn’t make sense, so it may not cool. The car drives as usual.',
    place: null,
    suspects: [FUSE, ['Too little refrigerant', null], ['Loose or corroded connector on the pressure sensor', null]],
  },
  {
    codes: 'P0070-P0074',
    title: 'Outside temperature signal',
    means: 'The sensor for the outside temperature sends a signal that doesn’t make sense.',
    place: null,
    system: 'air',
    readings: ['outside_temperature', 'intake_temperature'],
    suspects: [['Damaged sensor or connector, often behind the front bumper', null], ['Damaged wire to the sensor', 'wiring']],
  },
  {
    codes: 'P0513 P0633 P0648',
    title: 'Key not recognized',
    means: 'The car didn’t recognize the key, so the engine may not start.',
    place: null,
    system: 'electrical',
    readings: VOLTS,
    suspects: [['Key with a weak battery or a damaged chip. Try the spare', null], WEAK_BATTERY],
  },
  {
    codes: 'P0550-P0554 P0635-P0637',
    title: 'Power steering signal',
    means: 'A signal about the power steering doesn’t make sense. If the steering feels heavy, drive slowly and only to the nearest shop.',
    place: null,
  },
  {
    codes: 'P050F P0555-P0559',
    title: 'Brake booster signal',
    means: 'The brake booster makes braking easier, and a signal about it doesn’t make sense. If the pedal feels hard, don’t drive until it is fixed.',
    place: null,
    suspects: [['Loose or cracked hose to the brake booster', 'intake-manifold']],
  },
  {
    codes: 'P0500-P05FF',
    title: 'Speed, idle or a switch',
    means: 'The car noticed something about its speed, its idle or one of its switches. Look the code up with your make, model and year, or ask Claude.',
    place: null,
    system: ['air', 'electrical', 'transmission'],
  },
  {
    codes: 'P0300-P03FF P2300-P23FF',
    title: 'Ignition or misfires',
    means: 'The car noticed something about how the fuel is lit. Look the code up with your make, model and year, or ask Claude.',
    place: 'coils',
    readings: ['rpm', 'timing'],
  },
  {
    codes: 'P1000-P1FFF P3000-P33FF',
    title: 'Known only to the maker',
    means: 'Every make gives such codes a meaning of its own. Look them up with your make, model and year, or ask Claude.',
    place: null,
    system: 'any',
  },
  {
    codes: 'C0000-C3FFF',
    title: 'Brakes, steering or suspension',
    means: 'The code is about the brakes, the steering or the suspension. Have a shop read those computers, because a standard adapter sees little of them.',
    place: null,
  },
  {
    codes: 'B0000-B3FFF',
    title: 'Airbags or body',
    means: 'The code is about the airbags or something else in the body. Have a shop read those computers, because a standard adapter sees little of them.',
    place: null,
  },
  {
    codes: 'P0000-P3FFF',
    title: 'No plain name yet',
    means: 'Glovebox has no plain words for such codes yet. Look them up with your make, model and year, or ask Claude.',
    place: null,
    system: 'any',
  },
  {
    codes: '',
    rule: 'lost-codes',
    title: 'Not all codes arrived',
    means: 'The car says it has more stored codes than Glovebox could read. Run the check-up again.',
    place: null,
  },
];

interface Range {
  letter: string;
  from: number;
  to: number;
  story: Story;
}

const ranges: Range[] = STORIES.flatMap((story) =>
  story.codes.split(' ').filter(Boolean).map((entry) => {
    const [first = '', last = first] = entry.split('-');
    return { letter: first.charAt(0), from: Number.parseInt(first.slice(1), 16), to: Number.parseInt(last.slice(1), 16), story };
  }),
).sort((a, b) => a.to - a.from - (b.to - b.from));

const UNKNOWN = STORIES.find(({ codes }) => codes === 'P0000-P3FFF')!;

/** Never fails: the widest ranges have a story too. Newer cars add the kind of failure, as in P0420-2F. */
export function storyOf(code: string): Story {
  const number = Number.parseInt(code.slice(1, 5), 16);
  return ranges.find(({ letter, from, to }) => letter === code.charAt(0) && from <= number && number <= to)?.story ?? UNKNOWN;
}

export const storyOfRule = (rule: Rule): Story => STORIES.find((story) => story.rule === rule) ?? UNKNOWN;
