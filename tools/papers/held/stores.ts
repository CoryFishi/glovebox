// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, LETTER, liters, money, slip, sum, typed, usd, type PretendPaper } from '../kit.ts';

const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

const pads = [54.99, 2 * 61.35, 11.49, 3.98];
const padTax = cents(sum(...pads) * 0.081);
const counter: PretendPaper = {
  name: 'parts-counter-brakes-torrent', size: [8.5, 5.5],
  css: `.page { padding: 0.3in 0.4in; font: 9pt/11.6pt 'Arial Narrow', 'Liberation Sans Narrow', Arial; } .h { display: grid; grid-template-columns: 1.3fr 1fr 1fr; border: 1px solid #14306b; } .h > div { padding: 5px 8px; border-right: 1px solid #14306b; } .h > div:last-child { border: 0; } h1 { font: 700 15pt/18pt 'Arial Narrow'; color: #14306b; } th { background: #14306b; color: #fff; padding: 2px 6px; font-size: 8pt; } td { padding: 2px 6px; } table { margin-top: 8px; } .t { width: 2.3in; margin-left: auto; }`,
  pages: [`
<div class="h"><div><h1>CACTUS WREN AUTO PARTS</h1>1190 S Depot St, Coyote Wells, AZ 85998<br>520-555-0186 &nbsp; Store 41</div><div>Sold to<br><b>CASH CUSTOMER</b><br>Attn: DANA<br>PO: TORRENT 08</div><div>Invoice <b>641-227118</b><br>07/21/2026 &nbsp; 17:44<br>Counter 6 &nbsp; Emp 118<br>Page 1/1</div></div>
<table><tr><th>Line</th><th>Part number</th><th>Description</th><th class="right">Qty</th><th class="right">List</th><th class="right">Net</th><th class="right">Extended</th></tr><tr><td>SS</td><td>SS-7985-X</td><td>DISC PAD SET, FRONT, CERAMIC</td><td class="right">1</td><td class="right">81.29</td><td class="right">54.99</td><td class="right">54.99</td></tr><tr><td>UP</td><td>48880248</td><td>ROTOR, FRONT 11.65 IN</td><td class="right">2</td><td class="right">94.10</td><td class="right">61.35</td><td class="right">122.70</td></tr><tr><td>BK</td><td>35901</td><td>FLUID, BRK DOT3 32 OZ</td><td class="right">1</td><td class="right">15.99</td><td class="right">11.49</td><td class="right">11.49</td></tr><tr><td>PRM</td><td>24110</td><td>GREASE, CERAMIC PKT</td><td class="right">2</td><td class="right">2.99</td><td class="right">1.99</td><td class="right">3.98</td></tr></table>
<table class="t"><tr><td>Subtotal</td><td class="right">${money(sum(...pads))}</td></tr><tr><td>Tax 8.1000%</td><td class="right">${money(padTax)}</td></tr><tr><td><b>Total</b></td><td class="right"><b>${money(sum(...pads, padTax))}</b></td></tr><tr><td>Bank card XXXX5120</td><td class="right">${money(sum(...pads, padTax))}</td></tr></table>
<div style="position: absolute; left: 0.4in; bottom: 0.3in; width: 4.6in; font-size: 7.4pt; line-height: 9pt">All goods returned must be accompanied by this invoice. Bed new pads with ten stops from 35 mph. Rotor minimum thickness 26.4 mm.<br><br>Customer signature X ______________________</div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'parts', on: '2026-07-21', shop: 'Cactus Wren Auto Parts', cost: usd(sum(...pads, padTax)), jobs: [], others: [], meant: ['front-pads', 'brake-fluid'], parts: ['Brake pads SS-7985-X, front', 'Rotors 48880248, 2', 'Brake fluid DOT 3, 32 oz', 'Ceramic grease, 2'], car: { year: '2008', model: 'Torrent' }, number: '641-227118' }],
  },
};

const nook = [21.99, 26.49, -6];
const nookTax = cents(sum(...nook) * 0.081);
const filters: PretendPaper = {
  name: 'parts-filters-civic', size: [3.15],
  css: `.page { padding: 0.25in 0.17in 0.4in; font: 9pt/12pt 'Tahoma', 'DejaVu Sans', sans-serif; font-size: 8.6pt; } .r { display: flex; justify-content: space-between; } .c { text-align: center; } .b { font: 700 22pt/25pt 'Rockwell', 'Rubik', serif; text-align: center; } .s { border-top: 1.5px dashed #000; margin: 7px 0; } .i { padding-left: 12px; }`,
  pages: [`<div class="b">motor nook</div><div class="c">Ocotillo Plaza, unit 7<br>Ocotillo Flats AZ 85999<br>(480) 555-0192</div><div class="s"></div><div class="r"><span>12-12-2026</span><span>10:31 AM</span></div><div class="r"><span>Sale 7-118-0942</span><span>Helped by Omar</span></div><div class="r"><span>Your car</span><span>2026 HONDA CIVIC 2.0 HEV</span></div><div class="s"></div>
<div>Purolator A66412 engine air</div><div class="r i"><span>1 x 21.99</span><span>21.99</span></div><div>Fram CF11182 cabin, charcoal</div><div class="r i"><span>1 x 26.49</span><span>26.49</span></div><div class="r"><span>Two filter deal</span><span>-6.00</span></div><div class="s"></div><div class="r"><span>Goods</span><span>${money(sum(...nook))}</span></div><div class="r"><span>AZ + city tax</span><span>${money(nookTax)}</span></div><div class="r" style="font-size: 13pt; line-height: 18pt; font-weight: 700"><span>TOTAL</span><span>$${money(sum(...nook, nookTax))}</span></div><div class="r"><span>Google Pay ..4408</span><span>${money(sum(...nook, nookTax))}</span></div><div class="s"></div><div class="c">Need a hand? We show you how to<br>put them in: motornook.example/diy<br><br>90 days to bring it back</div>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'parts', on: '2026-12-12', shop: 'Motor Nook', cost: usd(sum(...nook, nookTax)), jobs: [], others: [], meant: ['air-filter', 'cabin-filter'], parts: ['Purolator A66412', 'Fram CF11182'], car: CIVIC, number: '7-118-0942' }],
  },
  sheet: { print: 'thermal', roll: true },
};

const farm: [string, string, number][] = [
  ['DOG FOOD CHKN RICE 40LB', '048155', 46.99], ['CHICKEN SCRATCH 50LB', '109113', 13.49], ['POULTRY GRIT', '104471', 8.99], ['WORK GLOVES L', '122840', 14.99], ['WORK GLOVES M', '122839', 14.99], ['OIL 15W40 DSL 2.5GAL', '101188', 43.99], ['OIL 15W40 DSL 2.5GAL', '101188', 43.99], ['FILTER OIL LF16035', '118207', 18.79], ['DEF 2.5 GAL', '100219', 13.99], ['ANTIFREEZE 50/50 GRN', '101440', 12.49],
  ['ZIP TIES 100PK', '141200', 7.99], ['BARB WIRE STAPLES 5LB', '155008', 16.49], ['T POST 6FT', '155101', 6.29], ['T POST 6FT', '155101', 6.29], ['T POST 6FT', '155101', 6.29], ['T POST 6FT', '155101', 6.29], ['SALT BLOCK MINERAL', '104002', 9.49], ['WD40 11OZ', '101001', 8.49], ['PEANUTS IN SHELL', '180021', 5.99],
];
const farmSum = sum(...farm.map(([, , price]) => price));
const farmTax = cents(farmSum * 0.07);
const farmTotal = sum(farmSum, farmTax, -10);
const farmStore: PretendPaper = {
  name: 'parts-farm-store-long', size: [3.15],
  css: `.page { padding: 0.25in 0.15in 0.5in; font: 700 9.6pt/14pt 'Cascadia Mono', 'DejaVu Sans Mono', monospace; font-size: 8.8pt; } pre { white-space: pre; } .b { font: 700 19pt/22pt 'Century Gothic', 'Rubik'; text-align: center; }`,
  pages: [`<div class="b">HOMESTEAD<br>&amp; HAUL</div><pre>${slip(38, [
    '^FARM RANCH HOME', '^STORE 0417  TWIN FORKS, IA 52999', '^563-555-0133', '', '05/30/26 13:12:09   REG 03  TRN 88120', 'CASHIER  WENDELL', '',
    ...farm.flatMap(([what, code, price]) => [what, typed([code, 2], [price, 34], ['T', 36])]), '', typed(['COUPON SPRING10', 0], [-10, 34]), typed(['SUBTOTAL', 12], [sum(farmSum, -10), 34]), typed(['IOWA TAX 7%', 12], [farmTax, 34]), typed(['TOTAL', 12], [farmTotal, 34]), typed(['DISCOVER 3310', 12], [farmTotal, 34]), typed(['CHANGE', 12], [0, 34]), '', `ITEMS SOLD ${farm.length}`, '', '^GOOD NEIGHBOR CLUB 563 555 0171', '^POINTS TODAY 283', '^POINTS SINCE JANUARY 4,812', '', '^USED OIL? WE TAKE UP TO', '^5 GALLONS A DAY FOR FREE', '', '^RETURNS WITH RECEIPT 30 DAYS', '^THANKS FOR SHOPPING WITH US',
  ])}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'parts', on: '2026-05-30', shop: 'Homestead & Haul', cost: usd(farmTotal), jobs: [], others: [], meant: ['oil'], arguable: ['coolant', 'coolant-top-up'], parts: ['15W-40 diesel oil, 2.5 gal, 2', 'Oil filter LF16035', 'DEF, 2.5 gal', 'Antifreeze 50/50'], number: '88120',
    }],
  },
  sheet: { print: 'thermal', roll: true },
  shots: { good: { parts: 2, on: 'counter' }, usual: { parts: 2, on: 'oak' }, bad: { parts: 2, on: 'walnut' } },
};

const club: PretendPaper = {
  name: 'parts-club-battery-torrent', size: [3.15],
  css: `.page { padding: 0.25in 0.2in 0.4in; font: 700 9.4pt/12.4pt 'Lucida Sans Typewriter', 'Liberation Mono', monospace; font-size: 8.2pt; } pre { white-space: pre; } .b { font: 900 25pt/29pt Impact, 'Arial Black'; letter-spacing: 1px; text-align: center; }`,
  pages: [`<div class="b">BULK BARN</div><pre>${slip(38, [
    '^Coyote Wells #0881', '^4 Warehouse Way', '^Coyote Wells, AZ 85998', '', 'Member 111900417163', '', typed(['E  40118 BANANAS 3LB', 0], [1.99, 35]), typed(['   77120 BATTERY 75-DT', 0], [104.99, 35], ['A', 37]), typed(['   77001 CORE DEPOSIT', 0], [15, 35]), typed(['E  99120 COFFEE 3LB', 0], [18.99, 35]), typed(['   55182 MICROFIBER 36', 0], [17.99, 35], ['A', 37]), typed(['   55182 INSTANT SAVE', 0], [-4, 35], ['A', 37]), typed(['   77001 CORE RETURN', 0], [-15, 35]), '',
    typed(['SUBTOTAL', 8], [sum(1.99, 104.99, 18.99, 17.99, -4), 35]), typed(['TAX', 8], [cents(sum(104.99, 17.99, -4) * 0.081), 35]), typed(['**** TOTAL', 5], [sum(1.99, 104.99, 18.99, 17.99, -4, cents(sum(104.99, 17.99, -4) * 0.081)), 35]), '', 'XXXXXXXXXXXX4408      CHIP READ', 'APPROVED - PURCHASE   Resp: AA', `AMOUNT: $${money(sum(1.99, 104.99, 18.99, 17.99, -4, cents(sum(104.99, 17.99, -4) * 0.081)))}`, '10/10/2026 11:52 881 9 118 27', '', 'TOTAL NUMBER OF ITEMS SOLD = 4', '^BATTERY WARRANTY: 36 MONTHS', '^KEEP THIS RECEIPT', '', '^Thank You! Please Come Again',
  ])}</pre>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'parts', on: '2026-10-10', shop: 'Bulk Barn', cost: usd(sum(1.99, 104.99, 18.99, 17.99, -4, cents(sum(104.99, 17.99, -4) * 0.081))), jobs: [], others: [], meant: ['battery'], parts: ['Battery 75-DT'],
    }],
  },
  sheet: { print: 'thermal', roll: true },
};

const gallons = 15.381;
const perGallon = 3.279;
const pump: PretendPaper = {
  name: 'fuel-at-the-pump-torrent', size: [2.28],
  css: `.page { padding: 0.15in 0.12in 0.25in; font: 700 9pt/11pt 'Cascadia Mono', 'DejaVu Sans Mono', monospace; font-size: 8.2pt; } pre { white-space: pre; }`,
  pages: [`<pre>${slip(28, ['^THANK YOU', '^FOR CHOOSING', '^JACKALOPE PETRO', '^US 555 & MILL RD', '^DRY RIVER, AZ', '', 'DATE 06/27/26  08:36', `TRAN 9918  PUMP 04`, 'AUTH 055318', 'SITE 5552008', '', typed(['PRODUCT', 0], ['PLUS 89', 21]), typed(['GAL', 0], ['15.381', 22]), typed(['PRICE/G', 0], ['3.279', 23]), typed(['FUEL', 0], [cents(gallons * perGallon), 28]), typed(['WASH', 0], ['NONE', 24]), '', typed(['SALE', 0], [cents(gallons * perGallon), 28]), 'VISA ..4408 SWIPED', '', '^SEE CASHIER FOR A', '^FREE SMALL DRINK'])}</pre>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'fuel', on: '2026-06-27', shop: 'Jackalope Petro', cost: usd(cents(gallons * perGallon)), jobs: [], others: [], liters: liters(gallons), number: '9918' }] },
  sheet: { print: 'thermal', roll: true },
};

const clubFuel: PretendPaper = {
  name: 'fuel-app-receipt-civic', size: LETTER,
  css: `.page { padding: 0.7in 1.5in; font: 10.4pt/15pt 'Segoe UI', Arial; } .b { border: 1px solid #ddd; border-radius: 10px; padding: 18px 22px; margin-top: 16px; } .r { display: flex; justify-content: space-between; border-bottom: 1px solid #eee; padding: 5px 0; } h1 { font: 700 19pt/24pt 'Segoe UI'; color: #b5121b; }`,
  pages: [`
<h1>Redrock Fuel</h1>Hi Dana, here is the receipt for your fill-up.
<div class="b"><div class="r"><span>Station</span><b>Redrock Fuel, 40 E Rim Rock Pkwy, Ocotillo Flats AZ</b></div><div class="r"><span>When</span><b>Sunday, November 15, 2026, 6:12 PM</b></div><div class="r"><span>Pump</span><b>12</b></div><div class="r"><span>Regular 87</span><b>8.913 gal</b></div><div class="r"><span>Pump price</span><b>$3.359 / gal</b></div><div class="r"><span>App savings, 10¢ / gal</span><b>-$0.89</b></div><div class="r" style="font-size: 13pt; border: 0; padding-top: 10px"><span>You paid</span><b>$${money(sum(cents(8.913 * 3.359), -0.89))}</b></div></div>
<p style="margin-top: 16px">Charged to Visa ending 4408. Order RR-20261115-7720.</p><p style="margin-top: 10px">You have 2,008 points. At 2,500 points your next wash is free.</p><p style="margin-top: 26px; font-size: 8.4pt; line-height: 12pt; color: #777">Redrock Fuel Rewards, PO Box 99, Coyote Wells, AZ 85998. You get this e-mail because you paid in our app. Don’t want receipts? Change it in your settings.</p>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'fuel', on: '2026-11-15', shop: 'Redrock Fuel', cost: usd(sum(cents(8.913 * 3.359), -0.89)), jobs: [], others: [], liters: liters(8.913), number: 'RR-20261115-7720' }] },
  sheet: { print: 'ink' },
};

export const papers = [counter, filters, farmStore, club, pump, clubFuel];
