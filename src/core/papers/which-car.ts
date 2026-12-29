import { papers } from '../papers.ts';
import type { Stand } from '../mileage.ts';
import type { CarNow } from '../now.ts';
import type { Listed, Visit } from './paper.ts';

/** Finds out which car a paper is about, so that the owner doesn't have to say it. */
/** What a paper gives away about its car. */
export interface Traces {
  vinEnd?: string | undefined;
  named?: {
    year?: string | undefined;
    make?: string | undefined;
    model?: string | undefined;
  } | undefined;
  /** Its name can't be misread. */
  isClear?: boolean;
  /** What the odometer showed. */
  stands: readonly Stand[];
  days: readonly string[];
  /** Ids of the cars whose log tells of it already. */
  inLogOf?: readonly string[];
}
export interface WhichCar {
  ask: 'car';
  /** Ids, the likeliest first. */
  choices: string[];
  /** The car on the paper, if it is none of these: '2012 Honda CR-V' */
  other?: string;
}
/** By the ids of the cars, or the names of those that aren't in the log yet. */
type VinEnds = Map<string, Set<string>>;
/** `inView` is the car on whose page the paper came in. */
export const carFor: (traces: Traces, cars: readonly CarNow[], inView?: string, ends?: Readonly<VinEnds>) => {
  car: CarNow;
} | WhichCar = papers.of('papers/which-car', 'carFor');
export const tracesOf: ({ vinEnd, car, on, odometer }: Pick<Visit, 'vinEnd' | 'car' | 'on' | 'odometer'>) => Traces = papers.of('papers/which-car', 'tracesOf');
/** What a spreadsheet says about the one car that it calls by this name. */
export const tracesIn: (entries: readonly Listed[], name: string | undefined) => Traces = papers.of('papers/which-car', 'tracesIn');
