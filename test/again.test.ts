import assert from 'node:assert/strict';
import { suite, test, type TestContext } from 'node:test';
import { packCopy } from '../src/core/copy.ts';
import { papersIn, type Paper } from '../src/core/records.ts';
import { InboxInMemory } from '../src/web/scan/inbox.ts';
import { CantOpen } from '../src/web/scan/open-kind.ts';
import { OutOfReach, Shelf } from '../src/web/shelf.ts';
import { civic, entry, torrent } from './log.ts';
import { beside, inTwo, openBox, openPaper, paperOf, pdf, photo, receipt, type Box, type Told } from './papers-help.ts';

const nobody: Told = { shop: 'earl', on: '2026-05-20', number: '3318', lines: [['Replace front brake pads', 189]] };
const oil: Told = { shop: 'dusty', on: '2026-03-14', number: '0118', car: '2008 Pontiac Torrent', lines: [['Conventional oil change 5W-30', 49.99], ['Oil filter', 8.49]] };
const ofCivic: Told = { shop: 'lopez', on: '2026-12-05', number: '1407', car: '2026 Honda Civic Hybrid', lines: [['Rotate tires', 25]] };
const ofRam: Told = { shop: 'lopez', on: '2026-11-05', number: '1511', car: '2019 Ram 1500', lines: [['Replace battery', 180]] };
const list = 'Date,Odometer,Service,Cost,Notes\n2025-10-02,147000,Oil change,52.10,\n2025-04-11,143100,Tire rotation,25.00,\n';
const works = (box: Box) => box.entries('work').map(({ car, on, jobs }) => `${car.slice(5, 10)} ${on} ${jobs.join('+')}`).sort();
const whose = (box: Box) => box.papers().map(({ car }) => car.slice(5, 10)).sort();
/** The work, the papers, the questions and what is in the inbox. */
const state = async (box: Box) => [works(box), whose(box), box.questions(), (await box.left()).sort()];

/** Whoever has named the wrong car gets the question back. */
suite('which car, taken back', () => {
  test('with one car, the receipt of another is asked about as often as it takes', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(ofCivic)));
    for (let time = 0; time < 3; time += 1) {
      assert.deepEqual(await state(box), [[], [], ['car'], ['1.jpg']]);
      await box.isFor(torrent);
      assert.deepEqual(await state(box), [['ponti 2026-12-05 tire-rotation'], ['ponti'], [], []]);
      await box.undo();
      await box.later();
    }
    await box.act(() => box.intake.isForNew(box.intake.state().stuck[0]!.id));
    assert.deepEqual(await state(box), [['honda 2026-12-05 tire-rotation'], ['honda'], [], []]);
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car'], ['1.jpg']]);
    assert.equal(box.all().filter(({ kind }) => kind === 'car').length, 1);
  });

  test('after the wrong car comes the right one, and the file is the same byte for byte', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    const file = pdf('1.pdf', receipt(nobody));
    await box.add(file);
    await box.isFor(civic);
    assert.deepEqual(await state(box), [['honda 2026-05-20 front-pads'], ['honda'], [], []]);
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car'], ['1.pdf']]);
    assert.equal(await (await box.inbox.file('1.pdf'))!.text(), await file.text());
    await box.isFor(torrent);
    assert.deepEqual(await state(box), [['ponti 2026-05-20 front-pads'], ['ponti'], [], []]);
    assert.equal(await (await box.shelf.file(box.papers()[0]!))!.text(), await file.text());
  });

  test('a second question after the car has an Undo of its own', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', receipt(nobody).replace('Date ', 'Date ¿')));
    await box.isFor(torrent);
    assert.equal(box.waiting(torrent)[0]?.question?.ask, 'day');
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car'], ['1.jpg']]);
    await box.isFor(torrent);
    await box.settle(box.waiting(torrent)[0]!, { on: '2026-05-20' });
    assert.deepEqual(await state(box), [['ponti 2026-05-20 front-pads'], ['ponti'], [], []]);
    await box.undo();
    await box.later();
    assert.deepEqual([await state(box), box.waiting(torrent)[0]?.question?.ask], [[[], ['ponti'], [], []], 'day']);
  });

  test('a spreadsheet waits for its car again', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(new File([list], 'maintenance.csv'));
    assert.deepEqual(box.questions(), ['car']);
    await box.isFor(civic);
    assert.equal(box.entries('work', civic).length, 2);
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car'], ['maintenance.csv']]);
  });

  test('of two receipts in one file, both ask again', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', beside(receipt({ ...nobody, car: '2014 Ford Escape' }), receipt(ofRam))));
    await box.isFor(torrent);
    assert.deepEqual(await state(box), [['ponti 2026-05-20 front-pads'], ['ponti'], ['car'], ['1.jpg']]);
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car', 'car'], ['1.jpg']]);
  });

  test('of two receipts in one file, only the one that asked leaves the log', async (t) => {
    for (const car of [civic, torrent]) {
      const box = await openBox(t, [torrent, civic]);
      await box.add(photo('1.jpg', beside(receipt(oil), receipt(ofRam))));
      const before = await state(box);
      assert.deepEqual(before, [['ponti 2026-03-14 oil'], ['ponti'], ['car'], ['1.jpg']]);
      await box.isFor(car);
      await box.undo();
      await box.later();
      assert.deepEqual(await state(box), before);
      assert.deepEqual(papersIn(box.entries('work')[0]!), [box.papers()[0]!.id]);
    }
  });

  test('two photos of one invoice ask together again', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    const long: Told = { ...nobody, number: '33180', lines: [['Replace front brake pads', 189], ['Rotate tires', 25], ['Replace battery', 180], ['Coolant flush', 96]] };
    await box.add(inTwo(long).map((text, index) => photo(`${index + 1}.jpg`, text)));
    const before = await state(box);
    assert.deepEqual([before[2], before[3]], [['car'], ['1.jpg', '2.jpg']]);
    await box.isFor(torrent);
    assert.deepEqual([box.papers().length, await box.left()], [2, []]);
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), before);
    await box.isFor(civic);
    assert.deepEqual([box.papers().length, works(box).length, await box.left()], [2, 1, []]);
  });

  test('on a full disk, the question comes back to the file that is still in the inbox', async (t) => {
    const shelf = new Shelf();
    const { state: real } = shelf;
    Object.defineProperty(shelf, 'state', { value: () => ({ ...real(), forgetful: true }) });
    const box = await openBox(t, [torrent, civic], { shelf });
    await box.add(photo('1.jpg', receipt(nobody)));
    await box.isFor(torrent);
    assert.deepEqual(await state(box), [['ponti 2026-05-20 front-pads'], ['ponti'], [], ['1.jpg']]);
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car'], ['1.jpg']]);
  });

  test('a receipt that somebody has used for something else meanwhile stays', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(photo('1.jpg', receipt(nobody)));
    await box.isFor(torrent);
    const [paper] = box.papers();
    const mine = entry(torrent, 'work', '2026-05-19', { jobs: ['oil'], papers: [paper!.id] });
    await box.shelf.save(mine);
    await box.undo();
    await box.later();
    assert.deepEqual(box.papers().map(({ id }) => id), papersIn(mine));
  });

  /** `read` has the names of the files that were read, one after the other. */
  const openReading = async (t: Pick<TestContext, 'after'>) => {
    const read: string[] = [];
    const open = async (file: File) => {
      read.push(file.name);
      if (file.name === 'letter.docx') throw new CantOpen('unknown');
      return openPaper(file);
    };
    const box = await openBox(t, [torrent, civic], { open });
    return { ...box, read, asked: async () => [box.intake.state().stuck, await state(box)] };
  };

  test('it is the same question, whatever has come in since, and nobody reads its file again', async (t) => {
    const long: Told = { ...oil, number: '0118226', lines: [...oil.lines, ['Rotate tires', 25], ['Replace battery', 180]] };
    const [[first], [, second]] = [inTwo({ ...long, number: undefined }), inTwo(long)];
    const box = await openReading(t);
    await box.add(photo('2.jpg', second));
    await box.add(photo('3.jpg', receipt(ofCivic)));
    await box.add(photo('1.jpg', first));
    const before = await box.asked();
    assert.deepEqual([box.questions(), await box.left()], [['car'], ['2.jpg']]);
    for (const car of [civic, torrent]) {
      await box.isFor(car);
      assert.deepEqual(box.questions(), []);
      await box.undo();
      await box.later(3000);
      assert.deepEqual(await box.asked(), before);
    }
    assert.deepEqual(box.read, ['2.jpg', '3.jpg', '1.jpg']);
  });

  test('two questions about one file with the same answer both come back, and the file only once', async (t) => {
    const box = await openReading(t);
    await box.add(photo('1.jpg', beside(receipt({ ...nobody, car: '2014 Ford Escape' }), receipt(ofRam))));
    const before = await box.asked();
    await box.act(() => box.intake.isFor(box.intake.state().stuck.map(({ id }) => id), torrent.id));
    assert.deepEqual([works(box).length, box.questions(), await box.left()], [2, [], []]);
    await box.undo();
    await box.later();
    assert.deepEqual([await box.asked(), box.read], [before, ['1.jpg']]);
  });

  test('what was left out asks the same again', async (t) => {
    const box = await openReading(t);
    await box.add([photo('1.jpg', beside(receipt({ ...nobody, car: '2014 Ford Escape' }), receipt(ofRam))), photo('2.jpg', receipt({ ...ofRam, number: '1600', car: '2011 Mazda 3' })), new File(['?'], 'letter.docx')]);
    const before = await box.asked();
    assert.deepEqual(box.questions(), ['car', 'car', 'car', 'shut']);
    for (const stuck of box.intake.state().stuck) {
      await box.leaveOut(box.intake.state().stuck.find(({ id }) => id === stuck.id));
      assert.equal(box.questions().length, 3);
      await box.undo();
      await box.later();
      assert.deepEqual(await box.asked(), before);
    }
    assert.deepEqual(box.read, ['1.jpg', '2.jpg', 'letter.docx']);
  });

  test('another photo that asks as well makes room for the first one again', async (t) => {
    const box = await openReading(t);
    await box.add(photo('1.jpg', receipt(nobody), 0.4));
    const before = await box.asked();
    await box.add(photo('2.jpg', receipt(nobody)), { insteadOf: box.intake.state().stuck[0]!.id });
    assert.deepEqual(await state(box), [[], [], ['car'], ['2.jpg']]);
    await box.undo();
    await box.later();
    assert.deepEqual([await box.asked(), box.read], [before, ['1.jpg', '2.jpg']]);
  });

  test('without room to put it back, the receipt stays in the log', async (t) => {
    class Full extends InboxInMemory {
      isFull = false;
      override async put(file: File) {
        if (this.isFull) throw new DOMException('No room', 'QuotaExceededError');
        return super.put(file);
      }
    }
    const inbox = new Full();
    const box = await openBox(t, [torrent, civic], { inbox });
    await box.add(photo('1.jpg', receipt(nobody)));
    await box.isFor(torrent);
    inbox.isFull = true;
    await box.undo();
    await box.later();
    assert.deepEqual([works(box), whose(box)], [[], ['ponti']], 'nothing is lost');
  });

  test('a receipt whose file the inbox can’t give out stays in the log', async (t) => {
    class Held extends InboxInMemory {
      isHeld = false;
      override async file(name: string) {
        return this.isHeld ? null : super.file(name);
      }
    }
    const inbox = new Held();
    const box = await openBox(t, [torrent, civic], { inbox });
    await box.add(photo('1.jpg', receipt(nobody)));
    inbox.isHeld = true;
    await box.isFor(torrent);
    await box.undo();
    await box.later();
    assert.deepEqual([works(box), whose(box)], [[], ['ponti']], 'nothing is lost');
  });
});

/** Its disk can be full, and its folder can be away. */
class Frail extends Shelf {
  isFull = false;
  isAway = false;
  override async file(paper: Paper) {
    if (this.isAway) throw new OutOfReach(null);
    return super.file(paper);
  }
  override async keepFile(paper: Paper, file: Blob) {
    if (this.isFull) throw new DOMException('No room', 'QuotaExceededError');
    return super.keepFile(paper, file);
  }
}

suite('without room or without the folder', () => {
  test('a copy that doesn’t fit waits, and what came with it is filed all the same', async (t) => {
    const shelf = new Frail();
    const box = await openBox(t, [torrent, civic], { shelf });
    const paper = await paperOf(civic, receipt(ofCivic));
    const { content } = packCopy({ records: [paper], files: new Map([[paper.id, new TextEncoder().encode('the original')]]) });
    shelf.isFull = true;
    await box.add([new File([content], 'copy.zip'), new File(['Date,Odometer,Service,Cost\n2025-10-02,147000,Oil change,52.10'], 'nothing.csv')]);
    assert.deepEqual([box.questions(), await box.left()], [['full', 'car'], ['copy.zip', 'nothing.csv']]);
    shelf.isFull = false;
    await box.act(() => box.intake.again());
    assert.deepEqual([box.questions(), whose(box), await box.left()], [['car'], ['honda'], ['nothing.csv']]);
    assert.equal(await (await box.shelf.file(paper))!.text(), 'the original');
  });

  test('two cars on one photo that doesn’t fit are one question', async (t) => {
    const shelf = new Frail();
    const box = await openBox(t, [torrent, civic], { shelf });
    shelf.isFull = true;
    await box.add(photo('1.jpg', beside(receipt(oil), receipt(ofCivic))));
    assert.deepEqual(await state(box), [[], [], ['full'], ['1.jpg']]);
    shelf.isFull = false;
    await box.act(() => box.intake.again());
    assert.deepEqual(await state(box), [['honda 2026-12-05 tire-rotation', 'ponti 2026-03-14 oil'], ['honda', 'ponti'], [], []]);
  });

  test('a receipt that can’t be moved says why', async (t) => {
    const shelf = new Frail();
    const box = await openBox(t, [torrent, civic], { shelf });
    await box.add(photo('1.jpg', receipt(oil)));
    shelf.isAway = true;
    await box.move(box.papers()[0]!, civic);
    assert.equal(box.last(), 'Glovebox can’t get at your folder right now, so nothing was moved.');
    [shelf.isAway, shelf.isFull] = [false, true];
    await box.move(box.papers()[0]!, civic);
    assert.equal(box.last(), 'There is no room for a copy, so nothing was moved.');
    assert.deepEqual(whose(box), ['ponti']);
  });

  test('a new car that can’t be taken back yet stays with its receipt until it can', async (t) => {
    const shelf = new Frail();
    await shelf.save();
    const box = await openBox(t, [], { shelf });
    await box.add(photo('1.jpg', receipt(ofRam)));
    const before = await state(box);
    assert.deepEqual(before, [['ram-1 2026-11-05 battery'], ['ram-1'], [], []]);
    shelf.isAway = true;
    await box.undo();
    assert.equal(box.last(), 'Glovebox can’t get at your folder right now. When it is back, press “Undo” again.');
    assert.deepEqual((await state(box)).slice(1), before.slice(1));
    shelf.isAway = false;
    await box.undo();
    await box.later();
    assert.deepEqual(await state(box), [[], [], ['car'], ['1.jpg']]);
    assert.deepEqual(box.all(), []);
  });
});

test('a car that its owner took back isn’t added again by the next start', async (t) => {
  const stored = new Map<string, string>();
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) } });
  t.after(() => (real ? Object.defineProperty(globalThis, 'localStorage', real) : Reflect.deleteProperty(globalThis, 'localStorage')));

  const shelf = new Shelf();
  await shelf.save();
  const box = await openBox(t, [], { shelf });
  await box.add(photo('1.jpg', receipt(ofRam)));
  await box.undo();
  await box.later();
  const again = await openBox(t, [], { shelf, inbox: box.inbox });
  assert.deepEqual([await state(again), again.all()], [[[], [], ['car'], ['1.jpg']], []]);
  await again.act(() => again.intake.isForNew(again.intake.state().stuck[0]!.id));
  assert.deepEqual(works(again), ['ram-1 2026-11-05 battery'], 'by hand it works');
});

suite('what is said', () => {
  test('“Look” leads to the receipt that went into the log by hand', async (t) => {
    const box = await openBox(t, [torrent]);
    await box.add(photo('1.jpg', receipt(oil)));
    await box.undo();
    assert.deepEqual([works(box), whose(box)], [[], ['ponti']]);
    const seen: unknown[] = [];
    t.after(box.intake.start((_, __, see) => void seen.push(see), () => {}));
    await box.settle(box.waiting(torrent)[0]!, {});
    assert.equal(works(box).length, 1);
    assert.equal((seen.at(-1) as { open?: { is: string } })?.open?.is, 'paper');
  });

  test('what comes about by itself is added to what its owner was just told, and one Undo takes back all of it', async (t) => {
    const box = await openBox(t, [torrent, civic]);
    await box.add(pdf('1.pdf', receipt({ ...oil, miles: 151_762 })));
    await box.undo();
    // It fits either car until the log has the mileage of that receipt.
    await box.add(new File(['Date,Odometer,Service,Cost\n04/15/2026,4632,Front brake pads replaced,99.84\n03/23/2026,3873,Tires rotated,25.01\n'], '2.csv'));
    const before = [works(box), box.questions(), box.waiting(torrent).length];
    assert.deepEqual(before, [[], ['car'], 1]);

    await box.write(torrent, 'work', { on: oil.on, jobs: ['oil'], doneBy: 'shop' });
    await box.later();
    assert.deepEqual(works(box), ['honda 2026-03-23 tire-rotation', 'honda 2026-04-15 front-pads', 'ponti 2026-03-14 oil']);
    assert.equal(box.last(), 'Saved. Added 2 entries from “2.csv”. 1 receipt that waited is filed now too.');
    await box.undo();
    await box.later();
    assert.deepEqual([works(box), box.questions(), box.waiting(torrent).length], before);
  });
});
