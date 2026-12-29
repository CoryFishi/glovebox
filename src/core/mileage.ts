import { core } from './core.ts';
import type { Entry } from './records.ts';

/** Where the odometer stood on a day, read by the owner or told by the car. */
export interface Stand {
  on: string;
  km: number;
}
export interface MileageNow {
  /** Newest first. */
  stands: Stand[];
  last: Stand | null;
  /** What it should be today. `null` if nobody ever told. */
  now: number | null;
  /** Kilometers a day. */
  pace: number;
  /** Too little is known for a pace of its own, so it is what people usually drive. */
  assumed: boolean;
}
/** What readings say about a car: those that can all be true, and what comes between them. */
export type Driving = Pick<MileageNow, 'stands' | 'pace' | 'assumed'>;
/** `entries` are one car's, newest first. */
export const mileageOf: (entries: readonly Entry[], today: string) => MileageNow = core.of('mileage', 'mileageOf');
/** Where it stood on a day, worked out from the readings around it. */
export const kmOn: ({ stands, pace }: Driving, day: string) => number | null = core.of('mileage', 'kmOn');
/** The reading that makes a new one unlikely, or `null` if it fits. */
export const contradicts: ({ stands }: Pick<MileageNow, 'stands'>, { on, km }: Stand) => Stand | null = core.of('mileage', 'contradicts');
