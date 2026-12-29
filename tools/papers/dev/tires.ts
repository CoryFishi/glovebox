import { cents, km, LETTER, money, slip, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';
import { RIM_COUNTRY } from './first.ts';

const oil23 = 44.99;
const wiper24 = 15.99;
const wiper19 = 13.99;
const less23 = 5;
const tax23 = cents(sum(oil23, wiper24, wiper19, -less23) * 0.081);
const all23 = sum(oil23, wiper24, wiper19, -less23, tax23);

const thermalLube: PretendPaper = {
  name: 'lube-thermal-torrent', size: [3.125],
  css: `.page { padding: 0.22in 0.12in 0.35in; font: 700 8.1pt/10.4pt 'Lucida Console', monospace; } pre { white-space: pre; } .big { font: 900 15pt/19pt 'Arial Narrow', Arial; text-align: center; }`,
  pages: [`<div class="big">PIT ROW LUBE &amp; WASH</div><pre>${slip(42, [
    '^12 N FRONTAGE RD', '^COYOTE WELLS, AZ 85998', '^520-555-0172', '',
    typed(['INV 88-10433', 0], ['03/18/23 02:22PM', 26]), typed(['TECH: OSCAR', 0], ['BAY 1', 26]), '',
    '2008 PONT TORRENT V6 3.4L', typed(['LIC: CGR2217 AZ', 0], ['MILES: 124,877', 26]), '='.repeat(42),
    typed(['BASIC SVC 5W30 CONV', 0], [oil23, 42]), '  OIL 5W30      4.0 QT', '  FILTER 3614   1', typed(['WIPER 24IN DRV INSTALLED', 0], [wiper24, 42]),
    typed(['WIPER 19IN PASS INSTALLED', 0], [wiper19, 42]), typed(['EXTERIOR WASH W/SVC', 0], [0, 42]), typed(['TEXT CLUB $5 OFF', 0], [-less23, 42]), '-'.repeat(42),
    typed(['SUBTOTAL', 16], [sum(oil23, wiper24, wiper19, -less23), 42]), typed(['TAX 8.100%', 16], [tax23, 42]), typed(['TOTAL', 16], [all23, 42]), typed(['DEBIT  7781', 16], [all23, 42]), typed(['CHANGE', 16], [0, 42]), '='.repeat(42),
    'COURTESY CHECK', typed(['COOLANT.....FULL', 0], ['BRAKE FL....FULL', 22]), typed(['TRANS.......N/A', 0], ['WASHER......FILLED', 22]), typed(['TIRES F..32 PSI', 0], ['TIRES R..32 PSI', 22]), typed(['AIR FLTR....FAIR', 0], ['BATTERY.....OK', 22]), '',
    '^** NEXT OIL CHANGE DUE **', '^06/18/23 OR 127,877 MILES', '', '^FREE TOP OFF BETWEEN CHANGES', '^THANKS! COME BACK AND SEE US',
  ]).replaceAll('&', '&amp;')}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2023-03-18', odometer: km(124877), shop: 'Pit Row Lube & Wash', cost: usd(all23),
      jobs: ['oil', 'wipers', 'washer-fluid', 'look-over'], arguable: ['tire-pressure', 'battery-check'], others: ['Exterior wash'], notDone: ['air-filter', 'transmission-fluid', 'coolant'],
      parts: ['5W-30 conventional, 4 qt', 'Oil filter 3614', 'Wiper blades 24 in and 19 in'], advice: [{ text: 'Next oil change due 06/18/23 or 127,877 miles', job: 'oil' }],
      car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '88-10433',
    }],
  },
  sheet: { print: 'thermal', roll: true },
};

const F150_VIN = vin('1FTEW1E5', 'FA40618', 'Z');
const signature = 84.99;
const airFilter = 32.99;
const additive = 14.99;
const senior = 10;
const f150Tax = cents(sum(signature, airFilter, additive, -senior) * 0.0725);
const f150Total = sum(signature, airFilter, additive, -senior, f150Tax);

const declinedLube: PretendPaper = {
  name: 'lube-f150-declined', size: LETTER, shots: { bad: { sharper: 1.7 } },
  css: `
.page { padding: 0.5in 0.55in; font: 9.4pt/12.4pt 'Segoe UI', Arial; color: #1c1c1c; }
.top { display: flex; justify-content: space-between; border-bottom: 4px solid #b8541a; padding-bottom: 10px; }
.logo { display: flex; gap: 10px; align-items: center; font: 800 21pt/22pt 'Trebuchet MS'; color: #3b2a1c; }
.logo small { display: block; font: 600 8pt/11pt 'Segoe UI'; color: #b8541a; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; margin: 12px 0 6px; }
.pair div div { display: flex; justify-content: space-between; border-bottom: 1px dotted #999; padding: 1px 0; }
h3 { font: 700 10.5pt/15pt 'Segoe UI'; color: #b8541a; margin: 12px 0 2px; }
td { padding: 2.5px 4px; border-bottom: 1px solid #e3ddd6; vertical-align: top; }
td small { display: block; color: #555; font-size: 7.9pt; line-height: 10pt; }
.no td { color: #444; }
.sum td { border: 0; padding: 1.5px 4px; } .sum { width: 2.9in; margin: 8px 0 0 auto; }
.due td { font: 700 12pt/17pt 'Segoe UI'; border-top: 2px solid #3b2a1c; }
.sign { margin-top: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
.sign i { font: 20pt/22pt 'Segoe Script'; color: #1d2b6b; }
.sticker { border: 1.5px dashed #b8541a; border-radius: 8px; padding: 6px 14px; text-align: center; }`,
  pages: [`
<div class="top">
  <div class="logo"><svg width="54" height="54" viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#b8541a"/><path d="M27 9c7 10 11 16 11 23a11 11 0 0 1-22 0c0-7 4-13 11-23Z" fill="#fff"/></svg><div>BIG BUCK OIL &amp; LUBE<small>DRIVE IN. STAY IN YOUR SEAT. DRIVE OUT.</small></div></div>
  <div class="right">Shop 31, 5820 Pine Barrens Pkwy<br>Tall Timber, GA 31099<br>(912) 555-0176<br><b>Guest Receipt 31-0774120</b></div>
</div>
<div class="pair"><div>
  <div><span>Guest</span><b>Harold Beasley</b></div><div><span>Phone</span><b>(912) 555-0121</b></div><div><span>Visit</span><b>Jun 7, 2025 9:14 AM</b></div><div><span>Guest since</span><b>Mar 2, 2019</b></div>
</div><div>
  <div><span>Vehicle</span><b>2019 Ford F-150 XLT 5.0L V8</b></div><div><span>VIN</span><b>${F150_VIN}</b></div><div><span>Odometer today</span><b>78,450</b></div><div><span>Last visit</span><b>72,918 on Dec 14, 2024</b></div>
</div></div>
<h3>Done today</h3>
<table>
  <tr><td>Signature Service, full synthetic 5W-20<small>7.75 qt oil, filter BB-2, door hinges greased, tires set to 35 psi, washer fluid filled, windows cleaned, dash light reset</small></td><td class="right">${money(signature)}</td></tr>
  <tr><td>Engine air filter BA-1883<small>Shown to guest, guest said yes</small></td><td class="right">${money(airFilter)}</td></tr>
  <tr><td>Fuel system cleaner, poured into tank</td><td class="right">${money(additive)}</td></tr>
  <tr><td>Senior Saturday</td><td class="right">-${money(senior)}</td></tr>
</table>
<h3>Your maker suggests these at your mileage. You said no thanks today.</h3>
<table class="no">
  <tr><td>Cabin air filter</td><td>every 20,000 mi</td><td>DECLINED</td><td class="right">54.99</td></tr>
  <tr><td>Automatic transmission fluid exchange</td><td>every 60,000 mi</td><td>DECLINED</td><td class="right">189.99</td></tr>
  <tr><td>Radiator antifreeze exchange</td><td>every 100,000 mi</td><td>DECLINED</td><td class="right">119.99</td></tr>
  <tr><td>Front and rear differential service</td><td>every 50,000 mi</td><td>DECLINED</td><td class="right">139.98</td></tr>
  <tr><td>Rear wiper blade</td><td>not fitted</td><td>N/A</td><td class="right">0.00</td></tr>
</table>
<table class="sum">
  <tr><td>Services and products</td><td class="right">${money(sum(signature, airFilter, additive))}</td></tr><tr><td>Discounts</td><td class="right">-${money(senior)}</td></tr><tr><td>Sales tax 7.25%</td><td class="right">${money(f150Tax)}</td></tr>
  <tr class="due"><td>Total</td><td class="right">$${money(f150Total)}</td></tr><tr><td>Paid, Amex 1007</td><td class="right">$${money(f150Total)}</td></tr><tr><td>You owe</td><td class="right">$0.00</td></tr>
</table>
<div class="sign"><div><i>H. Beasley</i><br>Guest signature</div><div class="sticker">Come back at<br><b style="font-size: 14pt; line-height: 19pt">83,450 miles</b><br>or Dec 7, 2025</div></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-06-07', odometer: km(78450), shop: 'Big Buck Oil & Lube', cost: usd(f150Total),
      jobs: ['oil', 'hinges', 'tire-pressure', 'washer-fluid', 'air-filter'], arguable: ['look-over'], others: ['Fuel system cleaner poured into the tank'],
      notDone: ['cabin-filter', 'transmission-fluid', 'coolant', 'axle-fluid', 'wipers'], parts: ['Full synthetic 5W-20, 7.75 qt', 'Oil filter BB-2', 'Engine air filter BA-1883'],
      advice: [
        { text: 'Cabin air filter, declined', job: 'cabin-filter' }, { text: 'Automatic transmission fluid exchange, declined', job: 'transmission-fluid' }, { text: 'Radiator antifreeze exchange, declined', job: 'coolant' },
        { text: 'Front and rear differential service, declined', job: 'axle-fluid' }, { text: 'Come back at 83,450 miles or Dec 7, 2025', job: 'oil' },
      ],
      vinEnd: F150_VIN.slice(-4), car: { year: '2019', make: 'Ford', model: 'F-150' }, number: '31-0774120',
    }],
  },
};

const altimaTire = 118.0;
const altimaTires = cents(2 * altimaTire);
const altimaOil = 39.88;
const altimaFit = cents(2 * 18);
const altimaTax = cents(sum(altimaTires, 22.4) * 0.0675);
const altimaTotal = sum(altimaTires, altimaOil, altimaFit, 6, altimaTax);

const autoCenter: PretendPaper = {
  name: 'store-auto-center-altima', size: LETTER, shots: { bad: { sharper: 2.5 } },
  css: `
.page { padding: 0.35in 0.4in; font: 8.4pt/10.6pt 'Arial', sans-serif; }
h1 { font: 700 14pt/17pt Arial; } .row { display: flex; justify-content: space-between; }
.box { border: 1px solid #000; margin-top: 7px; } .box > b { display: block; background: #e4e4e4; border-bottom: 1px solid #000; padding: 1px 5px; }
.box td, .box th { padding: 1.5px 5px; } .info td { width: 25%; }
.done { display: grid; grid-template-columns: 1fr 1fr 1fr; } .done div { padding: 1.5px 5px; border-right: 0.6px solid #aaa; border-bottom: 0.6px solid #aaa; display: flex; justify-content: space-between; }
.legal { font-size: 6.4pt; line-height: 7.8pt; margin-top: 8px; }`,
  pages: [`
<div class="row"><div><h1>SaveMore Auto Care Center</h1>Store #4418 &nbsp; 300 Commerce Loop, Prairie Junction, KS 66999<br>Auto Care phone 785-555-0140</div><div class="right"><b>WORK ORDER 4418-60-20775</b><br>KEYTAG # 47<br>CUSTOMER COPY</div></div>
<div class="box info"><b>CUSTOMER AND VEHICLE</b><table>
  <tr><td>Name: PATEL, NISHA</td><td>Phone: 785-555-0119</td><td>Vehicle: 2017 NISSAN ALTIMA</td><td>Color: RED</td></tr>
  <tr><td>Arrival: 10/11/2025 10:05</td><td>Completed: 10/11/2025 12:31</td><td>Mileage: 92318</td><td>Plate: 443 KJR KS</td></tr>
</table></div>
<div class="box"><b>MERCHANDISE AND SERVICES</b><table>
  <tr><th>UPC</th><th>DESCRIPTION</th><th class="right">QTY</th><th class="right">PRICE</th><th class="right">AMOUNT</th></tr>
  <tr><td>0055541207</td><td>TIRE 215/55R17 94V TOURING A/S</td><td class="right">2</td><td class="right">${money(altimaTire)}</td><td class="right">${money(altimaTires)}</td></tr>
  <tr><td>0055577330</td><td>TIRE INSTALLATION PKG - MOUNT, VALVE STEM, LIFETIME BALANCE</td><td class="right">2</td><td class="right">18.00</td><td class="right">${money(altimaFit)}</td></tr>
  <tr><td>0055577336</td><td>TIRE RECYCLING FEE</td><td class="right">2</td><td class="right">3.00</td><td class="right">6.00</td></tr>
  <tr><td>0055577301</td><td>STANDARD OIL CHANGE SYN BLEND 0W20 UP TO 5 QT</td><td class="right">1</td><td class="right">${money(altimaOil)}</td><td class="right">${money(altimaOil)}</td></tr>
  <tr><td></td><td class="right" colspan="3">SUBTOTAL</td><td class="right">${money(sum(altimaTires, altimaFit, 6, altimaOil))}</td></tr>
  <tr><td></td><td class="right" colspan="3">TAX</td><td class="right">${money(altimaTax)}</td></tr>
  <tr><td></td><td class="right" colspan="3"><b>TOTAL - PAY AT REGISTER</b></td><td class="right"><b>${money(altimaTotal)}</b></td></tr>
</table></div>
<div class="box"><b>VEHICLE CHECKS AND SERVICES PERFORMED</b><div class="done">${[
    ['Engine oil drained and filled', 'COMPLETE'], ['Oil filter installed', 'COMPLETE'], ['Drain plug torqued', 'COMPLETE'],
    ['Oil level after start', 'CHECKED'], ['Leaks', 'NONE'], ['Oil light reset', 'COMPLETE'],
    ['Tires installed on', 'REAR'], ['Old rear tires', 'DISPOSED'], ['Lug nuts torqued', '83 FT LB'],
    ['Tread LF', '5/32'], ['Tread RF', '5/32'], ['Tread rear', 'NEW'],
    ['Pressure front', '33 PSI'], ['Pressure rear', '33 PSI'], ['TPMS relearn', 'N/A'],
    ['Air filter', 'CHECKED-DIRTY'], ['Cabin filter', 'DECLINED'], ['Wipers', 'CHECKED-OK'],
    ['Battery test', '450 CCA GOOD'], ['Lights', 'CHECKED-OK'], ['Tire rotation', 'DECLINED'],
  ].map(([what, how]) => `<div><span>${what}</span><span>${how}</span></div>`).join('')}</div></div>
<div class="box"><b>EXISTING DAMAGE NOTED AT ARRIVAL</b><div style="padding: 2px 5px">SCRATCH RR DOOR. CHIP IN WINDSHIELD.</div></div>
<div class="row" style="margin-top: 10px"><div>Greeter: KAYLA &nbsp; Lower bay: DEVONTE &nbsp; Upper bay: SAM &nbsp; Tires: SAM</div><div>Final check: KAYLA</div></div>
<div class="legal">I authorize the services above. HAVE YOUR LUG NUTS RETORQUED AFTER THE FIRST 50 MILES. We are not responsible for items left in the vehicle. Tires carry a limited treadwear warranty of 50,000 miles, original receipt needed. Road hazard: 3 years, not purchased. Next oil change suggested at 97,318 miles. Questions about this visit: 1-800-555-0199.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-10-11', odometer: km(92318), shop: 'SaveMore Auto Care Center', cost: usd(altimaTotal),
      jobs: ['new-tires', 'wheel-balance', 'oil', 'battery-check'], arguable: ['look-over', 'tire-pressure'], others: [], notDone: ['cabin-filter', 'air-filter', 'tire-rotation', 'wipers'],
      parts: ['215/55R17 94V Touring A/S tires, 2', 'Synthetic blend 0W-20, up to 5 qt'],
      advice: [{ text: 'Cabin filter, declined', job: 'cabin-filter' }, { text: 'Air filter dirty', job: 'air-filter' }, { text: 'Retorque the lug nuts after 50 miles' }, { text: 'Next oil change at 97,318 miles', job: 'oil' }],
      car: { year: '2017', make: 'Nissan', model: 'Altima' }, number: '4418-60-20775',
    }],
  },
  sheet: { print: 'laser', folds: 'half' },
};

const freeRotation: PretendPaper = {
  name: 'rotation-free-civic', size: LETTER, css: RIM_COUNTRY,
  pages: [`
<div class="top">
  <div><div class="logo">RIM <span>COUNTRY</span> TIRE</div>Store AZ-14 &nbsp; 880 S Javelina Way, Coyote Wells, AZ 85998<br>Phone 520-555-0135 &nbsp; Mon-Fri 8-6, Sat 8-5</div>
  <div><h1>SALES INVOICE</h1><div class="right">Invoice # 1407791206<br>Page 1 of 1</div></div>
</div>
<table class="grid">
  <tr><td><i>CUSTOMER</i>WHITLOCK, DANA<br>218 N PALO BREA LN<br>OCOTILLO FLATS AZ 85999</td><td><i>VEHICLE</i>2026 HONDA CIVIC SPORT HYBRID<br>LIC: 7KZ4T1 AZ</td><td><i>MILEAGE</i>11,046</td><td><i>INVOICE DATE</i>12/05/2026<br><i>SALESPERSON</i>TROY B 0221</td></tr>
  <tr><td><i>PHONE</i>480-555-0163</td><td><i>TORQUE</i>80 FT LBS - RECHECK AFTER 50 MILES</td><td><i>INFLATION F / R</i>35 / 33 PSI</td><td><i>PROMISED</i>12/05/2026 11:00 AM</td></tr>
</table>
<table class="items">
  <tr><th style="width: 11%">ARTICLE</th><th style="width: 6%" class="right">QTY</th><th>DESCRIPTION</th><th style="width: 11%" class="right">PRICE</th><th style="width: 9%" class="right">FET</th><th style="width: 13%" class="right">EXTENDED</th></tr>
  <tr><td>80190</td><td class="right">1</td><td>COURTESY TIRE ROTATION - FRONT TO REAR</td><td class="right">.00</td><td class="right">.00</td><td class="right">.00</td></tr>
  <tr><td>80200</td><td class="right">4</td><td>COURTESY AIR CHECK<small>LF 31 RF 31 LR 30 RR 29, SET TO SPEC</small></td><td class="right">.00</td><td class="right">.00</td><td class="right">.00</td></tr>
</table>
<div class="low">
  <table class="tread" style="width: 3.4in">
    <tr><th colspan="5">TREAD DEPTH IN 32NDS, INCOMING</th></tr>
    <tr><th></th><th>LF</th><th>RF</th><th>LR</th><th>RR</th></tr>
    <tr><td>OUT</td><td>8</td><td>8</td><td>8</td><td>9</td></tr><tr><td>CTR</td><td>8</td><td>8</td><td>9</td><td>9</td></tr><tr><td>INS</td><td>7</td><td>8</td><td>8</td><td>8</td></tr>
  </table>
  <table class="sums">
    <tr><td>MERCHANDISE</td><td class="right">.00</td></tr><tr><td>SERVICES AND FEES</td><td class="right">.00</td></tr><tr><td>SALES TAX 8.35%</td><td class="right">.00</td></tr>
    <tr class="all"><td>TOTAL</td><td class="right">$0.00</td></tr><tr><td>TENDERED</td><td class="right">.00</td></tr><tr><td>BALANCE</td><td class="right">.00</td></tr>
  </table>
</div>
<div class="fine"><b>FREE ROTATION AND BALANCE:</b> Come back every 6,000 miles to keep your tires wearing evenly. Next rotation due at 17,046 miles.<br>A tire like yours costs from $189.00 each. Ask us about 0% financing for 12 months, up to $1,500. All wheel lug nuts must be checked again after 50 miles.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-12-05', odometer: km(11046), shop: 'Rim Country Tire', cost: usd(0), jobs: ['tire-rotation', 'tire-pressure'], others: [], notDone: ['wheel-balance', 'new-tires'],
      advice: [{ text: 'Next rotation due at 17,046 miles', job: 'tire-rotation' }], car: { year: '2026', make: 'Honda', model: 'Civic Hybrid' }, number: '1407791206',
    }],
  },
  shots: { usual: { turned: 90, tagged: true, on: 'oak' }, bad: { sharper: 2.2 } },
};

const flatRepair: PretendPaper = {
  name: 'flat-repair-camry', size: [8.5, 5.5],
  css: `.page { padding: 0.3in 0.4in; font: 12pt/12pt 'Lucida Console', monospace; letter-spacing: -0.85pt; } pre { white-space: pre; } .form { position: absolute; inset: 0.95in 0.35in 0.4in; border: 1px solid #7a93b8; } .form i { position: absolute; left: 0; right: 0; border-top: 1px solid #7a93b8; }`,
  pages: [`<div class="form"><i style="top: 0.82in"></i><i style="top: 1.06in"></i><i style="top: 2.31in"></i></div><pre>${[
    '              HIGHWAY 555 TIRE & TOWING     "WE NEVER CLOSE"',
    '              RR 2 BOX 90, SANDY FORK KY 41999   606 555-0112',
    '', '', typed(['SOLD TO: CASH SALE', 1], ['TICKET NO: 0051772', 44]), typed(['CAR: TOYOTA CAMRY  SILVER', 1], ['DATE: 02-19-26   TIME: 17:40', 44]), typed(['LIC: 208 WKF', 1], ['ODOM: 118204', 44]), typed(['TERMS: CASH', 1], ['CLERK: 3', 44]), '',
    typed(['QTY  ITEM       DESCRIPTION', 1], ['EACH', 51], ['AMOUNT', 65]), '',
    typed(['1  FLAT', 3], ['REPAIR TUBELESS TIRE, NAIL, RR', 17], [22, 55], [22, 71]), typed(['1  PLUG', 3], ['PATCH/PLUG COMBO', 17], [3, 55], [3, 71]), typed(['1  AIR', 3], ['CHECK ALL TIRES 35 LBS', 17], ['N/C', 68]), '', '', '', '',
    typed(['', 1], ['SUB TOTAL', 48], [25, 71]), typed(['LUG NUTS MUST BE RETIGHTENED', 1], ['TAX 6%', 48], [0.18, 71]), typed(['AFTER 50 MILES', 1], ['TOTAL', 48], [25.18, 71]), typed(['', 1], ['CASH', 48], [30, 71]), typed(['THANK YOU', 1], ['CHANGE', 48], [4.82, 71]),
  ].join('\n').replaceAll('&', '&amp;')}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-02-19', odometer: km(118204), shop: 'Highway 555 Tire & Towing', cost: usd(25.18), jobs: ['tire-pressure'],
      others: ['Flat tire repaired, right rear'], notDone: ['new-tires'], parts: ['Patch/plug combo'], advice: [{ text: 'Retighten the lug nuts after 50 miles' }], car: { make: 'Toyota', model: 'Camry' }, number: '0051772',
    }],
  },
  sheet: { print: 'dots', passes: 1, folds: 'none', paper: '#f7f6ef' },
  shots: { good: { on: 'counter', megapixels: 5 } },
};

const swap = 89;
const store = 65;
const swapTax = cents(store * 0.055);
const winterSwap: PretendPaper = {
  name: 'winter-swap-subaru', size: LETTER,
  css: `
.page { padding: 0.6in 0.65in; font: 10.4pt/14pt 'Calibri', 'Carlito', sans-serif; }
.top { display: flex; justify-content: space-between; align-items: center; } h1 { font: 300 27pt/30pt 'Calibri Light', Carlito; letter-spacing: 3px; color: #24506e; }
.meta { width: 100%; margin: 20px 0; } .meta td { padding: 3px 8px; border: 1px solid #b8c7d3; } .meta td:nth-child(odd) { background: #eaf1f6; width: 17%; }
.list th { border-bottom: 2px solid #24506e; padding: 4px 8px; } .list td { padding: 6px 8px; border-bottom: 1px solid #dbe4ea; vertical-align: top; }
.tot { width: 2.6in; margin: 14px 0 0 auto; } .tot td { padding: 3px 8px; } .tot tr:last-child td { background: #24506e; color: #fff; font-weight: 700; font-size: 12.5pt; }
.memo { margin-top: 26px; border-left: 4px solid #24506e; padding: 4px 12px; }`,
  pages: [`
<div class="top"><h1>FROST LINE TIRE</h1><div class="right">18 Lumber Yard Rd, Birch Hollow, VT 05999<br>802-555-0143 &nbsp; frostlinetire.example</div></div>
<table class="meta">
  <tr><td>Invoice</td><td>FL-25-3390</td><td>Date</td><td>14-NOV-2025</td></tr>
  <tr><td>Customer</td><td>Ingrid Sorensen</td><td>Vehicle</td><td>2020 Subaru Outback, green, GHT 402</td></tr>
  <tr><td>Phone</td><td>802-555-0188</td><td>Odometer</td><td>61,227 mi</td></tr>
</table>
<table class="list">
  <tr><th>Service</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr>
  <tr><td><b>Seasonal changeover</b><br>Took off summer tires, put on customer’s own winter tires (Nokian Hakkapeliitta R5, 225/65R17), balanced all four, set to 35/33 psi, reset tire sensors</td><td class="right">1</td><td class="right">${money(swap)}</td><td class="right">${money(swap)}</td></tr>
  <tr><td><b>Tire hotel</b><br>Summer set washed and stored on shelf C-14 until April 2026</td><td class="right">1</td><td class="right">${money(store)}</td><td class="right">${money(store)}</td></tr>
</table>
<table class="tot"><tr><td>Subtotal</td><td class="right">${money(sum(swap, store))}</td></tr><tr><td>VT tax</td><td class="right">${money(swapTax)}</td></tr><tr><td>Total</td><td class="right">$${money(sum(swap, store, swapTax))}</td></tr></table>
<div class="memo"><b>From the bench:</b> Winter tires are at 7/32, good for this season. Your summer tires are down to 4/32, so let’s talk about new ones in spring. Front brake pads look thin, about 3 mm. Have them checked soon.<br><br>Please come by for a free retorque after 50 to 100 miles.</div>
<div style="position: absolute; bottom: 0.5in; left: 0.65in; color: #567">Paid by check #1182. Thank you, Ingrid!</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-11-14', odometer: km(61227), shop: 'Frost Line Tire', cost: usd(sum(swap, store, swapTax)), jobs: ['tire-swap', 'wheel-balance', 'tire-pressure'],
      others: ['Summer tires stored until April 2026'], notDone: ['new-tires', 'front-pads', 'brake-check'], parts: [],
      advice: [{ text: 'New summer tires in spring, they are down to 4/32', job: 'new-tires' }, { text: 'Front brake pads look thin, about 3 mm', job: 'front-pads' }, { text: 'Free retorque after 50 to 100 miles' }],
      car: { year: '2020', make: 'Subaru', model: 'Outback' }, number: 'FL-25-3390',
    }],
  },
  sheet: { print: 'ink', folds: 'half' },
};

const usedTires: PretendPaper = {
  name: 'used-tires-by-hand', size: [5.5, 8.5],
  css: `
.page { padding: 0.35in 0.4in; font: 8pt/10pt 'Liberation Sans', Arial; color: #35548f; }
.hand { font-family: 'Segoe Script', cursive; color: #15172b; font-size: 13.5pt; line-height: 17pt; }
.top { display: flex; justify-content: space-between; } h1 { font: 700 17pt/20pt 'Liberation Serif', serif; letter-spacing: 2px; }
.line { display: flex; align-items: flex-end; border-bottom: 0.8px solid #35548f; height: 0.36in; gap: 8px; } .line .hand { transform: translateY(3px); white-space: nowrap; }
table { margin-top: 10px; } td, th { border: 0.8px solid #35548f; height: 0.31in; padding: 0 5px; } th { height: 0.2in; text-align: center; font-weight: 400; } td.hand { line-height: 13pt; white-space: nowrap; }`,
  pages: [`
<div class="top"><h1>RECEIPT</h1><div style="font: 700 13pt 'Liberation Mono'; color: #b3262b">No. 418207</div></div>
<div class="line">DATE <span class="hand">8/9/25</span></div>
<div class="line">SOLD TO <span class="hand">Marco V.</span></div>
<div class="line">ADDRESS <span class="hand">Jetta - black</span></div>
<table>
  <tr><th style="width: 13%">QTY</th><th>DESCRIPTION</th><th style="width: 22%">AMOUNT</th></tr>
  <tr><td class="hand center">2</td><td class="hand">used tires 205/55 R16</td><td class="hand right">90.00</td></tr>
  <tr><td class="hand"></td><td class="hand">mount + balance</td><td class="hand right">incl.</td></tr>
  <tr><td class="hand center">1</td><td class="hand">valve stem</td><td class="hand right">4.00</td></tr>
  ${'<tr><td></td><td></td><td></td></tr>'.repeat(5)}
  <tr><td></td><td class="right">TAX</td><td class="hand right">-</td></tr>
  <tr><td></td><td class="right">TOTAL</td><td class="hand right">94.00</td></tr>
</table>
<div class="line" style="margin-top: 8px">RECEIVED BY <span class="hand">J. Ruiz &nbsp; paid cash</span></div>
<div class="hand" style="font-size: 12pt; margin-top: 12px">no refunds! 30 days</div>
<div style="position: absolute; bottom: 0.3in; left: 0.4in; right: 0.4in; text-align: center">RUIZ LLANTAS &nbsp;•&nbsp; NEW &amp; USED &nbsp;•&nbsp; 1140 E CANAL ST &nbsp;•&nbsp; 520-555-0191</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-08-09', shop: 'Ruiz Llantas', cost: usd(94), jobs: ['new-tires', 'wheel-balance'], others: [], parts: ['Used tires 205/55 R16, 2', 'Valve stem'], car: { model: 'Jetta' }, number: '418207',
    }],
  },
  sheet: { print: 'copy', paper: '#f7efb2', folds: 'half' },
};

export const papers = [thermalLube, declinedLube, autoCenter, freeRotation, flatRepair, winterSwap, usedTires];
