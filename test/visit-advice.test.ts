import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read } from './visit-text.ts';

/** What the shop still wants, on the bill for an oil change with these lines below it. */
const advice = (lines: string) => read(invoice('OIL CHANGE                              49.99', 'TOTAL                                   49.99', '', ...lines.replace(/^\n/, '').split('\n'))).advice;

test('what a shop recommends keeps its words and gets its job', () => {
  assert.deepEqual(advice(`
RECOMMENDATIONS
Rear brake pads at 3 mm, replace before winter.
Cabin air filter is dirty
Coolant flush due at 160,000 miles`), ['Rear brake pads at 3 mm, replace before winter. [rear-pads]', 'Cabin air filter is dirty [cabin-filter]', 'Coolant flush due at 160,000 miles [coolant]']);
  assert.deepEqual(advice('ADVISORY: FRONT TIRES AT 4/32'), ['Front tires at 4/32 [new-tires]']);
});

test('two findings in two lines are two pieces of advice, also in capitals', () => {
  assert.deepEqual(advice('FOUND FRONT PADS WORN TO 3MM\nSERPENTINE BELT CRACKED, REPLACE SOON'), ['Found front pads worn to 3 mm [front-pads]', 'Serpentine belt cracked, replace soon [drive-belt]']);
});

test('a finding ends with its line if the next one begins with something else', () => {
  assert.deepEqual(advice('Cabin air filter is dirty, recommend replacement\nRear brake pads are at 3 mm'), ['Cabin air filter is dirty, recommend replacement [cabin-filter]', 'Rear brake pads are at 3 mm [rear-pads]']);
});

test('every finding of a failed inspection counts', () => {
  assert.deepEqual(advice('Failed safety inspection for:\nright rear tire is bald, left low beam out'), ['Right rear tire is bald [new-tires]', 'Left low beam out [bulb]']);
});

test('what was found stands without who was told about it', () => {
  assert.deepEqual(advice('Advised customer that rear brake pads are at 3 mm.\nAdvised customer that the rear license plate is bent.'), ['Rear brake pads are at 3 mm. [rear-pads]', 'The rear license plate is bent.']);
});

test('something broken is worth telling, although no job is about it', () => {
  assert.deepEqual(advice('SERVICE COMMENTS\nBent Skid Plate\nLoose Heat Shield'), ['Bent Skid Plate', 'Loose Heat Shield']);
});

test('“rec. rpl.” is what a quick lube recommends', () => {
  assert.deepEqual(advice('Coolant  Rec. Rpl.\nCabin Filter  Rec. Rpl.'), ['Coolant, Rec. Rpl. [coolant]', 'Cabin Filter, Rec. Rpl. [cabin-filter]']);
});

test('a sentence that goes on in the next line stays one', () => {
  assert.deepEqual(advice(`
Your front brake pads are down to about 3 mm. We recommend that you replace
them together with the rotors before the winter comes.`), ['Your front brake pads are down to about 3 mm. We recommend that you replace them together with the rotors before the winter comes. [front-pads]']);
});

test('in the middle of a slip, a sentence goes on in the next line too', () => {
  assert.deepEqual(advice(`
      NOTE: REPLACE BATTERY SOON.
      THE FIRST FROST IS HARD ON
            A WEAK BATTERY.`), ['Replace battery soon. The first frost is hard on a weak battery. [battery]']);
});

test('advice ends where the next part of the paper begins', () => {
  assert.deepEqual(advice('Rear wiper blade torn, recommend replacement at next visit\nTOTALS------------------------------'), ['Rear wiper blade torn, recommend replacement at next visit [wipers]']);
  assert.deepEqual(advice('RECOMMENDATIONS\nPower steering fluid is dark.\nWarranty 3 years / 36,000 miles.'), ['Power steering fluid is dark. [steering-fluid]']);
});

test('what was offered says that the customer didn’t want it', () => {
  assert.deepEqual(advice('Rear wiper blade. Offered, customer said no     18.00     0.00'), ['Rear wiper blade. Offered, customer said no [wipers]']);
  assert.deepEqual(advice('Rear wiper blade $18. Not done today, call us when you are ready.'), ['Rear wiper blade $18. Not done today [wipers]']);
});

test('an offer is advice with its price, and not what the visit cost', () => {
  const { jobs, cost, advice } = read(invoice(
    'OIL CHANGE                              49.99', 'TOTAL                                   49.99', 'DUE AT YOUR MILEAGE', 'TRANSMISSION FLUID SERVICE             189.99', 'CABIN AIR FILTER                        39.99',
  ));
  assert.deepEqual({ jobs, cost, advice }, { jobs: ['oil'], cost: '49.99', advice: ['Transmission fluid service, $189.99 [transmission-fluid]', 'Cabin air filter, $39.99 [cabin-filter]'] });
});

test('yellow and red are advice, green isn’t', () => {
  assert.deepEqual(advice('GREEN: BATTERY\nYELLOW: FRONT PADS 5 MM\nRED: LEFT REAR TIRE 2/32'), ['Front pads 5 mm [front-pads]', 'Left rear tire 2/32 [new-tires]']);
});

test('the next service counts, although the same work was done today', () => {
  assert.deepEqual(advice('NEXT OIL CHANGE DUE 156,204 MILES OR 09/14/2026'), ['Next oil change due 156,204 miles or 09/14/2026 [oil]']);
  assert.deepEqual(advice('NEXT OIL CHANGE DUE AT 156,204 MILES\nOR MONTH   09   DAY   14   YEAR   26'), ['Next oil change due at 156,204 miles or 09/14/26 [oil]']);
  assert.deepEqual(advice('NEXT OIL CHANGE DUE AT 156,204 MILES\nOR MONTH        DAY        YEAR'), ['Next oil change due at 156,204 miles [oil]']);
});

test('the day and the miles of the next service are one reminder', () => {
  assert.deepEqual(advice('Next Service Date 09/14/2026\nNext Service Mileage 156204'), ['Next Service Date 09/14/2026. Next Service Mileage 156204 [oil]']);
});

test('a light that was checked, a signature, a row of a table and the name of a field are no advice', () => {
  assert.deepEqual(advice(`
Brake light, center - CHECKED
I agree that my car came in with its oil below the minimum.
WORKS FINE NOW, RETURN TO CUSTOMER AFTER 12 MILES
OWNER OR REGISTRATION
VIN ending 0417
18-40-207     REPAIR WINDOW     20417755     12/11/2025`), []);
});

test('lug nuts are advice, how to look after the car and advertising aren’t', () => {
  assert.deepEqual(advice(`
RE-TORQUE LUG NUTS AFTER 50 MILES
DO NOT WASH YOUR CAR FOR 24 HOURS
THANK YOU FOR YOUR BUSINESS
SAVE $10 ON YOUR NEXT BRAKE SERVICE`), ['Re-torque lug nuts after 50 miles']);
});

test('what the customer said is no advice of the shop', () => {
  assert.deepEqual(advice('CUSTOMER STATES PULLS LEFT, NEEDS ALIGNMENT?'), []);
  assert.deepEqual(advice('CUSTOMER COMPLAINS THAT THE TRANSMISSION IS SLIPPING'), []);
});

test('new fluid is no help for a gearbox that is broken', () => {
  assert.deepEqual(advice('TRANSMISSION SLIPPING, NEEDS REPAIR'), ['Transmission slipping, needs repair']);
  assert.deepEqual(advice('Rear differential noisy, rebuild recommended'), ['Rear differential noisy, rebuild recommended']);
  assert.deepEqual(advice('TRANSMISSION FLUID DARK, FLUSH RECOMMENDED'), ['Transmission fluid dark, flush recommended [transmission-fluid]']);
});

test('the story of a repair is no advice', () => {
  assert.deepEqual(advice('Took the door panel off and found that the cable of the window had come loose and was worn, so it could not lift the glass all the way up on that side'), []);
});

test('what was repaired today isn’t advice any more', () => {
  const { advice } = read(invoice('FRONT PADS WORN TO METAL. REPLACED FRONT PADS AND ROTORS     389.00', 'TOTAL                                  389.00'));
  assert.deepEqual(advice, []);
});

test('what one page found and the next one repaired is no advice, and what both of them found counts once', () => {
  const page = (number: number, ...lines: string[]) => ['', 'SADDLE ROAD GARAGE', `INVOICE 4471   03/14/2026     PAGE ${number} OF 2`, ...lines].join('\n');
  const { jobs, advice } = read(`${page(1, 'OIL CHANGE                              49.99', 'Cabin air filter is dirty, recommend replacement', 'Rear brake pads are at 3 mm')}\f${page(2, 'Rear brake pads are at 3 mm', 'CABIN AIR FILTER REPLACED               39.99', 'TOTAL                                   89.98')}`);
  assert.deepEqual([jobs, advice], [['oil', 'cabin-filter'], ['Rear brake pads are at 3 mm [rear-pads]']]);
});

test('a page can begin with a sentence about the one before it', () => {
  assert.deepEqual(read(`
We suggest replacing it before 160,000 miles.
SADDLE ROAD GARAGE
INVOICE 4471   03/14/2026
OIL CHANGE                              49.99
TOTAL                                   49.99`).jobs, ['oil']);
});

test('a zero in the code of a fault that was read as a letter becomes a zero again', () => {
  assert.deepEqual(advice('CODE Po171, RECOMMEND INTAKE GASKET REPLACEMENT'), ['Code P0171, recommend intake gasket replacement']);
});
