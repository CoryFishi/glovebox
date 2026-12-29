import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read } from './tables-help.ts';

/** Spreadsheets as people keep them for themselves, each with a mess of its own. */

test('a title, empty rows and the sum around a table are no entries', () => {
  assert.deepEqual(read(`
Car stuff,,,,
,,,,
Date,Miles,What I did,Where,$
,,,,
3/14/2024,"84,207",Oil change,Lube Stop,45.99
4/20/2024,"85,730",New front brake pads,Hill Street Garage,189.50
,,,,
,,,Total,235.49`), [
    'work 2024-03-14 | 84207 mi | oil | $45.99 | at Lube Stop',
    'work 2024-04-20 | 85730 mi | front-pads | $189.50 | at Hill Street Garage',
  ]);
});

test('headings may be in any words', () => {
  assert.deepEqual(read(`
When,Odo,Stuff done,Who did it,Damage,Comments
3/14/2024,84207,Oil change,Lube Stop,$45.99,Used 5W-30
4/20/2024,85730,Tire rotation,me,,Took an hour`), [
    'work 2024-03-14 | 84207 mi | oil | $45.99 | at Lube Stop | Used 5W-30',
    'work 2024-04-20 | 85730 mi | tire-rotation | by owner | Took an hour',
  ]);
  assert.deepEqual(read(`
Filled up,Reading,Gal,Per gal,Paid,Where at
1/8/2024,84207,14.213,3.059,43.48,Sunny Gas
1/19/2024,84512,13.9,3.099,43.08,Corner Fuel`), [
    'fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas',
    'fuel 2024-01-19 | 84512 mi | 13.9 gal | $43.08 | Corner Fuel',
  ]);
});

test('a table without headings is understood by what its columns hold', () => {
  assert.deepEqual(read(`
3/14/2024,84207,Oil change,$45.99
4/20/2024,85730,Tire rotation,$20.00
9/2/2024,89914,New battery,$159.00`), [
    'work 2024-03-14 | 84207 mi | oil | $45.99',
    'work 2024-04-20 | 85730 mi | tire-rotation | $20',
    'work 2024-09-02 | 89914 mi | battery | $159',
  ]);
});

test('the days of a year may stand below it', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Cost
2023,,,
3/14,61204,Oil change,39.99
11/2,66810,Tire rotation,20
2024,,,
2/9,70115,Oil change,42.50`), [
    'work 2023-03-14 | 61204 mi | oil | $39.99',
    'work 2023-11-02 | 66810 mi | tire-rotation | $20',
    'work 2024-02-09 | 70115 mi | oil | $42.50',
  ]);
  assert.deepEqual(read(`
Day,Miles,Work
March 2024,,
14,84207,Oil change
28,84900,Tire rotation
April 2024,,
20,85730,New wiper blades`), [
    'work 2024-03-14 | 84207 mi | oil',
    'work 2024-03-28 | 84900 mi | tire-rotation',
    'work 2024-04-20 | 85730 mi | wipers',
  ]);
});

test('without a year anywhere it is the last one that fits, and the owner hears that', () => {
  assert.deepEqual(read(`
Date,Miles,Work
11/2,83100,Oil change
3/14,88207,Tire rotation`), [
    'work 2025-11-02 | 83100 mi | oil | unsure: on',
    'work 2026-03-14 | 88207 mi | tire-rotation | unsure: on',
  ]);
});

test('a cell may point to the one above', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Shop,Cost
3/14/2024,84207,Oil change,Lube Stop,45.99
"""","""",Tire rotation,"""",20
4/20/2024,85730,New battery,same,159`), [
    'work 2024-03-14 | 84207 mi | oil | $45.99 | at Lube Stop',
    'work 2024-03-14 | 84207 mi | tire-rotation | $20 | at Lube Stop',
    'work 2024-04-20 | 85730 mi | battery | $159 | at Lube Stop',
  ]);
});

test('a day may be as vague as its owner remembers it', () => {
  assert.deepEqual(read(`
Date,Miles,Work
2019,61000,Timing belt
spring 2020,66200,New battery
Mar 2021,70900,Oil change
early June 2022,76400,Wheel alignment
~3/14/2024,84207,Tire rotation
2/31/2025,90100,Cabin air filter`), [
    'work 2019 | 61000 mi | timing-belt',
    'work 2020 | 66200 mi | battery | Date: spring 2020',
    'work 2021-03 | 70900 mi | oil',
    'work 2022-06 | 76400 mi | alignment | Date: early June 2022',
    'work 2024-03-14 | 84207 mi | tire-rotation | Date: ~3/14/2024',
    'work 2025-02 | 90100 mi | cabin-filter | Date: 2/31/2025 | unsure: on',
  ]);
});

test('a line that says its day is unknown doesn’t belong to the visit above it', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Cost
3/14/2023,84207,Oil change,45
some time in spring,,Fixed the rattle under the seat,
same day,,New wiper blades,
4/20/2023,85730,Front brake pads,310
,,Brake fluid flush,`), [
    'work 2023-03-14 | 84207 mi | oil | $45',
    'work 2023 | wipers | “Fixed the rattle under the seat” | Date: some time in spring, same day | unsure: on',
    'work 2023-04-20 | 85730 mi | front-pads, brake-fluid | $310',
  ]);
});

test('a mileage may be rounded or have its unit with it', () => {
  assert.deepEqual(read(`
Date,Mileage,Work
3/14/2023,84k,Oil change
9/20/2023,~88k,Tire rotation
4/2/2024,"91,730 mi",Oil change
8/15/2024,95.5k miles,New battery
1/6/2025,?,Cabin air filter`), [
    'work 2023-03-14 | 84000 mi | oil',
    'work 2023-09-20 | 88000 mi | tire-rotation | Mileage: ~88k',
    'work 2024-04-02 | 91730 mi | oil',
    'work 2024-08-15 | 95500 mi | battery',
    'work 2025-01-06 | cabin-filter',
  ]);
});

test('several jobs may share a cell', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Cost
3/14/2024,84207,"Oil change, tire rotation + new wiper blades",98.50
4/20/2024,85730,"Front brake pads
Brake fluid flush
Squeak is gone",310`), [
    'work 2024-03-14 | 84207 mi | oil, tire-rotation, wipers | $98.50',
    'work 2024-04-20 | 85730 mi | front-pads, brake-fluid | $310 | Front brake pads / Brake fluid flush / Squeak is gone',
  ]);
});

test('what no job stands for keeps its words', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Cost
3/14/2024,84207,Replaced alternator,412.37
4/20/2024,85730,Fixed the glovebox latch,0
5/2/2024,86010,Car wash,15`), [
    'work 2024-03-14 | 84207 mi | “Replaced alternator” | $412.37',
    'work 2024-04-20 | 85730 mi | “Fixed the glovebox latch” | $0',
    'work 2024-05-02 | 86010 mi | “Car wash” | $15',
  ]);
});

test('a filter that was changed with the oil is no work of its own', () => {
  assert.deepEqual(read(`
Date,Miles,Work
3/14/2024,84207,"Oil change, filter change"
4/20/2024,85730,"Transmission fluid, pan gasket replacement"
5/6/2024,86011,Filter change`), [
    'work 2024-03-14 | 84207 mi | oil | Oil change, filter change',
    'work 2024-04-20 | 85730 mi | transmission-fluid | Transmission fluid, pan gasket replacement',
    'work 2024-05-06 | 86011 mi | “Filter change”',
  ]);
});

test('a door that was aligned is no wheel alignment, and a name with a slash in it stays whole', () => {
  assert.deepEqual(read(`
Date,Miles,Work
3/14/2024,84207,Door assembly aligned
4/20/2024,85730,Aligned the hood
5/6/2024,86011,Front end aligned
6/2/2024,87420,Engine computer/module checked
7/9/2024,88115,Oil/filter change`), [
    'work 2024-03-14 | 84207 mi | “Door assembly aligned”',
    'work 2024-04-20 | 85730 mi | “Aligned the hood”',
    'work 2024-05-06 | 86011 mi | alignment | Front end aligned',
    'work 2024-06-02 | 87420 mi | “Engine computer/module checked”',
    'work 2024-07-09 | 88115 mi | oil',
  ]);
});

test('what was only checked or charged isn’t new, and the cover of a belt is no belt', () => {
  assert.deepEqual(read(`
Date,Miles,Work
3/14/2024,84207,Belts and hoses checked
4/20/2024,85511,Battery charged
6/2/2024,87915,Timing belt cover replaced
9/20/2024,91340,"Oil change, battery and plugs inspected"
12/3/2024,94118,Old battery removed and new one installed`), [
    'work 2024-03-14 | 84207 mi | belt-check | “Hoses checked”',
    'work 2024-04-20 | 85511 mi | “Battery charged”',
    'work 2024-06-02 | 87915 mi | “Timing belt cover replaced”',
    'work 2024-09-20 | 91340 mi | oil, battery-check | “Plugs inspected”',
    'work 2024-12-03 | 94118 mi | battery | Old battery removed and new one installed',
  ]);
});

test('a word may go for several things', () => {
  assert.deepEqual(read(`
Date,Miles,Work
3/14/2024,84207,Engine and transmission fluid changed
6/2/2024,87915,"Oil change, engine and transmission mounts replaced"
9/20/2024,91340,Crank and cam sensors replaced
12/3/2024,94118,Water pump and serpentine belt replaced`), [
    'work 2024-03-14 | 84207 mi | oil, transmission-fluid',
    'work 2024-06-02 | 87915 mi | oil | “Engine mounts replaced, Transmission mounts replaced”',
    'work 2024-09-20 | 91340 mi | “Crank and cam sensors replaced”',
    'work 2024-12-03 | 94118 mi | drive-belt | “Water pump replaced”',
  ]);
});

test('headings may repeat themselves, and the line above them is still a visit', () => {
  assert.deepEqual(read(`
Date,Miles,Shop,Work
3/14/2024,84207,Lube Stop,Vehicle serviced
Date,Miles,Shop,Work
4/20/2024,85730,Lube Stop,Oil change
,,,and new wipers
Date,Miles,Shop,Work
9/2/2024,89914,Lube Stop,Tire rotation`), [
    'work 2024-03-14 | 84207 mi | “Vehicle serviced” | at Lube Stop',
    'work 2024-04-20 | 85730 mi | oil, wipers | at Lube Stop',
    'work 2024-09-02 | 89914 mi | tire-rotation | at Lube Stop',
  ]);
});

test('all rows together say whether the day or the month comes first', () => {
  const rows = `
Date,Miles,Work
5/3/2024,84207,Oil change
7/4/2024,85730,Tire rotation
2/9/2024,89914,New battery`;
  assert.deepEqual(read(rows), [
    'work 2024-03-05 | 84207 mi | oil',
    'work 2024-04-07 | 85730 mi | tire-rotation',
    'work 2024-09-02 | 89914 mi | battery',
  ]);
  assert.deepEqual(read(`
Date,Miles,Work
5/3/2024,84207,Oil change
7/4/2024,85730,Tire rotation`), [
    'work 2024-05-03 | 84207 mi | oil',
    'work 2024-07-04 | 85730 mi | tire-rotation',
    'open: days',
  ]);
});

test('the numbers say which column is the price of a gallon and which the cost', () => {
  assert.deepEqual(read(`
Date,Miles,$,Gallons,$
1/8/2024,84207,43.48,14.213,3.059
1/19/2024,84512,43.08,13.9,3.099`), [
    'fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48',
    'fuel 2024-01-19 | 84512 mi | 13.9 gal | $43.08',
  ]);
});

test('the number of an invoice is no price', () => {
  for (const heading of ['Invoice #', 'Invoice No', 'Invoice No.', 'Invoice / Receipt #', 'Receipt or Invoice Number', 'RO/Invoice #', 'Bill No.']) {
    const line = (number: string) => `${heading}: ${number}`;
    assert.deepEqual(read(`Date,Mileage,Service,${heading}\n3/14/2024,84207,Oil change,20977\n9/2/2024,89340,Tire rotation,21560`), [
      `work 2024-03-14 | 84207 mi | oil | ${line('20977')}`, `work 2024-09-02 | 89340 mi | tire-rotation | ${line('21560')}`,
    ]);
    assert.deepEqual(read(`Date,Mileage,Service,Cost,${heading}\n3/14/2024,84207,Oil change,74.89,A-1182\n9/2/2024,89340,Tire rotation,80.23,A-2040`), [
      `work 2024-03-14 | 84207 mi | oil | $74.89 | ${line('A-1182')}`, `work 2024-09-02 | 89340 mi | tire-rotation | $80.23 | ${line('A-2040')}`,
    ]);
  }
});

test('what labor and parts cost stands beside the sum', () => {
  for (const heading of ['Spares Cost', 'Parts Cost', 'Spare Parts', 'Parts ($)']) {
    assert.deepEqual(read(`Date,Mileage,Service,Labor Cost,${heading},Total\n3/14/2024,84207,Front brake pads,$120.00,$69.50,$189.50\n9/2/2024,89340,Oil change,$25.00,$49.89,$74.89`), [
      `work 2024-03-14 | 84207 mi | front-pads | $189.50 | Labor Cost: $120.00 / ${heading}: $69.50`,
      `work 2024-09-02 | 89340 mi | oil | $74.89 | Labor Cost: $25.00 / ${heading}: $49.89`,
    ]);
  }
  assert.deepEqual(read(`Date,Mileage,Service,Spare Parts,Cost\n3/14/2024,84207,Oil change,PF47,74.89`), [
    'work 2024-03-14 | 84207 mi | oil | $74.89 | parts: PF47',
  ]);
});

test('the shop and the mechanic may share a column', () => {
  for (const heading of ['Workshop/Mechanic Name', 'Mechanic or Shop', 'Shop / Technician', 'Service Provider/Mechanic', 'Dealer or Garage Name', 'Name of the Shop or Mechanic']) {
    assert.deepEqual(read(`Date,Mileage,Service,${heading},Cost\n3/14/2024,84207,Oil change,Lopez Auto Repair,74.89\n9/2/2024,89340,Tire rotation,Rim & Tread,30.23`), [
      'work 2024-03-14 | 84207 mi | oil | $74.89 | at Lopez Auto Repair', 'work 2024-09-02 | 89340 mi | tire-rotation | $30.23 | at Rim & Tread',
    ], heading);
  }
});

test('cars may have numbers', () => {
  for (const heading of ['Vehicle #', 'Truck No.', 'Unit #', 'Unit', 'Fleet ID']) {
    assert.deepEqual(read(`Date,${heading},Mileage,Service\n3/14/2024,12,84207,Oil change\n9/2/2024,14,40340,Tire rotation`), [
      'Car 12: work 2024-03-14 | 84207 mi | oil', 'Car 14: work 2024-09-02 | 40340 mi | tire-rotation',
    ]);
  }
});

test('units come from the headings or the cells, and otherwise from the owner', () => {
  assert.deepEqual(read(`
Date,Odometer (km),Liters,Total
2024-01-08,135501,41.07,68.14`), ['fuel 2024-01-08 | 84196 mi | 10.85 gal | $68.14']);
  assert.deepEqual(read(`
Date,Odometer,Work
2024-01-08,"135,501 km",Oil change`), ['work 2024-01-08 | 84196 mi | oil']);
  assert.deepEqual(read(`
Date,Odometer,Work
2024-01-08,84207,Oil change`), ['work 2024-01-08 | 84207 mi | oil', 'open: units']);
});

test('a list may have no columns at all', () => {
  assert.deepEqual(read(`
3/14/2024 84207 oil change $45.99
4/20/2024 85730 front brake pads $189.50 at Hill Street Garage
9/2/2024 - 89914 miles - new battery`), [
    'work 2024-03-14 | 84207 mi | oil | $45.99',
    'work 2024-04-20 | 85730 mi | front-pads | $189.50 | at Hill Street Garage',
    'work 2024-09-02 | 89914 mi | battery',
  ]);
});

test('who did the work is the owner, a shop or somebody else', () => {
  assert.deepEqual(read(`
Date,Miles,Work,By,Cost
3/14/2024,84207,Oil change,Me,31.20
4/20/2024,85730,Front brake pads,Dad,80
5/18/2024,86500,New wiper blades,Corner Auto Parts,24
9/2/2024,89914,Wheel alignment,Hill Street Garage,99`), [
    'work 2024-03-14 | 84207 mi | oil | $31.20 | by owner',
    'work 2024-04-20 | 85730 mi | front-pads | $80 | Done by: Dad',
    'work 2024-05-18 | 86500 mi | wipers | $24 | at Corner Auto Parts',
    'work 2024-09-02 | 89914 mi | alignment | $99 | at Hill Street Garage',
  ]);
});

test('a table may lie on its side', () => {
  assert.deepEqual(read(`
Date,3/14/2024,4/20/2024,9/2/2024
Mileage,84207,85730,89914
Work,Oil change,Front brake pads,New battery
Cost,45.99,189.50,159`), [
    'work 2024-03-14 | 84207 mi | oil | $45.99',
    'work 2024-04-20 | 85730 mi | front-pads | $189.50',
    'work 2024-09-02 | 89914 mi | battery | $159',
  ]);
});

test('a checkmark below the name of a job means that it was done', () => {
  assert.deepEqual(read(`
Date,Miles,Oil,Tire rotation,Air filter,Notes
3/14/2024,84207,x,,x,
9/2/2024,89914,x,x,,Tires at 5/32`), [
    'work 2024-03-14 | 84207 mi | oil, air-filter',
    'work 2024-09-02 | 89914 mi | oil, tire-rotation | Tires at 5/32',
  ]);
  assert.deepEqual(read(`
"I = inspected, R = replaced",,,,
Date,Miles,Oil,Brake fluid,Air filter
3/14/2024,84207,R,I,R`), ['work 2024-03-14 | 84207 mi | oil, air-filter | Brake fluid: inspected']);
});

test('products below “Oil” and “Filter” are parts', () => {
  assert.deepEqual(read(`
Date,Miles,Oil,Filter
3/14/2024,84207,Pretendoil 5W-30,PF-110
9/2/2024,89914,Pretendoil 5W-30,PF-110`), [
    'work 2024-03-14 | 84207 mi | oil | parts: Oil: Pretendoil 5W-30, Filter: PF-110',
    'work 2024-09-02 | 89914 mi | oil | parts: Oil: Pretendoil 5W-30, Filter: PF-110',
  ]);
});

test('a sheet may be about several cars', () => {
  assert.deepEqual(read(`
Date,Car,Miles,Work
3/14/2024,Civic,84207,Oil change
3/16/2024,2015 Ford F-150,102350,New battery
4/20/2024,Civic,85730,Tire rotation`), [
    'Civic: work 2024-03-14 | 84207 mi | oil',
    '2015 Ford F-150: work 2024-03-16 | 102350 mi | battery',
    'Civic: work 2024-04-20 | 85730 mi | tire-rotation',
  ]);
});

test('a name above a table or between its lines begins another car', () => {
  assert.deepEqual(read(`
2012 Honda Civic,,
Date,Miles,Work
3/14/2024,84207,Oil change
9/2/2024,89914,Tire rotation
Truck,,
3/16/2024,102350,New battery
10/5/2024,108900,Oil change`), [
    '2012 Honda Civic: work 2024-03-14 | 84207 mi | oil',
    '2012 Honda Civic: work 2024-09-02 | 89914 mi | tire-rotation',
    'Truck: work 2024-03-16 | 102350 mi | battery',
    'Truck: work 2024-10-05 | 108900 mi | oil',
  ]);
  assert.deepEqual(read(`
Civic,,,,F-150,,
Date,Miles,Work,,Date,Miles,Work
3/14/2024,84207,Oil change,,3/16/2024,102350,New battery
9/2/2024,89914,Tire rotation,,10/5/2024,108900,Oil change`), [
    'Civic: work 2024-03-14 | 84207 mi | oil',
    'Civic: work 2024-09-02 | 89914 mi | tire-rotation',
    'F-150: work 2024-03-16 | 102350 mi | battery',
    'F-150: work 2024-10-05 | 108900 mi | oil',
  ]);
});

test('a name that nobody knows is a car if the mileage says so', () => {
  const list = (name: string, miles: number) => read(`
Date,Miles,Work
3/14/2024,84207,Oil change
9/2/2024,89914,Tire rotation
${name},,
10/5/2024,${miles},New battery
12/1/2024,${miles + 900},Wipers`);
  assert.deepEqual(list('Betsy', 21400), [
    'work 2024-03-14 | 84207 mi | oil',
    'work 2024-09-02 | 89914 mi | tire-rotation',
    'Betsy: work 2024-10-05 | 21400 mi | battery',
    'Betsy: work 2024-12-01 | 22300 mi | wipers',
  ]);
  assert.deepEqual(list('After the move', 91200), [
    'work 2024-03-14 | 84207 mi | oil',
    'work 2024-09-02 | 89914 mi | tire-rotation',
    'work 2024-10-05 | 91200 mi | battery',
    'work 2024-12-01 | 92100 mi | wipers',
    'left: 3',
  ]);
});

test('each car may have a column of its own', () => {
  assert.deepEqual(read(`
Date,Work,Civic,Truck,Total
3/14/2024,Oil change,$45.99,,$45.99
3/16/2024,New battery,,$159.00,$159.00
9/2/2024,Tire rotation,$20.00,$20.00,$40.00
,,$65.99,$179.00,$244.99`), [
    'Civic: work 2024-03-14 | oil | $45.99',
    'Truck: work 2024-03-16 | battery | $159',
    'Civic: work 2024-09-02 | tire-rotation | $20',
    'Truck: work 2024-09-02 | tire-rotation | $20',
  ]);
  assert.deepEqual(read(`
Work,Civic miles,Truck miles,Date,Cost
Oil change,84207,,3/14/2024,45.99
New wipers,89914,108900,9/2/2024,44.00`), [
    'Civic: work 2024-03-14 | 84207 mi | oil | $45.99',
    'Civic: work 2024-09-02 | 89914 mi | wipers | $44 | Cost is for Civic and Truck',
    'Truck: work 2024-09-02 | 108900 mi | wipers',
  ]);
});

test('the words of a line may name its car', () => {
  assert.deepEqual(read(`
Date,Miles,Work
3/14/2024,84207,Civic oil change
3/16/2024,102350,New battery (truck)
9/2/2024,89914,Tire rotation
10/5/2024,108900,Truck: oil change`), [
    'Civic: work 2024-03-14 | 84207 mi | oil',
    'Truck: work 2024-03-16 | 102350 mi | battery',
    'work 2024-09-02 | 89914 mi | tire-rotation',
    'Truck: work 2024-10-05 | 108900 mi | oil',
  ]);
  // This truck is the F-150, because all of its miles go up.
  assert.deepEqual(read(`
Date,Miles,Work
3/14/2024,84207,F-150 oil change
3/16/2024,84350,Truck wash
9/2/2024,89914,F-150 tire rotation
10/5/2024,91900,Truck oil change`), [
    'F-150: work 2024-03-14 | 84207 mi | oil',
    'F-150: work 2024-03-16 | 84350 mi | “Wash”',
    'F-150: work 2024-09-02 | 89914 mi | tire-rotation',
    'F-150: work 2024-10-05 | 91900 mi | oil',
  ]);
});

test('what stands above a list about the car itself is no entry, and its year isn’t that of the days', () => {
  assert.deepEqual(read(`
Year:,2012,
Make:,Honda,
Model:,Civic,
Date,Miles,Work
3/14,84207,Oil change
9/2,89914,Tire rotation`), [
    '2012 Honda Civic: work 2026-03-14 | 84207 mi | oil | unsure: on',
    '2012 Honda Civic: work 2026-09-02 | 89914 mi | tire-rotation | unsure: on',
  ]);
});

test('what is only planned becomes a to-do', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Status
3/14/2024,84207,Oil change,Done
3/1/2027,,Tire rotation,Planned
,95000,Spark plugs,To do
,,Fix the squeaky door,To do`), [
    'work 2024-03-14 | 84207 mi | oil',
    'to-do | tire-rotation | due 2027-03-01 | Tire rotation',
    'to-do | spark-plugs | due 95000 mi | Spark plugs',
    'to-do | Fix the squeaky door',
  ]);
});

test('parts that somebody ordered may still lie on the shelf', () => {
  const order = 'Date,Order #,Part,Part No.,Qty,Price\n3/14/2024,111-20977,Oil filter,PF47,1,8.49';
  assert.deepEqual(read(order), ['note 2024-03-14 | Oil filter, $8.49 / Order #: 111-20977 / Part No.: PF47 / Qty: 1']);
  const fitted = 'Date,Mileage,Part,Part No.,Qty,Price\n3/14/2024,84207,Oil filter,PF47,1,8.49';
  assert.deepEqual(read(fitted), ['work 2024-03-14 | 84207 mi | oil | $8.49 | parts: PF47 | Qty: 1']);
});

test('round miles without a day below a log are a plan', () => {
  assert.deepEqual(read(`
Service date,Odometer,What was done,Done by,Price
3/14/2024,84207,Oil change,Lube Stop,74.89
9/2/2024,89340,Tire rotation,Lube Stop,30.23
,95000,Spark plugs
,"100,000",Oil change and tire rotation
,90412,Wiper blades
,100000,Cabin air filter,me
,85000,Air filter`), [
    'work 2024-03-14 | 84207 mi | oil | $74.89 | at Lube Stop',
    'work 2024-09-02 | 89340 mi | tire-rotation | $30.23 | at Lube Stop',
    'to-do | spark-plugs | due 95000 mi | Spark plugs',
    'to-do | due 100000 mi | Oil change and tire rotation',
    'left: 5, 6, 7',
  ]);
});

test('what a template tells whoever fills it in is no entry', () => {
  assert.deepEqual(read(`
Vehicle service log,,,,,,,
,,,,,,,© 2019 Free Sheets
,Make:,Ford,,,,,Copy this sheet for each vehicle
,Model:,Escape
,Year:,2012
,,Total:,155.12
Service date,Odometer,What was done,Done by,Price,Remarks
3/14/2024,84207,Oil change,Lube Stop,74.89,Used 5W-30,,◄ Only an example. Type over it.
9/2/2024,89340,Tire rotation,Lube Stop,80.23
,,,,,,,◄ Put new lines above this one`), [
    '2012 Ford Escape: work 2024-03-14 | 84207 mi | oil | $74.89 | at Lube Stop | Used 5W-30',
    '2012 Ford Escape: work 2024-09-02 | 89340 mi | tire-rotation | $80.23 | at Lube Stop',
  ]);
});

test('a list of wishes may stand below the log, and the log may go on below it', () => {
  assert.deepEqual(read(`
When,Miles,What,Cost
6/11/2021,107742,Oil change,31
3/18/2023,124877,New wipers,28

Still to do:
"rear struts (seeping), maybe before winter"
- heat shield
[ ] Seat heater
[x] Horn
10/20/2026,,Brake fluid
11/1/2026,131000,Timing belt
1/4/2024,130960,New battery,206.28`), [
    'work 2021-06-11 | 107742 mi | oil | $31',
    'work 2023-03-18 | 124877 mi | wipers | $28',
    'to-do | Rear struts (seeping), maybe before winter',
    'to-do | Heat shield',
    'to-do | Seat heater',
    'to-do | brake-fluid | Brake fluid / When: 10/20/2026',
    'to-do | timing-belt | Timing belt / When: 11/1/2026 / Miles: 131000',
    'work 2024-01-04 | 130960 mi | battery | $206.28',
    'left: 8',
  ]);
});

test('gas, parking and repairs may share a table', () => {
  assert.deepEqual(read(`
Date,Miles,Type,Gallons,Amount,Notes
1/8/2024,84207,Gas,14.213,43.48,Sunny Gas
1/15/2024,84350,Service,,45.99,Oil change
1/20/2024,84400,Parking,,12,Airport
2/3/2024,84690,Gas,6.5,20.79,not full`), [
    'fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas',
    'work 2024-01-15 | 84350 mi | oil | $45.99',
    'mileage 2024-01-20 | 84400 mi',
    'note 2024-01-20 | Parking, $12 / Airport',
    'fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | not full',
  ]);
  assert.deepEqual(read('Date,Mileage,Description,Cost\n1/20/2024,84400,Parking gear stuck,400\n2/3/2024,84690,Parking at the airport,12\n3/14/2024,85207,Oil change,45.99'), [
    'work 2024-01-20 | 84400 mi | “Parking gear stuck” | $400',
    'mileage 2024-02-03 | 84690 mi',
    'note 2024-02-03 | Parking at the airport, $12',
    'work 2024-03-14 | 85207 mi | oil | $45.99',
  ]);
});

test('numbers that contradict each other are marked', () => {
  assert.deepEqual(read(`
Date,Miles,Gallons,Price/gal,Cost
1/8/2024,84207,14.213,3.059,43.48
1/19/2024,84512,13.9,3.099,43.08
2/3/2024,84690,65,3.199,20.79`), [
    'fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48',
    'fuel 2024-01-19 | 84512 mi | 13.9 gal | $43.08',
    'fuel 2024-02-03 | 84690 mi | 65 gal | $20.79 | unsure: liters, cost',
  ]);
});

test('nothing gets lost: unknown columns go into the text, and lines that say nothing are named', () => {
  assert.deepEqual(read(`
Date,Miles,Work,Weather
3/14/2024,84207,Oil change,Rain
see the other tab,,,
4/20/2024,85730,Tire rotation,`), [
    'work 2024-03-14 | 84207 mi | oil | Weather: Rain',
    'work 2024-04-20 | 85730 mi | tire-rotation',
    'left: 2',
  ]);
});

test('only the last four characters of a VIN are kept', () => {
  assert.deepEqual(read(`
2012 Honda Civic,VIN 2CKDL43F086000417,
Date,Miles,Work
3/14/2024,84207,Oil change for 2CKDL43F086000417`), ['2012 Honda Civic: work 2024-03-14 | 84207 mi | oil | Oil change for …0417']);
});

test('a file about something else is no logbook', () => {
  const others = {
    'a bank statement': `
Date,Description,Amount,Balance
3/14/2024,LUBE STOP 114 PHOENIX,-45.99,1204.11
3/15/2024,PAYROLL,1800.00,3004.11
3/17/2024,SUNNY GAS,-43.48,2960.63`,
    'a shopping list': `
Item,Quantity,Price
Milk,2,3.49
Motor oil,1,24.99
Bread,1,2.99`,
    'an address book': `
Name,Phone,Street,City
Hill Street Garage,602-555-0142,12 Hill St,Phoenix
Sam Example,602-555-0117,9 Oak Ave,Mesa`,
    'a list of laptops': `
Date,Device,Work,Cost
3/14/2024,Laptop 3,New battery,89
4/20/2024,Laptop 7,Replaced screen,140`,
    'what a company owns': `
Fleet ID,Purchase Date,Purchase Cost,Assigned To,Condition,Maintenance Cost,Notes
Truck 1,5/10/2020,"37,300.00",Sam,Good,155.12,Has a dent
Truck 2,8/2/2021,"41,900.00",Alex,New,80.23`,
    'a list of what to check': `
Every month,Date,Tires,Date
Look at all lights,5/2/2024,Rotate them,1/9/2024
Check the wipers,,Look for nails
"5,000 miles",,
Change oil and filter,,"15,000 miles"
Check the hoses,,Look at the brakes
Check the belts,,
"30,000 miles",,
Replace the coolant,,`,
    'a power bill': `
Month,Meter reading,kWh used,Cost
Jan 2024,84207,812,118.20
Feb 2024,84990,783,113.95`,
    'a runner’s log': `
Date,Miles,Time,Notes
3/14/2024,5.2,46:10,Rain
3/16/2024,8,1:12:30,New shoes`,
  };
  for (const [what, text] of Object.entries(others)) assert.equal(read(text), null, what);
});

test('years of rows are read at once, also when a cell repeats itself', () => {
  const start = performance.now();
  const days = Array.from({ length: 3000 }, (_, at) => new Date(Date.UTC(2010, 0, 1 + at)).toISOString().slice(0, 10));
  const rows = days.map((day, at) => `${day},${20_000 + at * 31},"Oil change, tire rotation",Hill Street Garage,45.99`);
  assert.equal(read(`Date,Miles,Work,Shop,Cost\n${rows.join('\n')}`)?.length, 3000);
  const again = ['D.I.Y. ', '- ', 'in the in ', '1 , ', '((( '].map((words, at) => `3/${14 + at}/2024,84207,Oil change ${words.repeat(400)}`);
  assert.equal(read(`Date,Miles,Work\n${again.join('\n')}`)?.filter((entry) => entry.startsWith('work')).length, 5);
  assert.ok(performance.now() - start < 5000);
});
