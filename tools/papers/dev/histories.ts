import type { JobId } from '../../../src/core/jobs.ts';
import { escaped, km, LETTER, liters, money, sum, typed, usd, vin, type PretendPaper, type TrueEntry } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const usDay = (day: string, separator = '/', long = false) => [day.slice(5, 7), day.slice(8), long ? day.slice(0, 4) : day.slice(2, 4)].join(separator);
const whole = (miles: number) => miles.toLocaleString('en-US');

/** A visit to the shop: its lines are operation code, words, who pays, mechanic and price. */
interface Order {
  on: string;
  number: string;
  miles: number;
  lines: [code: string, words: string, pays: 'C' | 'W' | 'I', tech: string, price: number][];
  jobs: JobId[];
  title?: string;
  parts?: string;
  arguable?: true;
}

const orders: Order[] = [
  { on: '2008-06-12', number: '204417', miles: 14, lines: [['PDI', 'NEW VEHICLE INSPECTION', 'I', '114', 0]], jobs: [], title: 'New vehicle inspection', arguable: true },
  { on: '2008-09-22', number: '207160', miles: 4118, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '131', 34.95]], jobs: ['oil'] },
  { on: '2009-03-09', number: '212904', miles: 9870, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '131', 34.95], ['ROT', 'ROTATE TIRES', 'C', '131', 17.95]], jobs: ['oil', 'tire-rotation'] },
  { on: '2009-10-27', number: '219338', miles: 15344, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '109', 34.95], ['E7710', 'REAR WIPER MOTOR INOP - REPLACED', 'W', '122', 0]], jobs: ['oil'], title: 'Rear wiper motor replaced' },
  { on: '2010-05-18', number: '225071', miles: 21006, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '131', 36.95], ['ROT', 'ROTATE TIRES', 'C', '131', 17.95], ['CAF', 'REPLACE CABIN AIR FILTER', 'C', '131', 46.5]], jobs: ['oil', 'tire-rotation', 'cabin-filter'] },
  { on: '2011-01-11', number: '231846', miles: 28455, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '109', 36.95], ['EAF', 'REPLACE ENGINE AIR FILTER', 'C', '109', 31.2], ['BRKI', 'BRAKE INSPECTION, F 6MM R 7MM', 'C', '109', 0]], jobs: ['oil', 'air-filter', 'brake-check'] },
  { on: '2011-08-30', number: '237529', miles: 34902, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '131', 39.95], ['V2211', 'CAMPAIGN 11-211 LIFTGATE STRUTS', 'W', '122', 0]], jobs: ['oil', 'recall'] },
  { on: '2012-04-16', number: '243310', miles: 41208, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '131', 39.95], ['ROT', 'ROTATE TIRES', 'C', '131', 19.95], ['MPVI', 'MULTI POINT INSPECTION', 'C', '131', 0]], jobs: ['oil', 'tire-rotation', 'look-over'] },
  { on: '2013-02-05', number: '250977', miles: 49930, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '109', 39.95], ['BRKF', 'REPLACE FRONT PADS, TURN ROTORS', 'C', '109', 289.14]], jobs: ['oil', 'front-pads'] },
  { on: '2013-10-29', number: '257204', miles: 57115, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '140', 41.95], ['BATT', 'REPLACE BATTERY 75-6YR', 'C', '140', 142.35]], jobs: ['oil', 'battery'], parts: '75-6YR' },
  { on: '2014-06-24', number: '262918', miles: 63480, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '140', 41.95], ['ROT', 'ROTATE TIRES', 'C', '140', 19.95], ['ATF', 'DRAIN AND FILL TRANSMISSION T-IV', 'C', '109', 189]], jobs: ['oil', 'tire-rotation', 'transmission-fluid'] },
  { on: '2015-04-02', number: '269455', miles: 71222, lines: [['TIR4', 'MOUNT AND BALANCE 4 TIRES 235/65R17', 'C', '122', 598], ['ALGN', 'FOUR WHEEL ALIGNMENT', 'C', '122', 89.95]], jobs: ['new-tires', 'wheel-balance', 'alignment'] },
  { on: '2015-12-08', number: '275630', miles: 78960, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '140', 44.95], ['COOL', 'FLUSH COOLING SYSTEM, DEXCOOL', 'C', '140', 129.95]], jobs: ['oil', 'coolant'] },
  { on: '2016-07-19', number: '281142', miles: 84377, lines: [['LOF', 'LUBE OIL AND FILTER 5W30', 'C', '140', 44.95], ['AC1', 'AC NOT COLD - EVAC AND RECHARGE', 'C', '109', 164.5], ['NOTE', 'CUST DECLINED REAR BRAKES 412.00', 'C', '140', 0]], jobs: ['oil', 'air-conditioning'] },
];
const costOf = ({ lines }: Order) => sum(...lines.map(([, , , , price]) => price));

const dealerList: PretendPaper = {
  name: 'history-dealer-torrent', size: LETTER, shots: { bad: { sharper: 1.5 } },
  css: `.page { padding: 0.5in 0.45in; font: 700 9.6pt/12.6pt 'Courier New', monospace; } pre { white-space: pre; } .t { font: 700 13pt/17pt Arial; } .row { display: flex; justify-content: space-between; } .line { border-top: 1px solid #000; margin: 4px 0; }`,
  pages: [orders.slice(0, 9), orders.slice(9)].map((part, page) => `
<div class="row"><div class="t">THUNDER MESA BUICK GMC</div><div>PAGE ${page + 1} OF 2</div></div>
<pre>VEHICLE REPAIR ORDER HISTORY                                 RUN 06/03/21  10:12  BY KLP
VIN: ${TORRENT_VIN}    08 PONTIAC TORRENT AWD WHITE    STOCK P8841
DELIVERED: 06/12/08   LAST VISIT: 07/19/16   LAST MILES: 84377</pre><div class="line"></div>
<pre>${typed(['DATE', 0], ['RO NO.', 10], ['MILES', 18], ['OPCODE', 25], ['DESCRIPTION', 33], ['T', 70], ['TECH', 73], ['AMOUNT', 81])}</pre><div class="line"></div>
<pre>${part.flatMap((order) => [
    ...order.lines.map(([code, words, pays, tech, price], index) => typed(
      [index ? '' : usDay(order.on), 0], [index ? '' : order.number, 10], [index ? '' : String(order.miles).padStart(5), 18], [code, 25], [words, 33], [pays, 70], [tech, 73], [price, 87],
    )),
    typed(['RO TOTAL', 60], [costOf(order), 87]), '',
  ]).join('\n')}</pre>${page ? `<div class="line"></div><pre>14 REPAIR ORDERS   CUSTOMER PAY ${money(sum(...orders.map(costOf)))}   C = CUSTOMER  W = WARRANTY  I = INTERNAL
** END OF REPORT **</pre>` : '<pre>                                                                 CONTINUED ON NEXT PAGE</pre>'}`),
  truth: {
    is: 'history', visits: [],
    listing: {
      entries: orders.map((order) => ({
        kind: 'work', filled: { on: order.on, odometer: km(order.miles), jobs: order.jobs, cost: usd(costOf(order)), shop: 'Thunder Mesa Buick GMC', doneBy: 'shop', ...(order.title && { title: order.title }), ...(order.parts && { parts: order.parts }) },
        ...(order.arguable && { arguable: true }),
      })),
    },
  },
  sheet: { print: 'laser', folds: 'half' },
};

type Report = [on: string, miles: number | null, source: string, comments: string[], entry?: Partial<TrueEntry['filled']> & { jobs?: JobId[]; note?: string; arguable?: true }];
const owners: [title: string, facts: string, rows: Report[]][] = [
  ['Owner 1', 'Purchased: 2008 &nbsp;|&nbsp; Type: Personal &nbsp;|&nbsp; Where: Arizona &nbsp;|&nbsp; Est. miles/year: 9,740 &nbsp;|&nbsp; Est. length of ownership: 12 yrs. 11 mo.', [
    ['2008-06-12', 14, 'Thunder Mesa Buick GMC|Coyote Wells, AZ|520-555-0110', ['Vehicle sold', 'Pre-delivery inspection completed'], { note: 'Vehicle sold', arguable: true }],
    ['2008-06-27', 14, 'Arizona Motor Vehicle Dept.|Phoenix, AZ', ['Title issued or updated', 'Registration issued or renewed', 'Vehicle color noted as White'], { jobs: ['registration'], arguable: true }],
    ['2010-05-18', 21006, 'Thunder Mesa Buick GMC|Coyote Wells, AZ|520-555-0110', ['Vehicle serviced', 'Oil and filter changed', 'Tire(s) rotated', 'Cabin air filter replaced/cleaned'], { jobs: ['oil', 'tire-rotation', 'cabin-filter'] }],
    ['2011-06-03', null, 'Arizona Emissions Station 14|Coyote Wells, AZ', ['Passed emissions inspection'], { jobs: ['inspection'] }],
    ['2013-02-05', 49930, 'Thunder Mesa Buick GMC|Coyote Wells, AZ|520-555-0110', ['Vehicle serviced', 'Maintenance inspection completed', 'Oil and filter changed', 'Front brake pads replaced', 'Front brake rotor(s) resurfaced'], { jobs: ['oil', 'front-pads', 'look-over'] }],
    ['2013-06-10', 53288, 'Arizona Emissions Station 14|Coyote Wells, AZ', ['Passed emissions inspection'], { jobs: ['inspection'] }],
    ['2015-04-02', 71222, 'Thunder Mesa Buick GMC|Coyote Wells, AZ|520-555-0110', ['Vehicle serviced', 'Four tires mounted', 'Four tires balanced', 'Four wheel alignment performed'], { jobs: ['new-tires', 'wheel-balance', 'alignment'] }],
    ['2017-09-21', null, 'Damage Report', ['Accident reported: minor damage', 'Vehicle involved in a sideswipe collision', 'Damage to right side', 'Airbags did not deploy'], { note: 'Accident reported: minor damage' }],
    ['2018-01-08', 94115, 'Mesa Verde Tire Pros|Coyote Wells, AZ|520-555-0161', ['Vehicle serviced', 'Oil and filter changed', 'Battery/charging system checked', 'Recommendation: replace rear brake pads'], { jobs: ['oil', 'battery-check'] }],
  ]],
  ['Owner 2', 'Purchased: 2021 &nbsp;|&nbsp; Type: Personal &nbsp;|&nbsp; Where: Arizona &nbsp;|&nbsp; Est. miles/year: 9,120 &nbsp;|&nbsp; Low mileage! 1,900 under the industry average', [
    ['2021-05-19', 107610, 'Saguaro Used Cars|Ocotillo Flats, AZ|saguarousedcars.example', ['Vehicle offered for sale'], { arguable: true }],
    ['2021-06-11', 107742, 'Arizona Motor Vehicle Dept.|Phoenix, AZ', ['Title issued or updated', 'New owner reported', 'Registration issued or renewed', 'Loan or lien reported'], { jobs: ['registration'], arguable: true }],
    ['2022-04-30', 116082, 'Mesa Verde Tire Pros|Coyote Wells, AZ|520-555-0161', ['Vehicle serviced', 'Rear brake pads replaced', 'Brake fluid flushed/changed', 'Tire condition and pressure checked'], { jobs: ['rear-pads', 'brake-fluid', 'tire-pressure'] }],
    ['2023-06-02', 126240, 'Arizona Emissions Station 14|Coyote Wells, AZ', ['Passed emissions inspection'], { jobs: ['inspection'] }],
    ['2024-08-17', 136622, 'Thunder Mesa Buick GMC|Coyote Wells, AZ|520-555-0110', ['Vehicle serviced', 'Oil and filter changed', 'Tire(s) rotated', 'Maintenance inspection completed'], { jobs: ['oil', 'tire-rotation', 'look-over'] }],
  ]],
];
const shopIn = (source: string) => source.split('|')[0] ?? source;
const ownerTable = ([title, facts, rows]: (typeof owners)[number]) => `
<div class="own"><b>${title}</b><span>${facts}</span></div>
<table class="r"><tr><th style="width: 13%">Date</th><th style="width: 12%">Mileage</th><th style="width: 32%">Source</th><th>Comments</th></tr>
${rows.map(([on, miles, source, comments]) => `<tr><td>${usDay(on, '/', true)}</td><td>${miles === null ? '' : whole(miles)}</td><td>${source.replaceAll('|', '<br>')}</td><td>${comments.map((comment, index) => `<div class="${index || comments.length === 1 ? 'dash' : 'lead'}">${comment}</div>`).join('')}</td></tr>`).join('')}</table>`;

const bigReport: PretendPaper = {
  name: 'history-report-torrent', size: LETTER, shots: { bad: { sharper: 1.3 } },
  css: `
.page { padding: 0.45in 0.5in; font: 9pt/12pt Arial, sans-serif; color: #222; } .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0d5c75; padding-bottom: 8px; }
.logo { font: 900 23pt/26pt 'Arial Black', Arial; color: #0d5c75; letter-spacing: -1px; } .logo i { color: #e08a1e; font-style: normal; } .car { font: 700 13pt/17pt Arial; }
.facts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; margin: 10px 0; } .facts div { background: #eef5f7; padding: 5px 9px; border-left: 4px solid #0d5c75; }
.own { background: #0d5c75; color: #fff; padding: 5px 9px; margin-top: 12px; } .own b { font-size: 11.5pt; margin-right: 14px; } .own span { font-size: 8pt; }
.r td, .r th { border-bottom: 1px solid #cfd9dd; padding: 4px 8px; vertical-align: top; } .r th { background: #dfeaee; } .r tr:nth-child(odd) td { background: #f7fafb; } .lead { font-weight: 700; } .dash::before { content: '- '; }
.foot { position: absolute; left: 0.5in; right: 0.5in; bottom: 0.3in; font-size: 7pt; color: #666; display: flex; justify-content: space-between; }`,
  pages: [`
<div class="top"><div class="logo">Auto<i>Past</i></div><div class="right">Vehicle History Report<br>Report date: 01/12/2025</div></div>
<div style="display: flex; justify-content: space-between; margin-top: 10px"><div><div class="car">2008 PONTIAC TORRENT</div>VIN: ${TORRENT_VIN}<br>SUV 4 DR, 3.4L V6 F OHV 12V, gasoline, all wheel drive</div><div class="right"><span style="font: 700 20pt/24pt Arial; color: #0d5c75">136,622</span><br>Last reported odometer reading</div></div>
<div class="facts"><div><b>1 accident</b> or damage report, minor</div><div><b>2</b> previous owners</div><div><b>14</b> records in this report</div><div>No open recalls reported</div></div>
${ownerTable(owners[0]!)}
<div class="foot"><span>AutoPast knows only what was reported to it. Other information about this vehicle, including problems, may not have been reported.</span><span>Page 1 of 2</span></div>`, `
<div class="top"><div class="logo">Auto<i>Past</i></div><div class="right">2008 PONTIAC TORRENT<br>${TORRENT_VIN}</div></div>
${ownerTable(owners[1]!)}
<p style="margin-top: 16px"><b>Glossary.</b> Accident indicator: the report does not tell how bad the damage was. Title issued: a state issues a title to give a vehicle’s owner proof of ownership. Each title has a unique number. Recommendation: the service facility suggested this work. It does not mean that it was done.</p>
<p style="margin-top: 10px">Have this vehicle inspected by a mechanic before you buy it. Next emissions inspection due 06/2025.</p>
<div class="foot"><span>© 2025 AutoPast Reports, 1 Ledger Plaza, Suite 900, Hollow Bend, MO 63999</span><span>Page 2 of 2</span></div>`],
  truth: {
    is: 'history', visits: [],
    listing: {
      from: 'AutoPast',
      entries: owners.flatMap(([, , rows]) => rows).map(([on, miles, source, comments, entry]): TrueEntry => {
        const { jobs, note, arguable, ...more } = entry ?? {};
        const at = miles === null ? {} : { odometer: km(miles) };
        const mark = arguable && { arguable };
        if (jobs) return { kind: 'work', filled: { on, ...at, jobs, ...(comments[0] === 'Vehicle serviced' && { shop: shopIn(source) }), ...more }, ...mark };
        if (note) return { kind: 'note', filled: { on, text: note }, ...mark };
        return { kind: 'mileage', filled: { on, odometer: km(miles ?? 0) }, ...mark };
      }),
    },
  },
  sheet: { print: 'ink', folds: 'none' },
};

type Logged = [on: string, miles: number, type: string, details: string, gallons: number, price: number, cost: number, entry: TrueEntry['kind'], jobs?: JobId[], extra?: { title?: string; shop?: string; partial?: true }];
const fill = (on: string, miles: number, gallons: number, price: number, cost: number, where: string, partial?: true): Logged => [on, miles, 'Fuel', partial ? `${where}, partial` : where, gallons, price, cost, 'fuel', undefined, partial && { partial }];
const log: Logged[] = [
  ['2026-12-19', 11398, 'Reading', 'Before the trip to Prescott', 0, 0, 0, 'mileage'],
  fill('2026-12-06', 11080, 8.904, 3.259, 29.02, 'Roadrunner Fuel'),
  ['2026-12-05', 11046, 'Service', 'Tires rotated, free. Pressure set 35/33', 0, 0, 0, 'work', ['tire-rotation', 'tire-pressure'], { shop: 'Rim Country Tire' }],
  fill('2026-11-14', 10215, 9.117, 3.189, 29.07, 'Costless Gas'),
  ['2026-10-30', 9790, 'Expense', 'Insurance 6 months', 0, 0, 688.4, 'work', ['insurance']],
  fill('2026-10-18', 9344, 6.02, 3.299, 19.86, 'Roadrunner Fuel', true),
  fill('2026-09-27', 8602, 9.233, 3.349, 30.92, 'Costless Gas'),
  ['2026-09-15', 8263, 'Service', 'Warranty: rear shelf rattle fixed, software update', 0, 0, 0, 'work', ['software'], { title: 'Rear shelf rattle fixed', shop: 'Ocotillo Flats Honda' }],
  fill('2026-08-22', 7391, 9.412, 3.459, 32.56, 'Roadrunner Fuel #27'),
  fill('2026-07-19', 6330, 9.048, 3.419, 30.94, 'Costless Gas'),
  fill('2026-06-28', 5561, 8.77, 3.459, 30.34, 'Roadrunner Fuel'),
  ['2026-06-18', 5214, 'Service', 'A1: oil and filter, tires rotated', 0, 0, 108.64, 'work', ['oil', 'tire-rotation'], { shop: 'Ocotillo Flats Honda' }],
  fill('2026-05-23', 4408, 9.31, 3.529, 32.85, 'Mirage Truck Stop'),
  ['2026-05-02', 3790, 'Car wash', 'By hand, waxed', 0, 0, 0, 'work', [], { title: 'Car wash: By hand, waxed' }],
  fill('2026-04-11', 3102, 9.02, 3.499, 31.56, 'Costless Gas'),
  fill('2026-03-01', 1548, 8.655, 3.269, 28.29, 'Roadrunner Fuel'),
  ['2026-01-17', 9, 'Note', 'Picked it up! Key fob, 2 mats, no spare tire', 0, 0, 0, 'note'],
];
const spent = sum(...log.map(([, , , , , , cost]) => cost));
const pumped = log.reduce((all, [, , , , gallons]) => all + gallons, 0);

const appLog: PretendPaper = {
  name: 'history-app-civic', size: LETTER,
  css: `
.page { padding: 0.5in; font: 9.2pt/12.4pt 'Segoe UI', 'Liberation Sans', Arial; color: #1d2733; } .top { display: flex; justify-content: space-between; align-items: center; } h1 { font: 700 17pt/21pt 'Segoe UI'; } .dot { width: 34px; height: 34px; border-radius: 9px; background: linear-gradient(135deg, #ff7a45, #d6336c); display: inline-block; vertical-align: middle; margin-right: 9px; }
.cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; } .cards div { border: 1px solid #dde3ea; border-radius: 8px; padding: 7px 10px; } .cards b { display: block; font-size: 13pt; line-height: 17pt; } .cards span { color: #67727f; font-size: 8pt; }
th { background: #f1f4f7; font-size: 8pt; padding: 5px 7px; } td { padding: 5px 7px; border-bottom: 1px solid #e7ebf0; } .pill { border-radius: 10px; padding: 0 8px; font-size: 7.8pt; background: #e8eefc; } .Fuel .pill { background: #ffe9dd; } .Service .pill { background: #dff5e8; }`,
  pages: [`
<div class="top"><h1><span class="dot"></span>Tanktale</h1><div class="right">Vehicle log, exported 12/20/2026<br>Civic Hybrid 2026, 7KZ4T1</div></div>
<div class="cards"><div><b>${whole(11389)} mi</b><span>driven since 01/17/2026</span></div><div><b>${pumped.toFixed(1)} gal</b><span>filled up</span></div><div><b>47.6 mpg</b><span>average</span></div><div><b>$${money(spent)}</b><span>spent in all</span></div></div>
<table><tr><th>Date</th><th class="right">Odometer</th><th>Type</th><th>Details</th><th class="right">Gallons</th><th class="right">$/gal</th><th class="right">Cost</th></tr>
${log.map(([on, miles, type, details, gallons, price, cost]) => `<tr class="${type}"><td>${usDay(on, '/', true)}</td><td class="right">${whole(miles)}</td><td><span class="pill">${type}</span></td><td>${escaped(details)}</td><td class="right">${gallons ? gallons.toFixed(3) : ''}</td><td class="right">${price ? price.toFixed(3) : ''}</td><td class="right">${cost || gallons ? `$${money(cost)}` : ''}</td></tr>`).join('')}</table>
<div style="margin-top: 14px; color: #67727f">Reminders: Oil in 2,100 mi &nbsp;•&nbsp; Registration 01/31/2027 &nbsp;•&nbsp; Tire rotation 17,046 mi</div>
<div class="center" style="position: absolute; bottom: 0.35in; left: 0; right: 0; color: #8a94a0; font-size: 7.6pt">Made with Tanktale 6.2 for Android. Page 1 of 1</div>`],
  truth: {
    is: 'history', visits: [],
    listing: {
      from: 'Tanktale',
      entries: log.map(([on, miles, type, details, gallons, , cost, kind, jobs = [], extra]): TrueEntry => {
        const at = { on, odometer: km(miles) };
        if (kind === 'fuel') return { kind, filled: { ...at, liters: liters(gallons), full: !extra?.partial, cost: usd(cost) } };
        if (kind === 'work') return { kind, filled: { ...at, jobs, ...(cost && { cost: usd(cost) }), ...(extra?.title && { title: extra.title }), ...(extra?.shop && { shop: extra.shop }) }, ...(type === 'Car wash' && { arguable: true }) };
        if (kind === 'note') return { kind, filled: { on, text: details } };
        return { kind: 'mileage', filled: at };
      }),
    },
  },
  sheet: { print: 'ink', folds: 'none' },
};

type Own = [when: string, miles: string, what: string, where: string, price: string, entry: TrueEntry];
const did = (on: string, miles: number | null, jobs: JobId[], cost: number | null, more: { title?: string; shop?: string; doneBy?: 'owner' | 'shop'; parts?: string } = {}): TrueEntry => ({
  kind: 'work', filled: { on, ...(miles && { odometer: km(miles) }), jobs, ...(cost !== null && { cost: usd(cost) }), ...more },
});
const own: Own[] = [
  ['6/11/21', '107,742', 'Bought it. Oil change right away, 5W-30 + PF47', 'me', '31', did('2021-06-11', 107742, ['oil'], 31, { doneBy: 'owner', parts: '5W-30, PF47' })],
  ['Oct 2021', '111,300', 'Both headlight bulbs H13', 'me', '37.98', did('2021-10', 111300, ['bulb'], 37.98, { doneBy: 'owner' })],
  ['4/30/22', '116,082', 'rear brakes + brake fluid', 'Mesa Verde Tire', '318.40', did('2022-04-30', 116082, ['rear-pads', 'brake-fluid'], 318.4, { shop: 'Mesa Verde Tire' })],
  ['7/2/22', '', 'AC blowing warm, recharged with a can', 'me', '44', did('2022-07-02', null, ['air-conditioning'], 44, { doneBy: 'owner' })],
  ['3/18/23', '124,877', 'Oil change, wipers', 'Pit Row', '75.64', did('2023-03-18', 124877, ['oil', 'wipers'], 75.64, { shop: 'Pit Row' })],
  ['6/2/23', '126,240', 'Emissions - passed', 'Station 14', '17', did('2023-06-02', 126240, ['inspection'], 17)],
  ['12/14/23', '130,960', 'New battery, left headlight', 'Earl', '206.28', did('2023-12-14', 130960, ['battery', 'bulb'], 206.28, { shop: 'Earl' })],
  ['Aug 17 2024', '136,622', 'oil + rotation at the dealer', 'Thunder Mesa', '85.86', did('2024-08-17', 136622, ['oil', 'tire-rotation'], 85.86, { shop: 'Thunder Mesa' })],
  ['9/24/24', '137,481', 'Spark plugs, wires, thermostat, coolant', 'Lopez', '723.31', did('2024-09-24', 137481, ['spark-plugs', 'coolant'], 723.31, { shop: 'Lopez', title: 'Thermostat' })],
  ['1/5/25', '139,900', 'air filter and cabin filter', 'me', '29.45', did('2025-01-05', 139900, ['air-filter', 'cabin-filter'], 29.45, { doneBy: 'owner' })],
  ['5/21/25', '143,581', 'Left front hub, AC fixed right this time', 'Thunder Mesa', '695.24', did('2025-05-21', 143581, ['air-conditioning'], 695.24, { shop: 'Thunder Mesa', title: 'Left front hub' })],
  ['7/30/25', '145,020', 'ALTERNATOR!! + belt', 'Teo (mobile)', '442.22', did('2025-07-30', 145020, ['drive-belt'], 442.22, { shop: 'Teo', title: 'Alternator' })],
];
const ownList: PretendPaper = {
  name: 'history-own-list-torrent', size: LETTER, shots: { bad: { sharper: 1.5 } },
  css: `.page { padding: 0.9in 0.9in; font: 11pt/15pt 'Calibri', 'Carlito', sans-serif; } h1 { font: 400 20pt/26pt 'Calibri Light', 'Carlito'; margin-bottom: 4px; } td, th { border: 1px solid #000; padding: 2px 6px; vertical-align: top; } p { margin-top: 12px; }`,
  pages: [`
<h1>Torrent maintenance</h1><p style="margin: 0 0 10px">2008 Pontiac Torrent AWD, white, plate CGR2217. Bought used with 107,742 miles.</p>
<table><tr><th style="width: 14%">When</th><th style="width: 12%">Miles</th><th>What</th><th style="width: 19%">Who</th><th style="width: 12%" class="right">Cost $</th></tr>
${own.map(([when, miles, what, where, price]) => `<tr><td>${when}</td><td>${miles}</td><td>${what}</td><td>${where}</td><td class="right">${price}</td></tr>`).join('')}</table>
<p><b>Still to do:</b></p><ul style="margin-left: 0.3in"><li>rear struts (seeping), maybe before winter</li><li>valve cover gasket, only sweating</li><li>transmission fluid?? nobody knows when</li></ul>
<p>Tires: 235/65R17, 30 psi all around. Oil: 4 qts 5W-30, filter PF47. Wheel nuts 100 lb ft.</p>`],
  truth: {
    is: 'history', visits: [],
    listing: {
      entries: [
        ...own.map(([, , , , , entry]) => entry),
        { kind: 'to-do', filled: { text: 'rear struts (seeping), maybe before winter' }, arguable: true }, { kind: 'to-do', filled: { text: 'valve cover gasket, only sweating' }, arguable: true },
        { kind: 'to-do', filled: { text: 'transmission fluid?? nobody knows when', job: 'transmission-fluid' }, arguable: true },
      ],
    },
  },
  sheet: { print: 'ink', folds: 'none' },
};

type Block = [number: string, on: string, miles: number, lines: [string, string, number][], tax: number, jobs: JobId[], title?: string, parts?: string];
const blocks: Block[] = [
  ['58820', '2026-04-30', 164330, [['LABOR', 'Transmission service, pan, filter and fluid', 185], ['LABOR', 'Transfer case and differentials, drain and fill', 200], ['PART', '7 qt DEXRON VI, filter kit 6L80, 2 qt Auto Trak II, gear oil', 277.15]], -10.52, ['transmission-fluid', 'axle-fluid']],
  ['57311', '2025-11-12', 158902, [['LABOR', 'R&R rear shocks', 140], ['PART', 'Shock absorber, rear, heavy duty (2)', 158.4], ['LABOR', 'Check front end, all tight', 0]], 12.28, ['chassis-check'], 'Rear shocks replaced'],
  ['55604', '2025-05-06', 151477, [['LABOR', 'Replace front brake pads and rotors', 160], ['PART', 'Rotor, front (2)', 188], ['PART', 'Pads, ceramic, front', 74.95]], 20.38, ['front-pads']],
  ['54090', '2024-10-21', 143210, [['LABOR', 'Replace serpentine belt and tensioner', 85], ['PART', 'Belt 6PK2045', 42.1], ['PART', 'Tensioner assembly', 61.75], ['PART', 'Coolant DEX-COOL, topped off 1 qt', 7.5]], 8.63, ['drive-belt', 'coolant-top-up']],
  ['52266', '2024-03-04', 135018, [['LABOR', 'State safety inspection, pass, sticker Q4471802', 12], ['LABOR', 'Replace license plate bulb', 10], ['PART', 'Bulb 194', 1.95]], 0.15, ['inspection', 'bulb']],
  ['49871', '2023-02-17', 121640, [['LABOR', 'Tow in, no start. Replace starter motor', 165], ['PART', 'Starter, reman', 189.9], ['PART', 'Core returned', 0], ['SUBLET', 'Tow, Hollow Bend Towing', 75]], 14.72, [], 'Starter motor replaced'],
];
const blockCost = ([, , , lines, tax]: Block) => sum(...lines.map(([, , price]) => price), tax);
const shopHistory: PretendPaper = {
  name: 'history-by-invoice-silverado', size: LETTER, shots: { bad: { sharper: 1.8 } },
  css: `
.page { padding: 0.5in 0.6in; font: 9.4pt/12.6pt 'Times New Roman', 'Liberation Serif', serif; } h1 { font: 700 15pt/19pt 'Times New Roman'; text-align: center; } .c { text-align: center; } .b { border: 1px solid #000; margin-top: 10px; break-inside: avoid; }
.b .h { display: grid; grid-template-columns: 1.1fr 1.1fr 1.2fr 1fr; background: #e6e6e6; border-bottom: 1px solid #000; padding: 2px 6px; font-weight: 700; } .b td { padding: 1px 6px; } .b td:first-child { width: 13%; }`,
  pages: [`
<h1>Twin Rivers Transmission</h1><div class="c">Vehicle History by Invoice &nbsp;&nbsp; Printed 5/1/2026 8:02 AM</div>
<div style="display: flex; justify-content: space-between; margin-top: 12px"><div>Customer: <b>KOSTER, WAYNE</b><br>RR 3 Box 118, Hollow Bend, MO 63999<br>636-555-0127</div><div>Vehicle: <b>2014 Chevrolet Silverado 1500 5.3L</b><br>License: 7TB-X21 &nbsp; Unit: PERSONAL<br>Invoices: ${blocks.length} &nbsp; Total: $${money(sum(...blocks.map(blockCost)))}</div></div>
${blocks.map((block) => {
    const [number, on, miles, lines, tax] = block;
    return `<div class="b"><div class="h"><span>Invoice: ${number}</span><span>Date: ${Number(on.slice(5, 7))}/${Number(on.slice(8))}/${on.slice(0, 4)}</span><span>Odometer: ${whole(miles)}</span><span class="right">Total: ${money(blockCost(block))}</span></div><table>
${lines.map(([kind, words, price]) => `<tr><td>${kind}</td><td>${escaped(words)}</td><td class="right">${money(price)}</td></tr>`).join('')}<tr><td></td><td class="right">Supplies, sales tax, discount</td><td class="right">${money(tax)}</td></tr></table></div>`;
  }).join('')}`],
  truth: {
    is: 'history', visits: [],
    listing: {
      entries: blocks.map((block): TrueEntry => {
        const [, on, miles, , , jobs, title] = block;
        return { kind: 'work', filled: { on, odometer: km(miles), jobs, cost: usd(blockCost(block)), shop: 'Twin Rivers Transmission', ...(title && { title }) } };
      }),
    },
  },
  sheet: { print: 'laser', folds: 'half' },
};

type Written = [day: string, on: string, miles: number, by: string, what: string, jobs: JobId[], title?: string];
const written: Written[] = [
  ['5-2-17', '2017-05-02', 88410, 'Dealer', 'oil + filter, tires rotated', ['oil', 'tire-rotation']],
  ['1-8-18', '2018-01-08', 94115, 'Mesa Verde', 'oil, battery tested ok', ['oil', 'battery-check']],
  ['8-20-18', '2018-08-20', 98020, 'self', 'air filter', ['air-filter']],
  ['2-9-19', '2019-02-09', 101350, 'Mesa Verde', 'oil. New belt', ['oil', 'drive-belt']],
  ['11-3-19', '2019-11-03', 104212, 'self', 'oil + PF47', ['oil']],
  ['6-27-20', '2020-06-27', 106004, 'self', 'coolant topped off, wipers', ['coolant-top-up', 'wipers']],
];
const booklet: PretendPaper = {
  name: 'history-booklet-torrent', size: [5.4, 8.3],
  css: `
.page { padding: 0.4in 0.42in 0.3in; font: 8pt/10.4pt 'Liberation Sans', Arial; } h1 { font: 700 13pt/16pt 'Liberation Sans'; margin-bottom: 5px; } .hand { font: 700 12.4pt/14pt 'Ink Free', cursive; color: #17205a; white-space: nowrap; }
table { margin-top: 8px; } th { border: 0.8px solid #000; padding: 3px; text-align: center; font-size: 7.4pt; line-height: 9pt; } td { border: 0.8px solid #000; height: 0.47in; padding: 0 4px; vertical-align: middle; }`,
  pages: [`
<h1>Maintenance Record</h1>After the scheduled services are performed, record the date, odometer reading and who performed the service in the boxes provided. Keep all maintenance receipts with this booklet.
<table><tr><th style="width: 16%">Date</th><th style="width: 18%">Odometer<br>Reading</th><th style="width: 21%">Serviced By</th><th>Maintenance Performed</th></tr>
${written.map(([day, , miles, by, what]) => `<tr><td class="hand">${day}</td><td class="hand">${whole(miles)}</td><td class="hand">${by}</td><td class="hand" style="white-space: normal">${what}</td></tr>`).join('')}${'<tr><td></td><td></td><td></td><td></td></tr>'.repeat(7)}</table>
<div style="position: absolute; bottom: 0.25in; right: 0.42in; font-weight: 700">6-15</div>`],
  truth: {
    is: 'history', visits: [],
    listing: {
      entries: written.map(([, on, miles, by, , jobs]): TrueEntry => ({ kind: 'work', filled: { on, odometer: km(miles), jobs, ...(by === 'self' ? { doneBy: 'owner' } : { shop: by === 'Dealer' ? 'Dealer' : 'Mesa Verde', doneBy: 'shop' }) } })),
    },
  },
  sheet: { print: 'ink', folds: 'none', paper: '#faf8f1' },
};

export const papers = [dealerList, bigReport, appLog, ownList, shopHistory, booklet];
