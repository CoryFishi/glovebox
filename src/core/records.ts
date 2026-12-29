import * as z from 'zod/mini';
import { dayOf } from './days.ts';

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

/** A day as the owner remembers it: '2026-12-27', or only '2026-12' or '2026'. See days.ts. */
const day = z.string().check(z.regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/));
/** In kilometers. */
const odometer = z.number().check(z.minimum(0));
const money = z.object({ amount: z.number(), currency: z.string().check(z.length(3)) });
const words = (most: number) => z.string().check(z.minLength(1), z.maxLength(most));
const writer = z.enum(['owner', 'claude']);

/** For entries that came from a paper. */
const filed = {
  /** Ids of the papers behind it: the receipt, the invoice, a photo. */
  papers: z.optional(z.array(z.string())),
  /**
   * Glovebox filled this in from a paper by itself, and the owner hasn't looked it over yet. `unsure` names the fields
   * that weren't clear on the paper. `touched` means that the owner has had a hand in it, for example with an answer, so
   * another photo of the paper doesn't make it anew.
   */
  auto: z.optional(z.object({ unsure: z.optional(z.array(z.string())), touched: z.optional(z.boolean()) })),
};

export const carSchema = z.object({
  ...base,
  kind: z.literal('car'),
  name: z.string().check(z.minLength(1), z.maxLength(80)),
  /** What its owner calls it, such as 'Betsy'. `name` keeps saying what it is. */
  nickname: z.optional(z.string().check(z.minLength(1), z.maxLength(40))),
  /** The last four characters of the VIN, enough to notice a mix-up. */
  vinEnd: z.nullable(z.string().check(z.maxLength(4))),
  pretend: z.optional(z.boolean()),
  /** How the owner has it drawn. Any words are let through, so a body added later doesn't make older programs drop the car. */
  looks: z.optional(z.object({ body: z.string(), engine: z.string(), paint: z.string(), electric: z.optional(z.boolean()), power: z.optional(z.string()) })),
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
  text: words(2000),
  by: writer,
  /** Only in a note that was changed later or came from a paper. Without it, `at` says it. */
  on: z.optional(day),
  ...filed,
});

/**
 * What all entries of the logbook share. `at` is when they were last changed, so
 * the newer one wins when two devices differ. `on` is the day it happened.
 */
const logged = { ...base, car: z.string(), by: writer, on: day, odometer: z.optional(odometer), ...filed };

/** Something that was done to the car. */
export const workSchema = z.object({
  ...logged,
  kind: z.literal('work'),
  /** Ids from jobs.ts. Unknown ones are kept, because a newer version may have added them. */
  jobs: z.array(z.string()),
  /** In the owner's words, for what no job stands for or to say it more exactly. */
  title: z.optional(words(120)),
  /** Ids from places.ts, for what no job stands for. */
  places: z.optional(z.array(z.string())),
  doneBy: z.optional(z.enum(['owner', 'shop'])),
  shop: z.optional(words(120)),
  cost: z.optional(money),
  /** 'Mobil 1 5W-30, filter PF47' */
  parts: z.optional(words(500)),
  text: z.optional(words(2000)),
  /** Ids of the `noticed` entries it took care of. */
  fixes: z.optional(z.array(z.string())),
});

/** Something the owner heard, saw, smelled or felt. */
export const noticedSchema = z.object({
  ...logged,
  kind: z.literal('noticed'),
  /** Id from symptoms.ts. */
  symptom: z.optional(z.string()),
  places: z.optional(z.array(z.string())),
  text: z.optional(words(2000)),
  /** Causes that were checked and are not it, in the words of symptoms.ts. */
  ruledOut: z.optional(z.array(words(200))),
  /** Missing for as long as it goes on. */
  over: z.optional(z.object({ on: day, how: z.enum(['fixed', 'went away']), text: z.optional(words(500)) })),
});

/** The car's own display asked for service. */
export const askedSchema = z.object({
  ...logged,
  kind: z.literal('asked'),
  /** What it showed, in the codes of the car's model: 'A' and '1', or 'oil'. */
  codes: z.array(z.string()).check(z.minLength(1)),
  /** The owner says it is taken care of. Without it, the work in the log decides. */
  over: z.optional(day),
});

export const fuelSchema = z.object({
  ...logged,
  kind: z.literal('fuel'),
  liters: z.number().check(z.positive()),
  /** Up to the top. Only from one full tank to the next can the fuel economy be told. */
  full: z.boolean(),
  cost: z.optional(money),
  text: z.optional(words(500)),
});

export const mileageSchema = z.object({ ...logged, kind: z.literal('mileage'), odometer });

export const todoSchema = z.object({
  ...base,
  kind: z.literal('to-do'),
  car: z.string(),
  by: writer,
  text: words(500),
  /** Id from jobs.ts. */
  job: z.optional(z.string()),
  /** Whichever comes first. */
  due: z.optional(z.object({ on: z.optional(day), odometer: z.optional(odometer) })),
  done: z.optional(day),
  /** It stands on the shopping list. `supply` is an id from finder/supplies.ts, `fits` what the store has to be asked for ('ACDelco PF47') and, once it is bought, what the receipt calls it. */
  buy: z.optional(z.object({ supply: z.optional(z.string()), fits: z.optional(words(200)) })),
  ...filed,
});

const every = z.object({ km: z.optional(z.number().check(z.positive())), months: z.optional(z.number().check(z.positive())) });

/** What the owner told about the car and its care. One per car. */
export const planSchema = z.object({
  ...base,
  kind: z.literal('plan'),
  car: z.string(),
  /** Id of an engine in the car's model, for models that came with several. */
  engine: z.optional(z.string()),
  /** 'hard' is what manuals call severe: short trips, towing, dust, mountains or heavy city traffic. */
  use: z.optional(z.enum(['normal', 'hard'])),
  /** Since when the car is on the road. Its model year counts if this is missing. */
  since: z.optional(day),
  /**
   * By id from jobs.ts. `off`: this car doesn't need it. `unknown`: nobody knows
   * when it was last done, so it is due until the log says otherwise.
   */
  jobs: z.optional(z.record(z.string(), z.object({ off: z.optional(z.boolean()), unknown: z.optional(z.boolean()), every: z.optional(every) }))),
  /** Suggestions the owner doesn't want to see for now, by their id. */
  later: z.optional(z.record(z.string(), z.object({ on: z.optional(day), odometer: z.optional(odometer) }))),
  /** What was checked and is not the cause of a fault the car reports, by the id of the problem. `on` is the last day something was added. */
  checked: z.optional(z.record(z.string(), z.object({ on: day, fine: z.array(words(200)) }))),
});

/**
 * A receipt, an invoice or another file about the car. The file itself lies next to this record, see `paperPath`. What
 * it says about the car is in entries of their own, which name it in `papers`.
 */
export const paperSchema = z.object({
  ...base,
  kind: z.literal('paper'),
  car: z.string(),
  by: writer,
  /** What the file was called before. */
  name: z.optional(words(200)),
  /** 'image/webp', 'application/pdf' or 'text/csv'. Any words are let through, for what a later version may keep. */
  type: words(100),
  /** The start of the SHA-256 of the file as it came in, to know it again. A photo is kept smaller than it came. */
  hash: words(64),
  pages: z.optional(z.number()),
  /** How far each page has to be turned clockwise to stand upright: 0, 90, 180 or 270. Missing if they all do. */
  turned: z.optional(z.array(z.number())),
  /** Missing if nobody has tried to read it, and empty if nothing could be read. One line for each piece, see papers/pieces.ts. */
  read: z.optional(z.array(z.string())),
  /** Its first page very small, as a data address. */
  preview: z.optional(z.string()),
  /** The owner wants it kept although no entry belongs to it. */
  kept: z.optional(z.boolean()),
  /** Id of the paper with the first page, if every page of an invoice has a photo of its own, or if one page has several. */
  with: z.optional(z.string()),
  /** Its owner has taken it apart from another one, so the number on it doesn't tell its entry. */
  apart: z.optional(z.boolean()),
  /**
   * Only for a file with several receipts in it. Where those begin that nobody has made an entry from yet: the page,
   * counted from 0, and after the point how many others come before it on that page. `[0, 0.1, 2]` are two on the first
   * page and one on the third. Other entries can name the paper already.
   */
  open: z.optional(z.array(z.number())),
});

export const recordSchema = z.discriminatedUnion('kind', [
  carSchema, checkUpSchema, noteSchema, workSchema, noticedSchema, askedSchema, fuelSchema, mileageSchema, todoSchema, planSchema, paperSchema,
]);

export type CarRecord = z.infer<typeof carSchema>;
export type CheckUp = z.infer<typeof checkUpSchema>;
export type Note = z.infer<typeof noteSchema>;
export type Work = z.infer<typeof workSchema>;
export type NoticedEntry = z.infer<typeof noticedSchema>;
export type Asked = z.infer<typeof askedSchema>;
export type Fuel = z.infer<typeof fuelSchema>;
export type Mileage = z.infer<typeof mileageSchema>;
export type Todo = z.infer<typeof todoSchema>;
export type Plan = z.infer<typeof planSchema>;
export type Paper = z.infer<typeof paperSchema>;
export type GloveboxRecord = z.infer<typeof recordSchema>;
/** Some words that stand together on a paper. Their box is in shares of the upright page, from its top left corner. */
export interface Piece {
  text: string;
  /** Counted from 0. */
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** How sure the text recognition was, from 0 to 1. Missing where the words were in the file. */
  sure?: number | undefined;
}
/** Everything that happened to a car or is planned for it. */
export type Entry = Exclude<GloveboxRecord, CarRecord | Paper>;
export type EntryKind = Entry['kind'];
export type EntryOf<K extends EntryKind> = Extract<Entry, { kind: K }>;
export type Money = z.infer<typeof money>;
export type Every = z.infer<typeof every>;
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
  return isInbox(id) ? `${id}-car` : id || 'car';
}

const stamp = (at: string) => at.replace(/\.\d+/, '').replace(/[-:]/g, '');

export function newCar(name: string, at = new Date()): CarRecord {
  return { version: 1, kind: 'car', id: carId(name), at: at.toISOString(), name: name.trim(), vinEnd: null };
}

export function newNote(car: string, text: string, by: Note['by'], at = new Date()): Note {
  return newEntry('note', car, { text: text.trim(), by }, at);
}

/** What has to be filled in for an entry. The rest follows from the car and the moment. */
export type Filled<K extends EntryKind> = Omit<EntryOf<K>, 'version' | 'kind' | 'id' | 'at' | 'car'>;

/** Two entries of one kind need different seconds, or they would share an id. `freeMoment` finds one. */
export function newEntry<K extends EntryKind>(kind: K, car: string, filled: Filled<K>, at = new Date()): EntryOf<K> {
  return { version: 1, kind, id: recordId(car, kind, at), at: at.toISOString(), car, ...filled } as unknown as EntryOf<K>;
}

export function newPaper(car: string, filled: Omit<Paper, 'version' | 'kind' | 'id' | 'at' | 'car'>, at = new Date()): Paper {
  return { version: 1, kind: 'paper', id: recordId(car, 'paper', at), at: at.toISOString(), car, ...filled };
}

/** The first moment from `at` on, in steps of so many seconds, that no record of this kind has taken yet. */
export function freeMoment(records: readonly { id: string }[], kind: EntryKind | 'paper', car: string, at = new Date(), step = 1): Date {
  const taken = new Set(records.map(({ id }) => id));
  let free = at;
  while (kind !== 'plan' && taken.has(recordId(car, kind, free))) free = new Date(free.getTime() + step * 1000);
  return free;
}

/** The same record with other content. It always counts as newer than what it was, even if a clock runs behind. */
export function changed<R extends GloveboxRecord>(record: R, changes: Partial<R>, at = new Date()): R {
  const now = new Date(Math.max(at.getTime(), Date.parse(record.at) + 1));
  return { ...record, ...changes, at: now.toISOString() };
}

/** When it came in, in milliseconds. `at` moves on with every change. */
export const cameIn = ({ id }: { id: string }): number => Date.parse(id.replace(/^.*\/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-.*$/, '$1-$2-$3T$4:$5:$6Z'));

export function recordId(car: string, kind: EntryKind | 'paper', at: Date): string {
  return kind === 'plan' ? `${car}/plan` : `${car}/${stamp(at.toISOString())}-${kind}`;
}

/** Papers go in here, next to the cars, until Glovebox has filed them. Scanners and phones may put them there by themselves. */
export const INBOX = 'Inbox';
/** Files of papers that were deleted, so that it can be taken back. The desktop app empties it into the Recycle Bin. */
export const REMOVED = '.removed';
/** Windows takes 'inbox' and 'Inbox' for the same folder. */
export const isInbox = (name: string): boolean => name.toLowerCase() === INBOX.toLowerCase();
/** What other programs put down for a moment, and what Windows hides. */
export const isPassing = (name: string): boolean => /^(\.|~|thumbs\.db$|desktop\.ini$)|\.(tmp|part|partial|crdownload|download|lnk)$/i.test(name);
/** Whether a folder next to the cars can be one of them. */
export const isCarFolder = (name: string): boolean => !name.startsWith('.') && !isInbox(name);

/** Where a record lives inside the Glovebox folder. */
export function filePath({ id }: Pick<GloveboxRecord, 'id'>): [folder: string, file: string] {
  const [folder = 'car', file = 'car'] = id.split('/');
  return [safe(folder), `${safe(file)}.json`];
}

const ENDINGS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'text/csv': 'csv', 'text/plain': 'txt', 'text/html': 'html', 'message/rfc822': 'eml',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/** Where the file of a paper lives inside the Glovebox folder: next to its record. */
export function paperPath({ id, type }: Pick<Paper, 'id' | 'type'>): [folder: string, file: string] {
  const [folder, file] = filePath({ id });
  return [folder, besides(file, type)];
}

/** The file of a paper whose record is in this one. */
export const besides = (record: string, type: string): string => record.replace(/json$/, ENDINGS[type] ?? 'bin');

/** Whether a file is one of Glovebox's own, or what a sync program made of one: 'plan (conflicted copy).json'. */
export const isRecordFile = (name: string): boolean => /^(car|plan|\d{8}T\d{6}Z-[a-z-]+)\b.*\.json$/.test(name);

const safe = (part: string) => part.replace(/[^A-Za-z0-9-]/g, '-').slice(0, 80) || 'car';

/**
 * `null` if it isn't a record. What a newer Glovebox has added to one stays in it,
 * because the next change here would take it out of the file.
 */
export function parseRecord(json: unknown): GloveboxRecord | null {
  return recordSchema.safeParse(json).success ? (json as GloveboxRecord) : null;
}

/** What a newer Glovebox has added to a record. Whoever puts the record together anew has to take it along. */
export function unknownIn(record: GloveboxRecord): object {
  const known = recordSchema.parse(record);
  return Object.fromEntries(Object.entries(record).filter(([name]) => !(name in known)));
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

export const isReal = (record: GloveboxRecord): boolean => !('pretend' in record && record.pretend);

/**
 * Whether a check-up fits the car it was started for. It is easy to be on the
 * wrong car's page, and the end of the VIN gives that away.
 */
export function ownerOf(vinEnd: string | null, car: CarRecord, cars: CarRecord[]): { fits: boolean; other: CarRecord | null } {
  if (vinEnd === null) return { fits: true, other: null };
  const other = cars.find(({ id, vinEnd: known }) => id !== car.id && known === vinEnd) ?? null;
  return { fits: !other && (car.vinEnd === null || car.vinEnd === vinEnd), other };
}

/** The day an entry is about: '2026-12-27', or less if the owner knew no more. */
export function happenedOn(entry: Entry): string {
  if ('on' in entry && entry.on) return entry.on;
  return entry.kind === 'to-do' && entry.done ? entry.done : dayOf(entry.at);
}

/** Of two entries from one day, the one that was made later comes first. */
const newestFirst = (a: Entry, b: Entry) => happenedOn(b).localeCompare(happenedOn(a)) || b.id.localeCompare(a.id);

export const carsIn = (records: GloveboxRecord[]): CarRecord[] =>
  records.filter((record) => record.kind === 'car').sort((a, b) => a.name.localeCompare(b.name));

/** Everything about one car, newest first. */
export const entriesOf = (records: GloveboxRecord[], car: string): Entry[] =>
  records.filter((record) => record.kind !== 'car' && record.kind !== 'paper').filter((record) => record.car === car).sort(newestFirst);

/** The papers of one car, the last one that came in first. */
export const papersOf = (records: readonly GloveboxRecord[], car: string): Paper[] =>
  records.filter((record) => record.kind === 'paper').filter((record) => record.car === car).sort((a, b) => b.id.localeCompare(a.id));

/** Ids of the papers an entry came from. */
export const papersIn = (entry: Entry): readonly string[] => ('papers' in entry && entry.papers) || [];

type RecordOf<K extends GloveboxRecord['kind']> = Extract<GloveboxRecord, { kind: K }>;

/** The records of one kind, in the order they came in. */
export const only = <K extends GloveboxRecord['kind']>(records: readonly GloveboxRecord[], kind: K): RecordOf<K>[] =>
  records.filter((record): record is RecordOf<K> => record.kind === kind);

export const checkUpsOf = (records: GloveboxRecord[], car: string): CheckUp[] => only(entriesOf(records, car), 'check-up');

export const notesOf = (records: GloveboxRecord[], car: string): Note[] => only(entriesOf(records, car), 'note');
