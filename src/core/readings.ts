import { core } from './core.ts';

export type Unit = '°C' | '%' | 'rpm' | 'km/h' | 'km' | 'kPa' | 'fuel kPa' | 'g/s' | 'V' | '°' | 's' | 'min' | 'λ' | 'L/h' | '';
export interface Reading {
  id: string;
  pid: number;
  /** How many bytes the car sends for it. */
  bytes: number;
  name: string;
  unit: Unit;
  group: Group;
  decode(a: number, b: number, c: number, d: number): number;
  /** Doesn't move during a check-up, so one look is enough. */
  once?: true;
  /** A sensor that swings all the time: its lowest and highest say more than its average. */
  swings?: true;
  /**
  * How far the average has to move between two check-ups before it is worth
  * mentioning. Rules of thumb, chosen to stay quiet about normal scatter.
  * Readings without one are shown but never called out.
  */
  notable?: {
    by: number;
  } | {
    percent: number;
    atLeast: number;
  };
}
export type Group = 'Fuel mixture' | 'Engine' | 'Air and fuel supply' | 'Exhaust' | 'Electrical' | 'Counters';
/**
 * The standard readings Glovebox asks for, in the order it shows them. The
 * numbers and formulas come from SAE J1979 and are the same on every car.
 */
export const READINGS: Reading[] = core.constant('readings', 'READINGS');
export const decodeReading: (reading: Reading, data: number[] | null) => number | null = core.of('readings', 'decodeReading');
/** Every reading once, in display order, including the adapter's own. */
export const SHOWN: {
  id: string;
  name: string;
  unit: Unit;
  group: Group;
  swings?: true;
  notable?: Reading['notable'];
}[] = core.constant('readings', 'SHOWN');
/** The self-tests a car runs while driving, from the four status bytes. */
export const decodeReadiness: (data: number[]) => {
  light: boolean;
  count: number;
  tests: Record<string, boolean>;
} | null = core.of('readings', 'decodeReadiness');
