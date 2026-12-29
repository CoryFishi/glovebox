import { daysBetween } from '../days.ts';
import { readName } from '../name.ts';
import { isAnyCar, isSameCar, type Called } from './table-cars.ts';

/** Which car each part of a spreadsheet is about. Its name stands above a table or between the lines, and sometimes only the mileage shows that another car begins. */

export interface Reading {
  /** '2024-03-14', or only '2024-03' */
  on: string;
  km: number;
}

/** The lines below a name, or below a table's headings. */
export interface Part {
  called: Called | undefined;
  readings: readonly Reading[];
  /** It has a name, but nothing stands below it. */
  isEmpty: boolean;
}

interface Car extends Part {
  readings: Reading[];
}

/** The car of each part, in the order of the file. `above` is what the lines in front of all tables call it. If those name several, nobody knows which one is meant. */
export function carsOf(parts: readonly Part[], above: readonly Called[]): (string | undefined)[] {
  const [first, ...others] = above.some(({ is }) => is !== 'maybe') ? above.filter(({ is }) => is !== 'maybe') : above;
  const cars: Car[] = [{ called: first && others.every((other) => isAlike(first, other)) ? first : undefined, readings: [], isEmpty: true }];
  const isAmongNames = new Set([...above, ...parts.map(({ called }) => called)].flatMap((called) => (called && called.is !== 'maybe' ? [called.name] : []))).size > 1;
  let car = cars[0]!;
  const own = parts.map((part) => {
    car = carFor(part, car, cars, isAmongNames);
    if (!cars.includes(car)) cars.push(car);
    car.readings.push(...part.readings);
    car.isEmpty &&= part.isEmpty;
    return car;
  });
  // A name above the second table can also be that of the first one.
  const known = cars.filter(({ called }) => called?.is === 'car');
  const isNameless = ({ called }: Car) => called === undefined || called.is === 'maybe';
  const nameOf = (one: Car) => (isNameless(one) && known.length === 1 && canBeOne(one.readings, known[0]!.readings) ? known[0]! : one).called;
  // 'Truck' tells two cars apart. If there is only one, the log knows it better.
  const isAlone = cars.filter((one) => one.called !== undefined || !one.isEmpty).length === 1;
  return own.map((one) => {
    const called = nameOf(one);
    return isAlone && called?.is !== 'car' ? undefined : called?.name;
  });
}

function carFor(part: Part, now: Car, cars: readonly Car[], isAmongNames: boolean): Car {
  const { called, readings } = part;
  const isOne = canBeOne(readings, now.readings);
  const another = (): Car => cars.find((car) => car !== now && canBeOne(readings, car.readings)) ?? { called, readings: [], isEmpty: true };
  // 'My car' below '2012 Honda Civic' is that one.
  if (!called || (isAnyCar(called.name) && now.called?.is === 'car')) return isOne === false ? another() : now;
  const known = cars.find((car) => car.called && isAlike(car.called, called));
  if (known) return known;
  // Nothing has been said about the car above so far: 'Maintenance' and '2015 Ford F-150', or that and 'Truck'.
  if (now.isEmpty && (!now.called || now.called.is === 'maybe' || (now.called.is === 'car') !== (called.is === 'car'))) {
    if (now.called?.is !== 'car') now.called = called;
    return now;
  }
  const isNew = called.is === 'car' || called.is === 'kind' || (called.is === 'make' ? !isOne : isOne === false || (isOne === undefined && isAmongNames));
  if (isNew) return called.is === 'maybe' && isOne === false ? another() : { called, readings: [], isEmpty: true };
  now.called ??= called;
  return now;
}

/** 'Civic' and '2012 Honda Civic', or 'Honda' and 'Honda Civic' */
function isAlike(one: Called, other: Called): boolean {
  if (one.is === 'car' && other.is === 'car') return isSameCar(one.name, other.name);
  const [make, car] = one.is === 'make' ? [one, other] : [other, one];
  if (make.is === 'make' && car.is === 'car') return readName(car.name).make?.toLowerCase() === make.name.toLowerCase();
  return one.name.toLowerCase() === other.name.toLowerCase();
}

/** A few hundred miles are a slip of the pen, and hardly anybody drives more than 300 of them every day. */
const [SLIP, TRIP, A_DAY] = [800, 2400, 480];
/** So many readings are enough to compare. */
const ENOUGH = 40;

/** Whether one odometer can have said all of it. `undefined` if there is nothing to compare. */
export function canBeOne(some: readonly Reading[], others: readonly Reading[]): boolean | undefined {
  if (some.length === 0 || others.length === 0) return undefined;
  const step = Math.ceil(some.length / ENOUGH);
  const few = some.filter((_, index) => index % step === 0);
  const isOdd = (one: Reading) => {
    let [before, after]: (Reading | undefined)[] = [];
    for (const other of others) {
      if (other.on <= one.on && (!before || other.on > before.on)) before = other;
      if (other.on >= one.on && (!after || other.on < after.on)) after = other;
    }
    return (before && !canFollow(before, one)) || (after && !canFollow(one, after));
  };
  return few.filter(isOdd).length * 2 <= few.length;
}

function canFollow(before: Reading, after: Reading): boolean {
  // Only the month is known.
  const loose = [before, after].filter(({ on }) => on.length < 10).length * 15;
  const [from, to] = [before, after].map(({ on }) => (on.length < 10 ? `${on}-15` : on)) as [string, string];
  const driven = after.km - before.km;
  return driven >= -SLIP - loose * A_DAY && driven <= TRIP + (Math.abs(daysBetween(from, to)) + loose) * A_DAY;
}
