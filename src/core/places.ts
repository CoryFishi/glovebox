import { CHECKS } from './checks.ts';
import { bankIn, cylinderIn, namesCoil } from './codes.ts';
import { codesNow, rulesOfThumb, type CodeNow, type Noticed } from './compare.ts';
import type { Units } from './format.ts';
import { adviceFor, type Kind, type Looks } from './looks.ts';
import { partsOf, type Part } from './parts.ts';
import type { JobId } from './jobs.ts';
import type { CheckUp, CodeList } from './records.ts';
import { STORIES, storyOf, storyOfRule, type Story } from './stories.ts';

/** Where in the car a code or a reading points to, in words for owners who aren't mechanics. */

export type SystemId = 'engine' | 'air' | 'fuel' | 'exhaust' | 'cooling' | 'electrical' | 'transmission' | 'hybrid' | 'wheels' | 'body';

/** Something an owner could point at under the hood. */
export interface Place {
  id: PlaceId;
  system: SystemId;
  /** 'Catalytic converter' */
  name: string;
  /** One sentence: what it does. */
  what: string;
  /** What lights up in the 3D car. Never empty. */
  parts: Part[];
  /** Ids of the readings that say something about it. See SHOWN in readings.ts. */
  readings: string[];
  /** The engine's computer doesn't watch it, so no check-up can say how it is. */
  blind?: boolean;
}

/** A common cause, never a verdict. */
export interface Suspect {
  /** 'Cracked hose after the air flow sensor' */
  text: string;
  /** `null` if the 3D car has no such part. */
  place: Place | null;
  /** How the owner can tell without special tools. Missing if that takes a shop. */
  check?: string;
  /** What usually fixes it, if jobs.ts has it. */
  job?: JobId;
}

/** One thing that needs a look. Codes that tell the same story, such as P0171 and P0174, are one problem. */
export interface Problem {
  /** The first code, or a fixed name such as 'overheating'. */
  id: string;
  /** Empty if a reading gave it away and not a code. */
  codes: CodeNow[];
  /** A few everyday words: 'Engine runs lean'. */
  title: string;
  /** What that means, in one or two sentences. */
  means: string;
  /** Ids of the readings that belong to the story, the most telling one first. See SHOWN in readings.ts. */
  readings: string[];
  /** Where the car itself points. `null` if the 3D car has no such part. */
  main: Place | null;
  /** The usual suspects that are left, the easiest and cheapest to check first. */
  suspects: Suspect[];
  /** Those the owner has checked and found fine, see `carNow`. */
  ruledOut: string[];
  /** Only where it is well established. */
  driving: { advice: 'stop' | 'soon'; text: string } | null;
  /** What the picture can't know, such as which side is bank 1. */
  note: string | null;
}

export interface SystemNow {
  id: SystemId;
  name: string;
  /** `no-answer`: the car didn't say. That is not good news. */
  state: 'look' | 'quiet' | 'no-answer';
  /** The state in a few words. */
  text: string;
  places: Place[];
}

/** Every place, with every part of the 3D cars in exactly one of them. */
const PLACES = {
  engine: {
    system: 'engine', name: 'Engine', parts: ['engine'],
    what: 'Burns fuel to drive the car.',
    readings: ['rpm', 'load', 'oil_temperature', 'timing'],
  },
  coils: {
    system: 'engine', name: 'Spark plugs and coils', parts: ['coil-1', 'coil-2', 'coil-3', 'coil-4', 'coil-5', 'coil-6', 'coil-7', 'coil-8'],
    what: 'The coils make high voltage, and the plugs turn it into the spark that lights the fuel.',
    readings: ['rpm', 'load', 'timing'],
  },
  'crank-sensor': {
    system: 'engine', name: 'Crankshaft sensor', parts: ['sensor-crank'],
    what: 'Tells the computer how fast the engine turns.',
    readings: ['rpm'],
  },
  'cam-sensor': {
    system: 'engine', name: 'Camshaft sensor', parts: ['sensor-cam'],
    what: 'Tells the computer when the valves open.',
    readings: [],
  },
  'valve-timing': {
    system: 'engine', name: 'Valve timing', parts: ['valve-timing'],
    what: 'Lets the valves open earlier or later, for more power or less fuel.',
    readings: ['rpm', 'load'],
  },
  'knock-sensor': {
    system: 'engine', name: 'Knock sensor', parts: ['sensor-knock'],
    what: 'Listens for fuel that burns at the wrong moment.',
    readings: ['timing'],
  },
  'oil-sensor': {
    system: 'engine', name: 'Oil pressure sensor', parts: ['sensor-oil'],
    what: 'Warns when the oil that protects the engine loses its pressure.',
    readings: ['oil_temperature'],
  },
  oil: {
    system: 'engine', name: 'Engine oil', parts: ['oil-cap'],
    what: 'Keeps the moving parts of the engine from rubbing on each other.',
    readings: ['oil_temperature'], blind: true,
  },
  'oil-filter': {
    system: 'engine', name: 'Oil filter', parts: ['oil-filter'],
    what: 'Catches the dirt in the oil.',
    readings: [], blind: true,
  },
  'drive-belt': {
    system: 'engine', name: 'Drive belt', parts: ['belt'],
    what: 'Lets the engine turn the alternator and other helpers.',
    readings: [], blind: true,
  },

  'air-filter': {
    system: 'air', name: 'Air filter', parts: ['airbox'],
    what: 'Keeps dust out of the engine.',
    readings: ['air_flow'],
  },
  'air-flow-sensor': {
    system: 'air', name: 'Air flow sensor', parts: ['sensor-airflow'],
    what: 'Measures how much air the engine breathes in.',
    readings: ['air_flow', 'intake_temperature'],
  },
  'intake-hose': {
    system: 'air', name: 'Intake hose', parts: ['intake-pipe'],
    what: 'Carries clean air from the filter to the engine.',
    readings: ['long_trim_1', 'long_trim_2', 'air_flow'],
  },
  throttle: {
    system: 'air', name: 'Throttle', parts: ['throttle'],
    what: 'Opens when you press the gas pedal, so the engine gets more air.',
    readings: ['throttle', 'rpm'],
  },
  'intake-manifold': {
    system: 'air', name: 'Intake manifold', parts: ['intake-manifold'],
    what: 'Shares the air out among the cylinders.',
    readings: ['manifold_pressure', 'long_trim_1', 'long_trim_2'],
  },
  'pressure-sensor': {
    system: 'air', name: 'Manifold pressure sensor', parts: ['sensor-pressure'],
    what: 'Measures the air pressure just before the cylinders.',
    readings: ['manifold_pressure', 'outside_pressure'],
  },

  'fuel-tank': {
    system: 'fuel', name: 'Fuel tank', parts: ['fuel-tank'],
    what: 'Holds the fuel and tells the gauge how much is left.',
    readings: ['fuel_level'],
  },
  'fuel-cap': {
    system: 'fuel', name: 'Fuel cap', parts: ['fuel-cap'],
    what: 'Seals the tank, so no fuel vapor gets out.',
    readings: [],
  },
  'fuel-pump': {
    system: 'fuel', name: 'Fuel pump', parts: ['fuel-pump'],
    what: 'Pushes the fuel from the tank to the engine.',
    readings: ['fuel_pressure', 'fuel_rail_pressure'],
  },
  'fuel-line': {
    system: 'fuel', name: 'Fuel line', parts: ['fuel-line'],
    what: 'Brings the fuel to the engine, on some cars through a filter.',
    readings: ['fuel_pressure', 'fuel_rail_pressure'],
  },
  injectors: {
    system: 'fuel', name: 'Fuel injectors', parts: ['fuel-rail'],
    what: 'Spray just the right amount of fuel into the engine.',
    readings: ['long_trim_1', 'long_trim_2', 'fuel_rail_pressure', 'fuel_rate'],
  },
  'vapor-canister': {
    system: 'fuel', name: 'Charcoal canister', parts: ['vapor-canister'],
    what: 'Soaks up fuel vapor from the tank until the engine can burn it.',
    readings: ['purge'],
  },
  'vapor-lines': {
    system: 'fuel', name: 'Vapor lines', parts: ['vapor-line'],
    what: 'Carry fuel vapor from the tank to the engine.',
    readings: ['purge'],
  },
  'purge-valve': {
    system: 'fuel', name: 'Purge valve', parts: ['valve-purge'],
    what: 'Opens to let the stored fuel vapor into the engine.',
    readings: ['purge'],
  },

  'exhaust-manifold': {
    system: 'exhaust', name: 'Exhaust manifold', parts: ['exhaust-manifold'],
    what: 'Collects the exhaust from the cylinders.',
    readings: [],
  },
  'front-oxygen': {
    system: 'exhaust', name: 'Front oxygen sensor', parts: ['o2-front-1', 'o2-front-2'],
    what: 'Tells the computer whether the engine gets too much or too little fuel.',
    readings: ['front_oxygen_1', 'front_oxygen_2', 'lambda_1', 'lambda_wanted'],
  },
  catalyst: {
    system: 'exhaust', name: 'Catalytic converter', parts: ['catalyst'],
    what: 'Cleans the exhaust before it leaves the car.',
    readings: ['catalyst_1', 'catalyst_2', 'rear_oxygen_1', 'rear_oxygen_2'],
  },
  'rear-oxygen': {
    system: 'exhaust', name: 'Rear oxygen sensor', parts: ['o2-rear-1', 'o2-rear-2'],
    what: 'Checks how well the catalytic converter cleans.',
    readings: ['rear_oxygen_1', 'rear_oxygen_2'],
  },
  'exhaust-pipe': {
    system: 'exhaust', name: 'Exhaust pipe and muffler', parts: ['exhaust-pipe', 'silencer'],
    what: 'Take the exhaust to the back of the car and keep it quiet.',
    readings: [],
  },
  recirculation: {
    system: 'exhaust', name: 'Exhaust recirculation valve', parts: ['valve-recirculation'],
    what: 'On cars that have one, it feeds a little exhaust back into the engine, so the fuel burns less hot.',
    readings: ['recirculation'],
  },
  'air-pump': {
    system: 'exhaust', name: 'Secondary air pump', parts: ['air-pump'],
    what: 'On cars that have one, it blows fresh air into the exhaust after a cold start, to clean it sooner.',
    readings: [],
  },

  radiator: {
    system: 'cooling', name: 'Radiator', parts: ['radiator'],
    what: 'Lets the heat of the engine out into the air.',
    readings: ['coolant'],
  },
  fan: {
    system: 'cooling', name: 'Cooling fan', parts: ['fan'],
    what: 'Pulls air through the radiator when the car is slow or standing.',
    readings: ['coolant'],
  },
  'coolant-hoses': {
    system: 'cooling', name: 'Coolant hoses', parts: ['coolant-hoses'],
    what: 'Carry coolant between the engine and the radiator.',
    readings: ['coolant'],
  },
  'coolant-tank': {
    system: 'cooling', name: 'Coolant tank', parts: ['expansion-tank'],
    what: 'Holds spare coolant and shows how much there is.',
    readings: ['coolant'],
  },
  thermostat: {
    system: 'cooling', name: 'Thermostat', parts: ['thermostat'],
    what: 'Holds the coolant back until the engine is warm.',
    readings: ['coolant'],
  },
  'coolant-sensor': {
    system: 'cooling', name: 'Coolant temperature sensor', parts: ['sensor-coolant'],
    what: 'Measures how hot the engine gets.',
    readings: ['coolant'],
  },

  battery: {
    system: 'electrical', name: '12-volt battery', parts: ['battery'],
    what: 'Powers everything electric until the engine runs.',
    readings: ['voltage', 'plug_voltage'],
  },
  alternator: {
    system: 'electrical', name: 'Alternator', parts: ['alternator'],
    what: 'Charges the battery while the engine runs.',
    readings: ['voltage', 'plug_voltage'],
  },
  starter: {
    system: 'electrical', name: 'Starter', parts: ['starter'],
    what: 'Turns the engine until it runs by itself.',
    readings: ['voltage', 'plug_voltage'],
  },
  fuses: {
    system: 'electrical', name: 'Fuses and relays', parts: ['main-fuses', 'fuse-box'],
    what: 'Fuses cut the power when too much flows, and relays switch it on and off.',
    readings: [],
  },
  ground: {
    system: 'electrical', name: 'Ground cable', parts: ['ground'],
    what: 'Ties the battery to the metal body of the car, which carries the current back.',
    readings: ['voltage', 'plug_voltage'],
  },
  wiring: {
    system: 'electrical', name: 'Wiring', parts: ['wiring'],
    what: 'Connects the sensors with the computers.',
    readings: [],
  },
  'engine-computer': {
    system: 'electrical', name: 'Engine computer', parts: ['engine-computer'],
    what: 'Runs the engine and stores the trouble codes.',
    readings: [],
  },
  'diagnostic-plug': {
    system: 'electrical', name: 'Diagnostic socket', parts: ['diagnostic-plug'],
    what: 'Where your adapter plugs in.',
    readings: ['plug_voltage'],
  },

  transmission: {
    system: 'transmission', name: 'Transmission', parts: ['gearbox'],
    what: 'Passes the power of the engine on to the wheels in the right gear.',
    readings: ['speed', 'rpm'],
  },
  'speed-sensor': {
    system: 'transmission', name: 'Speed sensor', parts: ['sensor-speed'],
    what: 'Tells the computer how fast the car is going.',
    readings: ['speed'],
  },
  'drive-shafts': {
    system: 'transmission', name: 'Drive shafts', parts: ['axle-shafts', 'prop-shaft', 'rear-axle'],
    what: 'Carry the power from the transmission to the wheels.',
    readings: ['speed'],
  },

  motor: {
    system: 'hybrid', name: 'Electric motor', parts: ['motor'],
    what: 'Helps drive the car and charges the battery when you brake.',
    readings: ['hybrid_battery'],
  },
  inverter: {
    system: 'hybrid', name: 'Inverter', parts: ['inverter'],
    what: 'Turns the power of the hybrid battery into the kind the motor needs, and often charges the 12-volt battery too.',
    readings: ['hybrid_battery', 'voltage'],
  },
  'hybrid-battery': {
    system: 'hybrid', name: 'Hybrid battery', parts: ['hybrid-battery'],
    what: 'Stores the power for the electric motor.',
    readings: ['hybrid_battery'],
  },
  'high-voltage-cables': {
    system: 'hybrid', name: 'High-voltage cables', parts: ['hybrid-cable'],
    what: 'The orange cables between battery, inverter, motor and air conditioning, which nobody but a trained shop should touch.',
    readings: [],
  },

  tires: {
    system: 'wheels', name: 'Tires', parts: ['tires'],
    what: 'The only parts of the car that touch the road.',
    readings: [], blind: true,
  },
  'front-brakes': {
    system: 'wheels', name: 'Front brakes', parts: ['brakes-front'],
    what: 'Do most of the work when the car slows down.',
    readings: [], blind: true,
  },
  'rear-brakes': {
    system: 'wheels', name: 'Rear brakes', parts: ['brakes-rear'],
    what: 'Help the front brakes, and on most cars hold the parked car.',
    readings: [], blind: true,
  },
  'brake-fluid': {
    system: 'wheels', name: 'Brake fluid', parts: ['brake-fluid'],
    what: 'Carries the push of your foot to the brakes.',
    readings: [], blind: true,
  },
  'front-suspension': {
    system: 'wheels', name: 'Front suspension', parts: ['suspension-front'],
    what: 'Springs, shock absorbers and arms that keep the front wheels on the road.',
    readings: [], blind: true,
  },
  'rear-suspension': {
    system: 'wheels', name: 'Rear suspension', parts: ['suspension-rear'],
    what: 'Springs, shock absorbers and arms that keep the rear wheels on the road.',
    readings: [], blind: true,
  },
  steering: {
    system: 'wheels', name: 'Steering', parts: ['steering'],
    what: 'Turns the front wheels.',
    readings: [], blind: true,
  },

  headlights: {
    system: 'body', name: 'Headlights', parts: ['headlights'],
    what: 'Light the road, and hold the front turn signals on most cars.',
    readings: [], blind: true,
  },
  taillights: {
    system: 'body', name: 'Taillights', parts: ['taillights'],
    what: 'Show others where you are, when you brake and where you turn.',
    readings: [], blind: true,
  },
  wipers: {
    system: 'body', name: 'Wipers', parts: ['wipers'],
    what: 'Keep the windshield clear.',
    readings: [], blind: true,
  },
  'washer-fluid': {
    system: 'body', name: 'Washer fluid', parts: ['washer-tank'],
    what: 'Sprays the windshield clean.',
    readings: [], blind: true,
  },
  'cabin-filter': {
    system: 'body', name: 'Cabin air filter', parts: ['cabin-filter'],
    what: 'Keeps dust and pollen out of the air you breathe in the car.',
    readings: [], blind: true,
  },
  'air-conditioning': {
    system: 'body', name: 'Air conditioning', parts: ['ac-compressor'],
    what: 'Cools and dries the air in the car.',
    readings: [], blind: true,
  },
} satisfies Record<string, Omit<Place, 'id'>>;

export type PlaceId = keyof typeof PLACES;

const SYSTEMS: [id: SystemId, name: string][] = [
  ['engine', 'Engine'],
  ['air', 'Air intake'],
  ['fuel', 'Fuel'],
  ['exhaust', 'Exhaust'],
  ['cooling', 'Cooling'],
  ['electrical', 'Electrical'],
  ['transmission', 'Transmission'],
  ['hybrid', 'Hybrid drive'],
  ['wheels', 'Wheels, brakes and steering'],
  ['body', 'Body and comfort'],
];

export const systemName = (id: SystemId, { electric }: Pick<Kind, 'electric'>): string =>
  electric && id === 'hybrid' ? 'Electric drive' : (SYSTEMS.find(([known]) => known === id)?.[1] ?? id);

export const isPlaceId = (id: string): id is PlaceId => id in PLACES;

/** What is not the same without an engine. */
const ELECTRIC: { [id in PlaceId]?: Partial<Pick<Place, 'name' | 'what'>> } = {
  motor: { what: 'Drives the car and charges the battery when you brake.' },
  inverter: { what: 'Turns the power of the drive battery into the kind the motor needs.' },
  'hybrid-battery': { name: 'Drive battery' },
};

export const systemOf = (id: PlaceId): SystemId => PLACES[id].system;

/** Every place this car's model has. */
export function placesOf(car: Kind): Place[] {
  const has = partsOf(car);
  return Object.entries<Omit<Place, 'id'>>(PLACES)
    .map(([id, place]): Place => ({ id: id as PlaceId, ...place, ...(car.electric && ELECTRIC[id as PlaceId]), parts: place.parts.filter((part) => has.has(part)) }))
    .filter(({ parts }) => parts.length > 0);
}

/** The place a clicked part belongs to. */
export function placeAt(part: Part, looks: Looks): Place | null {
  return placesOf(looks).find(({ parts }) => parts.includes(part)) ?? null;
}

const MOST_SUSPECTS = 5;
const MOST_NOTES = 2;
const LISTS: CodeList[] = ['stored', 'pending', 'permanent'];

/** One code or one finding, and the story it belongs to. */
interface Clue {
  story: Story;
  code: CodeNow | null;
  noticed: Noticed | null;
}

interface Found {
  problem: Problem;
  /** Several if the code could belong to any of them. */
  systems: SystemId[];
  /** The lower, the more serious. */
  rank: number;
}

/** What needs a look, most serious first. `earlier` is newest first. */
export function problemsOf(checkUp: CheckUp, earlier: CheckUp[], units: Units, looks: Looks): Problem[] {
  return find(checkUp, earlier, units, looks).map(({ problem }) => problem);
}

function find(checkUp: CheckUp, earlier: CheckUp[], units: Units, looks: Looks): Found[] {
  const clues: Clue[] = [
    ...codesNow(checkUp, earlier).map((code) => ({ story: storyOf(code.code), code, noticed: null })),
    ...rulesOfThumb(checkUp, units).map((noticed) => ({ story: storyOfRule(noticed.rule), code: null, noticed })),
  ];
  clues.sort((a, b) => STORIES.indexOf(a.story) - STORIES.indexOf(b.story));
  // The connector runs on Node.js 20, which has no Map.groupBy.
  const groups = new Map<string, Clue[]>();
  for (const clue of clues) {
    const name = clue.story.group ?? clue.story.title;
    groups.set(name, [...(groups.get(name) ?? []), clue]);
  }
  return [...groups.values()].map((group) => tell(group, checkUp, looks)).sort((a, b) => a.rank - b.rank);
}

/** Turns the clues of one group into one problem, in the words of the story that comes first in STORIES. */
function tell(clues: Clue[], checkUp: CheckUp, looks: Looks): Found {
  // A code that is only permanent waits for the car to see that the fault is gone. It has a say only if nothing newer does.
  const fresh = clues.filter(({ code }) => code?.state !== 'permanent');
  const told = fresh.length > 0 ? fresh : clues;
  const codes = [...new Set([...told, ...clues])].flatMap(({ code }) => code ?? []);
  const noticed = told.flatMap((clue) => clue.noticed ?? []);
  const stories = [...new Set(told.map(({ story }) => story))];
  const [story] = stories as [Story];

  const meanings = told.flatMap(({ code }) => code?.meaning ?? []);
  const cylinders = ascending(meanings.flatMap((meaning) => cylinderIn(meaning) ?? []));
  const banks = ascending([...meanings.flatMap((meaning) => bankIn(meaning) ?? []), ...noticed.flatMap(({ bank }) => bank ?? [])]);

  const places = new Map(placesOf(looks).map((place) => [place.id, place]));
  const coils = places.get('coils');
  const drawn = coils?.parts.filter((part) => cylinders.includes(Number(part.slice('coil-'.length)))) ?? [];
  if (coils && drawn.length > 0 && drawn.length === cylinders.length && !hasTwoBanks(looks)) places.set('coils', { ...coils, parts: drawn });
  const placeOf = (id: PlaceId | null) => (id === null ? null : places.get(id));
  const main = [story.place].flat().map(placeOf).find(Boolean) ?? null;

  const suspects = new Map<string, Suspect>();
  // The easiest of every story first, then the second easiest and so on.
  const usual = stories.flatMap(({ suspects: own = [] }) => own.map(([text, id], position) => ({ text, place: placeOf(id), position })));
  for (const { text, place } of usual.sort((a, b) => a.position - b.position)) {
    if (place === undefined || suspects.size >= MOST_SUSPECTS) continue;
    const { check, job } = CHECKS[text] ?? {};
    suspects.set(text, { text, place, ...(check && { check: adviceFor(check, looks) }), ...(job && { job }) });
  }

  const urgent = fresh.length > 0 ? stories.flatMap(({ driving }) => driving ?? []) : [];
  const driving = urgent.find(({ advice }) => advice === 'stop') ?? urgent[0] ?? null;
  const state = Math.min(...told.map(({ code }) => (code ? LISTS.indexOf(code.state) : 0)));
  const notes = [
    ...cylinderNotes(cylinders, drawn.length, meanings, looks),
    ...bankNotes(banks, checkUp, looks),
    ...stories.flatMap(({ note }) => note ?? []),
  ];
  return {
    problem: {
      id: codes[0]?.code ?? noticed[0]?.rule ?? story.title,
      codes,
      title: cylinders.length === 1 && story.cylinder ? story.cylinder.replace('#', String(cylinders[0])) : story.title,
      means: [story.means, ...stories.flatMap((one) => measuredBy(one, noticed) ?? [])].join(' '),
      readings: readingsOf(stories, banks).filter((id) => checkUp.readings[id]),
      main,
      suspects: [...suspects.values()],
      ruledOut: [],
      driving,
      note: [...new Set(notes)].slice(0, MOST_NOTES).join(' ') || null,
    },
    systems: main ? [main.system] : story.system === 'any' ? SYSTEMS.map(([id]) => id) : [story.system ?? []].flat(),
    rank: driving ? ['stop', 'soon'].indexOf(driving.advice) : 2 + state,
  };
}

/** Every number once. */
const ascending = (numbers: number[]) => [...new Set(numbers)].sort((a, b) => a - b);

const hasTwoBanks = ({ engine }: Looks) => engine === 'six' || engine === 'eight';

/** 'The coolant is at 244 °F.' */
function measuredBy({ rule, measured }: Story, noticed: Noticed[]): string | null {
  const values = noticed.filter((one) => one.rule === rule).map(({ value }) => value.replace(/^[+−]/, ''));
  return measured && values.length > 0 ? measured.replace('{}', values.join(' and ')) : null;
}

function readingsOf(stories: Story[], banks: number[]): string[] {
  const sides = banks.length > 0 ? banks : [1, 2];
  const ids = stories.flatMap(({ readings = [] }) => readings);
  return [...new Set(ids.flatMap((id) => (id.includes('#') ? sides.map((bank) => id.replace('#', String(bank))) : id)))];
}

/** How to find the cylinders in the real engine. One sentence each. */
function cylinderNotes(cylinders: number[], drawn: number, meanings: string[], looks: Looks): string[] {
  if (cylinders.length === 0) return [];
  const notes = [];
  if (meanings.some(namesCoil)) notes.push('Coil letters usually follow the cylinders, so A is cylinder 1 and B is cylinder 2.');
  const wanted = `${cylinders.length > 1 ? 'numbers' : 'number'} ${new Intl.ListFormat('en-GB').format(cylinders.map(String))}`;
  if (drawn < cylinders.length) {
    notes.push(`The picture has fewer cylinders than your car, so look up the order of your engine to find ${wanted}.`);
  } else if (hasTwoBanks(looks)) {
    notes.push(`Makers count the cylinders of a V engine differently, so look up the order of yours to find ${wanted}.`);
  } else {
    notes.push('Cylinder 1 is usually at the belt end, away from the transmission, but boxer engines such as Subaru’s count differently.');
  }
  return notes;
}

/** What bank 1 and 2 are. One sentence each. */
function bankNotes(banks: number[], checkUp: CheckUp, looks: Looks): string[] {
  const [bank, other] = banks;
  if (!bank) return [];
  if (!hasTwoBanks(looks)) {
    return banks.includes(2) ? ['Bank 2 is the half of the engine without cylinder 1, and this picture has only one row of cylinders.'] : [];
  }
  if (other) return ['Banks 1 and 2 are the two sides of the engine, so this is about both.'];
  const notes = [`Bank ${bank} is the side of the engine ${bank === 1 ? 'with' : 'without'} cylinder 1, and which side that is differs from engine to engine.`];
  const reports = (side: number) => Object.keys(checkUp.readings).some((id) => id.endsWith(`_${side}`));
  // Some V engines have a single sensor for both sides.
  if (bank === 1 && reports(1) && !reports(2)) notes.push('Your car only reports bank 1, so here it may mean the whole engine.');
  return notes;
}

/** Where standard codes and readings show only a small part of what can go wrong. */
const HARDLY_VISIBLE: SystemId[] = ['transmission', 'hybrid'];
/** The self-tests that would find a fault. Until they have run, no code means nothing. The names are those in readings.ts. */
export const TESTS: Partial<Record<SystemId, string[]>> = {
  engine: ['Misfires', 'Components'],
  air: ['Components', 'Boost pressure'],
  fuel: ['Fuel system', 'Fuel vapor system'],
  exhaust: [
    'Catalytic converter', 'Heated catalyst', 'Secondary air', 'Oxygen sensors', 'Oxygen sensor heaters', 'Exhaust recirculation or valve timing',
    'Particle filter', 'Hydrocarbon catalyst', 'NOx treatment', 'Exhaust sensors',
  ],
  cooling: ['Components'],
};
/** Readings without which nothing can be said about a system. One of them is enough. */
const NEEDED: Partial<Record<SystemId, string[]>> = { cooling: ['coolant'], electrical: ['voltage', 'plug_voltage'] };

/** All systems a check-up can say something about, in a fixed order. */
export function systemsNow(checkUp: CheckUp, earlier: CheckUp[], units: Units, looks: Looks): SystemNow[] {
  const found = find(checkUp, earlier, units, looks);
  const places = placesOf(looks).filter(({ blind }) => !blind);
  return SYSTEMS.flatMap(([id, name]) => {
    const own = places.filter(({ system }) => system === id);
    if (own.length === 0) return [];
    const mine = found.filter(({ systems }) => systems.includes(id));
    const [first, ...others] = mine.filter(({ systems }) => systems.length === 1).map(({ problem }) => problem.title);
    if (first) return { id, name, state: 'look' as const, text: others.length > 0 ? `${first}, and ${others.length} more` : first, places: own };
    const silence = whyUnsure(id, checkUp, mine.flatMap(({ problem }) => problem.codes).length);
    if (silence) return { id, name, state: 'no-answer' as const, text: silence, places: own };
    return { id, name, state: 'quiet' as const, text: HARDLY_VISIBLE.includes(id) ? 'No codes, but few faults show up here' : 'Nothing stands out', places: own };
  });
}

/**
 * Why no code isn't good news for a system, or `null` if it is. The page goes on
 * with "…, so this check-up can’t tell how it is." `strays` are codes that could
 * be about this system or about another one.
 */
function whyUnsure(id: SystemId, checkUp: CheckUp, strays: number): string | null {
  const { codes, codeCount, warningLight, selfTests, readings, engine } = checkUp;
  if (codes.stored === null) return 'The car didn’t answer';
  if (strays > 0) return strays === 1 ? 'One code could belong here' : `${strays} codes could belong here`;
  if (codeCount !== null && codeCount > codes.stored.length) return 'Not all codes arrived';
  if (warningLight && codes.stored.length === 0) return 'Warning light on, but no code says why';
  if (codes.pending === null) return 'No answer about pending codes';
  if (NEEDED[id] && !NEEDED[id].some((reading) => readings[reading])) return 'No reading from the car';
  if (id === 'electrical' && engine === 'unknown') return 'The car didn’t report its engine speed';
  const tests = TESTS[id];
  if (tests && selfTests === null) return 'The car didn’t say if its self-tests are done';
  return tests?.some((test) => selfTests?.[test] === false) ? 'Self-test not finished yet' : null;
}
