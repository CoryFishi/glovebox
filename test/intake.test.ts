import assert from 'node:assert/strict';
import { suite, test, type TestContext } from 'node:test';
import { packCopy } from '../src/core/copy.ts';
import { carNow } from '../src/core/now.ts';
import { waitingOn } from '../src/core/papers/file-paper.ts';
import { aboutFor } from '../src/core/papers/matters.ts';
import { isSpreadsheet, XLSX } from '../src/core/papers/file-type.ts';
import { carsIn, changed, entriesOf, newPaper, only, papersIn, parseRecord, type Entry, type GloveboxRecord, type Piece, type Work } from '../src/core/records.ts';
import { zip } from '../src/core/zip.ts';
import { daysOf } from '../src/web/papers/in-words.ts';
import type { Say } from '../src/web/parts.tsx';
import { InboxInMemory } from '../src/web/scan/inbox.ts';
import { Intake } from '../src/web/scan/intake.ts';
import { openFile, type OpenFile } from '../src/web/scan/open.ts';
import { CantRead } from '../src/web/scan/recognize.ts';
import { Shelf } from '../src/web/shelf.ts';
import { civic, entry, miles, TODAY, torrent } from './log.ts';

/** The pretend camera photographs texts. What is on a photo is what is in its file. */
const photo = (name: string, text: string) => new File([text], name);
const openPhoto = async (file: File): Promise<OpenFile> => {
  if (file.name.endsWith('.pdf') && file.size > 0) {
    const all = await Promise.all((await file.text()).split('\f').map((page) => openFile(new File([page], 'page.txt'))));
    const pages = await Promise.all(all.map(async ({ pages: [page] }, index) => ({ words: async () => (await page!.words())!.map((piece) => ({ ...piece, page: index })), draw: page!.draw })));
    return { ...all[0]!, name: file.name, type: 'application/pdf', hash: (await openFile(new File([file], 'all.txt'))).hash, pages, keep: async () => ({ file, type: 'application/pdf' }), preview: async () => undefined };
  }
  if (!file.name.endsWith('.jpg')) return openFile(file);
  const { hash, pages } = await openFile(new File([file], 'photo.txt'));
  const picture = { words: await pages[0]!.words(), close() {} } as unknown as ImageBitmap;
  return { name: file.name, type: 'image/jpeg', hash, pages: [{ words: async () => null, draw: async () => picture }], sheets: [], keep: async () => ({ file, type: 'image/jpeg' }), preview: async () => 'data:image/webp;base64,AAAA', close() {} };
};
const readPhoto = async (picture: ImageBitmap, page: number) => ({ pieces: (picture as unknown as { words: Piece[] }).words.map((piece) => ({ ...piece, page, sure: 0.97 })), turned: 0 as const });

const HEAD = `DUSTY'S 10-MINUTE LUBE
1420 Mission Road, Tucson, AZ 85713
(520) 555-0142
`;
const oilChange = `${HEAD}
Invoice 0118-226093                    Date 03/14/2026
2008 PONTIAC TORRENT 3.4L V6           Odometer 151,204

Conventional oil change 5W-30                     49.99
Oil filter                                         8.49

Subtotal                                          58.48
Tax                                                5.09
TOTAL                                            $63.57
`;
const brakesOfNobody = `EARL'S GARAGE
88 Depot Street, Benson, AZ 85602

Invoice 3318                           Date 05/20/2026

Replace front brake pads                         189.00

TOTAL                                           $189.00
`;
const brakesOf = (car: string) => brakesOfNobody.replace('Invoice 3318', `${car}  Invoice 3318`);
const first = `LOPEZ & DAUGHTER AUTO REPAIR
2214 Harbor Avenue, Tucson, AZ 85705

Invoice 24417          Page 1 of 2     Date 11/21/2025
2008 Pontiac Torrent                   Mileage 148,356

Replace front brake pads                         310.00
Brake pad set, front                              92.40
                                 Continued on next page
`;
const second = `LOPEZ & DAUGHTER AUTO REPAIR
Invoice 24417          Page 2 of 2

Flush brake fluid                                119.00
Brake fluid DOT 3, 2 qt                           17.98

Subtotal                                         539.38
Tax                                               35.71
TOTAL                                           $575.09
`;
const forOilChange = `PARTS BARN
88 Depot Street, Benson, AZ 85602
(520) 555-0177

Date 12/26/2026                        Receipt 40417

Mobil 1 5W-30, 5 qt 383921                        29.99
FRAM Oil Filter PH3614                             6.49

Subtotal                                          36.48
Tax                                                3.17
TOTAL                                            $39.65
`;
const civicTires = `RIM COUNTRY TIRE
901 Speedway, Tucson, AZ 85719

Invoice 1407791206                     Date 12/05/2026
2026 Honda Civic Hybrid                Mileage 11,046

Rotate tires                                      25.00
TOTAL                                            $25.00
`;
/** From a garage where one car looks like the next. */
const ofFleet = (car: string, vinEnd: string, date: string, mileage: string) => `HARBOR FLEET GARAGE
2214 Harbor Avenue, Tucson, AZ 85705

Invoice 88${vinEnd}-${date.slice(0, 2)}                      Date ${date}
${car}                      Mileage ${mileage}
VIN ending in ${vinEnd}

Conventional oil change 0W-20                     49.99
TOTAL                                            $49.99
`;
const list = `Date,Odometer,Service,Cost,Notes
2025-10-02,147000,Oil change,52.10,
2025-04-11,143100,Tire rotation,25.00,
2024-10-20,139800,Oil change,48.75,at home
`;

interface Said { text: string; undo?: (() => void) | undefined; page?: string | undefined; also?: boolean }

/** Glovebox with an open page. `later` waits until it has nothing left to do. */
async function open(t: TestContext, records: GloveboxRecord[], given: Partial<ConstructorParameters<typeof Intake>[0]> = {}) {
  const shelf = given.shelf ?? new Shelf();
  if (records.length > 0) await shelf.save(...records);
  const inbox = given.inbox ?? new InboxInMemory();
  const intake = new Intake({ shelf, inbox, open: openPhoto, read: readPhoto, ...given });
  const said: Said[] = [];
  const say = (also: boolean): Say => (text, undo, see) => void said.push({ text, undo, page: see && 'open' in see ? see.open?.is : see?.page, ...(also && { also }) });
  t.after(intake.start(say(false), say(true)));
  const all = () => shelf.state().records ?? [];
  const later = async (ms = 500) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    // On a busy computer that isn't enough.
    await intake.look();
    await intake.isFor([], '');
  };
  return {
    shelf, inbox, intake, said, later,
    add: async (...files: File[]) => intake.add(files),
    undo: async () => {
      said.at(-1)!.undo!();
      await later();
    },
    entries: (kind?: Entry['kind']) => carsIn(all()).flatMap((car) => entriesOf(all(), car.id)).filter((one) => !kind || one.kind === kind),
    papers: () => only(all(), 'paper'),
    waiting: () => carsIn(all()).flatMap((car) => carNow(car, all(), 'us', TODAY).waiting),
    questions: () => intake.state().stuck.map(({ why }) => why.is),
    left: async () => (await inbox.list()).map(({ name }) => name),
  };
}
const texts = (said: Said[]) => said.map(({ text }) => text);
/** On which days each car had work done. */
const workOf = ({ shelf }: { shelf: Shelf }) =>
  Object.fromEntries(carsIn(shelf.state().records!).map(({ id, name }) => [name, only(entriesOf(shelf.state().records!, id), 'work').map(({ on }) => on).sort()]));

suite('what comes in', { concurrency: true }, () => {
  test('a photo of a receipt is filed by itself, and one Undo takes it back', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('IMG_2031.jpg', oilChange));
    const [work, ...others] = box.entries();
    assert.deepEqual(others, []);
    assert.ok(work?.kind === 'work');
    assert.equal(work.car, torrent.id);
    assert.deepEqual([work.on, work.odometer, work.jobs, work.cost], ['2026-03-14', miles(151_204), ['oil'], { amount: 63.57, currency: 'USD' }]);
    const [paper] = box.papers();
    assert.deepEqual(papersIn(work), [paper!.id]);
    assert.equal(await (await box.shelf.file(paper!))?.text(), oilChange);
    assert.deepEqual(await box.left(), [], 'it is out of the inbox');
    assert.match(texts(box.said).join(), /^Filed for the Torrent: .*Mar 14, 2026, \$63\.57\.$/);
    assert.equal(box.said[0]?.page, 'paper');
    for (const record of box.shelf.state().records!) assert.ok(parseRecord(record));

    await box.undo();
    assert.deepEqual(box.entries(), []);
    assert.deepEqual(box.waiting().map(({ hash }) => hash), [paper!.hash], 'the receipt itself stays');
    assert.match(box.said.at(-1)!.text, /still here/);
  });

  test('a receipt for parts ticks them off the shopping list, even while it asks whether they are in the car', async (t) => {
    const buys = (supply: string, day: string) => entry(torrent, 'to-do', day, { text: `Buy ${supply}`, job: 'oil', buy: { supply } });
    const box = await open(t, [torrent, buys('engine-oil', '2026-12-20'), buys('oil-filter', '2026-12-21'), buys('wiper-blades', '2026-12-22')]);
    const list = () => only(box.entries('to-do'), 'to-do').map(({ buy, done }) => [buy?.supply, buy?.fits, done]).sort();
    const left = [['engine-oil', undefined, undefined], ['oil-filter', undefined, undefined], ['wiper-blades', undefined, undefined]];
    assert.deepEqual(list(), left);

    await box.add(photo('IMG_2050.jpg', forOilChange));
    const bought = [['engine-oil', 'Mobil 1 5W-30, 5 qt 383921', '2026-12-26'], ['oil-filter', 'FRAM Oil Filter PH3614', '2026-12-26'], ['wiper-blades', undefined, undefined]];
    assert.deepEqual(list(), bought);
    assert.match(box.said.at(-1)!.text, /are the parts in the car\? 2 things on the shopping list are ticked off\.$/);
    await box.undo();
    assert.deepEqual(list(), left);

    const again = await open(t, [torrent, buys('engine-oil', '2026-12-20'), buys('oil-filter', '2026-12-21')]);
    await again.add(photo('IMG_2050.jpg', forOilChange));
    const log = carNow(torrent, again.shelf.state().records ?? [], 'us', TODAY);
    const [waiting] = waitingOn(log.waiting[0]!, log, aboutFor([], 'us', TODAY, 'en-US'), new Date());
    await again.intake.settle(waiting!, { jobs: ['oil'], done: true });
    const [work] = only(again.entries('work'), 'work');
    assert.deepEqual([work?.jobs, work?.parts], [['oil'], 'Mobil 1 5W-30, 5 qt 383921; FRAM Oil Filter PH3614']);
    assert.doesNotMatch(again.said.at(-1)!.text, /shopping list/, 'that was told before');
  });

  test('the same receipt again is only found', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('IMG_2031.jpg', oilChange));
    await box.add(photo('IMG_2031 (1).jpg', oilChange));
    assert.equal(box.entries().length, 1);
    assert.equal(box.papers().length, 1);
    assert.deepEqual(await box.left(), []);
    assert.equal(box.said.at(-1)!.text, 'You have this receipt already.');
  });

  test('a receipt that doesn’t say its car asks once, and the answer files it', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('IMG_2040.jpg', brakesOfNobody));
    assert.deepEqual(box.entries(), []);
    assert.deepEqual(box.questions(), ['car']);
    assert.deepEqual(await box.left(), ['IMG_2040.jpg'], 'it waits in the inbox');
    assert.match(box.said.at(-1)!.text, /^Which car is the receipt from .* for\?$/);
    assert.equal(box.said.at(-1)!.undo, undefined);

    await box.intake.isFor([box.intake.state().stuck[0]!.id], torrent.id);
    assert.deepEqual(box.entries().map(({ car, kind }) => [car, kind]), [[torrent.id, 'work']]);
    assert.deepEqual([box.questions(), await box.left()], [[], []]);
  });

  test('with one car there is nothing to ask', async (t) => {
    const box = await open(t, [torrent]);
    await box.add(photo('IMG_2040.jpg', brakesOfNobody));
    assert.deepEqual(box.entries().map(({ kind }) => kind), ['work']);
  });

  test('what comes in on a car’s page is for that car, unless it says something else', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.intake.add([photo('IMG_2040.jpg', brakesOfNobody), photo('IMG_2031.jpg', oilChange)], { car: civic.id });
    assert.deepEqual(box.entries().map(({ car, kind }) => [car, kind]).sort(), [[torrent.id, 'work'], [civic.id, 'work']]);
    assert.match(box.said.at(-1)!.text, /^Filed 2 receipts\.$/);
    await box.undo();
    assert.deepEqual(box.entries(), []);
    assert.equal(box.papers().length, 2);
  });

  test('a spreadsheet goes into the log, and only what is new when it comes in again', async (t) => {
    const box = await open(t, [torrent]);
    await box.add(new File([list], 'maintenance.csv'));
    assert.equal(box.entries().length, 3);
    assert.equal(box.said.at(-1)!.text, 'Added 3 entries from “maintenance.csv”.');
    await box.add(new File([`${list}2026-01-30,150100,Oil change,55.00,\n`], 'maintenance.csv'));
    assert.equal(box.entries().length, 4);
    assert.match(box.said.at(-1)!.text, /^Added 1 entry from “maintenance\.csv”\. 3 were there already\.$/);
    await box.undo();
    assert.equal(box.entries().length, 3);
    await box.add(new File([list], 'maintenance.csv'));
    assert.equal(box.entries().length, 3);
    assert.equal(box.papers().length, 1);
    assert.equal(box.said.at(-1)!.text, 'Everything in “maintenance.csv” is in the log already.');
  });

  test('a receipt for work that is in the log goes to it', async (t) => {
    const mine = entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], text: 'Asked for the thicker oil' });
    const box = await open(t, [torrent, civic, mine]);
    await box.add(photo('IMG_2031.jpg', oilChange));
    const [work, ...others] = box.entries('work');
    assert.equal(others.length, 0);
    assert.ok(work?.kind === 'work');
    assert.equal(work.id, mine.id);
    assert.equal(work.text, 'Asked for the thicker oil');
    assert.equal(work.cost?.amount, 63.57);
    assert.match(box.said.at(-1)!.text, /^The receipt went to “.*” from Mar 14, 2026\.$/);
    await box.undo();
    const [back] = box.entries('work');
    assert.ok(back?.kind === 'work');
    assert.deepEqual([back.cost, back.papers], [undefined, undefined]);
    await box.later();
    assert.deepEqual(papersIn(box.entries('work')[0]!), [], 'it doesn’t go there again by itself');
  });

  test('files that can’t be opened say why and can be left out', async (t) => {
    const box = await open(t, [torrent]);
    await box.add(new File([], 'empty.pdf'), new File([new Uint8Array([0, 1, 2, 3, 254, 255])], 'engine.xyz'));
    assert.deepEqual(box.intake.state().stuck.map(({ why }) => why.is === 'shut' && why.why), ['empty', 'unknown']);
    assert.equal(box.said.at(-1)!.text, '2 need you.');
    const [first] = box.intake.state().stuck;
    await box.intake.leaveOut(first!.id);
    assert.deepEqual(await box.left(), ['engine.xyz']);
    assert.equal(box.said.at(-1)!.text, '“empty.pdf” is left out.');
    await box.undo();
    assert.deepEqual((await box.left()).sort(), ['empty.pdf', 'engine.xyz']);
  });

  test('a ZIP file is unpacked, and a copy of Glovebox is taken over', async (t) => {
    const box = await open(t, [torrent, civic]);
    const bytes = zip(new Map([['receipts/IMG_2031.jpg', new TextEncoder().encode(oilChange)], ['receipts/.DS_Store', new Uint8Array([1])], ['maintenance.csv', new TextEncoder().encode('Date,Service\n2024-02-02,Oil change on the Torrent\n')]]));
    await box.add(new File([bytes], 'receipts.zip'));
    assert.ok(box.entries().some((one) => one.kind === 'work' && one.on === '2026-03-14'));
    assert.ok(!(await box.left()).includes('receipts.zip'));

    const other = await open(t, []);
    await other.shelf.save();
    const { content, ending } = packCopy({ records: box.shelf.state().records!, files: new Map() });
    await other.add(new File([content], `glovebox.${ending}`));
    assert.equal(other.entries().length, box.entries().length);
    assert.deepEqual(await other.left(), []);
  });

  test('neither its size nor a spreadsheet in it keeps a ZIP file shut', async (t) => {
    const box = await open(t, [torrent]);
    const bytes = zip([['receipts/IMG_2031.jpg', new TextEncoder().encode(oilChange)], ['trip/film.mov', new Uint8Array(51 * 1024 * 1024)]]);
    await box.add(new File([bytes], 'phone.zip'));
    assert.deepEqual([box.entries('work').length, box.questions(), await box.left()], [1, [], []]);

    const log = zip([['xl/workbook.xml', new TextEncoder().encode('<workbook/>')]]);
    const paper = newPaper(torrent.id, { by: 'owner', type: XLSX, hash: 'b'.repeat(32), kept: true }, new Date(`${TODAY}T10:00:00`));
    const { content, ending } = packCopy({ records: [...box.shelf.state().records!, paper], files: new Map([[paper.id, log]]) });
    const other = await open(t, []);
    await other.shelf.save();
    await other.add(new File([content], `glovebox.${ending}`));
    assert.deepEqual([ending, other.entries('work').length, other.papers().filter(({ type }) => isSpreadsheet(type)).length], ['zip', 1, 1]);
  });

  test('a ZIP file that can’t be unpacked says why', async (t) => {
    const box = await open(t, [torrent]);
    const whole = zip([['IMG_2031.jpg', new TextEncoder().encode(oilChange)]]);
    const list = Buffer.from(whole).indexOf('PK\x01\x02');
    const locked = whole.with(list + 8, whole[list + 8]! | 1);
    const odd = whole.with(list + 10, 12);
    const letter = zip([['word/media/image1.jpg', new TextEncoder().encode(oilChange)]]);
    await box.add(new File([whole.subarray(0, -30)], 'half.zip'), new File([locked], 'locked.zip'), new File([odd], 'odd.zip'), new File([letter], 'invoice.docx'));
    const why = box.intake.state().stuck.map(({ names, why }) => [names[0], why.is === 'shut' && why.why]);
    assert.deepEqual(Object.fromEntries(why), { 'half.zip': 'damaged', 'locked.zip': 'locked', 'odd.zip': 'packed', 'invoice.docx': 'unknown' });
    assert.deepEqual(box.entries(), []);
  });

  test('what is asked is there again after a restart, and nobody is told twice', async (t) => {
    const inbox = new InboxInMemory();
    await inbox.put(photo('IMG_2040.jpg', brakesOfNobody));
    const box = await open(t, [torrent, civic], { inbox });
    await box.later();
    assert.deepEqual(box.questions(), ['car']);
    assert.deepEqual(texts(box.said), []);
  });

  test('a second page joins the first, whichever comes first', async (t) => {
    for (const order of [[first, second], [second, first]]) {
      const box = await open(t, [torrent, civic]);
      await box.add(photo('a.jpg', order[0]!));
      await box.add(photo('b.jpg', order[1]!));
      const [work, ...others] = box.entries('work');
      assert.equal(others.length, 0, texts(box.said).join(' | '));
      assert.ok(work?.kind === 'work');
      assert.deepEqual([work.on, [...(work.jobs ?? [])].sort(), work.cost?.amount], ['2025-11-21', ['brake-fluid', 'front-pads'], 575.09]);
      assert.equal(papersIn(work).length, 2);
      assert.deepEqual([box.questions(), await box.left()], [[], []]);
    }
  });

  test('a photo that nobody can read is kept, and its owner says what it is', async (t) => {
    const box = await open(t, [torrent], { read: async () => { throw new CantRead('picture'); } });
    await box.add(photo('IMG_0001.jpg', 'blurred'));
    assert.deepEqual(box.entries(), []);
    const [paper] = box.waiting();
    assert.ok(paper);
    assert.equal(box.said.at(-1)!.text, 'Glovebox can’t tell what “IMG_0001.jpg” is about.');
    const now = carNow(torrent, box.shelf.state().records!, 'us', TODAY);
    const [waiting] = waitingOn(paper, now, aboutFor(box.shelf.state().records!, 'us', TODAY, 'en-US'), new Date());
    assert.equal(waiting!.question?.ask, 'what');
  });

  test('without the part that reads photos they wait until it is there', async (t) => {
    let isThere = false;
    const box = await open(t, [torrent, civic], { read: async (picture, page) => {
      if (!isThere) throw new CantRead('loading');
      return readPhoto(picture, page);
    } });
    await box.add(photo('IMG_2031.jpg', oilChange));
    assert.deepEqual(box.questions(), ['reader']);
    isThere = true;
    await box.intake.again();
    assert.deepEqual([box.questions(), box.entries().length], [[], 1]);
  });

  test('an estimate waits, and settles by itself when its work gets into the log', async (t) => {
    const estimate = `LOPEZ & DAUGHTER AUTO REPAIR
2214 Harbor Avenue, Tucson, AZ 85705

ESTIMATE 12874                         Date 12/02/2026
2008 Pontiac Torrent                   Mileage 158,347

Replace front brake pads                         310.00
Brake pad set, front                              92.40

ESTIMATE TOTAL                                  $402.40
This is an estimate only. No work has been done.
`;
    const box = await open(t, [torrent, civic]);
    await box.add(photo('estimate.jpg', estimate));
    assert.deepEqual(box.entries('work'), []);
    assert.equal(box.waiting().length, 1);
    assert.match(box.said.at(-1)!.text, /was this work done\?$/);
    await box.shelf.save(entry(torrent, 'work', '2026-12-10', { jobs: ['front-pads'], doneBy: 'shop' }));
    await box.later(900);
    assert.equal(papersIn(box.entries('work')[0]!).length, 1);
    assert.equal(box.waiting().length, 0);
    assert.ok(box.said.at(-1)!.also, 'it only adds to the message that is there');
    assert.match(box.said.at(-1)!.text, /^That also settled the estimate/);
  });

  test('one PDF with the receipts of two cars goes to both', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(new File([[oilChange, civicTires, brakesOfNobody].join('\f')], 'all.pdf'));
    assert.deepEqual(box.entries('work').map(({ car, ...one }) => [car, one.kind === 'work' && one.jobs]).sort(), [[torrent.id, ['oil']], [civic.id, ['tire-rotation']]]);
    assert.deepEqual(box.questions(), ['car'], 'the third doesn’t say its car');
    assert.deepEqual(await box.left(), ['all.pdf']);
    assert.equal(box.said.at(-1)!.text, 'Filed 2 receipts. 1 needs you.');
    await box.intake.isFor([box.intake.state().stuck[0]!.id], civic.id);
    assert.equal(box.entries('work').length, 3);
    assert.equal(box.papers().length, 2, 'each car has one copy');
    assert.deepEqual([await box.left(), box.waiting()], [[], []]);
  });

  test('the same scan of several receipts again changes nothing', async (t) => {
    const { add, said, entries, shelf, left } = await open(t, [torrent, civic]);
    const both = () => photo('scan.pdf', `${oilChange}\f${civicTires}`);
    await add(both());
    const [oil, tires] = [entries('work').find(({ car }) => car === torrent.id) as Work, entries('work').find(({ car }) => car === civic.id) as Work];
    await shelf.save(changed(oil, { jobs: ['oil', 'cabin-filter'], cost: undefined, by: 'owner' }));
    await shelf.remove(tires);
    const before = shelf.state().records;
    await add(both());
    assert.match(said.at(-1)!.text, /already/);
    assert.deepEqual([shelf.state().records, await left()], [before, []]);
  });

  test('another photo of the same page takes the place of a bad one', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('IMG_1.jpg', oilChange.replace('TOTAL', 'T0T4L').replace('$63.57', '6 .5')));
    assert.equal(box.entries().length, 1);
    await box.add(photo('IMG_2.jpg', oilChange));
    const [work, ...others] = box.entries();
    assert.equal(others.length, 0);
    assert.ok(work?.kind === 'work');
    assert.equal(work.cost?.amount, 63.57);
    assert.equal(papersIn(work).length, 2);
    await box.undo();
    assert.equal(papersIn(box.entries()[0]!).length, 1, 'the first one is back as it was');
  });

  test('two pages at once are one receipt, and Undo takes back both', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('a.jpg', first), photo('b.jpg', second));
    assert.equal(box.entries().length, 1);
    assert.match(texts(box.said).join(), /^Filed for the Torrent: [^|]*\$575\.09\.$/);
    await box.undo();
    assert.deepEqual([box.entries().length, box.papers().length, box.waiting().length], [0, 2, 1]);
  });

  test('what the owner has corrected stays when another page comes in', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('a.jpg', first));
    const [made] = box.entries('work');
    assert.ok(made?.kind === 'work' && made.auto);
    const { auto: _, ...looked } = made;
    await box.shelf.save({ ...looked, shop: 'Lopez', at: new Date(Date.now() + 5000).toISOString() });
    await box.add(photo('b.jpg', second));
    const [work, ...others] = box.entries('work');
    assert.equal(others.length, 0, texts(box.said).join(' | '));
    assert.ok(work?.kind === 'work');
    assert.deepEqual([work.shop, work.cost?.amount, papersIn(work).length], ['Lopez', 575.09, 2]);
  });

  test('a receipt for a car that isn’t there offers to add it', async (t) => {
    const box = await open(t, [civic]);
    await box.add(photo('IMG_2031.jpg', oilChange));
    assert.match(box.said.at(-1)!.text, /is for a 2008 Pontiac Torrent, which isn’t in your Glovebox yet\.$/);
    await box.intake.isForNew(box.intake.state().stuck[0]!.id);
    assert.deepEqual(box.entries().map(({ car }) => car), [torrent.id]);
    assert.match(box.said.at(-1)!.text, /^Added the 2008 Pontiac Torrent\. Filed for the Torrent: /);
    await box.undo();
    await box.later(100);
    assert.deepEqual([box.entries(), box.papers(), box.questions()], [[], [], ['car']], 'it asks again');
    assert.deepEqual(carsIn(box.shelf.state().records!).map(({ id }) => id), [civic.id]);
  });

  test('whoever starts with receipts gets the cars from them', async (t) => {
    const box = await open(t, []);
    await box.shelf.save();
    await box.add(photo('1.jpg', oilChange), photo('2.jpg', civicTires), photo('3.jpg', brakesOfNobody));
    assert.deepEqual(carsIn(box.shelf.state().records!).map(({ name }) => name).sort(), ['2008 Pontiac Torrent', '2026 Honda Civic Hybrid']);
    assert.equal(box.entries('work').length, 2);
    assert.equal(box.said.length, 1);
    assert.match(box.said[0]!.text, /^Added the 2008 Pontiac Torrent and the 2026 Honda Civic Hybrid\. Filed 2 receipts\. 1 needs you\.$/);
    await box.undo();
    await box.later(200);
    assert.deepEqual([carsIn(box.shelf.state().records!), box.papers()], [[], []]);
    assert.deepEqual(box.questions(), ['car', 'car', 'car'], 'nothing is lost, and it doesn’t start over by itself');
  });

  test('whoever starts with a file named after the car gets the car from its name', async (t) => {
    const rows = 'Date,Odometer,Service,Cost\n03/05/2024,131000,Coolant flush,99.00\n01/05/2025,136000,Battery replaced,180.00\n';
    const box = await open(t, []);
    await box.shelf.save();
    await box.add(new File([rows], '2008_Pontiac_Torrent.csv'));
    assert.equal(box.said[0]!.text, 'Added the 2008 Pontiac Torrent. Added 2 entries from “2008_Pontiac_Torrent.csv”.');
    await box.undo();
    await box.later(200);
    assert.deepEqual([carsIn(box.shelf.state().records!), box.papers(), box.questions()], [[], [], []]);
  });

  test('cars of the same model get their own receipts', async (t) => {
    const box = await open(t, []);
    await box.shelf.save();
    const told: [string, string, string, string][] = [
      ['2023 Toyota Camry', '4731', '03/14/2026', '21,204'],
      ['2023 Toyota Camry', '9852', '04/02/2026', '30,118'],
      ['2022 Toyota Camry', '5900', '05/20/2026', '44,870'],
      ['2023 Toyota Camry', '9852', '10/05/2026', '35,002'],
      ['2023 Toyota Camry', '4731', '11/16/2026', '26,940'],
    ];
    await box.add(...told.map((one, index) => photo(`${index}.jpg`, ofFleet(...one))));
    assert.deepEqual(workOf(box), { '2023 Toyota Camry': ['2026-03-14', '2026-11-16'], '2023 Toyota Camry …9852': ['2026-04-02', '2026-10-05'], '2022 Toyota Camry': ['2026-05-20'] });
    assert.deepEqual([box.questions(), await box.left()], [[], []]);
  });

  test('another car of a model that is in the log already is asked about once', async (t) => {
    const box = await open(t, []);
    await box.shelf.save();
    await box.add(photo('1.jpg', ofFleet('2023 Toyota Camry', '4731', '03/14/2026', '21,204')));
    await box.add(photo('2.jpg', ofFleet('2023 Toyota Camry', '9852', '04/02/2026', '30,118')));
    assert.deepEqual(box.questions(), ['car']);
    assert.match(box.said.at(-1)!.text, /is for a 2023 Toyota Camry …9852, which isn’t in your Glovebox yet\.$/);
    await box.intake.isForNew(box.intake.state().stuck[0]!.id);
    await box.add(photo('3.jpg', ofFleet('2023 Toyota Camry', '9852', '10/05/2026', '35,002')), photo('4.jpg', ofFleet('2023 Toyota Camry', '4731', '11/16/2026', '26,940')));
    assert.deepEqual(workOf(box), { '2023 Toyota Camry': ['2026-03-14', '2026-11-16'], '2023 Toyota Camry …9852': ['2026-04-02', '2026-10-05'] });
    assert.deepEqual(box.questions(), []);
  });

  test('two new cars of one model that both wait are not taken for one', async (t) => {
    const box = await open(t, [torrent]);
    await box.add(photo('1.jpg', ofFleet('2023 Toyota Camry', '4731', '03/14/2026', '21,204')), photo('2.jpg', ofFleet('2023 Toyota Camry', '9852', '04/02/2026', '30,118')));
    assert.deepEqual(box.questions(), ['car', 'car']);
    const asksOf = (name: string) => box.intake.state().stuck.find(({ names }) => names.includes(name))!;
    await box.intake.isForNew(asksOf('1.jpg').id);
    assert.deepEqual(box.questions(), ['car'], 'the other one still asks');
    const { why, id } = asksOf('2.jpg');
    assert.equal(why.is === 'car' && why.which.other, '2023 Toyota Camry …9852');
    await box.intake.isForNew(id);
    assert.deepEqual(workOf(box), { '2008 Pontiac Torrent': [], '2023 Toyota Camry': ['2026-03-14'], '2023 Toyota Camry …9852': ['2026-04-02'] });
  });

  test('one file can hold the receipts of two cars of the same model', async (t) => {
    const box = await open(t, []);
    await box.shelf.save();
    await box.add(photo('fleet.pdf', [ofFleet('2023 Toyota Camry', '4731', '03/14/2026', '21,204'), ofFleet('2023 Toyota Camry', '9852', '04/02/2026', '30,118'), ofFleet('2023 Toyota Camry', '4731', '11/16/2026', '26,940')].join('\f')));
    assert.deepEqual(workOf(box), { '2023 Toyota Camry': ['2026-03-14', '2026-11-16'], '2023 Toyota Camry …9852': ['2026-04-02'] });
    assert.deepEqual(box.questions(), []);
  });

  test('a paper with the wrong car moves with all that was made from it', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.intake.add([photo('IMG_2040.jpg', brakesOfNobody)], { car: civic.id });
    const [paper] = box.papers();
    assert.equal(paper!.car, civic.id);
    await box.intake.move(paper!, torrent.id);
    assert.deepEqual([box.entries().map(({ car }) => car), box.papers().map(({ car }) => car)], [[torrent.id], [torrent.id]]);
    assert.deepEqual(papersIn(box.entries()[0]!), [box.papers()[0]!.id]);
    assert.equal(await (await box.shelf.file(box.papers()[0]!))?.text(), brakesOfNobody);
    assert.equal(box.said.at(-1)!.text, 'Moved to the Torrent.');
    await box.undo();
    assert.deepEqual([box.entries().map(({ car }) => car), box.papers().map(({ id }) => id)], [[civic.id], [paper!.id]]);
  });

  test('photos that don’t belong together can be taken apart', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('a.jpg', first), photo('b.jpg', second));
    const [head] = box.papers().filter((paper) => !paper.with);
    await box.intake.takeApart(head!);
    assert.ok(box.papers().every((paper) => !paper.with));
    assert.ok(box.entries('work').every((work) => papersIn(work).length === 1 || papersIn(work).length === 2));
    await box.undo();
    const [work, ...others] = box.entries('work');
    assert.equal(others.length, 0);
    assert.equal(papersIn(work!).length, 2);
    assert.equal(box.papers().filter((paper) => paper.with).length, 1);
  });

  test('a receipt that names no car asks together with the one beside it', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(new File([[brakesOf('2012 Honda CR-V'), brakesOfNobody.replaceAll('3318', '3407').replace('front', 'rear').replace('05/20', '09/02')].join('\f')], 'stack.pdf'));
    assert.deepEqual(box.questions(), ['car']);
    assert.equal(box.said.at(-1)!.text, '2 receipts in “stack.pdf” are for a 2012 Honda CR-V, which isn’t in your Glovebox yet.');
    const { why, id } = box.intake.state().stuck[0]!;
    assert.equal(why.is === 'car' && daysOf(why.matters), 'May 20, 2026 to Sep 2, 2026');
    await box.intake.isForNew(id);
    assert.deepEqual(workOf(box)['2012 Honda CR-V'], ['2026-05-20', '2026-09-02']);
  });

  test('of two receipts in one file, one can be left out without losing the other', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(new File([[brakesOf('2012 Honda CR-V'), brakesOf('2014 Ford Escape').replaceAll('3318', '3407').replace('front', 'rear')].join('\f')], 'stack.pdf'));
    const asked = box.intake.state().stuck;
    assert.deepEqual(asked.map(({ names }) => names), [['stack.pdf'], ['stack.pdf']]);
    await box.intake.leaveOut(asked[0]!.id);
    assert.equal(box.said.at(-1)!.text, 'That part of “stack.pdf” is left out.');
    assert.deepEqual([box.intake.state().stuck.map(({ id }) => id), await box.left()], [[asked[1]!.id], ['stack.pdf']]);
    await box.undo();
    assert.deepEqual([box.questions(), await box.left()], [['car', 'car'], ['stack.pdf']]);
    for (const { id } of asked) await box.intake.isFor([id], torrent.id);
    assert.deepEqual(box.entries('work').flatMap((work) => (work as Work).jobs).sort(), ['front-pads', 'rear-pads']);
  });

  test('another photo takes the place of the one that waits', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('IMG_2040.jpg', brakesOfNobody));
    const [asked] = box.intake.state().stuck;
    await box.intake.add([photo('IMG_2041.jpg', oilChange)], { insteadOf: asked!.id });
    assert.deepEqual([box.questions(), await box.left(), box.papers().map(({ name }) => name)], [[], [], ['IMG_2041.jpg']]);
    await box.undo();
    assert.deepEqual([box.entries(), box.questions(), await box.left()], [[], ['car'], ['IMG_2040.jpg']], 'the first one asks again');
  });

  test('another photo takes the place of a paper, and what was made from it is made anew', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('IMG_2031.jpg', oilChange.replace('151,204', '').replace('63.57', '68.57')));
    const [old] = box.papers();
    const [before] = box.entries('work');
    await box.intake.add([photo('IMG_2032.jpg', oilChange)], { insteadOf: old!.id });
    const [work, ...others] = box.entries('work') as Work[];
    assert.deepEqual([others.length, box.papers().map(({ name }) => name), papersIn(work!)], [0, ['IMG_2032.jpg'], [box.papers()[0]!.id]]);
    assert.deepEqual([work!.cost?.amount, work!.odometer, work!.jobs], [63.57, miles(151_204), ['oil']]);
    await box.undo();
    assert.deepEqual([box.papers().map(({ id }) => id), box.entries('work'), await box.left()], [[old!.id], [before], []]);
    assert.ok(await box.shelf.file(old!));

    const mine = changed<Work>(before as Work, { text: 'They were quick', auto: { touched: true } }, new Date(Date.now() + 2000));
    await box.shelf.save(mine);
    await box.intake.add([photo('IMG_2032.jpg', oilChange)], { insteadOf: old!.id });
    const [kept, ...more] = box.entries('work') as Work[];
    assert.deepEqual([more.length, kept!.id, kept!.text, papersIn(kept!)], [0, mine.id, 'They were quick', [box.papers()[0]!.id]], 'what the owner wrote stays');
    assert.equal(box.papers().length, 1);
  });

  test('a page in the middle of an invoice can be taken anew', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('a.jpg', first.replace('92.40', '')), photo('b.jpg', second));
    const [head] = box.papers().filter((paper) => !paper.with);
    await box.intake.add([photo('c.jpg', first)], { insteadOf: head!.id });
    const [work, ...others] = box.entries('work') as Work[];
    assert.deepEqual([others.length, papersIn(work!).length, work!.jobs.toSorted()], [0, 2, ['brake-fluid', 'front-pads']]);
    const [page, ...pages] = box.papers().filter((paper) => !paper.with);
    assert.deepEqual([page!.name, pages.length, box.papers().filter((paper) => paper.with).map((paper) => paper.with)], ['c.jpg', 0, [page!.id]]);
    await box.undo();
    assert.deepEqual(box.papers().map(({ name, with: other }) => [name, other]).sort(), [['a.jpg', undefined], ['b.jpg', head!.id]]);
  });

  test('what Claude has put into the log is read without a word about it', async (t) => {
    const box = await open(t, [torrent, civic]);
    const file = photo('IMG_2031.jpg', oilChange);
    const { hash } = await openPhoto(file);
    const paper = newPaper(torrent.id, { by: 'claude', name: 'IMG_2031.jpg', type: 'image/jpeg', hash });
    const work = { ...entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], papers: [paper.id] }), by: 'claude' as const };
    await box.shelf.keepFile(paper, file);
    await box.shelf.save(paper, work);
    for (let turn = 0; turn < 40 && !box.papers()[0]!.pages; turn += 1) await box.later(100);
    const [read] = box.papers();
    assert.deepEqual([read!.pages, read!.by, read!.preview?.slice(0, 5), /TORRENT/.test(read!.read?.join() ?? '')], [1, 'claude', 'data:', true]);
    assert.deepEqual([box.said, box.entries()], [[], [work]]);
    await box.add(file);
    assert.match(box.said.at(-1)!.text, /already/);
    assert.equal(box.papers().length, 1);
  });

  test('a very long file is only read when its owner wants that', async (t) => {
    const box = await open(t, [torrent]);
    await box.add(new File([Array.from({ length: 61 }, (_, page) => `Chapter ${page + 1}`).join('\f')], 'manual.pdf'));
    assert.equal(box.said.at(-1)!.text, '“manual.pdf” has 61 pages, which is a lot for a receipt.');
    await box.intake.despite(box.intake.state().stuck[0]!.id);
    assert.deepEqual([box.questions(), box.papers().length], [[], 1]);
  });

  test('without room for it, the receipt stays in the inbox', async (t) => {
    let isFull = true;
    class SmallShelf extends Shelf {
      override async keepFile(...given: Parameters<Shelf['keepFile']>) {
        if (isFull) throw new DOMException('No room', 'QuotaExceededError');
        return super.keepFile(...given);
      }
    }
    const box = await open(t, [torrent, civic], { shelf: new SmallShelf() });
    await box.add(photo('IMG_2031.jpg', oilChange));
    assert.deepEqual([box.questions(), box.entries(), await box.left()], [['full'], [], ['IMG_2031.jpg']]);
    isFull = false;
    await box.intake.again();
    assert.deepEqual([box.questions(), box.entries().length, await box.left()], [[], 1, []]);
  });

  test('two files from the same second get a second each', async (t) => {
    const box = await open(t, [torrent, civic]);
    await box.add(photo('1.jpg', oilChange), photo('2.jpg', brakesOfNobody.replace('Invoice 3318', '2008 Pontiac Torrent   Invoice 3318')));
    assert.equal(box.papers().length, 2);
    assert.equal(new Set(box.papers().map(({ id }) => id)).size, 2);
    for (const paper of box.papers()) assert.ok(await box.shelf.file(paper));
  });

  test('nothing is filed before the log is there', async (t) => {
    const inbox = new InboxInMemory();
    await inbox.put(photo('IMG_2031.jpg', oilChange));
    const box = await open(t, [], { inbox });
    await box.later(50);
    assert.deepEqual(await box.left(), ['IMG_2031.jpg']);
    await box.shelf.save(torrent, civic);
    await box.later();
    assert.equal(box.entries().length, 1);
  });
});
