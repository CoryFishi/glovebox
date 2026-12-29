import { cents, km, LEGAL, LETTER, money, onOnePage, slip, stack, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';
import { papers as dealers } from './dealers.ts';
import { papers as first } from './first.ts';
import { papers as garages } from './garages.ts';
import { papers as sheets } from './sheets.ts';
import { papers as stores } from './stores.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const CIVIC_VIN = vin('2HGFE4F8', 'H301294');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };
const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

const repaired = 1947.06;
const bodyBill: PretendPaper = {
  name: 'body-shop-bill-civic', size: LETTER,
  css: `.page { padding: 0.5in 0.6in; font: 9.6pt/13pt Arial, sans-serif; } h1 { font: 700 15pt/19pt Arial; color: #8a4b22; } .top { display: flex; justify-content: space-between; border-bottom: 2px solid #8a4b22; padding-bottom: 8px; } .g { display: grid; grid-template-columns: 1fr 1fr; margin: 12px 0; } td, th { padding: 3px 6px; } th { background: #f0e4da; } .s { width: 3.6in; margin: 10px 0 0 auto; } .s td { border-bottom: 1px solid #ddd; } .s .b td { font-weight: 700; border-bottom: 2px solid #000; }`,
  pages: [`
<div class="top"><div><h1>COPPER STATE COLLISION</h1>3355 E Rim Rock Pkwy, Ocotillo Flats, AZ 85999<br>(480) 555-0145</div><div class="right"><b>FINAL BILL</b><br>Job 6618<br>Arrived 10/19/2026<br>Delivered 10/23/2026</div></div>
<div class="g"><div><b>Dana Whitlock</b><br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</div><div>2026 Honda Civic Sport Hybrid, gray, 7KZ4T1<br>VIN ${CIVIC_VIN}<br>Mileage in 9,391, out 9,394</div></div>
<div>Claim 26-1009-882 with Cholla Mutual Insurance, adjuster Ben Tully</div>
<table style="margin-top: 10px"><tr><th>What we did</th><th class="right">Amount</th></tr>
<tr><td>Rear bumper cover replaced and painted, new energy absorber and right reflector</td><td class="right">1,014.60</td></tr><tr><td>Right quarter panel repaired and blended</td><td class="right">482.40</td></tr><tr><td>Supplement 1: bumper bracket, right side, found broken after teardown</td><td class="right">74.18</td></tr><tr><td>Scan before and after, blind spot sensor calibrated</td><td class="right">247.00</td></tr><tr><td>Paint materials, hazardous waste</td><td class="right">63.88</td></tr><tr><td>Hand wash, vacuum</td><td class="right">no charge</td></tr></table>
<table class="s"><tr><td>Subtotal</td><td class="right">1,882.06</td></tr><tr><td>Sales tax</td><td class="right">65.00</td></tr><tr class="b"><td>Total cost of repairs</td><td class="right">${money(repaired)}</td></tr><tr><td>Paid by insurance, check 88120</td><td class="right">-${money(repaired - 500)}</td></tr><tr><td>Deductible, paid by customer 10/23/2026</td><td class="right">-500.00</td></tr><tr class="b"><td>Balance</td><td class="right">0.00</td></tr></table>
<p style="margin-top: 22px">Lifetime guarantee on paint and body work for as long as you own the car. Don’t wax the new paint for 60 days, and no automatic car wash for 14 days.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-10-23', odometer: km(9391), shop: 'Copper State Collision', cost: usd(500), jobs: [], others: ['Rear bumper cover replaced and painted', 'Right quarter panel repaired', 'Blind spot sensor calibrated'],
      parts: ['Rear bumper cover', 'Energy absorber', 'Right reflector', 'Bumper bracket'], advice: [{ text: 'Don’t wax the new paint for 60 days' }], vinEnd: '1294', car: CIVIC, number: '6618',
    }],
  },
  shots: { usual: { turned: 90 }, bad: { sharper: 1.3 } },
};

const detailing: PretendPaper = {
  name: 'detailing-civic', size: [5, 7.6],
  css: `.page { padding: 0.35in; font: 10pt/14pt 'Segoe UI', Arial; color: #222; text-align: center; } .big { font: 300 29pt/38pt 'Segoe UI Light', 'Segoe UI'; } .r { display: flex; justify-content: space-between; text-align: left; padding: 5px 0; border-bottom: 1px solid #ececec; } .r small { display: block; color: #777; font-size: 8pt; line-height: 11pt; } .gray { color: #777; font-size: 8.6pt; line-height: 12pt; }`,
  pages: [`
<b style="font-size: 13pt">Shine Theory Mobile Detailing</b><div class="big">$228.00</div>
<div class="r"><span>Full detail, small sedan<small>Hand wash, clay bar, ceramic spray wax, wheels, undercarriage rinse</small></span><span>$149.00</span></div><div class="r"><span>Interior shampoo<small>Seats, carpets, trunk</small></span><span>$59.00</span></div><div class="r"><span>First time customer</span><span>-$20.00</span></div><div class="r"><b>Subtotal</b><b>$188.00</b></div><div class="r"><span>Tip</span><span>$40.00</span></div><div class="r"><b>Total</b><b>$228.00</b></div><div class="r"><span>Visa 4408 (tap)</span><span>$228.00</span></div>
<div class="gray" style="margin-top: 14px">Jul 12 2026 at 1:47 PM &nbsp; #QX7e<br>Auth code 06611C<br>Shine Theory Mobile Detailing, (480) 555-0132<br><br>“Civic, gray. Thanks Dana! Next wax in about 4 months.”</div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2026-07-12', shop: 'Shine Theory Mobile Detailing', cost: usd(228), jobs: ['underbody'], others: ['Full detail with hand wash, clay bar and wax', 'Interior shampoo'], advice: [{ text: 'Next wax in about 4 months' }], car: { model: 'Civic' }, number: 'QX7e' }],
  },
  sheet: { print: 'ink', folds: 'none' },
  shots: { usual: { turned: 270, tagged: true } },
};

const windshield: PretendPaper = {
  name: 'windshield-torrent', size: LETTER,
  css: `.page { padding: 0.5in; font: 9.4pt/12.8pt 'Trebuchet MS', 'Liberation Sans', Arial; } .bar { height: 14px; background: linear-gradient(90deg, #1b7fa8, #7fd0e6); margin-bottom: 12px; } h1 { font: 700 18pt/22pt 'Trebuchet MS'; color: #1b7fa8; } .q { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin: 14px 0; } .q div { border-top: 2px solid #1b7fa8; padding-top: 4px; } td, th { border-bottom: 1px solid #cfe3ea; padding: 4px 6px; } th { color: #1b7fa8; }`,
  pages: [`
<div class="bar"></div><div style="display: flex; justify-content: space-between"><div><h1>ClearPath Auto Glass</h1>Mobile unit 6, Coyote Wells, AZ &nbsp; 520-555-0195</div><div class="right">WORK ORDER / INVOICE<br><b>CP-0098120</b><br>Install date: 22-Apr-2026</div></div>
<div class="q"><div><b>Customer</b><br>Whitlock, Dana<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</div><div><b>Vehicle</b><br>2008 Pontiac Torrent 4 Door Utility<br>${TORRENT_VIN}<br>Mileage: not recorded</div><div><b>Insurance</b><br>Cholla Mutual, comprehensive<br>Referral 5120417<br>Deductible: $0.00 (full glass)</div></div>
<table><tr><th>Part</th><th>Description</th><th class="right">List</th><th class="right">Net</th></tr><tr><td>DW01658 GTY</td><td>Windshield, solar, green tint, third visor frit</td><td class="right">412.60</td><td class="right">206.30</td></tr><tr><td>LABOR</td><td>Remove and install windshield, 2.8 hrs</td><td class="right"></td><td class="right">140.00</td></tr><tr><td>KIT</td><td>Urethane, primer, dam. 60 minute drive away time</td><td class="right"></td><td class="right">39.95</td></tr><tr><td>WIPER 24/19</td><td>New wiper blades, set. Offered, customer said no</td><td class="right">34.00</td><td class="right">0.00</td></tr></table>
<table style="width: 3in; margin: 12px 0 0 auto"><tr><td>Subtotal</td><td class="right">386.25</td></tr><tr><td>Tax</td><td class="right">19.95</td></tr><tr><td>Total</td><td class="right">406.20</td></tr><tr><td>Billed to insurance</td><td class="right">-406.20</td></tr><tr><td><b>CUSTOMER OWES</b></td><td class="right"><b>$0.00</b></td></tr></table>
<p style="margin-top: 22px">Leave the tape on for 24 hours. Leave one window open a little for two days. Don’t wash the car under high pressure for 48 hours. Old damage: long crack from a stone, passenger side.</p><p style="margin-top: 14px">Installer 4471, Lamar. Safe to drive after 11:35 AM. Lifetime warranty against leaks.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-04-22', shop: 'ClearPath Auto Glass', cost: usd(0), jobs: [], others: ['Windshield replaced'], notDone: ['wipers'], parts: ['Windshield DW01658 GTY'], advice: [{ text: 'New wiper blades offered, customer said no', job: 'wipers' }], vinEnd: '0417', car: TORRENT, number: 'CP-0098120',
    }],
  },
  shots: { usual: { turned: 180 }, bad: { sharper: 1.5 } },
};

const tow: PretendPaper = {
  name: 'tow-torrent', size: [5.5, 8.5],
  css: `.page { padding: 0.35in 0.4in; font: 8pt/10.6pt 'Liberation Sans', Arial; color: #7a1f1f; } h1 { font: 700 15pt/18pt 'Liberation Serif', serif; text-align: center; } .hand { font: 700 13.5pt/15pt 'Ink Free', cursive; color: #1a1f45; white-space: nowrap; } td { border: 0.8px solid #7a1f1f; padding: 1px 5px; height: 0.4in; vertical-align: top; } table { margin-top: 9px; } .m td { height: 0.3in; vertical-align: middle; }`,
  pages: [`
<h1>SAGUARO TOWING &amp; RECOVERY</h1><div class="center">24 HOURS &nbsp; 520-555-0123 &nbsp; PO BOX 118, COYOTE WELLS, AZ 85998</div><div style="text-align: right; font: 700 12pt 'Liberation Mono'">No. 70331</div>
<table><tr><td>DATE<br><span class="hand">7/29/25</span></td><td>TIME<br><span class="hand">9:40 pm</span></td><td colspan="2">REQUESTED BY<br><span class="hand">owner</span></td></tr><tr><td colspan="2">NAME<br><span class="hand">Whitlock</span></td><td colspan="2">PHONE<br><span class="hand">480 555 0163</span></td></tr><tr><td>YEAR<br><span class="hand">08</span></td><td>MAKE / MODEL<br><span class="hand">Pont. Torrent</span></td><td>COLOR<br><span class="hand">wht</span></td><td>ODOMETER<br><span class="hand">145,019</span></td></tr><tr><td colspan="2">TOWED FROM<br><span class="hand">Hwy 555 mm 31</span></td><td colspan="2">TOWED TO<br><span class="hand">218 Palo Brea</span></td></tr></table>
<table class="m"><tr><td style="width: 70%">HOOK UP</td><td class="hand right">75.00</td></tr><tr><td>MILEAGE <span class="hand">&nbsp; 12 mi @ 4.00</span></td><td class="hand right">48.00</td></tr><tr><td>WINCHING / LABOR</td><td class="hand right">-</td></tr><tr><td>STORAGE</td><td class="hand right">-</td></tr><tr><td>TAX</td><td class="hand right">0</td></tr><tr><td><b>TOTAL</b></td><td class="hand right">123.00</td></tr></table>
<div style="margin-top: 12px">REMARKS <span class="hand">battery light on, died. No damage.</span></div><div style="margin-top: 16px">DRIVER <span class="hand">Ike</span> &nbsp;&nbsp;&nbsp; PAID <span class="hand">Visa</span></div>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2025-07-29', odometer: km(145019), shop: 'Saguaro Towing & Recovery', cost: usd(123), jobs: [], others: ['Towed 12 mi'], car: TORRENT, number: '70331' }] },
  sheet: { print: 'copy', paper: '#fbd9d6', folds: 'half' },
  shots: { bad: { turned: 180, tagged: true } },
};

const carWash: PretendPaper = {
  name: 'car-wash', size: [2.28],
  css: `.page { padding: 0.2in 0.12in 0.3in; font: 9.4pt/12pt 'Arial Narrow', 'Liberation Sans Narrow', Arial; } .c { text-align: center; } .r { display: flex; justify-content: space-between; } .b { font: 700 14pt/18pt 'Arial Narrow'; }`,
  pages: [`<div class="c b">SOAPY SOMBRERO<br>CAR WASH</div><div class="c">Tunnel 2, Ocotillo Flats AZ<br>480-555-0181</div><br><div>SAT 24 OCT 2026 11:19</div><div>TICKET 118224</div><br><div class="r"><b>THE WORKS</b><b>22.00</b></div><div>&nbsp; Triple foam, hot wax<br>&nbsp; Underbody flush<br>&nbsp; Tire shine</div><div class="r"><span>Happy Hour</span><span>-4.00</span></div><br><div class="r b"><span>TOTAL</span><span>$18.00</span></div><div class="r"><span>MC 5120</span><span>18.00</span></div><br><div class="c">Unlimited washes $29.99/month!<br>Come back within 7 days if it rains:<br>next wash is on us.<br>CODE 4471 88</div>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2026-10-24', shop: 'Soapy Sombrero Car Wash', cost: usd(18), jobs: ['underbody'], others: ['Car wash, The Works'], number: '118224' }] },
  sheet: { print: 'thermal', roll: true },
  shots: { usual: { turned: 270 } },
};

const gasket: [string, string, string, number][] = [
  ['L', 'R&I engine, reseal, install', '16.5', 2310], ['L', 'Head surfaces checked, resurfaced at machine shop', '', 240], ['P', 'Head gasket, MLS', '2', 171.8], ['P', 'Intake manifold gasket', '2', 23.9], ['P', 'Exhaust manifold gasket', '2', 26.4], ['P', 'Valve cover gasket set', '1', 48.75], ['P', 'Camshaft seal', '4', 37.6], ['P', 'Crankshaft seal, front', '1', 12.45], ['P', 'Rear separator plate, metal', '1', 31.2],
  ['L', 'Timing belt service while engine is out', '1.0', 140], ['P', 'Timing belt kit w/ idlers, tensioner, water pump', '1', 311.5], ['P', 'Thermostat, OEM, with gasket', '1', 38.9],
  ['P', 'Spark plugs, NGK SILFR6A11', '4', 47.6], ['P', 'Subaru Super Coolant, gal', '2', 57.9], ['P', 'Coolant system conditioner', '1', 4.25], ['P', 'Oil 5W-30 synthetic, qt', '5', 42.5], ['P', 'Oil filter, black', '1', 9.8], ['P', 'Upper and lower radiator hoses', '1', 54.3], ['P', 'Drive belts, set', '1', 46.9],
  ['L', 'Transmission fluid exchange', '1.2', 168], ['P', 'ATF-HP, qt', '9', 85.5], ['L', 'Front and rear differential service', '0.6', 84], ['P', 'Gear oil 75W-90, qt', '2', 27.8],
];
const longParts = sum(...gasket.filter(([kind]) => kind === 'P').map(([, , , price]) => price));
const longLabor = sum(...gasket.filter(([kind]) => kind === 'L').map(([, , , price]) => price));
const longTax = cents(longParts * 0.0625);
const longTotal = sum(longParts, longLabor, 45, longTax, -100);
const longInvoice: PretendPaper = {
  name: 'garage-long-forester', size: LEGAL,
  css: `.page { padding: 0.5in 0.55in; font: 9.6pt/13pt 'Candara', 'Carlito', sans-serif; } h1 { font: 700 21pt/25pt 'Candara', 'Carlito'; } .top { display: flex; justify-content: space-between; } .m { display: grid; grid-template-columns: 1fr 1fr 1fr; border: 1px solid #000; margin: 12px 0; } .m div { padding: 4px 8px; } td, th { padding: 2.6px 6px; border-bottom: 1px dotted #999; } th { border-bottom: 1.4px solid #000; } .s { width: 3in; margin: 12px 0 0 auto; }`,
  pages: [`
<div class="top"><div><h1>Boxer House</h1>We only do Subarus. 9 Tannery Ln, Birch Hollow, VT 05999<br>802-555-0126</div><div class="right">INVOICE<br><b style="font-size: 14pt">20-7731</b><br>May 28, 2026</div></div>
<div class="m"><div>Moira Tate<br>41 Sugar Hill Rd<br>Birch Hollow, VT 05999</div><div>2012 Subaru Forester 2.5X<br>VIN ${vin('JF2SHADC', 'H417204', 'Z')}<br>Plate FKM 208</div><div>Odometer in 187,402<br>In May 18, out May 28<br>Written by Gus</div></div>
<p><b>What was wrong:</b> Overheats on long hills, coolant smells burnt, oil drips from both sides of the engine. Block test shows exhaust gas in the coolant. Both head gaskets are gone.</p>
<table style="margin-top: 10px"><tr><th></th><th>Description</th><th class="right">Qty / Hrs</th><th class="right">Amount</th></tr>
${gasket.map(([kind, what, count, price]) => `<tr><td>${kind}</td><td>${what.replace('&', '&amp;')}</td><td class="right">${count}</td><td class="right">${money(price)}</td></tr>`).join('')}</table>
<table class="s"><tr><td>Labor (L)</td><td class="right">${money(longLabor)}</td></tr><tr><td>Parts (P)</td><td class="right">${money(longParts)}</td></tr><tr><td>Fluids disposal, supplies</td><td class="right">45.00</td></tr><tr><td>Friendly discount</td><td class="right">-100.00</td></tr><tr><td>Tax 6.25% on parts</td><td class="right">${money(longTax)}</td></tr><tr><td><b style="font-size: 12pt">Total</b></td><td class="right"><b style="font-size: 12pt">$${money(longTotal)}</b></td></tr><tr><td>Deposit May 18</td><td class="right">-1,500.00</td></tr><tr><td><b>Left to pay</b></td><td class="right"><b>$${money(sum(longTotal, -1500))}</b></td></tr></table>
<div style="margin-top: 14px"><b>Please remember</b><br>- Come back after 1,000 miles, we check the coolant and all clamps for free.<br>- Front lower ball joints have a little play. Not urgent. Quote $310.<br>- Next timing belt at 292,000 miles. Ha! We’ll see you before that.<br>- Rear brake pads 4 mm.</div>
<p style="margin-top: 14px">Engine work is guaranteed for 2 years or 24,000 miles. Thank you, Moira. She has many good years left.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-05-28', odometer: km(187402), shop: 'Boxer House', cost: usd(longTotal), jobs: ['timing-belt', 'spark-plugs', 'coolant', 'oil', 'drive-belt', 'transmission-fluid', 'axle-fluid'], others: ['Both head gaskets replaced, engine resealed', 'Thermostat replaced', 'Radiator hoses replaced'], notDone: ['rear-pads'],
      parts: ['Head gaskets, 2', 'Timing belt kit with water pump', 'NGK SILFR6A11, 4', 'Subaru Super Coolant, 2 gal', '5W-30 synthetic, 5 qt', 'ATF-HP, 9 qt', 'Gear oil 75W-90, 2 qt'],
      advice: [{ text: 'Come back after 1,000 miles to check the coolant and clamps' }, { text: 'Front lower ball joints have a little play, $310' }, { text: 'Next timing belt at 292,000 miles', job: 'timing-belt' }, { text: 'Rear brake pads 4 mm', job: 'rear-pads' }],
      vinEnd: '7204', car: { year: '2012', make: 'Subaru', model: 'Forester' }, number: '20-7731',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
  shots: { good: { parts: 2, megapixels: 5, on: 'desk' }, usual: { parts: 2, megapixels: 12, on: 'oak' }, bad: { parts: 2, on: 'walnut' } },
};

const groceries: PretendPaper = {
  name: 'groceries', size: [3.15],
  css: `.page { padding: 0.2in 0.16in 0.35in; font: 700 8.8pt/10.8pt 'Lucida Console', monospace; } pre { white-space: pre; } .b { font: italic 700 21pt/25pt 'Georgia', serif; text-align: center; }`,
  pages: [`<div class="b">Green Basket</div><pre>${slip(37, [
    '^118 W GILA BEND LOOP', '^COYOTE WELLS AZ 85998', '^520-555-0130', '^YOUR CASHIER TODAY WAS NOEL', '', typed(['OLIVE OIL XV 1L', 1], [11.99, 32], ['F', 33]), typed(['CANOLA OIL 48OZ', 1], [4.79, 32], ['F', 33]), typed(['COFFEE FILTERS 200', 1], [2.49, 32], ['T', 33]), typed(['BATTERIES AA 8PK', 1], [8.99, 32], ['T', 33]), typed(['WINDSHLD SPONGE', 1], [3.29, 32], ['T', 33]), typed(['MILK 2% GAL', 1], [3.89, 32], ['F', 33]), typed(['BREAD SOURDOUGH', 1], [4.5, 32], ['F', 33]),
    '  2.31 lb @ 0.59 /lb', typed(['BANANAS', 1], [1.36, 32], ['F', 33]), typed(['PLUM TOMATOES', 1], [2.18, 32], ['F', 33]), typed(['CARD SAVINGS', 1], [-2.1, 32]), '', typed(['TAX', 6], [1.18, 32]), typed(['**** BALANCE', 1], [42.56, 32]), '', 'VISA PURCHASE  ************4408', 'REF#: 118204  TOTAL: 42.56', typed(['CHANGE', 6], [0, 32]), '', 'TOTAL NUMBER OF ITEMS SOLD =  9', '03/21/26 05:52pm 471 6 88 163', '', 'FUEL POINTS EARNED TODAY:       42', 'TOTAL MARCH FUEL POINTS:       151', '^SAVE 10C A GALLON WITH 100 POINTS',
  ])}</pre>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [], notDone: ['oil', 'battery', 'air-filter', 'wipers', 'washer-fluid'] }] },
  sheet: { print: 'thermal', roll: true },
  shots: { usual: { turned: 90, tagged: true } },
};

const letter: PretendPaper = {
  name: 'letter-neighborhood', size: LETTER,
  css: `.page { padding: 1in 1.05in; font: 11.4pt/16pt 'Cambria', 'Caladea', serif; } p { margin-top: 12px; } h1 { font: 700 14pt/18pt 'Cambria', 'Caladea'; text-align: center; letter-spacing: 2px; }`,
  pages: [`
<h1>PALO BREA HOMEOWNERS ASSOCIATION</h1><div class="center" style="font-size: 9.6pt">PO Box 2008, Ocotillo Flats, AZ 85999 &nbsp; 480-555-0113</div>
<p style="margin-top: 30px">September 4, 2026</p><p>Dana Whitlock<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</p><p><b>Lot 151, street parking and driveway</b></p>
<p>Dear Dana Whitlock,</p><p>On our walk of August 28 we saw a white SUV that was parked on the street overnight. Section 4.12 of our rules asks everybody to park in the garage or on the driveway. We also noticed an oil stain of about 2 feet on your driveway.</p>
<p>Please clean the stain by October 4, 2026. After that day we have to charge $25.00 for each week. If you already took care of it, thank you, and please ignore this letter.</p>
<p>The next meeting is on September 17 at 6:30 PM in the pool house. The yearly fee for 2027 will be $412.00, and we will vote about new street lights and the repair of the front gate.</p>
<p>Kind regards,</p><p style="font: 22pt/26pt 'Segoe Script'; color: #22336b">Lorraine Pike</p><p style="margin-top: 0">Lorraine Pike, secretary</p>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [], notDone: ['oil'] }] },
  sheet: { print: 'laser', folds: 'letter' },
};

const advert: PretendPaper = {
  name: 'advert-dealer-torrent', size: LETTER, shots: { bad: { sharper: 1.2 } },
  css: `.page { padding: 0.6in 0.7in; font: 10.6pt/15pt 'Liberation Sans', Arial; } .red { color: #b01c2e; } h1 { font: 700 24pt/29pt 'Liberation Sans'; } .cp { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 20px; } .cp div { border: 2px dashed #b01c2e; padding: 12px; text-align: center; } .cp b { font-size: 20pt; line-height: 26pt; display: block; } small { font-size: 7.4pt; line-height: 9.4pt; display: block; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><b>THUNDER MESA BUICK GMC</b><span>1515 Auto Row, Coyote Wells, AZ 85998</span></div>
<h1 class="red" style="margin-top: 26px">We miss your Torrent, Dana!</h1>
<p style="margin-top: 12px">November 10, 2026</p>
<p style="margin-top: 12px">Our records show that your <b>2008 PONTIAC TORRENT</b> was last here on <b>05/21/2025</b> with 143,581 miles. By now it has probably gone more than 15,000 miles, and it may be due for:</p>
<ul style="margin: 8px 0 0 0.3in"><li>Lube, oil and filter change</li><li>Tire rotation</li><li>Brake fluid exchange</li><li>Engine air filter</li></ul>
<div class="cp"><div>LUBE, OIL AND FILTER<b class="red">$49.95</b>up to 5 quarts, plus tax<small>Coupon 1118. Valid until 12/31/2026.</small></div><div>FOUR WHEEL ALIGNMENT<b class="red">$89.95</b>most cars and light trucks<small>Coupon 1119. Valid until 12/31/2026.</small></div><div>BATTERY TEST<b class="red">FREE</b>with any service<small>Coupon 1120.</small></div><div>FRONT BRAKE PADS<b class="red">$199.95</b>installed, plus tax<small>Coupon 1121. Turning rotors extra.</small></div></div>
<p style="margin-top: 24px">Call Kelly at (520) 555-0110 or book online. If you have sold the car, please tell us, and we won’t write again.</p>
<small style="position: absolute; left: 0.7in; right: 0.7in; bottom: 0.4in">One coupon per visit. Not valid with other offers. Prices may be higher for synthetic oil and dual rear wheels. You get this letter because you bought service from us.</small>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [], notDone: ['oil', 'tire-rotation', 'brake-fluid', 'air-filter', 'alignment', 'battery-check', 'front-pads'] }] },
  sheet: { print: 'ink', folds: 'letter' },
};

const known = new Map([...dealers, ...first, ...garages, ...sheets, ...stores].map((paper) => [paper.name, paper]));
const pick = (name: string): PretendPaper => {
  const found = known.get(name);
  if (!found) throw new Error(`No paper is called ${name}`);
  return found;
};

// What a sheet feeder makes of a drawer full of paper.
const scannedStack = stack('stack-scanned', [pick('quick-lube-torrent'), pick('parts-battery'), pick('garage-by-hand-torrent'), pick('fuel-odometer-torrent'), pick('emissions-torrent')], { scanned: true, sheet: { print: 'laser' } });
// Several PDFs in one, among them an invoice of two pages, and two cars.
const mixedStack = stack('stack-of-pdfs', [pick('gm-hub-ac-torrent'), pick('honda-a1-civic'), pick('garage-diagnosis-torrent'), pick('parts-online-struts-torrent')]);
// Two small receipts next to each other on the glass.
const sideBySide = onOnePage('two-on-one-page', [pick('parts-oil-torrent'), pick('fuel-odometer-torrent')], { scanned: true, sheet: { print: 'laser', colored: true }, shots: { bad: { sharper: 1.5 } } });

export const papers = [bodyBill, detailing, windshield, tow, carWash, longInvoice, groceries, letter, advert, scannedStack, mixedStack, sideBySide];
