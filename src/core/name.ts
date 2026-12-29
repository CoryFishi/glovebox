/** Splits what an owner calls a car, so the interface can set the parts apart. */

export interface CarName {
  /** '2008' */
  year: string | null;
  /** 'Pontiac' */
  make: string | null;
  /** 'Torrent'. The whole name if there is nothing to split. */
  model: string;
  /** What fits on a license plate: 'TORRENT'. Never longer than eight characters. */
  plate: string;
}

const MAKES = [
  'Acura', 'Alfa Romeo', 'AMC', 'Aston Martin', 'Audi', 'Bentley', 'BMW', 'Buick', 'Cadillac', 'Chevrolet', 'Chevy', 'Chrysler', 'Citroën', 'Dacia', 'Daewoo', 'Datsun', 'DeLorean', 'Dodge', 'Eagle',
  'Ferrari', 'Fiat', 'Fisker', 'Ford', 'Genesis', 'Geo', 'GMC', 'Honda', 'Hummer', 'Hyundai', 'Infiniti', 'International', 'Isuzu', 'Jaguar', 'Jeep', 'Kia', 'Lamborghini', 'Land Rover', 'Lexus', 'Lincoln',
  'Lotus', 'Lucid', 'Maserati', 'Mazda', 'McLaren', 'Mercedes-Benz', 'Mercedes', 'Mercury', 'MG', 'Mini', 'Mitsubishi', 'Nissan', 'Oldsmobile', 'Opel', 'Peugeot', 'Plymouth', 'Polestar', 'Pontiac', 'Porsche', 'Ram',
  'Renault', 'Rivian', 'Rolls-Royce', 'Rover', 'Saab', 'Saturn', 'Scion', 'Seat', 'Škoda', 'Skoda', 'Smart', 'Subaru', 'Suzuki', 'Tesla', 'Toyota', 'Vauxhall', 'VinFast', 'Volkswagen', 'Volvo', 'VW',
];

/** What its owner calls it. That is what stands on its plate and over its page. */
export const titleOf = ({ name, nickname }: { name: string; nickname?: string | undefined }): string => nickname ?? name;

/** Its title in two lines: '2008 Pontiac' and 'Torrent', or '2008 Pontiac Torrent' and 'Betsy'. */
export function madeOf({ name, nickname }: { name: string; nickname?: string | undefined }): { made: string; model: string } {
  if (nickname) return { made: name, model: nickname };
  const { year, make, model } = readName(name);
  return { made: [year, make].filter(Boolean).join(' '), model };
}

export function readName(name: string): CarName {
  const text = name.trim().replace(/\s+/g, ' ');
  const [, year = null, rest = ''] = /^((?:19|20)\d\d)?\s*(.*)$/.exec(text) ?? [];
  const make = MAKES.find((known) => rest.toLowerCase().startsWith(`${known.toLowerCase()} `));
  const model = make ? rest.slice(make.length + 1) : rest;
  return { year, make: make ? rest.slice(0, make.length) : null, model: model || text, plate: plateOf(model || text) };
}

/** A name for a car out of what a paper prints in capitals: '2012', 'HONDA', 'CR-V EX' */
export function nameFrom({ year, make = '', model = '' }: { year?: string | undefined; make?: string | undefined; model?: string | undefined }): string {
  const usual = MAKES.find((known) => known.toLowerCase() === make.toLowerCase());
  // Short words and words with digits are usually names such as EX, GT, CR-V or RAV4.
  const calm = (text: string) => text.replace(/[^\s-]+/g, (word) => (/\d/.test(word) || word.length < 4 || word !== word.toUpperCase() ? word : word.charAt(0) + word.slice(1).toLowerCase()));
  return [year, usual ?? calm(make), calm(model)].filter(Boolean).join(' ').slice(0, 80);
}

/** Another car of the same year and model has the end of its VIN in its name: '2022 Toyota Camry …5900' */
export const withEnd = (name: string, vinEnd: string): string => `${withoutEnd(name)} …${vinEnd}`;
export const withoutEnd = (name: string): string => name.replace(END, '');
const END = / …\d{4}$/;

/** What stands on its plate if it hangs next to the others: 'CAMRY', 'CAMRY ’22' or 'CAMRY …5900' */
export function plateAmong(name: string, all: readonly string[]): string {
  const { plate, year } = readName(name);
  if (all.filter((other) => readName(other).plate === plate).length < 2) return plate;
  const end = name.slice(withoutEnd(name).length);
  return end ? plate + end : year ? `${plate} ’${year.slice(2)}` : plate;
}

/** The first year something can have happened to it. Many cars are sold the year before their model year. */
export function firstYear(name: string): number | undefined {
  const { year } = readName(name);
  return year ? Number(year) - 1 : undefined;
}

/** A car in the middle of a sentence. */
export function theCar(name: string): string {
  const { year, make } = readName(name);
  return year || make ? `the ${name}` : name;
}

/**
 * The same for somebody who knows which one is meant: 'the Torrent', or 'the 2008 Torrent' if there is another one.
 * `all` are the names that it could be mixed up with, its own among them.
 */
export function theModel(name: string, all: readonly string[] = []): string {
  const { year, make, model } = readName(name);
  if (!year && !make) return name;
  // Nobody says 'the 2500' or 'the X5' without the make.
  const called = make && !/[a-z]{2}/i.test(model) ? `${make} ${model}` : model;
  const same = all.map((one) => readName(withoutEnd(one))).filter((one) => one.model === model);
  if (same.length < 2) return `the ${called}`;
  return year && same.filter((one) => one.year === year).length === 1 ? `the ${year} ${called}` : theCar(name);
}

/** The socket for the adapter came with the model year 1996. Without a year in its name, nobody knows. */
export function takesAdapter(name: string): boolean {
  const { year } = readName(name);
  return year === null || Number(year) >= 1996;
}

function plateOf(model: string): string {
  const [first = '', ...others] = model.toUpperCase().replace(/[’']/g, '').split(' ');
  let plate = first.slice(0, 8);
  for (const word of others) {
    if (plate.length + 1 + word.length > 8) break;
    plate += ` ${word}`;
  }
  return plate;
}
