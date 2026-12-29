import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EUROPE, read } from './tables-help.ts';

/** Exports of other apps with pretend cars, in the layout that the link in each test shows. */

test('LubeLogger writes a file for every tab', () => {
  // https://github.com/hargata/lubelog/blob/main/Helper/StaticHelper.cs
  assert.deepEqual(read(`
Date,Odometer,FuelConsumed,Cost,FuelEconomy,IsFillToFull,MissedFuelUp,Notes,Tags
1/8/2024,84207,14.213,$43.48,0,True,False,,
2/3/2024,84690,6.5,$20.79,0,False,False,"Half, long line",
3/14/2024,85702,14.912,$51.58,21.4,True,True,,trip`), [
    'from LubeLogger',
    'fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48',
    'fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Half, long line',
    'fuel 2024-03-14 | 85702 mi | 14.912 gal | $51.58 | A fill-up before this one is missing. / Tags: trip',
  ]);
  assert.deepEqual(read(`
Date,Description,Cost,Notes,Odometer,Tags
1/15/2024,Oil change,$45.99,Next time 5W-30,84350,
8/9/2024,Alternator,$412.37,"Died in the driveway.
Towed to the shop",88460,
4/1/2025,Air filter,$0.00,,0,diy`), [
    'from LubeLogger',
    'work 2024-01-15 | 84350 mi | oil | $45.99 | Next time 5W-30',
    'work 2024-08-09 | 88460 mi | “Alternator” | $412.37 | Died in the driveway. / Towed to the shop',
    'work 2025-04-01 | air-filter | Tags: diy',
  ]);
  assert.deepEqual(read(`
Date,InitialOdometer,Odometer,Notes,Tags
1/8/2024,0,84207,,
2/3/2024,84207,84690,Oil light came on,`), [
    'from LubeLogger',
    'mileage 2024-01-08 | 84207 mi',
    'mileage 2024-02-03 | 84690 mi',
    'note 2024-02-03 | Oil light came on',
  ]);
  assert.deepEqual(read(`
Date,Description,Cost,Notes,Tags
2/28/2024,Registration,$132.50,,
10/1/2024,Parking,$12.00,Airport,`), ['work 2024-02-28 | registration | $132.50', 'note 2024-10-01 | Parking, $12 / Airport']);
  assert.deepEqual(read(`
DateCreated,DateModified,Description,Notes,Type,Priority,Progress,Cost
1/20/2025 8:00:00 AM,1/21/2025 9:00:00 AM,Rear brake pads,Before the winter,ServiceRecord,Normal,Backlog,$250.00
1/20/2025 8:00:00 AM,3/2/2025 9:00:00 AM,Tint the windows,,UpgradeRecord,Low,InProgress,$0.00`), [
    'from LubeLogger',
    'to-do | rear-pads | Rear brake pads / Before the winter / Cost: $250 / Priority: Normal',
    'to-do | Tint the windows / Priority: Low',
  ]);
  assert.deepEqual(read(`
Date,PartNumber,PartSupplier,PartQuantity,Description,Notes,Cost,Tags
3/1/2024,F-110,Parts Corner,2,Oil filter,One left,$12.98,`), [
    'from LubeLogger',
    'note 2024-03-01 | Oil filter, $12.98 / One left / Part #: F-110 / Part supplier: Parts Corner / Part quantity: 2',
    'open: days',
  ]);
});

test('Fuelio puts all of a car into one file, with its units in the headings', () => {
  // https://github.com/tigattack/lubelogger-fuelio-importer
  assert.deepEqual(read(`
"## Vehicle"
"Name","Description","DistUnit","FuelUnit","ConsumptionUnit","ImportCSVDateFormat","VIN","Insurance","Plate","Make","Model","Year","TankCount","Tank1Type","Tank2Type","Active"
"Torrent","Family car","1","1","2","yyyy-MM-dd","PRETENDCAR0001234","","ABC-1234","Pontiac","Torrent","2008","1","100","0","1"
"## Log"
"Data","Odo (mi)","Fuel (US gallons)","Full","Price (optional)","mpg (optional)","latitude (optional)","longitude (optional)","City (optional)","Notes (optional)","Missed","TankNumber","FuelType","VolumePrice","StationID (optional)","ExcludeDistance","UniqueId","TankCalc"
"2024-03-14 08:05","85702.0","14.912","1","51.58","21.8","33.61","-111.93","Sunny Gas","","1","1","100","3.459","0","0.0","2","0.0"
"2024-02-03 12:10","84690.0","6.5","0","20.79","0.0","33.61","-111.93","","Long line","0","1","100","3.199","12","0.0","1","0.0"
"## CostCategories"
"CostTypeID","Name","priority","color"
"1","Service","0","#ff0000"
"5","Parking","0","#ff0000"
"## Costs"
"CostTitle","Date","Odo (mi)","CostTypeID","Notes","Cost","flag","idR","read","RemindOdo","RemindDate","isTemplate","RepeatOdo","RepeatMonths","isIncome","UniqueId"
"Front brake pads","2024-03-02 09:30","85230","1","Rotors still good","189.50","0","0","0","0","2024-03-02","0","0","0","0","1"
"Airport","2024-05-18","0","5","","12.0","0","0","0","0","2024-05-18","0","0","0","0","2"
"Sold the old wheels","2024-09-09","0","1","","80.0","0","0","0","0","2024-09-09","0","0","0","1","3"
"Oil change","2025-03-01","0","1","","0.0","0","0","0","95000","2025-03-01","1","5000","0","0","4"
"## FavStations"
"NameBrand","Latitude","Longitude","StationID","Description","CountryCode"
"Sunny Gas","33.61","-111.93","12","Corner of Main","US"`), [
    'from Fuelio',
    '2008 Pontiac Torrent: fuel 2024-03-14 | 85702 mi | 14.912 gal | $51.58 | Sunny Gas / A fill-up before this one is missing.',
    '2008 Pontiac Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Long line',
    '2008 Pontiac Torrent: work 2024-03-02 | 85230 mi | front-pads | $189.50 | Rotors still good',
    '2008 Pontiac Torrent: note 2024-05-18 | Airport, Parking, $12',
    '2008 Pontiac Torrent: note 2024-09-09 | Sold the old wheels, $80 / Income',
    '2008 Pontiac Torrent: to-do | oil | due 95000 mi | Oil change / Date: 2025-03-01 / Repeat odo: 5000',
  ]);
});

test('Fuelio in kilometers has decimal commas and days as in Europe', () => {
  // https://github.com/marten-cz/FuelioImport
  assert.deepEqual(read(`
"## Vehicle"
"Name","Description","DistUnit","FuelUnit","ConsumptionUnit","ImportCSVDateFormat"
"Corsa","","0","0","0","dd.MM.yyyy"
"## Log"
"Data","Odo(km)","Fuel(litres)","Full","Price(optional)","l/100km(optional)","latitude(optional)","longitude(optional)","City(optional)","Notes(optional)","Missed"
"10.02.2025","92415,0","41,02","1","72,19","7,41","0,0","0,0","","","0"
"## Costs"
"CostTitle","Date","Odo","CostTypeID","Notes","Cost","flag","idR","read","RemindOdo","RemindDate"
"Oil change","05.01.2024","84350","1","","1.045,99","0","0","0","0",""`, EUROPE), [
    'from Fuelio',
    'Corsa: fuel 2025-02-10 | 92415 km | 41.02 L | €72.19',
    'Corsa: work 2024-01-05 | 84350 km | oil | €1,045.99',
  ]);
});

test('Drivvo writes a section for every kind of entry, and a line for every item of a visit', () => {
  // https://github.com/krisz1321/drivenest, DrivvoCsvParser.cs
  assert.deepEqual(read(`
"##Vehicle"
"Name","Model","Plate","Type","Year","Notes"
"Torrent","Pontiac Torrent","ABC-1234","Car","2008",""

"##Refuelling"
"Odometer (mi)","Date","Fuel","Price / gal","Total cost","Volume","Filled completely","Second fuel","Price / gal","Total cost","Volume","Filled completely","Third fuel","Price / gal","Total cost","Volume","Filled completely","Gas station","Notes"
"84207","2024-01-08 16:20:00","Regular","3.059","43.48","14.213","Yes","","","","","","","","","","","Sunny Gas",""
"84690","2024-02-03 12:10:00","Regular","3.199","20.79","6.500","No","","","","","","","","","","","","Long line"

"##Service"
"Odometer (mi)","Date","Cost","Type of service","Place","Notes"
"84350","2024-01-15 10:00:00","45.99","Oil change","Lube Stop",""
"84350","2024-01-15 10:00:00","12.00","Wiper blades","Lube Stop",""

"##Expense"
"Odometer (mi)","Date","Cost","Type of expense","Place","Reason","Notes"
"86500","2024-05-18 12:00:00","12.00","Parking","","","Airport"`), [
    'from Drivvo',
    '2008 Pontiac Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas, Regular',
    '2008 Pontiac Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Regular / Long line',
    '2008 Pontiac Torrent: work 2024-01-15 | 84350 mi | oil | $45.99 | at Lube Stop',
    '2008 Pontiac Torrent: work 2024-01-15 | 84350 mi | wipers | $12 | at Lube Stop',
    '2008 Pontiac Torrent: mileage 2024-05-18 | 86500 mi',
    '2008 Pontiac Torrent: note 2024-05-18 | Parking, $12 / Airport',
  ]);
});

test('the sheet that Drivvo gives people to fill in keeps its examples to itself', () => {
  // https://github.com/kerthmfy/glovesky, web/tests/core.test.mjs
  assert.deepEqual(read(`
Fields with the name in red are Required.,,,,,,,,,,,,,,
Fields with the name in black are Optional.,,,,,,,,,,,,,,
##Vehicles,,,,,,,,,,,,,,
Name,Brand,Model,Plate,FuelCapacity,Year,Notes,,,,,,,,
NameVehicle,Brand,Model of Vehicle,AAA-1234,50,2015,,,,,,,,,
Civic,Honda,Civic,ABC 1234,12,2019,,,,,,,,,
##Refuelling,,,,,,,,,,,,,,
Vehicle,Odometer,Date,TotalCost,Price,Amount,Fuel,FullTank,FreeCharging,GasStation,Latitude,Longitude,Reason,ForgetLast,Notes
NameVehicle,18940,2017-10-25 13:25:40,177.72,3.49,50.92,Name of Fuel,Yes or No,Yes or No (Electric only),Name Station,0.0,0.0,Trabalho,Yes or No,
Civic,84207,2024-01-08 16:20:00,43.48,3.059,14.213,Regular,Yes,No,Sunny Gas,0.0,0.0,,No,
##Service,,,,,,,,,,,,,,
Vehicle,Odometer,Date,TotalCost,ServiceName,Local,Latitude,Longitude,Notes,,,,,,
NameVehicle,18940,2017-10-25 13:25:40,177.72,Name,Local Service Name,0.0,0.0,,,,,,,
Civic,84350,2024-01-15 10:00:00,45.99,Oil change,Lube Stop,0.0,0.0,,,,,,,
##Route,,,,,,,,,,,,,,
Vehicle,InitialOdometer,StartDate,Origin,LatitudeOrigin,LongitudeOrigin,FinalOdometer,EndDate,Destination,LatitudeDestination,LongitudeDestination,ValueKm,Reason,Notes,
NameVehicle,18940,2017-10-25 13:25:40,Local Origin Name,0.0,0.0,18950,2017-10-25 13:35:40,Local Destination Name,0.0,0.0,0.0,Trabalho,,
Civic,93600,2025-04-20 08:00:00,Phoenix,0.0,0.0,93950,2025-04-21 13:00:00,Las Vegas,0.0,0.0,0.0,Vacation,,`), [
    'from Drivvo',
    '2019 Honda Civic: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas, Regular',
    '2019 Honda Civic: work 2024-01-15 | 84350 mi | oil | $45.99 | at Lube Stop',
    '2019 Honda Civic: mileage 2025-04-21 | 93950 mi',
    '2019 Honda Civic: note 2025-04-21 | Vacation / Start date: 2025-04-20 08:00:00 / Initial odometer: 93600 / Origin: Phoenix / Destination: Las Vegas',
  ]);
});

test('aCar has several cars in a file, and the units next to the numbers', () => {
  // https://gist.github.com/bskari/1bf6628543900a3f36b3744f8f28ea66
  assert.deepEqual(read(`
"Metadata"
"aCar Version","Date Format","Time Format"
"4.8.6","MM/dd/yyyy","hh:mm a"

"Vehicles"
"Name","Make","Model","Active","Year","License Plate","VIN","Insurance Policy","Body Style","Color"
"Torrent","Pontiac","Torrent","Yes","2008","ABC-1234","","","","White"
"Civic","Honda","Civic","Yes","2012","","","","",""

"Fill-Up Records"
"Vehicle","Date","Time","Odometer Reading","Distance Unit","Volume","Volume Unit","Price per Unit","Total Cost","Partial Fill-Up?","Previously Missed Fill-Ups?","Fuel Efficiency","Fuel Type","Fuel Brand","Notes"
"Torrent","01/08/2024","04:20 PM","84,207","mi","14.213","gal","$3.059","$43.48","No","No","21.4","Regular (87)","Sunny Gas",""
"Civic","02/03/2024","12:10 PM","135,501","km","24.6","L","$0.845","$20.79","Yes","Yes","","Regular (87)","",""

"Service Records"
"Vehicle","Date","Time","Odometer Reading","Distance Unit","Services","Total Cost","Service Center Name","Notes"
"Torrent","04/20/2025","09:00 AM","93,800","mi","Engine Oil, Oil Filter, Tire Rotation, Wiper Blades","$120.10","Hill Street Garage",""

"Expense Records"
"Vehicle","Date","Time","Odometer Reading","Distance Unit","Expenses","Total Cost","Expense Center Name","Notes"
"Torrent","05/18/2024","12:00 PM","86,500","mi","Parking","$12.00","","Airport"

"Trip Records"
"Vehicle","Trip Type","Start Date","Start Time","Start Odometer Reading","End Date","End Time","End Odometer Reading","Distance","Distance Unit","Purpose","Client","Notes"
"Torrent","Personal","07/02/2024","08:00 AM","87,720","07/06/2024","06:00 PM","88,010","290","mi","Grand Canyon","",""`), [
    'from aCar',
    '2008 Pontiac Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas, Regular (87)',
    '2012 Honda Civic: fuel 2024-02-03 | 84196 mi | 6.499 gal | partial | $20.79 | Regular (87) / A fill-up before this one is missing.',
    '2008 Pontiac Torrent: work 2025-04-20 | 93800 mi | oil, tire-rotation, wipers | $120.10 | at Hill Street Garage',
    '2008 Pontiac Torrent: mileage 2024-05-18 | 86500 mi',
    '2008 Pontiac Torrent: note 2024-05-18 | Parking, $12 / Airport',
    '2008 Pontiac Torrent: mileage 2024-07-06 | 88010 mi',
    '2008 Pontiac Torrent: note 2024-07-06 | Grand Canyon / Start Date: 07/02/2024 / Start Odometer Reading: 87,720 / Distance: 290 / Trip Type: Personal',
  ]);
});

test('Simply Auto has all kinds of records in one table, with a number for the kind and commas without quotes', () => {
  // https://simplyauto.app/importguide.php
  assert.deepEqual(read(`
Row ID,Vehicle ID,Odometer,Qty,Partial Tank,Missed Fill Up,Total Cost,Distance Travelled,Eff,Octane,Fuel Brand,Filling Station,Notes,Day,Month,Year,Receipt Path,Latitude,Longitude,Record Type,Record Desc
1,Pontiac Torrent,84207.0,14.213,0,0,43.48,305.0,21.4,87,Sunny Gas,,null,8,1,2024,null,0.0,0.0,0,Fuel Record
2,Pontiac Torrent,84690.0,6.5,1,0,20.79,0.0,0.0,87,,,"Half, long line",3,2,2024,null,0.0,0.0,0,Fuel Record
3,Pontiac Torrent,93900.0,0.0,0,0,88.0,0.0,0.0,0,null,Lube Stop,null,21,4,2025,null,0.0,0.0,1,Oil change, Tyre Rotation
4,Pontiac Torrent,86500.0,0.0,0,0,12.0,0.0,0.0,0,null,null,Airport,18,5,2024,null,0.0,0.0,2,Parking`), [
    'from Simply Auto',
    'Pontiac Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas, 87',
    'Pontiac Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | 87 / Half, long line',
    'Pontiac Torrent: work 2025-04-21 | 93900 mi | oil, tire-rotation | $88 | at Lube Stop',
    'Pontiac Torrent: mileage 2024-05-18 | 86500 mi',
    'Pontiac Torrent: note 2024-05-18 | Parking, $12 / Airport',
  ]);
  assert.deepEqual(read(`
Row ID,Vehicle ID,Departure Odo,Arrival Odo,Departure Loc,Arrival Loc,Departure Day,Departure Month,Departure Year,Departure Hour,Departure Min,Arrival Day, Arrival Month, Arrival Year, Arrival Hour, Arrival Min, Parking,Toll,Tax Ded,Notes,Departure Latitude,Departure Longitude,Arrival Latitiude,Arrival Longitude,Trip Type
1,Pontiac Torrent,88010.0,88310.5,Mesa,Tucson,29,1,2025,9,46,30,1,2025,12,45,0.0,4.5,0.0,,33.41,-111.83,0.0,0.0,Personal`), [
    'from Simply Auto',
    'Pontiac Torrent: mileage 2025-01-30 | 88311 mi',
    'Pontiac Torrent: note 2025-01-30 | Departure Loc: Mesa / Arrival Loc: Tucson / Toll: 4.5 / Trip Type: Personal',
    'open: units',
  ]);
  assert.equal(read(`
Row ID,Make,Model,Fuel Type,Year,Lic#,VIN,Insurance#,Notes,Picture Path,Vehicle ID,Other Specs
7,Pontiac,Torrent,Petrol,2008,ABC1234,,,,,Pontiac Torrent,`), null, 'its list of cars alone says nothing for a log');
});

test('Fuelly’s website gives the price of a gallon, but not what a fill-up cost', () => {
  // https://github.com/hargata/lubelog/issues/2
  assert.deepEqual(read(`
car_name, model, mpg, odometer, miles, gallons, price, city_percentage, fuelup_date, date_added, tags, notes, missed_fuelup, partial_fuelup, latitude, longitude, brand
Torrent, Pontiac Torrent, 21.4, 84207, 305.0, 14.213, 3.059, 50, 2024-01-08, 2024-01-08 16:20:12, , , 0, 0, , , Sunny Gas
Torrent, Pontiac Torrent, 21.4, 84690, 183.0, 6.500, 3.199, 50, 2024-02-03, 2024-02-04 09:00:00, , "Half, long line", 0, 1, , , `), [
    'from Fuelly',
    'Pontiac Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas',
    'Pontiac Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Half, long line',
  ]);
  assert.deepEqual(read(`
car_name, model, l/100km,  odometer, km, litres, price, city_percentage, fuelup_date, date_added, tags, notes, missed_fuelup, partial_fuelup, latitude, longitude, brand
Corsa,Opel Corsa,7.4,84207,555.0,41.07,1.659,50,2024-01-08,2024-01-08 16:20:12,,,1,0,,,`, EUROPE), [
    'from Fuelly',
    'Opel Corsa: fuel 2024-01-08 | 84207 km | 41.07 L | €68.14 | A fill-up before this one is missing.',
  ]);
});

test('Fuelly on the iPhone has fill-ups and services in one table', () => {
  // https://github.com/hargata/lubelog/issues/2
  assert.deepEqual(read(`
Type,MPG,Date,Time,Vehicle,Odometer,Filled Up,Cost/Gallon,Gallons,Total Cost,Octane,Gas Brand,Location,Tags,Payment Type,Tire Pressure,Notes,Services
Gas,21.4,1/8/24,4:20 PM,Torrent,"84,207",Full,$3.06 ,14.213,$43.48 ,Regular [Octane: 87],Sunny Gas,,,Debit,0,,
Gas,,2/3/24,12:10 PM,Torrent,"84,690",Partial,$3.20 ,6.5,$20.79 ,,,,,,0,Long line,
Service,,3/2/24,9:30 AM,Torrent,"85,230",,,,$189.50 ,,,Hill Street Garage,,,,Rotors still good,Front brake pads`), [
    'from Fuelly',
    'Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas, Regular [Octane: 87] / Payment Type: Debit',
    'Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Long line',
    'Torrent: work 2024-03-02 | 85230 mi | front-pads | $189.50 | at Hill Street Garage | Rotors still good',
  ]);
});

test('Road Trip has a table for every kind of record, and what a car was bought for', () => {
  // https://github.com/nugget/roadtrip-go
  assert.deepEqual(read(`
ROAD TRIP CSV ",."
Version,Language
1500,en

FUEL RECORDS
Odometer (mi),Trip Distance,Date,Fill Amount,Fill Units,Price per Unit,Total Price,Partial Fill,MPG,Note,Octane,Location,Payment,Conditions,Reset,Categories,Flags,Currency Code,Currency Rate,Latitude,Longitude,ID
84207,305,"2024-1-8 16:20",14.213,Gal,3.059,43.48,,21.4,,Regular,Sunny Gas,,,,,0,USD,1.0,,,1
84690,,"2024-2-3 12:10",6.5,Gal,3.199,20.79,Partial,,"Half, long line",,,,,,,0,USD,1.0,,,2

"MAINTENANCE RECORDS"
Description,Date,"Odometer (mi.)",Cost,Note,Location,Type,Subtype,Payment,Categories,"Reminder Interval","Reminder Distance",Flags,"Currency Code","Currency Rate",Latitude,Longitude,ID
"Oil change","2024-1-15 10:00",84350,45.99,,"Lube Stop",Service,Maintenance,,,,5000,0,USD,1.0,,,1

VEHICLE
Name,Odometer,Units,Notes,TankCapacity,"Tank Units","Home Currency",Flags
"2008 Pontiac Torrent",Miles,"MPG (US)",,20,Gal,USD,0

"TIRE LOG"
Name,"Start Date","Start Odometer (mi.)",Size,"Size Correction",Distance,Age,Note,Flags,ID,ParentID
"Default Tires",,,,,30780,"1 year 10 months",,0,1,0

VALUATIONS
Type,Date,Odometer,Price,Notes,Flags
Purchase,"2015-5-2",62000,9500,,0`), [
    'from Road Trip',
    '2008 Pontiac Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48 | Sunny Gas, Regular',
    '2008 Pontiac Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Half, long line',
    '2008 Pontiac Torrent: work 2024-01-15 | 84350 mi | oil | $45.99 | at Lube Stop | Reminder Distance: 5000',
    '2008 Pontiac Torrent: mileage 2015-05-02 | 62000 mi',
    '2008 Pontiac Torrent: note 2015-05-02 | Purchase, $9,500',
  ]);
});

test('Spritmonitor has commas for points and a number for how full the tank was', () => {
  // https://github.com/hargata/lubelog/issues/2
  assert.deepEqual(read(`
Date;Odometer;Trip;Quantity;Total price;Currency;Type;Tires;Roads;Driving style;Fuel;Note;Consumption;BC-Consumption;BC-Quantity;BC-Speed;Company;Country;Area;Location
08.01.2024;84207,00;550,00;42,64;61,18;"EUR";1;1;7;1;6;"";7,40;;;;"";"D";"";"Dorfstadt"
03.02.2024;84690,00;483,00;19,50;28,79;"EUR";2;1;7;1;6;"Half";;;;;"";"D";"";""`, EUROPE), [
    'from Spritmonitor',
    'fuel 2024-01-08 | 84207 km | 42.64 L | €61.18 | Dorfstadt / Country: D',
    'fuel 2024-02-03 | 84690 km | 19.5 L | partial | €28.79 | Half / Country: D',
  ]);
  assert.deepEqual(read(`
Date;Odometer;Cost type;Total price;Currency;Note
06.01.2024;12200,00;Maintenance;500,00;"EUR";"Brake pads front and rear"
25.01.2024;12900,00;Change oil;250,00;"EUR";""`, EUROPE), [
    'work 2024-01-06 | 12200 km | front-pads, rear-pads | €500',
    'work 2024-01-25 | 12900 km | oil | €250',
  ]);
});

test('Fuel Log names its units with numbers and starts each day with the day', () => {
  // https://github.com/marten-cz/FuelioImport, providers/fuellogprovider.class.php
  assert.deepEqual(read(`
"## vehicles"
"make","model","note","distance","volume","consumption"
"Pontiac","Torrent","","2","2","3"
"## fill-ups"
"make","model","date","mileage","fuel","price","partial","note"
"Pontiac","Torrent","8/1/2024","84207","14.213","3.059","0",""
"Pontiac","Torrent","3/2/2024","84690","6.5","3.199","1","Long line"
"## costs"
"make","model","title","date","mileage","costs","note","recurrence"
"Pontiac","Torrent","Oil change","5/1/2024","84100","45.99","","0"`), [
    'from Fuel Log',
    'Pontiac Torrent: fuel 2024-01-08 | 84207 mi | 14.213 gal | $43.48',
    'Pontiac Torrent: fuel 2024-02-03 | 84690 mi | 6.5 gal | partial | $20.79 | Long line',
    'Pontiac Torrent: work 2024-01-05 | 84100 mi | oil | $45.99',
  ]);
});

test('a logbook for the garage has a column for each part of the price', () => {
  // https://github.com/hyprlab/garage-logbook, garage/csv_export.py
  assert.deepEqual(read(`
Title,Type,Service Date,Odometer,Vendor,Cost,Notes,Labor,Shipping,Tax,Parts,Links
Oil change,maintenance,2024-01-15,84350,Lube Stop,45.99,,20.00,,,Filter F-110 x1,
Front brake pads,maintenance,2024-03-02,85230,Hill Street Garage,189.50,Rotors still good,,,,,`), [
    'work 2024-01-15 | 84350 mi | oil | $45.99 | at Lube Stop | parts: Filter F-110 x1 | Labor: 20.00',
    'work 2024-03-02 | 85230 mi | front-pads | $189.50 | at Hill Street Garage | Rotors still good',
    'open: units',
  ]);
});
