import * as z from 'zod/mini';

/**
 * What Glovebox remembers. Every record is one small JSON file, readable by
 * people and by other programs. Measurements are always stored in metric units.
 */

const base = { version: z.literal(1), id: z.string(), at: z.string() };

const code = z.object({
  code: z.string(),
  /** The computer that reported it: '7E8', or '10' on cars with long addresses. */
  computer: z.string(),
});
/** `null` means the car didn't answer the question, which is not the same as "no codes". */
const codes = z.nullable(z.array(code));

const sampled = z.object({ average: z.number(), low: z.number(), high: z.number() });

export const carSchema = z.object({
  ...base,
  kind: z.literal('car'),
  name: z.string().check(z.minLength(1), z.maxLength(80)),
  /** The last four characters of the VIN, enough to notice a mix-up. */
  vinEnd: z.nullable(z.string().check(z.maxLength(4))),
  pretend: z.optional(z.boolean()),
});

export const checkUpSchema = z.object({
  ...base,
  kind: z.literal('check-up'),
  car: z.string(),
  pretend: z.boolean(),
  vinEnd: z.nullable(z.string().check(z.maxLength(4))),
  adapter: z.string(),
  protocol: z.string(),
  standard: z.enum(['classic', 'newer']),
  /** Software numbers of the car's computers. They change when a shop updates one. */
  software: z.array(z.string()),
  warningLight: z.nullable(z.boolean()),
  /** How many codes the car says it has stored, to catch any that got lost on the way. */
  codeCount: z.nullable(z.number()),
  codes: z.object({ stored: codes, pending: codes, permanent: codes }),
  /** What the engine was doing when a code was stored. */
  freezeFrame: z.nullable(z.object({ code: z.string(), readings: z.record(z.string(), z.number()) })),
  /** The car's self-tests: true is finished, false still has to run. */
  selfTests: z.nullable(z.record(z.string(), z.boolean())),
  engine: z.enum(['off', 'idling', 'running', 'driving', 'on and off', 'unknown']),
  warm: z.nullable(z.boolean()),
  readings: z.record(z.string(), sampled),
  /** The conversation with the car, so a bug can be found later. The VIN is left out. */
  log: z.array(z.string()),
});

export const noteSchema = z.object({
  ...base,
  kind: z.literal('note'),
  car: z.string(),
  text: z.string().check(z.minLength(1), z.maxLength(2000)),
  by: z.enum(['owner', 'claude']),
});

export const recordSchema = z.discriminatedUnion('kind', [carSchema, checkUpSchema, noteSchema]);

export type CarRecord = z.infer<typeof carSchema>;
export type CheckUp = z.infer<typeof checkUpSchema>;
export type Note = z.infer<typeof noteSchema>;
export type GloveboxRecord = z.infer<typeof recordSchema>;
export type Sampled = z.infer<typeof sampled>;
export type CodeRecord = z.infer<typeof code>;
export type CodeList = keyof CheckUp['codes'];

/** '2008 Pontiac Torrent' becomes '2008-pontiac-torrent', the same on every device. */
export function carId(name: string): string {
  const id = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return id || 'car';
}

const stamp = (at: string) => at.replace(/\.\d+/, '').replace(/[-:]/g, '');

export function newCar(name: string, at = new Date()): CarRecord {
  return { version: 1, kind: 'car', id: carId(name), at: at.toISOString(), name: name.trim(), vinEnd: null };
}

export function newNote(car: string, text: string, by: Note['by'], at = new Date()): Note {
  return { version: 1, kind: 'note', id: recordId(car, 'note', at), at: at.toISOString(), car, text: text.trim(), by };
}

export function recordId(car: string, kind: 'check-up' | 'note', at: Date): string {
  return `${car}/${stamp(at.toISOString())}-${kind}`;
}

/** Where a record lives inside the Glovebox folder. */
export function filePath({ id }: Pick<GloveboxRecord, 'id'>): [folder: string, file: string] {
  const [folder = 'car', file = 'car'] = id.split('/');
  return [safe(folder), `${safe(file)}.json`];
}

const safe = (part: string) => part.replace(/[^A-Za-z0-9-]/g, '-').slice(0, 80) || 'car';

export function parseRecord(json: unknown): GloveboxRecord | null {
  const result = recordSchema.safeParse(json);
  return result.success ? result.data : null;
}

/**
 * Adds records to others. The same record from two devices counts once. If the
 * two differ, the newer one wins.
 */
export function merge(mine: GloveboxRecord[], theirs: GloveboxRecord[]): GloveboxRecord[] {
  const all = new Map(mine.map((record) => [record.id, record]));
  for (const record of theirs) {
    const known = all.get(record.id);
    if (!known || record.at > known.at) all.set(record.id, record);
  }
  return [...all.values()];
}

/** All records in one file, for moving them to another device. */
export const packCopy = (records: GloveboxRecord[]): string => `${JSON.stringify({ glovebox: 1, records }, null, 1)}\n`;

/** `null` if the text isn't such a file. Broken and pretend records are left out. */
export function unpackCopy(text: string): GloveboxRecord[] | null {
  let copy: unknown;
  try {
    copy = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof copy !== 'object' || copy === null || !('glovebox' in copy) || !('records' in copy) || !Array.isArray(copy.records)) return null;
  return copy.records.map(parseRecord).filter((record) => record !== null).filter(isReal);
}

export const isReal = (record: GloveboxRecord): boolean => record.kind === 'note' || !record.pretend;

/**
 * Whether a check-up fits the car it was started for. It is easy to be on the
 * wrong car's page, and the end of the VIN gives that away.
 */
export function ownerOf(vinEnd: string | null, car: CarRecord, cars: CarRecord[]): { fits: boolean; other: CarRecord | null } {
  if (vinEnd === null) return { fits: true, other: null };
  const other = cars.find(({ id, vinEnd: known }) => id !== car.id && known === vinEnd) ?? null;
  return { fits: !other && (car.vinEnd === null || car.vinEnd === vinEnd), other };
}

const newestFirst = (a: { at: string }, b: { at: string }) => b.at.localeCompare(a.at);

export const carsIn = (records: GloveboxRecord[]): CarRecord[] =>
  records.filter((record) => record.kind === 'car').sort((a, b) => a.name.localeCompare(b.name));

export const checkUpsOf = (records: GloveboxRecord[], car: string): CheckUp[] =>
  records.filter((record) => record.kind === 'check-up').filter((record) => record.car === car).sort(newestFirst);

export const notesOf = (records: GloveboxRecord[], car: string): Note[] =>
  records.filter((record) => record.kind === 'note').filter((record) => record.car === car).sort(newestFirst);
