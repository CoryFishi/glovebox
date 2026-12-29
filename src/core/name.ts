import { core } from './core.ts';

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
/** What its owner calls it. That is what stands on its plate and over its page. */
export const titleOf: ({ name, nickname }: {
  name: string;
  nickname?: string | undefined;
}) => string = core.of('name', 'titleOf');
/** Its title in two lines: '2008 Pontiac' and 'Torrent', or '2008 Pontiac Torrent' and 'Betsy'. */
export const madeOf: ({ name, nickname }: {
  name: string;
  nickname?: string | undefined;
}) => {
  made: string;
  model: string;
} = core.of('name', 'madeOf');
export const readName: (name: string) => CarName = core.of('name', 'readName');
/** A name for a car out of what a paper prints in capitals: '2012', 'HONDA', 'CR-V EX' */
export const nameFrom: ({ year, make, model }: {
  year?: string | undefined;
  make?: string | undefined;
  model?: string | undefined;
}) => string = core.of('name', 'nameFrom');
/** Another car of the same year and model has the end of its VIN in its name: '2022 Toyota Camry …5900' */
export const withEnd: (name: string, vinEnd: string) => string = core.of('name', 'withEnd');
export const withoutEnd: (name: string) => string = core.of('name', 'withoutEnd');
/** What stands on its plate if it hangs next to the others: 'CAMRY', 'CAMRY ’22' or 'CAMRY …5900' */
export const plateAmong: (name: string, all: readonly string[]) => string = core.of('name', 'plateAmong');
/** The first year something can have happened to it. Many cars are sold the year before their model year. */
export const firstYear: (name: string) => number | undefined = core.of('name', 'firstYear');
/** A car in the middle of a sentence. */
export const theCar: (name: string) => string = core.of('name', 'theCar');
/**
 * The same for somebody who knows which one is meant: 'the Torrent', or 'the 2008 Torrent' if there is another one.
 * `all` are the names that it could be mixed up with, its own among them.
 */
export const theModel: (name: string, all?: readonly string[]) => string = core.of('name', 'theModel');
