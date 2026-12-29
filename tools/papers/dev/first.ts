import { cents, km, LETTER, liters, money, sum, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');

const lube = 69.99;
const fee = 3.95;
const coupon = 10;
const lubeTax = cents((lube - coupon) * 0.081);
const lubeTotal = sum(lube, fee, -coupon, lubeTax);

const quickLube: PretendPaper = {
  name: 'quick-lube-torrent',
  size: LETTER,
  css: `
.page { padding: 0.45in 0.5in; font: 9.6pt/12.5pt 'Liberation Sans', Arial, sans-serif; }
.top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #111; padding-bottom: 8px; }
.logo { font: italic 900 25pt/25pt 'Arial Black', Arial; letter-spacing: -1px; }
.logo small { display: block; font: 700 8.5pt/12pt 'Liberation Sans'; letter-spacing: 3px; }
.who { display: grid; grid-template-columns: 1.35fr 1.1fr 1fr; gap: 4px 16px; padding: 10px 0; border-bottom: 1px solid #111; }
.who b { display: inline-block; width: 66px; font-weight: 400; color: #333; }
h2 { font: 700 10.5pt/15pt 'Liberation Sans'; background: #111; color: #fff; padding: 1px 6px; margin: 12px 0 4px; }
td { padding: 2px 6px; vertical-align: top; }
.sums { width: 3in; margin: 8px 0 0 auto; }
.sums .all td { border-top: 1.5px solid #111; font-weight: 700; font-size: 12pt; padding-top: 5px; }
.checks td { border-bottom: 0.6px dotted #777; }
.next { margin-top: 16px; border: 2px solid #111; padding: 8px 12px; display: flex; justify-content: space-between; font-size: 12pt; }
.small { font-size: 7.4pt; line-height: 9.5pt; margin-top: 14px; color: #222; }`,
  pages: [`
<div class="top">
  <div class="logo">Dusty’s 10-Minute Lube<small>OIL CHANGE &nbsp; FILTERS &nbsp; WIPERS &nbsp; FLUIDS</small></div>
  <div class="right"><b>Store #0118</b><br>2209 E Sidewinder Ave<br>Coyote Wells, AZ 85998<br>(520) 555-0118</div>
</div>
<div class="who">
  <div><b>Invoice:</b> 0118-226093</div><div><b>Date:</b> 03/14/2026</div><div><b>Time in/out:</b> 10:42a / 11:01a</div>
  <div><b>Customer:</b> D. WHITLOCK</div><div><b>Phone:</b> (480) 555-0163</div><div><b>Bay / Tech:</b> 2 / JAVI M.</div>
  <div><b>Vehicle:</b> 2008 PONTIAC TORRENT</div><div><b>Engine:</b> 3.4L V6 VIN F</div><div><b>Mileage:</b> 151,204</div>
</div>
<h2>TODAY’S SERVICES</h2>
<table>
  <tr><td style="width: 74%">Full Service Oil Change - High Mileage 5W-30 (up to 5 qts)</td><td class="right">$${money(lube)}</td></tr>
  <tr><td>&nbsp; &nbsp; Oil filter DL-3980 &nbsp; 1 @ incl.</td><td class="right">0.00</td></tr>
  <tr><td>&nbsp; &nbsp; Windshield washer fluid topped off</td><td class="right">0.00</td></tr>
  <tr><td>Shop supplies / used oil recycling fee</td><td class="right">${money(fee)}</td></tr>
  <tr><td>Coupon DUST10 - $10 off any full service</td><td class="right">-${money(coupon)}</td></tr>
</table>
<table class="sums">
  <tr><td>Subtotal</td><td class="right">$${money(sum(lube, fee, -coupon))}</td></tr>
  <tr><td>Sales tax 8.1%</td><td class="right">${money(lubeTax)}</td></tr>
  <tr class="all"><td>TOTAL</td><td class="right">$${money(lubeTotal)}</td></tr>
  <tr><td>VISA ************4408</td><td class="right">$${money(lubeTotal)}</td></tr>
  <tr><td>Balance due</td><td class="right">$0.00</td></tr>
</table>
<h2>WHAT WE CHECKED</h2>
<table class="checks">
  <tr><td style="width: 32%">Coolant reservoir</td><td style="width: 18%">OK</td><td style="width: 32%">Tire pressure front</td><td>Set to 30 PSI</td></tr>
  <tr><td>Brake fluid level</td><td>OK</td><td>Tire pressure rear</td><td>Set to 30 PSI</td></tr>
  <tr><td>Power steering fluid</td><td>OK</td><td>Wiper blades</td><td>OK</td></tr>
  <tr><td>Transmission fluid</td><td>Sealed</td><td>Lights</td><td>OK</td></tr>
  <tr><td>Engine air filter</td><td>OK</td><td>Serpentine belt</td><td>OK</td></tr>
  <tr><td>Cabin air filter</td><td><b>Dirty - declined</b></td><td>Battery</td><td>Not tested</td></tr>
</table>
<div class="next"><div><b>NEXT SERVICE DUE</b></div><div>06/14/2026 &nbsp;or&nbsp; 156,204 miles</div></div>
<div class="small">We recommend an oil change every 5,000 miles or 3 months, whichever comes first. Please check your oil level and look for leaks after your first drive. Our work is guaranteed for 30 days. Keep this invoice for your records. Tell us how we did: dustyslube.example/0118</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-03-14', odometer: km(151204), shop: 'Dusty’s 10-Minute Lube', cost: usd(lubeTotal),
      jobs: ['oil', 'washer-fluid', 'tire-pressure', 'look-over'], arguable: ['belt-check'], others: [], notDone: ['cabin-filter', 'battery-check', 'air-filter', 'wipers', 'transmission-fluid'],
      parts: ['High Mileage 5W-30, up to 5 qt', 'Oil filter DL-3980'], advice: [{ text: 'Cabin air filter: dirty, declined', job: 'cabin-filter' }, { text: 'Next service due 06/14/2026 or 156,204 miles', job: 'oil' }],
      car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '0118-226093',
    }],
  },
  shots: { good: { on: 'oak', megapixels: 5 }, usual: { on: 'seat', megapixels: 12 }, bad: { sharper: 2, on: 'concrete', megapixels: 3 } },
};

const tire = 148.0;
const tires = cents(4 * tire);
const mount = cents(4 * 24);
const tpms = cents(4 * 5.5);
const scrap = cents(4 * 3.5);
const valve = cents(4 * 2);
const rebate = 60;
const align = 99.95;
const tireTax = cents(sum(tires, tpms) * 0.0835);
const tireTotal = sum(tires, mount, tpms, scrap, valve, align, -rebate, tireTax);

export const RIM_COUNTRY = `
.page { padding: 0.4in 0.45in; font: 9pt/11.5pt 'Liberation Sans Narrow', 'Arial Narrow', Arial; }
.top { display: flex; justify-content: space-between; }
.logo { font: 700 23pt/24pt 'Bahnschrift', Arial; color: #a51d22; }
.logo span { color: #222; }
h1 { font: 700 13pt/16pt 'Liberation Sans'; text-align: right; }
.grid { margin-top: 10px; border: 1px solid #222; }
.grid td { border: 1px solid #222; padding: 2px 5px; vertical-align: top; width: 25%; }
.grid i { display: block; font: 6.6pt/8pt 'Liberation Sans'; color: #444; }
.items { margin-top: 12px; }
.items th { background: #a51d22; color: #fff; font: 700 8pt/13pt 'Liberation Sans'; padding: 1px 5px; }
.items td { padding: 3px 5px; border-bottom: 0.6px solid #bbb; vertical-align: top; }
.items small { display: block; color: #333; font-size: 7.8pt; line-height: 9.5pt; }
.low { display: flex; gap: 18px; margin-top: 12px; align-items: flex-start; }
.tread td, .tread th { border: 1px solid #222; padding: 2px 7px; text-align: center; font-size: 8.4pt; }
.sums { width: 2.7in; margin-left: auto; }
.sums td { padding: 2px 5px; }
.sums .all td { font: 700 11pt/15pt 'Liberation Sans'; border-top: 1.5px solid #222; border-bottom: 1.5px solid #222; }
.fine { font-size: 7.2pt; line-height: 8.8pt; margin-top: 14px; }`;

const tireShop: PretendPaper = {
  name: 'tires-torrent',
  size: LETTER,
  css: RIM_COUNTRY,
  pages: [`
<div class="top">
  <div><div class="logo">RIM <span>COUNTRY</span> TIRE</div>Store AZ-14 &nbsp; 880 S Javelina Way, Coyote Wells, AZ 85998<br>Phone 520-555-0135 &nbsp; Mon-Fri 8-6, Sat 8-5</div>
  <div><h1>SALES INVOICE</h1><div class="right">Invoice # 1407735518<br>Page 1 of 1</div></div>
</div>
<table class="grid">
  <tr><td><i>CUSTOMER</i>WHITLOCK, DANA<br>218 N PALO BREA LN<br>OCOTILLO FLATS AZ 85999</td><td><i>VEHICLE</i>2008 PONTIAC TORRENT AWD<br>LIC: CGR-2217 AZ</td><td><i>MILEAGE</i>146,930</td><td><i>INVOICE DATE</i>10/04/2025<br><i>SALESPERSON</i>TROY B 0221</td></tr>
  <tr><td><i>PHONE</i>480-555-0163</td><td><i>TORQUE</i>100 FT LBS - RECHECK AFTER 50 MILES</td><td><i>INFLATION F / R</i>30 / 30 PSI</td><td><i>PROMISED</i>10/04/2025 1:30 PM</td></tr>
</table>
<table class="items">
  <tr><th style="width: 11%">ARTICLE</th><th style="width: 6%" class="right">QTY</th><th>DESCRIPTION</th><th style="width: 11%" class="right">PRICE</th><th style="width: 9%" class="right">FET</th><th style="width: 13%" class="right">EXTENDED</th></tr>
  <tr><td>28114</td><td class="right">4</td><td>235/65 R17 104T SL YOKOHAMA GEOLANDAR CV G058 BSW<small>65,000 MILE TREADWEAR WARRANTY &nbsp; DOT 2325 (4)</small></td><td class="right">${money(tire)}</td><td class="right">.00</td><td class="right">${money(tires)}</td></tr>
  <tr><td>80017</td><td class="right">4</td><td>INSTALLATION AND LIFETIME SPIN BALANCING</td><td class="right">24.00</td><td></td><td class="right">${money(mount)}</td></tr>
  <tr><td>80640</td><td class="right">4</td><td>TPMS SERVICE KIT T-10</td><td class="right">5.50</td><td></td><td class="right">${money(tpms)}</td></tr>
  <tr><td>80219</td><td class="right">4</td><td>TIRE DISPOSAL FEE</td><td class="right">3.50</td><td></td><td class="right">${money(scrap)}</td></tr>
  <tr><td>80220</td><td class="right">4</td><td>STATE TIRE FEE</td><td class="right">2.00</td><td></td><td class="right">${money(valve)}</td></tr>
  <tr><td>81100</td><td class="right">1</td><td>4-WHEEL ALIGNMENT<small>TOE SET FRONT AND REAR, PRINTOUT ATTACHED</small></td><td class="right">${money(align)}</td><td></td><td class="right">${money(align)}</td></tr>
  <tr><td>99060</td><td class="right">1</td><td>INSTANT SAVINGS - SET OF 4</td><td class="right">-60.00</td><td></td><td class="right">-${money(rebate)}</td></tr>
</table>
<div class="low">
  <table class="tread" style="width: 3.3in">
    <tr><th colspan="5" style="text-align: center">TREAD DEPTH IN 32NDS, OLD TIRES</th></tr>
    <tr><td></td><td>LF</td><td>RF</td><td>LR</td><td>RR</td></tr>
    <tr><td>OUT</td><td>3</td><td>3</td><td>4</td><td>4</td></tr>
    <tr><td>CTR</td><td>4</td><td>3</td><td>4</td><td>4</td></tr>
    <tr><td>IN</td><td>2</td><td>2</td><td>4</td><td>3</td></tr>
  </table>
  <table class="sums">
    <tr><td>MERCHANDISE</td><td class="right">${money(sum(tires, tpms, -rebate))}</td></tr>
    <tr><td>SERVICES AND FEES</td><td class="right">${money(sum(mount, scrap, valve, align))}</td></tr>
    <tr><td>SALES TAX 8.35%</td><td class="right">${money(tireTax)}</td></tr>
    <tr class="all"><td>TOTAL</td><td class="right">$${money(tireTotal)}</td></tr>
    <tr><td>MASTERCARD XXXX7120</td><td class="right">${money(tireTotal)}</td></tr>
    <tr><td>BALANCE</td><td class="right">.00</td></tr>
  </table>
</div>
<div class="fine"><b>FREE ROTATION AND BALANCE.</b> Come back every 6,000 miles or 6 months to keep your mileage warranty. Next rotation due at 152,930 miles. Bring this invoice.<br><b>FRONT BRAKE PADS MEASURED 4 MM. We recommend new pads soon. We do not sell brakes.</b><br>All claims need this invoice. Tires with less than 2/32 inch of tread left are worn out and carry no warranty. Lug nuts must be checked again after 50 miles.</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-10-04', odometer: km(146930), shop: 'Rim Country Tire', cost: usd(tireTotal),
      jobs: ['new-tires', 'wheel-balance', 'alignment'], arguable: ['tire-pressure', 'brake-check'], others: [], notDone: ['tire-rotation', 'front-pads'],
      parts: ['Yokohama Geolandar CV G058 235/65R17 104T, 4', 'TPMS service kit T-10, 4'],
      advice: [{ text: 'Front brake pads measured 4 mm. New pads recommended soon.', job: 'front-pads' }, { text: 'Next rotation due at 152,930 miles', job: 'tire-rotation' }],
      car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '1407735518',
    }],
  },
  shots: { good: { on: 'counter' }, usual: { on: 'walnut' }, bad: { sharper: 1.5, on: 'cloth' } },
};

const padLabor = cents(1.8 * 128);
const flushLabor = cents(0.7 * 128);
const pads = 62.4;
const rotors = cents(2 * 71.85);
const fluid = 14.5;
const supplies = 18.5;
const garageTax = cents(sum(pads, rotors, fluid) * 0.0725);
const garageTotal = sum(padLabor, flushLabor, pads, rotors, fluid, supplies, garageTax);

const garage: PretendPaper = {
  name: 'garage-brakes-torrent',
  size: LETTER,
  css: `
.page { padding: 0.55in 0.6in; font: 10pt/13pt 'Calibri', 'Carlito', sans-serif; }
.top { text-align: center; }
.top h1 { font: 700 19pt/23pt 'Georgia', serif; }
.meta { display: flex; justify-content: space-between; margin: 14px 0 8px; }
.meta td { padding: 0 8px 1px 0; }
.meta td:first-child { font-weight: 700; }
.ccc { border-top: 1px solid #000; padding: 6px 0; }
.ccc p { margin: 2px 0; }
h3 { font-size: 10.5pt; border-bottom: 1px solid #000; margin-top: 10px; }
.t td, .t th { padding: 1.5px 6px 1.5px 0; }
.sums { width: 2.6in; margin: 12px 0 0 auto; }
.sums td { padding: 1px 0; }
.rec { margin-top: 14px; border: 1px solid #000; padding: 6px 8px; }
.sign { margin-top: 26px; font-size: 8.5pt; line-height: 11pt; }
.paid { position: absolute; right: 2.2in; bottom: 1.9in; transform: rotate(-14deg); border: 4px solid #b3202a; color: #b3202a; font: 900 27pt/34pt 'Arial Black', Arial; padding: 0 14px; opacity: 0.78; }
.hand { font: 17pt/18pt 'Segoe Script', cursive; color: #1c2c78; }`,
  pages: [`
<div class="top"><h1>Lopez &amp; Daughter Auto Repair</h1>37 Cannery Row, Unit C &nbsp;•&nbsp; Coyote Wells, AZ 85998 &nbsp;•&nbsp; (520) 555-0172<br>ASE Certified &nbsp;•&nbsp; Family owned since 1989</div>
<div class="meta">
  <table style="width: auto"><tr><td>Customer</td><td>Dana Whitlock</td></tr><tr><td></td><td>218 N Palo Brea Ln, Ocotillo Flats, AZ 85999</td></tr><tr><td>Phone</td><td>(480) 555-0163</td></tr><tr><td>Vehicle</td><td>2008 Pontiac Torrent AWD, 3.4L V6, white</td></tr><tr><td>VIN</td><td>${TORRENT_VIN}</td></tr></table>
  <table style="width: auto"><tr><td>Invoice No.</td><td>24417</td></tr><tr><td>Date</td><td>November 21, 2025</td></tr><tr><td>Mileage</td><td>148,356</td></tr><tr><td>Plate</td><td>CGR2217</td></tr></table>
</div>
<div class="ccc">
<p><b>Complaint:</b> Customer says the front brakes grind when stopping from highway speed. Pedal shakes.</p>
<p><b>Cause:</b> Front pads worn to 1 mm, inner pad on the left side down to the metal. Both rotors scored and below minimum thickness. Brake fluid tested at 4% water.</p>
<p><b>Correction:</b> Replaced front brake pads and both front rotors. Cleaned and lubricated caliper slides. Flushed brake system with DOT 3 until clear. Road tested, no noise, pedal firm.</p>
</div>
<h3>Labor</h3>
<table class="t"><tr><th>Description</th><th class="right">Hours</th><th class="right">Rate</th><th class="right">Amount</th></tr>
<tr><td>R&amp;R front brake pads and rotors</td><td class="right">1.80</td><td class="right">128.00</td><td class="right">${money(padLabor)}</td></tr>
<tr><td>Brake fluid flush, all four wheels</td><td class="right">0.70</td><td class="right">128.00</td><td class="right">${money(flushLabor)}</td></tr></table>
<h3>Parts</h3>
<table class="t"><tr><th>Part no.</th><th>Description</th><th class="right">Qty</th><th class="right">Price</th><th class="right">Amount</th></tr>
<tr><td>QC1159</td><td>Wagner QuickStop ceramic pads, front</td><td class="right">1</td><td class="right">62.40</td><td class="right">${money(pads)}</td></tr>
<tr><td>BD126153</td><td>Brake rotor, front</td><td class="right">2</td><td class="right">71.85</td><td class="right">${money(rotors)}</td></tr>
<tr><td>DOT3-32</td><td>Brake fluid DOT 3, qt</td><td class="right">1</td><td class="right">14.50</td><td class="right">${money(fluid)}</td></tr></table>
<table class="sums">
<tr><td>Labor</td><td class="right">${money(sum(padLabor, flushLabor))}</td></tr><tr><td>Parts</td><td class="right">${money(sum(pads, rotors, fluid))}</td></tr><tr><td>Shop supplies</td><td class="right">${money(supplies)}</td></tr><tr><td>Tax (parts only)</td><td class="right">${money(garageTax)}</td></tr>
<tr><td><b>Total</b></td><td class="right"><b>$${money(garageTotal)}</b></td></tr><tr><td>Paid, check #1183</td><td class="right">${money(garageTotal)}</td></tr><tr><td>Balance due</td><td class="right">$0.00</td></tr></table>
<div class="rec"><b>Recommended, not done today:</b> Rear brake shoes at 3 mm, replace within 5,000 miles. Left front CV axle boot starting to crack. Serpentine belt has cracks, original belt?</div>
<div class="sign">I authorize the above work. All parts are new unless noted. 12 month / 12,000 mile warranty on parts and labor.<br><br><span class="hand">Dana Whitlock</span><br>_______________________________________ &nbsp; Customer signature</div>
<div class="paid">PAID</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2025-11-21', odometer: km(148356), shop: 'Lopez & Daughter Auto Repair', cost: usd(garageTotal),
      jobs: ['front-pads', 'brake-fluid'], arguable: ['brake-check'], others: [], notDone: ['rear-pads', 'drive-belt'],
      parts: ['Wagner QuickStop ceramic pads, front QC1159', 'Brake rotor, front BD126153, 2', 'Brake fluid DOT 3, 1 qt'],
      advice: [
        { text: 'Rear brake shoes at 3 mm, replace within 5,000 miles', job: 'rear-pads' },
        { text: 'Left front CV axle boot starting to crack' },
        { text: 'Serpentine belt has cracks', job: 'drive-belt' },
      ],
      vinEnd: TORRENT_VIN.slice(-4), car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '24417',
    }],
  },
  shots: { good: { on: 'walnut' }, usual: { on: 'oak' }, bad: { on: 'walnut' } },
};

const battery = 214.99;
const core = 22;
const washers = cents(2 * 3.49);
const saved = 20;
const storeTax = cents((battery + washers - saved) * 0.0785);
const storeTotal = sum(battery, core, washers, -saved, storeTax, -core);

const partsStore: PretendPaper = {
  name: 'parts-battery',
  size: [3.15],
  css: `
.page { padding: 0.22in 0.17in 0.3in; font: 700 8.6pt/11pt 'Consolas', 'Liberation Mono', monospace; }
.logo { font: 900 21pt/22pt 'Arial Black', Arial; text-align: center; letter-spacing: -1px; }
.c { text-align: center; }
.r { display: flex; justify-content: space-between; }
.i { padding-left: 1.1em; }
hr { border: 0; border-top: 1.2px dashed #000; margin: 5px 0; }
.big { font-size: 12.5pt; line-height: 17pt; }
.bars { height: 0.42in; margin: 8px auto 2px; width: 2.4in; background: repeating-linear-gradient(90deg, #000 0 2px, #fff 2px 3px, #000 3px 4px, #fff 4px 7px, #000 7px 10px, #fff 10px 12px, #000 12px 13px, #fff 13px 15px); }`,
  pages: [`
<div class="logo">PARTS BARN</div>
<div class="c">STORE 4471<br>1650 W GILA BEND LOOP<br>COYOTE WELLS, AZ 85998<br>(520) 555-0149</div>
<hr>
<div class="r"><span>REG 02 TRN 118204</span><span>CASHIER: MEL</span></div>
<div class="r"><span>02/07/2026</span><span>4:16 PM</span></div>
<div>MEMBER: D WHITLOCK ****0163</div>
<hr>
<div>48-DLG &nbsp;DURALIFE GOLD BATTERY</div>
<div class="i">H6 AGM 760 CCA 36 MO WARR</div>
<div class="r i"><span>1 @ 214.99</span><span>${money(battery)} T</span></div>
<div class="r i"><span>CORE CHARGE</span><span>${money(core)}</span></div>
<div>BW-2 &nbsp;&nbsp;BATT TERMINAL WASHERS</div>
<div class="r i"><span>2 @ 3.49</span><span>${money(washers)} T</span></div>
<div>*** MEMBER SAVINGS ***</div>
<div class="r i"><span>$20 OFF BATTERY</span><span>-${money(saved)}</span></div>
<div>CORE RETURN</div>
<div class="r i"><span>1 @ -22.00</span><span>-${money(core)}</span></div>
<hr>
<div class="r"><span>SUBTOTAL</span><span>${money(sum(battery, washers, -saved))}</span></div>
<div class="r"><span>SALES TAX 7.85%</span><span>${money(storeTax)}</span></div>
<div class="r big"><span>TOTAL</span><span>$${money(storeTotal)}</span></div>
<div class="r"><span>CASH TENDERED</span><span>240.00</span></div>
<div class="r"><span>CHANGE</span><span>${money(240 - storeTotal)}</span></div>
<hr>
<div>VEH: 2008 PONTIAC TORRENT 3.4L</div>
<div>FREE BATTERY TESTING AND INSTALLATION ON MOST VEHICLES. ASK US!</div>
<hr>
<div class="c">YOU SAVED $20.00 TODAY<br>POINTS BALANCE: 1,482</div>
<div class="bars"></div>
<div class="c">4471 02 118204 020726</div>
<br>
<div class="c">RETURNS WITHIN 90 DAYS WITH<br>RECEIPT. SEE STORE FOR DETAILS.<br>THANK YOU FOR SHOPPING<br>PARTS BARN</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'parts', on: '2026-02-07', shop: 'Parts Barn', cost: usd(storeTotal), jobs: [], others: [], meant: ['battery'], notDone: ['battery-check'],
      parts: ['Duralife Gold battery H6 AGM 760 CCA, 48-DLG', 'Battery terminal washers BW-2, 2'],
      car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '118204',
    }],
  },
  sheet: { print: 'thermal', roll: true, paper: '#f6f6f4' },
  shots: { good: { on: 'desk' }, usual: { on: 'oak' }, bad: { on: 'seat' } },
};

const gallons = 9.412;
const price = 3.459;
const fill = cents(gallons * price);

const fuel: PretendPaper = {
  name: 'fuel-civic',
  size: [2.28],
  css: `
.page { padding: 0.2in 0.12in 0.3in; font: 700 8.4pt/10.6pt 'Lucida Console', 'Liberation Mono', monospace; }
.c { text-align: center; }
.r { display: flex; justify-content: space-between; }`,
  pages: [`
<div class="c">WELCOME TO<br>ROADRUNNER FUEL #27<br>9001 N STATE RT 555<br>OCOTILLO FLATS AZ<br>480-555-0127</div>
<br>
<div class="r"><span>08/22/26</span><span>17:48:09</span></div>
<div>TRAN# 9035561</div>
<div>AUTH# 04418C</div>
<div>VISA CREDIT</div>
<div>XXXXXXXXXXXX4408</div>
<div>ENTRY: CHIP READ</div>
<br>
<div class="r"><span>PUMP#</span><span>06</span></div>
<div class="r"><span>REGULAR UNL</span><span>87</span></div>
<div class="r"><span>GALLONS</span><span>${gallons.toFixed(3)}</span></div>
<div class="r"><span>PRICE/GAL</span><span>$${price.toFixed(3)}</span></div>
<div class="r"><span>FUEL TOTAL</span><span>$${money(fill)}</span></div>
<br>
<div class="r"><span>TOTAL</span><span>$${money(fill)}</span></div>
<br>
<div class="c">SAVE 10C/GAL TODAY WITH<br>ROADRUNNER REWARDS<br>THANK YOU COME AGAIN</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'fuel', on: '2026-08-22', shop: 'Roadrunner Fuel #27', cost: usd(fill), jobs: [], others: [], liters: liters(gallons), number: '9035561',
    }],
  },
  sheet: { print: 'thermal', roll: true, paper: '#f4f4f2' },
  shots: { good: { on: 'counter' }, usual: { on: 'seat' }, bad: { on: 'concrete' } },
};

export const papers = [quickLube, tireShop, garage, partsStore, fuel];
