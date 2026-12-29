import { mentionsIn, namesPart } from './job-words.ts';
import type { Visit } from './paper.ts';
import { ANY_DAY } from './visit-day.ts';
import { above, before, linesOf, piecesAt, says, saysLast, saysOnly, type Line, type Place } from './visit-lines.ts';
import { nameOf } from './visit-text.ts';
import { speller } from './visit-words.ts';

/** Which car a paper is about, as far as it says so. Its VIN is in `visit-vin.ts`. */

/** The most common cars in North America, to know a name again that was misread or cut off. */
const MODELS: Readonly<Record<string, string>> = {
  Acura: 'ILX,Integra,MDX,RDX,RLX,RSX,TL,TLX,TSX,ZDX', Audi: 'A3,A4,A5,A6,Q3,Q5,Q7,e-tron', BMW: '328i,330i,528i,530i,X1,X3,X5', Buick: 'Century,Enclave,Encore,Envision,LaCrosse,LeSabre,Lucerne,Regal,Rendezvous,Verano',
  Cadillac: 'ATS,CTS,DeVille,DTS,Escalade,SRX,XT4,XT5,XT6,XTS', Chevrolet: 'Avalanche,Aveo,Blazer,Bolt,Camaro,Cobalt,Colorado,Corvette,Cruze,Equinox,Express,HHR,Impala,Malibu,Monte Carlo,Silverado,Silverado 1500,Silverado 2500,Silverado 3500,Sonic,Spark,Suburban,Tahoe,Trailblazer,Traverse,Trax,Uplander,Volt',
  Chrysler: '200,300,Pacifica,PT Cruiser,Sebring,Town & Country,Voyager', Dodge: 'Avenger,Caliber,Caravan,Grand Caravan,Challenger,Charger,Dakota,Dart,Durango,Hornet,Journey,Magnum,Neon,Nitro,Ram,Ram 1500,Ram 2500,Ram 3500,Stratus', Fiat: '500',
  Ford: 'Bronco,C-Max,Crown Victoria,E-150,E-250,Edge,Escape,EcoSport,Expedition,Explorer,F-150,F-250,F-350,Fiesta,Five Hundred,Flex,Focus,Freestyle,Fusion,Maverick,Mustang,Ranger,Taurus,Transit,Transit Connect', Genesis: 'G70,G80,GV70,GV80', Hummer: 'H2,H3', Isuzu: 'Ascender,Rodeo,Trooper', Jaguar: 'F-Pace,XE,XF,XJ',
  GMC: 'Acadia,Canyon,Envoy,Jimmy,Savana,Sierra,Sierra 1500,Sierra 2500,Sierra 3500,Terrain,Yukon,Yukon XL', Honda: 'Accord,Civic,Civic Hybrid,Clarity,CR-V,CR-Z,Element,Fit,HR-V,Insight,Odyssey,Passport,Pilot,Prologue,Ridgeline,S2000',
  Hyundai: 'Accent,Azera,Elantra,Ioniq,Kona,Palisade,Santa Fe,Sonata,Tucson,Veloster,Venue', Infiniti: 'FX35,G35,G37,Q50,QX50,QX60,QX80', Jeep: 'Cherokee,Grand Cherokee,Commander,Compass,Gladiator,Liberty,Patriot,Renegade,Wrangler',
  Kia: 'Carnival,Forte,K5,Niro,Optima,Rio,Sedona,Seltos,Sorento,Soul,Spectra,Sportage,Stinger,Telluride', 'Land Rover': 'Defender,Discovery,Discovery Sport,Range Rover,Range Rover Sport', Lexus: 'CT200h,ES350,GX460,GX470,IS250,NX200t,RX330,RX350,RX400h', Lincoln: 'Aviator,Corsair,MKC,MKX,MKZ,Nautilus,Navigator,Town Car',
  Mazda: 'CX-3,CX-30,CX-5,CX-50,CX-7,CX-9,CX-90,Mazda3,Mazda5,Mazda6,Miata,Tribute', 'Mercedes-Benz': 'C300,E350,GLC300,GLE350,ML350,Sprinter', Mercury: 'Grand Marquis,Mariner,Milan,Mountaineer,Sable', Mini: 'Cooper,Countryman',
  Mitsubishi: 'Eclipse,Eclipse Cross,Galant,Lancer,Mirage,Outlander,Outlander Sport', Nissan: '350Z,Altima,Armada,Cube,Frontier,Juke,Kicks,Leaf,Maxima,Murano,Pathfinder,Quest,Rogue,Sentra,Titan,Versa,Xterra',
  Oldsmobile: 'Alero,Bravada,Intrigue', Plymouth: 'Breeze,Grand Voyager', Pontiac: 'Aztek,Bonneville,G5,G6,G8,Grand Am,Grand Prix,Montana,Solstice,Sunfire,Torrent,Vibe', Porsche: '911,Boxster,Cayenne,Macan', Ram: '1500,2500,3500,ProMaster',
  Rivian: 'R1S,R1T', Saab: '9-3,9-5', Saturn: 'Aura,Ion,Outlook,Relay,Sky,Vue', Scion: 'FR-S,tC,xA,xB,xD', Subaru: 'Ascent,Baja,BRZ,Crosstrek,Forester,Impreza,Legacy,Outback,Solterra,Tribeca,WRX', Suzuki: 'Forenza,Grand Vitara,SX4',
  Tesla: 'Model 3,Model S,Model X,Model Y', Toyota: '4Runner,Avalon,Camry,Celica,Corolla,Corolla Cross,Echo,FJ Cruiser,GR86,Highlander,Land Cruiser,Matrix,Prius,RAV4,Sequoia,Sienna,Solara,Tacoma,Tundra,Venza,Yaris',
  Volkswagen: 'Atlas,Beetle,Eos,Golf,GTI,ID.4,Jetta,Passat,Rabbit,Taos,Tiguan,Touareg', Volvo: 'S40,S60,V60,XC40,XC60,XC70,XC90',
};
/** What dealers and the police write for them. */
const SHORT_MAKES: Readonly<Record<string, string>> = {
  acur: 'Acura', buic: 'Buick', cadi: 'Cadillac', chev: 'Chevrolet', chevy: 'Chevrolet', chry: 'Chrysler', dodg: 'Dodge', hond: 'Honda', hyun: 'Hyundai', hyund: 'Hyundai', infi: 'Infiniti', lexs: 'Lexus', linc: 'Lincoln',
  mazd: 'Mazda', merz: 'Mercedes-Benz', mercedes: 'Mercedes-Benz', mits: 'Mitsubishi', mitsu: 'Mitsubishi', niss: 'Nissan', olds: 'Oldsmobile', pont: 'Pontiac', suba: 'Subaru', subar: 'Subaru', toyt: 'Toyota', toyo: 'Toyota', volk: 'Volkswagen', volks: 'Volkswagen', vw: 'Volkswagen', volv: 'Volvo',
};
const squash = (text: string): string => text.toLowerCase().replace(/[^a-z\d]/g, '');
const makes = names();
const models = names();
const makeOf = new Map<string, string>();
for (const [make, its] of Object.entries(MODELS)) {
  makes.learn(make);
  for (const model of its.split(',')) {
    models.learn(model);
    if (!makeOf.has(model)) makeOf.set(model, make);
  }
}
for (const [short, make] of Object.entries(SHORT_MAKES)) makes.learn(short, make);

/** Finds a name as it is written, or by the look of its letters: on a photo, an 'IS25O' is an 'IS250'. */
function names() {
  const written = new Map<string, string>();
  const seen = speller();
  const exact = (text: string) => written.get(squash(text)) ?? seen.exact(shapeOf(text));
  return {
    learn(name: string, means = name): void {
      written.set(squash(name), means);
      // By its look, a 'GLI' would be a '911', and a 'CX-60' a 'CX-90'.
      if (!name.includes('9')) seen.learn(squash(name), means);
    },
    exact,
    find: (text: string) => (squash(text).length > 1 ? (exact(text) ?? seen.almost(shapeOf(text))) : undefined),
  };
}
const shapeOf = (text: string): string => squash(text).replace(/[015682i]/g, (sign) => ({ '0': 'o', '1': 'l', '5': 's', '6': 'g', '8': 'b', '2': 'z', i: 'l' })[sign]!);

/** '1500 SILVERADO' is no Ram, and '95 CONTOUR' no Saab 9-5: these need their make. */
const isNumber = (model: string): boolean => /^[\d-]+$/.test(model);

/** Models with the name of a town, or of something else that shops and streets are named after. */
const WORDS = new RegExp(`^(?:${[
  'Accent,Armada,Ascent,Atlas,Aura,Avalanche,Avalon,Aviator,Beetle,Blazer,Bolt,Breeze,Bronco,Caliber,Canyon,Caravan,Carnival,Century,Challenger,Charger,Cherokee,Clarity,Colorado,Commander,Compass,Continental,Cooper,Countryman',
  'Dakota,Dart,Defender,Discovery,Durango,Echo,Eclipse,Edge,Element,Enclave,Encore,Eos,Escalade,Escape,Expedition,Explorer,Express,Fiesta,Fit,Flex,Focus,Forte,Frontier,Fusion,Gladiator,Golf,Grand Prix,Highlander,Hornet,Insight,Integra,Ion',
  'Jimmy,Journey,Juke,Kicks,Kona,Lancer,Leaf,Legacy,Liberty,Magnum,Malibu,Mariner,Matrix,Maverick,Milan,Mirage,Montana,Monte Carlo,Mountaineer,Mustang,Nautilus,Navigator,Neon,Nitro,Optima,Outback,Outlook,Pacifica,Palisade,Passport,Pathfinder',
  'Patriot,Pilot,Quest,Rabbit,Ram,Ranger,Regal,Relay,Renegade,Rio,Rodeo,Rogue,Sable,Santa Fe,Savana,Sedona,Sequoia,Sienna,Sierra,Sky,Solara,Solstice,Sonic,Soul,Spark,Stinger,Suburban,Summit,Sunfire,Tacoma,Tahoe,Telluride,Terrain,Titan',
  'Town Car,Trailblazer,Transit,Traverse,Tribute,Trooper,Tucson,Tundra,Venture,Venue,Versa,Vibe,Volt,Voyager,Wrangler,Yukon',
].join('|').replaceAll(',', '|')}|\\d+)$`, 'i');

interface Word {
  text: string;
  from: number;
  to: number;
}

type Car = NonNullable<Visit['car']>;
/** A car, and where its name stands. */
interface Found extends Car {
  place: Place;
}

/** The year, the make and the model, as far as the paper has them. `shop` is who wrote it. */
export function carOn(lines: readonly Line[], shop = ''): Car | undefined {
  const worth = ({ year, make, model }: Car) => Number(!!year) * 2 + Number(!!make) + Number(!!model) * 2;
  const [best] = lines.flatMap((line) => carsIn(lines, line, shop)).sort((a, b) => worth(b) - worth(a));
  if (!best) return undefined;
  const { place: { line }, ...car } = best;
  return completed(car, lines, line);
}

const YEAR = /^['’]?(?:(?:19[89]|20[0-4])\d|\d\d)$/;
/** On a form these stand between the parts of a car: 'YEAR  2008  MAKE  PONTIAC' */
const FIELD = /^(?:year|yr|make|mk|model|mdl|mod|mfr|manufacturer|vehicle|veh)$/i;
const NAMED = says('vehicle', 'veh', 'make', 'model', 'make model', 'year make model', 'yr make model', 'year');
const NAMED_LAST = saysLast('vehicle', 'veh', 'car', 'make', 'model', 'body', 'vehicle description', 'vehicle info', 'vehicle information', 'your');
const CAR = saysOnly('car', 'auto');
/** Whatever else is said about a car in the same breath. */
const TRIM = /^(?:4dr|2dr|5dr|sdn|sedan|suv|cpe|coupe|hatch(?:back)?|wagon|van|truck|awd|fwd|rwd|4wd|2wd|4x4|4x2|v ?[68]|i4|l4|\d\.\d.*|\d ?cyl.*|wht|white|blk|black|slv|silver|gr[ae]y|gry|red|blue|blu|green|grn|gold|tan|brown|beige|maroon|orange|yellow|vin|lic.*|plate|color|engine|eng|mileage|odo.*|miles)$/i;
const isTrim = (word: string | undefined): boolean => word !== undefined && TRIM.test(word.replace(/[.:]+$/, ''));
/** 'Mirage Truck Stop', '100 Civic Center Plaza' and 'Tacoma, WA 98402' are no cars. */
const NO_CAR = /^(?:auto(?:motive|body)?|body|car|cars|cent(?:er|re)|ctr|chevrolet|collision|dealer\w*|ford|fuels?|garage|gas|honda|hotel|inn|ins(?:urance)?|lube|market|mart|mazda|motors?|nissan|oil|parts|plaza|repairs?|sales|service|shop|station|stop|store|subaru|tires?|tow\w*|toyota|travel|truck|county|city|springs|park|st|street|ave?|avenue|rd|road|blvd|dr|drive|ln|lane|way|pkwy|hwy|ct|court|cir|circle|loop|trail|trl|pl)$/i;
/** Behind a year and a model, these are what was done: '2008 Torrent, oil change'. */
const TRADE = /^(?:oil|tires?|service|repairs?|parts|body)$/i;
const STATE = /^\s*,?\s*(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|[A-Z][a-z]+)\.?\s+\d{5}(?!\d)/;

function carsIn(lines: readonly Line[], line: Line, shop: string): Found[] {
  const words = [...line.text.matchAll(/(?<![^\s,;|/()•·“”"])(?:19[89]|20[0-4])\d(?=[A-Z]{3})|[^\s,;|/()•·“”"]+/g)].map((found) => {
    const text = found[0].replace(/(?:['’][sS])?[.:!?]*$/, '');
    return { text, from: found.index, to: found.index + text.length };
  }).filter(({ text }) => /[A-Za-z\d]/.test(text));
  return words.flatMap((word, index): Found[] => {
    const make = makeAt(words, index);
    const seen = modelAt(words, make ? skipped(words, make.next, 1) : index);
    // In print, a 'GLK350' is no 'GLE350' that was hard to read.
    const model = seen && !seen.isExact && !line.isPhoto && /\d/.test(seen.name) ? undefined : seen;
    if (!make && (!model || isNumber(model.name))) return [];
    const [past, year] = yearAt(line.text, words, index, model?.next);
    const place = { line, from: word.from, to: model?.to ?? make?.to ?? word.to };
    const rest = words[model?.next ?? make!.next];
    if (!year && STATE.test(line.text.slice(place.to))) return [];
    const isNamed = isNamedCar(lines, place);
    const isKnownWell = make && model ? true : model ? isCarAlone(line, words, index, model, year !== undefined, shop) : year !== undefined && !/©|\((?:c|C)\)|since|est/i.test(line.text.slice(0, word.from));
    if (!isNamed && !isKnownWell) return [];
    const isIts = (past < index && words[past]!.text.length === 4) || isNoted(line, word.from, place.to);
    if (!make && !isNamed && rest && NO_CAR.test(rest.text) && !(isIts && TRADE.test(rest.text))) return [];
    // On a photo, a 'Ford Fuso N' is no new model, and neither is a 'Ram 200'.
    const isMisread = make !== undefined && place.line.isPhoto && !(model && MODELS[make.name]?.split(',').includes(model.name));
    const other = make && !model ? strange(words, skipped(words, make.next, 1), line) : undefined;
    const whole = { line, from: Math.min(words[past]!.from, word.from), to: Math.max(place.to, words[past]!.to) };
    const name = isMisread ? undefined : (model?.name ?? other);
    return [{ place: whole, ...(year && { year }), ...(make && { make: make.name }), ...(name && { model: name }), from: piecesAt(whole) }];
  });
}

const sameName = (one = '', other = ''): boolean => squash(one).startsWith(squash(other)) || squash(other).startsWith(squash(one));
const isSameCar = (one: Car, other: Car): boolean => sameName(one.make, other.make) && sameName(one.model, other.model);
/** 'Unit 12: ' and '1) ' can stand in front of a car. */
const BEFORE_CAR = /^(?:[^A-Za-z]|\b(?:unit|vehicle|veh|car|truck|van|no|nr|stock|make|model|year)\b)*$/i;
/** The car that a line begins with. Behind a make can stand anything: '08 Pontiac - rotate tires' */
function firstCar(line: Line): Found | undefined {
  const found = carsIn([line], line, '').find(({ place }) => BEFORE_CAR.test(line.text.slice(0, place.from)));
  if (!found?.make) return found?.year ? found : undefined;
  const { model, ...rest } = found;
  return model && MODELS[found.make]?.split(',').includes(model) ? found : found.year ? rest : undefined;
}

/** Whether one of these lines begins with another car than the one the paper is about: '2015 Ford Escape  Front brake pads'. */
export const nameOther = (lines: readonly Line[], car: Car): boolean => lines.some((line) => {
  const found = firstCar(line);
  return found !== undefined && !isSameCar(found, car);
});

/** What is left of a line that begins with its car: 'Alternator replacement' of '2008 Pontiac Torrent - alternator replacement'. The log knows the car. */
export function behindCar(text: string, car: Car | undefined): string {
  if (!car) return text;
  const [line] = linesOf([{ page: 0, text, pieces: [] }]);
  const found = firstCar(line!);
  const own = car.model && squash(text.split(/[\s:,]/)[0]!) === squash(car.model) ? text.split(/[\s:,]/)[0]!.length : 0;
  const to = found && isSameCar(found, car) ? found.place.to : own;
  const rest = text.slice(to).replace(/^(?:[\s,.:;|–—-]|(?:\d\.\d ?l|v ?[468]|awd|fwd|rwd|[24]wd|4x4|hybrid)(?![a-z\d]))+/i, '');
  return to > 0 && /[a-z]{3}/i.test(rest) && !/^(?:and|or|for|with)\b/i.test(rest) ? rest[0]!.toUpperCase() + rest.slice(1) : text;
}

/** Whether words only say which car it is: '2008 Pontiac Torrent AWD, 3.4L V6, white'. `car` is the one the paper is about. */
export function isOnlyCar(text: string, car: Partial<Car> = {}): boolean {
  const [line] = linesOf([{ page: 0, text, pieces: [] }]);
  const own = [car.year, car.make, car.model].join(' ').toLowerCase().split(' ');
  const places = carsIn([line!], line!, '').map(({ place }) => place);
  const words = [...text.matchAll(/[^\s,;|/()•·“”"]+/g)];
  const isCar = ([word]: RegExpExecArray, at: number) => places.some(({ from, to }) => from <= at && at < to) || (/[a-z]{3}/i.test(word) && own.includes(word.toLowerCase()));
  // Its plate is one of the words with a number. An 'ENGINE 3.4L' is in the car, and a '3.4L ENGINE' can have been sold.
  const isAbout = (word: string, next: string | undefined) => /\d/.test(word) || !/[a-z]{3}/i.test(word) || FIELD.test(word.replace(/\W+$/, '')) || (isTrim(word) && !(/^eng/i.test(word) && !/\d/.test(next ?? '')));
  return words.some((word) => isCar(word, word.index)) && words.every((word, index) => isCar(word, word.index) || isAbout(word[0], words[index + 1]?.[0]));
}

/** A make can also be in two words: 'Land Rover' */
function makeAt(words: readonly Word[], index: number): { name: string; to: number; next: number } | undefined {
  const [word, other] = [words[index]!, words[index + 1]];
  const both = other && /[a-z\d]/i.test(other.text) ? makes.find(word.text + other.text) : undefined;
  const name = both ?? makes.find(word.text);
  return name ? { name, to: both ? other!.to : word.to, next: index + (both ? 2 : 1) } : undefined;
}

/** The longest known name of a model that begins at a word: 'Grand Cherokee' */
function modelAt(words: readonly Word[], index: number): { name: string; to: number; next: number; isExact: boolean } | undefined {
  for (const count of [3, 2, 1]) {
    const some = words.slice(index, index + count);
    const written = some.map(({ text }) => text).join('');
    const name = some.length === count && /[a-z\d]/i.test(some.at(-1)!.text) ? models.find(written) : undefined;
    // 'YEAR/MAKE/MODEL  23/FORD/ESCAPE' is no Tesla.
    if (!name || (/^Model /.test(name) && models.exact(written) === undefined)) continue;
    const hybrid = name === 'Civic' ? words.slice(index + 1, index + 3).findIndex(({ text }) => /^hybr/i.test(text)) : -1;
    const next = index + count + hybrid + 1;
    return { name: hybrid < 0 ? name : 'Civic Hybrid', to: words[next - 1]!.to, next, isExact: models.exact(written) !== undefined };
  }
  return undefined;
}

function skipped(words: readonly Word[], index: number, step: 1 | -1): number {
  let at = index;
  // 'Tesla Model 3' has such a word in its name.
  while (FIELD.test(words[at]?.text ?? '') && !modelAt(words, at)) at += step;
  return at;
}

/** What stands before the year of a day: '3/14/' and 'March 14,' */
const IN_A_DAY = /(?:(?<!\d)\d{1,2} ?\/ ?|(?<![a-z])(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?,? (?:\d{1,2}(?:st|nd|rd|th)?,? )?)$/i;

/** In front of the make, or behind the model: 'TORRENT 2008' */
function yearAt(text: string, words: readonly Word[], index: number, next: number | undefined): [at: number, year: string | undefined] {
  const [past, coming] = [skipped(words, index - 1, -1), next ?? -1];
  for (const at of [past, coming]) {
    const year = words[at]?.text.replace(/[Oo]/g, '0') ?? '';
    if (!YEAR.test(year) || (at === coming && year.length < 4) || IN_A_DAY.test(text.slice(0, words[at]!.from))) continue;
    const digits = year.replace(/\D/g, '');
    return [at, digits.length === 4 ? digits : `${Number(digits) > 80 ? 19 : 20}${digits}`];
  }
  return [index, undefined];
}

/** Behind 'Vehicle:' or below it. */
function isNamedCar(lines: readonly Line[], place: Place): boolean {
  const label = before(place);
  if (label && (NAMED_LAST.test(label.shape) || CAR.test(label.shape)) && place.from - label.place.to < 3) return true;
  const top = above(lines, place);
  return top !== null && top.text.length < 25 && (NAMED.test(top.shape) || CAR.test(top.shape));
}

const DATED = new RegExp(`^\\W*(?:${ANY_DAY})\\W*$`, 'i');
const DRIVEN = /^\W*\d{1,3},?\d{3} ?(?:miles?|mi|kms?)\b/i;
/** What owners write down for themselves: '6/7/2026 Torrent oil change', 'Torrent, 151,102 miles' */
const isNoted = ({ text }: Line, from: number, to: number): boolean => DATED.test(text.slice(0, from)) || (!/\w/.test(text.slice(0, from)) && DRIVEN.test(text.slice(to)));

/** Whether a model is a car without its make: '2026 Civic', 'Jetta - black'. Shops and streets have such names too. */
function isCarAlone(line: Line, words: readonly Word[], index: number, model: { name: string; to: number; next: number; isExact: boolean }, hasYear: boolean, shop: string): boolean {
  // Without a year, 'Status' isn't a Stratus.
  if (!hasYear && !model.isExact) return false;
  const rest = words[model.next];
  // '2021 YUKON' with nothing else in its column is a car, and so is '2015 Escape - brakes', but '2021 Yukon Street' is none.
  const isWhole = /^\W*(?:19[89]|20[0-4])\d ?[A-Z][A-Za-z]{3,}(?:\W*$|:\s| [-–—] )/.test(line.cells.find(({ from, to }) => from <= words[index]!.from && words[index]!.from <= to)!.text);
  if (model.name.length < 4 || (WORDS.test(model.name) && !isWhole) || squash(shop).includes(squash(model.name))) return false;
  if (hasYear || isTrim(rest?.text) || isNoted(line, words[index]!.from, model.to)) return true;
  const cell = line.cells.find(({ from, to }) => from <= words[index]!.from && words[index]!.from <= to)!;
  return line.at > 1 && words[index]!.from - cell.from < 2 && (!rest || rest.from > cell.to);
}

/** Up to two words behind the make, if they aren't about its doors, its engine or its color. */
function strange(words: readonly Word[], index: number, line: Line): string | undefined {
  const name: string[] = [];
  // 'KIA FRONT BRAKES' is what was done to one.
  const both = words.slice(index, index + 2).map(({ text }) => text).join(' ');
  if (namesPart(both) || mentionsIn(both).length > 0) return undefined;
  for (const { text, from } of words.slice(index, index + 2)) {
    if (isTrim(text) || !/^[A-Za-z\d][\w-]*$/.test(text) || NO_CAR.test(text) || STATE.test(`${text} 00000`) || /\t|[,:;]| [-–—] /.test(line.text.slice(words[index - 1]!.to, from))) break;
    name.push(text);
  }
  // 'GLI' and 'SE' aren't words.
  return name.map((word) => (word.length < 4 ? word : nameOf(word))).join(' ') || undefined;
}

/** How many lines away from each other the parts of a car can stand. */
const NEAR = 4;
const LABELS = { year: saysLast('year', 'yr', 'model year'), make: saysLast('make', 'mk', 'mfr', 'manufacturer'), model: saysLast('model', 'mod', 'mdl', 'model body', 'model name') };

/** Some forms have a line for each: 'Year: 2014', 'Model: COROLLA LE' */
function completed(car: Car, lines: readonly Line[], line: Line): Car {
  const near = lines.slice(Math.max(0, line.at - NEAR), line.at + NEAR + 1);
  const all: Car = { ...car };
  for (const other of near) {
    const words = [...other.text.matchAll(/[^\s,;|/()]+/g)].map((found) => ({ text: found[0], from: found.index, to: found.index + found[0].length }));
    words.forEach((word, index) => {
      const place = { line: other, from: word.from, to: word.to };
      const isLabeled = (what: keyof typeof LABELS) => [before(place), above(lines, place)].some((label) => label && LABELS[what].test(label.shape));
      const [, year] = all.year ? [] : yearAt(other.text, [word, word], 1, undefined);
      const model = all.model ? undefined : modelAt(words, index);
      const make = all.make ? undefined : makeAt(words, index);
      if (year && isLabeled('year')) Object.assign(all, { year, from: [...all.from, ...piecesAt(place)] });
      const isIts = model && (isNumber(model.name) ? all.make : !all.make || makeOf.get(model.name) === all.make);
      if (isIts && isLabeled('model')) Object.assign(all, { model: model.name, from: [...all.from, ...piecesAt({ ...place, to: model.to })] });
      if (make && isLabeled('make')) Object.assign(all, { make: make.name, from: [...all.from, ...piecesAt(place)] });
    });
  }
  // 'Your Civic’s report card' from 'Ocotillo Flats Honda'
  const make = all.make || !all.model ? undefined : makeOf.get(all.model);
  return make && lines.some(({ text }) => text.split(/[^A-Za-z]+/).some((word) => makes.find(word) === make)) ? { ...all, make } : all;
}
