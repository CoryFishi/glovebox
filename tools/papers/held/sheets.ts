// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, km, LETTER, money, sum, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const CIVIC_VIN = vin('2HGFE4F8', 'H301294');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };
const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

const LEVEL = { Good: '#2f8f4e', Watch: '#d99a00', Act: '#c8372d' };
/** A picture that the mechanic took: only a dark shape, as such photos look when printed small. */
const snap = (hue: number) => `<svg width="62" height="46" viewBox="0 0 62 46"><defs><linearGradient id="g${hue}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 14% 62%)"/><stop offset="1" stop-color="hsl(${hue} 22% 22%)"/></linearGradient></defs><rect width="62" height="46" rx="4" fill="url(#g${hue})"/><circle cx="${24 + (hue % 17)}" cy="25" r="13" fill="none" stroke="hsl(${hue} 10% 82%)" stroke-width="3"/><path d="M4 ${38 - (hue % 9)} L58 ${30 + (hue % 11)}" stroke="hsl(${hue} 10% 16%)" stroke-width="4"/></svg>`;
const found: [level: keyof typeof LEVEL, part: string, words: string, hue?: number][] = [
  ['Act', 'Cabin air filter', 'Packed with leaves and dust. $58 installed. <b>You answered: not today</b>', 74],
  ['Act', 'License plate lamp', 'Bulb was burned out. <b>Replaced while we were there, no charge</b>'],
  ['Watch', 'Front brake pads', '5 mm on both sides. About 8,000 more miles', 12],
  ['Watch', 'Tires', 'Front 5/32, rear 4/32. Rotate them at your next oil change', 210],
  ['Watch', 'Battery', '548 of 700 cold cranking amps'],
  ['Watch', 'Rear struts', 'A light film of oil, both sides. Ride is still fine', 33],
  ['Good', 'Rear brake pads', '8 mm'], ['Good', 'Engine oil', 'Clean, level is full'], ['Good', 'Engine coolant', 'Protects to 30 below zero'], ['Good', 'Drive belt, hoses', 'No cracks'], ['Good', 'Exhaust', 'No leaks'], ['Good', 'Steering and ball joints', 'Tight'], ['Good', 'Wiper blades, washers', 'Wipe clean'], ['Good', 'Recalls', 'None open'],
];
const tablet: PretendPaper = {
  name: 'inspection-tablet-torrent', size: LETTER, shots: { bad: { unreadable: true } },
  css: `.page { padding: 0.35in 0.5in; font: 9.4pt/12.6pt 'Rubik', 'Segoe UI', Arial; color: #20262e; } .n { display: flex; justify-content: space-between; font-size: 7.2pt; color: #555; } .h { background: #20304a; color: #fff; border-radius: 10px; padding: 12px 16px; margin-top: 10px; display: flex; justify-content: space-between; } .h b { font-size: 15pt; line-height: 20pt; } .k { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; text-align: center; } .k div { border-radius: 8px; color: #fff; padding: 5px; } .k b { font-size: 15pt; line-height: 19pt; display: block; } .c { display: grid; grid-template-columns: 0.62in 1.55in 1fr 66px; gap: 8px; align-items: center; border: 1px solid #dfe3e8; border-left-width: 5px; border-radius: 7px; padding: 4px 9px; margin-bottom: 5px; min-height: 0.29in; }`,
  pages: [`
<div class="n"><span>3/11/25, 4:22 PM</span><span>Your vehicle health report</span></div>
<div class="h"><div><b>Quarry Road Auto</b><br>9 Quarry Rd, Dry River, AZ 85998 &nbsp; (520) 555-0174</div><div class="right">Hi Dana! Here is what we found today.<br>Report 25-0311-06 by Marisol</div></div>
<p style="margin-top: 10px"><b>2008 Pontiac Torrent</b> &nbsp; 141,870 miles &nbsp; Plate CGR2217 &nbsp; VIN ending ${TORRENT_VIN.slice(-6)}</p>
<div class="k"><div style="background: ${LEVEL.Act}"><b>2</b>needs work now</div><div style="background: ${LEVEL.Watch}"><b>4</b>keep an eye on it</div><div style="background: ${LEVEL.Good}"><b>8</b>good</div></div>
${found.map(([level, part, words, hue]) => `<div class="c" style="border-left-color: ${LEVEL[level]}"><b style="color: ${LEVEL[level]}">${level === 'Act' ? 'Now' : level === 'Watch' ? 'Soon' : 'Good'}</b><b>${part}</b><span>${words}</span><span>${hue === undefined ? '' : snap(hue)}</span></div>`).join('')}
<div class="n" style="position: absolute; left: 0.5in; right: 0.5in; bottom: 0.3in"><span>https://reports.quarryroad.example/r/250311-06</span><span>1/1</span></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-03-11', odometer: km(141870), shop: 'Quarry Road Auto', jobs: ['look-over', 'bulb'], others: [], arguable: ['brake-check', 'battery-check', 'belt-check', 'chassis-check', 'exhaust-check', 'cooling-check'], notDone: ['cabin-filter', 'front-pads', 'tire-rotation', 'battery', 'oil', 'recall', 'rear-pads'],
      advice: [{ text: 'Cabin air filter, $58 installed', job: 'cabin-filter' }, { text: 'Front brake pads at 5 mm, about 8,000 more miles', job: 'front-pads' }, { text: 'Rotate the tires at your next oil change', job: 'tire-rotation' }, { text: 'Battery at 548 of 700 cold cranking amps', job: 'battery' }, { text: 'Rear struts, a light film of oil' }], vinEnd: '0417', car: TORRENT, number: '25-0311-06',
    }],
  },
};

const printout: PretendPaper = {
  name: 'battery-printout-civic', size: [3.15],
  css: `.page { padding: 0.2in 0.2in 0.4in; font: 9pt/12.4pt 'Liberation Sans', Arial; } .c { text-align: center; } .r { display: flex; justify-content: space-between; } .g { font: 700 17pt/22pt 'Liberation Sans', Arial; text-align: center; background: #000; color: #fff; margin: 8px 0; padding: 3px 0; } .bar { height: 11px; border: 1px solid #000; margin: 2px 0 6px; } .bar div { height: 100%; background: repeating-linear-gradient(90deg, #000 0 3px, #fff 3px 4px); }`,
  pages: [`<div class="c">JAVELINA HONDA SERVICE<br>RO JH-204471</div><div class="r" style="margin-top: 8px"><span>Dec 21, 2026</span><span>9:12 am</span></div><div class="r"><span>Tool ED-22 / 0118</span><span>Tech 41</span></div>
<div class="g">GOOD BATTERY</div><div>State of health 93%</div><div class="bar"><div style="width: 93%"></div></div><div>State of charge 88%</div><div class="bar"><div style="width: 88%"></div></div>
<div class="r"><span>Measured</span><b>386 CCA</b></div><div class="r"><span>Rated</span><b>340 CCA</b></div><div class="r"><span>Voltage</span><b>12.61 V</b></div><div class="r"><span>Battery type</span><b>AGM 12 V auxiliary</b></div><div class="r"><span>Battery temperature</span><b>58 F</b></div><div class="r"><span>DC-DC converter</span><b>14.12 V, OK</b></div>
<div style="border-top: 1.5px dashed #000; margin: 9px 0"></div><div>Vehicle: 2026 Honda Civic e:HEV</div><div>VIN: ${CIVIC_VIN.slice(-8)}</div><div style="margin-top: 7px">Warranty code</div><div style="font: 700 11pt/15pt 'DejaVu Sans Mono', monospace">H7Q2 09KM 1294 A</div><p class="c" style="margin-top: 10px">Replace when health falls below 60%</p>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2026-12-21', shop: 'Javelina Honda', jobs: ['battery-check'], others: [], notDone: ['battery'], vinEnd: '1294', car: CIVIC, number: 'JH-204471' }] },
  sheet: { print: 'thermal', roll: true },
};

type Angle = [what: string, before: number, from: number, to: number, after: number];
/** Where a value lies on its bar, as a share of the bar. The middle half of it is the allowed range. */
const spot = (value: number, from: number, to: number) => Math.min(0.97, Math.max(0.03, 0.25 + (0.5 * (value - from)) / (to - from)));
const bar = (value: number, from: number, to: number) => {
  const inside = value >= from && value <= to;
  return `<span class="b"><i style="left: ${(100 * spot(value, from, to)).toFixed(1)}%; background: ${inside ? '#0a7a35' : '#c41e1e'}"></i></span><b class="${inside ? '' : 'x'}">${value.toFixed(2)}&deg;</b>`;
};
const corner = (name: string, angles: Angle[]) => `<div class="w"><h3>${name}</h3><div class="l"><span></span><small>before</small><small>now</small></div>${angles.map(([what, before, from, to, after]) => `<div class="l"><span>${what}</span><span class="v">${bar(before, from, to)}</span><span class="v">${bar(after, from, to)}</span></div>`).join('')}</div>`;
const bars: PretendPaper = {
  name: 'alignment-bars-outback', size: LETTER, shots: { bad: { unreadable: true } },
  css: `.page { padding: 0.5in 0.45in; font: 9.6pt/13pt 'Corbel', 'Carlito', Arial; } h1 { font: 700 19pt/23pt 'Corbel', 'Carlito'; } h3 { font: 700 11pt/14pt 'Corbel', 'Carlito'; } .i { display: grid; grid-template-columns: repeat(3, 1fr); background: #eceff2; padding: 8px 12px; margin: 14px 0 18px; } .g { display: grid; grid-template-columns: 1fr 1fr; gap: 22px 20px; } .w { border: 1px solid #aab2bb; border-radius: 6px; padding: 8px 10px; } .l { display: grid; grid-template-columns: 0.62in 1fr 1fr; gap: 9px; align-items: center; padding: 5px 0; } .l small { text-align: center; color: #555; } .v { display: grid; grid-template-columns: 1fr 0.52in; align-items: center; gap: 5px; } .v b { text-align: right; } .x { color: #c41e1e; } .b { position: relative; height: 12px; background: linear-gradient(90deg, #f3c1bd 0 25%, #bfe6c9 25% 75%, #f3c1bd 75%); } .b i { position: absolute; top: -2px; width: 4px; height: 16px; margin-left: -2px; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><div><h1>Fair Winds Alignment</h1>1180 Harbor St, Gray Bay, OR 97998 &nbsp; 503-555-0127</div><div class="right">May 14, 2026<br>Ticket 7702<br>Bay 2, Sam</div></div>
<div class="i"><span>Gwen Okafor</span><span>2019 Subaru Outback 2.5i</span><span>Miles 64,118</span><span>Plate 118 KRT</span><span>VIN ${vin('4S4BSANC', '3381526', 'Z').slice(-8)}</span><span>Ride height standard</span></div>
<div class="g">${corner('Left front', [['Camber', -0.9, -1, 0.5, -0.4], ['Caster', 5.5, 4.9, 6.4, 5.6], ['Toe', -0.24, -0.1, 0.15, 0.04]])}${corner('Right front', [['Camber', -0.3, -1, 0.5, -0.4], ['Caster', 5.7, 4.9, 6.4, 5.7], ['Toe', 0.31, -0.1, 0.15, 0.05]])}${corner('Left rear', [['Camber', -1.1, -1.4, 0.1, -0.9], ['Toe', 0.26, -0.05, 0.2, 0.08]])}${corner('Right rear', [['Camber', -0.8, -1.4, 0.1, -0.8], ['Toe', 0.02, -0.05, 0.2, 0.07]])}</div>
<div class="i" style="margin-top: 20px"><span>Total toe, front <b>0.09&deg;</b></span><span>Thrust angle <b>0.01&deg;</b></span><span>Steering wheel <b>straight</b></span></div>
<p>Adjusted front toe, front camber and rear toe. Steering angle sensor reset. We drove the car 3 miles: it runs straight.</p>
<p style="margin-top: 9px">Left front tire is worn on its inside edge, 3/32 left. New tires soon. Come back for a check after 6 months or 6,000 miles, it is included.</p>
<p style="margin-top: 26px; text-align: center; color: #555">Green is where the maker of your car wants it to be. Red is outside.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-05-14', odometer: km(64118), shop: 'Fair Winds Alignment', jobs: ['alignment'], others: ['Steering angle sensor reset'], notDone: ['new-tires'], advice: [{ text: 'New tires soon, the left front one is worn on its inside edge', job: 'new-tires' }, { text: 'Come back for a check after 6 months or 6,000 miles', job: 'alignment' }],
      vinEnd: '1526', car: { year: '2019', make: 'Subaru', model: 'Outback' }, number: '7702',
    }],
  },
  sheet: { print: 'ink', folds: 'half' },
};

const cold: [string, string, number][] = [
  ['15-22147', 'COMPRESSOR W/ CLUTCH, NEW, OIL INCLUDED', 389.4], ['15-10741', 'ACCUMULATOR / DRIER', 52.75], ['15-5336', 'EXPANSION TUBE, ORIFICE', 7.9], ['HNBR-27', 'O-RING KIT, GREEN', 14.2], ['R134A', 'REFRIGERANT R-134A, 1.9 LB @ 29.00', 55.1],
];
const coldParts = sum(...cold.map(([, , price]) => price));
const coldLabor = sum(cents(3.3 * 135), 145);
const coldTax = cents(coldParts * 0.081);
const coldTotal = sum(coldParts, coldLabor, 22.5, coldTax);
const cooling: PretendPaper = {
  name: 'estimate-cooling-torrent', size: LETTER, shots: { bad: { sharper: 1.6 } },
  css: `.page { padding: 0.5in 0.6in; font: 9.6pt/13pt 'Arial Narrow', 'Liberation Sans Narrow', Arial; } h1 { font: 700 21pt/24pt 'Arial Narrow'; letter-spacing: 1px; } .b { border: 1px solid #000; } .b td { border: 1px solid #000; padding: 3px 7px; vertical-align: top; } .b small { display: block; font-size: 6.8pt; line-height: 8.4pt; } .p th { border: 1px solid #000; background: #d9e4ee; padding: 2px 7px; } .p td { border-left: 1px solid #000; border-right: 1px solid #000; padding: 3px 7px; } .p { border-bottom: 1px solid #000; margin-top: 12px; } .t { width: 2.8in; margin: 10px 0 0 auto; } .t td { padding: 2px 7px; border-bottom: 1px solid #999; }`,
  pages: [`
<div style="display: flex; justify-content: space-between; align-items: flex-end"><div><h1>COOL HAND A/C &amp; RADIATOR</h1>8 Cottonwood Ct, Ocotillo Flats, AZ 85999 &nbsp; 480-555-0129</div><div style="font: 700 11pt/14pt 'Arial Narrow'; text-align: right">No. E-3319<br>05-30-2026</div></div>
<table class="b" style="margin-top: 14px"><tr><td colspan="2"><small>NAME</small>DANA WHITLOCK</td><td><small>PHONE</small>480-555-0163</td><td><small>WRITTEN BY</small>Gus</td></tr><tr><td><small>YEAR / MAKE / MODEL</small>2008 PONTIAC TORRENT</td><td><small>VIN</small>${TORRENT_VIN}</td><td><small>MILEAGE</small>153,880</td><td><small>TAG</small>CGR2217</td></tr></table>
<p style="margin-top: 10px"><b>PROBLEM:</b> A/C BLOWS WARM. FOUND COMPRESSOR CLUTCH SLIPPING, DYE AT FRONT SEAL.</p>
<table class="p"><tr><th>PART NO.</th><th>DESCRIPTION</th><th class="right">AMOUNT</th></tr>${cold.map(([number, what, price]) => `<tr><td>${number}</td><td>${what}</td><td class="right">${money(price)}</td></tr>`).join('')}<tr><td>LABOR</td><td>REPLACE COMPRESSOR, DRIER AND TUBE, FLUSH LINES, 3.3 HRS</td><td class="right">${money(cents(3.3 * 135))}</td></tr><tr><td>LABOR</td><td>EVACUATE, LEAK TEST AND RECHARGE</td><td class="right">145.00</td></tr></table>
<table class="t"><tr><td>PARTS</td><td class="right">${money(coldParts)}</td></tr><tr><td>LABOR</td><td class="right">${money(coldLabor)}</td></tr><tr><td>SHOP CHARGE</td><td class="right">22.50</td></tr><tr><td>TAX</td><td class="right">${money(coldTax)}</td></tr><tr><td><b>TOTAL</b></td><td class="right"><b>$${money(coldTotal)}</b></td></tr><tr><td>DEPOSIT</td><td class="right">0.00</td></tr></table>
<p style="margin-top: 22px">THIS PRICE IS GOOD FOR 30 DAYS. NO WORK STARTS BEFORE YOU SIGN. COMPRESSOR CARRIES 2 YEARS / 24,000 MILES.</p><p style="margin-top: 30px">I APPROVE THIS ESTIMATE &nbsp; X __________________________________ &nbsp; DATE ____________</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'estimate', on: '2026-05-30', odometer: km(153880), shop: 'Cool Hand A/C & Radiator', cost: usd(coldTotal), jobs: [], others: [], meant: ['air-conditioning'], notDone: ['air-conditioning'], parts: ['A/C compressor 15-22147', 'Accumulator 15-10741', 'Expansion tube 15-5336', 'O-ring kit', 'R-134a, 1.9 lb'], vinEnd: '0417', car: TORRENT, number: 'E-3319',
    }],
  },
  sheet: { print: 'laser', folds: 'half' },
};

const dents: [string, number, string, number][] = [['Hood', 14, 'nickel', 360], ['Roof', 22, 'dime', 480], ['Trunk lid', 9, 'dime', 210], ['Left front fender', 3, 'nickel', 90], ['Left roof rail', 4, 'dime', 100]];
const hail: PretendPaper = {
  name: 'estimate-hail-civic', size: LETTER,
  css: `.page { padding: 0.65in 0.75in; font: 11pt/16pt 'Trebuchet MS', 'Rubik', Arial; } h1 { font: 700 22pt/27pt 'Trebuchet MS', 'Rubik'; color: #c2410c; } td, th { padding: 6px 8px; border-bottom: 1px solid #e3d5cb; } th { border-bottom: 2px solid #c2410c; } .o { display: flex; justify-content: space-between; margin: 20px 0; }`,
  pages: [`
<h1>Dimple Doctors</h1>Paintless dent repair. We come to you. (480) 555-0118
<div class="o"><div>For Dana Whitlock<br>Gray Honda Civic Hybrid<br>Plate 7KZ4T1</div><div class="right">Quote 1907<br>July 30, 2026<br>Hail of July 26</div></div>
<table><tr><th>Panel</th><th class="right">Dents</th><th>Size</th><th class="right">Price</th></tr>${dents.map(([panel, count, size, price]) => `<tr><td>${panel}</td><td class="right">${count}</td><td>${size}</td><td class="right">$${price}</td></tr>`).join('')}<tr><td><b>All panels</b></td><td class="right"><b>${dents.reduce((all, [, count]) => all + count, 0)}</b></td><td></td><td class="right"><b>$${money(sum(...dents.map(([, , , price]) => price)))}</b></td></tr></table>
<p style="margin-top: 20px">No filler, no paint. It takes one and a half days, and the headliner has to come down for the roof. Glass and trim are not damaged. If your insurance pays, send them this quote. We can wait for their check, you only pay your deductible of $250.</p>
<p style="margin-top: 14px">Would you like to go ahead? Text YES 1907 to (480) 555-0118. First free day: August 11.</p><p style="margin-top: 30px; font: 19pt 'Segoe Print'; color: #333">Lupe</p>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'estimate', on: '2026-07-30', shop: 'Dimple Doctors', cost: usd(sum(...dents.map(([, , , price]) => price))), jobs: [], others: [], meant: [], car: { make: 'Honda', model: 'Civic Hybrid' }, number: '1907' }] },
  sheet: { print: 'ink', folds: 'letter' },
};

export const papers = [tablet, printout, bars, cooling, hail];
