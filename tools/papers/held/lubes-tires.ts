// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, km, LETTER, money, slip, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';

const CIVIC_VIN = vin('2HGFE4F8', 'H301294');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };

const zipTax = cents(sum(49.99, 3.5, -5) * 0.081);
const zipTotal = sum(49.99, 3.5, -5, zipTax);
const zip: PretendPaper = {
  name: 'lube-drive-thru-torrent', size: [3.15],
  css: `.page { padding: 0.2in 0.15in 0.3in; font: 700 9pt/11.6pt 'Consolas', monospace; } pre { white-space: pre; } .b { font: 900 24pt/26pt 'Franklin Gothic Medium', 'Arial Black', Arial; text-align: center; } .v { background: #000; color: #fff; text-align: center; font: 700 13pt/21pt 'Consolas'; margin: 4px 0; }`,
  pages: [`<div class="b">ZIP-THRU<br>OIL</div><pre>${slip(41, [
    '^stay in your car!', '^5512 N Arroyo Hwy, Dry River AZ', '^520 555 0144', '', typed(['Sat Aug 14 2021', 0], ['4:52 PM', 34]), typed(['Ticket 20931', 0], ['Lane 1', 35]), typed(['Hood: Beto', 0], ['Pit: Kris', 32]), '', 'PONTIAC TORRENT 2008   V6 3.4', 'Tag AZ CGR2217', 'Odometer 108,930', '-'.repeat(41),
    typed(['SYN BLEND OIL CHG', 0], [49.99, 41]), '  4 qt 5W-30, filter PH3980', typed(['HAZMAT FEE', 0], [3.5, 41]), typed(['$5 OFF, first visit', 0], [-5, 41]), typed(['AIR 30 F / 30 R', 0], ['FREE', 37]), typed(['WASHER FILL', 0], ['FREE', 37]), '-'.repeat(41), typed(['Subtotal', 20], [sum(49.99, 3.5, -5), 41]), typed(['Tax', 20], [zipTax, 41]), typed(['TOTAL', 20], [zipTotal, 41]), typed(['Cash', 20], [60, 41]), typed(['Change', 20], [sum(60, -zipTotal), 41]),
  ])}</pre><div class="v">COME BACK AT 111,930</div><pre>${slip(41, ['^or Nov 14 2021', '', 'Asked, said no:', '  cabin filter 39.99', '  wiper blades 24.99 pr', '  coolant exchange 99.99', '', '^How was it? zipthru.example/20931'])}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2021-08-14', odometer: km(108930), shop: 'Zip-Thru Oil', cost: usd(zipTotal), jobs: ['oil', 'tire-pressure', 'washer-fluid'], others: [], notDone: ['cabin-filter', 'wipers', 'coolant'], parts: ['5W-30 synthetic blend, 4 qt', 'Filter PH3980'],
      advice: [{ text: 'Come back at 111,930 or Nov 14 2021', job: 'oil' }, { text: 'Cabin filter 39.99', job: 'cabin-filter' }, { text: 'Wiper blades 24.99', job: 'wipers' }, { text: 'Coolant exchange 99.99', job: 'coolant' }], car: TORRENT, number: '20931',
    }],
  },
  sheet: { print: 'thermal', roll: true },
};

const rogueTax = cents(sum(84.99, 21.99, 4.25) * 0.06);
const rogueTotal = sum(84.99, 21.99, 4.25, rogueTax);
const rogue: PretendPaper = {
  name: 'lube-past-visits-rogue', size: LETTER,
  css: `.page { padding: 0.45in 0.55in; font: 9.2pt/12.6pt 'Corbel', 'Carlito', sans-serif; } .g { display: grid; grid-template-columns: 4.6in 1fr; gap: 0.25in; } h1 { font: 700 23pt/26pt 'Corbel'; color: #a3371e; } h2 { font: 700 10.4pt/14pt 'Corbel'; color: #a3371e; margin-top: 14px; border-bottom: 2px solid #a3371e; } td { padding: 3px 2px; } .side { background: #f6ede6; padding: 10px 12px; font-size: 8.4pt; line-height: 11.6pt; } .side h2 { margin-top: 10px; } .side h2:first-child { margin-top: 0; } .tot td { border-top: 1px solid #a3371e; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><h1>Crankcase Coffee &amp; Lube</h1><div class="right">88 Orchard Hwy, Sandy Fork, KY 41999<br>606-555-0141</div></div>
<div class="g" style="margin-top: 14px"><div><b>Welcome back, Tomas!</b> &nbsp; Receipt 40-8812, July 3, 2026, 12:08<br>2021 Nissan Rogue SV, plate 4B7 991, 62,418 miles, VIN ${vin('JN8AT3BB', 'W204471', 'Z')}
<h2>What you got today</h2><table><tr><td>Full synthetic service, 0W-20, 5.4 qt<br><span style="color: #666">with a new filter (S7317) and 14 points looked at</span></td><td class="right">84.99</td></tr><tr><td>Engine breather element, CA11450</td><td class="right">21.99</td></tr><tr><td>Oil recycling</td><td class="right">4.25</td></tr><tr class="tot"><td>Sum</td><td class="right">${money(sum(84.99, 21.99, 4.25))}</td></tr><tr><td>Kentucky tax</td><td class="right">${money(rogueTax)}</td></tr><tr class="tot"><td><b style="font-size: 12pt">You paid (tap, 7731)</b></td><td class="right"><b style="font-size: 12pt">${money(rogueTotal)}</b></td></tr></table>
<h2>What we looked at</h2><table><tr><td>Brake fluid good</td><td>Belts good</td></tr><tr><td>Coolant good</td><td>Lights good</td></tr><tr><td>Washer fluid filled</td><td>Front tires 5/32</td></tr><tr><td>CVT fluid sealed</td><td>Rear tires 6/32</td></tr></table></div>
<div class="side"><h2>Your last visits</h2>01/09/2026 &nbsp; 57,020 mi<br>Oil, cabin filter<br><b>$118.40</b><br><br>07/22/2025 &nbsp; 51,803 mi<br>Oil, rear wiper<br><b>$96.75</b><br><br>02/15/2025 &nbsp; 46,377 mi<br>Oil<br><b>$79.99</b><h2>Soon</h2>CVT fluid at 65,000 miles, $189<br>Next oil 67,400 miles or January 2027<h2>Coffee card</h2>4 of 10 stamps</div></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-07-03', odometer: km(62418), shop: 'Crankcase Coffee & Lube', cost: usd(rogueTotal), jobs: ['oil', 'air-filter', 'look-over'], others: [], arguable: ['washer-fluid'], notDone: ['cabin-filter', 'wipers', 'transmission-fluid'], parts: ['0W-20 full synthetic, 5.4 qt', 'Filter S7317', 'Air filter CA11450'],
      advice: [{ text: 'CVT fluid at 65,000 miles, $189', job: 'transmission-fluid' }, { text: 'Next oil at 67,400 miles or January 2027', job: 'oil' }], vinEnd: '4471', car: { year: '2021', make: 'Nissan', model: 'Rogue' }, number: '40-8812',
    }],
  },
};

const tacomaTotal = sum(38.5, 6.25, 14, 3.88);
const tacoma: PretendPaper = {
  name: 'lube-small-form-tacoma', size: [5.8, 8.27],
  css: `.page { padding: 0.35in 0.4in; font: 12pt/14pt 'Consolas', monospace; font-size: 10.4pt; } h1 { font: 700 15pt/18pt 'Rockwell', 'Rubik', serif; color: #22603c; text-align: center; } .l { border: 1.2px solid #22603c; height: 2.6in; margin: 8px 0; padding: 6px 8px; } .s { font: 7.6pt/9.6pt Arial; color: #22603c; } pre { white-space: pre; }`,
  pages: [`
<h1>HILLTOP FILL &amp; LUBE</h1><div class="center s">RR 4, Tall Timber, GA 31099 &nbsp;&nbsp; 912-555-0159 &nbsp;&nbsp; closed Sundays</div>
<pre style="margin-top: 14px">${[typed(['NAME  E. HUTTO', 0], ['DATE  9-2-26', 27]), typed(['TRUCK TACOMA 09', 0], ['MILES 214600', 27]), typed(['TAG   RKD 118', 0], ['NO    7702', 27])].join('\n')}</pre>
<div class="l"><pre>${[typed(['LOF 10W30 DINO 5 QT', 0], [38.5, 38]), typed(['FILTER M1-209', 0], [6.25, 38]), typed(['GREASE 6 ZERKS + HINGES', 0], ['N/C', 35]), typed(['ADD 1 QT REAR AXLE 80W90', 0], [14, 38]), '', 'PUT AIR IN SPARE', 'U-JOINT CLICKS, SEE A SHOP'].join('\n')}</pre></div>
<pre>${[typed(['TAX', 24], [3.88, 39]), typed(['PAY THIS', 24], [tacomaTotal, 39]), typed(['PD CASH', 24])].join('\n')}</pre>
<div class="s" style="margin-top: 20px">Change oil again at <span style="font: 10.4pt 'Consolas'; color: #000">217600</span> miles. We are not responsible for loose lug nuts.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-09-02', odometer: km(214600), shop: 'Hilltop Fill & Lube', cost: usd(tacomaTotal), jobs: ['oil', 'hinges'], others: ['Grease fittings greased', '1 qt added to the rear axle'], arguable: ['axle-fluid', 'tire-pressure'], notDone: ['chassis-check'], parts: ['10W-30, 5 qt', 'Filter M1-209', '80W-90, 1 qt'],
      advice: [{ text: 'U-joint clicks, see a shop', job: 'chassis-check' }, { text: 'Change oil again at 217,600 miles', job: 'oil' }], car: { year: '2009', make: 'Toyota', model: 'Tacoma' }, number: '7702',
    }],
  },
  sheet: { print: 'dots', passes: 2, folds: 'half' },
};

const tread = 4 * 168;
const treadFees = sum(4 * 24, 4 * 3.5, 4 * 2);
const treadCertificates = 4 * 23.5;
const treadTax = cents((tread + treadCertificates) * 0.0725);
const treadTotal = sum(tread, treadFees, treadCertificates, treadTax);
const row = (cells: (string | number)[]): string => `<tr>${cells.map((cell, index) => `<td${index > 2 ? ' class="right"' : ''}>${typeof cell === 'number' ? money(cell) : cell}</td>`).join('')}</tr>`;
const reprint: PretendPaper = {
  name: 'tires-reprint-odyssey', size: LETTER, shots: { bad: { sharper: 1.7 } },
  css: `.page { padding: 0.4in 0.5in; font: 9.6pt/12.4pt 'Arial Narrow', 'Liberation Sans Narrow', Arial; } .top { display: grid; grid-template-columns: 1fr 1fr 1fr; } h1 { font: italic 900 19pt/22pt 'Arial Black', Arial; } .r { font-weight: 700; } .b { border: 1px solid #000; display: grid; grid-template-columns: 1fr 1fr 1fr; margin: 12px 0; } .b div { padding: 5px 8px; border-right: 1px solid #000; } .b div:last-child { border: 0; } th { border-bottom: 1px solid #000; padding: 3px 5px; } td { padding: 3px 5px; } .t { width: 3in; margin: 8px 0 0 auto; } .mm { width: 3.2in; border: 1px solid #000; margin-top: 14px; } .mm td, .mm th { border: 1px solid #000; text-align: center; }`,
  pages: [`
<div class="top"><div><h1>TREADCRAFT</h1>STORE 118, 6 COMMERCE LOOP<br>PRAIRIE JUNCTION KS 66999<br>785-555-0166</div><div class="center r" style="font-size: 13pt">*** REPRINT ***<br><span style="font-size: 9.6pt; font-weight: 400">PRINTED 11/14/2026 09:16</span></div><div class="right">INVOICE<br><b>ORIG INV # 4418820</b><br>ORIG DATE 08/03/2026<br>SALES 0417 &nbsp; BAY 6</div></div>
<div class="b"><div>SOLD TO<br><b>PRISCILLA TACKETT</b><br>14 LAUREL FORK LN<br>PRAIRIE JUNCTION KS 66999<br>785-555-0158</div><div>VEHICLE<br><b>2019 HONDA ODYSSEY EX-L</b><br>LIC 221 KTP<br>TORQUE 94 FT LB<br>PSI F 35 R 35</div><div>MILEAGE <b>71,358</b><br>ARRIVED 08/03/2026 08:10<br>OUT 08/03/2026 09:25<br>TERMS CARD</div></div>
<table><tr><th>ITEM</th><th>DESCRIPTION</th><th>SIZE</th><th class="right">QTY</th><th class="right">EACH</th><th class="right">F.E.T.</th><th class="right">AMOUNT</th></tr>
${row(['81147', 'NORDIC PINE TOUR A/S, 70,000 MI WARRANTY', '235/60R18 103H', '4', 168, 0, tread])}${row(['80020', 'MOUNT, SPIN BALANCE, NEW RUBBER VALVES', '', '4', 24, '', 96])}${row(['80222', 'OLD TIRES HAULED AWAY', '', '4', 3.5, '', 14])}${row(['80230', 'STATE TIRE EXCISE', '', '4', 2, '', 8])}${row(['80017', 'ROAD HAZARD CERTIFICATES', '', '4', 23.5, '', treadCertificates])}${row(['80219', 'TPMS CHECKED, NO CODES', '', '4', 0, '', 0])}</table>
<table class="t"><tr><td>MERCHANDISE</td><td class="right">${money(tread)}</td></tr><tr><td>SERVICES AND FEES</td><td class="right">${money(sum(treadFees, treadCertificates))}</td></tr><tr><td>TAX 7.25%</td><td class="right">${money(treadTax)}</td></tr><tr class="r"><td>TOTAL</td><td class="right">${money(treadTotal)}</td></tr><tr><td>VISA 0091 TENDERED</td><td class="right">${money(treadTotal)}</td></tr><tr><td>CHANGE</td><td class="right">0.00</td></tr></table>
<table class="mm"><tr><th>TREAD BEFORE</th><th>LF</th><th>RF</th><th>LR</th><th>RR</th></tr><tr><td>32NDS</td><td>2</td><td>2</td><td>3</td><td>3</td></tr></table>
<p style="margin-top: 14px">FREE ROTATION EVERY 6,000 MILES. FIRST ONE AT 77,358. BRING THIS INVOICE. CUSTOMER SAYS ALIGNMENT WAS DONE LAST YEAR, NOT WANTED TODAY.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-08-03', odometer: km(71358), shop: 'Treadcraft', cost: usd(treadTotal), jobs: ['new-tires'], others: [], arguable: ['wheel-balance', 'tire-pressure'], notDone: ['alignment', 'tire-rotation'], parts: ['Nordic Pine Tour A/S 235/60R18, 4'], advice: [{ text: 'First free rotation at 77,358', job: 'tire-rotation' }],
      car: { year: '2019', make: 'Honda', model: 'Odyssey' }, number: '4418820',
    }],
  },
};

const post = [64, 25, 68.5, 6];
const postTax = cents(sum(68.5, 6) * 0.0785);
const postTotal = sum(...post, postTax);
const balance: PretendPaper = {
  name: 'tires-shake-torrent', size: LETTER,
  css: `.page { padding: 0.45in 0.5in; font: 8.8pt/11.8pt 'Segoe UI', Arial; } .h { display: flex; justify-content: space-between; border-bottom: 4px solid #e07a1f; padding-bottom: 8px; } h1 { font: 900 18pt/21pt 'Segoe UI Black', 'Segoe UI'; } .c { columns: 2; margin: 12px 0; column-gap: 0.5in; } .c div { display: flex; justify-content: space-between; border-bottom: 1px dotted #bbb; } td, th { padding: 3px 5px; border-bottom: 1px solid #ddd; vertical-align: top; } th { background: #fdf0e4; } .n { background: #fafafa; border: 1px solid #ddd; padding: 7px 10px; margin-top: 12px; }`,
  pages: [`
<div class="h"><div><h1>MILE POST TIRE &amp; SERVICE</h1>31 Old Mine Rd, Ocotillo Flats, AZ 85999, 480.555.0128</div><div class="right">Customer invoice<br><b>#118-30442</b></div></div>
<div class="c"><div><span>Customer</span><b>Dana Whitlock</b></div><div><span>Phone</span><b>480.555.0163</b></div><div><span>In</span><b>2/20/2024 8:02 AM</b></div><div><span>Out</span><b>2/20/2024 10:47 AM</b></div><div><span>Vehicle</span><b>2008 Pontiac Torrent AWD</b></div><div><span>Plate</span><b>AZ-CGR2217</b></div><div><span>Mileage</span><b>132,204</b></div><div><span>Teammate</span><b>Rosa, 7731</b></div></div>
<table><tr><th>Article</th><th>Description</th><th class="right">Qty</th><th class="right">Unit</th><th class="right">Total</th></tr><tr><td>7001400</td><td><b>Road force balance, set of 4</b><br>Customer feels a shake in the seat at 65 mph. Found 2.25 oz missing on right rear.</td><td class="right">1</td><td class="right">64.00</td><td class="right">64.00</td></tr><tr><td>7003171</td><td><b>Cross rotate</b></td><td class="right">1</td><td class="right">25.00</td><td class="right">25.00</td></tr><tr><td>7010822</td><td><b>Pressure sensor, left front</b>, old one had a dead battery. Relearned all four.</td><td class="right">1</td><td class="right">68.50</td><td class="right">68.50</td></tr><tr><td>7009002</td><td>Wheel weights, coated</td><td class="right">4</td><td class="right">1.50</td><td class="right">6.00</td></tr></table>
<table style="width: 2.7in; margin: 10px 0 0 auto"><tr><td>Labor</td><td class="right">89.00</td></tr><tr><td>Parts</td><td class="right">74.50</td></tr><tr><td>Tax</td><td class="right">${money(postTax)}</td></tr><tr><td><b>Job total</b></td><td class="right"><b>$${money(postTotal)}</b></td></tr><tr><td>Debit 7781</td><td class="right">$${money(postTotal)}</td></tr></table>
<div class="n"><b>Order notes</b><br>Test drive at 70 mph, shake is gone. Tires are from 2021 with 5/32 left, about 12,000 miles more.</div><div class="n"><b>Declined work</b><br>Four wheel alignment 109.99 &nbsp;|&nbsp; Rear brake service 229.99 (pads 4 mm)</div>
<p style="margin-top: 14px; font-size: 7.4pt; line-height: 9.6pt">Revision history: estimate 1 for 89.00 approved in person 2/20/2024 8:05 AM. Estimate 2 for ${money(postTotal)} approved by phone 2/20/2024 9:31 AM. Balance warranty 24 months or 24,000 miles.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2024-02-20', odometer: km(132204), shop: 'Mile Post Tire & Service', cost: usd(postTotal), jobs: ['wheel-balance', 'tire-rotation'], others: ['Pressure sensor replaced, left front'], notDone: ['alignment', 'rear-pads', 'new-tires'], parts: ['Pressure sensor', 'Wheel weights, 4'],
      advice: [{ text: 'Four wheel alignment 109.99', job: 'alignment' }, { text: 'Rear brake service 229.99, pads 4 mm', job: 'rear-pads' }], car: TORRENT, number: '118-30442',
    }],
  },
  shots: { usual: { turned: 270 }, bad: { sharper: 1.3 } },
};

const free: PretendPaper = {
  name: 'tires-flat-free-civic', size: [3.15],
  css: `.page { padding: 0.25in 0.2in 0.35in; font: 9.6pt/13pt 'Trebuchet MS', 'Liberation Sans', Arial; } .c { text-align: center; } .r { display: flex; justify-content: space-between; gap: 10px; } hr { border: 0; border-top: 2px solid #000; margin: 7px 0; }`,
  pages: [`
<div class="c"><b style="font-size: 15pt; line-height: 19pt">Tumbleweed Tire Co.</b><br>902 E Cholla Bend, Ocotillo Flats<br>four eight oh 555 0190</div><hr>
<div class="r"><span>4/19/26</span><span>5:26p</span></div><div class="r"><span>Work order</span><span>66 0318</span></div><div class="r"><span>Honda Civic, gray</span><span>7KZ4T1</span></div><div class="r"><span>ODO</span><span>3,320</span></div><div class="r"><span>VIN</span><span>…${CIVIC_VIN.slice(-6)}</span></div><hr>
<b>Flat repair, RR</b><div class="r"><span>Pulled a drywall screw, patch from inside, rebalanced that wheel</span><span>22.00</span></div><div class="r"><span>Neighbor special, 100% off</span><span>-22.00</span></div><div class="r"><span>All tires to 35 / 33</span><span>0.00</span></div><hr>
<div class="r" style="font-size: 12pt"><b>To pay</b><b>$0.00</b></div><hr>
<div class="c">The same tire can’t be patched at the shoulder. Check the wheel nuts after 50 miles, 80 lb-ft.<br><br>Tips go to the crew. Gracias!</div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2026-04-19', odometer: km(3320), shop: 'Tumbleweed Tire Co.', cost: usd(0), jobs: ['tire-pressure'], others: ['Flat tire patched, right rear'], arguable: ['wheel-balance'], advice: [{ text: 'Check the wheel nuts after 50 miles, 80 lb-ft' }], vinEnd: '1294', car: { make: 'Honda', model: 'Civic' }, number: '66 0318' }],
  },
  sheet: { print: 'thermal', roll: true },
};

const idler = [289, 118.4, 64.2, 99.5];
const idlerTax = cents(sum(118.4, 64.2) * 0.07);
const idlerTotal = sum(...idler, idlerTax);
const frontEnd: PretendPaper = {
  name: 'tires-front-end-f250', size: LETTER, shots: { bad: { sharper: 1.2 } },
  css: `.page { padding: 0.6in 0.65in; font: 11pt/14.6pt 'Times New Roman', 'Liberation Serif', serif; } h1 { font: 700 20pt/24pt 'Times New Roman'; text-align: center; font-variant: small-caps; } .u { display: grid; grid-template-columns: 1fr 1fr; margin: 18px 0; } .u span { display: inline-block; border-bottom: 1px solid #000; min-width: 2in; padding-left: 6px; } td { padding: 4px 2px; border-bottom: 1px solid #aaa; } td:last-child { text-align: right; width: 1in; }`,
  pages: [`
<h1>Kowalski Front End &amp; Frame</h1><div class="center">Since 1974 &nbsp; 60 Quarry St, Twin Forks, IA 52999 &nbsp; 563-555-0102</div>
<div class="u"><div>For: <span>Lindgren Farms</span><br>Truck: <span>Ford F-250 2017, red</span><br>Unit: <span>12</span></div><div>Bill no. <span>9912</span><br>Date: <span>March 6th, 2026</span><br>Speedometer: <span>139,417</span></div></div>
<table><tr><td>Pressed out and replaced upper and lower ball joints, left side, 2.9 hours</td><td>289.00</td></tr><tr><td>Moog K8607T and K80026</td><td>118.40</td></tr><tr><td>Tie rod end, outer left</td><td>64.20</td></tr><tr><td>Set toe and caster on the rack, steering wheel is straight again</td><td>99.50</td></tr><tr><td>Iowa and local tax on parts, 7%</td><td>${money(idlerTax)}</td></tr><tr><td><b>Please send us</b></td><td><b>${money(idlerTotal)}</b></td></tr></table>
<p style="margin-top: 22px">Right side is still tight, look at it again in the fall. The left front tire is scalloped and will hum until you replace it.</p><p style="margin-top: 14px">Net 30 days. 1.5% a month after April 5th, 2026.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-03-06', odometer: km(139417), shop: 'Kowalski Front End & Frame', cost: usd(idlerTotal), jobs: ['alignment'], others: ['Upper and lower ball joints replaced, left side', 'Outer tie rod end replaced, left'], arguable: ['chassis-check'], notDone: ['new-tires'], parts: ['Moog K8607T', 'Moog K80026', 'Tie rod end, outer left'],
      advice: [{ text: 'Look at the right side again in the fall', job: 'chassis-check' }, { text: 'Left front tire is scalloped', job: 'new-tires' }], car: { year: '2017', make: 'Ford', model: 'F-250' }, number: '9912',
    }],
  },
  sheet: { print: 'ink', folds: 'letter' },
};

export const papers = [zip, rogue, tacoma, reprint, balance, free, frontEnd];
