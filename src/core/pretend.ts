import { pretendLink as link } from './live-core.ts';
import type { Standard } from './car.ts';
import type { Link } from './elm.ts';

/** A car that exists only in memory, for the demo and the tests. */
export interface PretendCar {
  /** The adapter's number for the car's network: 6 is CAN with short addresses, 7 with long ones. */
  protocol: '1' | '6' | '7';
  standard: Standard;
  vin: string;
  software: string[];
  light: boolean;
  codes: {
    stored: string[];
    pending: string[];
    permanent: string[];
  };
  /** The self-tests as the car sends them: which it has, and which aren't finished. */
  tests: [number, number, number];
  freezeFrame?: {
    code: string;
    values: Values;
  };
  /** At the plug, as the adapter measures it. */
  volts: number;
  values: Values;
}
/** Live values by their number, in metric units: steady, or an average and how far it swings. */
export type Values = Partial<Record<number, number | [average: number, swing: number]>>;
/**
 * An adapter with a car on the other end. It behaves like the real thing where
 * that matters: it repeats what it is told until asked not to, sends its text
 * in small pieces, and splits long messages the way cars do.
 */
export const pretendLink: (car: PretendCar, { delay }?: {
  delay?: number | undefined;
}) => Link = link;
