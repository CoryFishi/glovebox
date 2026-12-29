// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, km, LETTER, money, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const CIVIC_VIN = vin('2HGFE4F8', 'H301294');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };
const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

// A Honda dealer whose computer writes blocks instead of columns.
const oil = cents(4.2 * 8.1);
const b1Parts = sum(9.87, 0.68, oil);
const inserts = cents(2 * 8.15);
const b1Supplies = cents(118.95 * 0.06);
const b1Tax = cents(sum(b1Parts, inserts, b1Supplies) * 0.081);
const b1Total = sum(118.95, b1Parts, inserts, b1Supplies, b1Tax, -15);

const b1: PretendPaper = {
  name: 'dealer-blocks-civic', size: LETTER, shots: { bad: { sharper: 2 } },
  css: `.page { padding: 0; font: 8.8pt/12pt 'Bahnschrift', 'Arial Narrow', Arial; } .head { background: #1d2430; color: #fff; padding: 0.24in 0.45in; display: flex; justify-content: space-between; align-items: center; } .head b { font-size: 18pt; line-height: 22pt; letter-spacing: 1.5px; } .in { padding: 0.2in 0.45in; } .three { display: grid; grid-template-columns: 1.1fr 1.2fr 1.2fr; gap: 14px; } h4 { font: 600 7.4pt/11pt 'Bahnschrift'; color: #b3272d; text-transform: uppercase; letter-spacing: 1px; }
.job { border: 1px solid #c9ced6; margin-top: 10px; } .job .t { background: #eef0f3; padding: 4px 10px; display: flex; justify-content: space-between; font-weight: 700; } .job .c { padding: 5px 10px 7px; display: grid; grid-template-columns: 4.7in 1fr; gap: 16px; } .job td { padding: 0.5px 0; font-size: 8.2pt; } .k { color: #5b6472; }
.sum { width: 2.9in; margin: 12px 0 0 auto; } .sum td { padding: 2px 6px; } .sum .b td { background: #1d2430; color: #fff; font-size: 11.5pt; line-height: 17pt; } .no { border-left: 4px solid #d99a00; padding: 4px 10px; margin-top: 12px; }`,
  pages: [`
<div class="head"><b>JAVELINA HONDA</b><div class="right">Service invoice<br>JH-204471 &nbsp; Page 1 / 1</div></div>
<div class="in"><div class="three"><div><h4>Guest</h4>Dana Whitlock<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999<br>Mobile (480) 555-0163</div><div><h4>Vehicle</h4>2026 Honda Civic Sport Hybrid, gray<br>VIN ${CIVIC_VIN}<br>Plate 7KZ4T1 &nbsp; Sold 01/17/26<br>Odometer 11,702 in / 11,706 out</div><div><h4>Visit</h4>Arrived 12/21/26 7:34 AM<br>Promised 12/21/26 10:00 AM<br>Invoiced 12/21/26 9:51 AM<br>Advisor Imani Boyd, ext. 5518</div></div>
<div class="job"><div class="t"><span>1 &nbsp; MAINTENANCE MINDER B, 1</span><span>Customer pay &nbsp; ${money(sum(118.95, b1Parts))}</span></div><div class="c"><div><span class="k">You said:</span> Wrench on the dash, display shows B 1.<br><span class="k">We did:</span> Perform synthetic oil service with new filter and drain washer. Move tires front to rear, set to 35/33. Measure brakes, 8 mm front, 7 mm rear. Look at boots, steering, exhaust, hoses and all fluid levels, OK. Reset the reminder.<br><span class="k">Tech:</span> 3340 T. Yazzie</div><table><tr><td>Labor 1.1 h</td><td class="right">118.95</td></tr><tr><td>15400-RTA-004 filter</td><td class="right">9.87</td></tr><tr><td>94109-14000 washer</td><td class="right">0.68</td></tr><tr><td>0W-20 bulk, 4.2 qt @ 8.10</td><td class="right">${money(oil)}</td></tr></table></div></div>
<div class="job"><div class="t"><span>2 &nbsp; WIPERS STREAK</span><span>Customer pay &nbsp; ${money(inserts)}</span></div><div class="c"><div><span class="k">We did:</span> Fit new rubber inserts on both sides, clean glass. No charge for labor.</div><table><tr><td>76622-T20 insert, 2 @ 8.15</td><td class="right">${money(inserts)}</td></tr></table></div></div>
<div class="job"><div class="t"><span>3 &nbsp; RECALL SEARCH</span><span>Internal &nbsp; 0.00</span></div><div class="c"><div>Nothing open for this VIN on 12/21/26.</div><div></div></div></div>
<div class="no"><b>Not today, thanks</b><br>Cabin air filter is dirty, $58.20 installed. &nbsp; Alignment check, $49.95.<br>Next visit when the display shows 15 %, or by 06/21/2027.</div>
<table class="sum"><tr><td>Labor</td><td class="right">118.95</td></tr><tr><td>Parts and oil</td><td class="right">${money(sum(b1Parts, inserts))}</td></tr><tr><td>Shop supplies 6 %</td><td class="right">${money(b1Supplies)}</td></tr><tr><td>Tax 8.1 %</td><td class="right">${money(b1Tax)}</td></tr><tr><td>Loyalty credit</td><td class="right">-15.00</td></tr><tr class="b"><td>You pay</td><td class="right">$${money(b1Total)}</td></tr><tr><td>Visa ending 4408, 12/21/26</td><td class="right">${money(b1Total)}</td></tr></table></div>
<div style="position: absolute; left: 0.45in; right: 0.45in; bottom: 0.3in; font-size: 7.2pt; line-height: 9.4pt; color: #5b6472">Javelina Honda, 77 Sand Tank Parkway, Sand Tank, AZ 85998 &nbsp; Service (520) 555-0136. Parts carry the maker’s warranty. We guarantee our labor for 12 months or 12,000 miles.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-12-21', odometer: km(11702), shop: 'Javelina Honda', cost: usd(b1Total), jobs: ['oil', 'tire-rotation', 'wipers', 'look-over'], others: [], arguable: ['brake-check', 'tire-pressure', 'chassis-check', 'exhaust-check'], notDone: ['cabin-filter', 'alignment', 'recall'],
      parts: ['Filter 15400-RTA-004', 'Washer 94109-14000', '0W-20, 4.2 qt', 'Wiper inserts 76622-T20, 2'], advice: [{ text: 'Cabin air filter is dirty, $58.20', job: 'cabin-filter' }, { text: 'Alignment check, $49.95', job: 'alignment' }, { text: 'Next visit at 15 % or by 06/21/2027', job: 'oil' }],
      vinEnd: '1294', car: CIVIC, number: 'JH-204471',
    }],
  },
};

// Endless paper with holes on both sides, out of a printer with pins.
const gaskets = 486.2;
const gasketParts = sum(58.4, 41.97, 23.8, 9.49);
const transParts = sum(31.4, 27.75);
const dotLabor = sum(gaskets, 118.5);
const dotParts = sum(gasketParts, transParts, 11.6);
const dotTax = cents(dotParts * 0.0785);
const dotTotal = sum(dotLabor, dotParts, 14.95, dotTax);
const holes = Array.from({ length: 22 }, (_, index) => `<i style="top: ${0.25 + index * 0.5}in; left: 0.17in"></i><i style="top: ${0.25 + index * 0.5}in; right: 0.17in"></i>`).join('');
const dots = (text: string[]): string => `<div class="holes">${holes}</div><div class="strip" style="left: 0.5in"></div><div class="strip" style="right: 0.5in"></div><pre>${text.join('\n')}</pre>`;
const top = (page: number): string[] => [
  typed(['DRY RIVER CHEVROLET INC', 0], ['REPAIR ORDER  C77120', 44], [`PAGE ${page}`, 69]),
  typed(['2700 STATE ROUTE 99', 0], ['WRITTEN   01/17/23 08:05', 44]),
  typed(['DRY RIVER AZ 85998', 0], ['PROMISED  01/18/23 17:00', 44]),
  typed(['SVC 520-555-0188', 0], ['CLOSED    01/19/23 11:22', 44]),
  '',
];

const dotDealer: PretendPaper = {
  name: 'dealer-dots-torrent', size: [9.5, 11],
  css: `.page { padding: 0.42in 0.75in; font: 11pt/12pt 'Consolas', monospace; } pre { white-space: pre; letter-spacing: 0.02pt; } .holes i { position: absolute; width: 0.16in; height: 0.16in; border-radius: 50%; background: #8f8a80; } .strip { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px dashed #c4c0b8; }`,
  pages: [
    dots([
      ...top(1),
      typed(['WHITLOCK, DANA', 0], ['08 PONTIAC TORRENT      WHT', 44]), typed(['218 N PALO BREA LN', 0], [TORRENT_VIN, 44]), typed(['OCOTILLO FLATS AZ 85999', 0], ['LIC CGR2217', 44]), typed(['RES 480-555-0163', 0], ['MILES IN 123104 OUT 123131', 44]), typed(['ADVISOR 14 ROSCOE', 0], ['RATE 132.00', 44]),
      '='.repeat(75), 'JOB 1   CUST    OP J3341', 'COMPLAINT   HEATER BLOWS COLD AT IDLE, SWEET SMELL', 'CAUSE       LOWER INTAKE GASKET LEAKS COOLANT TO OUTSIDE', 'CORRECTION  R&amp;R LOWER INTAKE GASKETS. EVAC AND REFILL COOLING SYSTEM.', '            CHANGED OIL + FILTER AFTER TEARDOWN. HEATER NOW 142 F.',
      typed(['            TECH 31', 0], ['LABOR', 50], [gaskets, 74]),
      typed(['  1  89017279   GASKET KIT, LWR INTAKE', 0], [58.4, 74]), typed(['  3  12346290   DEX-COOL, GAL', 0], ['13.99', 58], [41.97, 74]), typed(['  4  19293000   5W30 OIL, QT', 0], ['5.95', 59], [23.8, 74]), typed(['  1  PF47       FILTER', 0], [9.49, 74]), typed(['JOB 1 TOTAL', 50], [sum(gaskets, gasketParts), 74]),
      '-'.repeat(75), 'JOB 2   CUST    OP K7000', 'COMPLAINT   CUSTOMER REQUESTS TRANS SERVICE', 'CORRECTION  DROPPED PAN, NEW FILTER, 4 QT T-IV. NO METAL FOUND.',
      typed(['            TECH 31', 0], ['LABOR', 50], [118.5, 74]), typed(['  1  24230708   FILTER KIT', 0], [31.4, 74]), typed(['  5  88900925   ATF T-IV, QT', 0], ['5.55', 59], [27.75, 74]), typed(['JOB 2 TOTAL', 50], [sum(118.5, transParts), 74]),
      '-'.repeat(75), 'JOB 3   CUST    OP N0110', 'CORRECTION  BRAKE LAMP LR OUT, NEW BULB. LABOR N/C.', typed(['  2  3157K      BULB', 0], ['5.80', 59], [11.6, 74]), typed(['JOB 3 TOTAL', 50], [11.6, 74]),
      '-'.repeat(75), 'JOB 4   INTL    WASH AND VACUUM                               N/C', '', typed(['*** CONTINUED ***', 28]),
    ]),
    dots([
      ...top(2), 'WHITLOCK, DANA    08 PONTIAC TORRENT', '='.repeat(75), 'TECH NOTES', '  FRONT TIRES 5/32, REAR 6/32.  BATTERY DATED 02/19, TESTS WEAK.', '  RECOMMEND BATTERY BEFORE SUMMER      169.95', '  RECOMMEND ENGINE AIR FILTER           32.50', '  CUSTOMER WILL WAIT ON BOTH', '',
      '='.repeat(75), typed(['LABOR', 40], [dotLabor, 74]), typed(['PARTS', 40], [dotParts, 74]), typed(['SUBLET', 40], [0, 74]), typed(['SHOP CHARGES', 40], [14.95, 74]), typed(['SALES TAX 7.85 PCT', 40], [dotTax, 74]), typed(['', 0], ['-'.repeat(35), 40]), typed(['TOTAL DUE', 40], [dotTotal, 74]), typed(['CHECK 1187', 40], [dotTotal, 74]), typed(['BALANCE', 40], [0, 74]), '', '',
      'NEXT OIL CHANGE 126104 MI OR 07/19/23', '', 'ALL PARTS NEW UNLESS NOTED. WARRANTY 12 MONTHS / 12000 MILES.', 'THANK YOU   ROSCOE', '', '', 'X ________________________________',
    ]),
  ],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0, 1], is: 'work', on: '2023-01-19', odometer: km(123104), shop: 'Dry River Chevrolet', cost: usd(dotTotal), jobs: ['coolant', 'oil', 'transmission-fluid', 'bulb'], others: ['Lower intake gaskets replaced'], notDone: ['battery', 'air-filter'], arguable: ['battery-check'],
      parts: ['Lower intake gasket kit 89017279', 'DEX-COOL, 3 gal', '5W-30, 4 qt', 'PF47', 'Transmission filter kit 24230708', 'ATF T-IV, 5 qt', 'Bulb 3157K, 2'],
      advice: [{ text: 'Battery before summer, 169.95', job: 'battery' }, { text: 'Engine air filter, 32.50', job: 'air-filter' }, { text: 'Next oil change at 126,104 mi or 07/19/23', job: 'oil' }], vinEnd: '0417', car: TORRENT, number: 'C77120',
    }],
  },
  sheet: { print: 'dots', passes: 2, folds: 'letter' },
};

const camry: PretendPaper = {
  name: 'dealer-prepaid-camry', size: LETTER, shots: { bad: { sharper: 1.4 } },
  css: `.page { padding: 0.5in; font: 9pt/12.4pt 'Tahoma', 'DejaVu Sans', sans-serif; } h1 { font: 700 17pt/21pt 'Tahoma'; color: #0b3f6b; } .top { display: flex; justify-content: space-between; } .f { display: grid; grid-template-columns: repeat(5, 1fr); border-top: 1px solid #0b3f6b; border-left: 1px solid #0b3f6b; margin-top: 12px; } .f div { border-right: 1px solid #0b3f6b; border-bottom: 1px solid #0b3f6b; padding: 2px 6px 4px; } .f small { display: block; font-size: 6.4pt; line-height: 8.4pt; color: #0b3f6b; } .w2 { grid-column: span 2; } .w3 { grid-column: span 3; }
table { margin-top: 14px; } th { background: #dfe9f2; padding: 4px 6px; font-size: 8pt; } td { padding: 4px 6px; vertical-align: top; } .l td { border-top: 1px solid #b9c9d8; } .t { width: 2.7in; margin: 14px 0 0 auto; } .t td { padding: 2px 6px; }`,
  pages: [`
<div class="top"><div><h1>Blue Heron Toyota</h1>Service Department, 1200 Levee Park Dr, Hollow Bend, MO 63999<br>Phone 636-555-0129 &nbsp; Mon-Sat 7-6</div><div class="right"><b style="font-size: 12pt">INVOICE</b><br>Customer copy</div></div>
<div class="f"><div class="w2"><small>CUSTOMER</small>ANGELA FERRARO<br>19 COTTONWOOD CT<br>HOLLOW BEND MO 63999</div><div class="w3"><small>VEHICLE</small>2024 TOYOTA CAMRY LE 2.5L &nbsp; WHITE<br>${vin('4T1C11AK', 'U884106', 'Z')}<br>FIRST USE 04-MAR-2024</div><div><small>RO NUMBER</small>331870</div><div><small>RO DATE</small>09-FEB-2026</div><div><small>CLOSED</small>10-FEB-2026</div><div><small>MILES IN</small>19,866</div><div><small>MILES OUT</small>19,871</div></div>
<table><tr><th style="width: 0.6in">Line</th><th>Work</th><th>Pay type</th><th class="right">Labor</th><th class="right">Parts</th><th class="right">You pay</th></tr>
<tr class="l"><td>A</td><td><b>20K FACTORY CARE VISIT</b><br>Drain and refill engine oil 0W-16, 4.8 qt. Fit filter 04152-YZZA1.<br>Rotate tires, 7/32 front, 6/32 rear. Set to 35.<br>Top washer bottle. Clean cabin filter housing.</td><td>PREPAID</td><td class="right">71.50</td><td class="right">44.12</td><td class="right">0.00</td></tr>
<tr class="l"><td>B</td><td><b>LOANER, 1 DAY</b></td><td>DEALER</td><td class="right"></td><td class="right"></td><td class="right">0.00</td></tr>
<tr class="l"><td>C</td><td><b>TSB 0121-25</b> Radio goes black. Load new audio software.</td><td>WARRANTY</td><td class="right">63.00</td><td class="right"></td><td class="right">0.00</td></tr>
<tr class="l"><td>D</td><td><b>CUSTOMER ASKS ABOUT BRAKE NOISE</b><br>Drove 4 miles, no noise. Pads 7 mm all around.</td><td>CUSTOMER</td><td class="right">0.00</td><td class="right"></td><td class="right">0.00</td></tr></table>
<table class="t"><tr><td>Billed to factory care</td><td class="right">115.62</td></tr><tr><td>Billed to warranty</td><td class="right">63.00</td></tr><tr><td>Tax</td><td class="right">0.00</td></tr><tr style="font-weight: 700; font-size: 11pt; border-top: 1.5px solid #0b3f6b"><td>CUSTOMER OWES</td><td class="right">$0.00</td></tr></table>
<p style="margin-top: 26px">Your last free visit comes at 25,000 miles or on March 4, 2026, whichever is first. Your air filter should be changed at 30,000 miles.</p><p style="margin-top: 8px">Signature on file</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-02-10', odometer: km(19866), shop: 'Blue Heron Toyota', cost: usd(0), jobs: ['oil', 'tire-rotation', 'washer-fluid', 'software'], others: [], arguable: ['brake-check', 'tire-pressure'], notDone: ['cabin-filter', 'air-filter', 'front-pads', 'rear-pads'], parts: ['0W-16, 4.8 qt', 'Filter 04152-YZZA1'],
      advice: [{ text: 'Last free visit at 25,000 miles or on March 4, 2026' }, { text: 'Air filter at 30,000 miles', job: 'air-filter' }], vinEnd: '4106', car: { year: '2024', make: 'Toyota', model: 'Camry' }, number: '331870',
    }],
  },
};

const fobTax = cents(8.4 * 0.0625);
const escape: PretendPaper = {
  name: 'dealer-campaign-escape', size: LETTER, shots: { bad: { sharper: 1.3 } },
  css: `.page { padding: 0.45in 0.5in; font: 9.4pt/12pt 'Lucida Sans Unicode', 'DejaVu Sans', sans-serif; font-size: 8.4pt; } .o { border: 2px solid #17365d; border-radius: 9px; padding: 8px 12px; display: flex; justify-content: space-between; } h1 { font: 700 14.5pt/18pt 'Lucida Sans Unicode'; } .g { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0 18px; margin: 12px 4px; } .g b { display: inline-block; width: 0.95in; font-weight: 400; color: #555; } .w { border-top: 1px solid #17365d; padding: 9px 4px; } .w .h { display: flex; justify-content: space-between; font-weight: 700; } .p { display: grid; grid-template-columns: 1.4in 3.4in 0.6in 1fr; margin: 3px 0 0 0.35in; } .p span:last-child, .p span:nth-child(3) { text-align: right; }`,
  pages: [`
<div class="o"><div><h1>SUGAR CREEK FORD</h1>1 Ferry Landing Rd, Mill City, MA 01999 &nbsp; 978-555-0182</div><div class="right">Invoice 60-55718<br>Status: CLOSED</div></div>
<div class="g"><div><b>Name</b>OSEI, KWAME<br><b>Phone</b>978-555-0175<br><b>Customer no.</b>104417</div><div><b>Vehicle</b>2020 Escape SE<br><b>VIN</b>${vin('1FMCU9G6', 'B338812')}<br><b>Odometer in</b>48,230<br><b>Odometer out</b>48,236</div><div><b>Opened</b>May 5, 2026<br><b>Ready</b>May 7, 2026<br><b>Paid</b>May 8, 2026<br><b>Writer</b>Lena</div></div>
<div class="w"><div class="h"><span>LINE 1 &nbsp; FIELD SERVICE ACTION 26S07</span><span>0.00</span></div>Campaign repair done on this car: harness to the fuel door moved and clipped, engine computer loaded with the newest level. Campaign is now closed for this VIN.<div class="p"><span>LX6Z-14A206-B</span><span>CLIP, WIRING</span><span>2</span><span>N/C</span></div><div class="p"><span>LABOR</span><span>TECH 88, 1.4 HRS, FACTORY PAYS</span><span></span><span>N/C</span></div></div>
<div class="w"><div class="h"><span>LINE 2 &nbsp; REMOTE WORKS ONLY FROM CLOSE UP</span><span>8.40</span></div>Coin cell in the remote was at 2.4 volts. New cell put in, works from 60 feet.<div class="p"><span>CR2450</span><span>CELL</span><span>1</span><span>8.40</span></div><div class="p"><span>LABOR</span><span></span><span></span><span>N/C</span></div></div>
<div class="w"><div class="h"><span>LINE 3 &nbsp; COURTESY INSPECTION</span><span>0.00</span></div>Left front tire at 3/32 on the inside. Needs two tires and an alignment. Customer says next month. Quote 418.00.</div>
<div class="w" style="display: flex; justify-content: flex-end"><table style="width: 2.8in"><tr><td>Labor</td><td class="right">0.00</td></tr><tr><td>Parts</td><td class="right">8.40</td></tr><tr><td>State tax 6.25%</td><td class="right">${money(fobTax)}</td></tr><tr><td><b>Total, paid in cash</b></td><td class="right"><b>${money(sum(8.4, fobTax))}</b></td></tr></table></div>
<div style="margin-top: 14px">Rental car, 2 days, was paid by the factory (value 96.00).</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-05-07', odometer: km(48230), shop: 'Sugar Creek Ford', cost: usd(sum(8.4, fobTax)), jobs: ['recall', 'software', 'key-battery', 'look-over'], others: [], notDone: ['new-tires', 'alignment'], parts: ['Wiring clip LX6Z-14A206-B, 2', 'CR2450'],
      advice: [{ text: 'Needs two tires, 418.00', job: 'new-tires' }, { text: 'Needs an alignment', job: 'alignment' }], vinEnd: '8812', car: { year: '2020', make: 'Ford', model: 'Escape' }, number: '60-55718',
    }],
  },
};

export const papers = [b1, dotDealer, camry, escape];
