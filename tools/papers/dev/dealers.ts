import { cents, escaped, km, LETTER, money, sum, typed, usd, vin, type PretendPaper } from '../kit.ts';

const TORRENT_VIN = vin('2CKDL43F', '6040417');
const CIVIC_VIN = vin('2HGFE4F8', 'H301294');

/** The invoice that most Honda dealers print: a form with gray bars, filled in by a typewriter face. */
const FORM = `
.page { padding: 0.3in 0.3in; font: 11.6pt/12pt 'Courier New', monospace; -webkit-text-stroke: 0.25px #000; }
.form { font: 6.6pt/9pt 'Liberation Sans', Arial, sans-serif; -webkit-text-stroke: 0; }
.head { display: flex; justify-content: space-between; height: 1.42in; }
.head .to { padding-top: 0.12in; white-space: pre; }
.head .mid { text-align: center; padding-top: 0.25in; }
.head .brand { width: 2.6in; text-align: center; font: 8.5pt/11pt 'Liberation Sans', Arial; -webkit-text-stroke: 0; }
.boxes { border: 0.8px solid #000; }
.boxes td { border: 0.8px solid #000; padding: 0 3px; white-space: nowrap; }
.boxes tr.form td { background: #d9d9d9; text-align: center; border-bottom: 0; }
.boxes tr.typed td { height: 0.23in; vertical-align: bottom; border-top: 0; }
.lines { white-space: pre; margin-top: 2px; }
.bars { background: repeating-linear-gradient(#fff 0 12pt, #ececec 12pt 24pt); }
.columns { border-bottom: 0.8px solid #000; white-space: pre; }
.foot { position: absolute; left: 0.3in; right: 0.3in; bottom: 0.55in; display: flex; border: 0.8px solid #000; }
.foot > div { padding: 4px 6px; }
.foot .thanks { width: 2.35in; font: 7.6pt/10pt 'Liberation Sans', Arial; -webkit-text-stroke: 0; }
.foot .hours { width: 2.6in; border-left: 0.8px solid #000; border-right: 0.8px solid #000; font: 6pt/7.4pt 'Liberation Sans', Arial; -webkit-text-stroke: 0; text-align: center; }
.foot .hours b { display: block; font: italic 700 17pt/24pt 'Monotype Corsiva', cursive; }
.foot .sums { flex: 1; padding: 0; }
.foot .sums td { border: 0.8px solid #000; height: 0.17in; padding: 0 5px; }
.foot .sums td:first-child { font: 6.8pt/9pt 'Liberation Sans', Arial; -webkit-text-stroke: 0; }
.copy { position: absolute; left: 0; right: 0; bottom: 0.26in; text-align: center; font-weight: 700; }
`;

interface Filled {
  brand: string;
  to: string;
  number: string;
  kind?: string;
  advisor: string;
  car: [color: string, year: string, model: string, vin: string, license: string, miles: string, tag: string];
  days: [delivered: string, made: string, warranty: string, promised: string, order: string, rate: string, payment: string, invoiced: string];
  opened: string;
  ready: string;
  options: string;
  pages: string[];
  sums: [labor: number, parts: number, oil: number, sublet: number, misc: number, less: number, tax: number];
  thanks: string;
  bars?: boolean;
}

const totalOf = ([labor, parts, oil, sublet, misc, less, tax]: Filled['sums']) => sum(labor, parts, oil, sublet, misc, -less, tax);

function dealerForm(filled: Filled): string[] {
  const { sums } = filled;
  const rows: [string, number][] = [
    ['LABOR AMOUNT', sums[0]], ['PARTS AMOUNT', sums[1]], ['GAS, OIL, LUBE', sums[2]], ['SUBLET AMOUNT', sums[3]], ['MISC. CHARGES', sums[4]],
    ['TOTAL CHARGES', sum(...sums.slice(0, 5))], ['LESS INSURANCE', sums[5]], ['SALES TAX', sums[6]],
  ];
  const cells = (kind: string, widths: string[], texts: string[]) =>
    `<tr class="${kind}">${texts.map((text, index) => `<td style="width: ${widths[index]}">${escaped(text)}</td>`).join('')}</tr>`;
  const cars = ['13%', '6%', '27%', '25%', '10%', '12%', '7%'];
  const days = ['13%', '11%', '11%', '20%', '13%', '9%', '10%', '13%'];
  return filled.pages.map(
    (lines, page) => `
<div class="head">
  <div class="to">${escaped(filled.to)}</div>
  <div class="mid">${filled.number}<br>${filled.kind ?? '*INVOICE*'}<br><br><br>PAGE ${page + 1}</div>
  <div class="brand">${filled.brand}</div>
</div>
<div style="padding-left: 3.55in; font-size: 11pt"><span style="font: 9pt 'Liberation Sans'; -webkit-text-stroke: 0">SERVICE ADVISOR:</span> ${filled.advisor}</div>
<table class="boxes">
  ${cells('form', cars, ['COLOR', 'YEAR', 'MAKE/MODEL', 'VIN', 'LICENSE', 'MILEAGE IN / OUT', 'TAG'])}
  ${cells('typed', cars, filled.car)}
</table>
<table class="boxes" style="border-top: 0">
  ${cells('form', days, ['DEL. DATE', 'PROD. DATE', 'WARR. EXP.', 'PROMISED', 'PO NO.', 'RATE', 'PAYMENT', 'INV. DATE'])}
  ${cells('typed', days, filled.days)}
</table>
<table class="boxes" style="border-top: 0">
  <tr class="form"><td style="width: 18%">R.O. OPENED</td><td style="width: 18%">READY</td><td style="text-align: left">OPTIONS: &nbsp; <span style="font: 10.5pt 'Courier New'; -webkit-text-stroke: 0.25px">${filled.options}</span></td></tr>
  <tr class="typed"><td>${filled.opened}</td><td>${filled.ready}</td><td></td></tr>
</table>
<div class="columns">LINE OPCODE TECH TYPE HOURS                         LIST      NET    TOTAL</div>
<div class="lines${filled.bars ? ' bars' : ''}">${escaped(lines)}</div>
${page === filled.pages.length - 1 ? `<div class="foot">
  <div class="thanks">${filled.thanks}</div>
  <div class="hours"><b>Thank You!</b>SERVICE HOURS: MON. - FRI. 7:00 A.M. - 6:00 P.M.<br>SATURDAY 8:00 A.M. - 3:00 P.M.<br><br>STATEMENT OF DISCLAIMER<br>The factory warranty constitutes all of the warranties with respect to the sale of this item/items. The seller hereby expressly disclaims all warranties, either express or implied, including any implied warranty of merchantability or fitness for a particular purpose.</div>
  <table class="sums">
    <tr><td style="text-align: center; background: #d9d9d9">DESCRIPTION</td><td style="text-align: center; background: #d9d9d9; font: 6.8pt 'Liberation Sans'; -webkit-text-stroke: 0">TOTALS</td></tr>
    ${rows.map(([name, amount]) => `<tr><td>${name}</td><td class="right">${money(amount)}</td></tr>`).join('')}
    <tr><td><b>PLEASE PAY<br>THIS AMOUNT</b></td><td class="right" style="vertical-align: bottom">${money(totalOf(sums))}</td></tr>
  </table>
</div>` : ''}
<div class="copy">CUSTOMER COPY${filled.pages.length > 1 && page < filled.pages.length - 1 ? ' &nbsp; &nbsp; (CONTINUED ON NEXT PAGE)' : ''}</div>`,
  );
}

const STARS = '   **********************************************************';
const lineSums = (line: string, parts: number, labor: number, other = 0) =>
  typed(['PARTS:', 0], [parts, 14], ['LABOR:', 16], [labor, 31], ['OTHER:', 33], [other, 46], [`TOTAL LINE ${line}:`, 50], [sum(parts, labor, other), 74]);
const part = (count: number, name: string, each: number) => typed([`     ${count} ${name}`, 0], [each, 55], [each, 64], [cents(count * each), 74]);
const labor = (tech: string, type: string, hours: number, amount: number) => typed([`         ${tech} ${type}   ${hours.toFixed(2)}`, 0], [amount, 64], [amount, 74]);

const OCOTILLO = `<div style="font: 700 19pt/22pt 'Rockwell', serif; letter-spacing: 1px">Ocotillo Flats</div><div style="font: 700 22pt/22pt 'Rockwell', serif; letter-spacing: 4px">HONDA</div>4100 W QUAIL HOLLOW RD<br>OCOTILLO FLATS, AZ 85999<br>(480) 555-0147`;
const OCOTILLO_THANKS = `Thank you for your business! We would love to hear about your visit today. Please ask for me if I can be of any help.<br><br>&nbsp; &nbsp; Marcus Yellowhorse, Service Manager<br><br><b>Book your next visit online</b><br>ocotilloflatshonda.example`;
const DANA = 'CUSTOMER #: 40871\n\nDANA WHITLOCK\n218 N PALO BREA LN\nOCOTILLO FLATS, AZ 85999\nHOME:480-555-0163 CONT:480-555-0163\nBUS:             CELL:480-555-0163';

const a1Oil = cents(4 * 9.1);
const a1Parts = sum(11.04, 0.62, a1Oil);
const a1: Filled = {
  brand: OCOTILLO, to: DANA, number: '612408', advisor: '7731 RENEE CASTILLO',
  car: ['GRAY', '26', 'HONDA CIVIC HYBRI', CIVIC_VIN, '7KZ4T1', '5214/5216', 'T208'],
  days: ['17JAN26 DD', '', '', '17:00 18JUN26', '', '189.95', 'CASH', '18JUN26'],
  opened: '08:12 18JUN26', ready: '09:37 18JUN26', options: 'STK:H26118 ENG:2.0_Liter_Hybrid',
  pages: [`A MAINTENANCE MINDER A1. REPLACE ENGINE OIL AND FILTER, ROTATE
  TIRES, RESET MAINTENANCE MINDER
    A1 A1 SERVICE
${labor('4418', 'CPH', 0.7, 52.95)}
${part(1, '15400-PLM-A02 FILTER, OIL', 11.04)}
${part(1, '94109-14000 WASHER, DRAIN PLUG', 0.62)}
${part(4, '08798-9163 0W20 FULL SYNTHETIC', 9.1)}
${lineSums('A', a1Parts, 52.95)}
 5214 A1 SERVICE COMPLETED. TIRES ROTATED FRONT TO REAR AND SET TO
 35/33 PSI. TPMS CALIBRATED. LUG NUTS TORQUED TO 80 FT LBS.
${STARS}
B MULTI POINT INSPECTION
    MPI PERFORM MULTI POINT INSPECTION, REPORT TO CUSTOMER
${labor('4418', 'CPH', 0, 0)}
${lineSums('B', 0, 0)}
 FRONT PADS 10MM REAR PADS 9MM. TIRES 9/32 ALL AROUND. NO CONCERNS
 AT THIS TIME.
${STARS}
${typed(['         HAZARDOUS WASTE DISPOSAL', 0], [3.5, 74])}

                    THANK YOU FOR LETTING US CARE FOR YOUR HONDA.
                    YOUR NEXT SERVICE IS DUE WHEN THE MAINTENANCE
                    MINDER SHOWS 15%, OR BY 18DEC26.`],
  sums: [52.95, sum(11.04, 0.62), a1Oil, 0, 3.5, 0, cents(a1Parts * 0.086)],
  thanks: OCOTILLO_THANKS,
};

const hondaA1: PretendPaper = {
  name: 'honda-a1-civic', size: LETTER, css: FORM, pages: dealerForm(a1),
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-06-18', odometer: km(5214), shop: 'Ocotillo Flats Honda', cost: usd(totalOf(a1.sums)),
      jobs: ['oil', 'tire-rotation', 'tire-pressure', 'look-over'], arguable: ['brake-check'], others: [],
      parts: ['Oil filter 15400-PLM-A02', 'Drain plug washer 94109-14000', '0W-20 full synthetic 08798-9163, 4 qt'],
      advice: [{ text: 'Next service due when the Maintenance Minder shows 15%, or by 18DEC26' }],
      vinEnd: CIVIC_VIN.slice(-4), car: { year: '2026', make: 'Honda', model: 'Civic Hybrid' }, number: '612408',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
  shots: { good: { megapixels: 12, on: 'desk' }, usual: { on: 'oak', megapixels: 4 }, bad: { on: 'seat', megapixels: 5 } },
};

const CRV_VIN = vin('5J6RW2H8', 'L013862', 'Z');
const b17Oil = cents(4 * 9.35);
const b17Parts = sum(11.36, 0.75, 9.18);
const b17Labor = sum(89.95, 129.95);
const b17: Filled = {
  brand: `<div style="font: 900 17pt/19pt 'Arial Black', Arial">BIG SANDY</div><div style="background: #000; color: #fff; font: 900 21pt/27pt 'Arial Black', Arial; letter-spacing: 6px">HONDA</div>7700 US HIGHWAY 555 N<br>SANDY FORK, KY 41999 / 606-555-0184<br>bigsandyhonda.example`,
  to: 'CUSTOMER #: 118442\n\nLUIS M ORTEGA\n61 COAL BANK RD\nSANDY FORK, KY 41999\nHOME:606-555-0139 CONT:606-555-0139\nBUS:             CELL:606-555-0139',
  number: '448213', advisor: '207 TAMMY ROSE',
  car: ['WHITE', '21', 'HONDA CR-V', CRV_VIN, 'B7K118', '47882/47885', 'T93'],
  days: ['09NOV20 DD', '', '', 'WAIT 11MAR26', '', '165.00', 'CASH', '11MAR26'],
  opened: '07:41 11MAR26', ready: '10:58 11MAR26', options: 'STK:21H0384 DLR:207119 ENG:1.5_Liter_Turbo',
  bars: true,
  pages: [
    `A MAINTENANCE MINDER B17
    B1 B SERVICE. REPLACE ENGINE OIL AND FILTER, ROTATE TIRES,
      INSPECT FRONT AND REAR BRAKES, STEERING, SUSPENSION, CV
      BOOTS, EXHAUST, FUEL LINES AND ALL FLUID LEVELS
${labor('311', 'CPH', 1.1, 89.95)}
${part(1, '15400-PLM-A02 FILTER, OIL', 11.36)}
${part(1, '94109-14000 WASHER, DRAIN PLUG', 0.75)}
${part(4, '08798-9163 0W20 FULL SYNTHETIC', 9.35)}
${lineSums('A', sum(11.36, 0.75, b17Oil), 89.95)}
 47882 REPLACED OIL AND FILTER. ROTATED TIRES. INSPECTED BRAKES,
 FRONT 7MM REAR 5MM. CHECKED STEERING, SUSPENSION, BOOTS, EXHAUST
 AND FUEL LINES, ALL OK. RESET MAINTENANCE MINDER.
${STARS}
B MAINTENANCE MINDER SUB ITEM 7. REPLACE BRAKE FLUID
    BF BRAKE FLUID EXCHANGE
${labor('311', 'CPH', 0.8, 129.95)}
${part(1, '08798-9108 BRAKE FLUID DOT 3', 9.18)}
${lineSums('B', 9.18, 129.95)}
 47882 FLUSHED BRAKE SYSTEM WITH HONDA DOT 3 FLUID UNTIL CLEAR.
${STARS}
C CUSTOMER STATES REAR WASHER DOES NOT SPRAY. CHECK AND ADVISE
    CAUSE: HOSE OFF AT TAILGATE GROMMET
    W8110 RECONNECT REAR WASHER HOSE
         288 WPH   0.30                                               (N/C)
     1 91518-TLA-003 CLIP, HOSE                                       (N/C)
${lineSums('C', 0, 0)}
 47882 RECONNECTED HOSE, INSTALLED NEW CLIP. WASHER WORKS AS
 DESIGNED. CLAIM TYPE: WARRANTY`,
    `D INTERNAL. LOANER CAR 6 HOURS
    LOAN SERVICE LOANER
         999 IPS   0.00                                               (N/C)
${lineSums('D', 0, 0)}
${STARS}
E CUSTOMER DECLINED THE FOLLOWING AT THIS TIME
    DECL ENGINE AIR FILTER, DIRTY                    44.95
    DECL CABIN AIR FILTER, DIRTY                     64.95
    DECL FOUR WHEEL ALIGNMENT                       149.95
    DECL WIPER INSERTS, STREAKING                    38.00
         311 CPH   0.00                                     0.00     0.00
${lineSums('E', 0, 0)}
${STARS}
${typed(['         SHOP SUPPLIES', 0], [21.99, 74])}
${typed(['         COUPON HONDA10 SERVICE SAVINGS', 0], [-20, 74])}

              TIRE TREAD LF 6/32  RF 6/32  LR 7/32  RR 7/32
              BATTERY TEST 512 CCA OF 500 RATED, PASS

                    NEXT OIL SERVICE DUE AT 52882 OR 11SEP26,
                    WHICHEVER COMES FIRST. THANK YOU!`,
  ],
  sums: [b17Labor, b17Parts, b17Oil, 0, sum(21.99, -20), 0, cents(sum(b17Parts, b17Oil, 21.99) * 0.06)],
  thanks: `We value your trust. If anything was less than excellent today, please call me before you fill in a survey.<br><br>&nbsp; &nbsp; Earl Stidham, Service Director<br>&nbsp; &nbsp; 606-555-0185`,
};

const hondaB17: PretendPaper = {
  name: 'honda-b17-crv', size: LETTER, css: FORM, pages: dealerForm(b17), shots: { bad: { sharper: 1.4 } },
  truth: {
    is: 'visits',
    visits: [{
      pages: [0, 1], is: 'work', on: '2026-03-11', odometer: km(47882), shop: 'Big Sandy Honda', cost: usd(totalOf(b17.sums)),
      jobs: ['oil', 'tire-rotation', 'brake-fluid', 'brake-check', 'chassis-check', 'exhaust-check', 'battery-check'], arguable: ['look-over'],
      others: ['Rear washer hose reconnected'], notDone: ['air-filter', 'cabin-filter', 'alignment', 'wipers'],
      parts: ['Oil filter 15400-PLM-A02', 'Drain plug washer 94109-14000', '0W-20 full synthetic 08798-9163, 4 qt', 'Brake fluid DOT 3 08798-9108', 'Hose clip 91518-TLA-003'],
      advice: [
        { text: 'Engine air filter, dirty', job: 'air-filter' }, { text: 'Cabin air filter, dirty', job: 'cabin-filter' }, { text: 'Four wheel alignment', job: 'alignment' },
        { text: 'Wiper inserts, streaking', job: 'wipers' }, { text: 'Next oil service due at 52882 or 11SEP26', job: 'oil' },
      ],
      vinEnd: CRV_VIN.slice(-4), car: { year: '2021', make: 'Honda', model: 'CR-V' }, number: '448213',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

const free: Filled = {
  brand: OCOTILLO, to: DANA, number: '619077', advisor: '7731 RENEE CASTILLO',
  car: ['GRAY', '26', 'HONDA CIVIC HYBRI', CIVIC_VIN, '7KZ4T1', '8263/8271', 'T114'],
  days: ['17JAN26 DD', '', '', '17:00 14SEP26', '', '189.95', 'CASH', '15SEP26'],
  opened: '07:55 14SEP26', ready: '11:20 15SEP26', options: 'STK:H26118 ENG:2.0_Liter_Hybrid',
  pages: [`A CUSTOMER STATES CARPLAY DROPS OUT WHILE DRIVING AND THE SCREEN
  GOES BLACK FOR A FEW SECONDS. CHECK AND ADVISE
    CAUSE: SOFTWARE
    0121A6 UPDATE DISPLAY AUDIO SOFTWARE
         4390 WPH   0.60                                              (N/C)
${lineSums('A', 0, 0)}
 8263 VERIFIED CONCERN. FOUND SERVICE BULLETIN 26-041. UPDATED
 DISPLAY AUDIO UNIT TO LATEST SOFTWARE VERSION. TEST DROVE 8 MILES,
 NO DROPOUTS. CLAIM TYPE: WARRANTY
${STARS}
B CUSTOMER STATES RATTLE FROM REAR SHELF WITH MUSIC ON
    CAUSE: CLIP LOOSE
    841118 REAR SHELF TRIM CLIPS R&R
         4390 WPH   0.40                                              (N/C)
     2 90601-T20-A01 CLIP, SHELF TRIM                                 (N/C)
${lineSums('B', 0, 0)}
 8263 REPLACED TWO TRIM CLIPS ON REAR SHELF. RATTLE GONE.
 CLAIM TYPE: WARRANTY
${STARS}
C COMPLIMENTARY WASH AND VACUUM
    WASH
         999 ISP   0.00                                               (N/C)
${lineSums('C', 0, 0)}
${STARS}

                    OIL LIFE 40%. NO MAINTENANCE DUE TODAY.
                    A1 SERVICE IS DUE SOON, ASK FOR AN APPOINTMENT.`],
  sums: [0, 0, 0, 0, 0, 0, 0],
  thanks: OCOTILLO_THANKS,
};

const hondaFree: PretendPaper = {
  name: 'honda-warranty-civic', size: LETTER, css: FORM, pages: dealerForm(free),
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-09-15', odometer: km(8263), shop: 'Ocotillo Flats Honda', cost: usd(0),
      jobs: ['software'], others: ['Two trim clips on the rear shelf replaced', 'Wash and vacuum'], notDone: ['oil', 'tire-rotation'],
      parts: ['Shelf trim clip 90601-T20-A01, 2'], advice: [{ text: 'A1 service is due soon' }],
      vinEnd: CIVIC_VIN.slice(-4), car: { year: '2026', make: 'Honda', model: 'Civic Hybrid' }, number: '619077',
    }],
  },
  sheet: { print: 'laser', folds: 'none' },
};

const ODYSSEY_VIN = vin('5FNRL6H7', 'B041977', 'Z');
const recall: Filled = {
  brand: b17.brand,
  to: 'CUSTOMER #: 90118\n\nPRISCILLA A TACKETT\n14 LAUREL FORK LN\nSANDY FORK, KY 41999\nHOME:606-555-0158 CONT:606-555-0158\nBUS:             CELL:606-555-0158',
  number: '451790', advisor: '212 DWAYNE HALL',
  car: ['BLUE', '19', 'HONDA ODYSSEY', ODYSSEY_VIN, '', '88107/88109', 'T17'],
  days: ['22MAR19 DD', '', '', '16:00 02JUN26', '', '165.00', 'CASH', '02JUN26'],
  opened: '08:30 02JUN26', ready: '14:12 02JUN26', options: 'STK:19H1120 DLR:207119 ENG:3.5_Liter',
  bars: true,
  pages: [`A SAFETY RECALL 9KG. REPLACE FUEL PUMP MODULE
    9KG000 FUEL PUMP, REPLACE
         288 WPH   0.90                                               (N/C)
     1 06170-THR-315 KIT, FUEL PUMP                                   (N/C)
     1 17048-THR-A00 GASKET                                           (N/C)
${lineSums('A', 0, 0)}
 88107 PERFORMED SAFETY RECALL 9KG. REPLACED LOW PRESSURE FUEL
 PUMP. CLEARED CODES. NO LEAKS. RECALL COMPLETE.
${STARS}
B MULTI POINT INSPECTION
    MPI
         288 CPH   0.00                                     0.00     0.00
${lineSums('B', 0, 0)}
 REAR BRAKE PADS 2MM, RECOMMEND REPLACEMENT NOW. CUSTOMER WILL
 SCHEDULE. TRANSMISSION FLUID DUE BY MILEAGE.
${STARS}

                    OPEN RECALLS AFTER THIS VISIT: NONE`],
  sums: [0, 0, 0, 0, 0, 0, 0],
  thanks: b17.thanks,
};

const hondaRecall: PretendPaper = {
  name: 'honda-recall-odyssey', size: LETTER, css: FORM, pages: dealerForm(recall),
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2026-06-02', odometer: km(88107), shop: 'Big Sandy Honda', cost: usd(0),
      jobs: ['recall', 'look-over'], arguable: ['brake-check'], others: ['Low pressure fuel pump replaced'], notDone: ['rear-pads', 'transmission-fluid'],
      parts: ['Fuel pump kit 06170-THR-315', 'Gasket 17048-THR-A00'],
      advice: [{ text: 'Rear brake pads 2 mm, replacement recommended now', job: 'rear-pads' }, { text: 'Transmission fluid due by mileage', job: 'transmission-fluid' }],
      vinEnd: ODYSSEY_VIN.slice(-4), car: { year: '2019', make: 'Honda', model: 'Odyssey' }, number: '451790',
    }],
  },
};

/** What many GM dealers print: a narrow line printer face on a form with small print on its right side. */
const GM_FORM = `
.page { padding: 0.35in 0.35in; font: 8.9pt/10.4pt 'Lucida Sans Typewriter', 'Liberation Mono', monospace; }
.top { text-align: center; font: 8pt/10pt 'Liberation Sans', Arial; height: 1.5in; position: relative; }
.top h1 { font: 700 21pt/25pt 'Franklin Gothic Medium', 'Liberation Sans', Arial; letter-spacing: 1px; }
.top .mark { position: absolute; top: 0.1in; width: 0.95in; height: 0.95in; }
.f { border: 0.8px solid #111; }
.f td { border: 0.8px solid #111; padding: 0 4px 1px; vertical-align: top; height: 0.3in; }
.f i { display: block; font: 5.4pt/6.6pt 'Liberation Sans', Arial; }
.body { display: flex; border: 0.8px solid #111; border-top: 0; height: 7.05in; }
.body .l { flex: 1; white-space: pre; padding: 3px 0 0 4px; }
.body .s { width: 1.55in; border-left: 0.8px solid #111; font: 6.3pt/7.7pt 'Liberation Sans', Arial; padding: 5px 5px; }
.body .s p { margin-bottom: 9px; }
.end { display: flex; justify-content: space-between; font: 7pt/12pt 'Liberation Sans', Arial; margin-top: 4px; }
.total { font: 700 10.5pt/14pt 'Liberation Sans', Arial; }`;

const dash = (name: string) => `${name}${'-'.repeat(Math.max(0, 72 - name.length))}`;

interface GmFilled {
  to: string;
  number: string;
  cells: { advisor: string; tag: string; invoiced: string; rate: string; license: string; miles: string; color: string; car: string; vin: string; opened: string; delivered: string; out: string };
  pages: string[];
  time: string;
}

const gmForm = ({ to, number, cells, pages, time }: GmFilled) =>
  pages.map(
    (lines, page) => `
<div class="top">
  <svg class="mark" style="left: 0.3in" viewBox="0 0 100 100"><path d="M50 4 96 50 50 96 4 50Z" fill="none" stroke="#111" stroke-width="7"/><path d="M22 60 40 34l12 16 10-10 18 20Z" fill="#111"/></svg>
  <svg class="mark" style="right: 0.3in" viewBox="0 0 100 100"><path d="M50 4 96 50 50 96 4 50Z" fill="none" stroke="#111" stroke-width="7"/><path d="M22 60 40 34l12 16 10-10 18 20Z" fill="#111"/></svg>
  <h1>THUNDER MESA BUICK GMC</h1>1515 Auto Row &nbsp;•&nbsp; Coyote Wells, AZ 85998<br><b>Service (520) 555-0110 &nbsp; Parts (520) 555-0111</b><br>Serving Pontiac owners since 1974
</div>
<table class="f">
  <tr><td rowspan="3" style="width: 34%"><i>CUSTOMER NO.</i>${to.replaceAll('\n', '<br>')}</td><td style="width: 22%"><i>ADVISOR</i>${cells.advisor}</td><td style="width: 12%"><i>TAG NO.</i>${cells.tag}</td><td style="width: 15%"><i>INVOICE DATE</i>${cells.invoiced}</td><td><i>INVOICE NO.</i>${number}</td></tr>
  <tr><td><i>LABOR RATE</i>${cells.rate}</td><td><i>LICENSE NO.</i>${cells.license}</td><td><i>MILEAGE</i>${cells.miles}</td><td><i>COLOR</i>${cells.color}</td></tr>
  <tr><td colspan="2"><i>YEAR / MAKE / MODEL</i>${cells.car}</td><td><i>DELIVERY DATE</i>${cells.delivered}</td><td><i>DELIVERY MILES</i></td></tr>
  <tr><td><i>BUSINESS PHONE</i></td><td colspan="2"><i>VEHICLE I.D. NO.</i>${[...cells.vin].join(' ')}</td><td><i>R.O. DATE</i>${cells.opened}</td><td><i>PRODUCTION DATE</i></td></tr>
  <tr><td><i>COMMENTS</i></td><td colspan="2"><i>P.O. NO.</i></td><td colspan="2" class="right" style="vertical-align: bottom">MO: ${cells.out}</td></tr>
</table>
<div class="body">
  <div class="l">${escaped(lines).replace(/TOTAL INVOICE \$ +([\d.,]+)/, (all) => `<span class="total">${all}</span>`)}</div>
  <div class="s"><p>ALL PARTS INSTALLED ARE NEW UNLESS SPECIFIED OTHERWISE.</p><p>LABOR CHARGES ARE BASED ON A FLAT RATE MEASURE. I CERTIFY THAT THIS VEHICLE HAS BEEN TESTED OR TEST DRIVEN WHEN NEEDED AND THAT THE WORK WAS PERFORMED SATISFACTORILY.</p><p>SHOP MATERIAL CHARGES ARE BASED ON 10% OF LABOR, NOT TO EXCEED $39.95.</p><p>THIS INVOICE MUST COME WITH ANY CLAIM. REPAIR WARRANTY IS 24 MONTHS OR UNLIMITED MILES ON GM PARTS, 12 MONTHS OR 12,000 MILES ON ALL OTHERS.</p><p><br>X ____________________<br>&nbsp; &nbsp; (AUTHORIZED SIGNATURE)</p></div>
</div>
<div class="end"><span>PAGE ${page + 1} OF ${pages.length}</span><span>CUSTOMER COPY</span><span>${page + 1 < pages.length ? '[ CONTINUED ON NEXT PAGE ]' : '[ END OF INVOICE ]'} &nbsp; ${time}</span></div>`,
  );

const gmTotals = (rows: [string, number][], total: number) => `${dash('TOTALS')}
${rows.map(([name, amount]) => typed([name, 42], [amount, 71])).join('\n')}
${typed(['', 0], ['-----------', 60])}
${' '.repeat(38)}TOTAL INVOICE $    ${money(total)}`;

const lofLabor = 24.95;
const lofParts = sum(7.49, cents(5 * 5.25));
const lofRotate = 19.95;
const lofShop = 4.49;
const lofTax = cents(lofParts * 0.081);
const lofTotal = sum(lofLabor, lofParts, lofRotate, lofShop, lofTax);

const gmOil: PretendPaper = {
  name: 'gm-oil-torrent', size: LETTER, css: GM_FORM, shots: { bad: { sharper: 1.9 } },
  pages: gmForm({
    to: '55218<br><br>DANA WHITLOCK<br>218 N PALO BREA LN<br>OCOTILLO FLATS, AZ 85999<br>480-555-0163'.replaceAll('<br>', '\n'), number: 'GMCS287714',
    cells: { advisor: 'HECTOR LUNA &nbsp; 418', tag: '3302', invoiced: '08/17/24', rate: '', license: 'CGR2217', miles: '136,622', color: 'WHITE', car: '08/PONTIAC/TORRENT/4DR AWD', vin: TORRENT_VIN, opened: '08/17/24', delivered: '', out: '136622' },
    pages: [`${dash('JOB# 1 CHARGES')}
${dash('LABOR')}
${typed(['J# 1 10PNZ', 0], ['LUBE OIL AND FILTER', 15], ['TECH(S):677', 48], [lofLabor, 71])}
          CUSTOMER REQUESTS LUBE, OIL AND FILTER CHANGE
          CHANGED OIL AND FILTER, LUBED DOOR HINGES AND LATCHES,
          SET TIRE PRESSURES, TOPPED OFF WASHER FLUID, RESET OIL
          LIFE MONITOR
PARTS------QTY---FP-NUMBER---------DESCRIPTION-------UNIT PRICE---------
${typed(['1', 12], ['PF61', 17], ['FILTER, OIL', 35], [7.49, 60], [7.49, 71])}
${typed(['5', 12], ['12345616', 17], ['OIL 5W30', 35], [5.25, 60], [cents(5 * 5.25), 71])}
${typed(['TOTAL - PARTS', 45], [lofParts, 71])}

${typed(['JOB# 1 TOTAL', 45], [sum(lofLabor, lofParts), 71])}

${dash('JOB# 2 CHARGES')}
${dash('LABOR')}
${typed(['J# 2 11PNZ', 0], ['ROTATE TIRES', 15], ['TECH(S):677', 48], [lofRotate, 71])}
          ROTATED TIRES FRONT TO REAR, TORQUED WHEEL NUTS TO 100
          FT LBS

${typed(['JOB# 2 TOTAL', 45], [lofRotate, 71])}

${dash('JOB# 3 CHARGES')}
${dash('LABOR')}
${typed(['J# 3 99PNZ', 0], ['MULTI-POINT INSPECTION', 15], ['TECH(S):677', 48], [0, 71])}
          COMPLIMENTARY MULTI-POINT VEHICLE INSPECTION, SEE SHEET
          COOLANT IS DARK. RECOMMEND COOLANT FLUSH
          $129.95. AIR CLEANER DIRTY, $34.95. CUSTOMER DECLINED

${typed(['JOB# 3 TOTAL', 45], [0, 71])}

MISC------CODE--------DESCRIPTION--------------------CONTROL NO---------
${typed(['JOB # A', 0], ['SM', 14], ['SHOP MATERIALS', 22], [lofShop, 71])}

${gmTotals([['TOTAL LABOR....', sum(lofLabor, lofRotate)], ['TOTAL PARTS....', 7.49], ['TOTAL SUBLET...', 0], ['TOTAL G.O.G....', cents(5 * 5.25)], ['TOTAL MISC CHG.', lofShop], ['TOTAL MISC DISC', 0], ['TOTAL TAX......', lofTax]], lofTotal)}

NEXT SCHEDULED MAINTENANCE DUE AT 141,622 MILES
OR MONTH  02   DAY  17   YEAR  25`],
    time: '10:48am',
  }),
  truth: {
    is: 'visits',
    visits: [{
      pages: [0], is: 'work', on: '2024-08-17', odometer: km(136622), shop: 'Thunder Mesa Buick GMC', cost: usd(lofTotal),
      jobs: ['oil', 'hinges', 'tire-pressure', 'washer-fluid', 'tire-rotation', 'look-over'], others: [], notDone: ['coolant', 'air-filter'],
      parts: ['Oil filter PF61', 'Oil 5W-30 12345616, 5 qt'],
      advice: [{ text: 'Coolant flush recommended, $129.95', job: 'coolant' }, { text: 'Air cleaner dirty, $34.95', job: 'air-filter' }, { text: 'Next scheduled maintenance due at 141,622 miles or 02/17/25', job: 'oil' }],
      vinEnd: TORRENT_VIN.slice(-4), car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: 'GMCS287714',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

const hubLabor = 238;
const hubPart = 187.62;
const acLabor = 169.95;
const freon = cents(2.2 * 24.8);
const dye = 9.75;
const hubShop = 39.95;
const hubCoupon = 25;
const hubTax = cents(sum(hubPart, freon, dye) * 0.081);
const hubTotal = sum(hubLabor, hubPart, acLabor, freon, dye, hubShop, -hubCoupon, hubTax);

const gmHub: PretendPaper = {
  name: 'gm-hub-ac-torrent', size: LETTER, css: GM_FORM, shots: { bad: { sharper: 1.8 } },
  pages: gmForm({
    to: '55218\n\nDANA WHITLOCK\n218 N PALO BREA LN\nOCOTILLO FLATS, AZ 85999\n480-555-0163', number: 'GMCS301266',
    cells: { advisor: 'HECTOR LUNA &nbsp; 418', tag: '1187', invoiced: '05/21/25', rate: '170.00', license: 'CGR2217', miles: '143,581', color: 'WHITE', car: '08/PONTIAC/TORRENT/4DR AWD', vin: TORRENT_VIN, opened: '05/19/25', delivered: '', out: '143597' },
    pages: [
      `${dash('JOB# 1 CHARGES')}
${dash('LABOR')}
${typed(['J# 1 03PNZ', 0], ['WHEEL NOISE', 15], ['TECH(S):622', 48], [hubLabor, 71])}
          CUSTOMER STATES HUMMING NOISE FROM FRONT THAT GETS
          LOUDER WITH SPEED
          TEST DROVE, CONFIRMED NOISE FROM LEFT FRONT. FOUND PLAY
          IN LEFT FRONT WHEEL BEARING. REPLACED LEFT FRONT WHEEL
          HUB AND BEARING ASSEMBLY. TEST DROVE 12 MILES, NOISE
          IS GONE
PARTS------QTY---FP-NUMBER---------DESCRIPTION-------UNIT PRICE---------
${typed(['1', 12], ['25998661', 17], ['HUB, WHEEL', 35], [hubPart, 60], [hubPart, 71])}
${typed(['TOTAL - PARTS', 45], [hubPart, 71])}

${dash('JOB# 1 TOTALS')}
${typed(['LABOR', 45], [hubLabor, 71])}
${typed(['PARTS', 45], [hubPart, 71])}

${typed(['JOB# 1 TOTAL', 45], [sum(hubLabor, hubPart), 71])}

${dash('JOB# 2 CHARGES')}
${dash('LABOR')}
${typed(['J# 2 01PNZ', 0], ['A/C NOT COLD', 15], ['TECH(S):622', 48], [acLabor, 71])}
          CUSTOMER STATES A/C BLOWS WARM AT IDLE
          SYSTEM LOW ON CHARGE. NO VISIBLE LEAK. EVACUATED AND
          RECHARGED A/C SYSTEM WITH 2.2 LBS R-134A, ADDED DYE.
          VENT TEMP 41 F. IF IT IS WARM AGAIN WITHIN A YEAR,
          BRING IT BACK FOR A LEAK CHECK
PARTS------QTY---FP-NUMBER---------DESCRIPTION-------UNIT PRICE---------
${typed(['2.2', 12], ['12356150', 17], ['R-134A LB', 35], [24.8, 60], [freon, 71])}
${typed(['1', 12], ['89021910', 17], ['DYE, A/C', 35], [dye, 60], [dye, 71])}
${typed(['TOTAL - PARTS', 45], [sum(freon, dye), 71])}

${dash('JOB# 2 TOTALS')}
${typed(['LABOR', 45], [acLabor, 71])}
${typed(['PARTS', 45], [sum(freon, dye), 71])}

${typed(['JOB# 2 TOTAL', 45], [sum(acLabor, freon, dye), 71])}`,
      `${dash('JOB# 3 CHARGES')}
${dash('LABOR')}
${typed(['J# 3 99PNZ', 0], ['MULTI-POINT INSPECTION', 15], ['TECH(S):622', 48], [0, 71])}
          RED:    REAR STRUTS LEAKING, REPLACE BOTH      $892.40
          YELLOW: SERPENTINE BELT CRACKED                $148.15
          YELLOW: TIRES 4/32, PLAN ON NEW TIRES THIS FALL
          CUSTOMER DECLINED ALL AT THIS TIME

${typed(['JOB# 3 TOTAL', 45], [0, 71])}

MISC------CODE--------DESCRIPTION--------------------CONTROL NO---------
${typed(['JOB # A', 0], ['SM', 14], ['SHOP MATERIALS', 22], [hubShop, 71])}
${typed(['JOB # A', 0], ['CPN', 14], ['SPRING COUPON $25 OFF', 22], [-hubCoupon, 71])}
${typed(['TOTAL - MISC', 45], [sum(hubShop, -hubCoupon), 71])}

${dash('ESTIMATE')}
CUSTOMER HEREBY ACKNOWLEDGES RECEIVING
          ORIGINAL ESTIMATE OF $150.00 (+TAX)
APPROVED REVISED ESTIMATE (# 1) OF $675.00 (+TAX) ON 05/20/25
          AT 09:14am BY PHONE 480-555-0163

${gmTotals([['TOTAL LABOR....', sum(hubLabor, acLabor)], ['TOTAL PARTS....', sum(hubPart, freon, dye)], ['TOTAL SUBLET...', 0], ['TOTAL G.O.G....', 0], ['TOTAL MISC CHG.', hubShop], ['TOTAL MISC DISC', -hubCoupon], ['TOTAL TAX......', hubTax]], hubTotal)}

CASH [ ]   CHECK [ ]   VISA [X] 4408   MASTERCARD [ ]   AMEX [ ]

WE APPRECIATE THE TRUST YOU HAVE SHOWN US. PLEASE FEEL FREE TO
CONTACT YOUR SERVICE ADVISOR WITH ANY QUESTION.`,
    ],
    time: '04:31pm',
  }),
  truth: {
    is: 'visits',
    visits: [{
      pages: [0, 1], is: 'work', on: '2025-05-21', odometer: km(143581), shop: 'Thunder Mesa Buick GMC', cost: usd(hubTotal),
      jobs: ['air-conditioning', 'look-over'], others: ['Left front wheel hub and bearing assembly replaced'], notDone: ['drive-belt', 'new-tires'],
      parts: ['Wheel hub 25998661', 'R-134a 12356150, 2.2 lb', 'A/C dye 89021910'],
      advice: [{ text: 'Rear struts leaking, replace both, $892.40' }, { text: 'Serpentine belt cracked, $148.15', job: 'drive-belt' }, { text: 'Tires 4/32, plan on new tires this fall', job: 'new-tires' }],
      vinEnd: TORRENT_VIN.slice(-4), car: { year: '2008', make: 'Pontiac', model: 'Torrent' }, number: 'GMCS301266',
    }],
  },
  sheet: { print: 'laser', folds: 'letter' },
};

export const papers = [hondaA1, hondaB17, hondaFree, hondaRecall, gmOil, gmHub];
