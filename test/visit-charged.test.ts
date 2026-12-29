import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, plain, read, visitsOn } from './visit-text.ts';

/** What an invoice says that has all of its prices in one column. A line without one stands as it is. */
const bill = (...lines: (string | [text: string, price: string])[]) =>
  read(invoice(...lines.map((line) => (typeof line === 'string' ? line : `${line[0].padEnd(52)}${line[1].padStart(8)}`))));

test('what somebody has paid for was done, whatever else stands in its line', () => {
  assert.deepEqual(bill(['OIL CHANGE DUE AT 151,000', '52.00'], ['FRONT BRAKE PADS NEED REPLACED', '168.00'], ['TOTAL', '220.00']).jobs, ['oil', 'front-pads']);
});

test('a line with a price that only names what was wrong is a question', () => {
  const { jobs, others, parts, advice } = bill(['BATTERY DEAD', '142.00'], ['OIL CHANGE', '49.50'], ['TOTAL', '191.50']);
  assert.deepEqual([jobs, others, parts, advice], [['battery?', 'oil'], [], [], []]);
  assert.deepEqual(bill(['TRANSMISSION LEAKING', '340.00'], ['TOTAL', '340.00']).jobs, [], 'a leak can be anywhere');
});

test('a paid line that speaks of later is a question', () => {
  assert.deepEqual(bill(['Transmission service within 3,000 miles', '189.00'], ['TOTAL', '189.00']).jobs, ['transmission-fluid?']);
  assert.deepEqual(bill(['Coolant flush at next visit', '119.00'], ['TOTAL', '119.00']).jobs, ['coolant?']);
  assert.deepEqual(bill(['Rear brake pads next month', '168.00'], ['TOTAL', '168.00']).jobs, ['rear-pads?']);
  assert.deepEqual(bill(['Oil change, next service in 5,000 miles', '52.00'], ['TOTAL', '52.00']).jobs, ['oil'], 'the next one is another one');
});

test('a paid line that tells of an earlier day is a question', () => {
  assert.deepEqual(bill(['Battery replaced 12/02/2025', '142.00'], ['TOTAL', '142.00']).jobs, ['battery?']);
  assert.deepEqual(bill(['Battery replaced 03/12/2026', '142.00'], ['TOTAL', '142.00']).jobs, ['battery'], 'the invoice was written two days later');
});

test('one half of a paid line can be about something else that was only recommended', () => {
  const of = (line: string) => {
    const { jobs, others, advice } = bill([line, '145.00'], ['TOTAL', '145.00']);
    return [...jobs, ...others, '|', ...advice].join(' ');
  };
  assert.equal(of('Oil change, tires should be replaced'), 'oil | Tires should be replaced [new-tires]');
  assert.equal(of('Changed oil, front pads worn'), 'oil | Front pads worn [front-pads]', 'and not for that price');
  assert.equal(of('Replace left mirror - recommend new tires'), 'Replace left mirror | Recommend new tires [new-tires]');
  assert.equal(of('Recommend new tires - replaced left mirror'), 'Replaced left mirror | Recommend new tires [new-tires]');
  assert.equal(of('Recommend new tires - replace left mirror'), 'Replace left mirror | Recommend new tires [new-tires]');
  assert.equal(of('TIRE ROTATION DUE FOR COOLANT FLUSH'), 'tire-rotation | Due for coolant flush [coolant]');
  assert.equal(of('OIL CHANGE ALIGNMENT RECOMMENDED'), 'oil | Alignment recommended [alignment]');
  assert.equal(of('Customer declined rotation - reseal oil pan'), 'Reseal oil pan | Customer declined rotation [tire-rotation]');
  assert.equal(of('Timing belt due, replace timing belt'), 'timing-belt |', 'that is the same thing twice');
  assert.equal(of('Repair exhaust leak, set tire pressure'), 'tire-pressure Repair exhaust leak |', 'the leak is what was repaired');
});

test('a fee, a discount or a warranty beside the work only comes along with it', () => {
  const of = (line: string) => {
    const { jobs, others } = bill([line, '145.00'], ['TOTAL', '145.00']);
    return [...jobs, ...others].join(' ');
  };
  for (const line of [
    'Oil change, incl. disposal fee', 'Oil change, coupon applied', 'Oil change (coupon applied)', 'Oil change, 10% discount applied', 'Changed oil, tax included', 'Oil change, no charge for diagnosis', 'Estimate approved - oil change', 'Oil change, not covered by warranty', 'Oil change with shop supplies',
  ]) assert.equal(of(line), 'oil', line);
  for (const line of ['Replaced starter, core returned', 'Replace starter, core returned', 'Replaced starter under warranty', 'Starter, 12 month warranty', 'Replace starter - lifetime warranty', 'Replaced starter, billed to insurance', 'Not covered by warranty. Replaced starter.', 'Estimate approved, replaced starter'])
    assert.match(of(line), /^(?:Replaced? s|S)tarter\b/, line);
  for (const line of ['Oil change - disposal fee', 'Tires, recycling fee charged', 'Alternator - core charge', 'Alternator - extended warranty', 'Oil change - coupon']) assert.equal(of(line), '', line);
});

test('parts that a customer brought along are no supplies of the shop', () => {
  assert.deepEqual(bill(['Install customer supplied battery', '35.00'], ['Shop supplies', '4.00'], ['TOTAL', '39.00']).jobs, ['battery']);
  assert.deepEqual(bill(['Customer supplied rotors installed', '90.00'], ['TOTAL', '90.00']).others, ['Customer supplied rotors installed']);
});

test('a note between the lines of a bill takes nothing back', () => {
  for (const note of ['CUSTOMER WILL WAIT', 'COULD NOT DUPLICATE THE NOISE', 'LOANER CAR DECLINED', 'TAX NOT INCLUDED IN PRICES', 'SURVEY DECLINED', 'COME BACK SOON', 'RECOMMENDED BY A FRIEND', 'WAITING FOR APPROVAL'])
    for (const place of [0, 1, 2]) {
      const lines: (string | [string, string])[] = [['OIL CHANGE', '49.50'], ['FRONT BRAKE PADS', '168.00'], ['TOTAL', '217.50']];
      assert.deepEqual(bill(...lines.toSpliced(place, 0, note)).jobs, ['oil', 'front-pads'], `${note}, ${place}`);
    }
});

test('“customer declined” below a line is about that line, and below a list about all of it', () => {
  assert.deepEqual(bill(['FRONT BRAKE PADS', '168.00'], 'CUSTOMER DECLINED', ['OIL CHANGE', '49.50'], ['TOTAL', '217.50']).jobs, ['front-pads?', 'oil']);
  const { jobs, advice } = bill(['OIL CHANGE', '49.50'], ['TOTAL', '49.50'], '', ['CABIN FILTER', '39.00'], ['AIR FILTER', '28.00'], 'CUSTOMER DECLINED ALL');
  assert.deepEqual([jobs, advice], [['oil'], ['Cabin filter, $39.00 [cabin-filter]', 'Air filter, $28.00 [air-filter]']]);
  assert.deepEqual(bill(['FRONT BRAKE PADS', '168.00'], '-------------------------', 'CUSTOMER DECLINED', ['TOTAL', '168.00']).jobs, ['front-pads'], 'behind a line of dashes begins something else');
});

test('what nobody wanted is advice, although the bill has a line for it', () => {
  const { jobs, advice } = bill(['SYNTHETIC OIL CHANGE', '74.50'], ['WIPER BLADES, CUSTOMER SAID NO', '0.00'], ['TOTAL', '74.50']);
  assert.deepEqual([jobs, advice], [['oil'], ['Wiper blades, customer said no [wipers]']]);
});

test('a list of what nobody wanted above the total leaves the total alone, although it costs more', () => {
  const list = [['Cabin air filter', '64.00'], ['Rear brake pads', '219.00']] as [string, string][];
  for (const heading of ['Declined services', 'Recommended services', 'DECLINED JOBS']) {
    const { jobs, cost, advice } = bill(['Lube, oil and filter', '54.99'], ['Tire rotation', '20.00'], '', heading, ...list, '', ['Total', '74.99']);
    assert.deepEqual({ jobs, cost, advice: advice.length }, { jobs: ['oil', 'tire-rotation'], cost: '74.99', advice: 2 }, heading);
  }
  // Somebody has paid for this list, whatever it is called.
  assert.equal(bill('Recommended services', ...list, '', ['Total', '283.00']).cost, '283.00');
  assert.equal(bill(['Lube, oil and filter', '54.99'], ['Cabin air filter', '64.00'], ['Total', '18.99']).cost, '18.99?');
});

test('what became of a job can stand in the last column', () => {
  const { jobs, cost, advice } = read(invoice(
    'SERVICE                        PRICE       STATUS',
    'LUBE, OIL AND FILTER           54.99       APPROVED',
    'CABIN AIR FILTER               64.00       DECLINED',
    'REAR BRAKE PADS               219.00       NOT DONE',
    'TOTAL                                       54.99',
  ));
  assert.deepEqual({ jobs, cost, advice }, { jobs: ['oil'], cost: '54.99', advice: ['Cabin air filter, $64.00 [cabin-filter]', 'Rear brake pads, $219.00 [rear-pads]'] });
  // Nobody pays for what wasn't done, so one of the two is wrong.
  assert.deepEqual(read(invoice('LUBE, OIL AND FILTER           54.99', 'CABIN AIR FILTER               64.00       DECLINED', 'TOTAL                                      118.99')).jobs, ['oil', 'cabin-filter?']);
});

test('what stands below the sum of a bill was only offered, whatever its heading', () => {
  for (const heading of ['THINGS TO THINK ABOUT', 'FOR THE NEXT PAYDAY', '']) {
    const { jobs, cost, advice } = bill(['OIL CHANGE', '52.00'], ['TOTAL', '52.00'], '', heading, ['COOLANT FLUSH', '119.00'], ['WIPER BLADES', '34.00']);
    assert.deepEqual([jobs, cost, advice], [['oil'], '52.00', ['Coolant flush, $119.00 [coolant]', 'Wiper blades, $34.00 [wipers]']], heading);
  }
});

test('what the total has no room for is a question', () => {
  const { jobs, cost } = bill(['OIL CHANGE', '52.00'], 'WHILE YOU WERE HERE', ['COOLANT FLUSH', '119.00'], ['TOTAL', '52.00']);
  assert.deepEqual([jobs, cost], [['oil', 'coolant?'], '52.00?']);
});

test('of two totals the one that was paid counts', () => {
  const twice = (...paid: [string, string][]) => {
    const { cost, jobs } = bill(['OIL CHANGE', '52.00'], ['TOTAL', '52.00'], ['COOLANT FLUSH', '119.00'], ['TOTAL', '171.00'], ...paid);
    return [cost, jobs];
  };
  assert.deepEqual(twice(), ['171.00', ['oil', 'coolant']]);
  assert.deepEqual(twice(['PAID VISA', '171.00']), ['171.00', ['oil', 'coolant']]);
  assert.deepEqual(twice(['PAID VISA', '52.00']), ['52.00?', ['oil']]);
});

test('what an insurance has paid for was done as well', () => {
  const { cost, jobs, others } = bill(['WINDSHIELD REPAIR', '95.00'], ['TOTAL', '95.00'], ['BILLED TO INSURANCE', '-95.00'], ['CUSTOMER PAYS', '0.00']);
  assert.deepEqual([cost, jobs, others], ['0.00', [], ['Windshield repair']]);
});

test('the sum of everything an inspection recommends is no bill', () => {
  const { jobs, others, cost } = bill('MULTI-POINT INSPECTION', 'RECOMMENDED REPAIRS', ['FRONT BRAKE PADS', '168.00'], ['COOLANT FLUSH', '119.00'], ['TOTAL OF RECOMMENDED REPAIRS', '287.00']);
  assert.deepEqual(jobs.filter((job) => job !== 'look-over'), []);
  assert.deepEqual([others, cost], [[], undefined]);
});

const WANTED: [string, string][] = [['FRONT BRAKE PADS', '168.00'], ['COOLANT FLUSH', '119.00']];

test('the sum of what is only recommended or declined is not the sum of the bill', () => {
  const told = ['Front brake pads, $168.00 [front-pads]', 'Coolant flush, $119.00 [coolant]'];
  const above = bill(['OIL CHANGE', '52.00'], 'RECOMMENDED REPAIRS', ...WANTED, ['RECOMMENDED TOTAL', '287.00'], ['TOTAL', '52.00']);
  assert.deepEqual([above.jobs, above.cost, above.advice], [['oil'], '52.00', told]);
  const below = bill(['OIL CHANGE', '52.00'], ['TOTAL', '52.00'], 'DECLINED REPAIRS', ...WANTED, ['TOTAL DECLINED', '287.00']);
  assert.deepEqual([below.jobs, below.cost, below.advice], [['oil'], '52.00', told]);
});

test('a bill for nothing but recommended repairs is a question until somebody has paid', () => {
  assert.deepEqual(bill('RECOMMENDED REPAIRS', ...WANTED, ['TOTAL', '287.00']).jobs, ['front-pads?', 'coolant?']);
  assert.deepEqual(bill('RECOMMENDED REPAIRS', ...WANTED, ['TOTAL', '287.00'], ['PAID VISA', '287.00']).jobs, ['front-pads', 'coolant']);
  assert.deepEqual(bill(['OIL CHANGE', '52.00'], 'RECOMMENDED REPAIRS', ...WANTED, ['TOTAL', '339.00']).jobs, ['oil', 'front-pads', 'coolant'], 'the oil change was done, so the rest of the sum was too');
});

test('a heading can say that what was recommended was done, but only in words that are known', () => {
  const below = (heading: string) => bill(['OIL CHANGE', '52.00'], heading, 'COOLANT FLUSH', 'BRAKE FLUID FLUSH', ['TOTAL', '52.00']).jobs;
  for (const heading of ['RECOMMENDED SERVICES PERFORMED TODAY', 'RECOMMENDED WORK COMPLETED']) assert.deepEqual(below(heading), ['oil', 'coolant', 'brake-fluid'], heading);
  for (const heading of ['RECOMMENDED SERVICES - NOT PERFORMED TODAY', 'RECOMMENDED SERVICES - NT PERFRMED TODAY']) assert.deepEqual(below(heading), ['oil'], heading);
});

test('one price below a few lines of work was for all of them', () => {
  assert.deepEqual(bill('Oil change', 'Tire rotation', ['TOTAL', '69.95']).jobs, ['oil', 'tire-rotation']);
  assert.deepEqual(bill('1   Oil change, 5W-30 synthetic', '1   Rotate and balance 4 tires', ['TOTAL', '69.95']).jobs, ['oil', 'tire-rotation', 'wheel-balance']);
  for (const line of ['Rotate tires: no', 'Rotate tires?', 'Rotate tires at 156,000 mi'])
    assert.deepEqual(bill('Oil change', line, ['TOTAL', '69.95']).jobs, ['oil'], line);
  for (const line of ['Rotate tires ____', 'Tire rotation available', 'Free tire rotation'])
    assert.deepEqual(bill('Oil change', line, ['TOTAL', '69.95']).jobs, ['oil', 'tire-rotation?'], line);
  const all = ['Oil change', 'Tire rotation', 'Coolant flush', 'Battery replacement', 'Wheel alignment'];
  assert.deepEqual(bill(...all, ['TOTAL', '69.95']).jobs, ['oil?', 'tire-rotation?', 'coolant?', 'battery?', 'alignment?'], 'it can be the list of what the shop does');
  assert.deepEqual(plain(visitsOn(invoice('Oil change', 'Tire rotation', 'TOTAL                 69.95'), { photo: 0.97 })[0]!).jobs, ['oil?', 'tire-rotation?'], 'marks by hand are lost on a photo');
});

test('“brake pads” alone are a question about the side', () => {
  const sides = (...lines: [string, string][]) => visitsOn(invoice(...lines.map(([text, price]) => text.padEnd(52) + price.padStart(8)))).flatMap(({ jobs }) => jobs.map(({ value, sure, or }) => [value, sure, or]));
  assert.deepEqual(sides(['BRAKE PADS REPLACED', '168.00'], ['TOTAL', '168.00']), [['front-pads', false, ['rear-pads']]]);
  assert.deepEqual(sides(['BRAKE PADS', '168.00'], ['REAR ROTORS', '140.00'], ['LABOR', '90.00'], ['TOTAL', '398.00']), [['rear-pads', false, ['front-pads']]], 'the new rotors are a hint');
});

test('the price tells whether tires were bought or only put on', () => {
  const jobs = (...lines: [string, string][]) => bill(...lines, ['TOTAL', lines.reduce((sum, [, price]) => sum + Number(price), 0).toFixed(2)]).jobs;
  assert.deepEqual(jobs(['4 ALL-SEASON TIRES', '480.00'], ['LABOR', '40.00']), ['new-tires']);
  assert.deepEqual(jobs(['FOUR TIRES', '400.00']), ['new-tires']);
  assert.deepEqual(jobs(['4 TIRES, FREE ROTATION', '480.00']), ['new-tires'], 'the rotations are still to come');
  assert.deepEqual(jobs(['4 TIRES W/ ROAD HAZARD INCL. DISPOSAL FEE', '480.00']), ['new-tires']);
  assert.deepEqual(jobs(['TIRES - DISPOSAL FEE', '60.00']), []);
  assert.deepEqual(jobs(['WINTER TIRES', '480.00'], ['MOUNT AND BALANCE WINTER TIRES', '80.00']), ['new-tires', 'wheel-balance']);
  assert.deepEqual(jobs(['WINTER TIRES', '60.00']), ['tire-swap?']);
  assert.deepEqual(jobs(['SEASONAL TIRE CHANGEOVER', '60.00'], ['MOUNT & BALANCE 4 TIRES', '80.00']), ['tire-swap', 'wheel-balance']);
});

test('a page can say what was done before it names the car', () => {
  const { jobs, is } = plain(visitsOn('SADDLE ROAD GARAGE\n03/14/2026\n\nWe changed the oil and the filter and rotated the tires.\n\n2008 Pontiac Torrent, 151,204 miles\nTotal  $69.95')[0]!);
  assert.deepEqual([is, jobs], ['work', ['oil', 'tire-rotation']]);
});

test('a line that begins with a number is not the address of the shop, and hides nothing above it', () => {
  const lines: [string, ...string[]][] = [['2 wiper blades installed', 'wipers'], ['4 wheels balanced', 'wheel-balance'], ['5 quarts of 5W-30'], ['2008 Pontiac Torrent, silver, 151,204 miles'], ['3 year warranty on the part']];
  for (const [line, ...more] of lines) assert.deepEqual(plain(visitsOn(`SADDLE ROAD GARAGE\n03/14/2026\nChanged the oil and the filter\n${line}\nTotal  $69.95`)[0]!).jobs, ['oil', ...more], line);
});
