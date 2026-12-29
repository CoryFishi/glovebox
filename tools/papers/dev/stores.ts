import { cents, escaped, km, LETTER, liters, money, slip, sum, typed, usd, type PretendPaper } from '../kit.ts';

const jug = 27.99;
const filter = 9.49;
const special = -7.49;
const wash = cents(2 * 4.29);
const oilTax = cents(sum(jug, filter, special, wash) * 0.081);
const oilTotal = sum(jug, filter, special, wash, oilTax);

const oilAndFilter: PretendPaper = {
  name: 'parts-oil-torrent', size: [3.15],
  css: `.page { padding: 0.25in 0.15in 0.35in; font: 700 8.7pt/11.2pt 'Courier New', monospace; } pre { white-space: pre; } .logo { font: italic 900 17pt/19pt 'Arial Black', Arial; text-align: center; } .big { font: 700 13pt/17pt 'Courier New'; display: flex; justify-content: space-between; }`,
  pages: [`<div class="logo">GEARHEAD<br>AUTO SUPPLY</div><pre>${slip(39, [
    '^#0212  1417 S SIDEWINDER AVE', '^COYOTE WELLS AZ 85998', '^520-555-0184', '', typed(['12/27/2025', 0], ['11:08 AM', 14], ['TKT 0212-77413', 25]), typed(['SOLD BY ANA', 0], ['REG 1', 34]), '-'.repeat(39),
    'MOB 120432  MOBIL 1 HM 5W30 5QT', typed(['   1 EA', 0], [jug, 38]), 'ACD PF47    OIL FILTER', typed(['   1 EA', 0], [filter, 38]), typed(['   DEAL: 5QT + FILTER', 0], [special, 38]),
    'GAS WSH-1   WASHER FLUID -20F GAL', typed(['   2 EA @ 4.29', 0], [wash, 38]), '-'.repeat(39), typed(['SUBTOTAL', 20], [sum(jug, filter, special, wash), 38]), typed(['TAX AZ 8.10%', 20], [oilTax, 38]),
  ])}</pre><div class="big"><span>TOTAL</span><span>$${money(oilTotal)}</span></div><pre>${slip(39, [
    typed(['MASTERCARD ....5120', 0], [oilTotal, 38]), 'APPROVED 881204   CHIP', '', 'CUST: 480-555-0163  SPEED PERKS 214 PTS', 'VEH: 08 PONT TORRENT V6-3.4', '', '^DO NOT POUR USED OIL DOWN THE DRAIN', '^WE RECYCLE IT FREE, UP TO 5 GAL A DAY', '', '^CHECK YOUR OIL EVERY OTHER FILL-UP',
    '^RETURNS: 45 DAYS, NOT USED, IN BOX', '^THANK YOU',
  ]).replaceAll('&', '&amp;')}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'parts', on: '2025-12-27', shop: 'Gearhead Auto Supply', cost: usd(oilTotal), jobs: [], others: [], meant: ['oil', 'washer-fluid'], notDone: ['oil', 'washer-fluid'],
      parts: ['Mobil 1 High Mileage 5W-30, 5 qt', 'Oil filter ACDelco PF47', 'Washer fluid, 2 gal'], car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '0212-77413',
    }],
  },
  sheet: { print: 'thermal', roll: true },
  shots: { bad: { on: 'concrete' } },
};

const strut = 87.79;
const mount = 31.44;
const pads = 38.79;
const onlineSum = sum(2 * strut, 2 * mount, pads);
const onlineTax = cents(onlineSum * 0.056);
const onlineTotal = sum(onlineSum, 24.95, onlineTax, -12.41);

const online: PretendPaper = {
  name: 'parts-online-struts-torrent', size: LETTER, shots: { bad: { sharper: 1.4 } },
  css: `
.page { padding: 0.45in 0.5in; font: 9pt/12pt 'Verdana', 'DejaVu Sans', sans-serif; font-size: 8.4pt; } h1 { font: 700 15pt/20pt 'Trebuchet MS'; color: #163a63; } .bar { background: #163a63; color: #fff; padding: 4px 8px; font-weight: 700; margin-top: 12px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; } .two div { border: 1px solid #9fb2c8; padding: 6px 8px; } td, th { border: 1px solid #c6d1de; padding: 4px 6px; vertical-align: top; } th { background: #e8eef5; } .sum { width: 3.1in; margin: 8px 0 0 auto; } .sum td { border: 0; padding: 2px 6px; }
.foot { position: absolute; left: 0.5in; right: 0.5in; bottom: 0.3in; font-size: 7pt; display: flex; justify-content: space-between; }`,
  pages: [`
<h1>PartsHarbor</h1>Thank you for your order! We send another e-mail as soon as it leaves the warehouse.
<div class="two"><div><b>Order #40417723</b><br>Placed: Monday, December 1, 2025, 9:51 PM<br>Paid with: Visa ending in 4408<br>Status: In process</div><div><b>Ship to</b><br>Dana Whitlock, 218 N Palo Brea Ln, Ocotillo Flats, AZ 85999<br>Ground, arrives December 5 to December 9</div></div>
<div class="bar">2008 PONTIAC TORRENT 3.4L V6 AWD</div>
<table><tr><th>Part</th><th>What</th><th class="right">Each</th><th class="right">Qty</th><th class="right">Total</th></tr>
<tr><td>KYB 335610</td><td><b>Strut, rear, Excel-G</b><br>For models without sport suspension. Limited lifetime warranty. Replace in pairs.</td><td class="right">$${money(strut)}</td><td class="right">2</td><td class="right">$${money(2 * strut)}</td></tr>
<tr><td>SM5479</td><td><b>Strut mount, rear, with bearing</b><br>12 months or 12,000 miles</td><td class="right">$${money(mount)}</td><td class="right">2</td><td class="right">$${money(2 * mount)}</td></tr>
<tr><td>ATK 1160C</td><td><b>Brake pads, front, ceramic, with hardware</b><br>Break them in: 30 easy stops from 30 mph</td><td class="right">$${money(pads)}</td><td class="right">1</td><td class="right">$${money(pads)}</td></tr></table>
<table class="sum"><tr><td>Parts</td><td class="right">$${money(onlineSum)}</td></tr><tr><td>5% code FALL5</td><td class="right">-$12.41</td></tr><tr><td>Shipping</td><td class="right">$24.95</td></tr><tr><td>Tax</td><td class="right">$${money(onlineTax)}</td></tr><tr><td><b>Order total</b></td><td class="right"><b>$${money(onlineTotal)}</b></td></tr></table>
<p style="margin-top: 18px"><b>People who bought this also bought:</b> sway bar links ($18.79), alignment camber bolts ($11.20), brake fluid DOT 3 ($6.49), 4 tires 235/65R17 from $118.79 each.</p>
<p style="margin-top: 12px">You can return parts that were not installed within 30 days. A wheel alignment is needed after you replace struts. Questions? help@partsharbor.example, 1-800-555-0136</p>
<div class="foot"><span>https://www.partsharbor.example/order/40417723?print=1</span><span>12/1/25, 9:52 PM</span></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'parts', on: '2025-12-01', shop: 'PartsHarbor', cost: usd(onlineTotal), jobs: [], others: [], meant: ['front-pads'], notDone: ['front-pads', 'alignment', 'new-tires', 'brake-fluid'],
      parts: ['Rear struts KYB 335610, 2', 'Rear strut mounts SM5479, 2', 'Front brake pads, ceramic, ATK 1160C'], car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '40417723',
    }],
  },
  sheet: { print: 'ink', folds: 'none' },
};

const bladeLeft = 26.99;
const bladeRight = 22.99;
const bladeTax = cents(sum(bladeLeft, bladeRight, -5) * 0.0835);
const bladeTotal = sum(bladeLeft, bladeRight, -5, bladeTax);
const wipersFitted: PretendPaper = {
  name: 'parts-wipers-fitted-civic', size: [3.15],
  css: `.page { padding: 0.2in 0.14in 0.3in; font: 9pt/11.6pt 'Arial Narrow', 'Liberation Sans Narrow', Arial; } .logo { background: #000; color: #fff; font: 900 18pt/24pt Arial; text-align: center; margin-bottom: 5px; } .c { text-align: center; } .r { display: flex; justify-content: space-between; } hr { border: 0; border-top: 1px solid #000; margin: 5px 0; } .big { font: 700 14pt/19pt Arial; }`,
  pages: [`
<div class="logo">PARTS BARN</div><div class="c">Store 4483, 77 W Palo Verde Rd<br>Ocotillo Flats, AZ 85999 &nbsp; 480-555-0117</div><hr>
<div class="r"><span>Nov 21, 2026 &nbsp;5:37 PM</span><span>Trans 4483-3-20911</span></div><div>Associate: Rafael &nbsp; Member: 1163 D. Whitlock</div><hr>
<b>Vehicle: 2026 HONDA CIVIC HYBRID SEDAN</b>
<div class="r"><span>Bosch ICON 26A &nbsp;driver side</span><span>${money(bladeLeft)}</span></div><div class="r"><span>Bosch ICON 18B &nbsp;passenger side</span><span>${money(bladeRight)}</span></div><div class="r"><span>Pair and save</span><span>-5.00</span></div><div class="r"><span>Wiper installation</span><span>FREE</span></div><div>&nbsp; &nbsp;INSTALLED IN LOT BY RAFAEL</div><hr>
<div class="r"><span>Subtotal</span><span>${money(sum(bladeLeft, bladeRight, -5))}</span></div><div class="r"><span>Tax 8.35%</span><span>${money(bladeTax)}</span></div><div class="r big"><span>Total</span><span>$${money(bladeTotal)}</span></div><div class="r"><span>Apple Pay ••8810</span><span>${money(bladeTotal)}</span></div><hr>
<div class="c">Change your wipers every 6 to 12 months.<br>We also test batteries and read codes for free.<br><br>Tell us how we did: partsbarn.example/say<br>Code 4483-2026-1121-20911</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-11-21', shop: 'Parts Barn', cost: usd(bladeTotal), jobs: ['wipers'], others: [], notDone: ['battery-check'], parts: ['Bosch ICON 26A', 'Bosch ICON 18B'], car: { year: '2026', make: 'Honda', model: 'Civic Hybrid' }, number: '4483-3-20911',
    }],
  },
  sheet: { print: 'thermal', roll: true, paper: '#f8f8f6' },
};

const pumped = 14.206;
const pumpPrice = 3.199;
const pumpTotal = cents(pumped * pumpPrice);
const fleetPump: PretendPaper = {
  name: 'fuel-odometer-torrent', size: [2.28],
  css: `.page { padding: 0.18in 0.1in 0.28in; font: 700 9pt/11pt 'Consolas', monospace; } pre { white-space: pre; }`,
  pages: [`<pre>${slip(29, [
    '^MIRAGE TRUCK STOP', '^I-99 EXIT 212', '^COYOTE WELLS, AZ 85998', '', typed(['2026-02-28', 0], ['07:12', 24]), 'RECEIPT 0004471', 'CARD    CARDINAL FLEET', '        *******0417', 'DRIVER  0163', 'ODOMETER  150990', '',
    typed(['PUMP 11', 0], ['SELF', 25]), 'PRODUCT  UNLEADED 87', typed(['GALLONS', 0], [pumped.toFixed(3), 23]), typed(['$/GAL', 0], [pumpPrice.toFixed(3), 24]), typed(['FUEL SALE', 0], [`$${money(pumpTotal)}`, 23]), '', typed(['TOTAL USD', 0], [`$${money(pumpTotal)}`, 23]), '', '^APPROVED 118842', '^CUSTOMER COPY', '^DRIVE SAFE', '^SHOWER 4 IS FREE',
  ])}</pre>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'fuel', on: '2026-02-28', odometer: km(150990), shop: 'Mirage Truck Stop', cost: usd(pumpTotal), jobs: [], others: [], liters: liters(pumped), number: '0004471' }] },
  sheet: { print: 'thermal', roll: true },
  shots: { usual: { on: 'seat' } },
};

const inside = 42.5;
const coffee = 2.29;
const jerky = 7.99;
const snackTax = 0.79;
const withSnacks: PretendPaper = {
  name: 'fuel-snacks', size: [3.15],
  css: `.page { padding: 0.22in 0.18in 0.35in; font: 8.8pt/11.4pt 'Lucida Console', monospace; font-size: 7.9pt; } pre { white-space: pre; } .c { font: 700 14pt/18pt 'Trebuchet MS'; text-align: center; }`,
  pages: [`<div class="c">COSTLESS GAS + MART</div><pre>${slip(40, [
    '^2 E Frontage Rd, Dry Creek, NV 89599', '^775-555-0158', '', typed(['6/14/2026', 0], ['1:22:47 PM', 30]), typed(['Register: 1', 0], ['Trans #: 330178', 25]), typed(['Op ID: 7', 0], ['Your cashier: LENA', 22]), '',
    typed(['UNLEADED CR #4', 0], ['12.881G', 24], [inside, 39]), '   @ 3.299/ G', typed(['COFFEE LG 20 OZ', 0], [coffee, 39]), typed(['BEEF JERKY PEPPER T', 0], [jerky, 39]), '', typed(['Subtotal', 22], [sum(inside, coffee, jerky), 39]), typed(['Tax', 22], [snackTax, 39]), typed(['TOTAL', 22], [sum(inside, coffee, jerky, snackTax), 39]), typed(['CASH', 22], [60, 39]), typed(['Change', 22], [sum(60, -inside, -coffee, -jerky, -snackTax), 39]), '',
    '^Wash the bugs off! Car wash $8,', '^code good for 30 days', '^Thanks, come again',
  ])}</pre>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'fuel', on: '2026-06-14', shop: 'Costless Gas + Mart', cost: usd(inside), jobs: [], others: [], liters: liters(12.881), number: '330178' }] },
  sheet: { print: 'thermal', roll: true, paper: '#f5f3ec' },
};

const bigOil = 21.97;
const bigFilter = 5.47;
const bigFluid = 3.84;
const bigTowels = 12.98;
const bigSum = sum(bigOil, bigFilter, bigFluid, bigTowels);
const bigTax = cents(bigSum * 0.0675);
const bigStore: PretendPaper = {
  name: 'big-store-oil', size: [3.15],
  css: `.page { padding: 0.2in 0.16in 0.35in; font: 700 9pt/10.8pt 'Consolas', 'Liberation Mono', monospace; } pre { white-space: pre; } .logo { font: 700 22pt/26pt Arial; text-align: center; }`,
  pages: [`<div class="logo">SaveMore</div><pre>${slip(41, [
    '^Spend less. Go further.', '^785-555-0140 Mgr. LOUISE', '^300 COMMERCE LOOP', '^PRAIRIE JUNCTION KS 66999', 'ST# 04418 OP# 009044 TE# 44 TR# 02217',
    typed(['TP HM 5W30 5Q', 0], ['007555540118', 15], ['21.97 X', 32]), typed(['OIL FLTR S6607', 0], ['007555540733', 15], ['5.47 X', 33]), typed(['WASH FLUID -20', 0], ['007555541410', 15], ['3.84 X', 33]), typed(['SHOP TOWEL 6PK', 0], ['007555532019', 15], ['12.98 X', 32]),
    typed(['SUBTOTAL', 20], [bigSum, 38]), typed(['TAX 1   6.750 %', 13], [bigTax, 38]), typed(['TOTAL', 23], [sum(bigSum, bigTax), 38]), typed(['DEBIT TEND', 18], [sum(bigSum, bigTax), 38]), typed(['CHANGE DUE', 18], [0, 38]), '', 'EFT DEBIT      PAY FROM PRIMARY', 'ACCOUNT #      **** **** **** 3391 F', 'REF # 618200447193', '08/02/26        18:20:44', '', '^# ITEMS SOLD 4', '^TC# 5551 2044 7193 6180 0417', '^08/02/26        18:20:51', '^***CUSTOMER COPY***',
  ])}</pre>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'parts', on: '2026-08-02', shop: 'SaveMore', cost: usd(sum(bigSum, bigTax)), jobs: [], others: [], meant: ['oil', 'washer-fluid'], notDone: ['oil', 'washer-fluid'], parts: ['High mileage 5W-30, 5 qt', 'Oil filter S6607', 'Washer fluid -20', 'Shop towels'] }],
  },
  sheet: { print: 'thermal', roll: true },
};

const counterParts: [string, string, number, number][] = [['08798-9163', 'OIL 0W-20 SYN BLEND QT', 5, 7.65], ['15400-RTA-004', 'FILTER, OIL', 1, 9.87], ['94109-14000', 'WASHER, DRAIN 14MM', 1, 0.68], ['80292-SDA-407', 'ELEMENT, CABIN AIR', 1, 33.12]];
const counterSum = sum(...counterParts.map(([, , count, each]) => count * each));
const counterTax = cents(counterSum * 0.081);
const counter: PretendPaper = {
  name: 'parts-counter-civic', size: [8.5, 7],
  css: `.page { padding: 0.35in 0.45in; font: 12pt/12pt 'Lucida Console', monospace; letter-spacing: -0.85pt; } pre { white-space: pre; } .form { position: absolute; font: 7pt/9pt Arial; letter-spacing: 0; color: #2f5d50; } .box { position: absolute; left: 0.4in; right: 0.4in; top: 1.77in; bottom: 1.5in; border: 1px solid #2f5d50; }`,
  pages: [`<div class="box"></div><div class="form" style="top: 0.3in; right: 0.45in; text-align: right">NO RETURN ON ELECTRICAL OR SPECIAL ORDER PARTS<br>ALL RETURNS WITHIN 30 DAYS WITH THIS INVOICE<br>20% RESTOCKING CHARGE</div><pre>${[
    '   OCOTILLO FLATS HONDA PARTS', '   4100 W QUAIL HOLLOW RD', '   OCOTILLO FLATS AZ 85999', '   PARTS DIRECT 480-555-0151', '',
    typed(['SOLD TO: DANA WHITLOCK', 1], ['INVOICE  P418820', 45]), typed(['         218 N PALO BREA LN', 1], ['DATE     10/03/26', 45]), typed(['PHONE:   480-555-0163', 1], ['CTR/SLSM 04 GIL', 45]), '',
    typed(['QTY  PART NUMBER      DESCRIPTION', 1], ['BIN', 40], ['PRICE', 50], ['AMOUNT', 62]), '',
    ...counterParts.map(([number, words, count, each], index) => typed([String(count), 2], [number, 6], [words, 23], [['A114', 'B020', 'B021', 'C307'][index] ?? '', 47], [each, 58], [count * each, 69])), '', typed(['VIN 1294   2026 CIVIC HYBRID', 6]), '', '', '', '', '',
    typed(['CASH SALE - VISA 4408', 1], ['PARTS', 48], [counterSum, 69]), typed(['', 1], ['FREIGHT', 48], [0, 69]), typed(['X______________________', 1], ['TAX', 48], [counterTax, 69]), typed(['  RECEIVED BY', 1], ['TOTAL', 48], [sum(counterSum, counterTax), 69]),
  ].map(escaped).join('\n')}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'parts', on: '2026-10-03', shop: 'Ocotillo Flats Honda', cost: usd(sum(counterSum, counterTax)), jobs: [], others: [], meant: ['oil', 'cabin-filter'], notDone: ['oil', 'cabin-filter'],
      parts: ['Oil 0W-20 synthetic blend, 5 qt', 'Oil filter 15400-RTA-004', 'Drain washer 94109-14000', 'Cabin air filter 80292-SDA-407'], vinEnd: '1294', car: { year: '2026', make: 'Honda', model: 'Civic Hybrid' }, number: 'P418820',
    }],
  },
  sheet: { print: 'dots', passes: 2, folds: 'half', paper: '#fdfcf6' },
};

export const papers = [oilAndFilter, online, wipersFitted, fleetPump, withSnacks, bigStore, counter];
