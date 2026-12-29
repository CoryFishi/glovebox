import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read, type Given } from './visit-text.ts';

const REST = `
Oil change                 49.99
Total                      49.99`;

/** The name on a paper with these lines above its work and these below it. */
const shopOf = (top: string, { below = '', ...given }: Given & { below?: string } = {}) => read(`${top}${REST}\n${below}`, given).shop;

test('a slogan, an address, the customer and the word INVOICE are no shop', () => {
  assert.equal(shopOf('RUIZ LLANTAS\nWe keep Tucson rolling since 1981\n1140 E Canal St, Tucson, AZ 85701   (520) 555-0133\nINVOICE 5001          04/02/2026\nCustomer: Dana Example'), 'Ruiz Llantas');
  assert.equal(shopOf('INVOICE\nCactus Wren Garage\n88 W Dust Rd, Benson, AZ 85602\n04/02/2026\nBill to: Example Motors Fleet'), 'Cactus Wren Garage');
  assert.equal(shopOf('Dear Honda owner,\nthank you for coming in.\nCHOLLA HONDA\n14 Mesa Rd, Benson, AZ 85602\n04/02/2026'), 'Cholla Honda');
});

test('a plate above the make of the car is no name of a shop', () => {
  assert.equal(shopOf('Reg No     YK18 ZZA\nMake       Volkswagen\nModel      Golf'), undefined);
});

test('some shops say who they are at the end or in a sentence', () => {
  assert.equal(shopOf('SERVICE RECEIPT 5003       04/02/2026', { below: 'Thank you for choosing Quail Run Auto Care!' }), 'Quail Run Auto Care');
  assert.equal(shopOf('Receipt from Wrench at Home\n04/02/2026'), 'Wrench at Home');
  assert.equal(shopOf('WRENCH AT HOME\nReceipt from Wrench at Home       04/02/2026'), 'Wrench at Home');
  assert.equal(shopOf('PENNSYLVANIA VEHICLE INSPECTION\nPA Official Inspection Station: Keystone Lane Auto\n04/02/2026'), 'Keystone Lane Auto');
});

test('what a shop does and how to pay it stands beside its name', () => {
  assert.equal(shopOf('Desert Dent Doctor\nMobile service\nPhone (520) 555-0177\n04/02/2026'), 'Desert Dent Doctor');
  assert.equal(shopOf('Cedar Creek Auto            DUE On Receipt\n12 Mill Rd, Benson, AZ 85602\n04/02/2026'), 'Cedar Creek Auto');
  assert.equal(shopOf('COPPER BASIN DIESEL\n19 Smelter Rd, Globe, AZ 85501\n2019 Ram 2500      6.7L L6 Diesel\n04/02/2026'), 'Copper Basin Diesel');
  assert.equal(shopOf('Harbour Garage\n4 Quay St, Plymouth PL1 3DX\n04/02/2026'), 'Harbour Garage');
});

test('a kind of gas, a way to pay and the number of the station are no part of its name', () => {
  const station = (top: string) => read(`${top}\n12 Mesa Rd, Benson, AZ 85602\nDATE 03/14/2026\nPUMP 4\nGALLONS 12.500\nPRICE/GAL 3.200\nFUEL SALE $40.00`).shop;
  assert.equal(station('SHELL V-POWER'), 'Shell');
  assert.equal(station('ESSO EXPRESS PAY'), 'Esso');
  assert.equal(station('ARCO 9001'), 'Arco');
});

test('notes about the work are no name of a shop', () => {
  assert.equal(shopOf('INSPECTION NOTES\n- Brake lights\nrear brakes were at 5 mm\n04/02/2026'), undefined);
  assert.equal(shopOf('B 5000 MILE CHECK. OIL AND FILTER CHANGED, TIRES ROTATED\n04/02/2026', { below: 'THANK YOU FOR BRINGING YOUR TRUCK TO RIDGELINE BUICK GMC' }), 'Ridgeline Buick GMC');
});

test('a make beside the name of its dealer is no second name, and alone it is none', () => {
  assert.equal(shopOf('RIDGELINE HONDA\nHONDA\n14 Mesa Rd, Benson, AZ 85602\n04/02/2026'), 'Ridgeline Honda');
  assert.equal(shopOf('HONDA\n04/02/2026'), undefined);
});

test('the permit of a repair shop is no second name', () => {
  assert.equal(shopOf('PINE HOLLOW GARAGE\n14 Mill Rd, Benson, AZ 85602\nReg. Repair Shop # 7100255\n04/02/2026'), 'Pine Hollow Garage');
});

test('a form can have a field for the name', () => {
  assert.equal(shopOf('BUSINESS NAME                 PHONE\nCactus Wren Garage            520-555-0133\n04/02/2026'), 'Cactus Wren Garage');
});

test('who pays for the work is not who did it', () => {
  assert.equal(shopOf('Blue Mesa Collision\n40 Shop Rd, Benson, AZ 85602\nInsurance: Cholla Mutual Insurance\n04/02/2026'), 'Blue Mesa Collision');
});

test('a name is found although the dot between it and its address got lost', () => {
  assert.equal(shopOf('Dana Whitlock\nOcotillo Flats Honda Service 4100 W Quail Hollow Rd 480-555-0150\n04/02/2026'), 'Ocotillo Flats Honda Service');
  assert.equal(shopOf('RUIZ LLANTAS 1140 E CANAL ST\n04/02/2026'), 'Ruiz Llantas');
});

test('a name can take two lines', () => {
  assert.equal(shopOf('NORTHSIDE\nIMPORT CARE\n701 N 9th Ave, Tucson, AZ 85705\n04/02/2026'), 'Northside Import Care');
  assert.equal(shopOf('Ocotillo Flats\nHONDA\n701 N 9th Ave, Tucson, AZ 85705\n04/02/2026'), 'Ocotillo Flats Honda');
});

test('which of its stores it was says nothing', () => {
  assert.equal(shopOf('PARTS BARN #4483\n04/02/2026'), 'Parts Barn');
  assert.equal(shopOf('PARTS BARN\nSTORE 4483\n04/02/2026'), 'Parts Barn');
});

test('the trade alone is no name to be sure of', () => {
  assert.equal(shopOf('AUTO SERVICE\n04/02/2026'), 'Auto Service?');
  assert.equal(shopOf('MOBILE MECHANIC\n04/02/2026'), 'Mobile Mechanic?');
  assert.equal(shopOf('SERVICE\n04/02/2026'), undefined);
});

test('a shop the owner has been to is known again although letters are wrong', () => {
  const shops = ['Lopez & Daughter Auto Repair', 'Dusty’s 10-Minute Lube'];
  assert.equal(shopOf('L0PEZ & DAUGHTFR AUT0 REPAIR\n04/02/2026', { photo: 0.3, shops }), 'Lopez & Daughter Auto Repair');
  assert.equal(shopOf('DUSTYS 10 MlNUTE LU8E\n04/02/2026', { photo: 0.3, shops }), 'Dusty’s 10-Minute Lube');
  assert.equal(shopOf('LOPEZ TIRE\n04/02/2026', { shops }), 'Lopez Tire', 'another one with a similar name');
});

test('a name that was hard to read isn’t sure', () => {
  assert.equal(shopOf('CEDAR CREEK AUT0\n12 Mill Rd, Benson, AZ 85602\n04/02/2026', { photo: 0.4 })?.endsWith('?'), true);
});

test('a name that lost a letter or got a gap on a photo isn’t sure', () => {
  const onPhoto = (name: string) => shopOf(`${name}\n12 Mill Rd, Benson, AZ 85602\n04/02/2026`, { photo: 0.97 });
  assert.equal(onPhoto('SPEEDWELL OIL CANGE'), 'Speedwell Oil Cange?');
  assert.equal(onPhoto('MIDWAY MUFFLER & B RAKE'), 'Midway Muffler & B Rake?');
  assert.equal(onPhoto('NORTHGATE AUTO CLIN-IC'), 'Northgate Auto Clin-Ic?');
  assert.equal(onPhoto('ROCKBOTTOM AUTO- AL THE PARTS'), 'Rockbottom Auto- Al the Parts?');
  for (const name of ['Earl’s Garage', 'Miller & Sons Tire', 'Cooper Auto Repair', 'Fuller Brothers Automotive', 'Cartwright Collision']) assert.equal(onPhoto(name), name);
  for (const name of ['N ew & Used Tires', 'valm.rt Auto', 'lea rlite Glass', 'elgadoMobile Repair', 'Speedwell Oil Ohange', 'Tallgrass F Ord Service']) assert.equal(onPhoto(name)?.endsWith('?'), true, name);
  assert.equal(shopOf('SPEEDWELL OIL CANGE\n12 Mill Rd, Benson, AZ 85602\n04/02/2026'), 'Speedwell Oil Cange', 'in a file its owner wrote it like this');
});

test('a shop can be called by a word that everybody uses', () => {
  for (const name of ['Mission Tire & Auto', 'River City Tire & Auto', 'Wrench on Wheels', 'Summit Auto Care', 'Patriot Brake & Muffler']) assert.equal(shopOf(`${name}\n12 Mill Rd, Benson, AZ 85602\n04/02/2026`), name);
});

test('names keep the letters their owners gave them', () => {
  assert.equal(shopOf('BIG BUCK OIL & LUBE\n04/02/2026'), 'Big Buck Oil & Lube');
  assert.equal(shopOf('McAllister’s Auto Repair\n04/02/2026'), 'McAllister’s Auto Repair');
  assert.equal(shopOf('NAPA AUTO PARTS\n04/02/2026'), 'NAPA Auto Parts');
});
