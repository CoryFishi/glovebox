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
  notable?: { by: number } | { percent: number; atLeast: number };
}

export type Group = 'Fuel mixture' | 'Engine' | 'Air and fuel supply' | 'Exhaust' | 'Electrical' | 'Counters';

const percent = (a: number) => (a * 100) / 255;
const trim = (a: number) => ((a - 128) * 100) / 128;
const celsius = (a: number) => a - 40;
const word = (a: number, b: number) => a * 256 + b;
const lambda = (a: number, b: number) => word(a, b) / 32768;
const catalyst = (a: number, b: number) => word(a, b) / 10 - 40;

/**
 * The standard readings Glovebox asks for, in the order it shows them. The
 * numbers and formulas come from SAE J1979 and are the same on every car.
 */
export const READINGS: Reading[] = [
  { id: 'long_trim_1', pid: 0x07, bytes: 1, name: 'Long-term fuel trim, bank 1', unit: '%', group: 'Fuel mixture', decode: trim, notable: { by: 5 } },
  { id: 'short_trim_1', pid: 0x06, bytes: 1, name: 'Short-term fuel trim, bank 1', unit: '%', group: 'Fuel mixture', decode: trim, notable: { by: 7 } },
  { id: 'long_trim_2', pid: 0x09, bytes: 1, name: 'Long-term fuel trim, bank 2', unit: '%', group: 'Fuel mixture', decode: trim, notable: { by: 5 } },
  { id: 'short_trim_2', pid: 0x08, bytes: 1, name: 'Short-term fuel trim, bank 2', unit: '%', group: 'Fuel mixture', decode: trim, notable: { by: 7 } },
  { id: 'lambda_1', pid: 0x34, bytes: 4, name: 'Measured mixture, bank 1', unit: 'λ', group: 'Fuel mixture', decode: lambda, notable: { by: 0.05 } },
  { id: 'lambda_1', pid: 0x24, bytes: 4, name: 'Measured mixture, bank 1', unit: 'λ', group: 'Fuel mixture', decode: lambda, notable: { by: 0.05 } },
  { id: 'lambda_wanted', pid: 0x44, bytes: 2, name: 'Wanted mixture', unit: 'λ', group: 'Fuel mixture', decode: lambda },

  { id: 'rpm', pid: 0x0c, bytes: 2, name: 'Engine speed', unit: 'rpm', group: 'Engine', decode: (a, b) => word(a, b) / 4, notable: { by: 150 } },
  { id: 'load', pid: 0x04, bytes: 1, name: 'Engine load', unit: '%', group: 'Engine', decode: percent, notable: { by: 10 } },
  { id: 'coolant', pid: 0x05, bytes: 1, name: 'Coolant temperature', unit: '°C', group: 'Engine', decode: celsius, notable: { by: 10 } },
  { id: 'oil_temperature', pid: 0x5c, bytes: 1, name: 'Oil temperature', unit: '°C', group: 'Engine', decode: celsius },
  { id: 'timing', pid: 0x0e, bytes: 1, name: 'Ignition timing', unit: '°', group: 'Engine', decode: (a) => a / 2 - 64, notable: { by: 8 } },
  { id: 'speed', pid: 0x0d, bytes: 1, name: 'Vehicle speed', unit: 'km/h', group: 'Engine', decode: (a) => a },
  { id: 'run_time', pid: 0x1f, bytes: 2, name: 'Time since engine start', unit: 's', group: 'Engine', decode: word, once: true },

  { id: 'air_flow', pid: 0x10, bytes: 2, name: 'Air flow', unit: 'g/s', group: 'Air and fuel supply', decode: (a, b) => word(a, b) / 100, notable: { percent: 25, atLeast: 0.8 } },
  { id: 'manifold_pressure', pid: 0x0b, bytes: 1, name: 'Intake manifold pressure', unit: 'kPa', group: 'Air and fuel supply', decode: (a) => a, notable: { by: 8 } },
  { id: 'throttle', pid: 0x11, bytes: 1, name: 'Throttle position', unit: '%', group: 'Air and fuel supply', decode: percent, notable: { by: 5 } },
  { id: 'intake_temperature', pid: 0x0f, bytes: 1, name: 'Intake air temperature', unit: '°C', group: 'Air and fuel supply', decode: celsius },
  { id: 'outside_temperature', pid: 0x46, bytes: 1, name: 'Outside temperature', unit: '°C', group: 'Air and fuel supply', decode: celsius, once: true },
  { id: 'outside_pressure', pid: 0x33, bytes: 1, name: 'Outside air pressure', unit: 'kPa', group: 'Air and fuel supply', decode: (a) => a, once: true },
  { id: 'fuel_pressure', pid: 0x0a, bytes: 1, name: 'Fuel pressure', unit: 'fuel kPa', group: 'Air and fuel supply', decode: (a) => a * 3, notable: { percent: 15, atLeast: 20 } },
  { id: 'fuel_rail_pressure', pid: 0x23, bytes: 2, name: 'Fuel rail pressure', unit: 'fuel kPa', group: 'Air and fuel supply', decode: (a, b) => word(a, b) * 10, notable: { percent: 20, atLeast: 500 } },
  { id: 'fuel_rail_pressure', pid: 0x59, bytes: 2, name: 'Fuel rail pressure', unit: 'fuel kPa', group: 'Air and fuel supply', decode: (a, b) => word(a, b) * 10, notable: { percent: 20, atLeast: 500 } },
  { id: 'fuel_rate', pid: 0x5e, bytes: 2, name: 'Fuel use', unit: 'L/h', group: 'Air and fuel supply', decode: (a, b) => word(a, b) / 20 },
  { id: 'fuel_level', pid: 0x2f, bytes: 1, name: 'Fuel level', unit: '%', group: 'Air and fuel supply', decode: percent, once: true },

  { id: 'front_oxygen_1', pid: 0x14, bytes: 2, name: 'Front oxygen sensor, bank 1', unit: 'V', group: 'Exhaust', decode: (a) => a / 200, swings: true },
  { id: 'rear_oxygen_1', pid: 0x15, bytes: 2, name: 'Rear oxygen sensor, bank 1', unit: 'V', group: 'Exhaust', decode: (a) => a / 200, swings: true },
  { id: 'front_oxygen_2', pid: 0x18, bytes: 2, name: 'Front oxygen sensor, bank 2', unit: 'V', group: 'Exhaust', decode: (a) => a / 200, swings: true },
  { id: 'rear_oxygen_2', pid: 0x19, bytes: 2, name: 'Rear oxygen sensor, bank 2', unit: 'V', group: 'Exhaust', decode: (a) => a / 200, swings: true },
  { id: 'catalyst_1', pid: 0x3c, bytes: 2, name: 'Catalytic converter temperature, bank 1', unit: '°C', group: 'Exhaust', decode: catalyst },
  { id: 'catalyst_2', pid: 0x3d, bytes: 2, name: 'Catalytic converter temperature, bank 2', unit: '°C', group: 'Exhaust', decode: catalyst },
  { id: 'recirculation', pid: 0x2c, bytes: 1, name: 'Exhaust gas recirculation', unit: '%', group: 'Exhaust', decode: percent },
  { id: 'purge', pid: 0x2e, bytes: 1, name: 'Fuel vapor purge', unit: '%', group: 'Exhaust', decode: percent },

  { id: 'voltage', pid: 0x42, bytes: 2, name: '12-volt system', unit: 'V', group: 'Electrical', decode: (a, b) => word(a, b) / 1000, notable: { by: 0.6 } },
  { id: 'hybrid_battery', pid: 0x5b, bytes: 1, name: 'Hybrid battery, as the car reports it', unit: '%', group: 'Electrical', decode: percent },

  { id: 'odometer', pid: 0xa6, bytes: 4, name: 'Odometer', unit: 'km', group: 'Counters', decode: (a, b, c, d) => (word(a, b) * 65536 + word(c, d)) / 10, once: true },
  { id: 'distance_with_light', pid: 0x21, bytes: 2, name: 'Driven with the warning light on', unit: 'km', group: 'Counters', decode: word, once: true },
  { id: 'distance_since_clear', pid: 0x31, bytes: 2, name: 'Driven since codes were cleared', unit: 'km', group: 'Counters', decode: word, once: true },
  { id: 'warmups_since_clear', pid: 0x30, bytes: 1, name: 'Warm-ups since codes were cleared', unit: '', group: 'Counters', decode: (a) => a, once: true },
  { id: 'time_since_clear', pid: 0x4e, bytes: 2, name: 'Running time since codes were cleared', unit: 'min', group: 'Counters', decode: word, once: true },
];

/** Measured by the adapter at the plug, so it exists even if the car reports no voltage. */
export const PLUG_VOLTAGE = { id: 'plug_voltage', name: 'Voltage at the plug', unit: 'V', group: 'Electrical' } as const;

export function decodeReading(reading: Reading, data: number[] | null): number | null {
  if (!data || data.length < reading.bytes) return null;
  const [a = 0, b = 0, c = 0, d = 0] = data;
  return reading.decode(a, b, c, d);
}

/** Every reading once, in display order, including the adapter's own. */
export const SHOWN: { id: string; name: string; unit: Unit; group: Group; swings?: true; notable?: Reading['notable'] }[] = (() => {
  const seen = new Set<string>();
  const once = READINGS.filter(({ id }) => !seen.has(id) && seen.add(id));
  const electrical = once.findLastIndex(({ group }) => group === 'Electrical');
  return [...once.slice(0, electrical + 1), PLUG_VOLTAGE, ...once.slice(electrical + 1)];
})();

/** The self-tests a car runs while driving, from the four status bytes. */
export function decodeReadiness(data: number[]): { light: boolean; count: number; tests: Record<string, boolean> } | null {
  if (data.length < 4) return null;
  const [a = 0, b = 0, c = 0, d = 0] = data;
  const tests: Record<string, boolean> = {};
  ['Misfires', 'Fuel system', 'Components'].forEach((name, bit) => {
    if ((b >> bit) & 1) tests[name] = ((b >> (bit + 4)) & 1) === 0;
  });
  const diesel = (b >> 3) & 1;
  const names = diesel
    ? ['Hydrocarbon catalyst', 'NOx treatment', null, 'Boost pressure', null, 'Exhaust sensors', 'Particle filter', 'Exhaust recirculation or valve timing']
    : ['Catalytic converter', 'Heated catalyst', 'Fuel vapor system', 'Secondary air', 'Particle filter', 'Oxygen sensors', 'Oxygen sensor heaters', 'Exhaust recirculation or valve timing'];
  names.forEach((name, bit) => {
    if (name && (c >> bit) & 1) tests[name] = ((d >> bit) & 1) === 0;
  });
  return { light: (a & 0x80) !== 0, count: a & 0x7f, tests };
}
