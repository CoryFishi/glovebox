import type { CarRecord } from './records.ts';

/** How a car is drawn. The cars are typical ones of their kind, not copies of real models. */

export const BODIES = ['suv', 'sedan', 'hatchback', 'pickup', 'minivan'] as const;
export type Body = (typeof BODIES)[number];

/** `four` is four cylinders in a row, `six` a V6, `eight` a V8, `hybrid` a four with motor and battery. */
export type Engine = 'four' | 'six' | 'eight' | 'hybrid';

export interface Looks {
  body: Body;
  engine: Engine;
  /** As '#rrggbb'. */
  paint: string;
  /** Runs on electricity alone. It is drawn as a hybrid, or as whatever comes closest to one. */
  electric?: true;
}

/** What decides which parts it has. */
export type Kind = Pick<Looks, 'body' | 'engine' | 'electric'>;

/** What moves it. */
export type Drive = Engine | 'electric';
export const driveOf = ({ engine, electric }: Pick<Looks, 'engine' | 'electric'>): Drive => (electric ? 'electric' : engine);
export const WITH_ENGINE: readonly Drive[] = ['four', 'six', 'eight', 'hybrid'];

/**
 * An advice as it goes for this car. What it says about hybrids is for hybrids and electric cars only. That always
 * stands in sentences of its own, so that the rest makes sense without it.
 */
export const adviceFor = (text: string, car: Pick<Looks, 'engine' | 'electric'>): string =>
  ['hybrid', 'electric'].includes(driveOf(car)) ? text : text.split(/(?<=\.) /).filter((sentence) => !/\bhybrids?\b/i.test(sentence)).join(' ');

/** Only these are drawn, the most common one first. */
export const ENGINES: Record<Body, readonly Engine[]> = {
  suv: ['four', 'six', 'hybrid'],
  sedan: ['four', 'six', 'hybrid'],
  hatchback: ['four', 'hybrid'],
  pickup: ['eight', 'six'],
  minivan: ['six', 'hybrid'],
};

export const PAINTS: readonly { name: string; color: string }[] = [
  { name: 'Silver', color: '#b4b8bb' },
  { name: 'White', color: '#e9e9e4' },
  { name: 'Black', color: '#17191b' },
  { name: 'Gray', color: '#5b6065' },
  { name: 'Red', color: '#8d1b1f' },
  { name: 'Blue', color: '#1f3f66' },
  { name: 'Green', color: '#2f4a3c' },
  { name: 'Sand', color: '#a08d6c' },
];

/**
 * What most cars of a model have, for the US market since about 1995. To
 * correct one, move it to another line. Years are for models that changed:
 * 'Sienna 2021-' only counts if the name has such a year in it.
 *
 * Coupes, convertibles and roadsters are drawn as sedans, wagons as
 * hatchbacks and a V8 outside a pickup as a V6.
 */
const MODELS: [Body, Drive, string][] = [
  [
    'suv', 'four',
    `Ascent, Bronco Sport, Captiva, Compass, Corsair, Countryman, CR-V, Crosstrek, CX-3, CX-30, CX-5, CX-50, CX-7, CX-9 2016-,
    C-HR, Corolla Cross, E-Pace, Eclipse Cross, EcoSport, Element, Encore, Endeavor 2012-, Envision, Envista, Equinox, Escape, Evoque,
    Explorer 2020-, F-Pace, Forester, GLA, GLB, GLC, Grand Vitara, Highlander 2023-, HR-V, Journey, Kicks, Kona, Mariner, MKC, NX, Outback,
    Outlander, Patriot, Q3, Q5, RAV4, RDX, Renegade, Rogue, Santa Fe, Seltos, Sorento, Sportage, Stelvio, Taos, Terrain, Tiguan,
    Tracker, Trailblazer 2020-, Trax, Tribute, Tucson, Venue, Venza, Vue, X1, X2, X3 2012-, XC40, XC60, XC70, XC90, XT4`,
  ],
  [
    'suv', 'six',
    `4Runner, Acadia, Armada, Ascender, Aspen, Atlas, Aviator, Axiom, Aztek, Blazer, Bravada, Bronco, Cayenne, Cherokee, Commander,
    Crosstour, CX-9, CX-90, Defender, Discovery, Durango, Edge, Enclave, Endeavor, Envoy, Equinox 1995-2009, Escalade, Excursion, Expedition,
    Explorer, EX35, FJ Cruiser, Flex, Freestyle, FX35, GLE, GLK, GLS, Grand Cherokee, GV80, GX, H2, H3, Highlander, Jimmy, JX35,
    Land Cruiser, Liberty, LX, Macan, MDX, MKT, MKX, ML, Montero, Mountaineer, Murano, Nautilus, Navigator, Nitro, Outlook,
    Pacifica 1995-2008, Palisade, Passport, Pathfinder, Pilot, QX, Range Rover, Rendezvous, Rodeo, RX, Sequoia, Sorento 1995-2010, SRX, Suburban,
    Tahoe, Telluride, Torrent, Touareg, Trailblazer, Traverse, Tribeca, Trooper, Veracruz, Wrangler, X3, X5, X6, X7, Xterra, XT5, XT6, Yukon, ZDX`,
  ],
  ['suv', 'hybrid', 'Crown Signia, Land Cruiser 2024-, Niro, RAV4 2026-, UX, Venza 2021-'],
  [
    'suv', 'electric',
    `Ariya, bZ, bZ4X, C-HR 2026-, C40, e-tron, EC40, EQB, Escalade IQ, EV3, EV5, EV6, EV9, EX30, EX40, EX90, Gravity, GV60, I-Pace, ID.4, Ioniq 5, Ioniq 9, iX, iX3,
    Lyriq, Mach-E, Model X, Model Y, Mustang Mach-E, Nexo, Optiq, Polestar 3, Polestar 4, Prologue, R1S, Recon, RZ, Solterra, Trailseeker, Uncharted, VF 8, VF 9, Vistiq,
    Wagoneer S, XC40 Recharge, ZDX 2024-`,
  ],
  [
    'sedan', 'four',
    `626, 86, A3, A4, A5, Accent, Accord, Altima, Arteon, ATS, Aura, Avenger, Aveo, BRZ, C-Class, C230, C250, C300 2015-, Camry, Cavalier, CC, Cirrus,
    Civic, CLA, Cobalt, Contour, Corolla, Cruze, CT4, CT5, Dart, Echo, Eclipse, Elantra, Escort, Focus, Forenza, Forte, FR-S, Fusion, G5, Galant,
    ILX, Impreza, Ion, Jetta, K4, K5, Kizashi, Lancer, Legacy, Malibu, Mazda3, Mazda6, Miata, Milan, Mirage G4, MX-5, Neon, Optima, Passat, Prelude,
    Prizm, Protege, Regal 2011-, Rio, S40, S60, S90, Sebring, Sentra, Sky, Solstice, Sonata, Sonic, Spectra, Stratus, Sunfire, Tercel, TLX, TSX,
    TT, Verano, Versa, WRX, 200, 240SX, 320i, 9-3, 9-5`,
  ],
  [
    'sedan', 'six',
    `300, 300C, 300M, 350Z, 370Z, 911, A6, A7, A8, Alero, Amanti, Avalon, Azera, Bonneville, Boxster, Cadenza, Camaro, Catera,
    Cayman, Century, Challenger, Charger, Concorde, Corvette, Crossfire, Crown Victoria, CTS, Cutlass, Diamante, E-Class, Firebird, Five Hundred,
    G35, G37, G6, G8, G70, G80, G90, Genesis, Grand Am, Grand Marquis, Grand Prix, GTO, I30, I35, Impala, Intrepid, Intrigue, LaCrosse,
    LeSabre, Lucerne, Lumina, Marauder, Maxima, Monte Carlo, Mustang, Park Avenue, Q50, Q60, Q70, Regal,
    RL, RLX, S-Class, S80, Sable, SHO, SLK, Solara, Stinger, Supra, Taurus, Thunderbird, TL, Trans Am, Viper, Z3, Z4`,
  ],
  ['sedan', 'hybrid', 'Camry 2025-, Clarity, Crown, i8, Insight, Polestar 1'],
  ['sedan', 'electric', 'A6 e-tron, Celestiq, Charger Daytona 2024-, e-tron GT, EQE, EQS, EV4, i4, i5, i7, Ioniq 6, Mirai, Model 3, Model S, Taycan'],
  [
    'hatchback', 'four',
    `Aerio, Astra, Beetle, C30, Caliber, Celica, Clubman, Corolla iM, Cube, Elantra GT, Esteem, Fiesta, Fit, Golf, GTI, HHR, Integra, Juke, Matrix,
    Mazda2, Metro, Mirage, PT Cruiser, Rabbit, RSX, Soul, Spark, SX4, V50, V60, V70, Veloster, Versa Note, Vibe, xA, xB, xD, Yaris`,
  ],
  ['hatchback', 'hybrid', 'A3 e-tron, C-Max, CT 200h, Insight 1995-2014, Ioniq, Prius, Volt'],
  ['hatchback', 'electric', '500e, Bolt, Cooper SE, e-Golf, i-MiEV, i3, Leaf'],
  [
    'pickup', 'eight',
    `Avalanche, C10, C1500, Escalade EXT, F-150, F-250, F-350, F-450, F-Series, K1500, Lightning 1993-2004, Mark LT, Ram, Sierra, Silverado, SSR, Super Duty, Titan, Tundra`,
  ],
  [
    'pickup', 'six',
    `B2300, B2500, B3000, B4000, Baja, Canyon, Colorado, Dakota, Explorer Sport Trac, Frontier, Gladiator, Hombre, Maverick, Raider, Ranger, Ridgeline,
    S-10, Santa Cruz, Sonoma, Sport Trac, Tacoma, Tundra 2022-`,
  ],
  ['pickup', 'electric', 'Cybertruck, Lightning, R1T'],
  [
    'minivan', 'six',
    `Aerostar, Astro, Caravan, Carnival, E-150, E-250, E-350, Econoline, Entourage, Express, Freestar, Grand Caravan, Mazda5, Metris, Montana, MPV,
    NV200, Odyssey, Pacifica, Previa, ProMaster, Quest, Relay, Routan, Safari, Savana, Sedona, Sienna, Silhouette, Sprinter, Terraza,
    Town & Country, Town and Country, Transit, Uplander, Venture, Villager, Voyager, Windstar`,
  ],
  ['minivan', 'hybrid', 'Sienna 2021-'],
  ['minivan', 'electric', 'E-Transit, eSprinter, ID. Buzz'],
];

/** Only for names without a model from above, such as 'My Jeep': what the make sells most of. */
const MAKES: [Body, Drive, string][] = [
  ['suv', 'four', 'Subaru'],
  ['suv', 'six', 'Hummer, Jeep, Land Rover'],
  ['suv', 'electric', 'Rivian'],
  ['sedan', 'four', 'Saturn'],
  ['sedan', 'six', 'BMW, Buick, Cadillac, Chrysler, Infiniti, Jaguar, Lexus, Lincoln, Mercedes, Oldsmobile, Porsche'],
  ['sedan', 'electric', 'Lucid, Polestar, Tesla'],
  ['hatchback', 'four', 'Fiat, Mini, Scion, Smart'],
  ['pickup', 'eight', 'GMC'],
];

/** Words that say more than the model. The first one that fits counts. */
const BODY_WORDS: [Body, string[]][] = [
  ['pickup', ['truck', 'pickup']],
  ['minivan', ['minivan', 'van']],
  ['hatchback', ['wagon', 'sportwagen', 'hatchback', 'hatch']],
  ['sedan', ['sedan', 'coupe', 'convertible', 'cabrio', 'roadster', 'spyder']],
  ['suv', ['suv', 'crossover']],
];
const DRIVE_WORDS: [Drive, RegExp][] = [
  // Lexus writes it as the letter after the number: RX 450h.
  ['hybrid', /\b(hybrid|phev|hev|prime|energi|4xe|rex|[a-z]{0,2}\d{3}h)\b/],
  // 'Electric blue' is a paint.
  ['electric', /\b(ev\d?|bev|electrified|electric(?! (blue|green|lime|red|violet|purple|orange|yellow)))\b/],
  ['eight', /\b(v8|hemi)\b/],
  ['six', /\b(v6|i6|vr6)\b/],
  ['four', /\b(i4|4cyl)\b/],
];

/** What to draw if a body doesn't come with an engine. */
const NEAREST: Record<Engine, Engine[]> = {
  four: ['four', 'six'],
  six: ['six', 'four'],
  eight: ['eight', 'six', 'four'],
  hybrid: ['hybrid', 'six'],
};

const wordsOf = (text: string): string[] =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

interface Model {
  body: Body;
  drive: Drive;
  /** Without spaces and dashes, because owners write F-150, F150 and F 150. */
  key: string;
  years: [first: number, last: number] | null;
}

const read = (table: [Body, Drive, string][]): Model[] =>
  table.flatMap(([body, drive, names]) =>
    names.split(',').map((entry) => {
      const [, name = '', first, last] = /^\s*(.*?)(?:\s(\d{4})-(\d{4})?)?\s*$/s.exec(entry) ?? [];
      return { body, drive, key: wordsOf(name).join(''), years: first ? [Number(first), Number(last ?? 9999)] : null };
    }),
  );
const models = read(MODELS);
const makes = read(MAKES);

/** The longest name of the list in the text, so a Grand Cherokee isn't taken for a Cherokee. */
function longestIn(words: string[], list: Model[]): Model | null {
  const year = words.map(Number).find((number) => number >= 1950 && number < 2100);
  const written = new Set<string>();
  for (let from = 0; from < words.length; from++) {
    for (let to = from + 1; to <= Math.min(words.length, from + 4); to++) written.add(words.slice(from, to).join(''));
    // RX350 is an RX.
    const letters = /^([a-z]{2,})\d{3}[a-z]?$/.exec(words[from] ?? '')?.[1];
    if (letters) written.add(letters);
  }
  let best: Model | null = null;
  for (const model of list) {
    if (!written.has(model.key)) continue;
    if (model.years && (year === undefined || year < model.years[0] || year > model.years[1])) continue;
    const better = !best || model.key.length > best.key.length || (model.key.length === best.key.length && model.years);
    if (better) best = model;
  }
  return best;
}

/** What the car most likely looks like, from its name alone. */
export function guessLooks(name: string): Looks {
  const words = wordsOf(name);
  const model = longestIn(words, models) ?? longestIn(words, makes);
  const body = BODY_WORDS.find(([, wanted]) => wanted.some((word) => words.includes(word)))?.[0] ?? model?.body ?? 'sedan';
  const said = DRIVE_WORDS.find(([, wanted]) => wanted.test(words.join(' ')))?.[0];
  // The i4 of BMW has no four cylinders.
  const drive = model?.drive === 'electric' && said !== 'hybrid' ? 'electric' : (said ?? model?.drive ?? ENGINES[body][0]!);
  return { body, engine: drawnWith(body, drive), paint: paintFor(words), ...(drive === 'electric' && { electric: true }) };
}

export function drawnWith(body: Body, drive: Drive): Engine {
  return NEAREST[drive === 'electric' ? 'hybrid' : drive].find((candidate) => ENGINES[body].includes(candidate)) ?? ENGINES[body][0]!;
}

/** The color in the name, or else one that stays the same for this name. */
function paintFor(words: string[]): string {
  const said = PAINTS.find(({ name }) => words.includes(name.toLowerCase()) || (name === 'Gray' && words.includes('grey')));
  let hash = 0;
  // The prime number spreads names that look alike over all paints.
  for (const letter of words.join(' ')) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return (said ?? PAINTS[hash % PAINTS.length]!).color;
}

/** What the owner chose, or else a guess. Always one that can be drawn. */
export function looksOf(car: Pick<CarRecord, 'name' | 'looks'>): Looks {
  const guess = guessLooks(car.name);
  if (!car.looks) return guess;
  const body = BODIES.find((known) => known === car.looks?.body) ?? guess.body;
  const chosen = ENGINES[body].find((known) => known === car.looks?.engine);
  const paint = /^#[0-9a-f]{6}$/i.test(car.looks.paint) ? car.looks.paint : guess.paint;
  const closest = drawnWith(body, 'electric');
  // Cars from older versions were saved without it.
  const electric = car.looks.electric ?? (guess.electric === true && (chosen ?? closest) === closest);
  return electric ? { body, engine: closest, paint, electric } : { body, engine: chosen ?? drawnWith(body, guess.engine), paint };
}
