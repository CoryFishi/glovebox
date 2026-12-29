import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read } from './visit-text.ts';

/** What an invoice says about work that no job stands for, with what was bought for it. */
const told = (...lines: (string | [text: string, price: string])[]) => {
  const total = lines.reduce((sum, line) => sum + (typeof line === 'string' ? 0 : Number(line[1])), 0).toFixed(2);
  const { jobs, others, parts } = read(invoice(...[...lines, ['TOTAL', total] as const].map((line) => (typeof line === 'string' ? line : line[0].padEnd(52) + line[1].padStart(8)))));
  return { jobs, others, parts };
};

test('what somebody has paid for never vanishes, also if no job stands for it', () => {
  assert.deepEqual(told(['Ceramic coating', '640.00']).others, ['Ceramic coating']);
  assert.deepEqual(told(['Oil change', '52.00'], ['License plate holder installed', '25.00']), { jobs: ['oil'], others: ['License plate holder installed'], parts: [] });
  assert.deepEqual(told(['Gold package', '149.00']).others, ['Gold package?'], 'nobody knows what that is');
});

test('what was bought beside the labor was put in', () => {
  assert.deepEqual(told(['Roof rack, black', '310.00'], ['Labor', '90.00']), { jobs: [], others: ['Roof rack, black'], parts: ['Roof rack, black'] });
  assert.deepEqual(told(['Roof rack installed', '310.00'], ['Labor', '90.00']), { jobs: [], others: ['Roof rack installed'], parts: ['Roof rack'] });
  assert.deepEqual(told(['Oil change', '52.00'], ['Cup holder', '31.00'], ['Labor', '20.00']), { jobs: ['oil'], others: [], parts: ['Cup holder'] }, 'beside other work it is only a part');
  assert.deepEqual(told(['Shop towels', '4.00'], ['Labor', '90.00']).others, [], 'nobody comes to the shop for towels');
});

test('the labor of a job is told as the job', () => {
  assert.deepEqual(told(['LABOR TO REPLACE ALTERNATOR', '90.00'], ['ALTERNATOR', '310.00']).others, ['Replace alternator']);
  assert.deepEqual(told(['Labor to install customer’s parts', '90.00']).others, []);
});

test('fees, opening hours and words that say nothing are no work', () => {
  for (const line of ['Shop supplies', 'Trip charge', 'Repair', 'Work done', 'Maintenance', 'Installation', 'Mon-Fri 8 to 5', 'Old tires for disposal', 'Maintenance light reset'])
    assert.deepEqual(told(['Oil change', '52.00'], [line, '12.00']), { jobs: ['oil'], others: [], parts: [] }, line);
});

test('a repair keeps its name although the same line also tells something small', () => {
  for (const line of ['Replaced window motor and reset maintenance light', 'Replaced window motor, washed car', 'Replaced window motor, test drove vehicle', 'REPLACED WINDOW MOTOR AND VACUUM HOSE']) {
    const { jobs, others } = told(['Oil change', '52.00'], [line, '310.00']);
    assert.deepEqual([jobs, others.length, /^Replaced window motor/.test(others[0] ?? '')], [['oil'], 1, true], line);
  }
  for (const line of ['Reset maintenance light', 'Wash and vacuum', 'Vacuumed car', 'Test drove vehicle']) assert.deepEqual(told(['Oil change', '52.00'], [line, '0.00']), { jobs: ['oil'], others: [], parts: [] }, line);
});

test('which of them it was is no title of its own', () => {
  for (const [line, job] of [['Brake pads, front installed', 'front-pads'], ['Wiper blades, set installed', 'wipers'], ['Spark plugs, all six replaced', 'spark-plugs'], ['Air filter, engine replaced', 'air-filter']] as const)
    assert.deepEqual(told([line, '184.00']), { jobs: [job], others: [], parts: [] }, line);
  assert.deepEqual(told(['Oil change, engine replaced', '5200.00']), { jobs: ['oil'], others: ['Engine replaced'], parts: [] });
});

test('a title leaves out the car that stands in front of it', () => {
  for (const line of ['2008 Pontiac Torrent - alternator replacement', '08 Torrent: alternator replacement', 'Pontiac Torrent alternator replacement', '2008 PONTIAC TORRENT AWD, alternator replacement']) assert.deepEqual(told([line, '310.00']).others, ['Alternator replacement'], line);
  assert.deepEqual(told(['2008 Pontiac Torrent     Front struts', '640.00']).others, ['Front struts'], 'the car has a column of its own');
  assert.deepEqual(told(['2008 Pontiac Torrent     Water pump', '140.00'], ['Labor', '90.00']), { jobs: [], others: ['Water pump replaced'], parts: ['Water pump'] });
});

test('a comma inside a number ends no title', () => {
  assert.deepEqual(told(['Performed 150,000 mile service, replaced spark plugs', '310.00']), { jobs: ['spark-plugs'], others: ['Performed 150,000 mile service'], parts: [] });
  assert.deepEqual(told(['Installed four 60,000 mile tires', '640.00']), { jobs: ['new-tires'], others: [], parts: [] });
});

test('things of a car can have the name of a fee', () => {
  assert.deepEqual(told(['Heater core replaced', '640.00']).others, ['Heater core replaced']);
  assert.deepEqual(told(['Exhaust tip installed', '45.00']).others, ['Exhaust tip installed']);
  assert.deepEqual(told(['Re-attached splash shield', '30.00']).others, ['Re-attached splash shield']);
});

test('mounting belongs to the tires and wheels it was done to', () => {
  assert.deepEqual(told(['Four new tires', '480.00'], ['Installation package (mount, balance, valve stems)', '80.00']), { jobs: ['new-tires', 'wheel-balance'], others: [], parts: [] });
  assert.deepEqual(told(['Seasonal changeover, 4 wheels mounted on rims', '90.00']), { jobs: ['tire-swap'], others: [], parts: [] });
});

test('an unknown deed at the beginning makes a line work and no part, also beside other work', () => {
  assert.deepEqual(told(['Oil change', '52.00'], ['Shimmed starter', '175.00']), { jobs: ['oil'], others: ['Shimmed starter'], parts: [] });
  assert.deepEqual(told(['Molded coolant hose', '31.00'], ['Labor', '90.00']).parts, ['Molded coolant hose'], 'that is how it was made');
});

test('grease and clips are parts, also where nobody was paid for the labor alone', () => {
  assert.deepEqual(told(['Oil change', '52.00'], ['Grease', '3.00'], ['Trim clips', '6.00']), { jobs: ['oil'], others: [], parts: ['Grease', 'Trim clips'] });
});

test('a row of a fleet’s job table is work, also without a price', () => {
  const row = (code: string, words: string, price: string) => told('JOB CODE    DESCRIPTION                             AMOUNT', [`${code}   ${words}`, price]);
  assert.deepEqual(row('QT-07-114', 'REPAINT LETTERING ON DOORS', '0.00').others, ['Repaint lettering on doors']);
  assert.deepEqual(row('RT-31-902', 'STRIP VAN FOR DISPOSAL', '0.00').others, ['Strip van for disposal'], 'the whole van, and no fee for old tires');
});

test('the row of a job and the row of its part are told apart', () => {
  assert.deepEqual(told(
    'JOB CODE    DESCRIPTION                   PART NO     AMOUNT', ['BR-20-310   REPLACE BRAKE LINE BRACKET', '40.00'], ['            BRACKET, BRAKE LINE           7741-208', '18.40'],
  ), { jobs: [], others: ['Replace brake line bracket'], parts: ['Brake line bracket 7741-208'] });
});

test('what was booked by mistake and taken back was neither bought nor put in', () => {
  assert.deepEqual(told(['Side step, left', '84.00'], ['Side step, left', '-84.00'], ['Side step, right', '84.00'], ['Labor', '50.00']), { jobs: [], others: ['Right side step'], parts: ['Right side step'] });
});

test('two things that share the word at the end have one title', () => {
  const of = (line: string) => told([line, '480.00']);
  assert.deepEqual(of('Replaced left and right struts, performed alignment'), { jobs: ['alignment'], others: ['Left and right struts replaced'], parts: [] });
  assert.deepEqual(of('REPLACED ENGINE AND CABIN AIR FILTERS'), { jobs: ['air-filter', 'cabin-filter'], others: [], parts: [] });
  assert.deepEqual(of('Replaced radiator and heater hoses, flushed coolant'), { jobs: ['coolant'], others: ['Replaced radiator and heater hoses'], parts: [] });
  assert.deepEqual(of('Struts left and right replaced').others, ['Struts left and right replaced']);
  assert.deepEqual(of('Replaced engine and transmission mounts').others, ['Replaced engine and transmission mounts']);
  // These are two things of their own.
  assert.deepEqual(of('Replaced engine and oil'), { jobs: ['oil'], others: ['Replaced engine'], parts: [] });
  assert.deepEqual(of('Changed clutch and transmission fluid'), { jobs: ['transmission-fluid'], others: ['Changed clutch'], parts: [] });
});

test('a low beam is a lamp, and nothing that runs low', () => {
  const { jobs, advice } = read(invoice('Replaced high and low beam bulbs                 80.00', 'TOTAL                                            80.00'));
  assert.deepEqual({ jobs, advice }, { jobs: ['bulb'], advice: [] });
});

test('the turned names of a dealer are written the way people say them', () => {
  const fitted = (name: string) => told([name, '180.00'], ['LABOR', '100.00']);
  assert.deepEqual(fitted('2 45251-T2F-A01 DISK, FR. BRAKE'), { jobs: [], others: ['Front brake disk'], parts: ['Front brake disk 45251-T2F-A01, 2'] });
  assert.deepEqual(fitted('1 12345678 HUB ASM,FRT WHL'), { jobs: [], others: ['Front wheel hub assembly replaced'], parts: ['Front wheel hub assembly 12345678'] });
  assert.deepEqual(fitted('45022-T2F-A01 PAD SET, RR.'), { jobs: ['rear-pads'], others: [], parts: ['Rear pad set 45022-T2F-A01'] });
  assert.deepEqual(fitted('SHOCK ABSORBER UNIT, L. FR.').parts, ['Shock absorber unit, left front']);
  assert.deepEqual(fitted('TENSIONER ASM,DRV BELT').parts, ['Drive belt tensioner assembly']);
});

test('RR is the right side in the rear, unless brakes, two things or a catalog are named', () => {
  const title = (line: string) => told([line, '180.00'], ['LABOR', '100.00']).others;
  assert.deepEqual(title('RR CALIPER'), ['Right rear caliper replaced']);
  assert.deepEqual(title('FR STRUT'), ['Front right strut replaced']);
  assert.deepEqual(title('RR SHOCKS'), ['Rear shocks replaced']);
  assert.deepEqual(title('REPLACED RR BRAKE HOSE'), ['Replaced rear brake hose']);
  assert.deepEqual(title('STABILIZER LINK, FR'), ['Front stabilizer link']);
  assert.deepEqual(title('FR AND RR STRUTS'), ['Front and rear struts replaced']);
  assert.deepEqual(title('REPLACED LF AND RR SHOCKS'), ['Replaced left front and right rear shocks']);
});

test('the work says which filter an air filter is', () => {
  const jobs = (...lines: [string, string][]) => told(...lines).jobs;
  assert.deepEqual(jobs(['Replace cabin air filter', '40.00'], ['FILTER, AIR', '22.00']), ['cabin-filter']);
  assert.deepEqual(jobs(['Replace engine air filter', '40.00'], ['FILTER, AIR', '22.00']), ['air-filter']);
  assert.deepEqual(jobs(['Oil change', '40.00'], ['FILTER, AIR', '22.00']), ['oil', 'air-filter?'], 'nobody knows which one');
});

test('a part that is made for the thing of a job isn’t the job', () => {
  assert.deepEqual(told(['REPLACE REAR BRAKE HOSE', '140.00'], ['HOSE ASM,RR BRK', '42.00']), { jobs: [], others: ['Replace rear brake hose'], parts: ['Rear brake hose assembly'] });
  assert.deepEqual(told(['PROGRAM KEY FOB', '60.00'], ['BATTERY,KEYLESS ENTRY XMTR', '9.00']).jobs, ['key-battery']);
});

test('a light that is on is a complaint of its own', () => {
  assert.deepEqual(told('Check engine light on', ['Replaced gas cap', '69.95']).others, ['Replaced gas cap']);
  assert.deepEqual(told('Oil light comes on', ['Replaced oil pressure sensor', '89.95']).others, ['Replaced oil pressure sensor']);
});

test('what was found is no work, and it never hides the repair', () => {
  const repair: [string, string] = ['Replace the cracked vent hose', '42.00'];
  assert.deepEqual(told(['Find out why it stalls', '120.00'], 'Scanned it first. Smoke test shows a leak at the intake and a cracked vent hose.', repair).others, ['Find out why it stalls', repair[0]]);
  assert.deepEqual(told(['Test shows a cracked vent hose behind the intake', '120.00'], repair).others, [repair[0]]);
  assert.deepEqual(told(['Find out why the engine light is on', '120.00'], 'Smoke comes from a cracked vent hose.', repair).others, ['Find out why the engine light is on', repair[0]], 'the first line is complete');
});

test('a diagnosis names the code that was found', () => {
  const found = (...below: (string | [string, string])[]) => told(['Diagnostic', '95.00'], ...below).others;
  assert.deepEqual(found('Code P0442, small leak'), ['Diagnostic, P0442']);
  assert.deepEqual(found('Codes P0301 and P0303 stored'), ['Diagnostic, P0301, P0303']);
  assert.deepEqual(found('¿Code P0442, small leak'), ['Diagnostic'], 'one wrong digit makes it another code');
  for (const none of ['Customer says the store read P0442.', 'P0442 is no longer present', 'No P0442 found']) assert.deepEqual(found(none), ['Diagnostic'], none);
  assert.deepEqual(found(['Replaced horn relay', '36.00'], 'Code P0442 stored'), ['Diagnostic', 'Replaced horn relay'], 'it belongs to something else');
});

test('the tires a shop keeps over the winter are told once', () => {
  assert.deepEqual(told(['Tire swap', '60.00'], ['Tire hotel', '45.00'], 'Summer tires stored until April 2027.'), { jobs: ['tire-swap'], others: ['Summer tires stored until April 2027'], parts: [] });
});

test('words that are hard to read are never a sure title', () => {
  assert.deepEqual(told(['Replaced door hinge pins', '149.00']).others, ['Replaced door hinge pins']);
  assert.deepEqual(told(['¿Replaced dxor hinge pins', '149.00']).others, ['Replaced dxor hinge pins?']);
});
