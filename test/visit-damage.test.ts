import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read } from './visit-text.ts';

/** What a bill comes to if one of its words was read wrong. */
const readWith = (text: string) => (right: string, wrong: string) => {
  assert.ok(text.includes(right), right);
  return read(text.replace(right, wrong), { photo: 0.97 });
};

test('“declined” counts, whatever became of its letters', () => {
  const as = readWith(invoice(
    'Lube, oil and filter                    54.99',
    'Tire rotation                DECLINED',
    'Total                                   54.99',
  ));
  for (const word of ['DECLINED', 'DEC LINED', 'D ECLINED', 'ECLINED', 'DELINED', 'DECLINE']) assert.deepEqual(as('DECLINED', word).jobs, ['oil'], word);
});

test('the heading above what nobody wanted is one with a letter less', () => {
  const as = readWith(invoice(
    'REPLACED FRONT BRAKE PADS              210.00',
    'TOTAL                                  210.00',
    '',
    'DECLINED JOBS',
    'CABIN AIR FILTER',
    'REAR BRAKE PADS',
  ));
  const advice = ['Cabin air filter [cabin-filter]', 'Rear brake pads [rear-pads]'];
  for (const heading of ['DECLINED JOBS', 'DECLINE JOBS', 'ECLINED JOBS', 'DECL INED JOBS']) {
    const { jobs, advice: said } = as('DECLINED JOBS', heading);
    assert.deepEqual({ jobs, said }, { jobs: ['front-pads'], said: advice }, heading);
  }
  // 'C' begins no new part of the invoice here.
  assert.deepEqual(as('CABIN', 'C ABIN').advice, ['C abin air filter [cabin-filter]', advice[1]]);
});

test('a verb without a thing behind it is no sentence, even if there’s a dot', () => {
  const as = readWith(invoice(
    'CHANGE CABIN FILTER, ROTATE TIRES, INSPECT FRONT AND REAR BRAKES        89.95',
    'TOTAL                                                                   89.95',
  ));
  assert.deepEqual(as('INSPECT FRONT', 'INSPECT.FRONT').jobs, ['cabin-filter', 'tire-rotation', 'brake-check']);
  assert.deepEqual(as('FRONT AND', 'FRONT.AND').jobs, ['cabin-filter', 'tire-rotation', 'brake-check']);
});

test('the total is one with a letter missing', () => {
  const as = readWith(invoice('Oil change          49.00', 'Air filter          21.00', 'Total               70.00'));
  for (const word of ['Total', 'otal', 'Ttal', 'Toal', 'Totl', 'T otal', 'Tot al']) assert.equal(as('Total', word).cost, '70.00', word);
});

test('“not” and “said no” still turn a sentence around with a letter missing', () => {
  const as = readWith(invoice(
    'Oil change                              49.00',
    'Replace wiper blades                     0.00',
    'Wiper blades not needed',
    'Total                                   49.00',
    '',
    'Air filter, set. Offered, customer said no.',
  ));
  for (const [right, wrong] of [['not needed', 'no t needed'], ['not needed', 'nt needed'], ['not needed', 'ot needed'], ['Wiper blades not', 'iper blades not'], ['not needed', 'no-t needed'], ['not needed', 'no needed'], ['said no', 'sid no'], ['said no', 'aid no'], ['said no', 'sa id no'], ['said no', 'said n']] as const) {
    assert.deepEqual(as(right, wrong).jobs, ['oil'], wrong);
  }
});

test('a sentence can end without the space behind its dot', () => {
  const as = readWith(invoice(
    'Replaced alternator                    312.00',
    'Total                                  312.00',
    '',
    'Front pads look thin, about 3 mm. Have them checked soon.',
    'The battery was dying. If it cranks slowly, get it tested.',
  ));
  for (const [right, wrong] of [['mm. Have', 'mm.Have'], ['mm. Have', 'mm..Have'], ['3 mm. Have', '3 m m. Have'], ['mm. Have', 'mm. ave'], ['dying. If', 'dying.If'], ['dying. If', 'dyin g. If']] as const) assert.deepEqual(as(right, wrong).jobs, [], wrong);
  const inCapitals = readWith(invoice('OIL CHANGE                              49.00', 'TOTAL                                   49.00', '', 'TOPPED OFF ALL FLUIDS. REAR TIRES 4/32, REPLACE SOON.'));
  assert.deepEqual(inCapitals('FLUIDS. REAR', 'FLUIDS.REAR').jobs, ['oil']);
});

test('an address with dots in it stays one', () => {
  assert.deepEqual(read(invoice('Oil change                              49.00', 'Total                                   49.00', '', 'Rate us at WWW.SADDLEROAD.EXAMPLE or write to Office.Saddle@saddleroad.example')).advice, []);
});

test('the title of an emissions test is one with a letter missing', () => {
  const as = readWith(`
VEHICLE EMISSIONS INSPECTION REPORT        PASSED
STATION 14      LANE 3
TEST DATE 03/14/2026
2008 PONTIAC TORRENT       ODOMETER 151,204
GAS CAP PRESSURE TEST      PASS
FEE PAID                   $17.00`);
  for (const word of ['EMISSIONS', 'EM ISSIONS', 'MISSIONS', 'EMSSIONS', 'EMISSINS']) assert.deepEqual(as('EMISSIONS', word).jobs, ['inspection'], word);
});

test('what the insurance paid isn’t the owner’s, whatever became of “paid”', () => {
  const as = readWith(invoice(
    'Repair rear bumper                   1,240.00',
    'Total                                1,240.00',
    'Paid by insurance, check 88410         740.00',
    'Customer pays deductible               500.00',
  ));
  for (const [right, wrong] of [['Paid by', 'Pad by'], ['Paid by', 'aid by'], ['Paid by', 'Paid b y'], ['Paid by', 'Paid b-y'], ['Paid by', 'Paid y']] as const) assert.equal(as(right, wrong).cost?.replace('?', ''), '500.00', wrong);
});

test('a heading isn’t the beginning of the line below it because that has lost its first letter', () => {
  const as = readWith(invoice(
    'Replace the cracked PCV hose            38.60',
    'Total                                   38.60',
    '',
    'What we suggest',
    'Upper intake gasket set, about $420 with labor. While it is',
    'apart, clean the throttle body and put in a new air filter.',
  ));
  assert.deepEqual(as('Upper', 'pper').jobs, []);
});

test('the cause of a repair is one with a letter missing', () => {
  const as = readWith(invoice(
    'A  CHECK ENGINE LIGHT IS ON',
    '   CAUSE: tested the fuel pump circuit and the exhaust, found a broken wire',
    '   CORRECTION: repaired the wire      120.00',
    'TOTAL                                 120.00',
  ));
  for (const word of ['AUSE:', 'CUSE:', 'CAUS:']) assert.deepEqual(as('CAUSE:', word).jobs, [], word);
});
