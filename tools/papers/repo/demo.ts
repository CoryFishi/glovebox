import { cents, money, sum, usd, type PretendPaper } from '../kit.ts';

/**
 * The receipt that visitors of the demo try the import with. The days and miles of the demo’s cars move with the
 * calendar, so a mileage on this paper would soon contradict them. It has none, as many real ones.
 */
const ON = '2026-12-26';
const VIN_END = '1234';

const labor = 32;
const oil = cents(4 * 9.49);
const filter = 8.25;
const tax = cents(sum(oil, filter) * 0.081);
const total = sum(labor, oil, filter, tax);
const day = new Date(`${ON}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** A road that goes around a corner. */
const LOGO = `
<svg class="logo" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#1d4b40"/>
<path d="M20 64V35Q20 20 35 20H64" fill="none" stroke="#fdfbf5" stroke-width="17"/>
<path d="M20 61V35Q20 20 35 20H64" fill="none" stroke="#e08a2e" stroke-width="3" stroke-dasharray="7 5.4"/></svg>`;

const receipt: PretendPaper = {
  name: 'receipt',
  size: [5.5, 7.35],
  css: `
.page { padding: 0.4in 0.42in; font: 10pt/14.4pt 'Noto Sans', sans-serif; color: #20262a; }
.top { display: flex; align-items: center; gap: 0.14in; }
.logo { width: 0.62in; height: 0.62in; }
h1 { font: 700 21pt/24pt 'Rubik', sans-serif; color: #1d4b40; letter-spacing: -0.3px; }
.top p { font-size: 8.4pt; line-height: 12pt; color: #4b5558; }
.day { display: flex; justify-content: space-between; margin: 0.2in 0 0.15in; padding: 6px 0; border-top: 1.6px solid #1d4b40; border-bottom: 0.7px solid #b9c2bf; font-weight: 600; }
.who { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2in; margin-bottom: 0.17in; }
.who small, th { font: 600 7.6pt/12pt 'Noto Sans'; color: #1d4b40; }
.who small { display: block; }
th { border-bottom: 0.7px solid #1d4b40; padding: 0 0 3px; }
td { padding: 4px 0; border-bottom: 0.7px solid #dde2df; }
td:nth-child(n + 2), th:nth-child(n + 2) { text-align: right; width: 0.72in; }
.sums { width: 2.3in; margin: 6px 0 0 auto; }
.sums td { border: 0; padding: 2px 0; }
.sums .all td { font: 700 14pt/21pt 'Rubik'; color: #1d4b40; border-top: 1.6px solid #1d4b40; padding-top: 5px; }
.next { margin-top: 0.2in; background: #eff4f1; border-radius: 7px; padding: 7px 12px 8px; font-size: 8.8pt; line-height: 13.4pt; }
.next b { color: #1d4b40; }
.thanks { margin-top: 0.17in; font: 15pt/20pt 'Segoe Print', cursive; color: #2b3f8c; transform: rotate(-2deg); transform-origin: left; }`,
  pages: [`
<div class="top">${LOGO}<div><h1>Corner Garage</h1><p>12 Cottonwood Ave, Ocotillo Flats, AZ 85999<br>(480) 555-0104</p></div></div>
<div class="day"><span>${day}</span><span>Receipt 20417</span></div>
<div class="who"><div><small>Customer</small>Dana Whitlock<br>218 N Palo Brea Ln</div><div><small>Car</small>2008 Pontiac Torrent AWD<br>VIN ends in ${VIN_END}</div></div>
<table>
<tr><th>What we did</th><th>Quantity</th><th>Each</th><th>Amount</th></tr>
<tr><td>Oil and filter change</td><td></td><td></td><td>${money(labor)}</td></tr>
<tr><td>Mobil 1 5W-30, quart</td><td>4</td><td>9.49</td><td>${money(oil)}</td></tr>
<tr><td>ACDelco oil filter PF47</td><td>1</td><td>${money(filter)}</td><td>${money(filter)}</td></tr>
<tr><td>Washer fluid filled up</td><td></td><td></td><td>0.00</td></tr>
</table>
<table class="sums">
<tr><td>Subtotal</td><td>${money(sum(labor, oil, filter))}</td></tr>
<tr><td>Sales tax</td><td>${money(tax)}</td></tr>
<tr class="all"><td>Total</td><td>$${money(total)}</td></tr>
<tr><td>Paid by card</td><td>${money(total)}</td></tr>
</table>
<div class="next"><b>For next time</b><br>The rear brake pads have 4 mm left. Plan on new ones within 5,000 miles.</div>
<div class="thanks">Thank you, Dana!</div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: ON, shop: 'Corner Garage', cost: usd(total), jobs: ['oil', 'washer-fluid'], others: [], notDone: ['rear-pads'],
      parts: ['Mobil 1 5W-30, 4 qt', 'ACDelco oil filter PF47'], advice: [{ text: 'The rear brake pads have 4 mm left. Plan on new ones within 5,000 miles.', job: 'rear-pads' }],
      vinEnd: VIN_END, car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: '20417',
    }],
  },
  sheet: { print: 'laser', folds: 'half', paper: '#fdfcf8' },
  photos: ['good'],
  shots: { good: { on: 'light oak', hand: '', megapixels: 5, warm: 0.12, light: 1, uneven: 0.2, lighter: 1.55, fold: 4.5, crumple: 0.05, fill: 0.88, roll: -2.5, pitch: 3, yaw: 2, quality: 95, noise: 0.15 } },
};

export const papers = [receipt];
