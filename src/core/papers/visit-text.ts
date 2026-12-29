/** Makes what shops print in capitals pleasant to read. */

/** These stay as they are, in any text. */
const SHORT = new Set(
  `A/C ABS AC AGM API ASE ATF AWD BMW CCA CV CVT DCT DOHC DOT DTC ECM ECU EGR EV EVAP FR FWD GM GMC HD HEPA HID HP HVAC II III IV LED LF LH LLC LLP LR LT MAF NAPA NGK NTB O2 OBD OE OEM PCM PCV PDI PSI PTU R&R RF RH RL RO RPM RR RV RWD
  SRS SUV TCM TPMS TSB USA USB UV V6 V8 VIN VTEC VTM VW WD WD-40 XL AAA BG BFG KYB MGP TRQ`.split(/\s+/),
);
const NAMES = new Map(
  `Acura Audi Bentley Buick Cadillac Chevrolet Chevy Chrysler Dodge Fiat Ford Genesis Honda Hyundai Infiniti Isuzu Jaguar Jeep Kia Lexus Lincoln Mazda Mercedes Mercury Mini Mitsubishi Nissan Oldsmobile Pontiac Porsche
  Saturn Scion Subaru Suzuki Tesla Toyota Volkswagen Volvo ACDelco Akebono Autolite BFGoodrich Bilstein Bosch Brembo Bridgestone Castrol Champion Continental Cooper Dayco Denso Dexcool Dexron DieHard Dunlop Duracell Duralast
  Duralife Energizer Everstart Exide Falken Firestone Fram Gates Geolandar Goodyear Hankook Havoline Interstate Kendall Kumho Lucas Mercon Michelin Mobil Monroe Moog Motorcraft Nokian Optima Pennzoil Pirelli Prestone Purolator
  Quaker QuickStop Raybestos Shell Supertech SuperTech Toyo Valvoline Wagner Wix Yokohama Zerex Freon Phillips Torx January February March April June July August September October November December Monday Tuesday Wednesday
  Thursday Friday Saturday Sunday`.split(/\s+/).map((name) => [name.toLowerCase(), name]),
);
const SMALL = /^(?:a|an|and|at|by|de|for|in|of|on|or|the|to|with|y)$/;

const isLoud = (text: string): boolean => {
  const letters = text.replace(/[^A-Za-z]/g, '');
  return letters.length > 2 && letters.replace(/[^A-Z]/g, '').length > letters.length * 0.75;
};

/** '10MM' and '5QT', but '5W30' and 'H6' are names. */
const measured = (word: string): string => word.replace(/^(\d+(?:[.,/]\d+)?)(MM|CM|IN|FT|LBS?|QTS?|GAL|OZ|MI|PSI|MO|YR)$/i, (_, much: string, unit: string) => `${much} ${/psi/i.test(unit) ? 'PSI' : unit.toLowerCase()}`);

const wordsOf = (text: string, change: (word: string, index: number) => string): string => {
  let index = -1;
  return text.replace(/[^\s,;:()"“”]+/g, (word) => change(word, (index += 1)));
};

const calm = (word: string): string => {
  const bare = word.replace(/[.!?*]+$/, '');
  const end = word.slice(bare.length);
  if (SHORT.has(bare.toUpperCase())) return word;
  if (/\d/.test(bare)) return measured(bare) + end;
  return (NAMES.get(bare.toLowerCase()) ?? bare.toLowerCase()) + end;
};

/** The code of a fault begins with a letter and a zero: 'Po171' is one that was read wrong. */
const coded = (text: string): string => text.replace(/\b([PBCU])[Oo](\d{3})\b/g, (_, letter: string, number: string) => `${letter}0${number}`);

const upper = (text: string): string => text.replace(/^[^A-Za-z\d]*[a-z]/, (start) => start.toUpperCase());

/** 'REPLACED LEFT FRONT WHEEL HUB' becomes 'Replaced left front wheel hub'. What isn't in capitals stays as it is. */
export function sentenceOf(text: string): string {
  const clean = coded(text.replace(/\s+/g, ' ').trim().replaceAll("'", '’'));
  return upper(isLoud(clean) ? wordsOf(clean, calm).replace(/([.!?] +)([a-z])/g, (_, stop: string, letter: string) => stop + letter.toUpperCase()) : clean);
}

/** 'BIG BUCK OIL & LUBE' becomes 'Big Buck Oil & Lube', and 'Ocotillo Flats HONDA' has its make in larger letters only on paper. */
export function nameOf(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim().replaceAll("'", '’');
  if (!isLoud(clean)) return clean.replace(/(?<![\w-])[A-Z]{3,}(?![\w-])/g, (word) => NAMES.get(word.toLowerCase()) ?? word);
  return wordsOf(clean, (word, index) => {
    const small = word.toLowerCase();
    if (/^\d+(?:st|nd|rd|th)$/.test(small)) return small;
    if (/\d/.test(word)) return word.replace(/(?<=\d-)[A-Z]{4,}$/, nameOf);
    if (SHORT.has(word) || (!/[aeiouy]/.test(small) && small.length < 4)) return word;
    if (index > 0 && SMALL.test(small)) return small;
    return NAMES.get(small) ?? small.replace(/(^|[-/.])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
  });
}

/** 'DISK, FR. BRAKE', 'SHOCK ABSORBER UNIT, L. RR.' and 'STRUT ASSY-FR,RH' are names from a catalog. */
const CATALOG = /^(?!(?:tires?|wheels?)\b)[a-z/&. ]{3,}[,-].*\b(?:FR|RR)\b/i;
const AXLE = /\b([RL])\.? ?(?=(?:FR|RR)\b)|\b(FR|RR)\b\.?(?: ([RL])\b(?!\/)\.?)?/gi;
/** Brakes are done on both sides, and two shocks don't fit into one corner. */
const BOTH_SIDES = /\b()(FR|RR)\b\.?(?= (?:(?:disc|disk|drum|wheel|brake|brk|shock|strut|axle|suspension|coil|leaf) )*(?:brakes?|brk|pads?|shoes?|rotors|discs|disks|drums|shocks|struts|absorbers|tires|wheels|calipers|springs|hoses|bearings|hubs|axles|links|sensors|bushings|mounts)\b)/gi;

/** 'FR' and 'RR' are only the front and the rear there, and next to each other. Beside 'LF' or 'LR' they are corners. */
export function axlesOut(name: string): string {
  if (/\b(?:LF|RF|LR|FL|RL)\b/.test(name)) return name;
  const isPair = /\b(?:FR|FRT|FRONT)\b.*\bRR\b|\bRR\b.*\b(?:FR|FRT|FRONT)\b/i.test(name);
  // As loud as the rest, so that `sentenceOf` still sees that all of it is in capitals.
  const said = (words: string) => (isLoud(name) ? words.toUpperCase() : words);
  return name.replace(isPair || CATALOG.test(name) ? AXLE : BOTH_SIDES, (_, before: string | undefined, axle: string | undefined, behind: string | undefined) => {
    const side = `${before || behind}`.toUpperCase() === 'R' ? 'right' : 'left';
    return said(axle ? `${axle.toUpperCase() === 'FR' ? 'front' : 'rear'}${typeof behind === 'string' ? ` ${side}` : ''}` : `${side} `);
  });
}

const SIDES: Readonly<Record<string, string>> = { LF: 'left front', RF: 'right front', LR: 'left rear', RR: 'right rear', FL: 'front left', FR: 'front right', RL: 'rear left', LH: 'left', RH: 'right', FRT: 'front' };

/** 'LF wheel bearing' becomes 'left front wheel bearing'. */
export function sidesOut(text: string): string {
  return axlesOut(text).replace(/\b(?:LF|RF|LR|RR|FL|FR|RL|LH|RH|FRT)\b/g, (side) => (isLoud(text) ? SIDES[side]!.toUpperCase() : SIDES[side]!));
}
