import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read, type Given } from './visit-text.ts';

/** The jobs on an invoice with these lines. */
const jobs = (lines: string, given?: Given) => read(invoice(...lines.replace(/^\n/, '').split('\n')), given).jobs;
const others = (lines: string) => read(invoice(...lines.replace(/^\n/, '').split('\n'))).others;

test('what was charged was done, and so was what a sentence says', () => {
  assert.deepEqual(jobs(`
LUBE OIL & FILTER                       49.99
R&R FRT BRK PADS                       189.00
TOTAL                                  238.99`), ['oil', 'front-pads']);
  assert.deepEqual(jobs(`
Replaced front pads and rotors. Flushed the brake fluid.
Labor                                  240.00
Parts                                  180.00
Total                                  420.00`), ['front-pads', 'brake-fluid']);
});

test('what is recommended, declined or due isn’t done', () => {
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
TOTAL                                   49.99

RECOMMENDED SERVICES
  CABIN AIR FILTER                      39.99
  BRAKE FLUID EXCHANGE                  99.00
DECLINED
  WIPER BLADES                          24.99
NEXT SERVICE
  TIRE ROTATION at 156,204 miles`), ['oil']);
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
AIR FILTER                            DECLINED
FRONT BRAKE PADS 3 MM, RECOMMEND REPLACEMENT
Customer declined coolant flush at this time.
We suggest spark plugs before 160,000 miles.
TOTAL                                   49.99`), ['oil']);
});

test('what needs to be replaced wasn’t yet, but what had to be was', () => {
  const { jobs: done, advice } = read(invoice('FULL SYNTHETIC OIL CHANGE               79.95', 'FRONT BRAKE PADS NEED TO BE REPLACED', 'CABIN FILTER NEEDS REPLACED', 'Air filter must be replaced soon', 'Recommending that the serpentine belt be replaced.', 'TOTAL                                   79.95'));
  assert.deepEqual(done, ['oil']);
  assert.deepEqual(advice, ['Front brake pads need to be replaced [front-pads]', 'Cabin filter needs replaced [cabin-filter]', 'Air filter must be replaced soon [air-filter]', 'Recommending that the serpentine belt be replaced. [drive-belt]']);
  assert.deepEqual(jobs('Front pads had to be replaced          189.00'), ['front-pads']);
});

test('what was declined or not needed wasn’t done, although the form has a line for it', () => {
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
AIR FILTER - DECLINED
N/C AIR FILTER LABOR                     0.00
(DANA) new wipers were not needed
INSTALL WIPERS, PAIR                     0.00
TOTAL                                   49.99`), ['oil']);
  assert.deepEqual(jobs(`
CABIN FILTER - DECLINED
CABIN FILTER REPLACED                   39.99
TOTAL                                   39.99`), ['cabin-filter'], 'somebody has paid for it in the end');
});

test('a list in green, yellow and red says what a shop saw, not what it did', () => {
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
TOTAL                                   49.99

COURTESY CHECK            GREEN   YELLOW   RED
  Wiper blades              X
  Air filter                        X
  Battery                   X
  Front brake pads                           X
  Tire tread                X`), ['oil', 'look-over']);
});

test('coupons, slogans and small print say nothing about the work', () => {
  assert.deepEqual(jobs(`
TIRES - BRAKES - ALIGNMENT - STATE INSPECTION
OIL CHANGE                              49.99
TOTAL                                   49.99

$10 OFF YOUR NEXT TIRE ROTATION WITH THIS COUPON
ASK ABOUT OUR LIFETIME ALIGNMENT!
All brake pads carry a lifetime warranty.
We are not responsible for batteries left over 30 days.`), ['oil']);
});

test('what the customer said or asked is no work', () => {
  assert.deepEqual(jobs(`
CUSTOMER STATES BRAKES SQUEAL, CHECK AND ADVISE. ALSO WANTS A NEW BATTERY
REPLACED REAR BRAKE PADS               179.00
TOTAL                                  179.00`), ['rear-pads']);
});

test('what stands below a complaint was done because of it', () => {
  for (const complaint of ['CUSTOMER STATES NO HEAT', 'Reason for visit: it pulls to the right', 'REASON FOR VISIT\nIT PULLS TO THE RIGHT', 'CUSTOMER REQUESTS A FULL CHECK', 'CUSTOMER STATES THE FOLLOWING:\nBRAKES GRIND\nOIL CHANGE DUE'])
    assert.deepEqual(jobs(`${complaint}\nFRONT BRAKE PADS REPLACED              189.00\nCOOLANT FLUSH                           90.00\nTOTAL                                  279.00`), ['front-pads', 'coolant'], complaint);
});

test('a sentence that is only a deed is about the one before it', () => {
  const told = (...lines: string[]) => {
    const { jobs, others, advice } = read(invoice('OIL CHANGE                              49.99', 'TOTAL                                   49.99', ...lines));
    return { jobs: jobs.filter((job) => job !== 'oil'), others, advice };
  };
  for (const lines of [['Air filter dirty. Replaced.'], ['Air filter dirty.', 'Replaced.'], ['AIR FILTER DIRTY. CUSTOMER APPROVED. REPLACED AND ROAD TESTED.'], ['The air filter was dirty. We replaced it.'], ['AIR FILTER - DIRTY - REPLACED']])
    assert.deepEqual(told(...lines), { jobs: ['air-filter'], others: [], advice: [] }, lines.join(' / '));
  assert.deepEqual(told('Coolant low. Topped off.').jobs, ['coolant-top-up']);
  assert.deepEqual(told('Both rear shocks were leaking. Replaced them.').others, ['Both rear shocks were leaking, replaced them']);
  assert.deepEqual(told('Brake pads were worn out. Replaced them, and the rotors too.').jobs, ['front-pads?']);
  for (const [line, advice] of [['Air filter dirty. Not replaced.', 'Air filter dirty. [air-filter]'], ['Air filter dirty. Customer declined.', 'Air filter dirty. [air-filter]'], ['Front pads worn. Replaced rear.', 'Front pads worn. [front-pads]']] as const)
    assert.deepEqual(told(line), { jobs: [], others: [], advice: [advice] }, line);
});

test('“we also” begins advertising, or a sentence about what was done', () => {
  const told = (line: string) => read(invoice('OIL CHANGE                              49.99', 'TOTAL                                   49.99', line));
  assert.deepEqual(told('We also rotated the tires.').jobs, ['oil', 'tire-rotation']);
  assert.deepEqual(told('We also recommend new wiper blades.').advice, ['We also recommend new wiper blades. [wipers]']);
  for (const line of ['We also rotate tires.', 'We also offer brake fluid flushes.', 'We also do alignments.']) assert.deepEqual([told(line).jobs, told(line).advice], [['oil'], []], line);
});

test('a line that only leads to the next page is no heading', () => {
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
CONTINUED ON NEXT PAGE
CABIN AIR FILTER REPLACED               39.99
TOTAL                                   89.98`), ['oil', 'cabin-filter']);
});

test('the oil in an engine that was opened belongs to the repair, unless the owner paid for it', () => {
  const bill = (filter: string, oil: string, total: string) => jobs(`
REPLACE HEAD GASKET                   1450.00
CYLINDER HEAD GASKET SET               210.00
OIL FILTER PF61                        ${filter}
DEXOS 5W-30               6            ${oil}
TOTAL                                 ${total}`);
  assert.deepEqual(bill('  0.00', '  0.00', '1660.00'), []);
  assert.deepEqual(bill('  9.00', ' 36.00', '1705.00'), ['oil']);
});

test('a check counts if somebody wrote it down as work, and the points of a long list are one look-over', () => {
  assert.deepEqual(jobs(`
BATTERY TEST                            10.00
BRAKE INSPECTION                        20.00
TOTAL                                   30.00`), ['battery-check', 'brake-check']);
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
CHECKED BATTERY
CHECKED BELTS
CHECKED BRAKES
CHECKED EXHAUST
CHECKED COOLING SYSTEM
TOTAL                                   49.99`), ['oil', 'battery-check', 'belt-check', 'brake-check', 'exhaust-check', 'cooling-check']);
  assert.deepEqual(jobs(`
OIL CHANGE                              49.99
TIRE PRESSURE    SET TO 33 PSI
WASHER FLUID     FILLED
AIR FILTER       CHECKED OK
WIPERS           CHECKED OK
BELTS            CHECKED OK
TRANS FLUID      CHECKED OK
TOTAL                                   49.99`), ['oil', 'tire-pressure', 'washer-fluid', 'look-over']);
});

test('a battery that was tested and is weak was only tested', () => {
  const { jobs, advice } = read(invoice('OIL CHANGE                              49.99', 'TOTAL                                   49.99', 'Battery tested 390 CCA of 640, replace soon.'));
  assert.deepEqual([jobs, advice], [['oil', 'battery-check'], ['Battery tested 390 CCA of 640, replace soon. [battery]']]);
});

test('the parts of a job next to labor prove it', () => {
  assert.deepEqual(jobs(`
QTY  PART          DESCRIPTION             PRICE
1    DL-3980       OIL FILTER               8.99
5    0W20-QT       SYNTHETIC OIL 0W-20     34.95
                   LABOR                   25.00
                   TOTAL                   68.94`), ['oil']);
});

test('a title without a price was done if its labor and parts stand below it', () => {
  assert.deepEqual(jobs(`
FRONT BRAKE SERVICE, PADS AND ROTORS
  Labor 1.8 hr                         252.00
  Brake pads, front, ceramic            78.00
  Brake rotor, front x2                124.00
TOTAL                                  454.00`), ['front-pads']);
});

test('what a package has in it but nobody charged for is unsure', () => {
  const list = jobs(`
SPRING PACKAGE                          89.99
  Oil change
  Tire rotation
TOTAL                                   89.99`);
  assert.deepEqual(list.map((job) => job.replace('?', '')), ['oil', 'tire-rotation']);
});

test('rotations to come are sold with new tires', () => {
  assert.deepEqual(jobs(`
235/65R17 MICHELIN DEFENDER2         4     189.00    756.00
INSTALLATION: MOUNT, LIFETIME BALANCE AND ROTATION   100.00
TOTAL                                                856.00`), ['new-tires', 'wheel-balance']);
});

test('a warranty job without a price was done', () => {
  assert.deepEqual(jobs(`
RECALL 24V-118 HYBRID CONTROL MODULE SOFTWARE UPDATE     N/C
TIRE ROTATION                                            N/C
CUSTOMER TOTAL                                          0.00`), ['recall', 'software', 'tire-rotation']);
});

test('drained and refilled is new, topped off is not', () => {
  assert.deepEqual(jobs('Replaced water pump, refilled the cooling system      640.00\nTotal      640.00'), ['coolant']);
  assert.deepEqual(jobs('REPLACED UPPER RADIATOR HOSE      140.00\nTOPPED OFF COOLANT      12.00\nTOTAL      152.00'), ['coolant-top-up']);
});

test('owners’ own notes count as work', () => {
  const { is, on, miles, jobs } = read('3/22/25 - 141,870 mi\nChanged oil and filter, Mobil 1 5W-30\nNew cabin filter, rotated tires');
  assert.deepEqual([is, on, miles, jobs], ['work', '2025-03-22', '141870', ['oil', 'cabin-filter', 'tire-rotation']]);
});

test('a form that is ticked off says yes or no', () => {
  assert.deepEqual(jobs(`
CHANGE OIL             YES
ROTATE TIRES           NO
REPLACE AIR FILTER     N/A
TOTAL                                   49.99`), ['oil']);
});

test('work that no job stands for is told in the words of the paper', () => {
  assert.deepEqual(others(`
REPLACED LF WHEEL HUB AND BEARING      389.00
TOTAL                                  389.00`), ['Replaced left front wheel hub and bearing']);
  assert.deepEqual(others(`
Service call: jump start                65.00
Total                                   65.00`), ['Jump start']);
  assert.deepEqual(others(`
OIL CHANGE                              49.99
SHOP SUPPLIES                            4.00
HAZARDOUS WASTE                          2.50
LABOR                                   20.00
TOTAL                                   76.49`), [], 'fees are no work');
});

test('why it was done, what an hour costs, the wash and the test drive afterwards are not worth telling', () => {
  assert.deepEqual(others(`
Hourly labor rate 118.00
Code P0133 stored. Installed new oxygen sensor and cleared the code.   205.00
BRAKE LABOR                                                             90.00
Finished the approved job and took the car for a drive
VACUUM AND WASH                                                          0.00
TOTAL                                                                  295.00`), ['Installed new oxygen sensor and cleared the code']);
});

test('a bracket that was cut off is left out', () => {
  assert.deepEqual(others(`
Repair / Paint Left Fender (Used Or    640.00
TOTAL                                  640.00`), ['Repair / Paint Left Fender']);
});

test('letters that were read wrong don’t keep a job from being sure on a clear photo', () => {
  assert.deepEqual(jobs(`
TlRE ROTATI0N                           20.00
CABlN AlR FILTER REPLACED               45.00
TOTAL                                   65.00`, { photo: 0.95 }), ['tire-rotation', 'cabin-filter']);
});

test('a job that is hard to read is unsure', () => {
  assert.deepEqual(jobs(`
TIRE ROTATION                           20.00
OIL CH¿ANGE                              45.00
TOTAL                                   65.00`, { photo: 0.95 }), ['tire-rotation', 'oil?']);
});

test('words that sound like something else are still the work they stand for', () => {
  assert.deepEqual(jobs('SIGNATURE SERVICE OIL CHANGE 5W-30      59.99\nTOTAL                                   59.99'), ['oil'], 'no signature');
  assert.deepEqual(jobs('FULL SYNTHETIC OIL CHANGE               79.99\nTOTAL                                   79.99'), ['oil'], 'nothing was full');
  assert.deepEqual(jobs('FRONT BRAKE PADS REPLACED              180.00\nTOTAL                                  180.00\nPAID WITH CASH APP'), ['front-pads'], 'no software');
  assert.deepEqual(others('FLAT TIRE REPAIR, ROADSIDE              85.00\nTOTAL                                   85.00'), ['Flat tire repair, roadside'], 'no tow');
});

test('two tables beside each other are read one after the other', () => {
  const { jobs, parts, cost } = read(invoice(
    'QTY  PART             AMOUNT      LABOR DESCRIPTION            AMOUNT',
    '1    OIL FILTER         8.99      CHANGE OIL AND FILTER         25.00',
    '5    5W30 OIL          24.95      ROTATE TIRES                  20.00',
    '1    AIR FILTER        18.50      REPLACE AIR FILTER             5.00',
    '                                  TOTAL                        102.44',
  ));
  assert.deepEqual([jobs, parts, cost], [['oil', 'tire-rotation', 'air-filter'], ['Oil filter', '5W-30 oil, 5', 'Air filter'], '102.44']);
});

test('a list in small letters is no sentence, neither with its heading nor from line to line', () => {
  const { jobs, advice } = read(invoice(
    'Services performed', 'Oil and filter change', 'tire rotation', 'Total                                   69.95', '',
    'Recommended next time', 'front brake pads                       240.00', 'rear brake pads                        220.00',
  ));
  assert.deepEqual([jobs, advice], [['oil', 'tire-rotation'], ['Front brake pads, $240.00 [front-pads]', 'Rear brake pads, $220.00 [rear-pads]']]);
});

test('a check list in small letters is no sentence either', () => {
  const { shop, jobs } = read('lone oak garage\n8820 fm 555, tall grass, tx 78599\nhorn                 pass\nwindshield wipers    pass\nseat belts           pass\ncabin air filter     pass\n\ntire rotation       20.00\ntotal               20.00\n02/24/2026');
  assert.deepEqual([shop, jobs], ['lone oak garage', ['tire-rotation']]);
});

test('what has a price below a complete bill was only offered', () => {
  const { jobs, cost, advice } = read(invoice(
    'Oil and filter change                   49.95', 'Tire rotation                           20.00', 'Subtotal                                69.95', 'Tax                                      4.20', 'Total                                   74.15',
    'Brake fluid exchange                    99.99',
  ));
  assert.deepEqual([jobs, cost, advice], [['oil', 'tire-rotation'], '74.15', ['Brake fluid exchange, $99.99 [brake-fluid]']]);
});

test('prices below a total only belong to it if they lead to it', () => {
  const mail = (...lines: string[]) => read(['Saddle Road Garage', '03/14/2026', 'Hi Dana, here is what we did:', '- Oil and filter change', '- Multi-point inspection', 'Your total was $49.95, paid with Visa.', ...lines].join('\n')).jobs;
  assert.deepEqual(mail('- Brake fluid exchange ($139.00)'), ['oil', 'look-over', 'brake-fluid?']);
  assert.deepEqual(mail('What wesuggest for next time:', '- Brake fluid exchange ($139.00)'), ['oil', 'look-over']);
  assert.deepEqual(read('Saddle Road Garage\n03/14/2026\nTotal                 $69.95\nOil and filter change  49.95\nTire rotation          20.00').jobs, ['oil', 'tire-rotation']);
});

test('an inspection between other work is one of the things that were done, and no heading', () => {
  const list = (...lines: string[]) => read(['Saddle Road Garage', '03/14/2026', ...lines].join('\n')).jobs;
  assert.deepEqual(list('Work performed:', '- Oil and filter change', '- Multi-point inspection', '- Tire rotation', 'Total  49.95'), ['oil', 'look-over', 'tire-rotation']);
  assert.deepEqual(list('Services performed', 'Oil and filter change', 'Multi-point inspection', 'Tire rotation', 'Total  49.95'), ['oil', 'look-over', 'tire-rotation']);
  assert.deepEqual(list('Oil and filter change  49.95', 'Courtesy multi-point inspection', 'Total  49.95'), ['oil', 'look-over']);
  assert.deepEqual(list('Oil and filter change  49.95', 'Total  49.95', 'Ask about our free multi-point inspection'), ['oil']);
  assert.deepEqual(list('Oil and filter change  49.95', 'Total  49.95', 'Next visit:', '- Tire rotation', '- Multi-point inspection'), ['oil']);
});

test('a price below a check list is not the one of its last points', () => {
  assert.deepEqual(jobs(`
CHANGE OIL                YES
INSPECT WIPERS            OK
CHECK TIRE PRESSURE       33/33
LUBRICATE CHASSIS         SEALED
                                        64.99
TOTAL                                   64.99`), ['oil']);
});

test('the cause of the work is no heading of a list', () => {
  const { jobs, advice } = read(invoice('CAUSE        MAINTENANCE DUE', 'CORRECT-IO-N CHANGED ENGINE OIL AND FILTER, ROTATED TIRES', 'LABOR                                   62.95', '15400-PLM-A02    FILTER, OIL             8.62', '94109-14000      WASHER, DRAIN PLUG      0.61', 'TOTAL                                   72.18'));
  assert.deepEqual([jobs, advice], [['oil', 'tire-rotation'], []]);
});

test('nobody knows whether something was done if its heading can’t be read', () => {
  const lines = ['Oil and filter change                   49.95', 'Total                                   49.95', 'Nhaa we ou¿¿ggead dovnentte', '- Brake fluid exchange', '- Tires rotated'];
  assert.deepEqual(jobs(lines.join('\n'), { photo: 0.95 }), ['oil', 'brake-fluid?', 'tire-rotation']);
  // Below a heading that says so, the same line was done.
  assert.deepEqual(jobs(lines.with(2, 'What we did today').join('\n'), { photo: 0.95 }), ['oil', 'brake-fluid', 'tire-rotation']);
});

test('labor alone is no work worth telling, the glass it was for is', () => {
  assert.deepEqual(others(`
FW05912GTYN WINDSHIELD, ACOUSTIC       412.00
INSTALL LABOR                          120.00
RECAL-STATIC FORWARD CAMERA            195.00
TOTAL                                  727.00`), ['Windshield replaced', 'Recal-static forward camera']);
  assert.deepEqual(others(`
REPLACED WATER PUMP
LABOR, 5.5 HOURS                       605.00
WATER PUMP                             120.00
TOTAL                                  725.00`), ['Replaced water pump']);
});
