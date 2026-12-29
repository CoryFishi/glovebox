import { core } from './core.ts';

/**
 * What Glovebox remembers. Every record is one small JSON file, readable by
 * people and by other programs. Measurements are always stored in metric units.
 */
interface Base { version: 1; id: string; at: string }

export interface CodeRecord {
  code: string;
  /** The computer that reported it: '7E8', or '10' on cars with long addresses. */
  computer: string;
}

export interface Sampled { average: number; low: number; high: number }

export interface Money { amount: number; currency: string }

/** For entries that came from a paper. */
interface Filed {
  /** Ids of the papers behind it: the receipt, the invoice, a photo. */
  papers?: string[] | undefined;
  /**
   * Glovebox filled this in from a paper by itself, and the owner hasn't looked it over yet. `unsure` names the fields
   * that weren't clear on the paper. `touched` means that the owner has had a hand in it, for example with an answer, so
   * another photo of the paper doesn't make it anew.
   */
  auto?: { unsure?: string[] | undefined; touched?: boolean | undefined } | undefined;
}

export interface CarRecord extends Base {
  kind: 'car';
  name: string;
  /** What its owner calls it, such as 'Betsy'. `name` keeps saying what it is. */
  nickname?: string | undefined;
  /** The last four characters of the VIN, enough to notice a mix-up. */
  vinEnd: string | null;
  pretend?: boolean | undefined;
  /** How the owner has it drawn. Any words are let through, so a body added later doesn't make older programs drop the car. */
  looks?: { body: string; engine: string; paint: string; electric?: boolean | undefined; power?: string | undefined } | undefined;
}

export interface CheckUp extends Base {
  kind: 'check-up';
  car: string;
  pretend: boolean;
  vinEnd: string | null;
  adapter: string;
  protocol: string;
  standard: 'classic' | 'newer';
  /** Software numbers of the car's computers. They change when a shop updates one. */
  software: string[];
  warningLight: boolean | null;
  /** How many codes the car says it has stored, to catch any that got lost on the way. */
  codeCount: number | null;
  codes: { stored: CodeRecord[] | null; pending: CodeRecord[] | null; permanent: CodeRecord[] | null };
  /** What the engine was doing when a code was stored. */
  freezeFrame: { code: string; readings: Record<string, number> } | null;
  /** The car's self-tests: true is finished, false still has to run. */
  selfTests: Record<string, boolean> | null;
  engine: 'off' | 'idling' | 'running' | 'driving' | 'on and off' | 'unknown';
  warm: boolean | null;
  readings: Record<string, Sampled>;
  /** The conversation with the car, so a bug can be found later. The VIN is left out. */
  log: string[];
}

export interface Note extends Base, Filed {
  kind: 'note';
  car: string;
  text: string;
  by: 'owner' | 'claude';
  /** Only in a note that was changed later or came from a paper. Without it, `at` says it. */
  on?: string | undefined;
}

/**
 * What all entries of the logbook share. `at` is when they were last changed, so
 * the newer one wins when two devices differ. `on` is the day it happened.
 */
interface Logged extends Base, Filed { car: string; by: 'owner' | 'claude'; on: string; odometer?: number | undefined }

/** Something that was done to the car. */
export interface Work extends Logged {
  kind: 'work';
  /** Ids from jobs.ts. Unknown ones are kept, because a newer version may have added them. */
  jobs: string[];
  /** In the owner's words, for what no job stands for or to say it more exactly. */
  title?: string | undefined;
  /** Ids from places.ts, for what no job stands for. */
  places?: string[] | undefined;
  doneBy?: 'owner' | 'shop' | undefined;
  shop?: string | undefined;
  cost?: Money | undefined;
  /** 'Mobil 1 5W-30, filter PF47' */
  parts?: string | undefined;
  text?: string | undefined;
  /** Ids of the `noticed` entries it took care of. */
  fixes?: string[] | undefined;
}

/** Something the owner heard, saw, smelled or felt. */
export interface NoticedEntry extends Logged {
  kind: 'noticed';
  /** Id from symptoms.ts. */
  symptom?: string | undefined;
  places?: string[] | undefined;
  text?: string | undefined;
  /** Causes that were checked and are not it, in the words of symptoms.ts. */
  ruledOut?: string[] | undefined;
  /** Missing for as long as it goes on. */
  over?: { on: string; how: 'fixed' | 'went away'; text?: string | undefined } | undefined;
}

/** The car's own display asked for service. */
export interface Asked extends Logged {
  kind: 'asked';
  /** What it showed, in the codes of the car's model: 'A' and '1', or 'oil'. */
  codes: string[];
  /** The owner says it is taken care of. Without it, the work in the log decides. */
  over?: string | undefined;
}

export interface Fuel extends Logged {
  kind: 'fuel';
  liters: number;
  /** Up to the top. Only from one full tank to the next can the fuel economy be told. */
  full: boolean;
  cost?: Money | undefined;
  text?: string | undefined;
}

export interface Mileage extends Logged { kind: 'mileage'; odometer: number }

export interface Todo extends Base, Filed {
  kind: 'to-do';
  car: string;
  by: 'owner' | 'claude';
  text: string;
  /** Id from jobs.ts. */
  job?: string | undefined;
  /** Whichever comes first. */
  due?: { on?: string | undefined; odometer?: number | undefined } | undefined;
  done?: string | undefined;
  /** It stands on the shopping list. `supply` is an id from finder/supplies.ts, `fits` what the store has to be asked for ('ACDelco PF47') and, once it is bought, what the receipt calls it. */
  buy?: { supply?: string | undefined; fits?: string | undefined } | undefined;
}

export interface Every { km?: number | undefined; months?: number | undefined }

/** What the owner told about the car and its care. One per car. */
export interface Plan extends Base {
  kind: 'plan';
  car: string;
  /** Id of an engine in the car's model, for models that came with several. */
  engine?: string | undefined;
  /** 'hard' is what manuals call severe: short trips, towing, dust, mountains or heavy city traffic. */
  use?: 'normal' | 'hard' | undefined;
  /** Since when the car is on the road. Its model year counts if this is missing. */
  since?: string | undefined;
  /**
   * By id from jobs.ts. `off`: this car doesn't need it. `unknown`: nobody knows
   * when it was last done, so it is due until the log says otherwise.
   */
  jobs?: Record<string, { off?: boolean | undefined; unknown?: boolean | undefined; every?: Every | undefined }> | undefined;
  /** Suggestions the owner doesn't want to see for now, by their id. */
  later?: Record<string, { on?: string | undefined; odometer?: number | undefined }> | undefined;
  /** What was checked and is not the cause of a fault the car reports, by the id of the problem. `on` is the last day something was added. */
  checked?: Record<string, { on: string; fine: string[] }> | undefined;
}

/**
 * A receipt, an invoice or another file about the car. The file itself lies next to this record, see `paperPath`. What
 * it says about the car is in entries of their own, which name it in `papers`.
 */
export interface Paper extends Base {
  kind: 'paper';
  car: string;
  by: 'owner' | 'claude';
  /** What the file was called before. */
  name?: string | undefined;
  /** 'image/webp', 'application/pdf' or 'text/csv'. Any words are let through, for what a later version may keep. */
  type: string;
  /** The start of the SHA-256 of the file as it came in, to know it again. A photo is kept smaller than it came. */
  hash: string;
  pages?: number | undefined;
  /** How far each page has to be turned clockwise to stand upright: 0, 90, 180 or 270. Missing if they all do. */
  turned?: number[] | undefined;
  /** Missing if nobody has tried to read it, and empty if nothing could be read. One line for each piece, see papers/pieces.ts. */
  read?: string[] | undefined;
  /** Its first page very small, as a data address. */
  preview?: string | undefined;
  /** The owner wants it kept although no entry belongs to it. */
  kept?: boolean | undefined;
  /** Id of the paper with the first page, if every page of an invoice has a photo of its own, or if one page has several. */
  with?: string | undefined;
  /** Its owner has taken it apart from another one, so the number on it doesn't tell its entry. */
  apart?: boolean | undefined;
  /**
   * Only for a file with several receipts in it. Where those begin that nobody has made an entry from yet: the page,
   * counted from 0, and after the point how many others come before it on that page. `[0, 0.1, 2]` are two on the first
   * page and one on the third. Other entries can name the paper already.
   */
  open?: number[] | undefined;
}

export type GloveboxRecord = CarRecord | CheckUp | Note | Work | NoticedEntry | Asked | Fuel | Mileage | Todo | Plan | Paper;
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
export type CodeList = keyof CheckUp['codes'];


/** '2008 Pontiac Torrent' becomes '2008-pontiac-torrent', the same on every device. */
export const carId: (name: string) => string = core.of('records', 'carId');
export const newCar: (name: string, at?: Date) => CarRecord = core.of('records', 'newCar');
export const newNote: (car: string, text: string, by: Note['by'], at?: Date) => Note = core.of('records', 'newNote');
/** What has to be filled in for an entry. The rest follows from the car and the moment. */
export type Filled<K extends EntryKind> = Omit<EntryOf<K>, 'version' | 'kind' | 'id' | 'at' | 'car'>;
/** Two entries of one kind need different seconds, or they would share an id. `freeMoment` finds one. */
export const newEntry: <K extends EntryKind>(kind: K, car: string, filled: Filled<K>, at?: Date) => EntryOf<K> = core.of('records', 'newEntry');
export const newPaper: (car: string, filled: Omit<Paper, 'version' | 'kind' | 'id' | 'at' | 'car'>, at?: Date) => Paper = core.of('records', 'newPaper');
const firstFree: (records: readonly { id: string }[], kind: EntryKind | 'paper', car: string, at: Date, step: number) => Date = core.of('records', 'freeMoment');
/** The first moment from `at` on, in steps of so many seconds, that no record of this kind has taken yet. */
export function freeMoment(records: readonly { id: string }[], kind: EntryKind | 'paper', car: string, at = new Date(), step = 1): Date {
  const free = firstFree(records, kind, car, at, step);
  return free.getTime() === at.getTime() ? at : free;
}
const later: (record: GloveboxRecord, changes: object, at?: Date) => GloveboxRecord = core.of('records', 'changed');
/** The same record with other content. It always counts as newer than what it was, even if a clock runs behind. */
export const changed = <R extends GloveboxRecord>(record: R, changes: Partial<R>, at?: Date): R =>
  // A field that is taken out stays there as `undefined`, which can't travel.
  ({ ...record, ...changes, at: later(record, {}, at).at });
/** When it came in, in milliseconds. `at` moves on with every change. */
export const cameIn: ({ id }: {
  id: string;
}) => number = core.of('records', 'cameIn');
export const recordId: (car: string, kind: EntryKind | 'paper', at: Date) => string = core.of('records', 'recordId');
/** Papers go in here, next to the cars, until Glovebox has filed them. Scanners and phones may put them there by themselves. */
export const INBOX = "Inbox";
/** Files of papers that were deleted, so that it can be taken back. The desktop app empties it into the Recycle Bin. */
export const REMOVED = ".removed";
/** Windows takes 'inbox' and 'Inbox' for the same folder. */
export const isInbox: (name: string) => boolean = core.of('records', 'isInbox');
/** What other programs put down for a moment, and what Windows hides. */
export const isPassing: (name: string) => boolean = core.of('records', 'isPassing');
/** Whether a folder next to the cars can be one of them. */
export const isCarFolder: (name: string) => boolean = core.of('records', 'isCarFolder');
/** Where a record lives inside the Glovebox folder. */
export const filePath: ({ id }: Pick<GloveboxRecord, 'id'>) => [folder: string, file: string] = core.of('records', 'filePath');
/** Where the file of a paper lives inside the Glovebox folder: next to its record. */
export const paperPath: ({ id, type }: Pick<Paper, 'id' | 'type'>) => [folder: string, file: string] = core.of('records', 'paperPath');
/** Whether a file is one of Glovebox's own, or what a sync program made of one: 'plan (conflicted copy).json'. */
export const isRecordFile: (name: string) => boolean = core.of('records', 'isRecordFile');
/**
 * `null` if it isn't a record. What a newer Glovebox has added to one stays in it,
 * because the next change here would take it out of the file.
 */
export const parseRecord: (json: unknown) => GloveboxRecord | null = core.of('records', 'parseRecord');
/** What a newer Glovebox has added to a record. Whoever puts the record together anew has to take it along. */
export const unknownIn: (record: GloveboxRecord) => object = core.of('records', 'unknownIn');
/**
 * Adds records to others. The same record from two devices counts once. If the
 * two differ, the newer one wins.
 */
export const merge: (mine: GloveboxRecord[], theirs: GloveboxRecord[]) => GloveboxRecord[] = core.of('records', 'merge');
export const isReal = (record: GloveboxRecord): boolean => !('pretend' in record && record.pretend);
/**
 * Whether a check-up fits the car it was started for. It is easy to be on the
 * wrong car's page, and the end of the VIN gives that away.
 */
export const ownerOf: (vinEnd: string | null, car: CarRecord, cars: CarRecord[]) => {
  fits: boolean;
  other: CarRecord | null;
} = core.of('records', 'ownerOf');
/** The day an entry is about: '2026-12-27', or less if the owner knew no more. */
export const happenedOn: (entry: Entry) => string = core.of('records', 'happenedOn');
export const carsIn: (records: GloveboxRecord[]) => CarRecord[] = core.of('records', 'carsIn');
/** Everything about one car, newest first. */
export const entriesOf: (records: GloveboxRecord[], car: string) => Entry[] = core.of('records', 'entriesOf');
/** Ids of the papers an entry came from. */
export const papersIn = (entry: Entry): readonly string[] => ('papers' in entry && entry.papers) || [];
type RecordOf<K extends GloveboxRecord['kind']> = Extract<GloveboxRecord, {
  kind: K;
}>;
/** The records of one kind, in the order they came in. */
export const only = <K extends GloveboxRecord['kind']>(records: readonly GloveboxRecord[], kind: K): RecordOf<K>[] =>
  records.filter((record): record is RecordOf<K> => record.kind === kind);
export const checkUpsOf: (records: GloveboxRecord[], car: string) => CheckUp[] = core.of('records', 'checkUpsOf');
