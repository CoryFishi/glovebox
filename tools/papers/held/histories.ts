// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import type { JobId } from '../../../src/core/jobs.ts';
import { escaped, km, LETTER, money, sum, usd, vin, type PretendPaper, type TrueEntry } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (day: string) => ({ year: day.slice(0, 4), month: MONTHS[Number(day.slice(5, 7)) - 1] ?? '', day: String(Number(day.slice(8))) });
const longDay = (on: string) => { const { year, month, day } = parts(on); return `${month} ${day}, ${year}`; };
const shortDay = (on: string) => { const { year, month, day } = parts(on); return `${month.slice(0, 3)} ${day.padStart(2, '0')} ${year}`; };
const plainDay = (on: string) => `${Number(on.slice(5, 7))}/${Number(on.slice(8))}/${on.slice(0, 4)}`;
const whole = (miles: number) => miles.toLocaleString('en-US');

interface Stop { on: string; miles: number; number: string; cost: number; lines: string[]; jobs: JobId[]; title?: string }
const stops: Stop[] = [
  { on: '2026-12-21', miles: 11702, number: 'JH-204471', cost: 177.47, lines: ['Maintenance B1: engine oil, oil filter, tires rotated', 'Front wiper blades', 'Vehicle health check'], jobs: ['oil', 'tire-rotation', 'wipers', 'look-over'] },
  { on: '2026-10-07', miles: 9050, number: 'JH-201190', cost: 14.9, lines: ['New battery in both key fobs'], jobs: ['key-battery'] },
  { on: '2026-07-24', miles: 6480, number: 'JH-197725', cost: 0, lines: ['Washer pump replaced under warranty', 'Washer fluid filled up'], jobs: ['washer-fluid'], title: 'Washer pump replaced under warranty' },
  { on: '2026-03-05', miles: 1690, number: 'JH-190018', cost: 289.9, lines: ['All-season floor mats, wheel locks installed'], jobs: [], title: 'All-season floor mats, wheel locks installed' },
];
const portal: PretendPaper = {
  name: 'history-portal-civic', size: LETTER, shots: { bad: { sharper: 1.3 } },
  css: `.page { padding: 0.3in 0.6in; font: 10pt/14pt 'Noto Sans', 'Segoe UI', Arial; font-size: 9.2pt; color: #222; } .n { display: flex; justify-content: space-between; font-size: 7.2pt; color: #555; } .m { background: #1c1c1c; color: #fff; padding: 9px 14px; margin: 9px 0 16px; display: flex; justify-content: space-between; } h1 { font: 700 16pt/21pt 'Noto Sans', 'Segoe UI'; } .s { border: 1px solid #d5d5d5; padding: 12px 16px; margin-top: 12px; } .s h2 { font: 700 11.5pt/15pt 'Noto Sans', 'Segoe UI'; display: flex; justify-content: space-between; } .g { color: #666; font-size: 8.4pt; } li { margin-left: 16px; }`,
  pages: [`
<div class="n"><span>12/22/26, 7:41 AM</span><span>My Garage | Javelina Honda</span></div><div class="m"><b>JAVELINA HONDA</b><span>Schedule &nbsp;&nbsp; My Garage &nbsp;&nbsp; Offers &nbsp;&nbsp; Dana</span></div>
<h1>Your 2026 Civic Hybrid</h1><p class="g">Last known mileage 11,702. Lease ends: not a lease. 4 visits.</p>
${stops.map(({ on, miles, number, cost, lines }) => `<div class="s"><h2><span>${longDay(on)}</span><span>${cost ? `$${money(cost)}` : 'No charge'}</span></h2><div class="g">${whole(miles)} miles &nbsp;&middot;&nbsp; Repair order ${number} &nbsp;&middot;&nbsp; Completed</div><ul style="margin-top: 5px">${lines.map((line) => `<li>${line}</li>`).join('')}</ul></div>`).join('')}
<div class="s" style="background: #f4f7fb"><h2><span>Coming up</span></h2>Brake fluid is due by January 2029. We’ll send you a reminder in June 2027 for your next visit, or at about 17,000 miles.</div>
<p style="margin-top: 16px" class="g">Not all visits to other dealers are shown. Javelina Honda, 77 Sand Tank Parkway, Sand Tank, AZ 85998. Service (520) 555-0136.</p>
<div class="n" style="position: absolute; left: 0.6in; right: 0.6in; bottom: 0.3in"><span>https://garage.javelinahonda.example/vehicles/1/history</span><span>1/1</span></div>`],
  truth: {
    is: 'history', visits: [],
    listing: {
      entries: stops.map(({ on, miles, cost, jobs, title }): TrueEntry => ({ kind: 'work', filled: { on, odometer: km(miles), jobs, cost: usd(cost), shop: 'Javelina Honda', doneBy: 'shop', ...(title && { title }) } })),
    },
  },
};

type Row = [on: string, miles: number | null, where: string, source: string, reported: string, jobs: JobId[] | 'note' | 'miles', arguable?: true];
const rows: Row[] = [
  ['2008-06-12', 14, 'COYOTE WELLS, AZ', 'MOTOR VEHICLE DEPT.', 'TITLE (LIEN REPORTED). NEW VEHICLE', 'miles', true],
  ['2009-06-04', null, 'COYOTE WELLS, AZ', 'MOTOR VEHICLE DEPT.', 'REGISTRATION EVENT/RENEWAL', ['registration'], true],
  ['2011-06-03', 33810, 'COYOTE WELLS, AZ', 'STATE AGENCY', 'PASSED EMISSION INSPECTION', ['inspection']],
  ['2013-06-10', 53288, 'COYOTE WELLS, AZ', 'STATE AGENCY', 'PASSED EMISSION INSPECTION', ['inspection']],
  ['2015-06-22', 73004, 'COYOTE WELLS, AZ', 'STATE AGENCY', 'FAILED EMISSION INSPECTION (GAS CAP)', 'miles', true],
  ['2015-06-23', 73011, 'COYOTE WELLS, AZ', 'STATE AGENCY', 'PASSED EMISSION INSPECTION', ['inspection']],
  ['2017-09-21', null, 'DRY RIVER, AZ', 'POLICE REPORT', 'ACCIDENT, RIGHT SIDE, VEHICLE DRIVEABLE', 'note'],
  ['2021-05-19', 107610, 'OCOTILLO FLATS, AZ', 'DEALER RECORD', 'REPORTED AT DEALER, FOR SALE', 'miles', true],
  ['2021-06-11', 107742, 'OCOTILLO FLATS, AZ', 'MOTOR VEHICLE DEPT.', 'TITLE, OWNER CHANGE', 'miles', true],
  ['2021-08-14', 108930, 'DRY RIVER, AZ', 'ZIP-THRU OIL', 'OIL AND FILTER CHANGED, TIRE PRESSURES CHECKED', ['oil', 'tire-pressure']],
  ['2022-10-14', 120455, 'COYOTE WELLS, AZ', 'THE OLD DEPOT GARAGE', 'WATER PUMP REPLACED, SERPENTINE BELT REPLACED, COOLANT REPLACED', ['drive-belt', 'coolant']],
  ['2023-01-19', 123104, 'DRY RIVER, AZ', 'DRY RIVER CHEVROLET', 'OIL AND FILTER CHANGED, TRANSMISSION FLUID CHANGED, INTAKE GASKETS REPLACED', ['oil', 'transmission-fluid']],
  ['2023-06-02', 126240, 'COYOTE WELLS, AZ', 'STATE AGENCY', 'PASSED EMISSION INSPECTION', ['inspection']],
  ['2024-02-20', 132204, 'OCOTILLO FLATS, AZ', 'MILE POST TIRE & SERVICE', 'TIRES BALANCED, TIRES ROTATED', ['wheel-balance', 'tire-rotation']],
  ['2025-03-11', 141870, 'DRY RIVER, AZ', 'QUARRY ROAD AUTO', 'VEHICLE INSPECTED. CABIN AIR FILTER RECOMMENDED', ['look-over']],
  ['2025-06-02', 143902, 'COYOTE WELLS, AZ', 'STATE AGENCY', 'PASSED EMISSION INSPECTION', ['inspection']],
];
const table = (some: Row[]) => `<table class="r"><tr><th>EVENT DATE</th><th>LOCATION</th><th class="right">ODOMETER</th><th>DATA SOURCE</th><th>EVENT DETAIL</th></tr>${some.map(([on, miles, where, source, reported]) => `<tr><td style="white-space: nowrap">${shortDay(on)}</td><td style="white-space: nowrap">${where}</td><td class="right">${miles === null ? '-' : whole(miles)}</td><td>${escaped(source)}</td><td>${reported}</td></tr>`).join('')}</table>`;
const notes = (page: number) => `<div class="n"><span>RoadRecord report 55-8812-04 &nbsp; ${TORRENT_VIN}</span><span>${page} of 2</span></div>`;
const roadRecord: PretendPaper = {
  name: 'history-roadrecord-torrent', size: LETTER, shots: { bad: { sharper: 1.2 } },
  css: `.page { padding: 0.5in 0.45in; font: 8.4pt/11.4pt 'Noto Sans', 'Liberation Sans', Arial; font-size: 7.8pt; } h1 { font: italic 700 22pt/26pt 'Noto Serif', 'Liberation Serif'; color: #17406d; } h2 { font: 700 10.5pt/15pt 'Noto Sans', Arial; background: #17406d; color: #fff; padding: 2px 8px; margin-top: 14px; } .c td { border: 1px solid #b9c4d0; padding: 4px 8px; } .c { margin-top: 8px; } .r td, .r th { padding: 5px 6px; border-bottom: 1px dotted #7d8a99; vertical-align: top; } .r th { font-size: 6.8pt; } .n { position: absolute; left: 0.45in; right: 0.45in; bottom: 0.3in; display: flex; justify-content: space-between; color: #555; font-size: 7pt; }`,
  pages: [`
<div style="display: flex; justify-content: space-between"><h1>RoadRecord</h1><div class="right">Report run: Jan 08 2026<br>Score <b style="font-size: 13pt">81</b> &nbsp; similar vehicles 74 to 83</div></div>
<table class="c"><tr><td>2008 PONTIAC TORRENT, 4 DOOR SPORT UTILITY</td><td>CLASS: SUV, SMALL</td></tr><tr><td>VIN: ${TORRENT_VIN}</td><td>ENGINE: 3.4L V6</td></tr></table>
<h2>Report summary</h2><table class="c"><tr><td>TITLE BRANDS</td><td>NONE</td><td>ACCIDENTS</td><td>1</td></tr><tr><td>ODOMETER</td><td>NO ROLLBACK FOUND</td><td>OWNERS</td><td>2</td></tr><tr><td>THEFT RECORDS</td><td>NONE</td><td>LAST READING</td><td>143,902</td></tr></table>
<h2>Full history, 2008 to 2021</h2>${table(rows.slice(0, 9))}${notes(1)}`, `
<h2 style="margin-top: 0">Full history, since 2021</h2>${table(rows.slice(9))}
<p style="margin-top: 16px">EMISSION INSPECTION: some states test vehicles every year or every two years. A failed inspection may be repaired and repeated.<br>RECOMMENDED: work that a shop suggested. The shop did not report that it was done.</p><p style="margin-top: 8px">RoadRecord shows what states, shops, auctions and insurers reported by the day above. It cannot show what nobody reported. RoadRecord Inc., 400 Ledger Way, Hollow Bend, MO 63998, 1-800-555-0143.</p>${notes(2)}`],
  truth: {
    is: 'history', visits: [],
    listing: {
      from: 'RoadRecord',
      entries: rows.map(([on, miles, , source, reported, what, arguable]): TrueEntry => {
        const at = miles === null ? {} : { odometer: km(miles) };
        const mark = arguable && { arguable };
        if (what === 'note') return { kind: 'note', filled: { on, text: reported }, ...mark };
        if (what === 'miles') return { kind: 'mileage', filled: { on, odometer: km(miles ?? 0) }, ...mark };
        const shop = ['MOTOR VEHICLE DEPT.', 'STATE AGENCY'].includes(source) ? {} : { shop: source };
        return { kind: 'work', filled: { on, ...at, jobs: what, ...shop }, ...mark };
      }),
    },
  },
  sheet: { print: 'ink', folds: 'half' },
};

type Cell = [on: string, miles: number | null, item: string, part: string, cost: number | null, by: string, jobs: JobId[], title?: string];
const cells: Cell[] = [
  ['2019-08-03', 88200, 'Bought from Ray', '', 21500, '', [], 'Bought from Ray'],
  ['2019-08-10', 88240, 'Oil + filter', 'M1 0W-20, Wix 57047', 38.12, 'me', ['oil']],
  ['2019-09-14', 89990, 'Rear diff + front diff + t-case fluid', 'Valvoline 75W-90', 61.4, 'me', ['axle-fluid']],
  ['2020-02-22', 94815, 'Oil + filter, rotate', 'M1, Wix', 36.9, 'me', ['oil', 'tire-rotation']],
  ['2020-06-06', 97730, 'New tires', 'KO2 265/70R16', 912, 'Buckhorn Tire', ['new-tires']],
  ['2020-06-06', 97730, 'Alignment', '', 89, 'Buckhorn Tire', ['alignment']],
  ['2020-10-17', 101160, 'Oil + filter', 'M1, Wix', 37.45, 'me', ['oil']],
  ['2020-10-17', 101160, 'Engine air filter', 'Denso 143-3050', 18.8, 'me', ['air-filter']],
  ['2020-10-18', null, 'Cabin filter', 'Fram CF10285', 13.99, 'me', ['cabin-filter']],
  ['2021-04-03', 106004, 'Plugs (4)', 'Denso SK20HR11', 43.2, 'me', ['spark-plugs']],
  ['2021-04-24', 106480, 'Oil + filter, rotate', 'M1, Wix', 39.1, 'me', ['oil', 'tire-rotation']],
  ['2021-09-11', 111020, 'Coolant drain/fill', 'Toyota pink, 2 gal', 52.6, 'me', ['coolant']],
  ['2022-01-08', 114700, 'Front pads and rotors', 'Akebono, Centric', 214.35, 'me', ['front-pads']],
  ['2022-01-08', 114700, 'Brake fluid', 'DOT 3', 9.49, 'me', ['brake-fluid']],
  ['2022-05-29', 118930, 'Leaf spring recall', '', 0, 'Toyota dealer', ['recall']],
  ['2022-07-02', 119875, 'Oil + filter', 'M1, Wix', 44.18, 'me', ['oil']],
  ['2023-03-18', 126610, 'Battery', 'Group 24F AGM', 219.99, 'me', ['battery']],
  ['2023-06-10', 129204, 'Oil + filter, rotate', 'M1, Wix', 45.3, 'me', ['oil', 'tire-rotation']],
  ['2024-02-03', 136011, 'Serpentine belt', 'Gates K060882', 34.75, 'me', ['drive-belt']],
  ['2024-06-15', 140377, 'Oil + filter', 'M1, Wix', 46.02, 'me', ['oil']],
  ['2024-11-09', 145120, 'Rear shoes + cylinders', 'Raybestos', 96.4, 'me', ['rear-pads']],
  ['2025-05-17', 151893, 'Trans drain/fill x2', 'Toyota WS, 6 qt', 71.94, 'me', ['transmission-fluid']],
  ['2025-05-17', 151893, 'Oil + filter, rotate', 'M1, Wix', 47.88, 'me', ['oil', 'tire-rotation']],
  ['2025-10-04', 157240, 'U-joint, rear shaft', 'Spicer', 28.65, 'me', [], 'U-joint, rear shaft'],
  ['2026-04-11', 163905, 'Oil + filter', 'M1, Wix', 48.31, 'me', ['oil']],
];
const letters = ['', 'A', 'B', 'C', 'D', 'E', 'F'];
const spreadsheet: PretendPaper = {
  name: 'history-spreadsheet-tacoma', size: LETTER, shots: { bad: { sharper: 1.4 } },
  css: `.page { padding: 0.7in 0.6in; font: 11pt/14.4pt 'Carlito', Calibri, Arial; } td, th { border: 1px solid #b7b7b7; padding: 1.5px 5px; white-space: nowrap; } th { font-weight: 400; background: #e8e8e8; text-align: center; } .h td { font-weight: 700; } .k { background: #e8e8e8; text-align: center; width: 0.35in; } .f { position: absolute; bottom: 0.35in; left: 0; right: 0; text-align: center; }`,
  pages: [`
<div class="center" style="margin-bottom: 14px; font-size: 13pt">taco log.xlsx</div>
<table><tr>${letters.map((letter) => `<th>${letter}</th>`).join('')}</tr><tr class="h"><td class="k">1</td><td>Date</td><td class="right">Odo</td><td>Item</td><td>Brand/part</td><td class="right">Cost</td><td>By</td></tr>
${cells.map(([on, miles, item, part, cost, by], index) => `<tr><td class="k">${index + 2}</td><td class="right">${plainDay(on)}</td><td class="right">${miles ?? ''}</td><td>${escaped(item)}</td><td>${part}</td><td class="right">${cost === null ? '' : `$${money(cost)}`}</td><td>${by}</td></tr>`).join('')}
<tr><td class="k">${cells.length + 2}</td><td></td><td></td><td></td><td class="right">w/o truck</td><td class="right">$${money(sum(...cells.slice(1).map(([, , , , cost]) => cost ?? 0)))}</td><td></td></tr></table>
<div class="f">Page 1</div>`],
  truth: {
    is: 'history', visits: [],
    listing: {
      entries: cells.map(([on, miles, , part, cost, by, jobs, title]): TrueEntry => ({
        kind: 'work', filled: { on, ...(miles && { odometer: km(miles) }), jobs, ...(cost !== null && { cost: usd(cost) }), ...(part && { parts: part }), ...(by && (by === 'me' ? { doneBy: 'owner' } : { shop: by, doneBy: 'shop' })), ...(title && { title }) }, ...(title === 'Bought from Ray' && { arguable: true }),
      })),
    },
  },
  sheet: { print: 'laser', folds: 'none' },
};

export const papers = [portal, roadRecord, spreadsheet];
