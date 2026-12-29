// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, km, LETTER, money, sum, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };

const depotParts = sum(74.9, 41.2, 27.6, 8.15);
const depotLabor = cents(2.6 * 118);
const depotTax = cents(sum(depotParts, 9.5) * 0.081);
const depotTotal = sum(depotParts, depotLabor, 9.5, depotTax);
const depot: PretendPaper = {
  name: 'garage-two-columns-torrent', size: LETTER, shots: { bad: { sharper: 1.4 } },
  css: `.page { padding: 0.45in 0.5in; font: 10pt/13.4pt 'Palatino Linotype', 'Liberation Serif', serif; background: #fffdf6; } .h { text-align: center; border: 3px double #5a2a1b; padding: 8px; } h1 { font: 700 22pt/26pt 'Palatino Linotype'; color: #5a2a1b; } .i { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.3in; margin: 12px 0; } .i div { border-bottom: 1px solid #b99; } .two { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #5a2a1b; min-height: 3.6in; } .two > div { padding: 6px 10px; } .two > div:first-child { border-right: 1px solid #5a2a1b; } h3 { font: 700 10pt/14pt 'Palatino Linotype'; text-align: center; border-bottom: 1px solid #5a2a1b; margin-bottom: 5px; } .t { width: 2.8in; margin: 12px 0 0 auto; } .t td { padding: 2px 4px; }`,
  pages: [`
<div class="h"><h1>The Old Depot Garage</h1>112 Rail Spur, Coyote Wells, Arizona 85998 &nbsp;&bull;&nbsp; Tel. 520-555-0137</div>
<div class="i"><div>Customer: Dana Whitlock</div><div>Repair order: 5-1187</div><div>Phone: 480-555-0163</div><div>Date in: Oct. 12, 2022</div><div>Car: 2008 Pontiac Torrent, 6 cyl., AWD</div><div>Date out: Oct. 14, 2022</div><div>Serial no.: ${TORRENT_VIN}</div><div>Mileage: 120,455</div></div>
<div class="two"><div><h3>What the car needed</h3><p>Drips on the floor after every drive, whining from the belt side.</p><p style="margin-top: 8px">The water pump was leaking at its shaft. We put in a new pump with a new gasket, a new serpentine belt, because the old one was soaked, and filled the system with fresh DEX-COOL. Bled the air out at both screws. Pressure held at 15 pounds for half an hour.</p><p style="margin-top: 8px">Labor: 2.6 hours at $118.00</p><p style="margin-top: 8px"><i>Also seen:</i> a small oil leak at the front cover, nothing to do yet. Horn is weak.</p></div>
<div><h3>Parts</h3><table><tr><td>Water pump, Gates 43528</td><td class="right">74.90</td></tr><tr><td>Belt K060868</td><td class="right">41.20</td></tr><tr><td>DEX-COOL, 2 gal.</td><td class="right">27.60</td></tr><tr><td>Gasket sealer, clamps</td><td class="right">8.15</td></tr></table></div></div>
<table class="t"><tr><td>Parts</td><td class="right">${money(depotParts)}</td></tr><tr><td>Labor</td><td class="right">${money(depotLabor)}</td></tr><tr><td>Rags, disposal</td><td class="right">9.50</td></tr><tr><td>Tax</td><td class="right">${money(depotTax)}</td></tr><tr style="border-top: 1px solid #5a2a1b"><td><b>Amount due</b></td><td class="right"><b>$ ${money(depotTotal)}</b></td></tr></table>
<p style="margin-top: 20px"><b>Paid in full</b> 10/14/22, card. Water pump guaranteed until October 2024 or 24,000 miles. Look at the coolant level after 500 miles.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2022-10-14', odometer: km(120455), shop: 'The Old Depot Garage', cost: usd(depotTotal), jobs: ['coolant', 'drive-belt'], others: ['Water pump replaced'], arguable: ['cooling-check'], notDone: ['timing-belt'], parts: ['Water pump Gates 43528', 'Belt K060868', 'DEX-COOL, 2 gal'],
      advice: [{ text: 'Small oil leak at the front cover' }, { text: 'Horn is weak' }, { text: 'Look at the coolant level after 500 miles' }], vinEnd: '0417', car: TORRENT, number: '5-1187',
    }],
  },
};

const marsh: PretendPaper = {
  name: 'garage-carbon-copy-torrent', size: [5.6, 8.5],
  css: `.page { padding: 0.3in 0.35in; font: 7.4pt/9.4pt Arial; color: #1e3f8a; } .w { font: 700 13pt/15pt 'Segoe Print', cursive; color: #14204e; white-space: nowrap; } h1 { font: 900 15pt/18pt Arial; } table { margin-top: 8px; } td { border: 0.8px solid #1e3f8a; padding: 1px 5px; vertical-align: top; height: 0.32in; } .n td { height: 0.36in; vertical-align: middle; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><div><h1>JOB TICKET</h1><b>J. MARSH, MECHANIC</b><br>Yucca Trail 9, Dry River AZ &nbsp; (520) 555-0119</div><div style="font: 700 14pt Arial; color: #b3202c">08816</div></div>
<table><tr><td colspan="2">NAME<br><span class="w">D. Whitlock</span></td><td>DATE<br><span class="w">Sept 8 / 23</span></td></tr><tr><td>MAKE<br><span class="w">Pontiac</span></td><td>MODEL<br><span class="w">Torrent AWD</span></td><td>MILES<br><span class="w">128 610</span></td></tr></table>
<table class="n"><tr><td class="w">rear end: drain, refill, 1 qt</td><td class="w right" style="width: 0.9in">45</td></tr><tr><td class="w">xfer case: same, Versatrak</td><td class="w right">60</td></tr><tr><td class="w">greased doors, hood latch</td><td class="w right">-</td></tr><tr><td class="w">2 bottles of fluid</td><td class="w right">38.50</td></tr><tr><td class="w">front trans oil looks ok</td><td></td></tr><tr><td></td><td></td></tr><tr><td></td><td></td></tr></table>
<table style="width: 2.2in; margin-left: auto"><tr><td>TAX</td><td class="w right">3.12</td></tr><tr><td>TOTAL</td><td class="w right">146.62</td></tr></table>
<div style="margin-top: 12px">RECEIVED BY <span class="w">Jim</span> &nbsp;&nbsp;&nbsp; <span class="w" style="display: inline-block; transform: rotate(-5deg)">Paid 9/8</span></div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2023-09-08', odometer: km(128610), shop: 'J. Marsh, Mechanic', cost: usd(146.62), jobs: ['axle-fluid', 'hinges'], others: [], notDone: ['transmission-fluid'], parts: ['Versatrak fluid, 2 bottles'], car: { make: 'Pontiac', model: 'Torrent' }, number: '08816' }],
  },
  sheet: { print: 'copy', paper: '#f8efb4', folds: 'half' },
};

const drums: PretendPaper = {
  name: 'garage-handwritten-ranger', size: [8.5, 11],
  css: `.page { padding: 0.55in 0.6in; font: 9pt/12pt 'Liberation Sans', Arial; } .w { font: 17pt/21pt 'MV Boli', cursive; color: #1a2c7c; } h1 { font: 700 20pt/24pt 'Liberation Serif', serif; } .l { border-bottom: 1px solid #888; min-height: 0.36in; display: flex; justify-content: space-between; align-items: flex-end; } .l small { font-size: 8pt; color: #444; margin-right: 8px; white-space: nowrap; } .row { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.3in; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><div><h1>TOWNSEND &amp; SON AUTO</h1>rear of 14 Mill St, Birch Hollow VT &nbsp; 802-555-0163</div><div class="right">BILL</div></div>
<div class="row" style="margin-top: 16px"><div class="l"><small>To</small><span class="w" style="flex: 1">Ed Pruitt</span></div><div class="l"><small>Date</small><span class="w" style="flex: 1">11 / 20 / 25</span></div><div class="l"><small>Car</small><span class="w" style="flex: 1">02 Ranger 4x4</span></div><div class="l"><small>Miles</small><span class="w" style="flex: 1">187,9xx</span></div></div>
<div style="margin-top: 20px"><div class="l"><span class="w">Rear brake shoes, both sides</span><span class="w">46.-</span></div><div class="l"><span class="w">2 wheel cylinders (were wet)</span><span class="w">38.-</span></div><div class="l"><span class="w">1 drum, L</span><span class="w">52.-</span></div><div class="l"><span class="w">new brake fluid, bled all 4</span><span class="w">15.-</span></div><div class="l"><span class="w">labor 3 h</span><span class="w">210.-</span></div><div class="l"><span class="w">adjusted parking brake</span><span class="w">free</span></div><div class="l"><span></span></div><div class="l"><span class="w">tax</span><span class="w">9.06</span></div><div class="l"><span class="w" style="font-size: 20pt">Total</span><span class="w" style="font-size: 20pt; text-decoration: underline">370.06</span></div></div>
<p class="w" style="margin-top: 26px">Frame is rusty behind the cab. Get it coated before winter! Front pads half gone.</p><p class="w" style="margin-top: 20px; transform: rotate(-3deg); width: 3in">Thanks Ed, Roy</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-11-20', shop: 'Townsend & Son Auto', cost: usd(370.06), jobs: ['rear-pads', 'brake-fluid'], others: ['Parking brake adjusted'], notDone: ['underbody', 'front-pads'], parts: ['Rear brake shoes', 'Wheel cylinders, 2', 'Drum, left'],
      advice: [{ text: 'Frame is rusty behind the cab, get it coated before winter', job: 'underbody' }, { text: 'Front pads half gone', job: 'front-pads' }], car: { year: '2002', make: 'Ford', model: 'Ranger' },
    }],
  },
  sheet: { print: 'ink' },
};

const blue: [string, string, string, string, number][] = [
  ['0001', 'Engine oil service', 'LL-01 5W-30, 6.9 qt, filter kit HU 816 x', '0.7', 162.4],
  ['0002', 'Microfilter, set of two', 'Mann CU 8430-2, charcoal', '0.3', 98.2],
  ['0003', 'Brake fluid, every 2 years', 'ATE DOT 4, 1 liter, bled at all wheels', '1.0', 154.9],
  ['0004', 'Air filter element', 'Mann C 25 114', '0.2', 61.75],
  ['0005', 'Oil filter housing gasket', 'Was seeping onto the belt. Belt is dry, stays.', '2.4', 389],
];
const blueSum = sum(...blue.map(([, , , , price]) => price));
const blueTax = cents(blueSum * 0.0625);
const bmw: PretendPaper = {
  name: 'garage-specialist-bmw', size: LETTER, shots: { bad: { sharper: 1.5 } },
  css: `.page { padding: 0.6in 0.65in; font: 9.6pt/13pt 'Franklin Gothic Medium', 'Liberation Sans', Arial; font-weight: 400; } .top { display: flex; justify-content: space-between; } h1 { font: 400 25pt/28pt 'Franklin Gothic Medium'; } h1 span { color: #0a5fa8; } .k { display: grid; grid-template-columns: repeat(4, 1fr); margin: 20px 0 14px; gap: 10px; } .k small { display: block; color: #0a5fa8; font-size: 7.6pt; } th { font-weight: 400; color: #0a5fa8; font-size: 7.8pt; border-bottom: 2px solid #0a5fa8; padding: 4px 4px; } td { padding: 6px 4px; border-bottom: 1px solid #cfd8e0; vertical-align: top; } td small { display: block; color: #555; font-size: 8.2pt; line-height: 11pt; } .t { width: 2.7in; margin: 12px 0 0 auto; } .t td { padding: 3px 4px; }`,
  pages: [`
<div class="top"><h1>Blau <span>&amp;</span> Weiss</h1><div class="right">Independent service for Bavarian cars<br>300 Foundry Ave, Mill City, MA 01999<br>978.555.0104</div></div>
<div class="k"><div><small>Invoice</small>26-0914-03</div><div><small>Invoice date</small>14 Sep 2026</div><div><small>Your car came</small>11 Sep 2026</div><div><small>Advisor</small>Ute</div><div><small>Owner</small>Farid Haddad</div><div><small>Car</small>BMW 328i xDrive, 2016</div><div><small>Chassis</small>${vin('WBA8E3G5', 'NT41963', 'Z').slice(-7)}</div><div><small>Odometer</small>88,014 mi</div></div>
<table><tr><th>Pos.</th><th>What</th><th class="right">Hours</th><th class="right">Labor and parts</th></tr>${blue.map(([position, what, detail, hours, price]) => `<tr><td>${position}</td><td>${what}<small>${detail}</small></td><td class="right">${hours}</td><td class="right">${money(price)}</td></tr>`).join('')}</table>
<table class="t"><tr><td>Net</td><td class="right">${money(blueSum)}</td></tr><tr><td>MA tax on parts</td><td class="right">${money(blueTax)}</td></tr><tr><td style="font-size: 13pt; line-height: 18pt">Total USD</td><td class="right" style="font-size: 13pt; line-height: 18pt">${money(sum(blueSum, blueTax))}</td></tr></table>
<p style="margin-top: 20px">Service indicator set back for oil and brake fluid. Vehicle check: front discs near the limit (22.6 mm, minimum 22.4 mm). We would do discs and pads in front at the next visit, about $690. Spark plugs are due at 100,000 miles.</p>
<p style="margin-top: 10px">Please transfer within 10 days or pay when you pick up your car. Paid 14 Sep 2026, Amex 1002.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-09-14', odometer: km(88014), shop: 'Blau & Weiss', cost: usd(sum(blueSum, blueTax)), jobs: ['oil', 'cabin-filter', 'brake-fluid', 'air-filter'], others: ['Oil filter housing gasket replaced'], arguable: ['look-over', 'brake-check'], notDone: ['front-pads', 'spark-plugs', 'drive-belt'],
      parts: ['LL-01 5W-30, 6.9 qt', 'HU 816 x', 'Mann CU 8430-2', 'ATE DOT 4, 1 liter', 'Mann C 25 114'], advice: [{ text: 'Discs and pads in front at the next visit, about $690', job: 'front-pads' }, { text: 'Spark plugs are due at 100,000 miles', job: 'spark-plugs' }],
      vinEnd: '1963', car: { year: '2016', make: 'BMW', model: '328i' }, number: '26-0914-03',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

const watt = [189, 34.8, 129, 249, 65];
const wattTax = cents(sum(34.8, 249) * 0.0775);
const wattTotal = sum(...watt, wattTax, -25);
const prius: PretendPaper = {
  name: 'garage-hybrid-prius', size: LETTER, shots: { bad: { sharper: 1.8 } },
  css: `.page { padding: 0.5in 0.6in; font: 9.6pt/14pt 'Century Gothic', 'Rubik', sans-serif; font-size: 8.8pt; } .h { display: flex; justify-content: space-between; align-items: flex-end; } h1 { font: 700 21pt/24pt 'Century Gothic', 'Rubik'; color: #1d7d4f; } .card { background: #eef7f1; border-radius: 12px; padding: 10px 14px; margin-top: 14px; } .q { display: flex; justify-content: space-between; border-bottom: 1px solid #cfe5d8; padding: 6px 0; gap: 0.3in; } .q small { display: block; font-size: 7.6pt; line-height: 11pt; color: #456; } .q b { white-space: nowrap; }`,
  pages: [`
<div class="h"><div><h1>kilowatt garage</h1>hybrids and electric cars since 2011</div><div class="right">2218 Alder Street, Port Marlow, NC 28599<br>hello@kilowattgarage.example</div></div>
<div class="card" style="display: grid; grid-template-columns: 1fr 1fr"><div>For <b>Noor Rahimi</b><br>2015 Toyota Prius Three<br>Odometer 131,077<br>License RBT 5518</div><div>Invoice <b>KG 3107</b><br>Friday, October 2, 2026<br>VIN ends in 0C 2281<br>Paid with bank transfer</div></div>
<div style="margin-top: 14px"><div class="q"><span>Inverter coolant exchange<small>Old fluid out, vacuum fill with pink SLLC. The electric pump runs quietly.</small></span><b>$189.00</b></div><div class="q"><span>Toyota SLLC, 1 gallon<small>00272-SLLC2</small></span><b>$34.80</b></div><div class="q"><span>High voltage battery fan<small>Took the fan out, removed pet hair, cleaned the filter screen. Cells within 0.2 volts.</small></span><b>$129.00</b></div><div class="q"><span>12 volt battery in the hatch<small>AGM S46B24R, 45 Ah. The old one had 38 % left.</small></span><b>$249.00</b></div><div class="q"><span>Putting it in and saving the radio code</span><b>$65.00</b></div><div class="q"><span>Newsletter bonus</span><b>-$25.00</b></div><div class="q"><span>Tax on parts, 7.75 %</span><b>$${money(wattTax)}</b></div><div class="q" style="font-size: 13pt; border: 0"><span>Total</span><b>$${money(wattTotal)}</b></div></div>
<div class="card"><b>What we would do next</b><br>Engine coolant in about a year or at 140,000 miles. Brakes are like new, regeneration does most of the work. Your key says low battery now and then: a CR2032 from any drugstore will fix it.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-10-02', odometer: km(131077), shop: 'Kilowatt Garage', cost: usd(wattTotal), jobs: ['hybrid-coolant', 'battery'], others: ['High voltage battery fan cleaned'], arguable: ['battery-check', 'brake-check'], notDone: ['coolant', 'key-battery'], parts: ['Toyota SLLC, 1 gal', 'AGM S46B24R'],
      advice: [{ text: 'Engine coolant in about a year or at 140,000 miles', job: 'coolant' }, { text: 'A new CR2032 for the key', job: 'key-battery' }], vinEnd: '2281', car: { year: '2015', make: 'Toyota', model: 'Prius' }, number: 'KG 3107',
    }],
  },
};

const phone: PretendPaper = {
  name: 'garage-text-message-malibu', size: [4.4, 8.9],
  css: `.page { padding: 0.25in 0.2in; font: 10pt/13.6pt 'Segoe UI', Arial; background: #f4f4f6; } .t { display: flex; justify-content: space-between; font-size: 8.4pt; color: #333; } .w { text-align: center; margin: 8px 0 12px; color: #555; font-size: 8.6pt; line-height: 11.6pt; } .m { background: #fff; border-radius: 16px; padding: 8px 12px; margin: 0 0.35in 8px 0; } .me { background: #1a7f4b; color: #fff; margin: 0 0 8px 0.9in; } .m table { font-size: 9.4pt; }`,
  pages: [`
<div class="t"><b>4:18</b><span>LTE &nbsp; 61%</span></div><div class="w"><b style="font-size: 11pt; color: #000">Ray’s Mobile Auto</b><br>+1 912-555-0148<br>Tue, Jun 9, 4:02 PM</div>
<div class="m">Hey Keisha the Malibu is done. Here is your receipt:</div>
<div class="m"><b>Receipt 318, June 9 2026</b><br>2013 Chevy Malibu 2.5L, 119,200 mi<table style="margin-top: 4px"><tr><td>4 coils + 4 plugs, put in</td><td class="right">$140</td></tr><tr><td>Parts (Delphi, ACDelco)</td><td class="right">$186.40</td></tr><tr><td>Trip</td><td class="right">$20</td></tr><tr><td><b>Total</b></td><td class="right"><b>$346.40</b></td></tr></table>Paid by Zelle. No tax.</div>
<div class="m">Misfire code P0302 is gone. Your left low beam is out too, I didn’t have the H11 with me</div><div class="m me">Thank you!! Can you do it Saturday?</div><div class="m">Sure, $25 with the bulb. Also you are 1 qt low on oil, I topped it up</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-06-09', odometer: km(119200), shop: 'Ray’s Mobile Auto', cost: usd(346.4), jobs: ['spark-plugs', 'oil-top-up'], others: ['4 ignition coils replaced'], notDone: ['bulb', 'oil'], parts: ['Delphi coils, 4', 'ACDelco plugs, 4'], advice: [{ text: 'Left low beam is out, $25 with the bulb', job: 'bulb' }], car: { year: '2013', make: 'Chevrolet', model: 'Malibu' }, number: '318',
    }],
  },
  sheet: { print: 'ink', folds: 'none' },
};

export const papers = [depot, marsh, drums, bmw, prius, phone];
