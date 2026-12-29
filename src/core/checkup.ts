import { runCheckUp as run } from './live-core.ts';
import type { Link } from './elm.ts';
import type { CheckUp } from './records.ts';

export type Stage = 'adapter' | 'car' | 'codes' | 'readings';
export interface CheckUpOptions {
  car: string;
  pretend: boolean;
  /** `part` runs from 0 to 1 within a stage. */
  onProgress?: (stage: Stage, part: number) => void;
  signal?: AbortSignal;
  at?: Date;
  /** How long to watch the live readings, in milliseconds. */
  watch?: number;
}
/** Reads everything once and gives back the record to keep. Sends nothing that changes the car. */
export const runCheckUp: (link: Link, options: CheckUpOptions) => Promise<CheckUp> = run;
