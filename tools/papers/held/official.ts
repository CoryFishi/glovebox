// For the last exam. Whoever writes the code that reads papers doesn’t look in here, or it proves nothing.
import { cents, km, LETTER, sum, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const CIVIC_VIN = vin('2HGFE4F8', 'H301294');
const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };
const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };

const renewal: PretendPaper = {
  name: 'registration-web-civic', size: LETTER, shots: { bad: { sharper: 1.3 } },
  css: `.page { padding: 0.5in 0.7in; font: 10.4pt/15pt 'Noto Sans', 'Segoe UI', Arial; font-size: 9.6pt; } .n { font-size: 7.4pt; display: flex; justify-content: space-between; color: #444; } h1 { font: 700 16pt/21pt 'Noto Sans', 'Segoe UI'; margin: 18px 0 4px; } .ok { background: #e8f3ea; border-left: 5px solid #2e7d3a; padding: 9px 14px; margin: 12px 0; } dl { display: grid; grid-template-columns: 2.4in 1fr; } dt, dd { padding: 4px 0; border-bottom: 1px solid #e3e3e3; } dd { font-weight: 700; } .m td { padding: 3px 0; } .m { width: 4.2in; margin-top: 12px; }`,
  pages: [`
<div class="n"><span>12/18/26, 8:14 PM</span><span>Motor Vehicle Online: Order complete</span></div>
<h1>Motor Vehicle Online</h1>State of Arizona
<div class="ok"><b>Thank you, Dana. Your registration has been renewed.</b><br>Your new tab arrives by mail within 10 business days. Until then, carry this page in the vehicle.</div>
<dl><dt>Confirmation</dt><dd>MVO-7718-2204-5531</dd><dt>Order date</dt><dd>December 18, 2026</dd><dt>Vehicle</dt><dd>2026 HOND CIVIC, gray</dd><dt>Plate</dt><dd>7KZ4T1</dd><dt>VIN</dt><dd>*************${CIVIC_VIN.slice(-4)}</dd><dt>Old expiration</dt><dd>January 31, 2027</dd><dt>New expiration</dt><dd>January 31, 2029 (2 years)</dd></dl>
<table class="m"><tr><td>Vehicle license tax, 24 months</td><td class="right">$611.84</td></tr><tr><td>Registration and air quality</td><td class="right">$19.00</td></tr><tr><td>Public safety</td><td class="right">$64.00</td></tr><tr><td>Processing</td><td class="right">$2.95</td></tr><tr style="border-top: 1px solid #000"><td><b>Charged to Visa 4408</b></td><td class="right"><b>$697.79</b></td></tr></table>
<p style="margin-top: 18px">Insurance on file: yes. Emissions test: not needed before 2031.</p>
<div class="n" style="position: absolute; left: 0.7in; right: 0.7in; bottom: 0.35in"><span>https://mvonline.example/renew/complete?o=771822045531</span><span>1/1</span></div>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2026-12-18', shop: 'Motor Vehicle Online', cost: usd(697.79), jobs: ['registration'], others: [], notDone: ['inspection', 'insurance'], vinEnd: '1294', car: CIVIC, number: 'MVO-7718-2204-5531' }] },
};

const smog: PretendPaper = {
  name: 'smog-check-jetta', size: LETTER, shots: { bad: { sharper: 1.3 } },
  css: `.page { padding: 0.55in 0.65in; font: 8.6pt/11.4pt 'Liberation Sans', Arial; } h1 { font: 700 12.5pt/16pt 'Liberation Sans'; text-align: center; } h2 { font: 700 9.4pt/13pt 'Liberation Sans'; text-align: center; background: #ddd; margin: 12px 0 5px; } .g { display: grid; grid-template-columns: 1.35in 1.7in 1.45in 1fr; } .g span:nth-child(odd) { color: #333; } .g span:nth-child(even) { font-weight: 700; } th, td { border: 1px solid #999; padding: 2px 6px; }`,
  pages: [`
<h1>VEHICLE INSPECTION REPORT (VIR)</h1><div class="center">Smog Check Program, State of California</div>
<h2>Vehicle Information</h2><div class="g"><span>Test Date/Time:</span><span>06/11/2026 @ 14:05</span><span>Vehicle Year:</span><span>2013</span><span>License:</span><span>7RXK118 CA</span><span>Make / Model:</span><span>VOLKSWAGEN JETTA</span><span>VIN:</span><span>${vin('3VWDP7AJ', 'M226031', 'Z')}</span><span>Engine:</span><span>2.5 L, 5 cyl.</span><span>Odometer:</span><span>96744</span><span>Fuel:</span><span>GASOLINE</span><span>Test Type:</span><span>OBD, INITIAL</span><span>Certification:</span><span>BIENNIAL</span></div>
<h2>Overall Results</h2><p class="center" style="font-size: 11pt; line-height: 16pt"><b>Congratulations! Your vehicle passed the enhanced smog check inspection.</b></p><p class="center">Smog Check Certificate Number: <b>ZQ118204C</b>. It was sent to DMV electronically.</p>
<h2>Inspection Results</h2><table><tr><th>Visual inspection</th><th>Result</th><th>Functional check</th><th>Result</th></tr><tr><td>PCV system</td><td>Pass</td><td>Ignition timing</td><td>N/A</td></tr><tr><td>Fuel evaporative controls</td><td>Pass</td><td>Malfunction indicator light</td><td>Pass</td></tr><tr><td>Catalytic converter</td><td>Pass</td><td>Gas cap test</td><td>Pass</td></tr><tr><td>Oxygen sensors and wires</td><td>Pass</td><td>Low pressure fuel evap test</td><td>N/A</td></tr><tr><td>Visible smoke</td><td>Pass</td><td>OBD readiness</td><td>Pass</td></tr></table>
<h2>Smog Check History</h2><table><tr><th>Date</th><th>Station</th><th>Certificate</th><th>Result</th></tr><tr><td>06/03/2024</td><td>RC118830</td><td>XJ440071C</td><td>Pass</td></tr><tr><td>06/14/2022</td><td>RC204417</td><td>VN020662C</td><td>Pass</td></tr></table>
<h2>Smog Check Inspection Station Information</h2><div class="g"><span>Station:</span><span>LAST GASP SMOG &amp; LUBE</span><span>Station Number:</span><span>RC 299118</span><span>Address:</span><span>77 PIER RD, SEAL COVE CA 93999</span><span>Technician:</span><span>EO 640112, K. VANG</span><span>Phone:</span><span>(805) 555-0131</span><span>Software / EIS:</span><span>2602 / ES 118</span></div>
<p style="margin-top: 18px">I certify under penalty of perjury that I performed the inspection in accordance with all bureau requirements.</p><p style="margin-top: 22px; font: 17pt 'Segoe Script'; color: #223">K. Vang</p>`],
  truth: {
    is: 'visits',
    visits: [{ pages: [0], is: 'work', on: '2026-06-11', odometer: km(96744), shop: 'Last Gasp Smog & Lube', jobs: ['inspection'], others: [], notDone: ['exhaust-check'], vinEnd: '6031', car: { year: '2013', make: 'Volkswagen', model: 'Jetta' }, number: 'ZQ118204C' }],
  },
};

const premium: PretendPaper = {
  name: 'insurance-paid-torrent', size: LETTER,
  css: `.page { padding: 0.7in 0.8in; font: 10.6pt/15pt 'Constantia', 'Caladea', serif; } h1 { font: 700 17pt/21pt 'Constantia'; color: #3a2f6b; } .b { border-top: 2px solid #3a2f6b; border-bottom: 2px solid #3a2f6b; margin: 16px 0; padding: 8px 0; } .b div { display: flex; justify-content: space-between; padding: 2px 0; } .c { display: grid; grid-template-columns: 3.6in 1fr; } td { padding: 2px 6px; border-bottom: 1px solid #ddd; }`,
  pages: [`
<h1>Palo Verde Casualty</h1>PO Box 1187, Prairie Junction, KS 66999
<p style="margin-top: 26px">November 3, 2026</p><p style="margin-top: 12px">Dana Whitlock<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</p>
<p style="margin-top: 18px"><b>We received your payment. Your auto policy PV 20 881 0417 is renewed.</b></p>
<div class="b"><div><span>Amount received</span><b>$412.16</b></div><div><span>Received on</span><b>November 2, 2026</b></div><div><span>Policy period</span><b>November 9, 2026 to May 9, 2027</b></div><div><span>Balance</span><b>$0.00</b></div></div>
<p>Insured car: 2008 Pontiac Torrent, ${TORRENT_VIN}</p>
<table style="margin: 10px 0; width: 5.4in"><tr><td>Liability 100/300/50</td><td class="right">271.10</td></tr><tr><td>Uninsured motorist</td><td class="right">48.20</td></tr><tr><td>Comprehensive, deductible $250</td><td class="right">71.86</td></tr><tr><td>Towing up to $100</td><td class="right">9.00</td></tr><tr><td>Fees</td><td class="right">12.00</td></tr></table>
<p>You told us that you drive about 9,000 miles a year. If that changes, please call. The next bill of about $420 comes in April 2027.</p><p style="margin-top: 18px">Sincerely,<br>Ines Calloway<br>1-800-555-0170</p>`],
  truth: { is: 'visits', visits: [{ pages: [0], is: 'work', on: '2026-11-02', shop: 'Palo Verde Casualty', cost: usd(412.16), jobs: ['insurance'], others: [], notDone: ['registration'], vinEnd: '0417', car: TORRENT, number: 'PV 20 881 0417' }] },
  sheet: { print: 'laser', folds: 'letter' },
};

const truckTax = cents(28 * 0);
const truck: PretendPaper = {
  name: 'state-inspection-truck', size: [5.5, 8.5],
  css: `.page { padding: 0.35in 0.4in; font: 8pt/10.4pt 'Liberation Sans', Arial; } h1 { font: 700 13pt/16pt 'Liberation Sans'; } .x td { border: 1px solid #000; padding: 1px 5px; height: 0.23in; } .w { font: 700 11pt/12pt 'Segoe Print', cursive; color: #23307a; } .seal { position: absolute; right: 0.4in; top: 0.35in; border: 2px solid #000; border-radius: 50%; width: 0.8in; height: 0.8in; text-align: center; font: 700 7pt/9pt Arial; padding-top: 0.24in; }`,
  pages: [`
<div class="seal">VERMONT<br>2026-27</div><h1>STATE INSPECTION RECORD</h1><div>Station copy white, owner copy yellow</div>
<table class="x" style="margin-top: 38px"><tr><td>Station <span class="w">Frog Hollow Garage</span></td><td>No. <span class="w">4471</span></td></tr><tr><td>Owner <span class="w">Ingrid Sorensen</span></td><td>Date <span class="w">3 - 12 - 26</span></td></tr><tr><td>Vehicle <span class="w">2016 Silverado 1500</span></td><td>Odometer <span class="w">101,388</span></td></tr><tr><td>Plate <span class="w">GHT 402</span></td><td>Sticker <span class="w">V 220 418</span></td></tr></table>
<table class="x" style="margin-top: 10px"><tr><td>Registration, insurance</td><td class="w">ok</td><td>Exhaust</td><td class="w">ok</td></tr><tr><td>Steering, front end</td><td class="w">ok</td><td>Fuel system</td><td class="w">ok</td></tr><tr><td>Brakes, mm left front</td><td class="w">7</td><td>Glass, mirrors</td><td class="w">ok</td></tr><tr><td>Brakes, mm left rear</td><td class="w">4</td><td>Wipers, horn</td><td class="w">ok</td></tr><tr><td>Tires, 32nds</td><td class="w">8 8 7 7</td><td>Lights</td><td class="w">fixed</td></tr><tr><td>Body, floor</td><td class="w">rust, passes</td><td>Emissions plug-in test</td><td class="w">pass</td></tr></table>
<div style="margin-top: 12px; font-size: 9pt; line-height: 17pt">Repairs: <span class="w">1 license plate bulb 6.00</span><br>Inspection fee: <span class="w">60.00</span> &nbsp;&nbsp; Sticker: <span class="w">8.00</span><br><b>TOTAL</b> &nbsp; <span class="w" style="font-size: 14pt">$ 74.00</span></div>
<div style="margin-top: 14px"><b>[ X ] PASSED</b> &nbsp;&nbsp; [ &nbsp; ] REJECTED, repair within 15 days</div><div style="margin-top: 16px">Mechanic <span class="w">P. Dubois</span> &nbsp; License <span class="w">M 1187</span></div><div style="margin-top: 14px">Good until the last day of <span class="w">March 2027</span></div>`],
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-03-12', odometer: km(101388), shop: 'Frog Hollow Garage', cost: usd(sum(74, truckTax)), jobs: ['inspection', 'bulb'], others: [], arguable: ['look-over', 'brake-check'], notDone: ['registration', 'insurance'], parts: ['License plate bulb'], advice: [{ text: 'Good until the last day of March 2027', job: 'inspection' }], car: { year: '2016', make: 'Chevrolet', model: 'Silverado 1500' }, number: 'V 220 418',
    }],
  },
  sheet: { print: 'copy', paper: '#faf0b8', folds: 'half' },
};

const recallLetter: PretendPaper = {
  name: 'recall-notice-torrent', size: LETTER, shots: { bad: { sharper: 1.2 } },
  css: `.page { padding: 0.8in 0.9in; font: 11pt/15.4pt 'Book Antiqua', 'Liberation Serif', serif; } .o { border: 2.5px solid #000; padding: 5px 12px; text-align: center; font: 700 13pt/17pt 'Liberation Sans', Arial; } p { margin-top: 12px; }`,
  pages: [`
<div class="o">IMPORTANT SAFETY RECALL INFORMATION</div>
<p style="margin-top: 20px">Dry River Chevrolet, 2700 State Route 99, Dry River, AZ 85998</p><p>August 12, 2026</p><p>Dana Whitlock<br>218 N Palo Brea Ln<br>Ocotillo Flats, AZ 85999</p>
<p>Your vehicle: 2008 Pontiac Torrent, ${TORRENT_VIN}<br>Pretend recall number: 26V-000</p>
<p>Dear customer,</p><p>our list shows a recall for your car that is still open. <b>We will do the repair for free.</b> It takes about one hour. Until then you can drive the car.</p>
<p>Please call (520) 555-0188 for a day that suits you. While your car is here, we can also change the oil for $44.95 or rotate the tires for $19.95.</p>
<p>If you sold the car or the repair was already done, please send back the card below. If you paid for this repair before, you can get your money back.</p><p style="margin-top: 26px">Service Department</p>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [], notDone: ['recall', 'oil', 'tire-rotation'] }] },
  sheet: { print: 'laser', folds: 'letter' },
};

const junk: PretendPaper = {
  name: 'junk-mail-warranty', size: LETTER, shots: { bad: { sharper: 1.4 } },
  css: `.page { padding: 0.55in 0.7in; font: 10pt/13.6pt 'Liberation Sans', Arial; } .bar { background: #f6e36b; border: 1px solid #000; padding: 6px 10px; font: 700 13pt/17pt Arial; display: flex; justify-content: space-between; } .f { border: 1px solid #000; margin: 14px 0; display: grid; grid-template-columns: 1fr 1fr 1fr; } .f div { border: 0.5px solid #000; padding: 4px 8px; } .f small { display: block; font-size: 6.6pt; line-height: 8.6pt; } p { margin-top: 10px; }`,
  pages: [`
<div class="bar"><span>FINAL NOTICE</span><span>DO NOT DISCARD</span></div>
<div class="f"><div><small>VEHICLE</small>2008 PONTIAC TORRENT</div><div><small>ESTIMATED MILEAGE</small>158,000</div><div><small>NOTICE NUMBER</small>88-1204-771</div><div><small>FACTORY COVERAGE</small><b>EXPIRED</b></div><div><small>RESPOND BY</small><b>09/30/2026</b></div><div><small>AMOUNT TO ACTIVATE</small><b>$99.00</b></div></div>
<p>Dear D WHITLOCK,</p><p>our records say that the factory warranty of your vehicle has run out and that nobody has chosen a vehicle service contract yet. If you do not answer, <b>you have to pay for all future repairs yourself.</b></p>
<p>What repairs cost today without coverage:</p><table style="width: 4.6in; margin: 8px 0"><tr><td>Transmission</td><td class="right">$4,180.00</td></tr><tr><td>Engine</td><td class="right">$7,350.00</td></tr><tr><td>Air conditioning compressor</td><td class="right">$1,260.00</td></tr><tr><td>Alternator and battery</td><td class="right">$890.00</td></tr></table>
<p>Your plan would include towing, a rental car and three oil changes a year. Call <b>1-888-555-0199</b> before 09/30/2026 and have your mileage ready.</p>
<p style="font-size: 7pt; line-height: 9pt; margin-top: 30px">This is an advertisement to buy a service contract. We are not part of any car maker, dealer or government office. Not available in all states. Prices are examples. To stop letters like this one, call 1-888-555-0198.</p>`],
  truth: { is: 'other', visits: [{ pages: [0], is: 'other', jobs: [], others: [], notDone: ['transmission-fluid', 'air-conditioning', 'battery', 'oil'] }] },
  sheet: { print: 'ink', folds: 'letter' },
};

export const papers = [renewal, smog, premium, truck, recallLetter, junk];
