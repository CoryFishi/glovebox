import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read } from './visit-text.ts';

const GARAGE = 'SADDLE ROAD GARAGE\n412 Saddle Road, Benson, AZ 85602';

test('what a parts store sold isn’t in the car yet', () => {
  const { is, jobs, meant, parts } = read('PARTS BARN #4483\n02/07/2026 17:36\nDURALIFE GOLD BATTERY H6 AGM     219.99\nSUBTOTAL                         219.99\nTAX                               19.14\nTOTAL                            239.13');
  assert.deepEqual([is, jobs, meant, parts], ['parts', [], ['battery'], ['Duralife gold battery H6 AGM']]);
});

test('a store that has put it in was paid for work', () => {
  const { is, jobs } = read('PARTS BARN #4483\n02/07/2026 17:36\nDURALIFE GOLD BATTERY H6 AGM     219.99\nBATTERY INSTALLATION              20.00\nTOTAL                            239.99');
  assert.deepEqual([is, jobs], ['work', ['battery']]);
});

test('a garage that was paid for installing something has worked, whatever else it sells', () => {
  const { is, jobs } = read('TREADLINE TIRE & WHEEL\nStore 114     Salesperson: 22\nDate: 10/08/2026     Mileage: 64210\n2 225/55R17 97H TRAILHAND AS4   338.00\nINSTALLATION & LIFETIME SPN BALAN CING   80.00\nTPMS SERVICE KIT   16.00\nTOTAL   434.00\nNo returns on mounted tires. Order number 88120', { photo: 0.97 });
  assert.deepEqual([is, jobs], ['work', ['new-tires']]);
});

test('a garage is one although its name was read wrong or it cuts keys', () => {
  assert.equal(read('SADDLE ROAD COLLISIN CENTER\n03/14/2026          Mileage 151,204\nPart number   Description             Price\n19120960      Rear bumper cover      412.00\nPaint labor                          296.80\nTOTAL                                708.80').is, 'work');
  assert.equal(read('COYOTE MOBILE LOCKSMITH\n(520) 555-0133\nInvoice 5514          01/22/2026\nServicecali                           45.00\nCut and program transponder key      120.00\nKey fob battery                       10.00\nTOTAL                                175.00').is, 'work');
});

test('an order from the internet is parts', () => {
  const { is, meant, cost } = read('Order confirmation\nRock Creek Auto Parts\nOrder 112-88317       Placed on March 3, 2026\nFront brake pads, ceramic      41.89\nBrake rotor, front (2)         97.58\nShipping                        9.99\nOrder total                   149.46');
  assert.deepEqual([is, meant, cost], ['parts', ['front-pads'], '149.46']);
});

test('an estimate can look like an invoice in everything else', () => {
  const { is, jobs, meant, cost } = read(`${GARAGE}\nESTIMATE 4471                    03/14/2026\n2008 Pontiac Torrent             Odometer 151,204\nReplace front brake pads and rotors      412.00\nTax                                       21.00\nTotal                                    433.00\nThis is not an invoice. Prices are good for 30 days.`);
  assert.deepEqual([is, jobs, meant, cost], ['estimate', [], ['front-pads'], '433.00']);
});

test('an invoice can name the estimate that came before it', () => {
  const { is, jobs, cost } = read(`${GARAGE}\nINVOICE 4471                     03/14/2026\nOriginal estimate                        433.00\nReplaced front brake pads and rotors     412.00\nTax                                       21.00\nTotal                                    433.00\nPaid in full`);
  assert.deepEqual([is, jobs, cost], ['work', ['front-pads'], '433.00']);
});

test('work on an estimate that no job stands for is told in its own words', () => {
  const { is, meant, others } = read(`${GARAGE}\nESTIMATE 4480                    03/14/2026\nReplace both rear struts and mounts      640.00\nFour wheel alignment                      99.00\nTotal                                    739.00`);
  assert.deepEqual([is, meant, others], ['estimate', ['alignment'], ['Replace both rear struts and mounts']]);
});

test('of several offers for the same thing only one can come true', () => {
  const { is, others } = read(`${GARAGE}\nESTIMATE 4481                    03/14/2026\nRear struts, choose one\nGOOD     Replace struts, economy         420.00\nBETTER   Replace struts, OE quality      560.00\nBEST     Replace struts, premium         690.00`);
  assert.deepEqual([is, others], ['estimate', []]);
});

test('a price in a letter is an offer, and what the customer wrote stands below it', () => {
  const { is, jobs, meant, cost, miles } = read(`From: Mei <mei@harborlaneauto.example>\nDate: Oct 12, 2026\nSubject: Re: brakes\nHi, front pads and rotors on your 2008 Torrent would be $412 plus tax. Want me to order the parts?\nMei at Harbor Lane Auto\n\nOn Oct 11, 2026, Pat wrote:\n> The oil was changed at 150,000 miles. How much are front brakes?`);
  assert.deepEqual([is, jobs, meant, cost, miles], ['estimate', [], ['front-pads'], '412.00', undefined]);
});

test('an offer stays one if its title was read wrong or its price stands in the next line', () => {
  const { is, jobs, meant } = read(`${GARAGE}\nEtimate                          03/14/2026\nFront brake pads and rotors      330.00\nBrake fluid exchange              70.00\nTotal                            400.00`, { photo: 0.95 });
  assert.deepEqual([is, jobs, meant], ['estimate', [], ['front-pads', 'brake-fluid']]);
  const letter = read('From: Fenwick Garage <service@fenwickgarage.example>\nDate: Tue, May 19, 2026\nFor the timing belt with water pump on your 2012 Honda Odyssey we’d be at\n$640 out the door, parts and labor.');
  assert.deepEqual([letter.is, letter.jobs, letter.meant, letter.cost], ['estimate', [], ['timing-belt'], '640.00']);
});

test('groceries have nothing to do with a car, unless oil for it lies between them', () => {
  const food = 'MESA MARKET\n11/20/2026\nMILK 2%              3.49\nEGGS LARGE           4.29';
  assert.equal(read(`${food}\nBANANAS              1.12\nTOTAL                8.90`).is, 'other');
  const { is, parts } = read(`${food}\n5W-30 MOTOR OIL 5 QT      24.97\nTOTAL               32.75`);
  assert.deepEqual([is, parts], ['parts', ['5W-30 motor oil, 5 qt']]);
});

test('of what a gas station sold only the fuel counts', () => {
  const pump = 'MIRAGE TRUCK STOP\n11/02/2026 14:10\nPUMP 07  REGULAR UNLEADED\n10.412 GAL @ 3.299        34.35';
  for (const more of ['', '\nCOFFEE 16OZ                2.19\nTOTAL                     36.54', '\nCAR WASH DELUXE           12.00\nTOTAL                     46.35']) {
    const { is, cost, liters, jobs } = read(pump + (more || '\nTOTAL                     34.35'));
    assert.deepEqual([is, cost, liters, jobs], ['fuel', '34.35', '39.414', []]);
  }
  const { is, liters, shop } = read('Prairie Fuels\n11/02/2026 14:10\nPUMP 2  DIESEL\nLITRES    40.012\nPRICE/L   $1.599\nTOTAL     $63.98');
  assert.deepEqual([is, liters, shop], ['fuel', '40.012', 'Prairie Fuels']);
});

test('a pump that lost its decimal point on a photo is still a pump, because its numbers prove each other', () => {
  const { is, cost, liters } = read('Prairie Fuels\n10/02/2026 5:51 PM\nPump# 03\nReg Unl      11669G\nPRICE/GAL    3.703\nFUEL TOTAL   43.21', { photo: 0.97 });
  assert.deepEqual([is, cost, liters], ['fuel', '43.21', '44.172']);
});

test('fuel is fuel, also if nobody can read which kind it was', () => {
  const pump = (kind: string) => read(`
DRY CREEK GAS + MART                06/14/2026
${kind.padEnd(18)}11.204G        36.95
@ 3.298/ G
COFFEE LG                             2.29
BEEF JERKY                            7.99
TOTAL                                47.23`, { photo: 0.9 });
  for (const kind of ['UNLEADED CR #4', 'NLEADED CR #4', 'UNLE ADED CR #4', 'UNLEADEDCR #4']) {
    const { is, cost, liters } = pump(kind);
    assert.deepEqual([is, cost, liters], ['fuel', '36.95', '42.412'], kind);
  }
});

test('how much was pumped and the price of it tell which sum is right', () => {
  const pump = (sum: string) => read(`PRAIRIE FUEL\nDATE 03/14/2026\nPUMP 4\nPREPAY         $ 25.00\n15.733L AT $1.589/L\nINCLUDED $     1.19\nCAD$ ${sum}`, { photo: 0.97 });
  assert.deepEqual([pump('25.06').cost, pump('25.06').liters], ['25.00', '15.733'], 'the last one was misread');
  const us = (sum: string) => read(`MESA FUEL STOP\nDATE 03/14/26 15:20\nPUMP 4\nGALLONS:      12.500\nPRICE/G:      $.3.200\nFUEL SALE     $${sum}`, { photo: 0.7 });
  assert.equal(us('40.00').cost, '40.00');
  assert.equal(us('48.00').cost, '48.00?', 'one of the three is wrong');
});

test('a registration counts once it is paid', () => {
  const office = 'ARIZONA MOTOR VEHICLE DIVISION';
  const paid = read(`${office}\nREGISTRATION RECEIPT\n2008 PONTIAC TORRENT\nDATE PAID 06/08/2026\nREGISTRATION FEE      61.17\nTOTAL PAID            61.17`);
  assert.deepEqual([paid.is, paid.jobs, paid.on, paid.cost], ['work', ['registration'], '2026-06-08', '61.17']);
  assert.equal(read(`${office}\nREGISTRATION RENEWAL NOTICE\n2008 PONTIAC TORRENT\nEXPIRES 06/15/2026\nAMOUNT DUE            61.17\nRenew online or mail this form with your payment.`).is, 'other');
  assert.equal(read(`${office}\nREGISTRATION RECEIPT\n06/08/2026\nThis is not a valid registration.\nAMOUNT DUE            61.17`).is, 'other');
});

test('an insurance card begins on the day it takes effect', () => {
  const { is, jobs, on, number, shop } = read('CHOLLA MUTUAL INSURANCE\nINSURANCE IDENTIFICATION CARD\nPOLICY NUMBER CM-4471-0163\nEFFECTIVE 10/30/2026     EXPIRES 04/30/2027\n2026 HONDA CIVIC');
  assert.deepEqual([is, jobs, on, number, shop], ['work', ['insurance'], '2026-10-30', 'CM-4471-0163', 'Cholla Mutual Insurance']);
});

test('what an inspector looks at is a part of the inspection', () => {
  const { is, jobs, others } = read('PINE FLAT TEST ONLY\n14 Mill Rd, Benson, AZ 85602\n03/24/2026\n2008 PONTIAC TORRENT\nVisual inspection:         PASS\nFunctional check:          PASS\nSmog test                 49.95\nTOTAL                     49.95');
  assert.deepEqual([is, jobs, others], ['work', ['inspection'], []]);
});

test('a state inspection is only sure if the car has passed it', () => {
  const sheet = (result: string) => `KEYSTONE LANE AUTO\nVEHICLE SAFETY INSPECTION\n05/06/2026      ODOMETER 151,900\nBRAKES ${result}     LIGHTS PASS    TIRES PASS\nRESULT: ${result}\nINSPECTION FEE        42.00`;
  assert.deepEqual([read(sheet('PASS')).jobs, read(sheet('PASS')).cost, read(sheet('FAIL')).jobs], [['inspection'], '42.00', ['inspection?']]);
});

test('advertising and letters aren’t about anything that was done', () => {
  assert.equal(read('CHOLLA HONDA\nDear Honda owner,\nOur records show your 2026 Honda Civic is due for service.\nOIL CHANGE $39.95 with this coupon\nFREE TIRE ROTATION\nOffer expires 12/31/2026. Call (520) 555-0160 today!').is, 'other');
  assert.equal(read('Dear neighbor,\nthe street in front of Civic Center will be closed on March 3, 2026.\nPlease move your car by 7 AM.').is, 'other');
});

test('a return, a parking ticket, a toll and a rental car are no work', () => {
  for (const text of [
    'PARTS BARN #4483\n02/09/2026 10:12\nRETURN\nDURALIFE GOLD BATTERY H6 AGM    -219.99\nTAX                              -19.14\nTOTAL REFUND                    -239.13',
    'PARTS BARN #4483\n*** RETURN ***     *** RETURN ***\n07/19/2026  2:41 PM\n3764   SPARK PLUG        6.60\n                       -39.60 T\nSUB-TOTAL               -3960\nTAX                     -3.19\nREFUN.DTOTAL           -42.79\nVISA ***7741           -42.79',
    'DOWNTOWN PARKING\nTicket 5512\nIN  03/14/2026 09:10    OUT 03/14/2026 12:40\nFEE PAID         $17.00',
    'SUNLINE TOLL ROAD\n11/02/2026 14:10\nLANE 4     2 AXLES\nTOLL        3.50',
    'MESA RENT A CAR\nRENTAL AGREEMENT 77120\nPICK UP 03/14/2026    RETURN 03/16/2026\n2025 Toyota Corolla\n2 DAYS @ 41.00        82.00\nTOTAL                 82.00',
  ]) assert.equal(read(text).is, 'other', text);
});

test('a tow and a car wash are work without a job', () => {
  const tow = read('COYOTE WELLS TOWING\n24 HOURS  (520) 555-0123\nTOW BILL 3391         08/19/2026\n2008 PONTIAC TORRENT\nHook up fee                 85.00\nMileage 12 mi @ 4.00        48.00\nTOTAL                      133.00\nDelivered to Saddle Road Garage');
  assert.deepEqual([tow.is, tow.jobs, tow.others, tow.shop, tow.miles], ['work', [], ['Towed 12 mi'], 'Coyote Wells Towing', undefined]);
  const wash = read('SOAPY SOMBRERO CAR WASH\n11/02/2026 14:10\nDELUXE WASH          16.00\nTOTAL                16.00');
  assert.deepEqual([wash.is, wash.jobs, wash.others.length], ['work', [], 1]);
});

test('a windshield that the insurance paid for cost nothing', () => {
  const { is, cost, others, parts } = read('Clear View Auto Glass\n22 Shade St, Benson, AZ 85602\nINVOICE 7751           04/22/2026\nWindshield replaced         389.00\nLabor                       110.00\nSubtotal                    499.00\nTax                          31.00\nTotal                       530.00\nPaid by insurance          -530.00\nCustomer owes                 0.00');
  assert.deepEqual([is, cost, others, parts], ['work', '0.00', ['Windshield replaced'], []]);
});
