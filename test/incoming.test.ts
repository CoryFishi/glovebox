import assert from 'node:assert/strict';
import { suite, test } from 'node:test';
import type { JobId } from '../src/core/jobs.ts';
import { fileAnswered, fileSettled, stillAsks } from '../src/core/papers/file-paper.ts';
import { mattersIn } from '../src/core/papers/matters.ts';
import { readIn } from '../src/core/papers/stack.ts';
import { changed, merge, newCar, newEntry, newPaper, papersIn, type Paper, type Todo } from '../src/core/records.ts';
import { zip } from '../src/core/zip.ts';
import { InboxInMemory } from '../src/web/scan/inbox.ts';
import { CantRead } from '../src/web/scan/recognize.ts';
import { Shelf } from '../src/web/shelf.ts';
import { workbook } from './help.ts';
import { civic, entry, miles, torrent } from './log.ts';
import { about, beside, inTwo, openBox, openPaper, paperOf, pdf, photo, readPhoto, receipt, sumOf, today, type Box, type Told } from './papers-help.ts';

/** Whatever comes in, and what happens meanwhile. `intake.test.ts` has the usual ways, and this one the unusual ones. */

const oil: Told = { on: '2026-03-14', number: '0118-226093', car: '2008 Pontiac Torrent', miles: 151204, lines: [['Conventional oil & filter change', 58.48]] };
const tires: Told = { shop: 'rim', on: '2026-05-02', number: '1407791206', car: '2008 Pontiac Torrent', miles: 153000, lines: [['Rotate tires', 25]] };
const brakes: Told = { shop: 'lopez', on: '2026-11-21', number: '24417', car: '2008 Pontiac Torrent', miles: 158356, lines: [['Replace front brake pads', 310], ['Brake pad set, front', 92.4], ['Flush brake fluid', 119], ['Brake fluid DOT 3, 2 qt', 17.98]] };
const estimate: Told = { shop: 'lopez', on: '2026-11-02', number: '3399', car: '2008 Pontiac Torrent', is: 'ESTIMATE', lines: [['Replace front brake pads', 189]] };
const battery: Told = { shop: 'earl', on: '2026-06-02', number: '3401', car: '2008 Pontiac Torrent', lines: [['Replace battery', 180]] };
const ofCivic: Told = { ...tires, car: '2026 Honda Civic Hybrid', miles: 11046 };
/** Nobody can tell its car. */
const ofNobody: Told = { shop: 'earl', on: '2026-05-20', number: '3318', lines: [['Replace front brake pads', 189]] };

const dayless = (told: Told) => receipt(told).replace('Date ', 'Date ¿');
/** Another file with the same on it. */
const again = (text: string) => `${text}\n`;
const fromStore = (...lines: readonly (readonly [string, number])[]) => {
  const sum = lines.reduce((all, [, price]) => all + price, 0);
  const rows = [...lines, ['Subtotal', sum] as const, ['TOTAL', sum] as const].map(([what, price]) => what.padEnd(48) + price.toFixed(2).padStart(8));
  return ['BIG VALLEY AUTO PARTS', '4410 Grant Road, Tucson, AZ 85712', '(520) 555-0129', '', 'Invoice 5521-88120'.padEnd(40) + 'Date 12/02/2026', '', ...rows].join('\n');
};
const fuel = `SPEEDY MART #114
1802 Oracle Road, Tucson, AZ 85705
(520) 555-0171

12/09/2026   07:41

Pump 04   Unleaded
Gallons     14.203
Price/Gal   $3.199
Fuel Total  $45.44
`;
const fleet = `Vehicle,Date,Odometer,Service,Cost
2008 Pontiac Torrent,2025-10-02,147000,Oil change,52.10
2008 Pontiac Torrent,2025-04-11,143100,Tire rotation,25.00
2026 Honda Civic Hybrid,2026-06-14,4100,Tire rotation,30.00
`;

const worksOf = (box: Box) => box.entries('work').map(({ car, on, jobs }) => `${car.slice(5, 10)} ${on} ${jobs.join('+')}`).sort();
const asksOf = (box: Box, car = torrent) => box.waiting(car).map(({ question, matter, sharesPage }) => [question?.ask, matter.is === 'visit' && matter.visit.cost?.value.amount, sharesPage]);
const numbersOf = (box: Box, car = torrent) => box.waiting(car).map(({ matter }) => matter.is === 'visit' && matter.visit.number?.value);
/** In time and not in turns, because some of the work happens on other threads. */
async function until(isSo: () => boolean) {
  for (const end = performance.now() + 10_000; !isSo() && performance.now() < end; ) await new Promise((resolve) => setImmediate(resolve));
}
const asked = (box: Box, ask: string) => box.waiting(torrent).find(({ question }) => question?.ask === ask)!;

suite('incoming: what is said', () => {
  test('a blurred photo gets a hint instead of a question that nobody can answer', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('IMG_2031.jpg', receipt(ofNobody), 0.4));
    assert.equal(box.last(), 'This photo is hard to read. Another one may help.');
    assert.deepEqual([box.questions(), box.intake.state().stuck[0]!.isBlurred], [['car'], true]);
    const alone = await openBox(t, [torrent]);
    await alone.add(photo('IMG_2032.jpg', receipt(ofNobody), 0.4));
    assert.equal(alone.last(), 'This photo is hard to read. Another one may help.');
  });

  test('a photo with neither shop nor day isn’t asked about by its file name', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('IMG_2033.jpg', 'Replace front brake pads            189.00\n\nTOTAL                              $205.44'));
    assert.deepEqual([box.questions(), box.last()], [['car'], 'Which car is this for?']);
  });

  test('one message counts everything that came in together', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', receipt(oil)));
    await box.add([
      photo('1.jpg', receipt(oil)), photo('2.jpg', receipt(brakes)), photo('3.jpg', receipt(ofCivic)), new File([fleet], 'fleet.csv'), new File(['Date,Odometer,Service,Cost\n2024-01-05,130000,Battery replaced,180.00\n2024-03-05,131000,Coolant flush,99.00\n'], 'old.csv'),
      photo('4.jpg', receipt({ ...estimate, on: '2024-11-02', number: '3101' })), photo('5.jpg', receipt({ ...estimate, on: '2024-11-20', number: '3102', lines: [['Replace battery', 180]] })), photo('6.jpg', receipt(ofNobody)), photo('7.jpg', dayless(battery)),
    ]);
    assert.equal(box.last(), 'Filed 2 receipts. Added 5 entries from 2 files. 1 was there already. 2 old estimates are only kept. 2 need you.');
    assert.deepEqual([box.questions(), asksOf(box)], [['car'], [['day', 195.66, false]]]);
  });

  test('several lists of one file are one file, and only one of them in the message', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(new File([fleet], 'fleet.csv'));
    assert.deepEqual(worksOf(box), ['honda 2026-06-14 tire-rotation', 'ponti 2025-04-11 tire-rotation', 'ponti 2025-10-02 oil']);
    assert.equal(box.last(), 'Added 3 entries from “fleet.csv”.');
    await box.undo();
    assert.deepEqual([worksOf(box), box.papers()], [[], []]);
    await box.add([new File([fleet], 'fleet.csv'), photo('1.jpg', receipt(brakes))]);
    assert.equal(box.last(), 'Filed 1 receipt. Added 3 entries from “fleet.csv”.');
  });

  test('a workbook is named once, also with rows that weren’t clear', async (t) => {
    const box = await openBox(t, [torrent]);
    const head = ['Date', 'Odometer', 'Service', 'Cost'];
    await box.add(new File([workbook({
      Maintenance: [head, ['01/05/2024', '130000', 'Battery replaced', '180.00']],
      Repairs: [head, ['03/05/2024', '131000', 'Coolant flush', '99.00'], ['31/31/2025', '146105', 'Wheel alignment', '99.00']],
    })], 'both.xlsx'));
    assert.equal(box.last(), 'Added 2 entries from “both.xlsx”. Row 3 of “Repairs” wasn’t clear.');
  });

  test('sheets named after cars are about those, and one that is only called “Fuel” is about the car next to it', async (t) => {
    const work = (on: string, miles: string, what: string) => [['Date', 'Odometer', 'Service', 'Cost'], [on, miles, what, '99.00']];
    const box = await openBox(t, [torrent, civic]);
    await box.add(new File([workbook({ '2008 Pontiac Torrent': work('03/05/2024', '131000', 'Coolant flush'), '2026 Honda Civic Hybrid': work('06/14/2026', '11046', 'Tires rotated') })], 'cars.xlsx'));
    await box.add(new File([workbook({ '2008 Pontiac Torrent': work('01/05/2024', '130000', 'Battery replaced'), Tires: work('01/09/2024', '130200', 'New tires'), Sheet3: work('02/09/2024', '130900', 'Front brake pads replaced') })], 'torrent.xlsx'));
    assert.deepEqual([worksOf(box), box.questions()], [['honda 2026-06-14 tire-rotation', 'ponti 2024-01-05 battery', 'ponti 2024-01-09 new-tires', 'ponti 2024-02-09 front-pads', 'ponti 2024-03-05 coolant'], []]);
  });

  test('a file named after a car that the log doesn’t have asks, instead of going to the only one there', async (t) => {
    const rows = 'Date,Odometer,Service,Cost\n03/05/2024,131000,Coolant flush,99.00\n01/05/2025,136000,Battery replaced,180.00\n';
    const box = await openBox(t, [torrent]);
    await box.add(new File([rows], '2015 Ford F-150.csv'));
    assert.deepEqual([worksOf(box), box.questions()], [[], ['car']]);
    await box.act(() => box.intake.isForNew(box.intake.state().stuck[0]!.id));
    assert.deepEqual(worksOf(box), ['ford- 2024-03-05 coolant', 'ford- 2025-01-05 battery']);

    // Here the year is that of the repairs.
    const other = await openBox(t, [torrent]);
    await other.add(new File([rows.replaceAll('2025', '2024')], '2024 Ford repairs.csv'));
    assert.deepEqual([worksOf(other).length, other.questions()], [2, []]);
  });

  test('the same scan of several receipts once more is one short message', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    const all = pdf('all.pdf', receipt(oil), receipt(ofCivic));
    await box.add(all);
    const before = box.all();
    await box.add(all);
    assert.equal(box.last(), 'You have these receipts already.');
    assert.deepEqual([box.all(), box.questions(), await box.left()], [before, [], []]);
  });
});

suite('incoming: while something else happens', () => {
  test('a file that another program still writes gets time, and then a question', async (t) => {
    let isHeld = true;
    class Held extends InboxInMemory {
      override async file(name: string) {
        return isHeld ? null : super.file(name);
      }
    }
    const box = await openBox(t, [torrent], { inbox: new Held() });
    await box.add(photo('scan.jpg', receipt(oil)));
    assert.deepEqual([box.questions(), box.heard], [[], []]);
    for (let turn = 0; turn < 11; turn += 1) await box.later(5000);
    assert.deepEqual(box.questions(), []);
    await box.later(5000);
    assert.deepEqual([box.questions(), box.last()], [['shut'], 'Another program still has “scan.jpg” open. Close it there, then try again.']);
    isHeld = false;
    await box.act(() => box.intake.again());
    assert.deepEqual([box.questions(), worksOf(box)], [[], ['ponti 2026-03-14 oil']]);
  });

  test('a file that is free again before that is filed without a word about it', async (t) => {
    let isHeld = true;
    class Held extends InboxInMemory {
      override async file(name: string) {
        return isHeld ? null : super.file(name);
      }
    }
    const box = await openBox(t, [torrent], { inbox: new Held() });
    await box.add(photo('scan.jpg', receipt(oil)));
    await box.later(5000);
    isHeld = false;
    await box.later(5000);
    assert.deepEqual([worksOf(box), box.heard.length], [['ponti 2026-03-14 oil'], 1]);
  });

  test('a file that disappears while it waits or is read leaves nothing behind', async (t) => {
    const inbox = new InboxInMemory();
    const box = await openBox(t, [torrent, civic], { inbox, read: async (picture, page) => {
      await inbox.done('2.jpg');
      return readPhoto(picture, page);
    } });
    await box.add(photo('1.jpg', receipt(ofNobody)));
    assert.deepEqual(box.questions(), ['car']);
    await inbox.done('1.jpg');
    await box.later();
    assert.deepEqual([box.questions(), box.intake.state().reading], [[], null]);
    await box.add(photo('2.jpg', receipt(oil)));
    assert.deepEqual([worksOf(box), await box.left()], [['ponti 2026-03-14 oil'], []]);
  });

  test('what comes in while it reads has its turn right after that', async (t) => {
    const box = await openBox(t, [torrent, civic], { read: async (picture, page) => {
      if (box.papers().length === 0 && (await box.left()).length === 1) await box.inbox.put(photo('2.jpg', receipt(tires)));
      return readPhoto(picture, page);
    } });
    await box.add(photo('1.jpg', receipt(oil)));
    assert.deepEqual(worksOf(box), ['ponti 2026-03-14 oil', 'ponti 2026-05-02 tire-rotation']);
    assert.deepEqual([box.last(), box.heard.length], ['Filed 2 receipts.', 1]);
  });

  test('without the part that reads photos, a PDF with text is filed all the same', async (t) => {
    const box = await openBox(t, [torrent], { read: async () => { throw new CantRead('loading'); } });
    await box.add([photo('1.jpg', receipt(oil)), pdf('2.pdf', receipt(tires))]);
    assert.deepEqual([box.questions(), worksOf(box), await box.left()], [['reader'], ['ponti 2026-05-02 tire-rotation'], ['1.jpg']]);
  });

  test('a page that is closed while it saves leaves no visit twice', async (t) => {
    let isClosed = false;
    class Closing extends Shelf {
      override async save(...records: Parameters<Shelf['save']>) {
        await super.save(...records);
        if (isClosed) await new Promise(() => {});
      }
    }
    const box = await openBox(t, [torrent], { shelf: new Closing() });
    await box.add(photo('1.jpg', inTwo(brakes)[0]));
    isClosed = true;
    void box.intake.add([photo('2.jpg', inTwo(brakes)[1])]);
    await until(() => box.papers().length > 1);
    assert.deepEqual([worksOf(box), box.papers().length], [['ponti 2026-11-21 front-pads+brake-fluid'], 2]);
  });

  test('what the owner writes while a file is kept stays', async (t) => {
    const mine = entry(torrent, 'work', '2026-03-14', { jobs: ['oil'] });
    class Slow extends Shelf {
      override async keepFile(...given: Parameters<Shelf['keepFile']>) {
        await this.save(changed(mine, { text: 'Asked for the thicker oil' }));
        return super.keepFile(...given);
      }
    }
    const box = await openBox(t, [torrent, mine], { shelf: new Slow() });
    await box.add(photo('1.jpg', receipt(oil)));
    const [work, ...more] = box.entries('work');
    assert.deepEqual([work!.text, papersIn(work!).length, more], ['Asked for the thicker oil', 1, []]);
  });

  test('an answer that comes while another photo is filed makes no second entry', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', dayless(oil)));
    const [waiting] = box.waiting(torrent);
    await box.act(() => Promise.all([box.intake.add([photo('2.jpg', receipt(oil))]), box.intake.settle(waiting!, { on: '2026-03-14' })]));
    assert.deepEqual([worksOf(box), box.waiting(torrent)], [['ponti 2026-03-14 oil'], []]);
  });

  test('an answer about a paper that was deleted meanwhile makes no entry', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', dayless(oil)));
    const [waiting] = box.waiting(torrent);
    await box.removePaper(box.papers()[0]!);
    await box.settle(waiting!, { on: '2026-03-14' });
    assert.deepEqual([worksOf(box), box.papers()], [[], []]);
  });
});

suite('incoming: Undo', () => {
  test('of a second page brings back the entry as the first one had it', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', inTwo(brakes)[0]));
    const before = box.entries('work');
    await box.add(photo('2.jpg', inTwo(brakes)[1]));
    assert.deepEqual(box.entries('work').map(({ cost }) => cost?.amount), [586.31]);
    await box.undo();
    assert.deepEqual(box.entries('work'), before);
    // It was taken back, so it doesn't go to the same entry again by itself.
    assert.deepEqual([box.papers().map(({ kept }) => kept), box.waiting(torrent)], [[undefined, true], []]);
  });

  test('of another photo brings back what the first one said', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(oil).replace('Odometer 151,204', 'Odometer ¿161,204')));
    const before = box.entries('work');
    await box.add(photo('2.jpg', again(receipt(oil))));
    assert.deepEqual(box.entries('work').map(({ odometer }) => odometer), [miles(151204)]);
    await box.undo();
    assert.deepEqual([box.entries('work'), box.papers().map(({ kept }) => kept)], [before, [undefined, true]]);
  });

  test('of two papers that went to one entry together lets go of both', async (t) => {
    const mine = entry(torrent, 'work', '2026-11-21', { jobs: ['front-pads'], doneBy: 'shop' });
    const box = await openBox(t, [torrent, mine]);
    await box.add([photo('1.jpg', inTwo(brakes)[0]), photo('2.jpg', inTwo(brakes)[1])]);
    assert.equal(papersIn(box.entries('work')[0]!).length, 2);
    await box.undo();
    const [work, ...more] = box.entries('work');
    assert.deepEqual([papersIn(work!), work!.cost, more], [[], undefined, []]);
    await box.later();
    assert.deepEqual([papersIn(box.entries('work')[0]!), box.waiting(torrent)], [[], []]);
  });

  test('of an answer asks once more', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', dayless(oil)));
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
    assert.deepEqual([worksOf(box), box.last()], [['ponti 2026-03-14 oil'], 'Filed: Oil and filter changed. Mar 14, 2026, $63.57.']);
    await box.undo();
    assert.deepEqual([worksOf(box), asksOf(box)], [[], [['day', 63.57, false]]]);
  });

  test('of a list asks about the receipts of its visits again', async (t) => {
    const list = new File(['Date,Odometer,Service,Cost\n2026-03-14,151204,Oil change,63.57\n2026-11-21,158356,Front brake pads,205.44\n'], 'mine.csv');
    const together = await openBox(t, [torrent]);
    await together.add([list, photo('1.jpg', receipt(oil))]);
    assert.deepEqual(together.entries('work').map(({ papers }) => papers!.length).sort(), [1, 2]);
    await together.undo();
    assert.deepEqual([worksOf(together), asksOf(together)], [[], [[undefined, 63.57, false]]]);

    for (const text of [receipt(estimate), beside(receipt(estimate), dayless(tires))]) {
      const settled = await openBox(t, [torrent]);
      await settled.add(photo('1.jpg', text));
      const before = asksOf(settled);
      await settled.add(list);
      assert.equal(settled.last(), 'Added 2 entries from “mine.csv”. 1 receipt that waited is filed now too.');
      await settled.undo();
      assert.deepEqual([worksOf(settled), asksOf(settled), before[0]![0]], [[], before, 'done']);
    }
  });

  test('of a list asks about each receipt of a scan again, also if they were filed one after the other', async (t) => {
    const { car: _, ...unnamed } = oil;
    const list = new File([`Vehicle,Date,Odometer,Service,Cost\n2008 Pontiac Torrent,2026-03-14,151204,Oil change,${sumOf(oil)}\n2008 Pontiac Torrent,2026-05-02,153000,Tire rotation,${sumOf(tires)}\n`], 'mine.csv');
    const box = await openBox(t, [torrent, civic]);
    await box.add([list, pdf('1.pdf', receipt(unnamed), receipt(tires), receipt({ ...ofCivic, number: '1407791300', on: '2026-06-14' }))]);
    assert.deepEqual([worksOf(box), box.entries('work', torrent).map(({ papers }) => papers!.length)], [['honda 2026-06-14 tire-rotation', 'ponti 2026-03-14 oil', 'ponti 2026-05-02 tire-rotation'], [2, 2]]);
    await box.undo();
    assert.deepEqual([worksOf(box), box.papers().map(({ car, open }) => `${car.slice(5, 10)} ${open}`).sort()], [[], ['honda 2', 'ponti 0,1']]);
    assert.deepEqual(asksOf(box).map(([, cost]) => cost), [sumOf(oil), sumOf(tires)]);
  });

  test('of a list doesn’t ask about a photo that was taken back some time before', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(oil)));
    await box.add(photo('2.jpg', again(receipt(oil))));
    await box.undo();
    await box.removePaper(box.papers()[0]!, true);
    await box.add(new File(['Date,Odometer,Service,Cost\n2025-10-02,147000,Tire rotation,25.00\n'], 'mine.csv'));
    await box.undo();
    assert.deepEqual([worksOf(box), box.papers().map(({ name, kept }) => [name, kept]), asksOf(box)], [[], [['2.jpg', true]], []]);
  });
});

suite('incoming: kinds of papers', () => {
  test('a receipt from the pump is a fill-up', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', fuel));
    const [fill] = box.entries('fuel');
    assert.deepEqual([fill!.on, Math.round(fill!.liters * 100) / 100, fill!.cost?.amount, papersIn(fill!).length], ['2026-12-09', 53.76, 45.44, 1]);
    await box.add(photo('2.jpg', again(fuel)));
    assert.deepEqual([box.entries('fuel').length, box.entries('work'), papersIn(box.entries('fuel')[0]!).length], [1, [], 2]);
  });

  test('parts wait until they are in the car, and go with the work once it is logged', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', fromStore(['Front brake pads, ceramic', 54.99])));
    assert.deepEqual(asksOf(box), [['fitted', 54.99, false]]);
    await box.write(torrent, 'work', { on: '2026-12-05', jobs: ['front-pads'], doneBy: 'owner' });
    await box.later();
    const [work, ...more] = box.entries('work');
    assert.deepEqual([papersIn(work!).length, more, box.waiting(torrent)], [1, [], []]);
    assert.match(box.last(), /^Saved\. That also settled the receipt from Big Valley Auto Parts\.$/);
  });

  test('what the card reader printed goes to the receipt that it paid for', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(oil)));
    await box.add(photo('2.jpg', 'VISA CREDIT\n\nDate 03/14/2026   17:05\n\nTOTAL            $63.57\n\nAPPROVED\n'));
    const [work, ...more] = box.entries('work');
    assert.deepEqual([papersIn(work!).length, more, box.waiting(torrent)], [2, [], []]);
    assert.equal(box.last(), 'The receipt went to “Oil and filter changed” from Mar 14, 2026.');
  });

  test('neither the day nor the work can be read, so one is asked after the other', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', dayless({ ...oil, lines: [['¿Convxntional xxl & fxlter chxnge', 58.48]] })));
    const [first] = box.waiting(torrent);
    const next = { day: { on: '2026-03-14' }, work: { jobs: ['oil' as const] } };
    const { ask } = first!.question!;
    assert.ok(ask === 'day' || ask === 'work');
    const now = box.now(torrent);
    const rest = stillAsks(first!, next[ask], now, new Date());
    assert.equal(rest?.ask, ask === 'day' ? 'work' : 'day');
    assert.equal(stillAsks(first!, { ...next.day, ...next.work }, now, new Date()), null);
    await box.settle(first!, { ...next.day, ...next.work });
    assert.deepEqual([worksOf(box), box.waiting(torrent)], [['ponti 2026-03-14 oil'], []]);
  });
});

suite('incoming: two receipts in one file', () => {
  test('both are on their page, and one that is on two pages is on both', async () => {
    const pagesOf = (paper: Paper) => mattersIn([readIn(paper)], about, [today(torrent)]).map((matter) => (matter.is === 'visit' ? [matter.visit.number?.value, matter.visit.pages] : []));
    assert.deepEqual(pagesOf(await paperOf(torrent, beside(receipt(oil), receipt(tires)))), [['0118-226093', [0]], ['1407791206', [0]]]);
    assert.deepEqual(pagesOf(await paperOf(torrent, [...inTwo(brakes), receipt(tires)])), [['24417', [0, 1]], ['1407791206', [2]]]);
    assert.deepEqual(pagesOf(await paperOf(torrent, [receipt(oil), '', receipt(tires)])), [['0118-226093', [0, 1]], ['1407791206', [2]]]);
  });

  test('one gets its answer while the other one still asks', async (t) => {
    for (const file of [photo('1.jpg', beside(dayless(oil), dayless(tires))), pdf('1.pdf', dayless(oil), dayless(tires))]) {
      const box = await openBox(t, [torrent]);
      const isPhoto = file.name === '1.jpg';
      await box.add(file);
      assert.deepEqual(asksOf(box), [['day', 63.57, isPhoto], ['day', 27.18, isPhoto]]);
      await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
      assert.deepEqual([worksOf(box), asksOf(box)], [['ponti 2026-03-14 oil'], [['day', 27.18, false]]]);
      await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-02' });
      assert.deepEqual([worksOf(box), asksOf(box)], [['ponti 2026-03-14 oil', 'ponti 2026-05-02 tire-rotation'], []]);
      await box.undo();
      assert.deepEqual([worksOf(box), asksOf(box)], [['ponti 2026-03-14 oil'], [['day', 27.18, false]]]);
    }
  });

  test('Undo of the first answer asks about both again', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', beside(dayless(oil), dayless(tires))));
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
    await box.undo();
    assert.deepEqual([worksOf(box), asksOf(box)], [[], [['day', 63.57, true], ['day', 27.18, true]]]);
  });

  test('an estimate for later is no longer asked about when only its neighbor is open', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', beside(receipt(estimate), dayless(tires))));
    await box.settle(asked(box, 'done'), { done: false });
    assert.deepEqual(asksOf(box), [['day', 27.18, false]]);
    await box.settle(asked(box, 'day'), { on: '2026-05-02' });
    assert.deepEqual([asksOf(box), box.entries('to-do').length, worksOf(box)], [[], 1, ['ponti 2026-05-02 tire-rotation']]);
  });

  test('an estimate from long ago isn’t asked about because of its neighbor', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', beside(receipt({ ...estimate, on: '2024-11-02' }), dayless(tires))));
    assert.deepEqual(asksOf(box), [['day', 27.18, false]]);
  });

  test('those of two cars go to their cars, and each only asks there', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', beside(dayless(oil), receipt(ofCivic))));
    assert.deepEqual([worksOf(box), asksOf(box), asksOf(box, civic)], [['honda 2026-05-02 tire-rotation'], [['day', 63.57, false]], []]);
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
    assert.deepEqual([worksOf(box), asksOf(box), asksOf(box, civic)], [['honda 2026-05-02 tire-rotation', 'ponti 2026-03-14 oil'], [], []]);
  });

  test('the one that names a car which the log doesn’t have isn’t forgotten', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', beside(dayless({ ...tires, car: '2012 Honda CR-V' }), dayless(battery))));
    await box.isFor(torrent);
    assert.equal(box.last(), 'The receipt from Rim Country Tire needs you: which day was it?');
    assert.deepEqual([box.papers()[0]!.open, asksOf(box).length], [[0, 0.1], 2]);
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-02' });
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-06-02' });
    assert.deepEqual([worksOf(box), box.waiting(torrent)], [['ponti 2026-05-02 tire-rotation', 'ponti 2026-06-02 battery'], []]);
  });

  test('a paper that doesn’t say what waits on it asks about both too', async (t) => {
    const box = await openBox(t, [torrent, await paperOf(torrent, beside(dayless(oil), dayless(tires)), { by: 'claude' })]);
    assert.deepEqual(asksOf(box), [['day', 63.57, true], ['day', 27.18, true]]);
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
    assert.deepEqual(asksOf(box), [['day', 27.18, false]]);
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-02' });
    assert.deepEqual([worksOf(box), box.waiting(torrent)], [['ponti 2026-03-14 oil', 'ponti 2026-05-02 tire-rotation'], []]);
  });

  test('one that says which of them waits asks about that one', async (t) => {
    for (const [place, { number }] of [[0, oil], [0.1, tires]] as const) {
      const box = await openBox(t, [torrent, await paperOf(torrent, beside(dayless(oil), dayless(tires)), { open: [place] })]);
      assert.deepEqual(numbersOf(box), [number]);
    }
  });

  test('of two that look the same, the one that was answered isn’t asked about again', async (t) => {
    const next: Told = { ...oil, on: '2026-09-20', number: '0118-231877', miles: 156400 };
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', beside(dayless(oil), dayless(next))));
    assert.deepEqual(numbersOf(box), [oil.number, next.number]);
    await box.settle(box.waiting(torrent)[1]!, { on: next.on });
    assert.deepEqual([worksOf(box), numbersOf(box)], [['ponti 2026-09-20 oil'], [oil.number]]);
    await box.settle(box.waiting(torrent)[0]!, { on: oil.on });
    assert.deepEqual([worksOf(box), numbersOf(box)], [['ponti 2026-03-14 oil', 'ponti 2026-09-20 oil'], []]);
  });

  test('each is asked about once, even if the paper is read in another way by now', async (t) => {
    for (const open of [[0.1], [0, 0.1], [0.2]]) {
      const box = await openBox(t, [torrent, await paperOf(torrent, dayless(oil), { open })]);
      assert.deepEqual(asksOf(box), [['day', 63.57, false]]);
      await box.settle(box.waiting(torrent)[0]!, { on: '2026-03-14' });
      assert.deepEqual([worksOf(box), box.waiting(torrent)], [['ponti 2026-03-14 oil'], []]);
    }
    const box = await openBox(t, [torrent, await paperOf(torrent, beside(dayless(oil), dayless(tires)), { open: [0.2] })]);
    assert.deepEqual(numbersOf(box), [oil.number, tires.number]);
    await box.settle(box.waiting(torrent)[1]!, { on: '2026-05-02' });
    assert.deepEqual(numbersOf(box), [oil.number]);
  });

  test('keeping one of two on a page keeps both, and Undo asks about both again', async (t) => {
    for (const file of [photo('1.jpg', beside(dayless(oil), dayless(tires))), pdf('1.pdf', beside(dayless(oil), dayless(tires)), receipt(battery))]) {
      const box = await openBox(t, [torrent]);
      await box.add(file);
      const before = worksOf(box);
      await box.justKeep(box.waiting(torrent)[0]!);
      assert.deepEqual([box.waiting(torrent), worksOf(box)], [[], before]);
      await box.undo();
      assert.deepEqual([box.papers()[0]!.open, asksOf(box).length], [[0, 0.1], 2]);
    }
  });

  /** So that a mileage tells which car it is. */
  const stands = [entry(torrent, 'mileage', '2026-03-01', { odometer: miles(150900) }), entry(civic, 'mileage', '2026-04-20', { odometer: miles(10800) })];
  const near = { ...ofNobody, miles: 11_200 };

  test('one that went to the other car isn’t asked about next to the one that waits', async (t) => {
    const box = await openBox(t, [torrent, civic, ...stands]);
    await box.add(photo('1.jpg', beside(receipt(near), dayless(oil))));
    assert.deepEqual([worksOf(box), asksOf(box), asksOf(box, civic)], [['honda 2026-05-20 front-pads'], [['day', 63.57, false]], []]);
    await box.undo();
    assert.deepEqual([worksOf(box), asksOf(box), asksOf(box, civic)], [[], [['day', 63.57, false]], [[undefined, sumOf(ofNobody), false]]]);
  });

  test('after Undo each car asks about its own, even if only the other one was unclear', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', beside(dayless(ofCivic), receipt(oil))));
    assert.deepEqual([worksOf(box), numbersOf(box), numbersOf(box, civic)], [['ponti 2026-03-14 oil'], [], [ofCivic.number]]);
    await box.undo();
    assert.deepEqual([worksOf(box), numbersOf(box), numbersOf(box, civic)], [[], [oil.number], [ofCivic.number]]);
  });

  test('one that waits on two photos is asked about once, and its neighbor still is too', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', beside(receipt(ofNobody), receipt(ofCivic))));
    await box.undo();
    await box.move(box.papers()[0]!, torrent);
    assert.deepEqual(numbersOf(box), [ofNobody.number, ofCivic.number]);
    await box.add(photo('2.jpg', again(receipt(ofNobody))), { car: torrent.id });
    assert.deepEqual([worksOf(box), numbersOf(box)], [['ponti 2026-05-20 front-pads'], [ofCivic.number]]);
    await box.undo();
    assert.deepEqual([worksOf(box), numbersOf(box).sort()], [[], [ofCivic.number, ofNobody.number]]);
  });

  test('after Undo each car asks about its own, even if one of the receipts names none', async (t) => {
    const { car: _, ...ofNoCar } = oil;
    const box = await openBox(t, [torrent, civic, ...stands]);
    await box.add(photo('1.jpg', beside(receipt(ofNoCar), receipt(ofCivic))));
    assert.deepEqual(worksOf(box), ['honda 2026-05-02 tire-rotation', 'ponti 2026-03-14 oil']);
    await box.undo();
    assert.deepEqual([asksOf(box), asksOf(box, civic)], [[[undefined, 63.57, false]], [[undefined, 27.18, false]]]);
  });

  test('nobody is asked about the cover of a file with receipts', async (t) => {
    const cover = ['Vehicle file', 'Report title: Everything about this unit', 'Author: Front desk', 'Sorted by: day', 'Page count: 3'].join('\n');
    const box = await openBox(t, [torrent]);
    await box.add(pdf('1.pdf', cover, receipt(oil), receipt(tires), cover));
    assert.deepEqual([box.last(), box.waiting(torrent)], ['Filed 2 receipts.', []]);
    await box.add(pdf('2.pdf', receipt(battery), cover));
    assert.deepEqual([box.entries('work').length, box.waiting(torrent)], [3, []]);

    await box.add(pdf('3.pdf', cover));
    assert.match(box.last(), /^Glovebox can’t tell what “3.pdf” is about/, 'it is all that is in there');
    await box.add(pdf('4.pdf', receipt(brakes), cover.replaceAll(/(?=\b\w)/g, '¿')));
    assert.deepEqual([box.entries('work').length, box.waiting(torrent).at(-1)?.question], [4, { ask: 'what' }], 'nobody could read that page');
  });

  test('one whose car had to be asked for is asked about again after Undo', async (t) => {
    for (const last of [receipt(ofNobody), dayless(ofNobody)]) {
      const box = await openBox(t, [torrent, civic]);
      await box.add(pdf('1.pdf', receipt(oil), receipt(ofCivic), last));
      const before = worksOf(box);
      assert.deepEqual([box.questions(), before], [['car'], ['honda 2026-05-02 tire-rotation', 'ponti 2026-03-14 oil']]);
      await box.isFor(torrent);
      await box.undo();
      assert.deepEqual([box.questions(), worksOf(box)], [['car'], before]);
      await box.isFor(torrent);
      if (box.waiting(torrent).length > 0) await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-20' });
      assert.deepEqual([box.questions(), worksOf(box), box.waiting(torrent)], [[], [...before, 'ponti 2026-05-20 front-pads'], []]);
    }
  });

  test('one whose car was found out later asks for it again after Undo of both steps, and doesn’t go there by itself any more', async (t) => {
    const { miles: _, ...ofCivicOnly } = ofCivic;
    const last = receipt({ ...ofNobody, miles: 153500 });
    for (const file of [pdf('1.pdf', receipt(battery), receipt(ofCivicOnly), last), pdf('1.pdf', receipt(ofCivicOnly), beside(receipt(battery), last))]) {
      const box = await openBox(t, [torrent, civic]);
      await box.add(file);
      const { stuck } = box.intake.state();
      assert.deepEqual([box.questions(), worksOf(box).length], [['car'], 2]);
      await box.others(...stands);
      await box.later(3000);
      assert.deepEqual([box.questions(), worksOf(box).length], [[], 3]);
      await box.undo();
      await box.later(3000);
      assert.deepEqual([worksOf(box), asksOf(box), box.intake.state().stuck], [[], [[undefined, sumOf(battery), false]], stuck]);
      await box.isFor(torrent);
      assert.deepEqual([worksOf(box), box.questions()], [['ponti 2026-05-20 front-pads'], []]);
    }
  });

  test('after Undo one that is in the log already is quiet, and the other one still asks', async (t) => {
    for (const file of [photo('2.jpg', beside(receipt(oil), dayless(tires))), pdf('2.pdf', receipt(oil), dayless(tires)), photo('2.jpg', beside(receipt(oil), receipt(tires)))]) {
      const box = await openBox(t, [torrent]);
      await box.add(photo('1.jpg', receipt(oil)));
      await box.add(file);
      await box.undo();
      assert.deepEqual([worksOf(box), asksOf(box).map(([, cost, isShared]) => [cost, isShared])], [['ponti 2026-03-14 oil'], [[27.18, false]]]);
      await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-02' });
      assert.deepEqual([worksOf(box), box.waiting(torrent), box.entries('work').map(({ papers }) => papers!.length)], [['ponti 2026-03-14 oil', 'ponti 2026-05-02 tire-rotation'], [], [1, 1]]);
    }
  });

  test('Undo asks about what it takes back, and what Claude has put aside meanwhile stays there', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', beside(receipt(oil), dayless(tires))));
    const { open: _, ...paper } = box.papers()[0]!;
    await box.others(changed(paper, { kept: true }));
    await box.undo();
    assert.deepEqual([worksOf(box), asksOf(box)], [[], [[undefined, 63.57, false]]]);
  });

  test('what Claude has put aside stays there when another receipt of the file gets its car', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', beside(dayless(oil), receipt({ ...tires, car: '2015 Ford F-150' }))));
    assert.deepEqual([asksOf(box), box.questions()], [[['day', 63.57, false]], ['car']]);
    await box.others(changed(box.papers()[0]!, { kept: true }));
    await box.isFor(torrent);
    assert.deepEqual([worksOf(box), asksOf(box), box.questions()], [['ponti 2026-05-02 tire-rotation'], [], []]);
  });

  test('one whose day can’t be read is known by its number, whichever of its photos comes first', async (t) => {
    const [scan, clear] = [pdf('scan.pdf', receipt(battery), dayless(oil)), photo('oil.jpg', receipt(oil))];
    for (const files of [[scan, clear], [clear, scan]]) {
      const box = await openBox(t, [torrent]);
      for (const file of files) await box.add(file!);
      assert.deepEqual([worksOf(box), box.waiting(torrent), box.entries('work').map(({ papers }) => papers!.length).sort()], [['ponti 2026-03-14 oil', 'ponti 2026-06-02 battery'], [], [1, 2]]);
    }
  });

  test('an answer about one page leaves what waits on another page of the same invoice', async (t) => {
    const first = await paperOf(torrent, receipt(oil));
    const pages = [await paperOf(torrent, dayless(tires), { with: first.id, open: [0] }), await paperOf(torrent, dayless(battery), { with: first.id, open: [0] })];
    const box = await openBox(t, [torrent, first, ...pages, { ...entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], cost: { amount: 63.57, currency: 'USD' } }), papers: [first.id] }]);
    const [one, other] = asksOf(box);
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-02' });
    assert.deepEqual([one![0], asksOf(box)], ['day', [other]]);
  });

  test('a photo of two that are both in the log has nothing more to ask', async () => {
    const works = [entry(torrent, 'work', '2026-03-14', { jobs: ['oil'], cost: { amount: 63.57, currency: 'USD' } }), entry(torrent, 'work', '2026-05-02', { jobs: ['tire-rotation'], cost: { amount: 27.18, currency: 'USD' } })];
    const both = await paperOf(torrent, beside(receipt(oil), receipt(tires)), { open: [0] });
    const [first, second] = works.map((work) => ({ ...work, papers: [both.id] }));
    const now = today(torrent, both, first!, second!);
    const news = fileSettled(now.waiting, now, about, new Date()).flatMap(({ entries, papers }) => [...entries, ...papers]);
    const after = today(torrent, ...merge([both, first!, second!], news));
    assert.deepEqual([now.waiting.length, after.waiting, after.entries.length], [1, [], 2]);
  });
});

/** It goes by the rest of its file, and not by which cars are in the log. */
suite('incoming: a receipt that names no car', () => {
  const ofFord: Told = { ...ofCivic, number: '1407799315', car: '2015 Ford F-150', miles: 84_210 };
  const both = [pdf('1.pdf', receipt(ofFord), receipt(ofNobody)), pdf('1.pdf', receipt(ofNobody), receipt(ofFord)), photo('1.jpg', beside(receipt(ofNobody), receipt(ofFord)))];

  test('next to one of a car that isn’t in the log, it waits together with that one', async (t) => {
    for (const file of both) {
      const box = await openBox(t, [civic]);
      await box.add(file);
      await box.later();
      const [stuck, ...others] = box.intake.state().stuck;
      assert.deepEqual([stuck?.why.is === 'car' && stuck.why.matters.length, others, worksOf(box), box.papers()], [2, [], [], []]);
      await box.act(() => box.intake.isForNew(stuck!.id));
      assert.deepEqual([box.questions(), worksOf(box), await box.left()], [[], ['ford- 2026-05-02 tire-rotation', 'ford- 2026-05-20 front-pads'], []]);
    }
  });

  test('it goes along as soon as somebody adds that car', async (t) => {
    for (const file of both) {
      const box = await openBox(t, [civic]);
      await box.add(file);
      await box.others(newCar('2015 Ford F-150'));
      await box.later(3000);
      assert.deepEqual([box.questions(), worksOf(box), await box.left()], [[], ['ford- 2026-05-02 tire-rotation', 'ford- 2026-05-20 front-pads'], []]);
    }
  });

  test('on the page of a car that the rest of its file isn’t about, it asks on its own', async (t) => {
    for (const cars of [[civic], [torrent, civic]]) {
      const box = await openBox(t, cars);
      await box.add(both[0]!, { car: civic.id });
      await box.later();
      assert.deepEqual([box.questions(), worksOf(box)], [['car', 'car'], []]);
      const own = box.intake.state().stuck.find(({ why }) => why.is === 'car' && !why.which.other)!;
      assert.equal(own.why.is === 'car' && own.why.which.choices[0], civic.id);
      await box.isFor(civic, own);
      await box.later();
      assert.deepEqual([box.questions(), worksOf(box)], [['car'], ['honda 2026-05-20 front-pads']]);
    }
  });

  test('between two cars of its file, the mileage tells which one, or its owner', async (t) => {
    const file = (miles?: number) => pdf('1.pdf', receipt(oil), receipt(ofCivic), receipt(miles ? { ...ofNobody, miles } : ofNobody));
    for (const [km, whose] of [[11_510, 'honda'], [153_800, 'ponti']] as const) {
      const box = await openBox(t, [torrent, civic]);
      await box.add(file(km));
      assert.deepEqual([box.questions(), worksOf(box).filter((work) => work.includes('front-pads'))], [[], [`${whose} 2026-05-20 front-pads`]]);
    }
    const box = await openBox(t, [torrent, civic]);
    await box.add(file());
    await box.later();
    assert.deepEqual([box.questions(), worksOf(box).length], [['car'], 2]);
  });

  test('while it still asks on one scan, it isn’t taken for deleted on the next one', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(pdf('1.pdf', receipt(oil), receipt(ofCivic), receipt(ofNobody)));
    assert.deepEqual(box.questions(), ['car']);
    await box.add(pdf('2.pdf', again(receipt(oil)), receipt(ofNobody)));
    await box.later();
    assert.deepEqual([box.questions(), worksOf(box)], [[], ['honda 2026-05-02 tire-rotation', 'ponti 2026-03-14 oil', 'ponti 2026-05-20 front-pads']]);
  });

  test('it goes to the car whose log tells of it, but not to one that has another receipt of that day', async (t) => {
    const line = (car: string, cost = sumOf(ofNobody)) => `${car},${ofNobody.on},,Front brake pads replaced,${cost}`;
    const list = (...lines: string[]) => new File([['Vehicle,Date,Odometer,Service,Cost', ...lines, '2026 Honda Civic Hybrid,2026-06-14,4100,Tire rotation,30.00'].join('\n')], 'fleet.csv');
    const [mine, theirs] = [line('2008 Pontiac Torrent'), line('2026 Honda Civic Hybrid')];
    const isFiled = (box: Box) => assert.deepEqual([box.questions(), worksOf(box), papersIn(box.entries('work', torrent)[0]!).length], [[], ['honda 2026-06-14 tire-rotation', 'ponti 2026-05-20 front-pads'], 2]);

    const listFirst = await openBox(t, [torrent, civic]);
    await listFirst.add(list(mine));
    await listFirst.add(photo('1.jpg', receipt(ofNobody)));
    isFiled(listFirst);

    const listLast = await openBox(t, [torrent, civic]);
    await listLast.add(photo('1.jpg', receipt(ofNobody)));
    assert.deepEqual(listLast.questions(), ['car']);
    await listLast.add(list(mine));
    await listLast.later();
    isFiled(listLast);

    // The same work at the same shop on the same day, but for the other car.
    await listFirst.add(photo('2.jpg', receipt({ ...ofNobody, number: '3319' })));
    assert.deepEqual([listFirst.questions(), worksOf(listFirst).length], [['car'], 2]);

    for (const lines of [[mine, theirs], [line('2008 Pontiac Torrent', 99)]]) {
      const unclear = await openBox(t, [torrent, civic]);
      await unclear.add(list(...lines));
      await unclear.add(photo('1.jpg', receipt(ofNobody)));
      assert.deepEqual(unclear.questions(), ['car']);
    }
    const inView = await openBox(t, [torrent, civic]);
    await inView.add(list(mine));
    await inView.add(photo('1.jpg', receipt(ofNobody)), { car: civic.id });
    assert.deepEqual([inView.questions(), papersIn(inView.entries('work', torrent)[0]!).length], [[], 1], 'its owner has said which car it is');
  });

  test('a line of a spreadsheet without a car isn’t put with the only one in the log', async (t) => {
    const rows = ['Vehicle,Date,Odometer,Service,Cost', '2015 Ford F-150,2025-06-14,84100,Oil change,60.00', ',2025-08-01,,Battery replaced,180.00'];
    const box = await openBox(t, [civic]);
    await box.add(new File([rows.join('\n')], 'fleet.csv'));
    await box.later();
    assert.deepEqual([box.questions(), worksOf(box)], [['car'], []]);
    await box.act(() => box.intake.isForNew(box.intake.state().stuck[0]!.id));
    assert.deepEqual([box.questions(), worksOf(box)], [[], ['ford- 2025-06-14 oil', 'ford- 2025-08-01 battery']]);

    const more = await openBox(t, [civic]);
    await more.add(new File([[...rows, '2026 Honda Civic Hybrid,2026-06-14,4100,Tire rotation,30.00'].join('\n')], 'fleet.csv'));
    await more.later();
    assert.deepEqual(worksOf(more), ['honda 2026-06-14 tire-rotation']);
    assert.ok(more.questions().length > 0);
  });
});

suite('incoming: a page that comes in later', () => {
  const [first, second] = inTwo(brakes);
  /** What came of the invoice: what it cost, and from how many papers. */
  const invoice = (box: Box) => box.entries('work').filter(({ on }) => on === brakes.on).map((work) => [work.jobs.join('+'), work.cost?.amount, papersIn(work).length]);
  const whole = [['front-pads+brake-fluid', sumOf(brakes), 2]];

  test('the first one finds the second one that asks for its car, whatever came in between', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('2.jpg', second));
    await box.add(photo('3.jpg', receipt(oil)));
    assert.deepEqual(box.questions(), ['car']);
    await box.add(photo('1.jpg', first));
    assert.deepEqual([invoice(box), box.questions(), box.waiting(torrent), await box.left()], [whole, [], [], []]);
  });

  test('the first one finds the second one that asks for its day', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('2.jpg', second));
    await box.add(photo('3.jpg', receipt(oil)));
    assert.deepEqual(asksOf(box), [['day', sumOf(brakes), false]]);
    await box.add(photo('1.jpg', first));
    assert.deepEqual([invoice(box), box.waiting(torrent)], [whole, []]);
  });

  test('the second one finds the first one, even days later', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', first));
    await box.add(photo('3.jpg', receipt(oil)));
    const before = box.entries('work');
    await box.later(3 * 24 * 60 * 60_000);
    await box.add(photo('2.jpg', second));
    assert.deepEqual([invoice(box), box.questions(), box.waiting(torrent)], [whole, [], []]);
    await box.undo();
    await box.later();
    assert.deepEqual([box.entries('work'), box.questions(), box.waiting(torrent)], [before, [], []]);
  });

  test('two scans are pages of one invoice too', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(pdf('2.pdf', second));
    await box.add(pdf('3.pdf', receipt(oil)));
    await box.add(pdf('1.pdf', first));
    assert.deepEqual([invoice(box), box.questions(), box.waiting(torrent)], [whole, [], []]);
  });

  test('one that names another car than the first one was put to asks about it', async (t) => {
    const box = await openBox(t, [torrent]);
    const [front, back] = inTwo({ ...brakes, car: '2019 Ram 1500' });
    await box.add(photo('2.jpg', back));
    await box.add(photo('1.jpg', front));
    assert.deepEqual([worksOf(box), box.questions(), asksOf(box)], [[], ['car'], [['day', sumOf(brakes), false]]]);
  });

  test('the same number at another shop is another invoice', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', first));
    await box.add(photo('3.jpg', receipt(oil)));
    await box.add(photo('2.jpg', inTwo({ ...brakes, shop: 'rim' })[1]));
    assert.deepEqual([invoice(box).map(([, , papers]) => papers), box.questions()], [[1], ['car']]);
  });
});

suite('incoming: the shopping list', () => {
  const pads = () => newEntry('to-do', torrent.id, { by: 'owner', text: 'Front brake pads', job: 'front-pads', buy: { supply: 'front-pads' } }, new Date(2026, 10, 20, 12));
  const bought = fromStore(['Front brake pads, ceramic', 54.99]);
  const stateOf = (box: Box) => box.entries('to-do').map(({ done, buy }) => [done, buy?.fits]);

  test('the same receipt twice ticks an item off once', async (t) => {
    const box = await openBox(t, [torrent, pads()]);
    await box.add(photo('1.jpg', bought));
    const [item] = box.entries('to-do');
    assert.deepEqual([item!.done, box.last()], ['2026-12-02', 'The receipt from Big Valley Auto Parts needs you: are the parts in the car? 1 thing on the shopping list is ticked off.']);
    await box.add(photo('1.jpg', bought));
    await box.add(photo('2.jpg', again(bought)));
    assert.deepEqual(box.entries('to-do'), [item]);
    assert.doesNotMatch(box.last(), /shopping list/);
  });

  test('Undo puts an item back, and only an item that this receipt has ticked off', async (t) => {
    const item = pads();
    const box = await openBox(t, [torrent, item]);
    await box.add(photo('1.jpg', bought));
    await box.undo();
    assert.deepEqual(stateOf(box), [[undefined, undefined]]);
    await box.buy(box.entries('to-do')[0]!);
    const ticked = stateOf(box);
    await box.add(photo('2.jpg', again(bought)));
    assert.equal(stateOf(box)[0]![0], ticked[0]![0]);
    await box.undo();
    assert.deepEqual(stateOf(box), ticked);
  });

  test('an item that its owner took off the list stays off', async (t) => {
    const box = await openBox(t, [torrent, pads()]);
    await box.takeOff(box.entries('to-do')[0]!);
    await box.add(photo('1.jpg', bought));
    await box.settle(box.waiting(torrent)[0]!, { done: true });
    assert.deepEqual([box.entries('to-do'), worksOf(box)], [[], ['ponti 2026-12-02 front-pads']]);
  });
});

suite('incoming: what the owner took out stays out', () => {
  test('a value that they cleared doesn’t come back with the answer about another photo', async () => {
    const paper = await paperOf(torrent, receipt(brakes));
    const work = newEntry('work', torrent.id, { by: 'owner', on: '2026-11-21', odometer: miles(158356), jobs: ['front-pads', 'brake-fluid'], doneBy: 'shop', shop: 'Lopez & Daughter Auto Repair', papers: [paper.id] }, new Date(2026, 11, 20, 13));
    const next = await paperOf(torrent, dayless(brakes));
    const now = today(torrent, paper, next, work);
    const waiting = { matter: mattersIn([readIn(next)], about, [now])[0]!, papers: [next], question: { ask: 'day' as const, choices: [] }, fits: null, sharesPage: false };
    const { entries: [filed] } = fileAnswered(waiting, { on: '2026-11-21' }, now, new Date(), about);
    assert.deepEqual([filed!.id, 'cost' in filed! && filed.cost, papersIn(filed!)], [work.id, false, [paper.id, next.id]]);
  });

  test('without the paper of a wrong receipt, its entries go too if that is wanted', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt({ ...brakes, advice: 'We recommend: replace engine air filter, dirty' })));
    assert.deepEqual([box.entries('work').length, box.entries('to-do').length], [1, 1]);
    const before = box.all();
    await box.removePaper(box.papers()[0]!, true);
    assert.deepEqual([box.all(), box.last()], [[torrent], 'Deleted the photo and 2 entries.']);
    await box.undo();
    assert.deepEqual(new Set(box.all()), new Set(before));
  });
});

suite('incoming: Claude and the others', () => {
  test('a paper of Claude is read, and another photo of it goes to the entry that Claude wrote', async (t) => {
    const box = await openBox(t, [torrent]);
    const file = photo('1.jpg', receipt(oil));
    const { hash } = await openPaper(file);
    const paper = newPaper(torrent.id, { by: 'claude', name: '1.jpg', type: 'image/jpeg', hash });
    await box.shelf.keepFile(paper, file);
    await box.others(paper, newEntry('work', torrent.id, { by: 'claude', on: '2026-03-14', jobs: ['oil'], text: 'Used the thicker oil', papers: [paper.id] }));
    assert.deepEqual([box.heard, typeof box.papers()[0]!.read], [[], 'object']);
    await box.add(photo('2.jpg', again(receipt(oil))));
    const [work, ...more] = box.entries('work');
    assert.deepEqual([work!.text, papersIn(work!).length, more], ['Used the thicker oil', 2, []]);
  });

  test('of two questions about one file, leaving out one keeps the other', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(pdf('all.pdf', receipt({ ...ofNobody, car: '2014 Ford Escape' }), receipt({ ...oil, car: '2012 Honda CR-V' })));
    await box.leaveOut(box.intake.state().stuck.find(({ why }) => why.is === 'car' && why.which.other === '2012 Honda CR-V'));
    assert.deepEqual([box.questions(), await box.left()], [['car'], ['all.pdf']]);
    await box.isFor(torrent);
    assert.deepEqual([worksOf(box), await box.left()], [['ponti 2026-05-20 front-pads'], []]);
  });

  test('a better photo doesn’t change what the owner has corrected on the entry', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(brakes)));
    await box.edit(box.entries('work')[0]!, { jobs: ['front-pads'], cost: undefined });
    await box.add(photo('2.jpg', again(receipt(brakes))), { insteadOf: box.papers()[0]!.id });
    const [work, ...more] = box.entries('work');
    assert.deepEqual([work!.jobs, work!.cost, more, box.papers().map(({ name }) => name)], [['front-pads'], undefined, [], ['2.jpg']]);
  });
});

suite('incoming: a better photo', () => {
  const list = (...rows: readonly (readonly [on: string, miles: string, number: string, what: string, sum: string])[]) => [
    'LOPEZ & DAUGHTER AUTO REPAIR   (520) 555-0117', 'SERVICE HISTORY REPORT', '2008 Pontiac Torrent       VIN 2CKDL43F086000417', '',
    'Date          Mileage     Invoice     Service                          Amount',
    ...rows.map(([on, at, number, what, sum]) => `${on.padEnd(14)}${at.padEnd(12)}${number.padEnd(12)}${what.padEnd(33)}${sum}`),
  ].join('\n');

  test('what the owner writes while it is kept stays', async (t) => {
    let write = async () => {};
    class Slow extends Shelf {
      override async keepFile(...given: Parameters<Shelf['keepFile']>) {
        await write();
        return super.keepFile(...given);
      }
    }
    const shelf = new Slow();
    const box = await openBox(t, [torrent], { shelf });
    await box.add(photo('1.jpg', receipt(brakes)));
    const [mine] = box.entries('work');
    write = () => shelf.save(changed(mine!, { text: 'Asked for the thicker pads' }));
    await box.add(photo('2.jpg', again(receipt(brakes))), { insteadOf: box.papers()[0]!.id });
    const [work, ...more] = box.entries('work');
    assert.deepEqual([work!.text, papersIn(work!), more], ['Asked for the thicker pads', box.papers().map(({ id }) => id), []]);
  });

  test('a page that is closed while it saves leaves no visit twice', async (t) => {
    let isClosed = false;
    class Closing extends Shelf {
      override async save(...records: Parameters<Shelf['save']>) {
        await super.save(...records);
        if (isClosed) await new Promise(() => {});
      }
    }
    const box = await openBox(t, [torrent], { shelf: new Closing() });
    await box.add(photo('1.jpg', receipt({ ...brakes, miles: 153356 })));
    const [old] = box.papers();
    isClosed = true;
    void box.intake.add([photo('2.jpg', receipt(brakes))], { insteadOf: old!.id });
    await until(() => box.papers().every(({ id }) => id !== old!.id));
    assert.deepEqual([worksOf(box), box.papers().map(({ name }) => name)], [['ponti 2026-11-21 front-pads+brake-fluid'], ['2.jpg']]);
  });

  test('a line that isn’t on it can still be put right by the next one', async (t) => {
    const box = await openBox(t, [torrent]);
    const [march, november] = [['03/14/2026', '151,204', '226093', 'Oil change', '63.57'], ['11/21/2025', '148,356', '24017', 'Front brake pads replaced', '575.09']] as const;
    const january = (sum: string) => ['01/08/2026', '149,310', '225871', 'Tire rotation', sum] as const;
    await box.add(photo('1.jpg', list(march, january('¿25.00'), november)));
    assert.deepEqual(box.entries('work').map(({ on, cost }) => [on, cost?.amount]).sort(), [['2025-11-21', 575.09], ['2026-01-08', undefined], ['2026-03-14', 63.57]]);
    await box.add(photo('2.jpg', list(march, november)), { insteadOf: box.papers()[0]!.id });
    await box.add(photo('3.jpg', list(march, january('25.00'), november)), { insteadOf: box.papers()[0]!.id });
    assert.deepEqual(box.entries('work').map(({ on, cost }) => [on, cost?.amount]).sort(), [['2025-11-21', 575.09], ['2026-01-08', 25], ['2026-03-14', 63.57]]);
  });
});

suite('incoming: again, by hand and taken back', () => {
  test('the same file again goes to the car where its owner has moved it', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', receipt(tires)));
    await box.move(box.papers()[0]!, civic);
    await box.add(photo('1.jpg', receipt(tires)));
    assert.deepEqual([worksOf(box), box.papers().map(({ car }) => car), box.last()], [['honda 2026-05-02 tire-rotation'], [civic.id], 'You have this receipt already.']);
  });

  test('what settles by itself leaves the message that is there, with its Undo', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', fromStore(['Front brake pads, ceramic', 54.99])));
    await box.write(torrent, 'work', { on: '2026-12-05', jobs: ['front-pads'], doneBy: 'owner' });
    await box.later();
    assert.deepEqual([box.last(), box.canUndo()], ['Saved. That also settled the receipt from Big Valley Auto Parts.', true]);
    await box.undo();
    assert.deepEqual(worksOf(box), []);
  });

  test('a receipt that turns out to be for the other car only asks there', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(pdf('1.pdf', receipt(oil), receipt(ofCivic), receipt(ofNobody)));
    await box.isFor(torrent);
    await box.undo();
    assert.deepEqual([box.questions(), box.waiting(torrent)], [['car'], []]);
    await box.isFor(civic);
    assert.deepEqual([worksOf(box), box.waiting(torrent)], [['honda 2026-05-02 tire-rotation', 'honda 2026-05-20 front-pads', 'ponti 2026-03-14 oil'], []]);
  });

  test('a photo stays with its entry deleted while the other receipt on it still asks', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(pdf('1.pdf', receipt(oil), dayless(tires)));
    await box.remove(box.entries('work')[0]!);
    assert.deepEqual([worksOf(box), asksOf(box)], [[], [['day', 27.18, false]]]);
  });

  test('Undo of an entry by hand brings back the question that it had settled', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', fromStore(['Front brake pads, ceramic', 54.99])));
    await box.write(torrent, 'work', { on: '2026-12-05', jobs: ['front-pads'], doneBy: 'owner' });
    await box.later();
    assert.equal(box.last(), 'Saved. That also settled the receipt from Big Valley Auto Parts.');
    await box.undo();
    await box.later();
    assert.deepEqual([worksOf(box), asksOf(box)], [[], [['fitted', 54.99, false]]]);
  });

  test('the same photo again while the first one asks is one question', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', receipt(ofNobody)));
    await box.add(photo('1.jpg', receipt(ofNobody)));
    assert.equal(box.questions().length, 1);
    await box.isFor(torrent);
    assert.deepEqual([box.papers().length, box.questions(), await box.left()], [1, [], []]);
  });

  test('of two photos that ask together, one can be taken out of the folder by hand', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    const pages = inTwo({ ...brakes, car: undefined as never, miles: undefined as never });
    await box.add([photo('1.jpg', pages[0]), photo('2.jpg', pages[1])]);
    assert.deepEqual(box.questions(), ['car']);
    await box.act(() => box.inbox.done('1.jpg'));
    assert.deepEqual([await box.left(), box.questions()], [['2.jpg'], ['car']]);
  });

  test('two receipts on one photo are counted as two', async (t) => {
    const box = await openBox(t, [torrent]);
    const both = beside(receipt(oil), receipt(tires));
    await box.add(photo('1.jpg', both));
    await box.add([photo('2.jpg', again(both)), photo('3.jpg', receipt(battery))]);
    assert.equal(box.last(), 'Filed 3 receipts.');
  });

  test('a receipt on two photos is one receipt when it is taken back', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add([photo('1.jpg', inTwo(brakes)[0]), photo('2.jpg', inTwo(brakes)[1])]);
    await box.undo();
    assert.equal(box.last(), 'Taken back. The receipt is still here.');
  });

  test('a ZIP file that there is no room to unpack for asks', async (t) => {
    class Full extends InboxInMemory {
      isFull = false;
      override async put(file: File) {
        if (this.isFull) throw new DOMException('No room', 'QuotaExceededError');
        return super.put(file);
      }
    }
    const inbox = new Full();
    const box = await openBox(t, [torrent], { inbox });
    await box.act(async () => {
      await inbox.put(new File([zip(new Map([['a.csv', new TextEncoder().encode(fleet)]]))], 'all.zip'));
      inbox.isFull = true;
      await box.intake.look();
    });
    assert.deepEqual([box.questions(), await box.left()], [['full'], ['all.zip']]);
  });

  test('Undo of a better photo of something that asks brings the question back', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', receipt(ofNobody), 0.4));
    await box.add(photo('2.jpg', receipt({ ...ofNobody, car: '2008 Pontiac Torrent' })), { insteadOf: box.intake.state().stuck[0]!.id });
    assert.deepEqual([worksOf(box), box.questions()], [['ponti 2026-05-20 front-pads'], []]);
    await box.undo();
    await box.later();
    assert.deepEqual([worksOf(box), box.questions(), await box.left()], [[], ['car'], ['1.jpg']]);
  });

  test('a cost that its owner cleared stays away when they answer for another photo', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(pdf('1.pdf', receipt(brakes)));
    await box.edit(box.entries('work')[0]!, { cost: undefined });
    // By its number it goes there on its own.
    await box.others(await paperOf(torrent, dayless(brakes)));
    await box.others(await paperOf(torrent, dayless(brakes).replace('24417', '¿24417')));
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-11-21' });
    const [work, ...more] = box.entries('work');
    assert.deepEqual([work!.cost, papersIn(work!).length, more], [undefined, 3, []]);
  });

  test('a reminder that a receipt had ticked off is open again without its work', async (t) => {
    const mine = entry(torrent, 'to-do', '2026-01-10', { text: 'Replace the front brake pads', job: 'front-pads' });
    for (const isPaper of [false, true]) {
      const box = await openBox(t, [torrent, mine]);
      await box.add(photo('1.jpg', receipt(brakes)));
      assert.equal(box.entries('to-do')[0]!.done, '2026-11-21');
      await (isPaper ? box.removePaper(box.papers()[0]!, true) : box.remove(box.entries('work')[0]!));
      assert.deepEqual([worksOf(box), box.entries('to-do').map(({ done }) => done)], [[], [undefined]]);
      await box.undo();
      assert.equal(box.entries('to-do')[0]!.done, '2026-11-21');
    }
  });

  test('what its owner has ticked off stays so when lines of a list with the same job go', async (t) => {
    const box = await openBox(t, [torrent, entry(torrent, 'to-do', '2026-01-10', { text: 'Oil', job: 'oil' })]);
    await box.tick(box.entries('to-do')[0]!);
    await box.add(new File([['Date,Odometer,Service', ...[...'123456789'].map((month) => `2025-0${month}-14,${140_000 + Number(month) * 400},Oil change`), ''].join('\n')], 'log.csv'));
    assert.equal(box.entries('work').length, 9);
    for (const work of box.entries('work')) await box.remove(work);
    assert.deepEqual([box.entries('work'), box.entries('to-do').map(({ done }) => done)], [[], ['2026-12-27']]);
  });

  test('a list ticks reminders off as well, but only with what is new to the log', async (t) => {
    const mine = (on: string, job: JobId, filled: Partial<Todo> = {}) => entry(torrent, 'to-do', on, { text: job, job, ...filled });
    const box = await openBox(t, [torrent, mine('2026-01-10', 'front-pads'), mine('2026-12-01', 'oil'), mine('2026-01-12', 'tire-rotation', { due: { on: '2026-12' } })]);
    const done = () => box.entries('to-do').map(({ job, done }) => [job, done]).sort();
    const [before, after] = [[['front-pads', undefined], ['oil', undefined], ['tire-rotation', undefined]], [['front-pads', '2026-03-14'], ['oil', undefined], ['tire-rotation', undefined]]];
    const lines = ['Date,Odometer,Service,Cost', '2026-11-21,158356,"Front brake pads replaced, oil change",586.31', '2026-03-14,151204,Front brake pads replaced,250.00', '2026-02-01,150100,Tire rotation,25.00'];
    const add = async (...more: string[]) => box.add(new File([[...lines, ...more, ''].join('\n')], 'log.csv'));
    await add();
    assert.deepEqual(done(), after, 'the first of two, and nothing that was put on the list later or is meant for the next time');
    await box.undo();
    assert.deepEqual(done(), before);
    await add();
    assert.deepEqual(done(), after);
    await box.others(changed(box.entries('to-do').find(({ job }) => job === 'front-pads')!, { done: undefined }));
    await add('2026-12-10,158900,Wiper blades replaced,30.00');
    assert.deepEqual([done(), box.entries('work').length], [before, 4], 'its owner has opened it again');
  });
});
