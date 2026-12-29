import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plain, read, visitsOn } from './visit-text.ts';

/** Forms that many dealers and quick lubes print from the same few programs. All names, numbers and repairs are made up. */

const SMALL_PRINT = Array.from({ length: 5 }, () => `
The warranty that comes with this repair is between you and our dealership, and nobody else can claim it.
Damages that come from driving without antifreeze or with old transmission fluid are not our liability at all.
Where the law of your state gives you other rights, these terms shall not take them away from you again.
You agree to pay for parts that were ordered for your car, also if you decide against the repair later on.
After January 1, 1996, cars of some consumers have to be inspected before they can be registered once more.`.trim()).join('\n');

test('an invoice whose backs are full of small print is one visit, and only its fronts say something', () => {
  const front = (page: number, ...lines: string[]) => [
    '                                                             Customer Pay Invoice',
    'RED BUTTE GMC                                                $0.00',
    'RO#: 58214                       Tag# 4410',
    '905 Quarry Road, Globe, AZ 85501                             Check in: Mon Nov 2, 2026|8:15 AM',
    '                                                             Ready for Pickup: Fri Nov 20, 2026|4:32 PM',
    '                                                             Promise Time: Mon Nov 23, 2026|6:00 PM',
    'Customer                         Vehicle                     Service Advisor',
    'Pat Example                      2022 GMC Yukon              Robin Example',
    '                                 41,306 Mi In / 41,318 Mi',
    '                                 Out',
    ...lines,
    `Customer Copy | Page ${page} of 3                                   Fri Nov 20, 2026|4:32 PM`,
  ].join('\n');
  const text = [
    front(1, '1.   CUST      Went into limp mode on the way home         Warranty Pay  $0.00', '     1. FOUND METAL IN THE OIL PAN. REPLACE ENGINE, FILL WITH OIL AND LET IT RUN.', '     TOTAL 20.50', '     Parts                                                                 $0.00', '     12740011 ENGINE 1'),
    front(2, '2.   PSI       Set all tires to the pressure on the door    Internal Pay  $0.00', '3.   TEXT      We may send text messages about your car     Internal Pay  $0.00', '4.   TOW       Tow-in from the highway                      Warranty Pay  $0.00', 'Next service due: 45000 miles on Mon Mar 15, 2027'),
    front(3, '                                                             Labor                $0.00', '                                                             Tax                  $0.00', '                                                             Invoice Cash Total   $0.00'),
  ].join(`\f${SMALL_PRINT}\f`);
  const { pages, is, on, miles, cost, shop, jobs, others, advice } = read(`${text}\f${SMALL_PRINT}`);
  assert.deepEqual([pages, is, on, miles, cost, shop], [[0, 1, 2, 3, 4, 5], 'work', '2026-11-20', '41306', '0.00', 'Red Butte GMC']);
  assert.deepEqual([jobs, others], [['tire-pressure'], ['Engine replaced']], 'a text message and a tow for nothing are no work');
  assert.deepEqual(advice, ['Next service due: 45000 miles on Mon Mar 15, 2027'], 'nothing out of the small print');
});

test('a dealer’s invoice has letters for its lines and codes for who pays', () => {
  const { is, on, miles, cost, shop, number, vinEnd, car, jobs, others, parts } = read(`
CUSTOMER #: 40871                    77318                      Saltbush Motors
                                    *INVOICE*                   2200 Auto Park Way
PAT EXAMPLE                         PAGE 1                      Casa Grande, AZ 85122
COLOR   YEAR   MAKE/MODEL          VIN        PLATE      MILEAGE IN/ OUT    TAG
SILVER  08     PONTIAC TORRENT                           151402/151409      T118
R.O. OPENED       READY             PROMISED             INV. DATE
09:20 11AUG26     15:45 26AUG26     16:30 12AUG26        26AUG26
LINE OPCODE TECH TYPE HRS                        LIST      NET      TOTAL
A COMPLETE SERVICE, 5000 MILES. CHANGE OIL & FILTER, GREASE CHASSIS,
FILL UP ALL FLUIDS.
CAUSE: OIL CHANGE. ONLY 8% LEFT
     37  WC7                                                          (N/C)
     1 19330000 PF48E                                                 (N/C)
     6 19350000 OIL 5W30                                              (N/C)
********************************************************************
B CUSTOMER STATES THE SUNROOF STOPS HALFWAY. CHECK AND ADVISE.
     412 INTS                                                         (N/C)
     1 19370000 SUNROOF TRACK                                         (N/C)
REPLACED THE SUNROOF TRACK. WORKS AS DESIGNED.
********************************************************************
                                                 TOTAL CHARGES        71.85
                                                 LESS INSURANCE       71.85
                                                 SALES TAX             0.00
                                                 PLEASE PAY
                                                 THIS AMOUNT           0.00`);
  assert.deepEqual([is, on, miles, cost], ['work', '2026-08-26', '151402', '0.00'], 'the warranty paid all of it');
  assert.deepEqual([shop, number, car], ['Saltbush Motors', '77318', '2008 Pontiac Torrent'], '“A COMPLETE SERVICE” is no shop, and 40871 the customer');
  assert.equal(vinEnd, undefined, '1409 is only where the odometer stood afterwards');
  assert.ok(jobs.includes('oil'));
  assert.deepEqual(others, ['Replaced the sunroof track']);
  assert.deepEqual(parts, ['PF48E 19330000', 'Oil 5W-30 19350000, 6', 'Sunroof track 19370000']);
});

test('a work order is printed before the work, so its day is sure and its jobs are not', () => {
  const { is, on, jobs, cost } = read(`
                                                                Saltbush Motors
                                    WORKORDER                   2200 Auto Park Way
                                                                Casa Grande, AZ 85122
COLOR   YEAR   MAKE/MODEL          VIN        PLATE      MILEAGE IN/ OUT    TAG
SILVER  08     PONTIAC TORRENT                           151402/            T118
R.O. OPENED       READY             PROMISED             INV. DATE
19SEP26 09:12                       16:45 21SEP26
LINE OP CODE TECH... TYPE INSTRUCTIONS
# A           COMPLETE SERVICE, 5000 MILES. CHANGE OIL &
              FILTER, GREASE CHASSIS, FILL UP ALL FLUIDS.
# B           CUSTOMER STATES THE RADIO GOES SILENT
COMMENTS: #118 CREATED 2026-09-15 02:41:10PM TAKEN BY WEB`);
  assert.deepEqual([is, on, cost], ['work', '2026-09-19', undefined]);
  assert.ok(jobs.length > 0 && jobs.every((job) => job.endsWith('?')), String(jobs));
  assert.ok(jobs.includes('oil?'));
});

test('what a customer signs in the morning is an offer, although an invoice has the same sentence in small print', () => {
  const sheet = (title: string, end: string) => read(`
Saltbush Motors of Casa Grande
2200 Auto Park Hwy
GMC
Casa Grande, AZ 85122               Phone: (520) 555-0150
2008 PONTIAC TORRENT
Date: August 12, 2026, 7:52 AM
2008 PONTIAC TORRENT                ${title}
                                    Service                                         Cost
Mileage: 151,320                    Oil and filter change                           $79.50
I authorize the work on this sheet and the parts that it takes.
${end}`);
  const signed = sheet('Customer Approved Services', 'Electronically Signed:\n08-12-2026, 7:52:40 AM\nSigned Total: $79.50');
  assert.deepEqual([signed.is, signed.jobs, signed.meant, signed.cost, signed.shop], ['estimate', [], ['oil'], '79.50', 'Saltbush Motors of Casa Grande']);
  const paid = sheet('Invoice', 'Total: $79.50\nPaid by Visa: $79.50');
  assert.deepEqual([paid.is, paid.jobs, paid.meant, paid.cost], ['work', ['oil'], undefined, '79.50']);
});

test('the printout of an old repair order tells of work, whatever its estimate says and whenever it was printed', () => {
  const { is, on, cost, miles, car, jobs, others, parts } = read(`
Repair Order Detail
RO Number: 301177                                RO Status: CLOSED
Customer: PAT EXAMPLE
Vehicle:                    2008TORRENT
Mileage: 98,412             Payment type: CARD                Waiter: Yes
Service advisor: 212        Promised time: 11:30 AM           Estimate:      0.00
Tag number: T1180           Promised date: 09/24/2021
A          CUSTOMER STATES IT RATTLES WHEN IT IS COLD
           5071220         W          TIMING COVER            N/C
                                      REPLACEMENT - FRONT
                                      SEAL TOO
           Tech(s):        274
           19380871                   2 (S)SEAL               N/C
           19380872                   1 (S)COVER              N/C
           19380873                   1 (S)OIL FILTER         N/C
           19380874                   6 MOBIL1 0W20           N/C
           Parts:   0.00   Labor:   0.00   Total Line A:     0.00
B          MULTI-POINT INSPECTION
           MPI             INT        MULTI-POINT INSPECTION  N/C
           Parts:   0.00   Labor:   0.00   Total Line B:     0.00
                                      Total Charges                0.00
                                      Total                        0.00
Page 1, Created: 11/12/2026 09:14:02 AM`);
  assert.deepEqual([is, cost, miles, car], ['work', '0.00', '98412', '2008 Torrent']);
  assert.equal(on, '2021-09-24?', 'not the day of the printer, and a promise is never sure');
  assert.deepEqual([jobs, others], [['look-over'], ['Timing cover replacement - front seal too']], 'the oil belongs to the open engine');
  assert.deepEqual(parts.slice(0, 2), ['Seal 19380871, 2', 'Cover 19380872']);
});

test('without headings the newest day is the one of the invoice', () => {
  const { is, on, miles, cost, shop, number, jobs, parts, advice } = read(`
CELL: 520-555-0199
PAT EXAMPLE                       318           402              10/23/26           RBCS602915
                                               151,980           SILVER             T31177
                                  08/PONTIAC/TORRENT/TORRENT AWD                   02/14/08       6
BENSON, AZ 8                                                                       10/19/26
MO: 151996
J# 1 04BUZ7715         LOF AND ROTATION             TECH(S):3318                    WARRANTY
With this service you get:
New Engine Oil and Filter
Rotate tires, check pressures, tread and valve caps
THANK YOU FOR COMING TO PALO VERDE BUICK GMC
PARTS------QTY---NUMBER------------------DESCRIPTION----------PRICE------UNIT PRICE-
JOB #    1     1       19330541          FILTER 1.640                               WARRANTY
JOB #    1     6       19350638          OIL 7.250                                  WARRANTY
JOB #    1 TOTAL LABOR & PARTS                                                       0.00
                                                    OTAL MISC FEE                    0.00
                                                    OTAL TAX......                   0.00
                                                    OTAL INVOICE $                   0.00
PAGE 1OF 1                                          [ END OF INVOICE ]              04:17pm`);
  assert.deepEqual([is, on?.slice(0, 10), miles, cost, shop], ['work', '2026-10-23', '151980', '0.00', 'Palo Verde Buick GMC']);
  assert.ok(jobs.includes('oil') && jobs.includes('tire-rotation'), String(jobs));
  assert.deepEqual([parts, advice, number], [['Filter 19330541', 'Oil 19350638, 6'], [], undefined], 'a part at a job is no number of an invoice');
});

test('a big store says of every point what became of it', () => {
  const paper = `
SHOPWAY AUTO CARE CENTER                                Service Order 0044210
1150 W Main St, Safford AZ 85546                        Date: 05/02/2026  10:14 AM
2008 PONTIAC TORRENT                                    Mileage: 143220
Qty   Description                                                              Price
1     FULL SYNTHETIC OIL CHANGE                                                48.00
      5 QT 5W-30 FULL SYNTHETIC
      OIL FILTER SW2240
1     N/C AIRFILTER LABOR                                                       0.00
      - Air Filter (Replace) - DECLINED

Service checklist
- Air Filter - DECLINED                                 - Brake Fluid - CHECKED, full
- Battery - TESTED GOOD, 540 CCA                        - Cabin Filter - DECLINED
- Chassis Grease - NOT APPLICABLE                       - Coolant - CHECKED, full
- High Beam Bulbs - CHECKED                             - Low Beam Bulbs - CHECKED
- Vacuum Interior - COMPLETE                            - Transmission Fluid - CHECKED, full
- Washer Fluid - FILLED                                 - Windshield Wash - COMPLETE
- Wiper Blade, Driver Side - DECLINED                   - Wiper Blade, Rear - NOT NEEDED

I understand that the car came in with its oil below the minimum, and I agree to the service.
                                                        xclud                  Tax)          48.00`;
  const { is, jobs, others, parts, advice } = read(paper);
  assert.equal(is, 'work');
  assert.equal(read(paper, { photo: 0.97 }).cost, '48.00?', 'nobody can read what it says in front of the sum');
  for (const job of ['oil', 'look-over']) assert.ok(jobs.includes(job), `${job}: ${jobs}`);
  for (const job of ['air-filter', 'cabin-filter', 'wipers', 'bulb', 'battery', 'coolant', 'transmission-fluid', 'chassis-check']) assert.ok(!jobs.some((one) => one.startsWith(job) && one !== 'battery-check'), `${job}: ${jobs}`);
  assert.deepEqual([others, parts], [[], ['Full synthetic 5W-30, 5 qt', 'Oil filter SW2240']], 'washing a windshield is not worth a title');
  assert.deepEqual(advice, ['Air Filter (Replace) - declined [air-filter]', 'Cabin Filter - declined [cabin-filter]', 'Wiper Blade, Driver Side - declined [wipers]']);
});

test('a quick lube has its checklist, earlier visits and the next one on the same page', () => {
  const { on, miles, cost, jobs, parts, advice } = read(`
RIM ROCK LUBE CENTER
18 Mill Rd, Globe, AZ 85501          (520) 555-0144
DATE 07/22/2026       MILEAGE 98614        INVOICE 50221       2008 PONTIAC TORRENT

SERVICE CHECKLIST                              DESCRIPTION               QTY.     PRICE
Oil                   CHANGED                  FULL SERVICE OIL CHANGE   1.00     29.95
Oil Filter            INSTALLED                OIL FILTER # 284          1.00      0.00
Wiper Blades          Rec. Rpl.                5/20 MOTOR OIL            6.00      0.00
Brake Fluid           OK
Air Filter            Rec. Rpl.                SUBTOTAL                          29.95
Washer Fluid          ADDED                    COUPON                            -4.00
Transmission Fluid    OK                       SALE                              25.95
Tire Pressure         OK                       STATE                              1.17
Lights                OK                       LOCAL                              0.52
                                               OIL                                0.75
SERVICE COMMENTS                               TOTAL                             28.39
Slow Coolant Leak                              CARD                              28.39
Bent Skid Plate

SERVICE HISTORY
DATE            MILEAGE       SERVICES
04/09/2026      95210         Oil change, air filter
01/03/2026      92105         Oil change
09/28/2025      89020         Oil change, coolant flush

We suggest the next service on Oct 20, 2026 or at 101614 miles.
NEXT SERVICE DATE 10/20/2026       NEXT SERVICE MILEAGE 101614`);
  assert.deepEqual([on, miles, cost], ['2026-07-22', '98614', '28.39']);
  assert.ok(jobs.includes('oil') && !jobs.some((job) => /air-filter|wipers|coolant|transmission/.test(job)), String(jobs));
  assert.deepEqual(parts, ['Oil filter # 284', '5/20 motor oil, 6']);
  assert.deepEqual(advice, ['Wiper Blades, Rec. Rpl. [wipers]', 'Air Filter, Rec. Rpl. [air-filter]', 'Slow Coolant Leak', 'Bent Skid Plate', 'We suggest the next service on Oct 20, 2026 or at 101614 miles. [oil]'], 'the day and the miles of the next service need no reminders of their own');
});

test('on some forms every value stands below its name', () => {
  const { on, miles, cost, shop, number, vinEnd, car, jobs, others, advice } = read(`
SERVICE RECORD

BUSINESS NAME                                 WORK ORDER
Copper Canyon Mobile Mechanic                 WO-2209

CUSTOMER                                      SERVICE DATE
Pat Example                                   04/09/2026

VEHICLE                                       VIN OR REGISTRATION
2008 Pontiac Torrent                          VIN ending 0417

ODOMETER
148,220 miles in / 148,227 out

WORK COMPLETED
Finished the front brake job that the owner had asked for and took the car for a drive.
Front brake pads and rotors replaced                                    312.40

RECOMMENDATIONS
Rear shocks are leaking, plan on replacing both within 6 months.

TOTAL:
312.40`);
  assert.deepEqual([on, miles, cost, shop, number, vinEnd, car], ['2026-04-09', '148220', '312.40', 'Copper Canyon Mobile Mechanic', 'WO-2209', '0417', '2008 Pontiac Torrent']);
  assert.deepEqual([jobs, others], [['front-pads'], []], 'the sentence about it is no second piece of work');
  assert.deepEqual(advice, ['Rear shocks are leaking, plan on replacing both within 6 months.'], 'the VIN is no advice to register the car');
});

test('the garage of a fleet has a code for every job and notes with names in brackets', () => {
  const { pages, is, miles, cost, shop, number, jobs, others, parts, advice } = read(`
Town of Example
Work Order Charges
UNIT NO:          4417              2008 PONTIAC TORRENT       WORK ORDER NO:   60318
OPENED DATE:      04/23/2026        LOCATION:                  GARAGE - Rio Vista Automotive Services
WO STATUS:        CLOSED            METER 1 - M:       58204   METER 2 - N:     0
CLOSED DATE:      04/23/2026
JOB CODE          JOB DESCRIPTION             STAT    LABOR HRS    MATERIAL     TOTAL COST
41-LU-OIL         CHANGE ENGINE OIL           DON     0.00         $27.60       $27.60
07-62-114         FIT NEW WIPER BLADES        DON     0.00         $0.00        $0.00
PS-10-004         PREP SERVICE LOANER UNIT    DON     0.00         $0.00        $0.00
JOBS: 3           WORK ORDER TOTAL:                   0.00         27.60        27.60
Job Code          Part No.          Description                Vendor No.    Invoice No.   Unit Price
41-LU-OIL         AF2240            AIR FILTER                 20417755      3380162       $27.60
Page: 1
\f
Town of Example
Work Order Charges
UNIT NO:          4417              2008 PONTIAC TORRENT       WORK ORDER NO:   60318
Work Order Notes
(ROBIN) svc- wipers- clean
(KIM) wipers not needed this time
Job Notes
41-LU-OIL - CHANGE ENGINE OIL
(GARAGE) KM- Replaced oil and filter, looked over the hoses, belts fine, tires and tire pressure.
Brakes in front and in the rear measured 8 mm
Miles, 58,204
Page: 2`);
  assert.deepEqual([pages, is, miles, cost, shop, number], [[0, 1], 'work', '58204', '27.60', 'Rio Vista Automotive Services', '60318']);
  assert.ok(jobs.includes('oil') && !jobs.some((job) => /steering|wipers|new-tires/.test(job)), String(jobs));
  assert.deepEqual([others, advice], [[], []], 'a row of a table is no advice');
  assert.deepEqual(parts, ['Air filter AF2240'], 'the number of the part, and not the one of the job');
});

test('a report about the whole life of a car is no visit', () => {
  const visits = visitsOn(`
CARFAX Vehicle History Report
2008 PONTIAC TORRENT             VIN 2CKDL43F3U6040417
CARFAX found no accidents
07/12/2019   64,120   Saddle Road Garage   Oil and filter changed
CARFAX Advisor: ask your dealer about it
\f
CARFAX Detailed History
02/03/2021   81,007   Cholla Tire   Tires rotated, four tires mounted
CARFAX depends on others for its facts`).map(plain);
  assert.deepEqual(visits, [{ pages: [0, 1], is: 'other', vinEnd: '0417', car: '2008 Pontiac Torrent', jobs: [], others: [], parts: [], advice: [] }]);
});
