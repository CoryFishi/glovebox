import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { RecordFolder, type Where } from '../desktop/folder.ts';
import { Inbox } from '../desktop/inbox.ts';
import { changed, newCar, newEntry, newPaper, type GloveboxRecord } from '../src/core/records.ts';
import type { Change } from '../src/core/versions.ts';

/** The files of the desktop app, without the app around them. */

const torrent = newCar('2008 Pontiac Torrent', new Date('2026-12-01T12:00:00Z'));
const second = new Date('2026-12-03T12:00:00Z');
const receipt = newPaper(torrent.id, { by: 'owner', type: 'image/jpeg', hash: 'a'.repeat(32) }, second);
const invoice = newPaper(torrent.id, { by: 'owner', type: 'application/pdf', hash: 'b'.repeat(32) }, new Date('2026-12-04T12:00:00Z'));
const oilChange = newEntry('work', torrent.id, { by: 'owner', on: '2026-12-03', jobs: ['oil'], papers: [receipt.id] }, second);
const photo = Buffer.from('a photo');
const pdf = Buffer.from('%PDF');

describe('the folder of the desktop app', () => {
  test('the file of a paper lies next to its record, and comes back with it', async () => {
    await using place = await somewhere();
    const { folder, cars } = place;
    assert.equal(await folder.keep(receipt, photo), true);
    await folder.save(added(torrent, receipt, oilChange));
    const all = ['20261203T120000Z-paper.jpg', '20261203T120000Z-paper.json', '20261203T120000Z-work.json', 'car.json'];
    assert.deepEqual(await readdir(join(cars, torrent.id)), all);
    assert.deepEqual(await folder.file(receipt), photo);

    // Another paper of the same second, no matter what kind of file it is.
    assert.equal(await folder.keep({ ...receipt, type: 'application/pdf' }, pdf), false);
    assert.deepEqual(await folder.file(receipt), photo);

    await folder.remove([receipt.id]);
    assert.deepEqual(await readdir(join(cars, torrent.id)), all.slice(2));
    assert.equal(await folder.file(receipt), null);
    await folder.save(added(receipt));
    assert.deepEqual(await readdir(join(cars, torrent.id)), all);
    assert.deepEqual(await folder.file(receipt), photo);

    await folder.remove([torrent.id, receipt.id, oilChange.id]);
    assert.deepEqual((await readdir(cars)).filter((name) => name !== '.removed'), []);
  });

  test('a deleted file goes into the Recycle Bin a day later', async (t) => {
    await using place = await somewhere();
    const { folder, cars } = place;
    await folder.keep(receipt, photo);
    await folder.save(added(torrent, receipt));
    await folder.remove([receipt.id]);
    const aside = join(cars, '.removed', torrent.id, '20261203T120000Z-paper.jpg');
    const bin: string[] = [];
    const toBin = async (path: string) => {
      bin.push(path);
      await rm(path);
    };
    await folder.emptyRemoved(toBin);
    assert.deepEqual([bin, await readFile(aside)], [[], photo]);

    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 25 * 3_600_000 });
    // A stick has none.
    await folder.emptyRemoved(() => Promise.reject(new Error('No bin')));
    assert.deepEqual(await readFile(aside), photo);
    await folder.emptyRemoved(toBin);
    assert.deepEqual(bin, [aside]);
    assert.deepEqual(await readdir(cars), [torrent.id]);
  });

  test('papers come along into another folder', async () => {
    await using place = await somewhere();
    const { folder, cars, data } = place;
    await folder.keep(receipt, photo);
    await folder.keep(invoice, pdf);
    await folder.save(added(torrent, receipt, invoice));
    await mkdir(join(cars, 'Inbox'));
    await writeFile(join(cars, 'Inbox', 'scan.pdf'), 'new');
    const theirs = join(data, 'Elsewhere');
    await mkdir(join(theirs, 'Inbox'), { recursive: true });
    await mkdir(join(theirs, torrent.id));
    await writeFile(join(theirs, 'Inbox', 'scan.pdf'), 'theirs');
    // The same paper is there already, for example because this folder was used before.
    await writeFile(join(theirs, torrent.id, '20261204T120000Z-paper.pdf'), pdf);

    await folder.moveTo(theirs);
    assert.deepEqual([await folder.file(receipt), await folder.file(invoice)], [photo, pdf]);
    assert.deepEqual(await readdir(join(theirs, torrent.id)), ['20261203T120000Z-paper.jpg', '20261203T120000Z-paper.json', '20261204T120000Z-paper.json', '20261204T120000Z-paper.pdf', 'car.json']);
    assert.deepEqual(await readdir(join(theirs, 'Inbox')), ['scan (2).pdf', 'scan.pdf']);
    assert.equal(await readFile(join(theirs, 'Inbox', 'scan (2).pdf'), 'utf8'), 'new');
    assert.deepEqual(await readdir(join(cars, torrent.id)), ['20261203T120000Z-paper.jpg', '20261203T120000Z-paper.json', '20261204T120000Z-paper.json', '20261204T120000Z-paper.pdf', 'car.json']);
  });

  test('tells whether something is new in a car or in the inbox', async () => {
    await using place = await somewhere();
    const { folder, cars, news } = place;
    await folder.save(added(torrent));
    await folder.load();
    await pause(300);
    news.length = 0;
    const heard = async (change: () => Promise<unknown>) => {
      await change();
      await pause(400);
      return [...new Set(news.splice(0))];
    };
    assert.deepEqual(await heard(() => mkdir(join(cars, '.removed'))), []);
    assert.deepEqual(await heard(() => writeFile(join(cars, torrent.id, 'car.json'), JSON.stringify(changed(torrent, { name: 'Torrent' })))), ['records']);
    assert.deepEqual(await heard(() => mkdir(join(cars, 'Inbox'))), ['inbox']);
    assert.deepEqual(await heard(() => writeFile(join(cars, 'Inbox', 'scan.pdf'), 'new')), ['inbox']);
    // Nobody may take it for a car.
    assert.deepEqual((await folder.load()).records.map(({ kind }) => kind), ['car']);
  });
});

describe('the inbox of the desktop app', () => {
  test('shows what is finished, the oldest first', async () => {
    await using place = await somewhere();
    const { cars, inbox, news } = place;
    assert.deepEqual(await inbox.list(), []);
    await mkdir(join(cars, 'Inbox', 'folder'), { recursive: true });
    for (const name of ['b.pdf', 'a.jpg', 'Thumbs.db', 'desktop.ini', '~$book.xlsx', '.hidden', 'c.pdf.crdownload']) {
      await writeFile(join(cars, 'Inbox', name), name);
      await pause(20);
    }
    // A scanner may still be writing.
    assert.deepEqual(await inbox.list(), []);
    await pause(900);
    assert.deepEqual(news, ['inbox']);
    assert.deepEqual((await inbox.list()).map(({ name, size }) => [name, size]), [['b.pdf', 5], ['a.jpg', 5]]);

    // An old file that was only moved here now is new.
    await writeFile(join(place.data, 'old.pdf'), 'old');
    await rename(join(place.data, 'old.pdf'), join(cars, 'Inbox', 'old.pdf'));
    await pause(900);
    assert.deepEqual((await inbox.list()).map(({ name }) => name), ['b.pdf', 'a.jpg', 'old.pdf']);
    assert.deepEqual(await inbox.file('a.jpg'), Buffer.from('a.jpg'));
    assert.equal(await inbox.file('nothing.jpg'), null);
  });

  test('takes every name, and the same file only once', async () => {
    await using place = await somewhere();
    const { inbox } = place;
    const put = (name: string, content = name) => inbox.put(name, Buffer.from(content));
    assert.equal(await put('image.jpg', 'first'), 'image.jpg');
    assert.equal(await put('image.jpg', 'second'), 'image (2).jpg');
    assert.equal(await put('image.jpg', 'second'), 'image (2).jpg');
    assert.equal(await put('Invoice 3/4: "brakes"?.pdf'), 'Invoice 3 4 brakes.pdf');
    assert.equal(await put('CON.pdf'), 'CON paper.pdf');
    assert.equal(await put('.pdf'), 'pdf');
    assert.equal(await put(''), 'Paper');
    assert.equal((await put(`${'long '.repeat(60)}.pdf`)).length < 110, true);
    // What Glovebox has put there itself is finished at once.
    assert.equal((await inbox.list()).length, 7);
  });

  test('throws away only its own copies', async () => {
    await using place = await somewhere();
    const { data, cars, inbox, bin } = place;
    await inbox.put('mine.jpg', photo);
    await writeFile(join(cars, 'Inbox', 'theirs.jpg'), photo);
    await inbox.done('mine.jpg');
    await inbox.done('theirs.jpg');
    await inbox.done('gone.jpg');
    assert.deepEqual(await readdir(join(cars, 'Inbox')), []);
    assert.deepEqual(bin.map((path) => path.slice(cars.length)), [join('/Inbox/theirs.jpg')]);

    // Without a Recycle Bin it is put aside.
    place.hasBin = false;
    await writeFile(join(cars, 'Inbox', 'theirs.jpg'), photo);
    await inbox.done('theirs.jpg');
    assert.deepEqual(await readdir(join(cars, 'Inbox')), []);
    assert.deepEqual(await readFile(join(cars, '.removed', 'Inbox', 'theirs.jpg')), photo);

    // A link to a folder can be thrown away but not read, like a file that is still only in the cloud.
    await symlink(await mkdtemp(join(data, 'cloud-')), join(cars, 'Inbox', 'cloud.jpg'), 'junction');
    await assert.rejects(inbox.done('cloud.jpg'));
    assert.deepEqual(await readdir(join(cars, 'Inbox')), ['cloud.jpg']);
  });
});

const added = (...records: GloveboxRecord[]): Change[] => records.map((after) => ({ before: null, after }));

async function somewhere() {
  const data = await mkdtemp(join(tmpdir(), 'glovebox-folder-'));
  const cars = join(data, 'Cars');
  await mkdir(cars);
  const news: Where[] = [];
  const bin: string[] = [];
  const folder = await RecordFolder.open(data, (where) => news.push(where));
  const place = {
    data, cars, folder, news, bin,
    hasBin: true,
    inbox: new Inbox(() => join(cars, 'Inbox'), () => news.push('inbox'), async (path) => {
      if (!place.hasBin) throw new Error('No bin');
      await rename(path, join(data, 'bin'));
      bin.push(path);
    }),
    async [Symbol.asyncDispose]() {
      folder.close();
      await rm(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
  return place;
}
