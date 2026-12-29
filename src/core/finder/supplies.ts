import { rank } from '../find.ts';
import { jobsFor, thingIn, type JobId } from '../jobs.ts';
import type { Body, Kind } from '../looks.ts';
import { placesOf, type PlaceId } from '../places.ts';
import { SUPPLIES } from './supply-list.ts';

export interface About {
  /** 'Oil filter' */
  name: string;
  /** What owners and stores call it as well. Only for the search. */
  words?: string[];
  /** What it does, in one sentence. Missing if its place already says so. */
  what?: string;
  /** How to find out which one it is, if nobody has written that down. Missing where only the store can say it. */
  tell?: string;
  /** What to compare or to know before paying for it, in short sentences. */
  check: string[];
  /** The jobs that take a new one every time. Empty for what only gets changed when it is broken. */
  jobs: JobId[];
  /** The jobs that only take one sometimes, with when that is: 'If the old ones are worn'. */
  maybe?: Partial<Record<JobId, string>>;
  /** Where it goes. Empty if the drawn car doesn't show it. */
  places: PlaceId[];
  /** Only these cars have it. */
  bodies?: readonly Body[];
}

export type SupplyId = keyof typeof SUPPLIES;
/** Something to buy for a car: a part or a fluid. */
export interface Supply extends About {
  id: SupplyId;
}

export const ALL_SUPPLIES: readonly Supply[] = Object.entries<About>(SUPPLIES).map(([id, about]) => ({ id: id as SupplyId, ...about }));

/** `null` for one that a newer version added, and for words that an owner typed. */
export const supplyOf = (id: string): Supply | null => ALL_SUPPLIES.find((supply) => supply.id === id) ?? null;

export const tellOf = ({ tell }: Supply): string => tell ?? 'The store finds it by year, model and engine.';

/** Every job that takes it, always or sometimes. */
export const jobsTaking = ({ jobs, maybe = {} }: Supply): JobId[] => [...jobs, ...(Object.keys(maybe) as JobId[])];

/** A page asks for them again with every part and every entry of the log. */
const known = new WeakMap<Kind, readonly Supply[]>();

/** What a car like this can need. A hybrid has no drive belt, and a sedan no rear wiper. */
export function suppliesFor(car: Kind): readonly Supply[] {
  const before = known.get(car);
  if (before) return before;
  const jobs = new Set(jobsFor(car).map(({ id }) => id));
  const places = new Set(placesOf(car).map(({ id }) => id));
  const supplies = ALL_SUPPLIES.filter((supply) => {
    const taking = jobsTaking(supply);
    if (supply.bodies && !supply.bodies.includes(car.body)) return false;
    if (taking.length > 0) return taking.some((job) => jobs.has(job));
    return supply.places.length === 0 || supply.places.some((place) => places.has(place));
  });
  known.set(car, supplies);
  return supplies;
}

/** What an owner may mean by 'new wipers' or 'PF47', best first. `numbers` are the ones that fit this car. */
export const findSupplies = (text: string, car: Kind, numbers: (supply: Supply) => string[]): Supply[] =>
  rank(thingIn(text), suppliesFor(car), (supply) => [
    [supply.name, 4],
    [(supply.words ?? []).join(' '), 3],
    [numbers(supply).join(' '), 3],
  ]);
