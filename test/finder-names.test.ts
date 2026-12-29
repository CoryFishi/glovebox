import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numbersFor, suppliesIn } from '../src/core/finder/naming.ts';
import type { SupplyId } from '../src/core/finder/supplies.ts';
import { modelOf } from '../src/core/models/index.ts';

const numbers = numbersFor(modelOf('2008 Pontiac Torrent'));
const named = (line: string, taken: SupplyId[] = [], listed: SupplyId[] = []) => suppliesIn(line, taken, numbers, listed).sort().join(' ');

const PARTS: Record<string, string[]> = {
  'engine-oil': ['MOBIL 1 FULL SYNTHETIC MOTOR OIL 5W-30 5 QUART', '5W30 SYN BLEND 5QT', 'Mobil 1 5W-30'],
  'oil-filter': ['ACDELCO PF47 OIL FILTER', 'ACDelco PF-47', 'filter PF47', 'OIL FLTR XP', 'FRAM PH3614', 'FRAM EXTRA GUARD PH3614', 'STP S3614', 'MOBIL 1 M1-102A', 'Motorcraft FL-500-S', 'K&N HP-1010', 'ACDELCO PF61'],
  'engine-oil oil-filter': ['Oil and filter', 'engine oil + oil filter'],
  coolant: ['PRESTONE DEX-COOL 50/50 ANTIFREEZE 1GAL'],
  'coolant-tank': ['COOLANT RESERVOIR'],
  'coolant-sensor': ['COOLANT TEMP SENSOR'],
  'brake-fluid': ['VALVOLINE DOT 3 BRAKE FLUID 12OZ'],
  'transmission-fluid': ['MAXLIFE ATF 1GAL', 'DEXRON VI ATF QT'],
  'steering-fluid': ['PS FLUID 12OZ'],
  'air-filter': ['STP SA9876 ENG AIR FLTR', 'A 1627 C', 'STP SA9876', 'FRAM CA10234', 'ACDelco A3085C'],
  'cabin-filter': ['CABIN AIR FILTER CF137', 'FRAM CF10285', 'STP CAF1816'],
  'fuel-filter': ['FRAM G3802A'],
  'spark-plugs': ['NGK SPARK PLUG 41-101'],
  'drive-belt': ['SERPENTINE BELT 6PK2300', 'ALTERNATOR BELT'],
  'gas-cap': ['LOCKING FUEL CAP'],
  'purge-valve': ['CANISTER PURGE VALVE', 'EVAP PURGE SOLENOID'],
  'front-oxygen-sensor': ['O2 SENSOR UPSTREAM'],
  battery: ['DURALAST GOLD BATTERY 75-DLG'],
  'key-battery': ['CR2032 BATTERY 2PK'],
  'headlight-bulb': ['SYLVANIA H13 HEADLIGHT BULB', 'H13 HEADLIGHT'],
  'front-pads': ['FRT BRK PADS CERAMIC'],
  'front-pads front-rotors': ['front pads and rotors'],
  'front-pads rear-pads': ['front and rear pads'],
  tires: ['235/65R17 103T MICHELIN', 'WINTER TIRES'],
  'wheel-nuts': ['LUG NUTS CHROME 5PK'],
  'wiper-blades': ['BOSCH ICON 24A WIPER BLADE'],
  'rear-wiper': ['REAR WIPER BLADE'],
};

test('the words of a receipt name the part, whatever the store calls it', () => {
  for (const [part, lines] of Object.entries(PARTS)) for (const line of lines) assert.equal(named(line), part, line);
});

test('what only goes with a part is not the part', () => {
  const others = [
    'OIL FILTER WRENCH 65MM', 'OIL DRAIN PAN 6QT', 'OIL ABSORBENT', 'STANT RADIATOR CAP', 'K&N AIR FILTER CLEANER KIT', 'SPARK PLUG SOCKET 5/8', 'MAF CLEANER 11OZ', 'FUEL INJECTOR CLEANER', 'THERMOSTAT GASKET', 'BATTERY CHARGER 10A',
    'AA BATTERY 8PK', 'JUMP STARTER 1000A', 'HEADLIGHT RESTORATION KIT', 'BRAKE CLEANER', 'CALIPER GREASE', 'FLOOR PAD', 'TIRE GAUGE', 'LUG NUT SOCKET', 'LIFTGATE STRUT', 'WIPER MOTOR', 'SHOP SUPPLIES', 'OIL CHANGE', '194.00',
  ];
  for (const line of others) assert.equal(named(line), '', line);
});

test('where a word can mean several parts, the job decides, or nobody does', () => {
  assert.equal(named('BRAKE PADS D1047'), '');
  assert.equal(named('BRAKE PADS D1047', ['front-pads', 'front-rotors']), 'front-pads');
  assert.equal(named('FILTER WIX 57047', ['engine-oil', 'oil-filter']), 'oil-filter');
  assert.equal(named('75W-90 GEAR OIL'), '', 'rear axle or transfer case');
  assert.equal(named('OXYGEN SENSOR'), '');
});

test('a bulb that goes into two lights is only clear by the shopping list', () => {
  assert.equal(named('194 MINI BULB'), '');
  assert.equal(named('194 MINI BULB', [], ['side-marker-bulb']), 'side-marker-bulb');
  assert.equal(named('194 MINI BULB', [], ['side-marker-bulb', 'plate-bulb']), '');
});

test('the shopping list decides between front and rear, but not what a bare “filter” is', () => {
  assert.equal(named('BRAKE PADS D1047', [], ['rear-pads']), 'rear-pads');
  assert.equal(named('BRAKE PADS D1047', [], ['front-pads', 'rear-pads']), '');
  assert.equal(named('FILTER 57047', [], ['cabin-filter']), '');
});
