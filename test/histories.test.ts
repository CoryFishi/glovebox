import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EUROPE, visits } from './tables-help.ts';

/** Papers about many days: reports, lists of a dealer, logs and pages of a logbook. The others here only look like one. */

test('a report of a car’s past is a history, whatever day stands in its head', () => {
  assert.deepEqual(visits(`
Vehicle History Report
AutoPast                                                      Report date: 01/12/2025
2008 PONTIAC TORRENT                                          136,622
VIN: …0417                                                    Last reported odometer reading
SUV 4 DR, 3.4L V6 F OHV 12V, gasoline, all wheel drive
1 accident or damage report, minor                            2 previous owners
6 records in this report                                      No open recalls reported

Owner 1       Purchased: 2008 | Type: Personal | Where: Arizona | Est. miles/year: 9,740
Date          Mileage     Source                              Comments
06/12/2008    14          Thunder Mesa Buick GMC              Vehicle sold
                          Coyote Wells, AZ                    - Pre-delivery inspection completed
                          520-555-0110
06/27/2008    14          Arizona Motor Vehicle Dept.         Title issued or updated
                          Phoenix, AZ                         - Registration issued or renewed
                                                              - Vehicle color noted as White
05/18/2010    21,006      Thunder Mesa Buick GMC              Vehicle serviced
                          Coyote Wells, AZ                    - Oil and filter changed
                          520-555-0110                        - Tire(s) rotated
                                                              - Cabin air filter replaced/cleaned
06/03/2011                Arizona Emissions Station 14        - Passed emissions inspection
                          Coyote Wells, AZ
AutoPast knows only what was reported to it. Other information may not have been reported.      Page 1 of 2
\f
2008 PONTIAC TORRENT
AutoPast                                                      …0417
Owner 2       Purchased: 2021 | Type: Personal | Where: Arizona | Est. miles/year: 9,120
Date          Mileage     Source                              Comments
09/21/2021                Damage Report                       Accident reported: minor damage
                                                              - Damage to right side
                                                              - Airbags did not deploy
01/08/2022    94,115      Mesa Verde Tire Pros                Vehicle serviced
                          Coyote Wells, AZ                    - Oil and filter changed
                          520-555-0161                        - Battery/charging system checked
                                                              - Recommendation: replace rear brake pads
AutoPast knows only what was reported to it. Other information may not have been reported.      Page 2 of 2`), [
    '2008 Pontiac Torrent: work 2008-06-12 | 14 mi | “Pre-delivery inspection completed” | at Thunder Mesa Buick GMC',
    '2008 Pontiac Torrent: mileage 2008-06-27 | 14 mi',
    '2008 Pontiac Torrent: work 2010-05-18 | 21006 mi | oil, tire-rotation, cabin-filter | at Thunder Mesa Buick GMC | Oil and filter changed; Tire(s) rotated; Cabin air filter replaced/cleaned',
    '2008 Pontiac Torrent: work 2011-06-03 | inspection | Passed emissions inspection',
    '2008 Pontiac Torrent: note 2021-09-21 | Accident reported: minor damage. Damage to right side. Airbags did not deploy',
    '2008 Pontiac Torrent: work 2022-01-08 | 94115 mi | oil, battery-check | at Mesa Verde Tire Pros | Oil and filter changed; Battery/charging system checked; Recommendation: replace rear brake pads',
  ]);
});

test('from a report for buyers of used cars comes what shops did, and only the mileage of what a state or a seller filed', () => {
  assert.deepEqual(visits(`
CARFAX Vehicle History Report                          12/27/26
2012 SUBARU                                            5 Service history records
OUTBACK LIMITED                                        2 Previous owners
VIN: PRETENDCAR0001234                                 At least 1 open recall
WAGON 4 DR
This CARFAX Vehicle History Report is based only on information supplied to CARFAX and available
as of 12/27/26 at 5:02 PM. Other information may not have been reported to CARFAX.

Owner 1                                                Personal Vehicle
Purchased: 2012
Date           Mileage    Source                       Comments
02/11/2012     8          Saguaro Subaru               Vehicle offered for sale
                          Coyote Wells, AZ
03/02/2012     12         Saguaro Subaru               Vehicle serviced
                          Coyote Wells, AZ             Pre-delivery inspection completed
                          520-555-0110                 Front door assembly aligned
03/09/2012                Arizona                      Title or registration issued
                          Motor Vehicle Dept.          Loan or lien reported
                          Coyote Wells, AZ             Vehicle color noted as Green
                          Title #X00000
Page 1 of 2
\f
Owner 2                                                Personal Vehicle
Date           Mileage Source                          Comments
04/16/2016 48,310         Pike & Daughters Kia         Vehicle serviced
                          Volvo Mazda                  Maintenance inspection completed
                          Coyote Wells, AZ             Engine/powertrain computer/module
                          520-555-0131                 checked
                          pikedaughters.example        Oil and filter changed
05/20/2016 48,977         Arizona                      Registration issued or renewed
                          Motor Vehicle Dept.          New owner reported
06/03/2017 57,204         Cactus Wren Tire             Vehicle serviced
                          Company
                          Coyote Wells, AZ
                          520-555-0172
                          cactuswren.example
                          4.0 / 5.0
                          50 Verified Reviews
                          200 Customer Favorites
09/19/2018                Damage Report                Damage reported: minor damage
                                                       Damage to rear
08/02/2019 51,336         Cactus Wren Tire             Vehicle serviced
                          Company                      Recommended maintenance
                          Coyote Wells, AZ             performed
                          520-555-0172                 Tires rotated
                                                       POTENTIAL ODOMETER ROLLBACK
                                                       There are signs of potential odometer
                                                       rollback here, so verify the mileage
03/14/2022                Subaru of America            Manufacturer Safety recall issued
                                                       NHTSA #22V000
                                                       Recall #7Q2 REPLACE WIPER
                                                       MOTOR
                                                       Status: Remedy Available
                                                       Click here or call 800-555-0199
Description: THE WIPER MOTOR MAY STOP. YOU MAY NOT SEE THE ROAD IN HEAVY RAIN.
Remedy: DEALERS WILL REPLACE THE WIPER MOTOR FREE OF CHARGE.
Have Questions? Please visit our Help Center.
Page 2 of 2`), [
    'from CARFAX',
    '2012 Subaru Outback Limited: mileage 2012-02-11 | 8 mi',
    '2012 Subaru Outback Limited: work 2012-03-02 | 12 mi | “Pre-delivery inspection completed, Front door assembly aligned” | at Saguaro Subaru',
    '2012 Subaru Outback Limited: work 2016-04-16 | 48310 mi | look-over, oil | “Engine/powertrain computer/module checked” | at Pike & Daughters Kia Volvo Mazda',
    '2012 Subaru Outback Limited: mileage 2016-05-20 | 48977 mi',
    '2012 Subaru Outback Limited: work 2017-06-03 | 57204 mi | “Vehicle serviced” | at Cactus Wren Tire Company',
    '2012 Subaru Outback Limited: note 2018-09-19 | Damage reported: minor damage. Damage to rear',
    '2012 Subaru Outback Limited: work 2019-08-02 | 51336 mi | tire-rotation | at Cactus Wren Tire Company | Recommended maintenance performed; Tires rotated | unsure: odometer',
    '2012 Subaru Outback Limited: to-do | recall | Recall 7Q2: replace wiper motor. NHTSA 22V000.',
  ]);
});

test('an older report has its owners beside the days, and what was done can go on at the next page', () => {
  assert.deepEqual(visits(`
CARFAX Vehicle History Report
Vehicle Information:                                   2009 TOYOTA CAMRY LE
VIN: PRETENDCAR0001234                                 SEDAN 4 DR
CARFAX Detailed History

Owner 1               Date:         Mileage:    Source:                  Comments:
Purchased:  2009      02/14/2009    11          Elm Grove Toyota         Pre-delivery inspection
Type:       Personal                            Elm Grove, OH            completed
Where:      Ohio      02/20/2009                Ohio                     Title issued or updated
Est. miles/year: 9,740                          Motor Vehicle Dept.      First owner reported
Est. length  2/14/09                            Elm Grove, OH
owned:                08/03/2010    14,870      Elm Grove Toyota         Oil and filter changed
                                                Elm Grove, OH            Tire(s) rotated
                                                                         Cabin air filter
\f
CARFAX Vehicle History Report for this 2009 TOYOTA CAMRY LE: PRETENDCAR0001234      Page 2 of 2
                                                                         replaced
                      11/12/2012    39,204      Ohio                     Passed safety inspection
                                                Inspection Station       
                                                Elm Grove, OH
                      06/20/2013                Auto Auction             Listed as a dealer vehicle
                                                Midwest Region           Vehicle sold at auction
Have Questions? Please visit our Help Center.
Glossary                                                                 View Full Glossary
First Owner
When the first owner obtains a title from a Department of Motor Vehicles as proof of ownership.`), [
    'from CARFAX',
    '2009 Toyota Camry LE: work 2009-02-14 | 11 mi | “Pre-delivery inspection completed” | at Elm Grove Toyota',
    '2009 Toyota Camry LE: work 2010-08-03 | 14870 mi | oil, tire-rotation, cabin-filter | at Elm Grove Toyota | Oil and filter changed; Tire(s) rotated; Cabin air filter replaced',
    '2009 Toyota Camry LE: work 2012-11-12 | 39204 mi | inspection | Passed safety inspection',
  ]);
});

test('on a web page, the texts of a report don’t have to stand below their headings', () => {
  assert.deepEqual(visits(`
AutoCheck Vehicle History Report
2016 Mazda CX-5 Touring
Report Run Date: 12/27/2026 10:14:20 EST
Detailed Vehicle History
Below are the historical events for this vehicle listed in chronological order.
Vehicle: 2016 Mazda CX-5 Touring (PRETENDCAR0001234)
Event Date     Location              Odometer    Data Source             Details
03/11/2016     COYOTE WELLS, AZ      9           Motor Vehicle Dept.     Title(Title #:X00000)
03/11/2016     COYOTE WELLS, AZ      Motor Vehicle Dept.     Registration Event/Renewal
07/02/2018     AZ      Police Report     Rear Impact Collision     icon-accident.svg
                                                                         Accident Reported(Report #:18-000000)
08/14/2019     COYOTE WELLS, AZ      41,370      Service Facility        Oil and filter changed
                                                                         Tires rotated
05/06/2021     AZ                    58,122      Auto Auction            Reported at Auto Auction`), [
    'from AutoCheck',
    '2016 Mazda CX-5 Touring: mileage 2016-03-11 | 9 mi',
    '2016 Mazda CX-5 Touring: note 2018-07-02 | Rear Impact Collision. Accident Reported',
    '2016 Mazda CX-5 Touring: work 2019-08-14 | 41370 mi | oil, tire-rotation | by shop',
    '2016 Mazda CX-5 Touring: mileage 2021-05-06 | 58122 mi',
  ]);
});

test('the words of a report may touch each other, stand on two pages or lack their day', () => {
  assert.deepEqual(visits(`
CARFAX Vehicle History Report                      12/27/26
2014 KIA SORENTO LX
VIN: PRETENDCAR0001234

Date       Mileage Source                  Comments
08/14/2022 118,204 Birch Falls Kia         Vehicle serviced
                   Birch Falls, IL         Belts and hoses checked
                   217-555-0143            Nitrogen fil tires
02/03/2023 121,870 Illinois                Exempt from emissions inspection
                   Motor Vehicle Dept.     Registration issued or renewed
                   Springfield, IL
Page 1 of 2
\f
Date       Mileage Source                  Comments
02/03/2023 121,870 Illinois                Registration issued or renewed
                   Motor Vehicle Dept.
                   Springfield, IL
Not Reported       Dunn Tire & Auto        Vehicle serviced
                   Elm Grove, IL           Tire(s) replaced
09/20/2024 131,204 Dunn Tire & Auto        Vehicle serviced
                   Elm Grove, IL           Battery charged
                   217-555-0164            Fuel tank removed and reinstalled
11/05/2024 131,950 Auto Auction            Vehicle inspected for prior damage
                   Midwest Region          Cosmetic repairs found to: rear-end
04/18/2025         Kia Motors America      Manufacturer Customer Satisfaction
                                           Program issued
                                           Program #SC000 HOOD LATCH
06/09/2025         Police Report           Vehicle reported stolen
                                           Call the Elm Grove Police at
                                           217-555-0190
Page 2 of 2`), [
    'from CARFAX',
    '2014 Kia Sorento LX: work 2022-08-14 | 118204 mi | belt-check, tire-pressure | “Hoses checked” | at Birch Falls Kia | Belts and hoses checked; Nitrogen fill tires',
    '2014 Kia Sorento LX: mileage 2023-02-03 | 121870 mi',
    '2014 Kia Sorento LX: work 2024-09-20 | 131204 mi | “Battery charged, Fuel tank removed and reinstalled” | at Dunn Tire & Auto',
    '2014 Kia Sorento LX: mileage 2024-11-05 | 131950 mi',
    '2014 Kia Sorento LX: note 2024-11-05 | Vehicle inspected for prior damage. Cosmetic repairs found to: rear-end',
    '2014 Kia Sorento LX: note 2025-04-18 | Manufacturer Customer Satisfaction Program issued. Program #SC000 HOOD LATCH',
    '2014 Kia Sorento LX: note 2025-06-09 | Vehicle reported stolen',
    'left: 15',
  ]);
});

test('letters that a web page lost while it was saved as a PDF are put back', () => {
  assert.deepEqual(visits(`
CARFAX Vehicle History Report
2016 NISSAN ROGUE SV
VIN: PRETENDCAR0001234
The fol owing is based only on information supplied to CARFAX.

Date           Mileage    Source                       Comments
05/12/2017     14,310     Val ey Tire                  Vehicle serviced
                          Coyote Wells, AZ             Wheel locks instal ed
10/02/2018     29,877     Wil iams Auto Repair         Vehicle serviced
                          Coyote Wells, AZ             Rear wiper blades/refil s replaced`), [
    'from CARFAX',
    '2016 Nissan Rogue SV: work 2017-05-12 | 14310 mi | “Wheel locks installed” | at Valley Tire',
    '2016 Nissan Rogue SV: work 2018-10-02 | 29877 mi | wipers | at Williams Auto Repair | Rear wiper blades/refills replaced',
  ]);
  assert.deepEqual(visits(`
CARFAX Vehicle History Report
2016 NISSAN ROGUE SV
VIN: PRETENDCAR0001234

Date           Mileage    Source                       Comments
05/12/2017     14,310     Coyote Wells Tire            Vehicle serviced
                          Coyote Wells, AZ             Oil and alter changed
                          50 Veriaed Reviews           Cabin air alter replaced/cleaned
10/02/2018     29,877     Saguaro Auto Repair          Vehicle serviced
                          Coyote Wells, AZ             Brake euid eushed/changed
                                                       Air alter checked`), [
    'from CARFAX',
    '2016 Nissan Rogue SV: work 2017-05-12 | 14310 mi | oil, cabin-filter | at Coyote Wells Tire | Oil and filter changed; Cabin air filter replaced/cleaned',
    '2016 Nissan Rogue SV: work 2018-10-02 | 29877 mi | brake-fluid | “Air filter checked” | at Saguaro Auto Repair | Brake fluid flushed/changed; Air filter checked',
  ]);
});

test('the day of an event may stand in the middle of its lines', () => {
  assert.deepEqual(visits(`
AutoCheck Vehicle History Report
2009 Honda Fit Sport
VIN: PRETENDCAR0001234

Event                                  Odometer
Date         Event Location            Reading       Data Source            Event Detail

                                                                            TITLE
03/20/2009   COYOTE WELLS, AZ          11            Motor Vehicle Dept.
                                                                            (Lien Reported)

                                                                            REGISTRATION
04/02/2010   COYOTE WELLS, AZ          14,205        Motor Vehicle Dept.
                                                                            EVENT/RENEWAL

                                                                            PASSED EMISSION
05/18/2012   COYOTE WELLS, AZ          39,870        State Agency
                                                                            INSPECTION

06/30/2013   COYOTE WELLS, AZ          51,204        Auto Auction           REPORTED AT AUCTION`), [
    'from AutoCheck',
    '2009 Honda Fit Sport: mileage 2009-03-20 | 11 mi',
    '2009 Honda Fit Sport: mileage 2010-04-02 | 14205 mi',
    '2009 Honda Fit Sport: work 2012-05-18 | 39870 mi | inspection | Passed emission inspection',
    '2009 Honda Fit Sport: mileage 2013-06-30 | 51204 mi',
  ]);
});

test('a report without any work is no paper about one visit, although nothing comes out of it', () => {
  assert.deepEqual(visits(`
AutoPast Vehicle History Report                        2012 SUBARU OUTBACK LIMITED
Date           Mileage    Source                       Comments
03/09/2012                Arizona                      Title or registration issued
                          Motor Vehicle Dept.          Vehicle color noted as Green
02/11/2014                Arizona                      Registration issued or renewed
                          Motor Vehicle Dept.
05/20/2016                Auto Auction                 Vehicle sold`), ['from AutoPast']);
});

test('a single page of a report has no headings, but its columns stand where they always do', () => {
  assert.deepEqual(visits(`
02/11/2016     4,310      Elm Grove Kia                Vehicle serviced
                          Elm Grove, OH                Oil and filter changed
                          4.4 / 5.0                    Tires rotated
                          592 Verified Reviews
03/02/2016     4,875      Ohio                         Registration issued or renewed
                          Motor Vehicle Dept.          Vehicle color noted as Blue
                          Elm Grove, OH
08/14/2017     18,204 Lube and Go                      Vehicle serviced
                          Elm Grove, OH                Oil and filter changed
                          120 Customer
                          Favorites
11/05/2018     31,950     Auto Auction                 Vehicle sold
                          Midwest Region`, { photo: 0.95 }), [
    'work 2016-02-11 | 4310 mi | oil, tire-rotation | at Elm Grove Kia',
    'mileage 2016-03-02 | 4875 mi',
    'work 2017-08-14 | 18204 mi | oil | at Lube and Go',
    'mileage 2018-11-05 | 31950 mi',
  ]);
});

test('on a phone, the columns of a report stand below each other', () => {
  assert.deepEqual(visits(`
AutoCheck
2016 Mazda CX-5 Touring (PRETENDCAR0001234)
Event Date - 03/11/2016
Location - COYOTE WELLS, AZ
Odometer - 9
Data Source - Motor Vehicle Dept.
Details - Title(Title #:X00000)
Event Date - 07/02/2018
Location - AZ
Odometer -
Data Source - Police Report
Details - Rear Impact Collision
Accident Reported(Report #:18-000000)
Event Date - 08/14/2019
Location - COYOTE WELLS, AZ
Odometer - 41,370
Data Source - Service Facility
Details - Oil and filter changed
Tires rotated`), [
    'from AutoCheck',
    '2016 Mazda CX-5 Touring: mileage 2016-03-11 | 9 mi',
    '2016 Mazda CX-5 Touring: note 2018-07-02 | Rear Impact Collision. Accident Reported',
    '2016 Mazda CX-5 Touring: work 2019-08-14 | 41370 mi | oil, tire-rotation | by shop',
  ]);
});

test('the summary of a report tells of damage, but its work is no visit without the pages behind it', () => {
  const highlights = `
Recent Service Highlights
Key services performed in the last 12 months
Service        Comments                                Date
Oil            Oil and filter changed                  09/19/2026
Tires          Four wheel alignment performed          10/08/2026
Additional History                                     Owner 1
Total Loss                                             No Issues Reported`;
  assert.deepEqual(visits(`
CARFAX Vehicle History Report
2014 KIA SORENTO LX
VIN: PRETENDCAR0001234

Accident / Damage History
Not all accidents / issues are reported to CARFAX.
                           Event 1
03/22/2019
Damage reported: minor damage                          Damage Severity Scale
- Damage to rear                                       MINOR     MODERATE     SEVERE
                           Event 2
04/02/2021
Vehicle inspected for prior damage
- Cosmetic repairs found to: rear-end
${highlights}`), [
    'from CARFAX',
    '2014 Kia Sorento LX: note 2019-03-22 | Damage reported: minor damage. Damage to rear',
    '2014 Kia Sorento LX: note 2021-04-02 | Vehicle inspected for prior damage. Cosmetic repairs found to: rear-end',
  ]);
  assert.deepEqual(visits(highlights), []);
});

test('a dealer’s list has several lines for each repair order', () => {
  assert.deepEqual(visits(`
BIRCH FALLS HONDA                  VEHICLE SERVICE HISTORY                  PAGE 1 OF 1
1200 ROUTE 9, BIRCH FALLS, IL      217-555-0143                             PRINTED 11/02/26
CUST# 48211                        VEH: 2016 HONDA CR-V EX-L

RO#      OPENED     CLOSED     MILEAGE   TYPE   OPCODE   DESCRIPTION                      AMOUNT
614402   03/08/21   03/09/21   48210     CP     HM01     OIL AND FILTER CHANGE             42.95
                                         CP     HM07     ROTATE TIRES                      19.95
                                                         TOTAL RO 614402                   62.90
633907   05/02/22   05/04/22   64233     W      HR44     A/C CONDENSER REPLACED             0.00
                                                         TOTAL RO 633907                    0.00

                                                         GRAND TOTAL                       62.90`), [
    '2016 Honda CR-V: work 2021-03-09 | 48210 mi | oil, tire-rotation | $62.90 | at Birch Falls Honda | RO#: 614402 / OPENED: 03/08/21',
    '2016 Honda CR-V: work 2022-05-04 | 64233 mi | air-conditioning | $0 | at Birch Falls Honda | A/C condenser replaced / RO#: 633907 / OPENED: 05/02/22',
    'open: days',
  ]);
});

test('a visit may go on at the top of the next page', () => {
  assert.deepEqual(visits(`
RIVER BEND CHEVROLET                                       SERVICE HISTORY
CUSTOMER: P. NGUYEN       VEHICLE: 2015 CHEVROLET EQUINOX LT        PAGE 1

R/O #     DATE       MILES     DESCRIPTION                       AMOUNT
41877     06/02/20   61,004    LUBE OIL FILTER                    39.95
45518     10/08/21   77,945    REPLACED FRONT BRAKE PADS         219.00
\f
RIVER BEND CHEVROLET                                       SERVICE HISTORY
CUSTOMER: P. NGUYEN       VEHICLE: 2015 CHEVROLET EQUINOX LT        PAGE 2

R/O #     DATE       MILES     DESCRIPTION                       AMOUNT
                               BRAKE FLUID FLUSH                 180.00
47106     05/16/22   84,870    LUBE OIL FILTER                    44.95`), [
    '2015 Chevrolet Equinox: work 2020-06-02 | 61004 mi | oil | $39.95 | at River Bend Chevrolet | R/O #: 41877',
    '2015 Chevrolet Equinox: work 2021-10-08 | 77945 mi | front-pads, brake-fluid | $399 | at River Bend Chevrolet | R/O #: 45518 | unsure: cost',
    '2015 Chevrolet Equinox: work 2022-05-16 | 84870 mi | oil | $44.95 | at River Bend Chevrolet | R/O #: 47106',
  ]);
});

test('an app may write the day and the mileage below what was done', () => {
  assert.deepEqual(visits(`
Service Log                                              2013 Chevrolet Malibu LS
Exported December 20, 2026

Oil Change                                                                 $54.95
Mar 14, 2026  •  154,207 mi  •  Lube Stop
Brake Pads (front)                                                        $210.00
Nov 2, 2025  •  149,880 mi  •  Hill Street Garage
Registration                                                               $88.00
Sep 30, 2025  •  148,002 mi`), [
    '2013 Chevrolet Malibu: work 2026-03-14 | 154207 mi | oil | $54.95 | at Lube Stop',
    '2013 Chevrolet Malibu: work 2025-11-02 | 149880 mi | front-pads | $210 | at Hill Street Garage',
    '2013 Chevrolet Malibu: work 2025-09-30 | 148002 mi | registration | $88',
  ]);
});

test('a page of a logbook may have its years between the lines', () => {
  assert.deepEqual(visits(`
Civic log book

2021
11/20     91,310     front pads            me         $54
2022
1/8       92,455     new battery           me         $139
5/30      97,020     oil, air filter       Hill Street Garage     $48`, { photo: 0.97 }), [
    'Civic: work 2021-11-20 | 91310 mi | front-pads | $54 | by owner',
    'Civic: work 2022-01-08 | 92455 mi | battery | $139 | by owner',
    'Civic: work 2022-05-30 | 97020 mi | oil, air-filter | $48 | at Hill Street Garage',
  ]);
});

test('what is still to do may stand below the visits', () => {
  assert.deepEqual(visits(`
Torrent maintenance

When        Miles       What                        Who                 Cost $
6/11/21     107,742     Oil change, 5W-30           me                  31
4/30/22     116,082     Brake fluid                 Mesa Verde Tire     118.40
3/18/23     124,877     Oil change, wipers          Pit Row             75.64

Still to do:
rear struts (seeping), maybe before winter
valve cover gasket, only sweating
transmission fluid?? nobody knows when

Tires: 235/65R17, 30 psi all around. Oil: 4 qts 5W-30`), [
    'Torrent: work 2021-06-11 | 107742 mi | oil | $31 | by owner | Oil change, 5W-30',
    'Torrent: work 2022-04-30 | 116082 mi | brake-fluid | $118.40 | at Mesa Verde Tire',
    'Torrent: work 2023-03-18 | 124877 mi | oil, wipers | $75.64 | at Pit Row',
    'Torrent: to-do | Rear struts (seeping), maybe before winter',
    'Torrent: to-do | Valve cover gasket, only sweating',
    'Torrent: to-do | transmission-fluid | Transmission fluid?? nobody knows when',
    'left: 9',
  ]);
});

test('a plan with a day, a mileage and a price is no visit', () => {
  assert.deepEqual(visits(`
2017 Kia Sorento Maintenance Record

Date         Miles      Service                            Cost
03/14/2025   84,207     Oil change                         $54.95
06/02/2025   87,915     Tires rotated                      $20.00
09/20/2025   91,340     Front brake pads                   $61.18

Upcoming service
Date         Miles      Service                            Estimate
03/01/2027   105,000    Spark plugs                        $240
05/01/2027   107,000    Brake fluid                        $120`), [
    '2017 Kia Sorento: work 2025-03-14 | 84207 mi | oil | $54.95',
    '2017 Kia Sorento: work 2025-06-02 | 87915 mi | tire-rotation | $20',
    '2017 Kia Sorento: work 2025-09-20 | 91340 mi | front-pads | $61.18',
    '2017 Kia Sorento: to-do | spark-plugs | due 2027-03-01, 105000 mi | Spark plugs / Cost: $240',
    '2017 Kia Sorento: to-do | brake-fluid | due 2027-05-01, 107000 mi | Brake fluid / Cost: $120',
  ]);
  assert.deepEqual(visits(`
Garage Pal                                  2018 Mazda CX-5

Upcoming
Oil change            due at 97,000 mi
Registration          due May 2027

History
Sep 20, 2026     91,340 mi     Front brake pads          $61.18
Jun 2, 2026      87,915 mi     Tires rotated             $20.00
Mar 14, 2026     84,207 mi     Oil change                $54.95`), [
    '2018 Mazda CX-5: work 2026-09-20 | 91340 mi | front-pads | $61.18',
    '2018 Mazda CX-5: work 2026-06-02 | 87915 mi | tire-rotation | $20',
    '2018 Mazda CX-5: work 2026-03-14 | 84207 mi | oil | $54.95',
    '2018 Mazda CX-5: to-do | oil | due 97000 mi | Oil change',
    '2018 Mazda CX-5: to-do | registration | due 2027-05 | Registration',
  ]);
});

test('what somebody noted between the visits wasn’t done, and the owner hears which lines these are', () => {
  assert.deepEqual(visits(`
ELM FORD LINCOLN                  CUSTOMER VEHICLE HISTORY                    PAGE 1 OF 1
800 Main St, Birch Falls, IL      217-555-0143                                11/02/26
VEH: 2016 FORD ESCAPE SE

RO#      DATE       MILEAGE   DESCRIPTION                                 AMOUNT
614402   03/08/21   48210     OIL AND FILTER CHANGE                        42.95
CUST DECLINED BRAKE FLUID FLUSH
633907   05/22/22   64233     ROTATE TIRES                                 19.95
641220   11/14/22   71805     A/C CONDENSER REPLACED                      612.40
CUST STATES SUNROOF RATTLES, COULD NOT DUPLICATE

THANK YOU FOR YOUR BUSINESS`), [
    '2016 Ford Escape: work 2021-03-08 | 48210 mi | oil | $42.95 | at Elm Ford Lincoln | RO#: 614402',
    '2016 Ford Escape: work 2022-05-22 | 64233 mi | tire-rotation | $19.95 | at Elm Ford Lincoln | RO#: 633907',
    '2016 Ford Escape: work 2022-11-14 | 71805 mi | air-conditioning | $612.40 | at Elm Ford Lincoln | A/C condenser replaced / RO#: 641220',
    'left: 5, 8',
  ]);
});

test('two cars below each other on a page keep their visits and plans to themselves', () => {
  assert.deepEqual(visits(`
2014 Ford Fusion
Date         Miles      What was done                      Cost
3/14/2024    94,207     Oil change                         $54.95
6/2/2024     97,915     Tires rotated                      $20.00
9/20/2024    101,340    Front brake pads                   $61.18
To do
struts

2008 Honda Accord
Date         Miles      What was done                      Cost
2/10/2024    184,520    Oil change                         $44.95
5/8/2024     187,733    Battery                            $139.00
8/30/2024    190,461    Wipers                             $24.18`), [
    '2014 Ford Fusion: work 2024-03-14 | 94207 mi | oil | $54.95',
    '2014 Ford Fusion: work 2024-06-02 | 97915 mi | tire-rotation | $20',
    '2014 Ford Fusion: work 2024-09-20 | 101340 mi | front-pads | $61.18',
    '2014 Ford Fusion: to-do | Struts',
    '2008 Honda Accord: work 2024-02-10 | 184520 mi | oil | $44.95',
    '2008 Honda Accord: work 2024-05-08 | 187733 mi | battery | $139',
    '2008 Honda Accord: work 2024-08-30 | 190461 mi | wipers | $24.18',
  ]);
});

test('the name of a shop may take two lines, beside words that could be headings', () => {
  assert.deepEqual(visits(`
Vehicle Maintenance History                                          2014 Ford Fusion

Date         Mileage    Company                    Description
03/14/2022   44,207     Birch Falls Automotive     Oil and filter changed
                        Group                      Recommended maintenance
                                                   Tires rotated
09/20/2022   51,340     Elm Ford Lincoln           Front brake pads replaced
                        Company                    Vehicle service
02/11/2023   56,872     Elm Ford Lincoln           Battery replaced
                        Company                    - Maintenance`), [
    '2014 Ford Fusion: work 2022-03-14 | 44207 mi | oil, tire-rotation | at Birch Falls Automotive Group | Oil and filter changed; Recommended maintenance; Tires rotated',
    '2014 Ford Fusion: work 2022-09-20 | 51340 mi | front-pads | at Elm Ford Lincoln Company',
    '2014 Ford Fusion: work 2023-02-11 | 56872 mi | battery | at Elm Ford Lincoln Company',
  ]);
});

test('without a year on the page it is the last one that fits, and the owner hears that', () => {
  assert.deepEqual(visits(`
Ranger - what I did

Date      Miles      What                      Paid
2/11      142,010    oil + filter              $38
4/2       144,300    front pads                $41
7/15      149,812    air filter                $16`, { photo: 0.97 }), [
    'Ranger: work 2026-02-11 | 142010 mi | oil | $38 | unsure: on',
    'Ranger: work 2026-04-02 | 144300 mi | front-pads | $41 | unsure: on',
    'Ranger: work 2026-07-15 | 149812 mi | air-filter | $16 | unsure: on',
  ]);
});

test('a booklet has the boxes of its visits side by side', () => {
  assert.deepEqual(visits(`
MAINTENANCE RECORD                              Keep this booklet in the vehicle

5,000 miles or 6 months                         10,000 miles or 12 months
Date: 3/14/2019                                 Date: 9/20/2019
Mileage: 5,112                                  Mileage: 10,240
Dealer: Elm Grove Toyota                        Dealer: Elm Grove Toyota
Oil and filter changed                          Tires rotated

15,000 miles or 18 months                       20,000 miles or 24 months
Date: 4/2/2020                                  Date: 10/11/2020
Mileage: 14,870                                 Mileage: 19,902
Dealer: Birch Falls Toyota                      Dealer: Elm Grove Toyota
Oil and filter changed                          Cabin air filter replaced`), [
    'work 2019-03-14 | 5112 mi | oil | at Elm Grove Toyota | 5,000 miles or 6 months; Oil and filter changed',
    'work 2020-04-02 | 14870 mi | oil | at Birch Falls Toyota | 15,000 miles or 18 months; Oil and filter changed',
    'work 2019-09-20 | 10240 mi | tire-rotation | at Elm Grove Toyota | 10,000 miles or 12 months; Tires rotated',
    'work 2020-10-11 | 19902 mi | cabin-filter | at Elm Grove Toyota | 20,000 miles or 24 months; Cabin air filter replaced',
  ]);
});

test('on a photo, a visit whose day nobody can read is left to the owner, and the one above keeps only its own work', () => {
  assert.deepEqual(visits(`
2016 Honda Civic
3/14/2025    84,207    oil change                  $54.95
e/2/2O2z     87,915    tires rotated               $20.00
9/Z0/2025    91,340    front brake pads            $161.18
2/11/2026    96,872    oil change, wipers          $72.40`, { photo: 0.97 }), [
    '2016 Honda Civic: work 2025-03-14 | 84207 mi | oil | $54.95',
    '2016 Honda Civic: work 2025-09-20 | 91340 mi | front-pads | $161.18',
    '2016 Honda Civic: work 2026-02-11 | 96872 mi | oil, wipers | $72.40',
    'left: 2',
  ]);
  assert.deepEqual(visits(`
2016 Honda Civic
             84,207    oil change                  $54.95
6/2/2025     87,915    tires rotated               $20.00
9/20/2025    91,340    front brake pads            $161.18
             96,872    oil change, wipers          $72.40`, { photo: 0.97 }), [
    '2016 Honda Civic: work 2025-06-02 | 87915 mi | tire-rotation | $20',
    '2016 Honda Civic: work 2025-09-20 | 91340 mi | front-pads | $161.18',
    'left: 1, 4',
  ]);
});

test('a line without a day can be a visit of its own on a photo, but in a file it belongs to the one above', () => {
  const list = `
2016 Honda Civic                          Service log
Date         Miles      What was done             Where                 Cost
3/14/2025    84,207     Oil change                Rim Tire              $54.95
6/2/2025     87,915     Tires rotated             Rim Tire              $20.00
9/20/2025    91,340     Front brake pads          Hill Street Garage    $161.18
                        AC recharged              Hill Street Garage    $98.00
2/11/2026    96,872     Oil change, wipers        Rim Tire              $72.40`;
  assert.deepEqual(visits(list, { photo: 0.97 })?.slice(2), [
    '2016 Honda Civic: work 2025-09-20 | 91340 mi | front-pads | $161.18 | at Hill Street Garage',
    '2016 Honda Civic: work 2026-02-11 | 96872 mi | oil, wipers | $72.40 | at Rim Tire',
    'left: 5',
  ]);
  assert.deepEqual(visits(list)?.slice(2), [
    '2016 Honda Civic: work 2025-09-20 | 91340 mi | front-pads, air-conditioning | $259.18 | at Hill Street Garage | unsure: cost',
    '2016 Honda Civic: work 2026-02-11 | 96872 mi | oil, wipers | $72.40 | at Rim Tire',
  ]);
});

test('another company that helped a shop doesn’t take its place', () => {
  const invoices = (head: string) => visits(`
${head}
Customer: PRETEND, PAT                                    Vehicle: 2014 Chevrolet Silverado 1500
Invoice: 57311     Date: 11/12/2025     Odometer: 158,902     Total: 298.40
     LABOR     Replace rear shocks                                 140.00
     PART      Shock absorber, rear (2)                            158.40
Invoice: 54090     Date: 10/21/2024     Odometer: 143,210     Total: 260.00
     LABOR     Replace starter motor                               175.00
     SUBLET    Tow, Hollow Bend Towing                              85.00
Invoice: 52266     Date: 3/4/2024       Odometer: 135,018     Total: 40.00
     LABOR     Oil and filter change                                40.00`)?.[1];
  assert.equal(invoices(`Twin Rivers Transmission                                  Customer history
RR 3 Box 118, Hollow Bend, MO 63999                       636-555-0127`),
    '2014 Chevrolet Silverado 1500: work 2024-10-21 | 143210 mi | “Starter motor replaced” | $260 | at Twin Rivers Transmission | Replace starter motor; Tow, Hollow Bend Towing / Invoice: 54090');
  assert.equal(invoices('Customer history'),
    '2014 Chevrolet Silverado 1500: work 2024-10-21 | 143210 mi | “Starter motor replaced” | $260 | at Hollow Bend Towing | Replace starter motor; Tow / Invoice: 54090 | unsure: shop');
});

test('a page nobody can read says how many lines were on it, and no more', () => {
  assert.deepEqual(visits(`
Service history       2013 Chevrolet Malibu
Date          Miles      Work                  Cost
3/14/2024     84,207     Oil change            $45.99
9/2/2024      89,914     Tire rotation         $20.00
1/8/2025      92,455     New battery           $139.00`, { photo: 0.6 }), ['left: 2, 3, 4']);
});

test('kilometers, euros and days in the order of Europe', () => {
  assert.deepEqual(visits(`
Service record                                       Skoda Octavia Estate, 2016
Garage Linden, 12 Harbour Road, Cork

Date          Kilometres     Work carried out                Amount
14.02.2023    98.412 km      Oil service with filter         189,00 €
02.11.2023    112.870 km     Winter tyres fitted              40,00 €`, EUROPE), [
    '2016 Skoda Octavia Estate: work 2023-02-14 | 98412 km | oil | €189 | at Garage Linden | Oil service with filter',
    '2016 Skoda Octavia Estate: work 2023-11-02 | 112870 km | tire-swap | €40 | at Garage Linden | Winter tyres fitted',
  ]);
});

test('a paper about one visit is no history, however many days it has', () => {
  const papers = {
    'an invoice with the days of an order': `
HILL STREET GARAGE                                       INVOICE 31402
Opened 03/16/2026       Promised 03/18/2026       Ready 03/18/2026
2011 Honda Fit          Mileage in 129,880        Mileage out 129,881
Front brake pads, ceramic                                62.00
Labor: replace front pads                               132.00
Total                                                   194.00
Next oil change due 08/2026 or 133,000 mi`,
    'an invoice with earlier visits below it': `
HILL STREET GARAGE                                       INVOICE 31402
2011 Honda Fit          Mileage 129,880                  Date: 03/18/2026
Front brake pads, ceramic                                62.00
Labor: replace front pads                               132.00
Total                                                   194.00

PREVIOUS VISITS
02/03/2026    128,004    Replace serpentine belt         $139.00
08/14/2025    122,310    Oil change                       $44.90
03/02/2025    116,480    Oil change, rotate tires         $64.90`,
    'an estimate': `
Hill Street Garage                                       ESTIMATE 7718
Prepared 03/18/2026     Valid until 04/18/2026           2011 Honda Fit   129,880 mi
Work we suggest                      When                Price
Rear struts                          Now                 $640.00
Transmission fluid                   By 06/2026          $189.00
Spark plugs                          By 12/2026          $210.00`,
    'an emissions test with the ones before': `
VEHICLE EMISSIONS INSPECTION REPORT                      Station 4410
2012 Honda Accord
Test date         11/20/2026                             Odometer  132,418
Result            PASS                                   Fee       $18.00
Previous tests
11/14/2024        118,902                                PASS
11/09/2022        104,391                                PASS`,
    'two receipts for gas on one page': `
COSTLESS GAS #44                          ROADRUNNER FUEL #27
11/03/2026  08:12 AM                      11/17/2026  05:40 PM
10.214 gal @ $3.059                       9.870 gal @ $3.119
Total $31.24                              Total $30.78`,
  };
  for (const [what, text] of Object.entries(papers)) assert.equal(visits(text), null, what);
});

test('a list of days about something else is no history', () => {
  const papers = {
    'a bank statement': `
First Hollow Bank                        Statement period 11/01/2026 - 11/30/2026
Date        Description                              Amount        Balance
11/03       COSTLESS GAS #44                         -31.24       2,879.84
11/09       HILL STREET GARAGE                      -139.00       2,654.74
11/28       NORTHERN INSURANCE CO AUTO POLICY       -104.33       3,084.39`,
    'an order of parts': `
PartsBarn.example                        Order #114-20231
Nov 2, 2026     Order placed
Nov 3, 2026     Brake pads, rear, ceramic: shipped from Dunmore, OH
Nov 6, 2026     Delivered, front porch
1 x Rear brake pads, ceramic            $41.99`,
    'a list of recalls': `
Safety recalls for your vehicle          2016 HONDA CR-V
Campaign    Date announced   Component                     Status
19V-182     03/12/2019       Driver airbag inflator        Recall incomplete
20V-314     05/28/2020       Fuel pump                     Repair completed
23V-458     06/30/2023       Rear camera cable             Recall incomplete`,
    'a maintenance schedule': `
Maintenance Schedule                     2019 Toyota RAV4
Every 5,000 miles            Rotate tires, check fluid levels
Every 10,000 miles           Replace engine oil and filter
Every 15,000 miles           Replace cabin air filter`,
    'a prepaid plan': `
Prepaid Maintenance                      Contract 90-22814
2024 Kia Sorento LX                      Start date 05/18/2024
Visit 1     6 months or 7,500 miles      Oil and filter, tire rotation
Visit 2     12 months or 15,000 miles    Oil and filter, cabin air filter
Plan ends   05/18/2026 or 30,000 miles`,
  };
  for (const [what, text] of Object.entries(papers)) assert.equal(visits(text), null, what);
});
