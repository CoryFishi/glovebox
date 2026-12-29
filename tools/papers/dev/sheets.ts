import { cents, km, LETTER, money, slip, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const CIVIC_VIN = vin('2HGFE4F8', 'H301294');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };
const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

const strutLabor = cents(3.4 * 124);
const strutParts = sum(2 * 118.4, 2 * 36.9, 12.8);
const strutTax = cents(strutParts * 0.081);
const strutTotal = sum(strutLabor, strutParts, 109.95, 18.5, strutTax);

const strutEstimate: PretendPaper = {
  name: 'estimate-struts-torrent', size: LETTER,
  css: `
.page { padding: 0.5in 0.55in; font: 8.6pt/12.6pt 'Verdana', 'DejaVu Sans', sans-serif; } .top { display: flex; justify-content: space-between; } h1 { font: 700 19pt/23pt 'Constantia', serif; } h2 { font: 700 13pt/16pt 'Constantia', serif; color: #6b1f1f; }
.cols { display: grid; grid-template-columns: 1fr 1.15fr; gap: 14px; margin: 14px 0; } .cols > div { border: 1px solid #888; padding: 7px 9px; } .cols b { display: inline-block; width: 74px; }
th { font-size: 7.6pt; border-bottom: 1px solid #000; padding: 2px 5px; } td { padding: 2.4px 5px; vertical-align: top; } .sum { width: 2.7in; margin: 12px 0 0 auto; } .sum tr:last-child td { border-top: 2px solid #000; font-weight: 700; font-size: 10.5pt; padding-top: 5px; }`,
  pages: [`
<div class="top"><div><h1>Lopez &amp; Daughter Auto Repair</h1>703 Mesquite St, Ocotillo Flats, AZ 85999<br>(480) 555-0154 &nbsp; Mon to Fri, 7:30 to 5:30</div><div class="right"><h2>Estimate 12874</h2>Written: 11/19/2025<br>Good until: 12/19/2025<br>Page 1 of 1</div></div>
<div class="cols"><div><b>Customer</b>Dana Whitlock<br><b>Address</b>218 N Palo Brea Ln<br><b></b>Ocotillo Flats, AZ 85999<br><b>Phone</b>480-555-0163</div><div><b>Vehicle</b>2008 Pontiac Torrent AWD 3.4L<br><b>VIN</b>${TORRENT_VIN}<br><b>Plate</b>CGR2217 AZ<br><b>Mileage</b>148,347</div></div>
<table><tr><th>Type</th><th>Item</th><th>Description</th><th class="right">Qty / Hrs</th><th class="right">Each</th><th class="right">Total</th></tr>
<tr><td>Labor</td><td>SUSP</td><td>Replace both rear struts and mounts</td><td class="right">3.40</td><td class="right">124.00</td><td class="right">${money(strutLabor)}</td></tr>
<tr><td>Part</td><td>335610</td><td>Strut, rear, KYB</td><td class="right">2</td><td class="right">118.40</td><td class="right">236.80</td></tr>
<tr><td>Part</td><td>SM5479</td><td>Strut mount, rear</td><td class="right">2</td><td class="right">36.90</td><td class="right">73.80</td></tr>
<tr><td>Part</td><td>HW-9</td><td>Bolts and nuts, one time use</td><td class="right">1</td><td class="right">12.80</td><td class="right">12.80</td></tr>
<tr><td>Labor</td><td>ALIGN</td><td>Four wheel alignment</td><td class="right">1</td><td class="right">109.95</td><td class="right">109.95</td></tr></table>
<table class="sum"><tr><td>Labor</td><td class="right">${money(sum(strutLabor, 109.95))}</td></tr><tr><td>Parts</td><td class="right">${money(strutParts)}</td></tr><tr><td>Shop supplies</td><td class="right">18.50</td></tr><tr><td>Sales tax 8.1% on parts</td><td class="right">${money(strutTax)}</td></tr><tr><td>Total</td><td class="right">${money(strutTotal)}</td></tr></table>
<p style="margin-top: 22px; font-size: 7.8pt; line-height: 11pt">Prices are for these parts and this work. If we find more, we call you first. You may bring your own parts, then we guarantee only our labor.</p>
<p style="margin-top: 30px">Approved by ____________________________ &nbsp; Date ______________</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'estimate', on: '2025-11-19', odometer: km(148347), shop: 'Lopez & Daughter Auto Repair', cost: usd(strutTotal), jobs: [], others: [], meant: ['alignment'], notDone: ['alignment'],
      parts: ['Rear struts KYB 335610, 2', 'Rear strut mounts SM5479, 2'], vinEnd: '0417', car: TORRENT, number: '12874',
    }],
  },
  sheet: { print: 'ink', folds: 'letter' },
};

const pumpTotal = 1184.22;
const declined: PretendPaper = {
  name: 'estimate-declined-escape', size: LETTER, shots: { bad: { sharper: 1.5 } },
  css: `
.page { padding: 0.45in 0.5in; font: 9.2pt/12.6pt 'Tahoma', 'DejaVu Sans', sans-serif; } h1 { font: 700 16pt/20pt 'Tahoma'; color: #274b7a; } .row { display: flex; justify-content: space-between; } .h { background: #274b7a; color: #fff; font-weight: 700; padding: 3px 8px; margin-top: 14px; display: flex; justify-content: space-between; }
.info { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px 12px; margin-top: 10px; } .info span { color: #567; font-size: 7.6pt; display: block; line-height: 9.4pt; } td, th { padding: 3px 8px; border-bottom: 1px solid #dde4ec; vertical-align: top; } .stamp { color: #b02a2a; border: 2px solid #b02a2a; font: 700 15pt/20pt 'Tahoma'; padding: 2px 12px; transform: rotate(-6deg); position: absolute; right: 0.9in; top: 5.55in; }`,
  pages: [`
<div class="row"><div><h1>Cobblestone Auto Clinic</h1>60 Bridge St, Port Marlow, NC 28599 &nbsp;|&nbsp; 252-555-0171</div><div class="right"><b style="font-size: 12pt">Repair Order 90417</b><br>Mon 03/09/2026<br>Service writer: Will</div></div>
<div class="info"><div><span>CUSTOMER</span>Curtis Amato</div><div><span>PHONE</span>252-555-0139</div><div><span>VEHICLE</span>2015 Ford Escape SE 1.6L</div><div><span>COLOR / PLATE</span>Blue / HKN-4471 NC</div><div><span>VIN</span>${vin('1FMCU9GX', 'UB40732', 'Z')}</div><div><span>MILES IN</span>98,412</div><div><span>MILES OUT</span>98,413</div><div><span>PAYMENT</span>Debit ••6620</div></div>
<div class="h"><span>WORK DONE TODAY</span><span>AMOUNT</span></div>
<table><tr><td>Customer states coolant light comes on, tops it off every week.<br><b>Diagnose coolant loss.</b> Pressure tested cooling system at 16 psi, drops 3 psi in 5 min. Leak at water pump weep hole. No codes. Topped off coolant, 1 pt.</td><td class="right">129.95</td></tr></table>
<div class="row" style="margin-top: 5px"><span></span><table style="width: 2.5in"><tr><td>Subtotal</td><td class="right">129.95</td></tr><tr><td>Tax</td><td class="right">0.00</td></tr><tr><td><b>Paid today</b></td><td class="right"><b>$129.95</b></td></tr></table></div>
<div class="h"><span>ESTIMATE 90417-A</span><span>AMOUNT</span></div>
<table><tr><td>Replace water pump and thermostat housing, 4.6 hrs</td><td class="right">667.00</td></tr><tr><td>Water pump with gasket</td><td class="right">184.60</td></tr><tr><td>Thermostat housing assembly</td><td class="right">96.35</td></tr><tr><td>Coolant, orange, 2 gal. Drain and refill</td><td class="right">58.40</td></tr><tr><td>Serpentine belt, do it at the same time</td><td class="right">52.90</td></tr><tr><td>Supplies and tax</td><td class="right">${money(sum(pumpTotal, -667, -184.6, -96.35, -58.4, -52.9))}</td></tr><tr><td><b>Estimate total</b></td><td class="right"><b>$${money(pumpTotal)}</b></td></tr></table>
<div class="stamp">DECLINED 3/9/26</div>
<p style="margin-top: 14px"><b>Advisor note:</b> Customer declined repair at this time, wants to get a second quote. Told customer NOT to drive if the temperature goes above the middle. Oil change due at 100,000 mi.</p>
<p style="margin-top: 26px">Customer signature: <span style="font: 17pt 'Segoe Script'; color: #1c2f74">C. Amato</span></p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-03-09', odometer: km(98412), shop: 'Cobblestone Auto Clinic', cost: usd(129.95), jobs: ['cooling-check', 'coolant-top-up'], others: ['Coolant loss diagnosed, leak at the water pump'],
      notDone: ['coolant', 'drive-belt', 'timing-belt', 'oil'], parts: [], advice: [{ text: 'Replace water pump and thermostat housing, $1,184.22, declined' }, { text: 'New coolant with the water pump', job: 'coolant' }, { text: 'Serpentine belt', job: 'drive-belt' }, { text: 'Oil change due at 100,000 mi', job: 'oil' }],
      vinEnd: '0732', car: { year: '2015', make: 'Ford', model: 'Escape' }, number: '90417',
    }],
  },
};

type Line = [oper: string, what: string, number: string, price: number | null, labor: string, paint: string];
const damage: Line[] = [
  ['', 'REAR BUMPER', '', null, '', ''], ['O/H', 'R&I bumper assy', '', null, '1.8', ''], ['Repl', 'Bumper cover w/sensor holes', '04715-T60-A90ZZ', 418.72, 'Incl.', '2.8'], ['', 'Add for Clear Coat', '', null, '', '1.1'], ['Repl', 'Energy absorber', '71570-T60-A00', 96.4, '', ''], ['Repl', 'RT Reflector', '33505-T60-A01', 41.18, 'Incl.', ''],
  ['', 'REAR LAMPS', '', null, '', ''], ['R&I', 'RT Tail lamp assy', '', null, '0.4', ''], ['', 'QUARTER PANEL', '', null, '', ''], ['Rpr', 'RT Quarter panel (HSS)', '', null, '3.0', '2.4'], ['', 'Overlap Major Adj. Panel', '', null, '', '-0.4'],
  ['', 'MISCELLANEOUS OPERATIONS', '', null, '', ''], ['#', 'Pre-repair scan', '', null, '0.5', ''], ['#', 'Post-repair scan', '', null, '0.5', ''], ['#', 'Blind spot sensor calibration', '', 185, '', ''], ['#', 'Hazardous waste', '', 5, '', ''],
];
const damageParts = sum(...damage.map(([, , , price]) => price ?? 0));
const bodyLabor = cents(6.2 * 62);
const paintLabor = cents(5.9 * 62);
const paintStuff = cents(5.9 * 42);
const bodyTax = cents(sum(damageParts, -190, paintStuff) * 0.081);
const bodyTotal = sum(damageParts, bodyLabor, paintLabor, paintStuff, bodyTax);
const bodyShop: PretendPaper = {
  name: 'estimate-body-shop-civic', size: LETTER,
  css: `.page { padding: 0.4in 0.5in; font: 8.4pt/10.8pt Arial, sans-serif; } .c { text-align: center; } h1 { font: 700 13pt/16pt Arial; text-align: center; } h2 { font: 700 11pt/14pt Arial; text-align: center; margin: 8px 0 5px; } .w { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; } hr { border: 0; border-top: 1px solid #000; margin: 5px 0; } td { padding: 0.6px 4px; } th { border-bottom: 1px solid #000; border-top: 1px solid #000; padding: 1px 4px; } .g td { font-weight: 700; } .t { width: 4.4in; margin: 10px auto 0; }`,
  pages: [`
<h1>COPPER STATE COLLISION</h1><div class="c">Workfile ID: 7c41e0b2 &nbsp; 3355 E RIM ROCK PKWY, OCOTILLO FLATS, AZ 85999<br>Phone: (480) 555-0145 &nbsp; FAX: (480) 555-0146</div>
<h2>Preliminary Estimate</h2><div style="display: flex; justify-content: space-between"><b>Customer: WHITLOCK, DANA</b><span>Job Number: 6618</span></div><div class="right">Written By: Priya Nair, 10/12/2026 4:41:09 PM</div><hr>
<div class="w"><div>Insured: WHITLOCK, DANA<br>Type of Loss: Collision<br>Point of Impact: 05 Right Rear</div><div>Policy #: CM-4471-0163<br>Date of Loss: 10/09/2026 12:00 PM</div><div>Claim #: 26-1009-882<br>Days to Repair: 4</div></div>
<div class="w" style="margin-top: 5px"><div>Owner:<br>WHITLOCK, DANA<br>218 N PALO BREA LN<br>OCOTILLO FLATS, AZ 85999<br>(480) 555-0163 Cell</div><div>Inspection Location:<br>COPPER STATE COLLISION<br>3355 E RIM ROCK PKWY<br>OCOTILLO FLATS, AZ 85999</div><div>Insurance Company:<br>CHOLLA MUTUAL INSURANCE</div></div><hr>
<div class="c"><b>VEHICLE</b></div><div class="c">2026 HOND Civic Sport Hybrid 4D SED 4-2.0L Hybrid Gasoline Direct Injection GRAY</div>
<div class="w"><div>VIN: ${CIVIC_VIN}<br>License: 7KZ4T1</div><div>Production Date: 11/2025<br>Condition: Good</div><div>Odometer: 9,214<br>State: AZ</div></div>
<table style="margin-top: 7px"><tr><th>Line</th><th></th><th>Oper</th><th>Description</th><th>Part Number</th><th class="right">Qty</th><th class="right">Extended<br>Price $</th><th class="right">Labor</th><th class="right">Paint</th></tr>
${damage.map(([oper, what, number, price, labor, paint], index) => `<tr class="${oper === '' && !paint ? 'g' : ''}"><td>${index + 1}</td><td>${oper === '#' ? '#' : ''}</td><td>${oper === '#' ? '' : oper.replace('&', '&amp;')}</td><td>${what.replace('&', '&amp;')}</td><td>${number}</td><td class="right">${price === null ? '' : '1'}</td><td class="right">${price === null ? '' : money(price)}</td><td class="right">${labor}</td><td class="right">${paint}</td></tr>`).join('')}
<tr><td></td><td></td><td></td><td class="right"><b>SUBTOTALS</b></td><td></td><td></td><td class="right" style="border-top: 1px solid #000">${money(damageParts)}</td><td class="right" style="border-top: 1px solid #000">6.2</td><td class="right" style="border-top: 1px solid #000">5.9</td></tr></table>
<h2>ESTIMATE TOTALS</h2><table class="t"><tr><th>Category</th><th>Basis</th><th class="right">Rate</th><th class="right">Cost $</th></tr>
<tr><td>Parts</td><td></td><td></td><td class="right">${money(sum(damageParts, -190))}</td></tr><tr><td>Body Labor</td><td>6.2 hrs</td><td class="right">@ $ 62.00 /hr</td><td class="right">${money(bodyLabor)}</td></tr><tr><td>Paint Labor</td><td>5.9 hrs</td><td class="right">@ $ 62.00 /hr</td><td class="right">${money(paintLabor)}</td></tr><tr><td>Paint Supplies</td><td>5.9 hrs</td><td class="right">@ $ 42.00 /hr</td><td class="right">${money(paintStuff)}</td></tr><tr><td>Miscellaneous</td><td></td><td></td><td class="right">190.00</td></tr>
<tr><td>Subtotal</td><td></td><td></td><td class="right">${money(sum(bodyTotal, -bodyTax))}</td></tr><tr><td>Sales Tax</td><td>$ ${money(sum(damageParts, -190, paintStuff))}</td><td class="right">@ 8.1000 %</td><td class="right">${money(bodyTax)}</td></tr><tr><td><b>Grand Total</b></td><td></td><td></td><td class="right"><b>${money(bodyTotal)}</b></td></tr><tr><td>Deductible</td><td></td><td></td><td class="right">500.00</td></tr><tr><td><b>CUSTOMER PAY</b></td><td></td><td></td><td class="right"><b>500.00</b></td></tr><tr><td><b>INSURANCE PAY</b></td><td></td><td></td><td class="right"><b>${money(sum(bodyTotal, -500))}</b></td></tr></table>
<div style="position: absolute; left: 0.5in; right: 0.5in; bottom: 0.3in; font-size: 7pt; line-height: 8.6pt; border-top: 1px solid #000; padding-top: 3px">This is a preliminary estimate. Additional charges may be needed if hidden damage is found. 10/12/2026 4:41:09 PM &nbsp; 041882 &nbsp; Page 1</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'estimate', on: '2026-10-12', odometer: km(9214), shop: 'Copper State Collision', cost: usd(bodyTotal), jobs: [], others: [], meant: [], parts: ['Bumper cover 04715-T60-A90ZZ', 'Energy absorber 71570-T60-A00', 'Right reflector 33505-T60-A01'], vinEnd: '1294', car: CIVIC, number: '6618',
    }],
  },
  sheet: { print: 'laser', folds: 'none' },
};

/** Which of the three boxes is ticked: green, yellow or red. */
const boxes = (which: 0 | 1 | 2 | null) => ['#58a55c', '#f2c230', '#d64541'].map((color, index) => `<span class="box" style="background: ${color}">${index === which ? '<svg viewBox="0 0 12 12"><path d="M2 6.5 5 9.5 10.5 1.5" fill="none" stroke="#111" stroke-width="1.8"/></svg>' : ''}</span>`).join('');
const points = (all: [string, 0 | 1 | 2 | null, string?][]) => all.map(([what, which, note]) => `<div class="p">${boxes(which)}<span>${what}${note ? ` <i>${note}</i>` : ''}</span></div>`).join('');
const mpiTorrent: PretendPaper = {
  name: 'inspection-sheet-torrent', size: LETTER, shots: { bad: { unreadable: true } },
  css: `
.page { padding: 0.4in 0.45in; font: 8.6pt/11.4pt 'Liberation Sans', Arial; } h1 { font: 700 15pt/19pt 'Liberation Sans'; } .top { display: flex; justify-content: space-between; align-items: end; border-bottom: 2px solid #000; padding-bottom: 6px; } .meta { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #000; margin: 8px 0; } .meta div { padding: 2px 6px; border-right: 1px solid #000; } .meta small { display: block; font-size: 6.4pt; line-height: 8pt; }
.key { display: flex; gap: 18px; margin: 6px 0; } .box { display: inline-block; width: 12px; height: 12px; border: 0.8px solid #333; margin-right: 3px; vertical-align: -2px; } .box svg { display: block; } .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; } h3 { background: #222; color: #fff; font: 700 8.8pt/13pt 'Liberation Sans'; padding: 0 6px; margin: 9px 0 4px; } .p { padding: 1.7px 0; } .p i { font: 700 10pt/11pt 'Ink Free'; color: #1c2f7a; }
.tires td, .tires th { border: 1px solid #000; padding: 2px 4px; text-align: center; } .hand { font: 700 12pt/16pt 'Ink Free'; color: #1c2f7a; }`,
  pages: [`
<div class="top"><h1>Multi-Point Vehicle Inspection</h1><div class="right"><b>THUNDER MESA BUICK GMC</b><br>1515 Auto Row, Coyote Wells, AZ 85998</div></div>
<div class="meta"><div><small>CUSTOMER</small>WHITLOCK, D</div><div><small>RO / TAG</small>GMCS301266 / 2207</div><div><small>DATE</small>05/21/2025</div><div style="border: 0"><small>MILEAGE</small>143,581</div></div>
<div class="meta"><div><small>YEAR / MAKE / MODEL</small>2008 PONTIAC TORRENT</div><div><small>VIN (LAST 8)</small>${TORRENT_VIN.slice(-8)}</div><div><small>TECHNICIAN</small>109 M. Sota</div><div style="border: 0"><small>ADVISOR</small>Kelly P.</div></div>
<div class="key"><span>${boxes(null).split('</span>')[0]}</span>Checked and OK</span><span><span class="box" style="background: #f2c230"></span>May require attention soon</span><span><span class="box" style="background: #d64541"></span>Requires immediate attention</span></div>
<div class="cols"><div>
<h3>LIFE PERCENTAGES AND FLUIDS</h3>${points([['Engine oil life', 0, '61 %'], ['Engine oil level', 0], ['Coolant level, freeze point', 0, '-34 F'], ['Brake fluid', 1, 'dark'], ['Transmission (sealed)', null], ['Windshield washer fluid', 0], ['Transfer case, visible leaks', 0]])}
<h3>UNDER THE HOOD</h3>${points([['Battery 688 CCA of 700', 0], ['Battery cables and terminals', 0], ['Engine air filter', 1, 'dirty, next oil change'], ['Belts: drive belt', 0], ['Hoses: radiator, heater', 0]])}
<h3>LIGHTS, WIPERS, GLASS</h3>${points([['Exterior lights and hazard lights', 0], ['Wiper blades, washer spray', 0], ['Windshield cracks or chips', 0], ['Horn', 0], ['Cabin air filter', 0]])}
</div><div>
<h3>UNDER THE VEHICLE</h3>${points([['Brake lines, hoses, parking brake', 0], ['Steering parts and linkage', 0], ['Shocks and struts', 1, 'rear struts seep'], ['CV boots, drive shafts', 0], ['Wheel bearings', 2, 'LF noisy, replaced today'], ['Exhaust system', 0], ['Fuel lines', 0], ['Engine oil or other leaks', 1, 'valve cover sweats']])}
<h3>BRAKES AND TIRES</h3>
<table class="tires"><tr><th></th><th>LF</th><th>RF</th><th>LR</th><th>RR</th></tr><tr><td>Tread /32</td><td class="hand">4</td><td class="hand">4</td><td class="hand">3</td><td class="hand">3</td></tr><tr><td>Set to PSI</td><td class="hand">30</td><td class="hand">30</td><td class="hand">30</td><td class="hand">30</td></tr><tr><td>Lining mm</td><td class="hand">4</td><td class="hand">4</td><td class="hand">6</td><td class="hand">6</td></tr></table>
<div style="margin-top: 5px">${points([['Tread, wear pattern', 1, 'new tires by fall'], ['Front brake linings', 1, '4 mm'], ['Rear brake linings', 0], ['Rotors', 0]])}</div>
</div></div>
<h3>COMMENTS</h3><div class="hand">Tires and front brakes soon. Quoted 4 tires $892.00 and front pads + rotors $418.00.<br>Customer will think about it. No open recalls.</div>
<div style="position: absolute; bottom: 0.4in; left: 0.45in; right: 0.45in; display: flex; justify-content: space-between; border-top: 1px solid #000; padding-top: 4px"><span>Customer signature: <span class="hand">Dana W.</span></span><span>This inspection is free with every visit.</span></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-05-21', odometer: km(143581), shop: 'Thunder Mesa Buick GMC', jobs: ['look-over'], arguable: ['brake-check', 'chassis-check', 'battery-check', 'cooling-check', 'belt-check', 'exhaust-check', 'tire-pressure'],
      others: ['Left front wheel bearing replaced'], notDone: ['new-tires', 'front-pads', 'air-filter', 'brake-fluid', 'cabin-filter', 'transmission-fluid', 'recall'],
      advice: [{ text: 'New tires by fall, $892.00', job: 'new-tires' }, { text: 'Front brakes at 4 mm, pads and rotors $418.00', job: 'front-pads' }, { text: 'Engine air filter dirty, at the next oil change', job: 'air-filter' }, { text: 'Brake fluid dark', job: 'brake-fluid' }, { text: 'Rear struts seep' }, { text: 'Valve cover sweats' }],
      vinEnd: '0417', car: TORRENT, number: 'GMCS301266',
    }],
  },
  sheet: { print: 'ink', folds: 'half' },
};

const dot = (color: string, on: boolean) => `<svg width="15" height="15" viewBox="0 0 15 15"><circle cx="7.5" cy="7.5" r="5.6" fill="${on ? color : '#fff'}" stroke="${color}" stroke-width="1.6"/></svg>`;
const rated = (all: [string, 0 | 1 | 2][]) => all.map(([what, which]) => `<tr><td>${what}</td>${['#2e8b57', '#e0a100', '#c62828'].map((color, index) => `<td class="center">${dot(color, index === which)}</td>`).join('')}</tr>`).join('');
const mpiCivic: PretendPaper = {
  name: 'inspection-sheet-civic', size: [11, 8.5],
  css: `
.page { padding: 0.4in 0.45in; font: 9pt/11.6pt 'Segoe UI', 'Liberation Sans', Arial; color: #1e1e1e; } .top { display: flex; justify-content: space-between; } h1 { font: 700 17pt/21pt 'Segoe UI'; color: #b3122a; } .three { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; margin-top: 12px; } h3 { font: 700 9.6pt/14pt 'Segoe UI'; border-bottom: 2px solid #b3122a; }
td { padding: 1.6px 2px; border-bottom: 0.6px solid #ddd; } td svg { display: block; margin: auto; } .r { border: 1.4px solid #b3122a; border-radius: 7px; padding: 7px 11px; margin-top: 12px; display: grid; grid-template-columns: 1.6fr 1fr; }`,
  pages: [`
<div class="top"><div><h1>Your Civic’s Report Card</h1>Ocotillo Flats Honda Service &nbsp;•&nbsp; 4100 W Quail Hollow Rd &nbsp;•&nbsp; 480-555-0150</div><div class="right"><b>Dana Whitlock</b><br>2026 Civic Sport Hybrid, VIN …${CIVIC_VIN.slice(-6)}<br>June 18, 2026 &nbsp;•&nbsp; 5,214 miles &nbsp;•&nbsp; RO 612408</div></div>
<div style="margin-top: 8px">${dot('#2e8b57', true).replace('<svg', '<svg style="vertical-align: -3px"')} Good &nbsp;&nbsp; ${dot('#e0a100', true).replace('<svg', '<svg style="vertical-align: -3px"')} Watch it &nbsp;&nbsp; ${dot('#c62828', true).replace('<svg', '<svg style="vertical-align: -3px"')} Needs work now</div>
<div class="three"><div><h3>Inside and lights</h3><table>${rated([['Horn, seat belts', 0], ['Dash warning lights', 0], ['Headlights, brake lights, signals', 0], ['Wipers and washers', 0], ['Cabin air filter', 1], ['Parking brake', 0]])}</table></div>
<div><h3>Under the hood</h3><table>${rated([['Engine oil', 0], ['Coolant, engine and inverter', 0], ['Brake fluid', 0], ['12-volt battery, 430 CCA', 0], ['Engine air filter', 0], ['Hoses and clamps', 0]])}</table></div>
<div><h3>Under the car</h3><table>${rated([['Brake pads front, 9 mm', 0], ['Brake pads rear, 8 mm', 0], ['Tires, 8/32 all around', 0], ['Steering and suspension', 0], ['Boots and driveshafts', 0], ['Exhaust and fuel lines', 0]])}</table></div></div>
<div class="r"><div><b>What we saw</b><br>Leaves in the cabin air filter box, removed. The filter itself is fine for now, plan on a new one at 15,000 miles ($54.95). Tires set to 35 front, 33 rear.</div><div style="border-left: 1px solid #ddd; padding-left: 12px"><b>See you again</b><br>When the display shows 15% oil life, or by 12/18/2026.<br>Technician 3127, R. Okafor</div></div>
<div style="position: absolute; left: 0.45in; right: 0.45in; bottom: 0.3in; font-size: 7.4pt; color: #666" class="center">The report card is a free look at your car and doesn’t replace the maintenance in your owner’s manual.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-06-18', odometer: km(5214), shop: 'Ocotillo Flats Honda', jobs: ['look-over'], arguable: ['tire-pressure', 'brake-check', 'battery-check', 'chassis-check', 'cooling-check', 'exhaust-check', 'seat-belts'], others: [], notDone: ['cabin-filter', 'oil', 'air-filter', 'brake-fluid'],
      advice: [{ text: 'New cabin air filter at 15,000 miles, $54.95', job: 'cabin-filter' }, { text: 'Next visit at 15% oil life or by 12/18/2026' }], vinEnd: '1294', car: CIVIC, number: '612408',
    }],
  },
  sheet: { print: 'ink', folds: 'none' },
};

const batteryTest: PretendPaper = {
  name: 'battery-test-torrent', size: [2.28],
  css: `.page { padding: 0.2in 0.12in 0.3in; font: 700 8.6pt/11pt 'Lucida Console', monospace; } pre { white-space: pre; } .big { font: 700 13pt/17pt Arial; text-align: center; border-top: 2px solid #000; border-bottom: 2px solid #000; margin: 5px 0; padding: 2px 0; }`,
  pages: [`<pre>${slip(28, ['^PARTS BARN #4471', '^COYOTE WELLS, AZ', '^520-555-0149', '', '02/07/2026        3:58 PM', '', 'VEHICLE BATTERY TEST'])}</pre><div class="big">REPLACE BATTERY</div><pre>${slip(28, [
    typed(['VOLTAGE:', 0], ['11.92 V', 19]), typed(['MEASURED:', 0], ['312 CCA', 19]), typed(['RATED:', 0], ['700 CCA', 19]), typed(['CHARGE:', 0], ['48 %', 22]), typed(['TEMPERATURE:', 0], ['71 F', 22]), typed(['TYPE:', 0], ['FLOODED', 19]), '', 'STARTER TEST', typed(['CRANKING', 0], ['NORMAL', 20]), typed(['VOLTS:', 0], ['10.02 V', 19]), typed(['TIME:', 0], ['740 MS', 20]), '', 'CHARGING SYSTEM TEST', typed(['NO PROBLEMS', 0], ['14.3 V', 20]), typed(['RIPPLE:', 0], ['NONE', 22]), '',
    'TORRENT 2008', 'TEST CODE 6QX4-1882-0417', 'TESTED BY MEL', '', '^NOTE: REPLACE BATTERY SOON.', '^COLD MORNINGS ARE HARD ON', '^WEAK BATTERIES.',
  ])}</pre>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2026-02-07', shop: 'Parts Barn', jobs: ['battery-check'], others: [], notDone: ['battery'], advice: [{ text: 'Replace battery soon', job: 'battery' }], car: { year: '2008', model: 'Torrent' }, number: '6QX4-1882-0417' }] },
  sheet: { print: 'thermal', roll: true },
};

type Angle = [string, string, string, string];
const wheel = (name: string, all: Angle[]) => `<table class="w"><tr><th colspan="4">${name}</th></tr><tr class="s"><td></td><td>Before</td><td>Specified Range</td><td>Actual</td></tr>${all.map(([what, before, range, now]) => `<tr><td>${what}</td><td class="${before.endsWith('!') ? 'red' : 'green'}">${before.replace('!', '')}°</td><td>${range}</td><td class="green">${now}°</td></tr>`).join('')}</table>`;
const alignment: PretendPaper = {
  name: 'alignment-printout-torrent', size: LETTER, shots: { bad: { sharper: 1.6 } },
  css: `
.page { padding: 0.5in; font: 9.4pt/12.6pt Arial, sans-serif; } h1 { font: 700 16pt/20pt Arial; } .top { display: flex; justify-content: space-between; border-bottom: 2px solid #1a3d7c; padding-bottom: 8px; } .four { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 22px; margin-top: 16px; }
.w td, .w th { border: 1px solid #8a94a6; padding: 4px 6px; text-align: center; } .w th { background: #1a3d7c; color: #fff; } .w .s td { background: #e9edf5; font-size: 8pt; } .w td:first-child { text-align: left; } .red { background: #f4b6b0; } .green { background: #bfe5c0; }`,
  pages: [`
<div class="top"><div><h1>True Track Alignment</h1>455 Foundry Row, Coyote Wells, AZ 85998<br>520-555-0168</div><div class="right">Work order: T-20931<br>12/19/2025 &nbsp; 10:26 AM<br>Technician: Beto</div></div>
<div style="display: flex; justify-content: space-between; margin-top: 10px"><div>Customer: Dana Whitlock<br>Vehicle: Pontiac : Torrent : 2005-09 : AWD<br>License: CGR2217</div><div class="right">Odometer: 149,402<br>VIN: ${TORRENT_VIN}</div></div>
<div class="four">${wheel('Front Left', [['Camber', '-0.6', '-1.1° to 0.4°', '-0.5'], ['Caster', '2.7', '1.9° to 3.4°', '2.7'], ['Toe', '0.31!', '-0.05° to 0.15°', '0.05']])}${wheel('Front Right', [['Camber', '-0.9', '-1.1° to 0.4°', '-0.7'], ['Caster', '2.9', '1.9° to 3.4°', '2.9'], ['Toe', '-0.18!', '-0.05° to 0.15°', '0.06']])}</div>
<table class="w" style="width: 3.4in; margin: 14px auto 0"><tr><th colspan="4">Front</th></tr><tr class="s"><td></td><td>Before</td><td>Specified Range</td><td>Actual</td></tr><tr><td>Cross Camber</td><td class="green">0.3°</td><td>-0.8° to 0.8°</td><td class="green">0.2°</td></tr><tr><td>Total Toe</td><td class="green">0.13°</td><td>-0.10° to 0.30°</td><td class="green">0.11°</td></tr><tr><td>Steer Ahead</td><td class="red">0.25°</td><td>-0.10° to 0.10°</td><td class="green">0.00°</td></tr></table>
<div class="four">${wheel('Rear Left', [['Camber', '-1.4!', '-1.2° to 0.2°', '-0.8'], ['Toe', '0.22!', '-0.05° to 0.15°', '0.04']])}${wheel('Rear Right', [['Camber', '-0.7', '-1.2° to 0.2°', '-0.7'], ['Toe', '0.09', '-0.05° to 0.15°', '0.05']])}</div>
<p style="margin-top: 18px">All four wheels are in the green now. Rear struts are new, so please come back after 1,000 miles for a free second look.</p>
<div style="position: absolute; bottom: 0.4in; left: 0.5in; right: 0.5in; font-size: 7.6pt; color: #555">Tire pressures: LF 30 RF 30 LR 30 RR 30 psi. Wheel lock used. Spec source: 2005-09 Torrent, all wheel drive.</div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2025-12-19', odometer: km(149402), shop: 'True Track Alignment', jobs: ['alignment'], arguable: ['tire-pressure'], others: [], advice: [{ text: 'Come back after 1,000 miles for a free second look', job: 'alignment' }], vinEnd: '0417', car: { make: 'Pontiac', model: 'Torrent' }, number: 'T-20931' }],
  },
  sheet: { print: 'ink', folds: 'half' },
};

const passed = (all: string[]) => all.map((what) => `<div class="i"><span>${what}</span><b>PASS</b></div>`).join('');
const stateInspection: PretendPaper = {
  name: 'state-inspection-corolla', size: LETTER, shots: { bad: { unreadable: true } },
  css: `.page { padding: 0.5in 0.6in; font: 9.4pt/12.4pt 'Liberation Sans', Arial; } h1 { font: 700 14pt/18pt 'Liberation Sans'; text-align: center; } .c { text-align: center; } h3 { border-bottom: 1.4px solid #000; font: 700 9.6pt/14pt 'Liberation Sans'; margin-top: 11px; } .g { display: grid; grid-template-columns: 1fr 1fr; gap: 0 30px; } .i { display: flex; justify-content: space-between; border-bottom: 0.6px dotted #888; }`,
  pages: [`
<h1>VEHICLE INSPECTION REPORT</h1><div class="c">STATE OF TEXAS &nbsp; ANNUAL SAFETY AND EMISSIONS INSPECTION &nbsp; (NOT A REGISTRATION)</div>
<h3>TEST RESULT</h3><div style="display: flex; justify-content: space-between; align-items: center"><div>Report number: 2618 4471 0063 9920<br>Inspection type: SAFETY / OBD EMISSIONS<br>Inspection date: 2026-02-24 &nbsp; Time: 09:41<br>Inspection expires: 02/2027</div><div style="border: 3px solid #000; font: 700 22pt/30pt 'Liberation Sans'; padding: 2px 22px">PASS</div></div>
<h3>VEHICLE</h3><div class="g"><div>Year / Make: 2014 TOYOTA<br>Model: COROLLA LE<br>VIN: ${vin('2T1BURHE', 'C140662', 'Z')}</div><div>License: NWG 4418 TX<br>Odometer: 117,630<br>GVW: UNDER 8,500 &nbsp; Fuel: GASOLINE</div></div>
<h3>STATION</h3><div class="g"><div>Station: 6P41187 LONE OAK INSPECTIONS<br>8820 FM 555, TALL GRASS, TX 78599</div><div>Inspector: 0417735 R. LUNA<br>Phone: (956) 555-0174</div></div>
<h3>SAFETY ITEMS</h3><div class="g"><div>${passed(['Horn', 'Windshield wipers', 'Mirror', 'Steering', 'Seat belts', 'Brakes, parking brake', 'Tires'])}</div><div>${passed(['Wheel assembly', 'Exhaust system', 'Tail, stop and plate lamps', 'Turn signals', 'Head lamps', 'Window tint', 'Gas cap'])}</div></div>
<h3>EMISSIONS ITEMS</h3><div class="g"><div>${passed(['Bulb check (MIL)', 'Communication'])}</div><div>${passed(['MIL command: OFF', 'Readiness: 1 NOT READY'])}</div></div>
<h3>FEES</h3><div style="width: 3.2in"><div class="i"><span>Safety inspection</span><span>$7.00</span></div><div class="i"><span>Emissions test</span><span>$18.50</span></div><div class="i"><b>Total paid to station</b><b>$25.50</b></div></div>
<p style="margin-top: 10px">The state’s portion of the inspection fee, $8.25, is collected when you register the vehicle. Keep this report. You need it to renew the registration within 90 days.</p>
<p style="margin-top: 10px">Inspector remarks: LR TIRE AT 3/32, ADVISED OWNER.</p>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-02-24', odometer: km(117630), shop: 'Lone Oak Inspections', cost: usd(25.5), jobs: ['inspection'], arguable: ['look-over', 'brake-check', 'seat-belts'], others: [], notDone: ['registration', 'new-tires', 'wipers'], advice: [{ text: 'Left rear tire at 3/32', job: 'new-tires' }, { text: 'Inspection expires 02/2027', job: 'inspection' }],
      vinEnd: '0662', car: { year: '2014', make: 'Toyota', model: 'Corolla' }, number: '2618 4471 0063 9920',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

const emissions: PretendPaper = {
  name: 'emissions-torrent', size: [8.5, 5.5],
  css: `.page { padding: 0.32in 0.42in; font: 700 9.4pt/12pt 'Courier New', monospace; } pre { white-space: pre; } h1 { font: 700 13pt/17pt Arial; } .f { position: absolute; right: 0.42in; top: 0.32in; border: 2px solid #000; padding: 3px 18px; font: 700 19pt/24pt Arial; }`,
  pages: [`
<h1>VEHICLE EMISSIONS INSPECTION REPORT</h1><div class="f">PASSED</div><pre>STATION 14  2950 N DEPOT RD, COYOTE WELLS AZ 85998      LANE 3
TEST DATE 06/02/2025  08:52 AM     CERTIFICATE V14-0602-3317

VIN    ${TORRENT_VIN}      PLATE     CGR2217 AZ
YEAR   2008                   MAKE      PONTIAC  TORRENT
ODOM   143,902                FUEL      GAS   CYL 6   AWD

ON-BOARD DIAGNOSTICS TEST                     RESULT
  MALFUNCTION LIGHT, KEY ON                   PASS
  MALFUNCTION LIGHT, ENGINE RUNNING           PASS
  CODES STORED: 0                             PASS
  MONITORS READY: 7 OF 8  (EVAP NOT READY)    PASS
GAS CAP PRESSURE TEST                         PASS
VISUAL: CATALYTIC CONVERTER                   PASS

FEE PAID  $17.00  VISA 4408        FIRST TEST THIS CYCLE

NEXT INSPECTION DUE BY 06/15/2027. THE STATE WAS NOTIFIED OF THIS
RESULT. YOU CAN RENEW YOUR REGISTRATION ONLINE TODAY AT
AZDRIVES.EXAMPLE. QUESTIONS: 1-800-555-0114</pre>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2025-06-02', odometer: km(143902), shop: 'Station 14', cost: usd(17), jobs: ['inspection'], others: [], notDone: ['registration'], advice: [{ text: 'Next inspection due by 06/15/2027', job: 'inspection' }], vinEnd: '0417', car: TORRENT, number: 'V14-0602-3317' }],
  },
  sheet: { print: 'laser', folds: 'half', paper: '#f1f6ee' },
};

const fees: [string, number][] = [['REGISTRATION FEE', 8], ['AIR QUALITY RESEARCH FEE', 1.5], ['VEHICLE LICENSE TAX', 28.47], ['PUBLIC SAFETY FEE', 32], ['CARD CONVENIENCE FEE', 1.2]];
const registration: PretendPaper = {
  name: 'registration-torrent', size: LETTER, shots: { bad: { sharper: 1.2 } },
  css: `.page { padding: 0.5in 0.55in; font: 9.6pt/12.6pt 'Liberation Sans', Arial; } h1 { font: 700 15pt/19pt 'Liberation Sans'; } .b { border: 1.2px solid #000; margin-top: 10px; } .b td { border: 0.8px solid #000; padding: 1px 5px 3px; } .b small { display: block; font-size: 6.6pt; line-height: 8.4pt; } .cut { border-top: 1px dashed #000; margin: 20px 0 12px; } .fee { width: 3.6in; margin-top: 8px; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><div><h1>ARIZONA MOTOR VEHICLE DIVISION</h1>VEHICLE REGISTRATION RENEWAL &nbsp; RECEIPT AND REGISTRATION CARD</div><div class="right">Date issued: JUN 08 2026<br>Transaction: 26159-004471-W<br>Page 1 of 1</div></div>
<div class="b"><table><tr><td><small>PLATE</small><b>CGR2217</b></td><td><small>EXPIRES</small><b>06/15/2027</b></td><td><small>EFFECTIVE</small>06/16/2026</td><td><small>TERM</small>1 YEAR</td></tr><tr><td colspan="2"><small>VEHICLE IDENTIFICATION NUMBER</small>${TORRENT_VIN}</td><td><small>YEAR / MAKE</small>2008 PONT</td><td><small>MODEL / BODY</small>TORRENT / 4DSW</td></tr><tr><td colspan="2"><small>REGISTERED OWNER</small>WHITLOCK DANA<br>218 N PALO BREA LN<br>OCOTILLO FLATS AZ 85999</td><td><small>FIRST REGISTERED</small>06/2008</td><td><small>EMISSIONS</small>COMPLIANT 06/02/2025</td></tr></table></div>
<table class="fee">${fees.map(([what, fee]) => `<tr><td>${what}</td><td class="right">$${money(fee)}</td></tr>`).join('')}<tr><td><b>TOTAL PAID</b></td><td class="right"><b>$${money(sum(...fees.map(([, fee]) => fee)))}</b></td></tr><tr><td>PAID BY VISA 4408</td><td class="right">06/08/2026</td></tr></table>
<p style="margin-top: 12px">Put the new sticker for 2027 on the upper left corner of your plate. Your insurance company must keep your policy active with the MVD. Keep this card in the vehicle.</p>
<div class="cut"></div><div style="display: flex; gap: 0.5in; align-items: center"><div style="background: #2a7d46; color: #fff; width: 1.5in; height: 1in; text-align: center; font: 700 30pt/44pt Arial; padding-top: 6px">2027<div style="font: 700 10pt/12pt Arial">JUN &nbsp; CGR2217</div></div><div>Peel off here and place it over the old sticker.<br>If it is lost, a new one costs $5.00.</div></div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2026-06-08', shop: 'Arizona Motor Vehicle Division', cost: usd(sum(...fees.map(([, fee]) => fee))), jobs: ['registration'], others: [], notDone: ['inspection', 'insurance'], advice: [{ text: 'Expires 06/15/2027', job: 'registration' }], vinEnd: '0417', car: TORRENT, number: '26159-004471-W' }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

const card = `<div class="card"><div class="h"><b>CHOLLA MUTUAL INSURANCE</b><span>AZ</span></div><div class="c">EVIDENCE OF INSURANCE</div>
<div class="g"><div><small>POLICY NUMBER</small>CM-4471-0163</div><div><small>NAIC</small>99817</div><div><small>EFFECTIVE DATE</small>10/30/2026</div><div><small>EXPIRATION DATE</small>04/30/2027</div></div>
<div class="g"><div><small>YEAR / MAKE / MODEL</small>2026 HONDA CIVIC HYBRID</div><div><small>VEHICLE IDENTIFICATION NO.</small>${CIVIC_VIN}</div></div><div style="margin-top: 5px"><small>INSURED</small>DANA WHITLOCK<br>218 N PALO BREA LN, OCOTILLO FLATS, AZ 85999</div>
<div class="s">Agent: Marisol Vega, 480-555-0109. Claims day and night: 1-800-555-0187. This card must be kept in the insured vehicle and shown on demand.</div></div>`;
const insurance: PretendPaper = {
  name: 'insurance-card-civic', size: LETTER,
  css: `.page { padding: 0.6in 0.7in; font: 10pt/13.4pt 'Liberation Sans', Arial; } .card { width: 3.6in; height: 2.35in; border: 1px dashed #555; padding: 9px 12px; font-size: 8.2pt; line-height: 10.4pt; } .card .h { display: flex; justify-content: space-between; color: #1e5b3a; font-size: 10pt; } .card .c { text-align: center; font-weight: 700; margin: 3px 0; } .g { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; } small { display: block; font-size: 5.8pt; line-height: 7.4pt; color: #444; } .s { font-size: 6pt; line-height: 7.4pt; margin-top: 7px; }`,
  pages: [`
<b style="font-size: 14pt; color: #1e5b3a">Cholla Mutual Insurance</b><br>PO Box 5550, Hollow Bend, MO 63999<div style="margin: 26px 0 18px">Dana Whitlock<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</div>
<p><b>Your new ID cards.</b> Thank you for staying with us for another six months. Please put one card into the glove compartment of the car and carry the other one with you. The cards are only good while your policy is active.</p>
<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.1in; margin: 26px -0.2in 0">${card}${card}</div>
<p style="margin-top: 26px">Your coverages: liability 100/300/100, collision with a deductible of $500, comprehensive with full glass. The bill comes in a separate envelope. You can also find your cards in our app.</p>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2026-10-30', shop: 'Cholla Mutual Insurance', jobs: ['insurance'], others: [], advice: [{ text: 'Expires 04/30/2027', job: 'insurance' }], vinEnd: '1294', car: CIVIC, number: 'CM-4471-0163' }] },
  sheet: { print: 'laser', folds: 'letter' },
};

export const papers = [strutEstimate, declined, bodyShop, mpiTorrent, mpiCivic, batteryTest, alignment, stateInspection, emissions, registration, insurance];
