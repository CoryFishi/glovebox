import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOnlyWork, jobsIn, mentionsIn } from '../src/core/papers/job-words.ts';

/** Each of the lines stands for these jobs, and for no others. */
function are(jobs: string, ...lines: string[]): void {
  const sorted = (all: readonly string[]) => [...all].sort().join(' ');
  for (const line of lines) assert.equal(sorted(jobsIn(line)), sorted(jobs.split(' ').filter(Boolean)), line);
}

test('an oil change has many names', () => {
  are('oil', 'LOF', 'LUBE OIL & FILTER', 'SYN BLEND 5W20 UP TO 5 QTS', 'OIL & FLTR CHG', 'Changed the oil', 'QUICK LUBE', 'DEXOS OIL CHANGE', 'DRAIN ENGINE OIL, REPLACE FILTER, REFILL WITH 5 QTS', 'PENNZOIL PLATINUM 0W20 LOF', '0 OIL CHANGE');
  are('oil-top-up', 'ADDED 1 QT OIL', 'TOP OFF OIL', 'topped off oil, 1/2 qt');
  are('', 'MOTOR OIL MOBIL1 5W30 5 QT', 'CHECK OIL LEVEL', 'RESET OIL LIFE MONITOR', 'OIL LEAK', 'REPLACE OIL PAN GASKET', 'OIL FILTER HOUSING GASKET REPLACED', 'WASTE OIL FEE', 'OIL UNDERCOATING', 'OIL CITY PA 16301', 'OLIVE OIL XV 1L');
});

test('one line can stand for several jobs', () => {
  are('oil tire-rotation look-over', 'LOF, ROTATE, MPI', 'OIL CHG/ROT TIRES/MPI');
  are('tire-rotation wheel-balance', 'ROT/BAL', 'ROTATE & BALANCE');
  are('air-filter cabin-filter', 'Engine & cabin air filters replaced', 'REPLACE ENGINE AND CABIN FILTERS');
  are('steering-fluid brake-fluid coolant', 'POWER STEERING, BRAKE & COOLANT FLUSH');
  are('battery-check cabin-filter', 'CHECKED BATTERY, REPLACED CABIN FILTER');
  are('tire-swap wheel-balance tire-pressure', 'Took off summer tires, put on customer’s own winter tires (Nokian Hakkapeliitta R5, 225/65R17), balanced all four, set to 35/33 psi');
});

test('the letters and digits of Honda’s Maintenance Minder stand for its own jobs', () => {
  const checks = 'brake-check chassis-check exhaust-check cooling-check';
  are('oil tire-rotation', 'A1 SERVICE', 'MAINTENANCE CODE: A,1', 'MAINTENANCE CODE 01', 'PERFORMED A1 MAINTENANCE');
  are(`oil ${checks} tire-rotation`, 'B1 SERVICE', 'SERVICE B1');
  are(`oil ${checks} tire-rotation air-filter cabin-filter`, 'MAINT MINDER B 1 2');
  are('oil tire-rotation transmission-fluid', 'MAINTENANCE MINDER A13');
  are('oil tire-rotation spark-plugs coolant', 'A145 SERVICE');
  are('oil tire-rotation brake-fluid', 'SERVICE CODE A17');
  are(`oil ${checks} tire-rotation axle-fluid`, 'HONDA MAINTENANCE CODE B16');
  are('', 'A1 AUTO REPAIR', 'PART B12', 'AISLE A1', 'B1', 'A SERVICE CHARGE OF 1.5%');
});

test('pads only count with the axle they are on', () => {
  are('front-pads', 'R&R FRT BRK PADS', 'Brake pads, front', 'Replaced front pads and rotors', 'FRONT BRAKE JOB', 'RPLC FRT PADS/ROTORS', 'Replaced break pads front');
  are('rear-pads', 'RR BRK PADS', 'REPLACED REAR DRUMS AND SHOES', 'R&R REAR PADS, TURN ROTORS');
  are('front-pads rear-pads', 'FRT & RR BRAKES', 'REPLACE PADS AND ROTORS ALL AROUND', 'FRONT PADS AND ROTORS, REAR SHOES');
  are('', 'Brake pads replaced', 'BRAKES', 'Brakes serviced', 'REPLACED FRONT ROTORS', 'FRONT CALIPER REPLACED', 'BRAKE LIGHT SWITCH REPLACED', 'ADJUST PARKING BRAKE', 'BRAKE PARTS CLEANER');
  are('brake-check', 'INSPECT BRAKE PADS AND ROTORS', 'INSPECTED FRONT AND REAR BRAKES', 'MEASURE BRAKE PADS');
});

test('pads that were worn were replaced if the line says so, and not together with something else', () => {
  are('front-pads', 'FRONT PADS LOW - REPLACE PADS', 'FRONT PADS WORN 2MM, REPLACE');
  are('', 'FRONT PADS 4MM, REPLACED ALTERNATOR');
});

test('every fluid is its own job', () => {
  are('brake-fluid', 'BRAKE FLUSH', 'BRK FLD FLUSH', 'BLEED BRAKES', 'BRAKE FLUID EXCHANGE - DOT 3');
  are('coolant', 'RADIATOR DRAIN & FILL', 'COOLING SYSTEM SERVICE', 'DEX-COOL antifreeze, gallon', 'Replaced thermostat, drained and refilled cooling system with DEX-COOL 50/50, bled air');
  are('coolant-top-up', 'TOP OFF COOLANT', 'ADDED COOLANT');
  are('hybrid-coolant', 'INVERTER COOLANT REPLACED');
  are('transmission-fluid', 'TRANS SERVICE', 'ATF DRAIN & FILL', 'CVT FLUID CHANGE', 'SVC AUTO TRANS FLUID (ATF DW-1)', '7 DEXRON VI SYNTHETIC, QT');
  are('steering-fluid', 'P/S FLUSH', 'PWR STRG FLUID FLUSH');
  are('axle-fluid', 'REAR DIFF FLUID', 'T-CASE SERVICE', 'GEAR OIL 75W-85, QT', 'SERVICE FRONT AND REAR DIFFERENTIALS AND TRANSFER CASE', 'TRANSFER CASE FLUID, ATF');
  are('washer-fluid', 'TOP OFF WASHER FLUID', 'WASHER......FILLED', 'WASH FLUID -20');
  are('', 'BRAKE FLUID LEAK', 'CHECK BRAKE FLUID LEVEL', 'TOP OFF ALL FLUIDS', 'REPLACED RADIATOR', 'REPLACE POWER STEERING PUMP', 'TRANSMISSION REPLACED', 'TRANS #: 004512', 'WASHER, DRAIN PLUG');
});

test('what was only topped off isn’t new, however often the line names it', () => {
  for (const line of ['Coolant DEX-COOL, topped off 1 qt', 'Coolant (DEX-COOL), topped off', 'Coolant DEX-COOL: topped off']) assert.deepEqual(jobsIn(line), ['coolant-top-up'], line);
  assert.deepEqual(jobsIn('Oil 5W-30, topped off 1 qt'), ['oil-top-up']);
  for (const line of ['Brake fluid DOT 3, topped off', 'Transmission fluid DEXRON VI, topped off 1 qt']) assert.deepEqual(jobsIn(line), [], line);
  assert.deepEqual(jobsIn('Coolant DEX-COOL, drained and filled 6 qt'), ['coolant']);
});

test('a part next to the one of a job is no job', () => {
  are('', 'TPMS SENSOR', 'REPLACED TPMS SENSOR RF', 'VALVE STEM', 'TIRE DISPOSAL FEE', 'STATE TIRE FEE', 'FLAT REPAIR', 'TIRE TREAD DEPTH 6/32');
  are('', 'SPARK PLUG WIRES REPLACED', 'IGNITION COIL REPLACED', 'BELT TENSIONER REPLACED', 'TIMING CHAIN REPLACED', 'WIPER MOTOR REPLACED', 'WASHER PUMP REPLACED', 'THROTTLE BODY REPLACED', 'MASS AIR FLOW SENSOR REPLACED');
  are('', 'BATTERY CORE CHARGE', 'CLEAN BATTERY TERMINALS', 'BATTERY CABLE REPLACED', 'HYBRID BATTERY REPLACED', 'HEADLIGHT ASSEMBLY REPLACED', 'PROGRAM KEY FOB', 'CHECK ENGINE LIGHT ON');
});

test('a part that only carries the name of another isn’t that part', () => {
  are('', 'Battery tender installed', 'Fuel filter housing replaced', 'Timing belt cover replaced', 'Washer fluid reservoir replaced', 'Front brake pad sensor replaced', 'Spare tire carrier replaced', 'Crank and cam sensors replaced', 'TPMS sensor battery replaced', 'Dash cam installed');
  are('', 'Air filter lid clips replaced', 'Battery relocation kit installed', 'Headlight pigtail replaced', 'Headlight wiring repaired', 'Key fob battery cover replaced', 'Brake fluid level sensor replaced', 'Transmission fluid cooler line replaced', 'Coolant crossover pipe replaced', 'Tire chains installed', 'Spare tire installed', 'Wiper arm replaced');
  are('drive-belt', 'Power steering belt replaced', 'Alternator belt replaced', 'A/C belt replaced', 'Replaced water pump and belt');
  are('timing-belt', 'Timing belt kit installed', 'TIMING BELT/WATER PUMP');
  are('washer-fluid', 'Filled washer reservoir', 'Washer fluid reservoir filled');
  are('coolant-top-up', 'Topped off coolant reservoir');
});

test('what was only charged, tightened, moved, taken off or put back isn’t new', () => {
  are('', 'Battery charged', 'Jump started battery', 'Secured loose battery', 'Battery moved to trunk', 'Reconnected battery', 'Tightened drive belt', 'Wipers adjusted', 'Air filter cleaned', 'Coolant drained and reused');
  are('', 'Removed battery to access starter', 'Removed air filter, vacuumed housing.', 'R&I battery', 'Removed and reinstalled battery', 'Put wipers back on', 'Compression test, removed and installed plugs', 'Front rotors resurfaced, pads reused.', 'Disconnected battery, replaced alternator, reconnected battery');
  are('battery', 'Battery installed', 'R&R battery', 'Removed old battery and installed new one', 'Replaced battery and secured hold down');
  are('front-pads', 'Removed and replaced front pads', 'Removed old pads and installed new front pads');
  are('cabin-filter', 'Removed cover, replaced cabin filter, reinstalled cover', 'Took out old cabin filter and put in a new one');
  are('oil', 'Removed skid plate, changed oil, reinstalled skid plate');
  are('air-conditioning', 'Charged A/C');
});

test('only the wheels are aligned', () => {
  are('', 'Door assembly aligned', 'Headlights aligned', 'Headlight alignment', 'Aligned hood and fender');
  are('alignment', 'Aligned front end', 'Aligned vehicle to spec', 'Replaced tie rod and aligned', 'Set toe and camber');
});

test('a set of something is a thing, and what was set to a number is not', () => {
  are('front-pads', 'Front brake pad set', 'BRAKE PAD SET, FRONT', 'PAD SET - FR BRAKE', 'Front brake pads (set)', 'Front brake pads, 1 set', 'Front brake pad set 7391-QC');
  are('wipers', 'Wiper blade set', 'WIPER SET', 'Wiper blades, sold by the set');
  are('spark-plugs', 'Spark plug set', 'Spark plugs, set of 4');
  are('drive-belt', 'Drive belt set', 'Drive belts, set');
  are('new-tires', 'All-season tire set', 'Tires, set of 4');
  are('tire-pressure', 'Tires set to 35 psi', 'Set tires to 35 psi', 'Tires inflated');
  are('', 'Tire set', 'Spark plugs set to .044', 'Drive belt set to proper tension', 'Wipers adjusted', 'Parking brake set');
});

test('one verb can be about everything in its list', () => {
  are('oil transmission-fluid', 'Engine and transmission fluid changed', 'Transmission and engine oil changed');
  are('oil transmission-fluid axle-fluid', 'Engine, transmission and differential fluids changed');
  are('battery-check belt-check', 'Battery, belts and hoses inspected');
  are('coolant-top-up washer-fluid', 'Brake fluid, coolant and washer fluid topped off', 'Topped off washer fluid, coolant, brake fluid');
  are('oil air-filter spark-plugs', 'Performed 60k service: oil and filter, air filter, spark plugs', 'Replaced: oil filter, air filter and spark plugs');
  are('oil tire-rotation', 'Did the oil, rotated the tires', 'Oil and filter as usual, rotated tires');
});

test('a complaint in front of the repair of something else is no work', () => {
  are('', 'Battery not charging, replaced alternator', 'Battery drains overnight, replaced relay', 'Battery corroded, cleaned terminals', 'Wipers chatter, replaced arms', 'Wipers stay on, replaced switch', 'Alignment pulls right, replaced strut', 'Belt came off, replaced idler');
  are('', 'Coolant mixed with oil, replaced head gasket', 'Losing coolant, replaced water pump', 'Oil on belt, replaced front seal', 'Burning oil, replaced valve seals', 'Air filter soaked with oil, replaced PCV', 'Brake fluid on wheel, replaced caliper', 'Tires hum, replaced wheel bearing', 'Rear pads dragging, replaced hose');
  are('', 'Battery dead, replaced negative cable', 'Headlight out, replaced fuse', 'Belt squealing, replaced tensioner', 'Spark plugs ok, replaced coil on cylinder 3', 'Washer fluid low, replaced pump', 'Alignment off, replaced control arm', 'Tires worn, replaced clockspring');
});

test('a complaint in front of the repair of the same thing tells why it was done', () => {
  are('battery', 'Battery dead, replaced same day', 'Battery not holding a charge, replaced');
  are('air-filter', 'Air filter dirty, installed Wix', 'Air filter dirty, installed new one');
  are('bulb', 'Headlight bulb burned out, replaced pair');
  are('brake-fluid', 'Brake fluid dark, flushed entire system');
  are('coolant-top-up', 'Coolant low, added half a gallon');
  are('tire-pressure', 'Tires low, inflated all to 35 psi');
});

test('in notes without commas a verb stays with the thing beside it', () => {
  are('', 'Installed trailer hitch tires worn', 'Replaced headliner cabin filter dirty', 'Installed trailer hitch rear pads at 4 mm', 'Replaced clockspring brake fluid dark');
  are('battery-check', 'Installed trailer hitch battery tested good', 'Battery tested good, replaced clockspring', 'Battery tested good and alternator replaced');
  are('', 'Quality checked and welded exhaust pipe', 'Brake fluid dark');
  are('tire-rotation', 'Replaced clockspring rotated tires');
  are('oil', 'Repaired exhaust leak changed oil', 'Replaced engine mount oil change');
  are('coolant', 'Replaced radiator hose and coolant', 'Flushed radiator refilled with coolant');
  are('fuel-filter', 'Replaced fuel pump and fuel filter');
  are('battery', 'Battery, cleaned terminals');
});

test('what is said to be good, worn or dirty wasn’t touched by what was done to the thing before it', () => {
  are('oil', 'Replaced oil filter, tires good', 'Changed oil, belts look good, coolant ok', 'Replaced oil and filter, looked over the hoses, belts fine, tires and tire pressure.');
  are('battery', 'Installed new battery, serpentine belt cracked', 'Replaced battery, tires at 4/32');
  are('air-filter', 'Replaced air filter, cabin filter dirty');
  are('front-pads', 'Replaced pads and rotors front, rear good');
  are('brake-check belt-check battery-check', 'Inspected brakes, belts ok, battery ok');
});

test('worn or dirty can also be why something was done', () => {
  are('oil air-filter', 'Changed oil, air filter dirty, replaced');
  are('oil cabin-filter', 'Changed oil, air filter dirty, replaced cabin filter');
  are('spark-plugs coolant-top-up', 'Replaced spark plugs, coolant low and added');
  are('tire-rotation brake-fluid', 'Rotated tires, brake fluid dirty, flushed');
  are('air-filter cabin-filter wipers', 'Replaced air filter (dirty), cabin filter (dirty), wiper blades (torn)');
});

test('looking at something isn’t replacing it', () => {
  are('battery-check', 'BATTERY LOAD TEST', 'TESTED BATTERY - GOOD', 'STARTING AND CHARGING SYSTEM TEST');
  are('battery', 'BATTERY TESTED BAD, REPLACED', 'REPLACE 12V BATTERY, TESTED WEAK');
  are('belt-check', 'INSPECT BELTS AND HOSES');
  are('drive-belt', 'SERP BELT REPLACED', 'REPLACED ALTERNATOR AND SERPENTINE BELT');
  are('seat-belts', 'SEAT BELTS INSPECTED');
  are('cooling-check', 'COOLANT PRESSURE TEST', 'Diagnose coolant loss');
  are('look-over', 'MULTI-POINT INSP', '27 POINT INSPECTION', 'COURTESY CHECK', 'PERFORM MULTI POINT VEHICLE INSPECTION');
  are('inspection', 'NYS INSPECTION', 'SMOG CHECK', 'SAFETY AND EMISSIONS INSPECTION');
  are('', 'Test drove, left rear shock is seeping', 'ROAD TEST FOR BRAKE NOISE');
  are('', 'CHECK AIR FILTER', 'CHECK WIPER BLADES', 'Checked alignment', 'CHECK A/C', 'NO OPEN RECALLS');
});

test('tires are new, moved, balanced or only filled', () => {
  are('new-tires', 'INSTALL 4 NEW MICHELIN DEFENDER2 235/65R17', 'P225/65R17 GOODYEAR ASSURANCE', 'Costco tires (4) installed');
  are('new-tires wheel-balance', 'M&B', 'MOUNT & BALANCE 4 TIRES', 'INSTALLATION (MOUNT, BALANCE, VALVE STEMS)');
  are('tire-swap', 'SEASONAL TIRE CHANGEOVER', 'Put winter tires on');
  are('tire-rotation', '235/65R17 TIRE ROTATION', '4 WHEEL ROTATION');
  are('tire-pressure', 'TPMS RESET', 'SET TIRE PSI TO 35', 'AIR CHECK ALL TIRES 35 LBS');
  are('alignment', '4-WHL ALIGN', 'THRUST ANGLE ALIGNMENT');
});

test('neither air in the tires nor what is on them makes them new', () => {
  are('tire-pressure', 'Set all tires to the pressure on the door', 'Filled all tires to 35 psi');
  are('', 'Tires on 3/14', 'Worn on the inside, front tires');
  are('tire-swap', 'Winter tires on, summer tires off');
});

test('a fee, and a promise for later, only come along with what was sold', () => {
  are('new-tires', 'Four new tires, free rotation', '4 new tires incl. disposal fee');
  are('battery', 'BATTERY 94R INCL. RECYCLING FEE', 'Battery (recycling fee included)');
  are('wipers', 'Wiper blades w/ recycling fee');
  are('', 'Battery recycling fee', 'Tire disposal fee');
  are('oil tire-rotation', 'Oil change with free tire rotation');
});

test('season tires are swapped twice a year, unless they are new', () => {
  are('tire-swap', 'Tire swap', 'Swapped tires', 'Swapped back to all-season tires', 'Winter tires removed, all-season tires installed', 'All-season tires back on');
  are('new-tires', 'Installed 4 new all-season tires', 'New winter tires', 'Bought 4 winter tires on rims', 'Swapped tires for new ones', 'All-season tires, 4', 'Tires (set of 4)', 'Winter tires, set of 4');
  are('tire-rotation', 'Tires swapped front to rear', 'Rotated snow tires');
  are('', 'Swap tire pressure sensors', 'Mounted all-season tires');
});

test('a high beam and a low beam are bulbs', () => {
  are('bulb', 'REPLACED LEFT HIGH BEAM LAMP', 'REPLACED LOW BEAM, RIGHT');
});

test('a small battery is for the key, and a small filter for the house', () => {
  are('key-battery', 'KEY FOB BATTERY', 'CR2032 BATTERY', 'BATTERY, TRANSMITTER CR2450', 'BATTERY, TRASMITTER CR2450');
  are('battery', 'BATTERY H6 AGM 760 CCA', 'BATTERY 24F');
  are('', 'BATTERIES AA 8PK', 'DURACELL 9V BATTERY 2PK', 'AIR FILTER 16X25X1', 'COFFEE FILTERS 200', 'LED BULB A19 4PK', 'LEATHER BELT 34');
});

test('a catalog says first what a thing is, and then what for', () => {
  are('fuel-filter', 'FILTER,FUEL', 'FILTER - FUEL', 'REPLACED FILTER,FUEL');
  are('timing-belt', 'BELT, TIMING', 'BELT,TMG');
  are('spark-plugs', 'PLUGS, SPARK', 'PLUG,SPK');
  are('front-pads', 'PAD SET, FR. BRAKE', 'PADS,FRT DISC BRK');
  are('rear-pads', 'PAD KIT,RR BRK', 'SHOE SET, RR. BRAKE');
  are('wipers', 'BLADE, WINDSHIELD WIPER', 'Wiper refill 22 in');
  // The thing in front is only made for the one behind it.
  are('', 'ROTOR,FRT BRK', 'CALIPER, FR. BRAKE', 'HOSE-RR BRAKE', 'CABLE,BAT NEG', 'TRAY, BATTERY', 'ARM ASSY-WIPER', 'PLUG,ENG OIL DRN', 'TENSIONER,DRV BELT', 'WEIGHT, WHEEL BALANCE', 'COVER, SPARK PLUG');
  are('', 'Engine oil dipstick', 'Tire pressure sensor');
  are('key-battery', 'BATTERY,CR2032', 'BATTERY, KEYLESS REMOTE');
  // A list is no catalog.
  are('front-pads', 'New rotors, front brakes');
  are('drive-belt', 'Replaced tensioner, serpentine belt');
});

test('a filter for the air can be the one of the engine or the one of the cabin', () => {
  are('', 'FILTER, AIR', 'FILTER-AIR', 'ELEMENT, FILTER');
  are('air-filter', 'FILTER,ENG AIR', 'ELEMENT, AIR CLEANER');
  are('cabin-filter', 'FILTER,CABIN AIR', 'FILTER, PASS COMPT AIR');
});

test('a word at the end can go for both things in front of it', () => {
  are('air-filter fuel-filter', 'Fuel and air filters', 'REPLACED AIR AND FUEL FILTERS');
  are('air-filter cabin-filter', 'Cabin and engine filter', 'Replaced engine and cabin air filters');
  are('timing-belt drive-belt', 'Timing and serpentine belts');
  are('bulb', 'Replaced high and low beam bulbs');
  are('oil transmission-fluid', 'Changed engine and transmission oil');
  // The first is only the kind of the second one.
  are('drive-belt', 'Power steering and A/C belts');
  are('', 'Battery and starter cables', 'Oil and coolant lines', 'Coolant and heater hoses', 'Wiper and washer switch', 'Engine and transmission mounts');
  // The same words without a last one in common.
  are('coolant oil', 'Changed oil and coolant');
  are('wipers', 'Replaced wipers and washer pump');
  are('oil', 'Changed oil and replaced coolant hose');
});

test('the oil of an axle isn’t the oil of the engine', () => {
  are('axle-fluid', 'Changed oil in rear differential', 'Changed oil in front and rear differentials', 'OIL, DIFFERENTIAL');
  are('', 'Added oil to transfer case');
  are('oil', 'Changed oil in engine');
});

test('names, streets and money don’t sound like work', () => {
  are('', '123 FRONT ST', 'JOHN BRAKE', 'SPARKS, NV 89431', 'THE TIRE STORE', 'CHARGE TO VISA', 'CHANGE DUE 4.13', 'BALANCE FORWARD', 'KEY TAG 1123', 'INSURANCE DEDUCTIBLE', 'CHECK # 1023', 'NEW CUSTOMER', '60K SERVICE');
});

test('the letters of a form or a code are no work', () => {
  are('steering-fluid', 'PS FLUSH', 'PS FLUID EXCHANGE');
  are('', 'PS-20-004 PREP SERVICE', 'SEE SERVICE NOTES TRANSMISSION', 'TRANSMISSION, SEE SERVICE NOTES', 'SERVICE WRITER: DANA, COOLANT OK', 'PAGE 1OF 2');
});

test('letters that were read wrong or run together don’t hide a job', () => {
  are('oil', '0IL CHANGE', 'OIL CHANCE', 'SYNTHETICOILCHANGE', 'OIL FI LTER CHANGE');
  are('tire-rotation', 'TlRE ROTATlON', 'T1RE ROTATI0N', 'TIREROTATION');
  are('brake-fluid', '8RAKE FLUSH', 'BRAKE FLU5H');
  are('front-pads', 'REPLACED FR0NT PAD5 AND R0TORS', 'FRONTBRAKEPADS');
  are('cabin-filter', 'CABlN AlR FlLTER', 'CABI AIR FILTER', 'Cahin air filter');
  are('', 'T•PS VALVE SERVICE KIT', 'BRAKE ROT•OR FRONT');
  are('transmission-fluid', 'TRANSMISSON FLUSH');
});

test('other words that look like the name of a job are left alone', () => {
  are('', 'Tires have dry rot', 'Replaced rotted exhaust clamp', 'Rotor cracking', 'Installed softer springs', 'Metal shavings in pan', 'Molded hose replaced');
  are('', 'Camp stove', 'Drill bit 5/16', 'Window reg replaced');
  are('tire-rotation wheel-balance', 'ROT/BAL');
  are('tire-rotation', 'TIRE ROT', 'ROT TIRES');
  are('oil', 'REG OIL CHANGE', 'REG. OIL CHANGE');
  are('registration', 'VEHICLE REG RENEWAL');
  are('recall', 'SAFETY CAMP 24V-117');
});

test('what was done in one sentence says nothing about the next one', () => {
  are('', 'topped off fluids. rear tires 4/32');
  are('air-filter', 'Repl. air filter', 'Air filter dirty. Replaced.');
});

test('a gap inside of a short word doesn’t leave the name of something else', () => {
  are('', 'OIL L EAK', 'REPLACED OIL P AN GASKET', 'OIL PA N GASKET', 'NO OPEN RECALL S', 'NOOPEN RECALLS', 'TPMS SERVICE K IT');
  are('battery-check', 'BATTERY TE ST', 'BATTERY T EST');
  are('oil-top-up', 'TO P OFF OIL', 'TOP.OFF OIL');
  are('new-tires', 'Set of4 tires', 'Set of.4 tires', 'REPLACED4 TIRES');
  are('', 'IGNITION C OIL REPLACED', 'IGNITION C-OIL REPLACED');
  are('front-pads', 'F-ROT BRAKES: PADS REPLACED', 'F RONT BRAKE PADS REPLACED');
  are('recall', 'CAMP AIGN 24V-117');
});

test('right words stay as they are, whatever would come out of their letters', () => {
  are('', 'fee is due, all paid', 'wants to wait', 'tires underinflated', 'no wear on belts seen', '1 L OF WATER');
  are('oil', 'LINE D OIL CHANGE');
  are('battery-check', 'battery test shows good');
});

test('a missing letter doesn’t turn one thing into another', () => {
  are('', 'IGNITION OIL REPLACED', 'R&R OILS CYL 3 & 5', 'Pad 04/02/2026 with check 1021', 'Reail 49.95', 'ROAD TEST OK', 'RAD TEST OK', 'rad-tested the car');
  are('key-battery', 'KEY OB BATTERY', 'REPLACED KEY FB BATTERY', 'TRANSMITER CR2032');
  are('axle-fluid', 'EAR OIL 75W-85', 'GAR OIL 75W-140, QT', 'GEAR OIL 80W-90');
  are('tire-rotation', 'il change, rotate tires', 'SYNTHETIC OL CHANGE W/TIRE ROTATION', 'Filter change, rotate tires');
  are('wipers', 'wier blades replaced', 'IPER BLADES REPLACED');
});

test('an e-check is the test of the emissions, unless somebody has paid with one', () => {
  are('inspection', 'E-CHECK', 'OHIO E CHECK', 'passed the e-check');
  are('', 'PAID BY E-CHECK', 'paid via e check');
});

test('a space in the wrong place neither hides a job nor makes one up', () => {
  are('tire-rotation', 'TIR EROTATION', 'ROT ATE TIRES');
  are('rear-pads', 'REPLACED REAR S HOES');
  are('wipers', 'WIPER BLADE SINSTALLED');
  are('front-pads', 'fro nt pads + rot ors');
  are('inspection', 'EM ISSIO NSTEST REPORT');
  are('', 'TPMS RE BUILDKIT', 'TPMS VLVE EERVICE KIT', 'pads + rot ors');
  are('oil', 'A SERVICE', 'B SERVICE');
});

test('owners write it in their own words', () => {
  are('oil wipers', 'oil change and new wipers');
  are('front-pads', 'did front brakes');
  are('front-pads rear-pads', 'new brakes all around');
  are('spark-plugs', 'changed plugs');
  are('registration', 'tags renewed');
  are('', 'brakes squeaking', 'belts look good', 'Check engine light came on', 'pads 6mm front');
});

test('a line says nothing but the work if every word of it is known', () => {
  for (const line of ['Oil change', '1. Oil change (5W-30 full synthetic, 5.5 qt)', 'ROTATE AND BALANCE 4 TIRES', 'Oil and filter changed, tires rotated', 'R&R FRT BRK PADS & ROTORS']) assert.ok(isOnlyWork(line), line);
  for (const line of ['Rotate tires: no', 'Rotate tires ____', 'Rotate tires [ ]', 'Tire rotation?', 'Rotate tires -', 'Free tire rotation', 'Oil change every 5,000 miles', 'Ask for our oil change']) assert.ok(!isOnlyWork(line), line);
});

test('a mention tells where its thing stands, what was done with it, and whether that is over', () => {
  const line = 'ROTATED TIRES, CHECK BATTERY';
  assert.deepEqual(mentionsIn(line).map(({ job, how, past, from, to }) => [job, how, past, line.slice(from, to)]), [['tire-rotation', 'rotate', true, 'TIRES'], ['battery-check', 'check', false, 'BATTERY']]);
});
