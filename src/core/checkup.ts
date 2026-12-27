import { Car } from './car.ts';
import { toCode } from './codes.ts';
import { CarError, Elm, type Link } from './elm.ts';
import { toHex, type Answer } from './frames.ts';
import { decodeReading, decodeReadiness, PLUG_VOLTAGE, READINGS } from './readings.ts';
import { recordId, type CheckUp, type CodeRecord } from './records.ts';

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

const FEWEST_ROUNDS = 3;
const MOST_ROUNDS = 8;
const WARM = 75;
const MOVING = 3;
const FASTEST_IDLE = 1300;
/** Tells which oxygen sensors the voltages 14 to 1B belong to. Without it they can't be named. */
const SENSOR_LAYOUT = 0x13;

/** Reads everything once and gives back the record to keep. Sends nothing that changes the car. */
export async function runCheckUp(link: Link, options: CheckUpOptions): Promise<CheckUp> {
  const { onProgress = () => {}, signal } = options;
  const elm = new Elm(link);
  const stop = () => void link.close();
  signal?.addEventListener('abort', stop, { once: true });
  try {
    signal?.throwIfAborted();
    onProgress('adapter', 0);
    const car = await Car.open(elm);
    onProgress('car', 0);
    await car.find();
    const vinEnd = await readVinEnd(car);
    const software = await readSoftware(car);

    onProgress('codes', 0);
    const status = await readStatus(car);
    const stored = await readCodes(car, 'stored');
    const pending = await readCodes(car, 'pending');
    const permanent = await readCodes(car, 'permanent');
    onProgress('codes', 0.5);
    const freezeFrame = stored?.length || pending?.length ? await readFreezeFrame(car) : null;

    const samples = await watchReadings(car, options.watch ?? 15_000, (part) => onProgress('readings', part));
    await car.close();

    const at = options.at ?? new Date();
    const readings: CheckUp['readings'] = {};
    for (const [id, values] of samples) {
      readings[id] = { average: round(mean(values)), low: round(Math.min(...values)), high: round(Math.max(...values)) };
    }
    const coolant = readings.coolant?.average;
    return {
      version: 1,
      kind: 'check-up',
      id: recordId(options.car, 'check-up', at),
      at: at.toISOString(),
      car: options.car,
      pretend: options.pretend,
      vinEnd,
      adapter: car.adapter,
      protocol: car.protocol,
      standard: car.standard,
      software,
      warningLight: status?.light ?? null,
      codeCount: status?.count ?? null,
      codes: { stored, pending, permanent },
      freezeFrame,
      selfTests: status?.tests ?? null,
      engine: engineState(samples.get('rpm') ?? [], samples.get('speed') ?? []),
      warm: coolant === undefined ? null : coolant >= WARM,
      readings,
      log: elm.log,
    };
  } catch (error) {
    await link.close().catch(() => {});
    const known = signal?.aborted ? new CarError('cancelled') : error;
    if (known instanceof CarError) known.log = elm.log;
    throw known;
  } finally {
    signal?.removeEventListener('abort', stop);
  }
}

async function readStatus(car: Car) {
  const all = (await car.readAll(0x01)).map(({ data }) => decodeReadiness(data)).filter((status) => status !== null);
  if (all.length === 0) return null;
  const tests: Record<string, boolean> = {};
  for (const status of all) {
    for (const [name, done] of Object.entries(status.tests)) tests[name] = (tests[name] ?? true) && done;
  }
  return {
    light: all.some(({ light }) => light),
    count: all.reduce((sum, { count }) => sum + count, 0),
    tests,
  };
}

const CLASSIC_LIST = { stored: '03', pending: '07', permanent: '0A' };
/** All fault classes first. A strict computer may only accept class 1, the emissions ones. */
const NEWER_LIST = {
  stored: ['19423308FF', '1942330802'],
  pending: ['19423304FF', '1942330402'],
  permanent: ['195533'],
};

/** `null` if the car didn't answer, which must never be mistaken for "no codes". */
async function readCodes(car: Car, list: keyof typeof CLASSIC_LIST): Promise<CodeRecord[] | null> {
  let answers: Answer[] = [];
  if (car.standard === 'classic') {
    answers = await car.ask(CLASSIC_LIST[list], 6000);
    // Before CAN, a computer without codes was allowed to stay silent.
    if (answers.length === 0) return car.isCan || list === 'permanent' ? null : [];
  } else {
    for (const question of NEWER_LIST[list]) {
      answers = await car.ask(question, 6000);
      if (answers.length > 0) break;
    }
    if (answers.length === 0) return null;
  }

  const found = new Map<string, CodeRecord>();
  for (const { computer, data } of answers) {
    const names = car.standard === 'newer' ? newerCodes(data, list) : classicCodes(car.isCan ? data.slice(1) : data);
    for (const code of names) found.set(`${computer} ${code}`, { code, computer });
  }
  return [...found.values()];
}

function classicCodes(data: number[]): string[] {
  const codes: string[] = [];
  for (let i = 0; i + 1 < data.length; i += 2) {
    const [high = 0, low = 0] = data.slice(i, i + 2);
    if (high || low) codes.push(toCode(high, low));
  }
  return codes;
}

/**
 * The newer standard sends a short header, then each code with a third byte
 * for the kind of failure and one for its status. In the stored and pending
 * lists a severity byte comes before each code.
 */
function newerCodes(data: number[], list: keyof typeof CLASSIC_LIST): string[] {
  const [header, size, start] = list === 'permanent' ? [3, 4, 0] : [4, 5, 1];
  const format = data[header - 1];
  const hasFailureType = format === 0x00 || format === 0x04;
  const codes: string[] = [];
  for (let i = header; i + size <= data.length; i += size) {
    const [high = 0, low = 0, failure = 0] = data.slice(i + start, i + start + 3);
    if (!high && !low) continue;
    codes.push(toCode(high, low) + (hasFailureType && failure ? `-${toHex(failure)}` : ''));
  }
  return codes;
}

async function readFreezeFrame(car: Car): Promise<CheckUp['freezeFrame']> {
  // The newer standard keeps one per code, in a form Glovebox can't read yet.
  if (car.standard === 'newer') return null;
  const ofEngine = (answers: Answer[]) => answers.find(({ computer }) => computer === car.engine)?.data ?? null;
  const [high = 0, low = 0] = ofEngine(await car.ask('020200')) ?? [];
  if (!high && !low) return null;
  const readings: Record<string, number> = {};
  for (const reading of READINGS) {
    if (reading.once || reading.swings || !car.offers(reading.pid)) continue;
    const value = decodeReading(reading, ofEngine(await car.ask(`02${toHex(reading.pid)}00`)));
    if (value !== null) readings[reading.id] = round(value);
  }
  return { code: toCode(high, low), readings };
}

async function watchReadings(car: Car, watch: number, onPart: (part: number) => void) {
  const samples = new Map<string, number[]>();
  const add = (id: string, value: number | null) => {
    if (value !== null && Number.isFinite(value)) samples.set(id, [...(samples.get(id) ?? []), value]);
  };
  const taken = new Set<string>();
  const wanted = READINGS.filter((reading) => {
    if (!car.offers(reading.pid) || taken.has(reading.id)) return false;
    if (reading.swings && !car.offers(SENSOR_LAYOUT)) return false;
    taken.add(reading.id);
    return true;
  });

  const start = Date.now();
  const timePart = () => (Date.now() - start) / Math.max(watch, 1);
  for (let round = 0; round < MOST_ROUNDS; round++) {
    if (round >= FEWEST_ROUNDS && timePart() >= 1) break;
    const now = round === 0 ? wanted : wanted.filter(({ once }) => !once);
    for (const [index, reading] of now.entries()) {
      const rounds = round + index / now.length;
      onPart(Math.min(1, Math.max(rounds / MOST_ROUNDS, Math.min(timePart(), rounds / FEWEST_ROUNDS))));
      add(reading.id, decodeReading(reading, await car.read(reading.pid)));
    }
    if (samples.size === 0) throw new CarError('no-car');
    const [volts = ''] = await car.elm.send('ATRV');
    add(PLUG_VOLTAGE.id, Number.parseFloat(volts));
    car.elm.quiet = true;
  }
  car.elm.quiet = false;
  return samples;
}

function engineState(rpm: number[], speed: number[]): CheckUp['engine'] {
  if (rpm.length === 0) return 'unknown';
  if (speed.some((value) => value > MOVING)) return 'driving';
  const turning = rpm.filter((value) => value > 0).length;
  if (turning === 0) return 'off';
  // Hybrids start and stop their engine by themselves.
  if (turning < rpm.length) return 'on and off';
  return mean(rpm) <= FASTEST_IDLE ? 'idling' : 'running';
}

async function readVinEnd(car: Car): Promise<string | null> {
  const texts = textsOf(car, await car.info(0x02, true));
  const vin = (texts.get(car.engine) ?? [...texts.values()][0] ?? '').replace(/[^A-Z0-9]/g, '');
  return vin.length >= 17 ? vin.slice(0, 17).slice(-4) : null;
}

async function readSoftware(car: Car): Promise<string[]> {
  const found = new Set<string>();
  for (const text of textsOf(car, await car.info(0x04)).values()) {
    // Up to 16 characters each, filled up with zeros.
    for (const part of text.split(/[^ -~]+/)) {
      for (const number of part.match(/.{1,16}/g) ?? []) if (number.trim().length >= 4) found.add(number.trim());
    }
  }
  return [...found].sort();
}

/** What each computer said, as text. Classic answers start with a counter, and before CAN they come in numbered pieces. */
function textsOf(car: Car, answers: Answer[]): Map<string, string> {
  const pieces = new Map<string, number[][]>();
  for (const { computer, data } of answers) pieces.set(computer, [...(pieces.get(computer) ?? []), data]);
  const counter = car.standard === 'classic' ? 1 : 0;
  return new Map(
    [...pieces].map(([computer, parts]) => {
      if (counter) parts.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
      return [computer, String.fromCharCode(...parts.flatMap((data) => data.slice(counter)))];
    }),
  );
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const round = (value: number) => Math.round(value * 1000) / 1000;
