// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, km, LETTER, money, onOnePage, slip, stack, sum, typed, usd, type PretendPaper } from '../kit.ts';
import { papers as dealers } from './dealers.ts';
import { papers as garages } from './garages.ts';
import { papers as lubesAndTires } from './lubes-tires.ts';
import { papers as official } from './official.ts';
import { papers as stores } from './stores.ts';

const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

const shade = [380, 690, 45];
const shadeTax = cents(sum(...shade) * 0.081);
const shadeTotal = sum(...shade, shadeTax);
const tint: PretendPaper = {
  name: 'tint-and-film-civic', size: LETTER,
  css: `.page { padding: 0.6in 0.7in; font: 10.4pt/15pt 'Bahnschrift', 'Rubik', Arial; } .h { background: #111; color: #f4c95d; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; } .h b { font-size: 20pt; line-height: 24pt; } .g { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin: 18px 0; } .g small { display: block; color: #777; font-size: 7.6pt; line-height: 10pt; } td { padding: 8px 4px; border-bottom: 1px solid #ccc; vertical-align: top; } td small { display: block; color: #555; font-size: 8.6pt; line-height: 12pt; } .t { width: 3in; margin: 14px 0 0 auto; } .t td { padding: 3px 4px; border: 0; }`,
  pages: [`
<div class="h"><b>DESERT SHADE</b><span class="right">Window tint and paint film<br>Unit 12, 700 S Kiva Ave<br>Ocotillo Flats, AZ 85999</span></div>
<div class="g"><div><small>INVOICE</small>DS-0288</div><div><small>DONE ON</small>Sat, Jan 24, 2026</div><div><small>PHONE</small>480-555-0107</div><div><small>CUSTOMER</small>Dana Whitlock</div><div><small>CAR</small>2026 Civic Hybrid, gray, new</div><div><small>MILES</small>212</div></div>
<table><tr><td><b>Ceramic tint, all side windows and back</b><small>35 % on the sides, 20 % on the back window. Roll no. 88-20417</small></td><td class="right">380.00</td></tr><tr><td><b>Clear paint film, front bumper, hood edge, mirrors</b><small>8 mil, self-healing</small></td><td class="right">690.00</td></tr><tr><td><b>Wash and clay before we start</b></td><td class="right">45.00</td></tr></table>
<table class="t"><tr><td>Subtotal</td><td class="right">${money(sum(...shade))}</td></tr><tr><td>Sales tax</td><td class="right">${money(shadeTax)}</td></tr><tr><td><b>Total</b></td><td class="right"><b>$${money(shadeTotal)}</b></td></tr><tr><td>Deposit 1/17</td><td class="right">-200.00</td></tr><tr><td>Rest, paid by card</td><td class="right">${money(sum(shadeTotal, -200))}</td></tr></table>
<p style="margin-top: 26px">Keep the windows closed for 3 days. No car wash for 7 days. Small bubbles go away within 2 weeks.</p><p style="margin-top: 10px"><b>Guarantee:</b> tint for as long as you own the car, film for 10 years. Nothing to register, this invoice is enough.</p>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2026-01-24', odometer: km(212), shop: 'Desert Shade', cost: usd(shadeTotal), jobs: [], others: ['Ceramic window tint', 'Clear paint film on front bumper, hood edge and mirrors'], arguable: ['underbody'], notDone: ['wipers'], car: CIVIC, number: 'DS-0288' }],
  },
  shots: { usual: { turned: 90, tagged: true }, bad: { sharper: 1.3 } },
};

const keyTax = cents(sum(148, 6) * 0.081);
const locksmith: PretendPaper = {
  name: 'locksmith-torrent', size: [4.3, 7],
  css: `.page { padding: 0.3in 0.3in; font: 8.4pt/11pt 'Rockwell', 'Liberation Serif', serif; } h1 { font: 700 16pt/19pt 'Rockwell'; } .w { font: 700 13.5pt/15pt 'Bradley Hand ITC', cursive; color: #1b1b1b; } .l { display: flex; justify-content: space-between; border-bottom: 1px solid #777; min-height: 0.31in; align-items: flex-end; }`,
  pages: [`
<h1>Latchkey Larry</h1>Mobile locksmith, day and night<br>602-555-0116
<div style="margin-top: 14px"><div class="l"><span>Date</span><span class="w">June 3, 2024</span></div><div class="l"><span>Name</span><span class="w">Dana W.</span></div><div class="l"><span>Car</span><span class="w">Pontiac Torrent</span></div><div class="l"><span>Where</span><span class="w">Trailhead lot, Mile 12</span></div></div>
<div style="margin-top: 16px"><div class="l"><span class="w">New chip key, cut + programmed</span><span class="w">148.-</span></div><div class="l"><span class="w">Battery for old remote, CR2032</span><span class="w">6.-</span></div><div class="l"><span class="w">Trip after 9 pm</span><span class="w">40.-</span></div><div class="l"><span>Tax</span><span class="w">${money(keyTax)}</span></div><div class="l"><b>Total</b><span class="w" style="font-size: 17pt">$${money(sum(148, 6, 40, keyTax))}</span></div></div>
<p style="margin-top: 16px">[ x ] Cash &nbsp; [ &nbsp; ] Card &nbsp;&nbsp; Bonded, license L-20417</p><p class="w" style="margin-top: 14px; transform: rotate(-3deg)">Larry</p>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2024-06-03', shop: 'Latchkey Larry', cost: usd(sum(148, 6, 40, keyTax)), jobs: ['key-battery'], others: ['New chip key cut and programmed'], notDone: ['battery'], parts: ['CR2032'], car: { make: 'Pontiac', model: 'Torrent' } }],
  },
  sheet: { print: 'copy', paper: '#f4d9dc', folds: 'half' },
  shots: { usual: { turned: 180, tagged: true }, bad: { turned: 90 } },
};

const dishes: [string, number][] = [['2 Iced Tea', 6.5], ['1 Green Chile Burger', 15.95], ['1 Fish Tacos', 16.5], ['  add avocado', 2], ['1 Kids Mac', 7.95], ['1 Pecan Pie', 8.25]];
const dinner = sum(...dishes.map(([, price]) => price));
const restaurant: PretendPaper = {
  name: 'restaurant-bill', size: [3.15],
  css: `.page { padding: 0.25in 0.2in 0.4in; font: 700 10pt/13.4pt 'DejaVu Sans Mono', monospace; font-size: 8.2pt; } pre { white-space: pre; } .b { font: italic 700 21pt/25pt 'Liberation Serif', serif; text-align: center; }`,
  pages: [`<div class="b">The Rusty Fender</div><pre>${slip(37, [
    '^Bar & Grill', '^US 555 at Mile 143', '^Prescott Pass, AZ 86999', '^928-555-0152', '', typed(['Server: Brandi', 0], ['DOB: 12/19/2026', 22]), typed(['07:04 PM', 0], ['12/19/2026', 27]), typed(['Table 14/1', 0], ['1/10044', 30]), '', ...dishes.map(([what, price]) => typed([what, 0], [price, 37])), '', typed(['Subtotal', 0], [dinner, 37]), typed(['Tax', 0], [cents(dinner * 0.0935), 37]), typed(['TOTAL', 0], [sum(dinner, cents(dinner * 0.0935)), 37]), typed(['Balance Due', 0], [sum(dinner, cents(dinner * 0.0935)), 37]), '', '^Suggested tip', '^18% 10.29   20% 11.43   22% 12.57', '', '^Mechanics eat for half on Mondays!', '^Thank you',
  ])}</pre>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [] }] },
  sheet: { print: 'thermal', roll: true },
  shots: { usual: { turned: 270, tagged: true } },
};

const power: PretendPaper = {
  name: 'electric-bill', size: LETTER,
  css: `.page { padding: 0.5in 0.6in; font: 9.6pt/13.4pt 'Gill Sans MT', 'Carlito', Arial; } h1 { font: 700 20pt/24pt 'Gill Sans MT', 'Carlito'; color: #0b6e4f; } .b { background: #e7f3ee; padding: 10px 14px; margin: 14px 0; display: grid; grid-template-columns: repeat(4, 1fr); } .b b { display: block; font-size: 13pt; line-height: 17pt; } td, th { padding: 3px 6px; border-bottom: 1px solid #cfded7; } .g { display: flex; align-items: flex-end; gap: 9px; height: 1.1in; margin-top: 8px; } .g div { width: 0.33in; background: #0b6e4f; } .s { border-top: 1.5px dashed #000; margin-top: 26px; padding-top: 14px; display: flex; justify-content: space-between; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><h1>Rim Rock Electric</h1><div class="right">Statement date 11/24/2026<br>Account 0417-88120-3</div></div><p style="margin-top: 12px">DANA WHITLOCK<br>218 N PALO BREA LN<br>OCOTILLO FLATS, AZ 85999</p>
<div class="b"><div>Amount due<b>$104.77</b></div><div>Due by<b>12/15/2026</b></div><div>You used<b>718 kWh</b></div><div>Days<b>31</b></div></div>
<table><tr><th>Service</th><th>From</th><th>To</th><th class="right">Last reading</th><th class="right">This reading</th><th class="right">Used</th></tr><tr><td>Meter 5520147</td><td>10/22/2026</td><td>11/22/2026</td><td class="right">48,211</td><td class="right">48,929</td><td class="right">718</td></tr></table>
<table style="margin-top: 14px; width: 4.4in"><tr><td>Basic service</td><td class="right">$15.00</td></tr><tr><td>Energy, 718 kWh at 11.2 cents</td><td class="right">$80.42</td></tr><tr><td>Electric vehicle night discount</td><td class="right">-$1.90</td></tr><tr><td>Taxes and fees</td><td class="right">$11.25</td></tr><tr><td><b>Total</b></td><td class="right"><b>$104.77</b></td></tr></table>
<p style="margin-top: 14px">Your use in the last 12 months</p><div class="g">${[640, 602, 571, 588, 730, 1010, 1390, 1512, 1204, 822, 655, 718].map((use) => `<div style="height: ${Math.round(use / 15)}%"></div>`).join('')}</div>
<p style="margin-top: 14px">Tip: have your air conditioner serviced and change its filter every 3 months. Outage or a line on the ground? 1-800-555-0121.</p>
<div class="s"><span>Please return this part with your payment. Thank you for paying $98.12 on 11/02/2026.</span><b>$104.77</b></div>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [], notDone: ['air-conditioning', 'air-filter', 'cabin-filter'] }] },
  sheet: { print: 'laser', folds: 'letter' },
};

const all = [...dealers, ...garages, ...lubesAndTires, ...official, ...stores, tint];
function pick(name: string): PretendPaper {
  const paper = all.find((one) => one.name === name);
  if (!paper) throw new Error(`There is no paper ${name}`);
  return paper;
}
const scans = stack('stack-of-scans', [pick('dealer-dots-torrent'), pick('garage-carbon-copy-torrent'), pick('registration-web-civic'), pick('parts-club-battery-torrent')], { scanned: true, sheet: { print: 'laser', colored: true } });
const twoVisits = stack('stack-two-visits', [pick('tires-shake-torrent'), pick('garage-two-columns-torrent')]);
const glass = onOnePage('two-slips-on-one-page', [pick('fuel-at-the-pump-torrent'), pick('parts-filters-civic')], { scanned: true, sheet: { print: 'laser' }, shots: { bad: { sharper: 1.3 } } });

export const papers = [tint, locksmith, restaurant, power, scans, twoVisits, glass];
