import { cents, km, LETTER, money, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const rows = (all: (string | number)[][]) =>
  all.map((row) => `<tr>${row.map((cell) => (typeof cell === 'number' ? `<td class="right">${money(cell)}</td>` : `<td>${cell}</td>`)).join('')}</tr>`).join('');

const plugLabor = cents(2.8 * 118);
const coolLabor = cents(1.2 * 118);
const plugs = cents(6 * 9.85);
const wires = 64.2;
const dexcool = cents(3 * 21.49);
const thermostat = 27.6;
const plugTax = cents(sum(plugs, wires, dexcool, thermostat) * 0.081);
const plugTotal = sum(plugLabor, coolLabor, plugs, wires, dexcool, thermostat, 18.5, plugTax);

const plugsAndCoolant: PretendPaper = {
  name: 'garage-plugs-coolant-torrent', size: LETTER, shots: { bad: { sharper: 1.6 } },
  css: `
.page { padding: 0.5in 0.55in; font: 9.6pt/12.6pt 'Verdana', 'DejaVu Sans', sans-serif; font-size: 8.6pt; }
.top { display: flex; justify-content: space-between; } h1 { font: 700 19pt/23pt 'Constantia', serif; } h2 { font: 700 13pt/16pt 'Constantia', serif; color: #6b1f1f; }
.cols { display: grid; grid-template-columns: 1fr 1.15fr; gap: 14px; margin: 14px 0; } .cols > div { border: 1px solid #888; padding: 7px 9px; } .cols b { display: inline-block; width: 74px; }
.ccc { border-left: 3px solid #6b1f1f; padding: 2px 10px; margin: 8px 0; } .ccc b { display: inline-block; width: 82px; }
th { font-size: 7.6pt; border-bottom: 1px solid #000; padding: 2px 5px; } td { padding: 2.4px 5px; vertical-align: top; } .r th:nth-child(n+4) { text-align: right; } .r td:nth-child(3) { width: 48%; }
.bot { display: flex; justify-content: space-between; margin-top: 16px; } .bot table { width: 2.7in; } .bot tr:last-child td { border-top: 2px solid #000; font-weight: 700; font-size: 10.5pt; padding-top: 5px; }
.note { width: 4.1in; font-size: 7.6pt; line-height: 10.4pt; }`,
  pages: [`
<div class="top"><div><h1>Lopez &amp; Daughter Auto Repair</h1>703 Mesquite St, Ocotillo Flats, AZ 85999<br>(480) 555-0154 &nbsp; Mon to Fri, 7:30 to 5:30</div><div class="right"><h2>Invoice 11906</h2>Written: 09/23/2024<br>Finished: 09/24/2024<br>Page 1 of 1</div></div>
<div class="cols"><div><b>Customer</b>Dana Whitlock<br><b>Address</b>218 N Palo Brea Ln<br><b></b>Ocotillo Flats, AZ 85999<br><b>Phone</b>480-555-0163</div><div><b>Vehicle</b>2008 Pontiac Torrent AWD 3.4L<br><b>VIN</b>${TORRENT_VIN}<br><b>Plate</b>CGR2217 AZ<br><b>Mileage</b>137,481 in &nbsp; 137,486 out</div></div>
<div class="ccc"><b>Complaint</b>Runs rough when cold, engine light flashed twice last week. Customer asks for new spark plugs.<br><b>Cause</b>Cylinder 3 misfire (P0303). Plugs are original and worn, two wires show burn marks. Thermostat stuck open.<br><b>Correction</b>Replaced all six spark plugs and the wire set. Replaced thermostat, drained and refilled cooling system with DEX-COOL 50/50, bled air. Cleared codes, drove 5 miles, no misfire.</div>
<table class="r"><tr><th>Type</th><th>Item</th><th>Description</th><th>Qty / Hrs</th><th>Each</th><th>Total</th></tr>
${rows([
    ['Labor', 'ENG', 'Replace spark plugs and wires, V6', '2.80', 118, plugLabor], ['Part', '41-101', 'Spark plug, iridium, ACDelco', '6', 9.85, plugs], ['Part', '9746RR', 'Plug wire set', '1', wires, wires],
    ['Labor', 'COOL', 'Replace thermostat, flush and fill cooling system', '1.20', 118, coolLabor], ['Part', '15-10570', 'Thermostat with gasket', '1', thermostat, thermostat], ['Part', '10-101', 'DEX-COOL antifreeze, gallon', '3', 21.49, dexcool],
  ])}</table>
<div class="bot"><div class="note"><b>Please think about these next:</b><br>- Serpentine belt has small cracks, good for about 10,000 more miles<br>- Rear struts seep oil<br>- Valve cover gasket sweats, keep an eye on it<br><br>We guarantee parts and labor for 24 months or 24,000 miles. Old parts were shown to the customer. Storage of $35 a day starts three days after we call.</div>
<table>${rows([['Labor', sum(plugLabor, coolLabor)], ['Parts', sum(plugs, wires, dexcool, thermostat)], ['Shop supplies', 18.5], ['Sales tax 8.1% on parts', plugTax], ['Total', plugTotal]])}</table></div>
<div style="margin-top: 14px" class="right">Paid 09/24/2024 with check 2290. Balance $0.00</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2024-09-24', odometer: km(137481), shop: 'Lopez & Daughter Auto Repair', cost: usd(plugTotal),
      jobs: ['spark-plugs', 'coolant'], others: ['Thermostat replaced'], notDone: ['drive-belt'], arguable: ['belt-check'],
      parts: ['Spark plugs ACDelco 41-101, 6', 'Plug wire set 9746RR', 'Thermostat 15-10570', 'DEX-COOL antifreeze 10-101, 3 gal'],
      advice: [{ text: 'Serpentine belt has small cracks, good for about 10,000 more miles', job: 'drive-belt' }, { text: 'Rear struts seep oil' }, { text: 'Valve cover gasket sweats' }],
      vinEnd: TORRENT_VIN.slice(-4), car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '11906',
    }],
  },
  sheet: { print: 'ink', folds: 'letter' },
};

const byHand: PretendPaper = {
  name: 'garage-by-hand-torrent', size: [8.5, 11],
  css: `
.page { padding: 0.45in 0.5in; font: 7.5pt/9.5pt 'Liberation Sans', Arial; color: #2b4a86; }
.hand { font-family: 'Ink Free', cursive; font-weight: 700; color: #14162a; font-size: 17pt; line-height: 19pt; white-space: nowrap; }
.top { display: flex; justify-content: space-between; } h1 { font: 700 20pt/24pt 'Liberation Sans'; }
.f { margin-top: 12px; } .f td { border: 1px solid #2b4a86; height: 0.42in; padding: 1px 5px; vertical-align: top; } .f .hand { display: block; margin-top: -3px; }
.work { margin-top: 10px; } .work th { border: 1px solid #2b4a86; font-weight: 700; padding: 2px; text-align: center; } .work td { border: 1px solid #2b4a86; height: 0.34in; padding: 0 6px; vertical-align: bottom; }
.auth { width: 4.6in; font-size: 6.6pt; line-height: 8pt; }`,
  pages: [`
<div class="top"><div><h1>REPAIR ORDER</h1><b>EARL’S GARAGE</b><br>44 Old Mill Rd, Coyote Wells, AZ 85998<br>Phone 520-555-0106</div><div style="font: 700 17pt 'Liberation Mono'; color: #b3262b">3318</div></div>
<table class="f">
  <tr><td colspan="2">NAME<span class="hand">Dana Whitlock</span></td><td>PHONE<span class="hand">480 555 0163</span></td><td>DATE<span class="hand">12-14-23</span></td></tr>
  <tr><td>YEAR / MAKE<span class="hand">08 Pontiac</span></td><td>MODEL<span class="hand">Torrent</span></td><td>MILEAGE<span class="hand">130,960</span></td><td>LICENSE NO.<span class="hand">CGR2217</span></td></tr>
</table>
<table class="work">
  <tr><th style="width: 8%">QTY</th><th style="width: 42%">PARTS</th><th style="width: 14%">PRICE</th><th style="width: 22%">LABOR</th><th style="width: 14%">CHARGE</th></tr>
  ${[
    ['1', 'battery grp 75, 72 mo', '139.95', 'install battery', '20.00'], ['1', 'headlight bulb H13 L', '18.50', 'replace bulb', '15.00'], ['', '', '', 'check charging, 14.2 V ok', 'n/c'],
    ['', '', '', '', ''], ['', '', '', 'needs front brakes soon', ''], ['', '', '', '', ''], ['', '', '', '', ''], ['', '', '', '', ''], ['', '', '', '', ''], ['', '', '', '', ''],
  ].map((row) => `<tr>${row.map((cell, column) => `<td class="${column === 2 || column === 4 ? 'right' : ''}"><span class="hand">${cell}</span></td>`).join('')}</tr>`).join('')}
</table>
<div style="display: flex; justify-content: space-between; margin-top: 12px">
  <div class="auth">I hereby authorize the above repair work to be done along with the necessary material, and grant you and/or your employees permission to operate the vehicle herein described on streets, highways or elsewhere for the purpose of testing and/or inspection. An express mechanic’s lien is hereby acknowledged on the above vehicle to secure the amount of repairs thereto.<br><br>SIGNED <span class="hand" style="font-family: 'Segoe Script'; font-size: 15pt; border-bottom: 1px solid #2b4a86; padding: 0 30px 0 8px">D. Whitlock</span></div>
  <table style="width: 2.4in"><tr><td style="border: 1px solid #2b4a86; padding: 2px 6px">TOTAL PARTS</td><td class="right" style="border: 1px solid #2b4a86; padding: 0 6px"><span class="hand">158.45</span></td></tr><tr><td style="border: 1px solid #2b4a86; padding: 2px 6px">TOTAL LABOR</td><td class="right" style="border: 1px solid #2b4a86; padding: 0 6px"><span class="hand">35.00</span></td></tr><tr><td style="border: 1px solid #2b4a86; padding: 2px 6px">TAX</td><td class="right" style="border: 1px solid #2b4a86; padding: 0 6px"><span class="hand">12.83</span></td></tr><tr><td style="border: 1px solid #2b4a86; padding: 2px 6px"><b>TOTAL</b></td><td class="right" style="border: 1px solid #2b4a86; padding: 0 6px"><span class="hand">206.28</span></td></tr></table>
</div>
<div class="hand" style="position: absolute; bottom: 0.75in; right: 0.9in; font-size: 24pt; transform: rotate(-7deg); color: #1f3f9c">paid cash</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2023-12-14', odometer: km(130960), shop: 'Earl’s Garage', cost: usd(206.28), jobs: ['battery', 'bulb', 'battery-check'], others: [], notDone: ['front-pads'],
      parts: ['Battery group 75, 72 months', 'Headlight bulb H13, left'], advice: [{ text: 'Needs front brakes soon', job: 'front-pads' }], car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '3318',
    }],
  },
  sheet: { print: 'copy', paper: '#f9ecc0', folds: 'half' },
};

const COURIER = `.page { padding: 0.5in 0.5in; font: 10pt/12pt 'Courier New', monospace; font-weight: 700; } pre { white-space: pre; } h1 { font: 700 17pt/20pt 'Courier New'; text-align: center; } .c { text-align: center; } hr { border: 0; border-top: 1.5px solid #000; margin: 5px 0; } .sum { position: absolute; bottom: 0.55in; left: 0.5in; right: 0.5in; } .sum td, .sum th { border: 1px solid #000; padding: 3px 6px; text-align: right; }`;
const gearLabor = 385;
const gearParts = sum(68.4, 154.35, 31.9, 22.5);
const gearTax = cents(gearParts * 0.0775);
const gearTotal = sum(gearLabor, gearParts, 8, gearTax, -40);

const gearbox: PretendPaper = {
  name: 'garage-transmission-silverado', size: LETTER, css: COURIER,
  pages: [`
<h1>TWIN RIVERS TRANSMISSION</h1><div class="c">4500 LEVEE RD, HOLLOW BEND, MO 63999<br>PHONE 636-555-0181  FAX 636-555-0182</div><br>
<pre>${[
    typed(['WAYNE KOSTER', 0], ['Repair Order #:  58820', 44]), typed(['RR 3 BOX 118', 0], ['Open Date:       04/27/26', 44]), typed(['HOLLOW BEND, MO 63999', 0], ['Completion Date: 04/30/26', 44]), typed(['HOME 636-555-0127', 0], ['Status:          CLOSED', 44]), '',
    typed(['2014 CHEVROLET SILVERADO 1500', 0], ['Odometer In:     164,330', 44]), typed(['5.3L V8 4WD  6L80', 0], ['Odometer Out:    164,341', 44]), typed([`VIN ${vin('3GCUKREC', 'G204881', 'Z')}`, 0], ['License:         7TB-X21', 44]),
  ].join('\n')}</pre><hr>
<pre>LABOR
${[
    typed(['TRANSMISSION SERVICE, DROP PAN, REPLACE FILTER AND FLUID', 2], [185, 76]), typed(['TRANSFER CASE, DRAIN AND FILL', 2], [75, 76]), typed(['FRONT AND REAR DIFFERENTIAL, DRAIN AND FILL', 2], [125, 76]), typed(['SCAN TRANSMISSION, NO CODES. ROAD TEST', 2], ['NO CHARGE', 67]),
  ].join('\n')}

PARTS
${[
    typed(['1   FILTER KIT 6L80 W/ PAN GASKET', 2], [68.4, 62], [68.4, 76]), typed(['7   DEXRON VI SYNTHETIC, QT', 2], [22.05, 62], [154.35, 76]), typed(['2   AUTO TRAK II, QT', 2], [15.95, 62], [31.9, 76]), typed(['2.5 GEAR OIL 75W-85, QT', 2], [9, 62], [22.5, 76]),
  ].join('\n')}

SUBLETS
  NONE

NOTES
  FLUID WAS DARK, NO METAL IN PAN. MAGNET CLEANED. SHIFTS GOOD.
  WIPERS ARE BAD AND LEFT TAIL LAMP IS OUT, TOLD CUSTOMER.
  CHECK FLUID AGAIN AT 194,000 OR IN 3 YEARS.</pre>
<div class="sum">TOTALS INCLUDE A DISCOUNT OF $40.00 (CASH PRICE)<br><br>
<table><tr><th>LABOR</th><th>PARTS</th><th>SUBLET</th><th>WASTE</th><th>TAX</th><th>TOTAL</th><th>PAID</th><th>BALANCE</th></tr>
<tr>${[gearLabor, gearParts, 0, 8, gearTax, gearTotal, gearTotal, 0].map((each) => `<td>$${money(each)}</td>`).join('')}</tr></table></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-04-30', odometer: km(164330), shop: 'Twin Rivers Transmission', cost: usd(gearTotal), jobs: ['transmission-fluid', 'axle-fluid'], others: [], notDone: ['wipers', 'bulb'],
      parts: ['Filter kit 6L80 with pan gasket', 'DEXRON VI synthetic, 7 qt', 'Auto Trak II, 2 qt', 'Gear oil 75W-85, 2.5 qt'],
      advice: [{ text: 'Wipers are bad', job: 'wipers' }, { text: 'Left tail lamp is out', job: 'bulb' }, { text: 'Check the fluid again at 194,000 or in 3 years', job: 'transmission-fluid' }],
      vinEnd: '4881', car: { year: '2014', make: 'Chevrolet', model: 'Silverado 1500' }, number: '58820',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

const diagnosis: PretendPaper = {
  name: 'garage-diagnosis-torrent', size: LETTER, shots: { bad: { sharper: 1.4 } },
  css: `
.page { padding: 0.55in 0.6in; font: 10pt/13.6pt 'Georgia', serif; } .bar { background: #1f3b2d; color: #fff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; } .bar h1 { font: 700 18pt/22pt 'Georgia'; }
.meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 18px; margin: 14px 0; } .meta span { display: block; font: 7pt/9pt 'Liberation Sans'; color: #456; text-transform: uppercase; letter-spacing: 0.6px; }
.job { border-top: 1.4px solid #1f3b2d; padding: 9px 0; } .job b { font-size: 11pt; } .job .right { font-weight: 700; } .flex { display: flex; justify-content: space-between; }
.tot { margin: 16px 0 0 auto; width: 2.6in; } .tot td { padding: 2px 0; } .tot tr:last-child td { border-top: 1.4px solid #000; font-weight: 700; font-size: 12pt; padding-top: 5px; }`,
  pages: [`
<div class="bar"><h1>Lantern Street Garage</h1><div class="right">Coyote Wells, AZ 85998<br>520.555.0129</div></div>
<div class="meta"><div><span>Bill to</span>Dana Whitlock</div><div><span>Car</span>’08 Torrent, white, 3.4</div><div><span>Miles</span>149,870</div><div><span>In</span>January 19, 2026</div><div><span>Done</span>January 20, 2026</div><div><span>Ticket</span>LS-4471</div></div>
<div class="job"><div class="flex"><b>Find out why the engine light is on</b><span class="right">$135.00</span></div>Code P0171, bank 1 too lean. Fuel trims are +22% at idle and near normal at 2,500 rpm, so air gets in behind the throttle. Smoke test shows a leak at the upper intake gasket and a cracked PCV hose. Fuel pressure is fine at 52 psi.</div>
<div class="job"><div class="flex"><b>Replace the cracked PCV hose</b><span class="right">$38.60</span></div>Hose $13.60, labor $25.00. Smoke is less, but the gasket still leaks. Light is off now and will come back.</div>
<div class="job"><b>What we suggest</b><br>Upper intake gasket set, about $420 with labor. While it is apart, clean the throttle body ($40) and put in a new air filter ($28). Not done today, call us when you are ready. This price is good for 30 days.</div>
<table class="tot"><tr><td>Work and parts</td><td class="right">$173.60</td></tr><tr><td>Tax on parts</td><td class="right">$1.10</td></tr><tr><td>Thank you, total</td><td class="right">$174.70</td></tr></table>
<div style="position: absolute; bottom: 0.6in; left: 0.6in; right: 0.6in; font-size: 8.4pt; color: #345">We take cards, checks and Zelle at pay@lanternstreet.example. Our word is good for 12 months or 12,000 miles. If we find the same trouble again, looking is free.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-01-20', odometer: km(149870), shop: 'Lantern Street Garage', cost: usd(174.7), jobs: [], others: ['Engine light diagnosed, P0171, smoke test', 'Cracked PCV hose replaced'], notDone: ['throttle-cleaning', 'air-filter'],
      parts: ['PCV hose'], advice: [{ text: 'Upper intake gasket set, about $420 with labor' }, { text: 'Clean the throttle body, $40', job: 'throttle-cleaning' }, { text: 'New air filter, $28', job: 'air-filter' }],
      car: { year: '2008', model: 'Torrent' }, number: 'LS-4471',
    }],
  },
  sheet: { print: 'laser', folds: 'letter', paper: '#fbf8ee' },
};

const beltKit = 268.4;
const beltLabor = cents(5.4 * 132);
const beltTax = cents(sum(beltKit, 41.8, 36.75) * 0.0625);
const beltTotal = sum(beltKit, beltLabor, 41.8, 36.75, 25, beltTax);
const timing: PretendPaper = {
  name: 'garage-timing-pilot', size: LETTER, shots: { bad: { sharper: 1.8 } },
  css: `
.page { padding: 0.45in 0.5in; font: 8.8pt/11.6pt 'Tahoma', 'DejaVu Sans', sans-serif; } .top { display: grid; grid-template-columns: 1fr 1fr 1fr; align-items: end; } h1 { font: 800 16pt/19pt 'Tahoma'; } .top .center { font: 700 15pt/18pt 'Tahoma'; }
.sheet { border: 1.3px solid #000; margin-top: 10px; } .sheet td { padding: 2px 6px; } .sheet tr.h td { background: #cfd8e6; font-weight: 700; border-top: 1px solid #000; border-bottom: 1px solid #000; }
.two { display: grid; grid-template-columns: 1fr 1fr; } .two > div { padding: 5px 7px; } .two > div + div { border-left: 1px solid #000; }`,
  pages: [`
<div class="top"><div><h1>NORTHSIDE<br>IMPORT CARE</h1></div><div class="center">INVOICE</div><div class="right">815 Foundry Ave<br>Mill City, MA 01999<br>978-555-0166</div></div>
<div class="sheet"><div class="two"><div>Mrs. Abena Osei<br>27 Quarry St Apt 2<br>Mill City, MA 01999<br>Cell: 978-555-0104</div><div>2016 HONDA PILOT EX-L 3.5L V6<br>VIN: ${vin('5FNYF6H5', 'B073319', 'Z')}<br>Tag: 6MA 441 &nbsp; Color: Gray<br>Mileage: 103,842</div></div>
<table>
  <tr class="h"><td>Date in 1/8/2026</td><td>Date out 1/9/2026</td><td>RO 26-0031</td><td class="right">Writer: Tomas</td></tr>
</table>
<table>
  <tr class="h"><td style="width: 58%">Description of work and parts</td><td class="right">Qty</td><td class="right">Price</td><td class="right">Amount</td></tr>
  <tr><td><b>1. 105,000 mile timing belt service</b></td><td></td><td></td><td></td></tr>
  <tr><td>&nbsp; Labor: timing belt, water pump, both idlers, hydraulic tensioner</td><td class="right">5.40</td><td class="right">132.00</td><td class="right">${money(beltLabor)}</td></tr>
  <tr><td>&nbsp; Kit, timing belt and water pump, Aisin TKH-002</td><td class="right">1</td><td class="right">${money(beltKit)}</td><td class="right">${money(beltKit)}</td></tr>
  <tr><td>&nbsp; Drive belt 7PK, while it was off</td><td class="right">1</td><td class="right">41.80</td><td class="right">41.80</td></tr>
  <tr><td>&nbsp; Coolant, Honda Type 2, gallon. New coolant after pump</td><td class="right">1.5</td><td class="right">24.50</td><td class="right">36.75</td></tr>
  <tr><td><b>2. State inspection sticker due 01/26</b></td><td></td><td></td><td></td></tr>
  <tr><td>&nbsp; Customer will do it elsewhere</td><td class="right">0</td><td class="right">35.00</td><td class="right">0.00</td></tr>
  <tr><td style="height: 0.9in"></td><td></td><td></td><td></td></tr>
  <tr class="h"><td>Recommendations</td><td></td><td></td><td></td></tr>
  <tr><td colspan="4">Spark plugs and valve adjustment are due at 105K too, est. $540, customer wants to wait. Next timing belt at 208,000 miles or 1/2033. Transmission fluid looks brown.</td></tr>
</table>
<div class="two" style="border-top: 1px solid #000"><div>All parts new unless marked. Warranty 2 years / 24,000 miles.<br><br>Signature ______________________</div><div><table>
  <tr><td>Labor</td><td class="right">${money(beltLabor)}</td></tr><tr><td>Parts</td><td class="right">${money(sum(beltKit, 41.8, 36.75))}</td></tr><tr><td>Hazmat / supplies</td><td class="right">25.00</td></tr><tr><td>MA sales tax 6.25%</td><td class="right">${money(beltTax)}</td></tr><tr><td><b>Total due</b></td><td class="right"><b>$${money(beltTotal)}</b></td></tr><tr><td>Deposit 1/8/2026</td><td class="right">-300.00</td></tr><tr><td><b>Paid today</b></td><td class="right"><b>$${money(sum(beltTotal, -300))}</b></td></tr>
</table></div></div></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-01-09', odometer: km(103842), shop: 'Northside Import Care', cost: usd(beltTotal), jobs: ['timing-belt', 'drive-belt', 'coolant'], others: [], notDone: ['inspection', 'spark-plugs', 'transmission-fluid'],
      parts: ['Aisin TKH-002 timing belt and water pump kit', 'Drive belt 7PK', 'Honda Type 2 coolant, 1.5 gal'],
      advice: [{ text: 'Spark plugs and valve adjustment due at 105K, est. $540', job: 'spark-plugs' }, { text: 'Next timing belt at 208,000 miles or 1/2033', job: 'timing-belt' }, { text: 'Transmission fluid looks brown', job: 'transmission-fluid' }],
      vinEnd: '3319', car: { year: '2016', make: 'Honda', model: 'Pilot' }, number: '26-0031',
    }],
  },
};

const phoneApp: PretendPaper = {
  name: 'mobile-mechanic-torrent', size: [6, 9.6],
  css: `
.page { padding: 0.45in 0.42in; font: 9.6pt/13pt 'Segoe UI', 'Liberation Sans', Arial; color: #20242b; } .top { display: flex; justify-content: space-between; } h1 { font: 700 15pt/19pt 'Segoe UI'; }
.tag { color: #0b7a53; font-weight: 700; border: 1.4px solid #0b7a53; border-radius: 20px; padding: 1px 12px; display: inline-block; } .gray { color: #69707c; font-size: 8.6pt; }
.meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 16px 0; padding: 12px 0; border-top: 1px solid #dfe3e8; border-bottom: 1px solid #dfe3e8; }
.item { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eef0f3; } .item b { display: block; } .sum { display: flex; justify-content: space-between; padding: 4px 0; } .big { font: 700 14pt/22pt 'Segoe UI'; border-top: 1.4px solid #20242b; margin-top: 4px; padding-top: 7px; }`,
  pages: [`
<div class="top"><div><h1>Wrench on Wheels</h1><div class="gray">Teo Marsh, ASE certified<br>(480) 555-0177<br>teo@wrenchonwheels.example</div></div><div class="right"><b>Invoice</b><br>#0482<br><br><span class="tag">PAID</span></div></div>
<div class="meta"><div><div class="gray">Bill to</div>Dana Whitlock<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</div><div><div class="gray">Issued</div>Jul 30, 2025<div class="gray" style="margin-top: 5px">Due</div>Aug 6, 2025</div></div>
<div class="item"><div><b>Alternator replacement</b><span class="gray">2008 Pontiac Torrent 3.4L. Reman alternator 335-1174, new serpentine belt K060868. Charging 14.3 V after. Done in driveway.</span></div><div>$240.00</div></div>
<div class="item"><div><b>Alternator, reman, lifetime warranty</b><span class="gray">1 x $168.99</span></div><div>$168.99</div></div>
<div class="item"><div><b>Serpentine belt</b><span class="gray">1 x $31.50</span></div><div>$31.50</div></div>
<div class="item"><div><b>Service call</b><span class="gray">12 miles</span></div><div>$25.00</div></div>
<div style="margin: 12px 0 0 auto; width: 2.7in"><div class="sum"><span>Subtotal</span><span>$465.49</span></div><div class="sum"><span>Friend of a friend, 5%</span><span>-$23.27</span></div><div class="sum"><span>Tax</span><span>$0.00</span></div><div class="sum big"><span>Total</span><span>$442.22</span></div><div class="sum gray"><span>Zelle, Jul 30, 2025</span><span>-$442.22</span></div><div class="sum"><b>Balance due</b><b>$0.00</b></div></div>
<div class="gray" style="margin-top: 16px">Note: odometer 145,020. Your battery took a beating while the alternator was dying. If it cranks slow this fall, get it tested. Thanks for the lemonade!</div>
<div class="gray center" style="position: absolute; left: 0; right: 0; bottom: 0.3in">Sent with InvoicePigeon &nbsp;•&nbsp; Page 1 of 1</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-07-30', odometer: km(145020), shop: 'Wrench on Wheels', cost: usd(442.22), jobs: ['drive-belt'], others: ['Alternator replaced'], notDone: ['battery', 'battery-check'],
      parts: ['Reman alternator 335-1174', 'Serpentine belt K060868'], advice: [{ text: 'If it cranks slow this fall, get the battery tested', job: 'battery-check' }], car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '0482',
    }],
  },
  sheet: { print: 'ink' },
};

const mail: PretendPaper = {
  name: 'email-invoice-rav4', size: LETTER, shots: { bad: { sharper: 1.3 } },
  css: `
.page { padding: 0.5in 0.6in; font: 10.4pt/14pt Arial, sans-serif; } .gm { display: flex; justify-content: space-between; border-bottom: 1px solid #999; padding-bottom: 6px; font-size: 9pt; } h1 { font: 700 13pt/18pt Arial; margin: 10px 0 2px; }
.head { font-size: 9pt; line-height: 12pt; border-top: 1px solid #bbb; border-bottom: 1px solid #bbb; padding: 6px 0; margin-bottom: 14px; } .t td, .t th { border: 1px solid #c9c9c9; padding: 5px 8px; } .t th { background: #f3f3f3; } p { margin: 9px 0; }
.foot { position: absolute; left: 0.6in; right: 0.6in; bottom: 0.35in; display: flex; justify-content: space-between; font-size: 7.6pt; color: #333; }`,
  pages: [`
<div class="gm"><b>PigeonMail</b><span>Gloria Benavides &lt;gloria.b@mail.example&gt;</span></div>
<h1>Your car is ready + invoice 7215</h1><div style="font-size: 9pt">1 message</div>
<div class="head"><div style="display: flex; justify-content: space-between"><b>Harbor Lane Auto &lt;desk@harborlaneauto.example&gt;</b><span>Wed, Apr 15, 2026 at 4:52 PM</span></div>To: gloria.b@mail.example</div>
<p>Hi Gloria,</p><p>your <b>2018 Toyota RAV4</b> is ready. You can pick it up until 6 today or from 8 tomorrow. The key is at the desk. Here is what we did at <b>71,905 miles</b>:</p>
<table class="t"><tr><th>What</th><th>Parts</th><th>Labor</th><th>Sum</th></tr>
<tr><td>New rear brake pads, rotors resurfaced</td><td class="right">$64.10</td><td class="right">$150.00</td><td class="right">$214.10</td></tr>
<tr><td>Cabin air filter</td><td class="right">$22.80</td><td class="right">$0.00</td><td class="right">$22.80</td></tr>
<tr><td>Brake fluid flushed, DOT 3</td><td class="right">$14.00</td><td class="right">$75.00</td><td class="right">$89.00</td></tr>
<tr><td>Brakes and front end inspected</td><td class="right"></td><td class="right">free</td><td class="right">$0.00</td></tr>
<tr><td colspan="3" class="right">Tax (7%, parts only)</td><td class="right">$7.06</td></tr><tr><td colspan="3" class="right"><b>Please pay</b></td><td class="right"><b>$332.96</b></td></tr></table>
<p>The front pads have about 40% left, so they can wait until fall. Your registration runs out in May, don’t forget it!</p>
<p>You can pay here: https://pay.harborlaneauto.example/7215 or at the desk.</p><p>Thanks for trusting us,<br>Mei at Harbor Lane Auto<br>2 Harbor Ln, Port Marlow, NC 28599 | 252-555-0148</p>
<p style="font-size: 8.4pt; color: #555">On Mon, Apr 13, 2026 at 9:03 AM Gloria Benavides wrote:<br>&gt; Good morning, it squeals when I brake. Can I bring it on Wednesday? It was $189 last time for the front, back in 2023 at 48,000 miles.</p>
<div class="foot"><span>https://mail.pigeon.example/mail/u/0/?ik=5e1&amp;view=pt&amp;search=all</span><span>4/16/26, 7:40 AM &nbsp; 1/1</span></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-04-15', odometer: km(71905), shop: 'Harbor Lane Auto', cost: usd(332.96), jobs: ['rear-pads', 'cabin-filter', 'brake-fluid', 'brake-check', 'chassis-check'], others: [], notDone: ['front-pads', 'registration'],
      parts: ['Rear brake pads', 'Cabin air filter', 'Brake fluid DOT 3'], advice: [{ text: 'Front pads have about 40% left, they can wait until fall', job: 'front-pads' }, { text: 'Registration runs out in May', job: 'registration' }],
      car: { year: '2018', make: 'Toyota', model: 'RAV4' }, number: '7215',
    }],
  },
  sheet: { print: 'ink', folds: 'none' },
};

export const papers = [plugsAndCoolant, byHand, gearbox, diagnosis, timing, phoneApp, mail];
