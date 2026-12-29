import { mock, type TestContext } from 'node:test';
import { carNow, type CarNow } from '../src/core/now.ts';
import { waitingOn, withoutOpen, type Waiting } from '../src/core/papers/file-paper.ts';
import type { Answers } from '../src/core/papers/filing.ts';
import { aboutFor } from '../src/core/papers/matters.ts';
import { packed } from '../src/core/papers/pieces.ts';
import { carsIn, changed, entriesOf, newPaper, only, papersIn, type CarRecord, type Entry, type EntryKind, type EntryOf, type Filled, type GloveboxRecord, type Paper, type Piece, type Todo } from '../src/core/records.ts';
import { drop, keep, tick, type OfCar } from '../src/web/actions.ts';
import { entriesFrom, removeEntry, removePapers, written } from '../src/web/log/changes.ts';
import type { Say } from '../src/web/parts.tsx';
import { InboxInMemory } from '../src/web/scan/inbox.ts';
import { Intake } from '../src/web/scan/intake.ts';
import { openFile, type OpenFile } from '../src/web/scan/open.ts';
import { Shelf } from '../src/web/shelf.ts';
import { TODAY } from './log.ts';

/** Pretend receipts, a pretend camera for them, and Glovebox with an open page. */

export const SHOPS = {
  dusty: ['DUSTY’S 10-MINUTE LUBE', '1420 Mission Road, Tucson, AZ 85713', '(520) 555-0142'],
  lopez: ['LOPEZ & DAUGHTER AUTO REPAIR', '2214 Harbor Avenue, Tucson, AZ 85705', '(520) 555-0117'],
  rim: ['RIM COUNTRY TIRE', '901 Speedway, Tucson, AZ 85719', '(520) 555-0163'],
  earl: ['EARL’S GARAGE', '88 Depot Street, Benson, AZ 85602', '(520) 555-0188'],
} as const;

export interface Told {
  shop?: keyof typeof SHOPS;
  /** '2026-03-14' */
  on: string;
  number?: string;
  /** As it stands on the receipt: '2008 Pontiac Torrent' */
  car?: string;
  miles?: number;
  /** What was done, with its price. */
  lines: readonly (readonly [what: string, price: number])[];
  advice?: string;
  is?: 'Invoice' | 'ESTIMATE';
}

const row = (left: string, right: string | number = '') => left.padEnd(48) + (typeof right === 'number' ? right.toFixed(2).padStart(8) : right);
const inDigits = (on: string) => on.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1');
export const sumOf = ({ lines }: Pick<Told, 'lines'>): number => Math.round(lines.reduce((sum, [, price]) => sum + price, 0) * 108.7) / 100;

const headOf = ({ shop = 'dusty', on, number, car, miles, is = 'Invoice' }: Told, page = '') => [
  ...SHOPS[shop], '',
  row(number ? `${is} ${number}${page}` : is === 'ESTIMATE' ? `ESTIMATE${page}` : page.trim(), `Date ${inDigits(on)}`),
  row(car ?? '', miles === undefined ? '' : `Odometer ${miles.toLocaleString('en-US')}`), '',
];
const endOf = (told: Told) => {
  const [net, sum] = [told.lines.reduce((all, [, price]) => all + price, 0), sumOf(told)];
  const total = told.is === 'ESTIMATE' ? 'ESTIMATE TOTAL' : 'TOTAL';
  return ['', row('Subtotal', net), row('Tax', sum - net), row(total, `$${sum.toFixed(2)}`.padStart(8)), ...(told.is === 'ESTIMATE' ? ['This is an estimate only. No work has been done.'] : []), ...(told.advice ? ['', told.advice] : [])];
};

/** The text of a receipt on one page. */
export const receipt = (told: Told): string => [...headOf(told), ...told.lines.map(([what, price]) => row(what, price)), ...endOf(told)].join('\n');

/** The same on two pages. The second one has neither the day nor the car. */
export function inTwo(told: Told, first = Math.ceil(told.lines.length / 2)): [string, string] {
  const rows = told.lines.map(([what, price]) => row(what, price));
  return [
    [...headOf(told, '    Page 1 of 2'), ...rows.slice(0, first), row('', 'Continued on next page')].join('\n'),
    [SHOPS[told.shop ?? 'dusty'][0], `${told.is ?? 'Invoice'} ${told.number}    Page 2 of 2`, '', ...rows.slice(first), ...endOf(told)].join('\n'),
  ];
}

/** The camera photographs texts, so what is on a photo is what is in its file. `clear` is how well it can be read, from 0 to 1. */
export const photo = (name: string, text: string, clear = 0.97): File => new File([`clear ${clear}\n${text}`], name);
export const pdf = (name: string, ...pages: string[]): File => new File([pages.join('\f')], name);

export async function openPaper(file: File): Promise<OpenFile> {
  const isPdf = file.name.endsWith('.pdf');
  if (file.size === 0 || !(isPdf || file.name.endsWith('.jpg'))) return openFile(file);
  const text = await file.text();
  const { hash } = await openFile(new File([text], 'all.txt'));
  const type = isPdf ? 'application/pdf' : 'image/jpeg';
  const [, clear = '1', its = text] = /^clear ([\d.]+)\n(.*)$/s.exec(text) ?? [];
  const pages = await Promise.all((isPdf ? text.split('\f') : [its]).map(async (page, index) => {
    const pieces = (await piecesIn(page)).map((piece) => ({ ...piece, page: index, ...(!isPdf && { sure: Math.min(piece.sure ?? 1, Number(clear)) }) }));
    return { words: async () => (isPdf ? pieces : null), draw: async () => ({ pieces, close() {} }) as unknown as ImageBitmap };
  }));
  return { name: file.name, type, hash, pages, sheets: [], keep: async () => ({ file, type }), preview: async () => undefined, close() {} };
}

export const readPhoto = async (picture: ImageBitmap, page: number) => ({ pieces: (picture as unknown as { pieces: Piece[] }).pieces.map((piece) => ({ ...piece, page })), turned: 0 as const });

/** Two receipts next to each other on one photo. */
export const beside = (left: string, right: string): string => `${left}\v${right}`;

/** What the reader makes of a page with this text. What has a ¿ in it is hard to read. */
export async function piecesIn(text: string): Promise<Piece[]> {
  const halves = text.split('\v');
  const read = async (half: string) => (half.trim() ? (await (await openFile(new File([half], 'page.txt'))).pages[0]!.words())! : []);
  const lying = (piece: Piece, index: number) => ({ ...piece, x: (piece.x + index) / halves.length, width: piece.width / halves.length });
  return (await Promise.all(halves.map(read))).flatMap((pieces, index) => pieces.map((piece) => lying(piece.text.includes('¿') ? { ...piece, text: piece.text.replace('¿', ''), sure: 0.3 } : piece, index)));
}

let second = 0;

/** A paper that is in the log. Each gets a second of its own. */
export async function paperOf(car: CarRecord, pages: string | readonly string[], filled: Partial<Paper> = {}): Promise<Paper> {
  const texts = [pages].flat();
  const pieces = (await Promise.all(texts.map(piecesIn))).flatMap((its, page) => its.map((piece) => ({ ...piece, page, sure: piece.sure ?? 0.97 })));
  second += 1;
  return newPaper(car.id, { by: 'owner', name: `${second}.jpg`, type: 'image/jpeg', hash: `hash-${second}`, pages: texts.length, read: packed(pieces), ...filled }, new Date(Date.UTC(2026, 11, 20, 12, 0, second)));
}

export const today = (car: CarRecord, ...records: GloveboxRecord[]): CarNow => carNow(car, [car, ...records], 'us', TODAY);
export const about = aboutFor([], 'us', TODAY, 'en-US');

export interface Heard {
  text: string;
  undo?: (() => void) | undefined;
  /** It was added to the message that is there. */
  also: boolean;
}

/** When it is in the tests. The clock stands still until something happens, so nobody waits for anything. */
const NOON = new Date(2026, 11, 27, 12).getTime();
let isStopped = false;

export function stopClock(t: Pick<TestContext, 'after'>): void {
  if (isStopped) return;
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOON });
  isStopped = true;
  t.after(() => {
    mock.timers.reset();
    isStopped = false;
  });
}

/** Glovebox with an open page, and all that its owner does there. Whatever somebody does takes over a second. */
export async function openBox(t: Pick<TestContext, 'after'>, records: readonly GloveboxRecord[], given: Partial<ConstructorParameters<typeof Intake>[0]> = {}) {
  stopClock(t);
  const shelf = given.shelf ?? new Shelf();
  if (records.length > 0) await shelf.save(...records);
  const inbox = given.inbox ?? new InboxInMemory();
  const intake = new Intake({ shelf, inbox, open: openPaper, read: readPhoto, ...given });
  const heard: Heard[] = [];
  /** The message that is there, as `App.tsx` puts it together. */
  let message: { text: string; undos: (() => void)[] } = { text: '', undos: [] };
  const say = (also: boolean): Say => (text, undo) => {
    heard.push({ text, undo, also });
    message = also && message.text ? { text: `${message.text} ${text}`, undos: [...(undo ? [undo] : []), ...message.undos] } : { text, undos: undo ? [undo] : [] };
  };
  t.after(intake.start(say(false), say(true)));

  const all = () => shelf.state().records ?? [];
  const now = (car: Pick<CarRecord, 'id'>) => carNow(carsIn(all()).find(({ id }) => id === car.id)!, all(), 'us', TODAY);
  const props = (id: string): OfCar => ({ now: now({ id }), demo: false, units: 'us', shelf, say: say(false) });
  /** Lets time pass and everything come to its end. */
  const later = async (ms = 1500) => {
    mock.timers.tick(ms);
    await intake.look();
    await intake.isFor([], '');
  };
  const act = async (action: () => unknown) => {
    await later();
    await action();
    await later(500);
  };
  await later();
  return {
    shelf, inbox, intake, heard, all, now, later, act,
    last: () => message.text,
    canUndo: () => message.undos.length > 0,
    undo: () => act(async () => {
      const { undos } = message;
      message = { text: '', undos: [] };
      for (const undo of undos) {
        undo();
        await intake.isFor([], '');
      }
    }),
    entries: <K extends EntryKind>(kind: K, car?: CarRecord): EntryOf<K>[] => carsIn(all()).filter(({ id }) => !car || id === car.id).flatMap(({ id }) => only(entriesOf(all(), id), kind)) as Entry[] as EntryOf<K>[],
    papers: () => only(all(), 'paper'),
    /** What waits for its owner on the papers of a car. */
    waiting: (car: CarRecord): Waiting[] => now(car).waiting.flatMap((paper) => waitingOn(paper, now(car), aboutFor(all(), 'us', TODAY, 'en-US'), new Date())),
    questions: () => intake.state().stuck.map(({ why }) => why.is),
    left: async () => (await inbox.list()).map(({ name }) => name),

    add: (files: File | readonly File[], how?: Parameters<Intake['add']>[1]) => act(() => intake.add([files].flat(), how)),
    isFor: (car: CarRecord, stuck = intake.state().stuck[0]!) => act(() => intake.isFor([stuck.id], car.id)),
    leaveOut: (stuck = intake.state().stuck[0]!) => act(() => intake.leaveOut(stuck.id)),
    settle: (waiting: Waiting, answers: Answers) => act(() => intake.settle(waiting, answers)),
    move: (paper: Paper, car: CarRecord) => act(() => intake.move(paper, car.id)),
    takeApart: (paper: Paper) => act(() => intake.takeApart(paper)),
    /** “Just keep it”, see `onlyKept` in `Asks.tsx`. */
    justKeep: (waiting: Waiting) => act(() => {
      const left = withoutOpen(waiting, new Date(), true);
      const { entries } = now({ id: waiting.papers[0]!.car });
      const isInLog = ({ id }: Paper) => entries.some((entry) => papersIn(entry).includes(id));
      const kept = left.some(({ open }) => open) ? left : (left.length > 0 ? left : waiting.papers).map((paper) => (isInLog(paper) ? paper : changed(paper, { kept: true })));
      keep(props(waiting.papers[0]!.car), 'It’s kept, and nothing went into the log.', ...kept);
    }),
    /** With the form, which only has its own fields. */
    edit: <E extends Entry>(entry: E, changes: Partial<E>) => act(() => keep(props(entry.car), 'Saved.', written(entry.kind, now({ id: entry.car }), entry, { ...inForm(entry), ...changes } as unknown as Omit<Filled<EntryKind>, 'by'>))),
    write: <K extends EntryKind>(car: CarRecord, kind: K, filled: Omit<Filled<K>, 'by'>) => act(() => keep(props(car.id), 'Saved.', written(kind, now(car), undefined, filled))),
    remove: (entry: Entry) => act(() => removeEntry(props(entry.car), entry)),
    removePaper: (paper: Paper, withEntries = false) => act(() => removePapers(props(paper.car), [paper], withEntries ? entriesFrom([paper], now({ id: paper.car }).entries) : [])),
    tick: (todo: Todo) => act(() => tick(props(todo.car), todo)),
    buy: (todo: Todo) => act(() => keep(props(todo.car), `Bought: ${todo.text}`, changed(todo, { done: TODAY }))),
    takeOff: (todo: Todo) => act(() => drop(props(todo.car), `Off your list: ${todo.text}`, todo)),
    /** What somebody else does to the log, such as Claude. Nobody says anything about it. */
    others: (...saved: GloveboxRecord[]) => act(() => shelf.save(...saved)),
  };
}

export type Box = Awaited<ReturnType<typeof openBox>>;

function inForm(entry: Entry): object {
  const { version: _, kind: __, id: ___, at: ____, car: _____, by: ______, auto: _______, papers: ________, buy: _________, ...fields } = entry as Todo;
  return fields;
}
