import assert from 'node:assert/strict';
import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { cameIn, filePath, INBOX, newEntry, REMOVED, type CarRecord, type Entry, type EntryKind, type EntryOf, type Filled, type Paper } from '../src/core/records.ts';
import { packed } from '../src/core/papers/pieces.ts';
import { civic, entry, miles, torrent } from './log.ts';
import { connectTo, filesIn, keyOf, newFolder, paperOf, putIn, removeFolder, save, saved, savePaper, without, type Connector } from './mcp-client.ts';
import { beside, piecesIn, receipt, type Told } from './papers-help.ts';

/** What Claude does with the papers and entries of the app: confirm, correct, complete, move, keep and delete. */

let root = '';
let client: Connector['client'];
let call: Connector['call'];

/** As the app fills one in by itself, a moment after the paper came in. */
function fromApp<K extends EntryKind>(car: CarRecord, kind: K, paper: Paper, filled: object, unsure: string[] = []): EntryOf<K> {
  return newEntry(kind, car.id, { by: 'owner', papers: [paper.id], auto: unsure.length > 0 ? { unsure } : {}, ...filled } as unknown as Filled<K>, new Date(cameIn(paper) + 5000));
}

const pagesWith = (...words: string[]) => packed(words.map((text, page) => ({ page, x: 0.1, y: 0.1, width: 0.5, height: 0.02, text })));

/** With one receipt on each page, or two side by side. */
const pagesOf = async (...pages: (readonly Told[])[]) =>
  packed((await Promise.all(pages.map(([one, other]) => piecesIn(other ? beside(receipt(one!), receipt(other)) : receipt(one!))))).flatMap((pieces, page) => pieces.map((piece) => ({ ...piece, page }))));

/** Each test has papers of its own, all in one folder. */
async function given(papers: Paper[], entries: Entry[] = []): Promise<void> {
  for (const paper of papers) await savePaper(root, paper);
  await save(root, entries);
}

const waits = async (paper: Paper) => (await call('get_papers', { car: paper.car })).text.split('Kept without an entry:')[0]!.includes(`- ${keyOf(paper)}: `);
const isThere = (...path: string[]) => access(join(root, ...path)).then(() => true, () => false);

before(async () => {
  root = await newFolder();
  await save(root, [torrent, civic]);
  for (const name of ['warranty.txt', 'advert.txt']) await putIn(root, name, name);
  ({ client, call } = await connectTo(root));
});

after(async () => {
  await client.close();
  await removeFolder(root);
});

test('what the app filled in is told as such, with what wasn’t clear', async () => {
  const [paper, clear, fuel] = [paperOf(torrent.id), paperOf(torrent.id), paperOf(torrent.id)];
  const work = fromApp(torrent, 'work', paper, { on: '2026-05-04', jobs: ['oil'] }, ['cost', 'odometer']);
  await given([paper, clear, fuel], [work, fromApp(torrent, 'work', clear, { on: '2026-05-05', jobs: ['wipers'] }), fromApp(torrent, 'fuel', fuel, { on: '2026-05-06', liters: 40, full: true }, ['full'])]);
  const about = `(key ${keyOf(work)}, paper ${keyOf(paper)}, filled in by the app, not clear on its paper: the cost (left out) and the mileage (left out))`;
  const { text } = await call('get_papers', { car: 'torrent' });
  assert.ok(text.includes(`\nEntries with something that wasn’t clear on their paper:\n- May 4, 2026: Oil and filter changed. ${about}\n`), text);
  assert.match(text, /The app has filled in 2 more entries from papers that were clear\. Nobody has looked them over yet, and nobody has to\./);
  assert.ok((await call('get_log', { car: 'torrent', search: 'oil' })).text.includes(about));
  assert.match((await call('list_cars')).text, /Torrent: .* Not clear on their papers: 1 entry/);
});

test('what its owner has corrected is theirs, even if the app filled it in', async () => {
  const paper = paperOf(torrent.id);
  const work = { ...fromApp(torrent, 'work', paper, { on: '2026-02-04', jobs: ['cabin-filter'], shop: 'Main Street Auto' }), auto: { touched: true } } as Entry;
  await given([paper], [work]);
  const { text } = await call('get_log', { car: 'torrent', search: 'cabin' });
  assert.ok(text.includes(`(key ${keyOf(work)}, paper ${keyOf(paper)})`), text);
  assert.equal((await call('change_entry', { key: keyOf(work), shop: 'Somebody Else' })).failed, true);
  assert.equal((await saved(root, torrent.id, keyOf(work))).shop, 'Main Street Auto');
});

test('Claude confirms what the app filled in, and nobody is asked again', async () => {
  const paper = paperOf(torrent.id);
  const work = fromApp(torrent, 'work', paper, { on: '2026-04-04', jobs: ['front-pads'], shop: 'Main Street Auto' }, ['shop']);
  await given([paper], [work]);
  const { text } = await call('change_entry', { key: keyOf(work), looked_over: true });
  assert.match(text, /^Saved\. The log now says:\n- Apr 4, 2026: .*Main Street Auto\. \(logged by Claude\)\n/);
  const { at: _, auto: _auto, ...rest } = work;
  assert.deepEqual(await saved(root, torrent.id, keyOf(work)), { ...rest, by: 'claude' });
  assert.match((await call('change_entry', { key: keyOf(work), looked_over: true })).text, /^Nobody has to look this entry over, so it stays as it is/);
  await call('undo', { key: keyOf(work) });
  assert.deepEqual(await saved(root, torrent.id, keyOf(work)), { ...rest, auto: { unsure: ['shop'] } });
});

test('Claude puts right what wasn’t clear, and hears what else wasn’t', async () => {
  const paper = paperOf(torrent.id);
  const work = fromApp(torrent, 'work', paper, { on: '2026-03-04', jobs: ['oil'] }, ['cost', 'odometer']);
  await given([paper], [work]);
  const { text } = await call('change_entry', { key: keyOf(work), cost: { amount: 64.9, currency: 'USD' } });
  assert.match(text, /^Changed\. Before:\n- Mar 4, 2026: Oil and filter changed\.\nNow:\n- Mar 4, 2026: Oil and filter changed\. \$64\.90\. \(logged by Claude\)\n/);
  assert.match(text, /\nNot clear on its paper either: the mileage \(left out\)\. It counts as looked over now, so ask the owner/);
  const { at: _, auto: _auto, ...rest } = work;
  assert.deepEqual(await saved(root, torrent.id, keyOf(work)), { ...rest, by: 'claude', cost: { amount: 64.9, currency: 'USD' } });
});

test('of the owner’s own entry, Claude only fills in what its paper left open', async () => {
  const paper = paperOf(torrent.id);
  const mine: Entry = { ...entry(torrent, 'work', '2026-02-04', { jobs: ['coolant'] }), papers: [paper.id], auto: { unsure: ['cost'] } };
  await given([paper], [mine]);
  assert.match((await call('change_entry', { key: keyOf(mine), shop: 'Quick Lube' })).text, /^The owner wrote this entry, so only they can change its shop, in Glovebox\. From here, you can only add papers and fill in what wasn’t clear on one: the cost \(left out\)\./);
  assert.match((await call('delete_entry', { key: keyOf(mine) })).text, /^The owner wrote this entry/);
  await call('change_entry', { key: keyOf(mine), cost: { amount: 99, currency: 'USD' } });
  const { at: _, auto: _auto, ...rest } = mine;
  assert.deepEqual(await saved(root, torrent.id, keyOf(mine)), { ...rest, cost: { amount: 99, currency: 'USD' } });
});

test('a paper goes to an entry that is there already, and off it again', async () => {
  const paper = paperOf(torrent.id);
  const mine = entry(torrent, 'work', '2026-01-04', { jobs: ['drive-belt'] });
  await given([paper], [mine]);
  const { text } = await call('change_entry', { key: keyOf(mine), papers: [keyOf(paper)] });
  assert.ok(text.includes(`Key: ${keyOf(mine)} (paper ${keyOf(paper)})`), text);
  const { at: _, ...rest } = mine;
  assert.deepEqual(await saved(root, torrent.id, keyOf(mine)), { ...rest, papers: [paper.id] });
  assert.match((await call('change_entry', { key: keyOf(mine), papers: [keyOf(paper)] })).text, /^This entry has that paper already, so it stays as it is/);
  const off = await call('change_entry', { key: keyOf(mine), clear: ['papers'] });
  assert.ok(off.text.includes(`No longer behind this entry: ${keyOf(paper)}. Nobody is asked about that now, so log what is on it if it is about something else, with this key in papers.`), off.text);
  assert.deepEqual(await saved(root, torrent.id, keyOf(mine)), rest);
  // It fits the entry it was taken off. If it waited, the app would put it back.
  assert.equal((await saved(root, torrent.id, keyOf(paper))).kept, true);
  assert.equal(await waits(paper), false);
  const { key } = await call('log_work', { car: 'torrent', on: '2026-01-05', jobs: ['wheel-balance'], papers: [keyOf(paper)] });
  assert.deepEqual((await saved(root, torrent.id, key!)).papers, [paper.id]);
});

test('an invoice with a photo of each page is one paper', async () => {
  const first = paperOf(torrent.id, { read: pagesWith('INVOICE 1') });
  const others = ['INVOICE 2', 'INVOICE 3'].map((words) => paperOf(torrent.id, { with: first.id, read: pagesWith(words) }));
  await given([first, ...others]);
  const list = (await call('get_papers', { car: 'torrent' })).text;
  assert.ok(list.includes(`- ${keyOf(first)}: text “receipt.txt”, 3 pages, since `), list);
  assert.ok(!list.includes(keyOf(others[0]!)));
  const { text, key } = await call('log_work', { car: 'torrent', on: '2025-12-04', jobs: ['alignment'], papers: [keyOf(others[1]!)] });
  assert.ok(key, text);
  assert.deepEqual((await saved(root, torrent.id, key)).papers, [first, ...others].map(({ id }) => id));
  assert.equal(await waits(first), false);
});

test('each receipt in one file gets an entry of its own', async () => {
  const several = paperOf(torrent.id, { type: 'application/pdf', pages: 5, open: [0, 2, 4], read: pagesWith('ONE', 'ONE MORE', 'TWO', 'TWO MORE', 'THREE') });
  await given([several]);
  const key = keyOf(several);
  const work = { car: 'torrent', jobs: ['tire-rotation'] };
  assert.match((await call('log_work', { ...work, on: '2025-11-01', papers: [key] })).text, new RegExp(`^This file has several receipts, and pages 1, 3 and 5 have no entry yet\\. Say which one this is about: ${key}#1 or ${key}#3 or ${key}#5\\.$`));

  const first = await call('log_work', { ...work, on: '2025-11-01', papers: [`${key}#3`] });
  assert.ok(first.text.includes(`It counts as the receipt on page 3 of its paper. Still without an entry: ${key}#1, ${key}#5.`), first.text);
  assert.deepEqual((await saved(root, torrent.id, key)).open, [0, 4]);
  assert.match((await call('get_papers', { paper: key })).text, /\nOf its receipts, the ones on pages 1 and 5 have no entry yet [^]*\nPage 1:\n> ONE\n/);

  await call('change_paper', { paper: `${key}#1`, kept: true });
  // Only one is left, so nobody has to say which.
  const last = await call('log_work', { ...work, on: '2025-09-01', papers: [key] });
  assert.match(last.text, /It counts as the receipt on page 5 of its paper\. Every receipt in that file has an entry now\./);
  assert.equal((await saved(root, torrent.id, key)).open, undefined);
  assert.equal(await waits(several), false);
  await call('undo', { key: last.key });
  assert.deepEqual((await saved(root, torrent.id, key)).open, [4]);
  assert.equal(await waits(several), true);
});

test('two receipts on one page get an entry each', async () => {
  const both = paperOf(torrent.id, { type: 'image/jpeg', pages: 1, open: [0, 0.1], read: pagesWith('TWO OF THEM') });
  await given([both]);
  const key = keyOf(both);
  assert.match((await call('get_papers', { paper: key })).text, new RegExp(`\\nOf its receipts, the ones on page 1 have no entry yet \\(${key}#1\\)`));

  const first = await call('log_work', { car: 'torrent', jobs: ['wipers'], on: '2025-10-11', papers: [key] });
  assert.ok(first.text.includes(`It counts as one of the receipts on page 1 of its paper. Still without an entry: ${key}#1.`), first.text);
  assert.deepEqual((await saved(root, torrent.id, key)).open, [0.1]);
  assert.equal(await waits(both), true);

  const second = await call('log_work', { car: 'torrent', jobs: ['alignment'], on: '2025-08-11', papers: [`${key}#1`] });
  assert.match(second.text, /It counts as the receipt on page 1 of its paper\. Every receipt in that file has an entry now\./);
  assert.equal((await saved(root, torrent.id, key)).open, undefined);
  assert.equal(await waits(both), false);
  await call('undo', { key: second.key });
  assert.deepEqual((await saved(root, torrent.id, key)).open, [0.1]);
});

test('of two receipts on one page, an entry takes the one that it is about', async () => {
  const [battery, alignment]: Told[] = [
    { shop: 'earl', on: '2025-03-11', number: '2201', lines: [['Replace battery', 180]] },
    { shop: 'rim', on: '2025-04-15', number: '1407', lines: [['Four-wheel alignment', 89]] },
  ];
  const both = paperOf(torrent.id, { type: 'image/jpeg', pages: 1, open: [0, 0.1], read: await pagesOf([battery!, alignment!]) });
  await given([both]);
  const key = keyOf(both);
  const second = await call('log_work', { car: 'torrent', jobs: ['alignment'], on: '2025-04-15', papers: [key] });
  assert.ok(second.text.includes(`It counts as one of the receipts on page 1 of its paper. Still without an entry: ${key}#1.`), second.text);
  assert.deepEqual((await saved(root, torrent.id, key)).open, [0]);
  await call('undo', { key: second.key });
  await call('log_work', { car: 'torrent', jobs: ['battery'], on: '2025-03-11', papers: [key] });
  assert.deepEqual((await saved(root, torrent.id, key)).open, [0.1]);
});

test('a receipt beside the one that gets an entry isn’t lost, even if the paper doesn’t say that both wait', async () => {
  const read = await pagesOf([
    { shop: 'earl', on: '2025-02-10', number: '2188', lines: [['Replace wiper blades', 38]] },
    { shop: 'rim', on: '2025-02-20', number: '1391', lines: [['Rotate tires', 25]] },
  ]);
  // Only Claude puts one into the log without having read it. The app does that later.
  const both = paperOf(torrent.id, { by: 'claude', type: 'image/jpeg', pages: 1, read });
  await given([both]);
  const key = keyOf(both);
  const { text } = await call('log_work', { car: 'torrent', jobs: ['wipers'], on: '2025-02-10', papers: [key] });
  assert.ok(text.includes(`Still without an entry: ${key}#1.`), text);
  assert.deepEqual((await saved(root, torrent.id, key)).open, [0.1]);
  assert.equal(await waits(both), true);
});

test('a page that needs no entry needs none for either of its two receipts', async () => {
  const several = paperOf(torrent.id, { type: 'application/pdf', pages: 2, open: [0, 1, 1.1], read: pagesWith('ONE', 'TWO OF THEM') });
  await given([several]);
  const { text } = await call('change_paper', { paper: `${keyOf(several)}#2`, kept: true });
  assert.ok(text.endsWith(`Still without an entry: ${keyOf(several)}#1.`), text);
  assert.deepEqual((await saved(root, torrent.id, keyOf(several))).open, [0]);
});

test('if a page needs an entry after all, each receipt on it that has none waits again', async () => {
  const read = await pagesOf(
    [{ shop: 'dusty', on: '2025-01-05', number: '0118-1', lines: [['Conventional oil & filter change', 58.48]] }],
    [{ shop: 'earl', on: '2025-01-15', number: '2170', lines: [['Replace cabin air filter', 44]] }, { shop: 'rim', on: '2025-01-25', number: '1370', lines: [['Balance four wheels', 60]] }],
  );
  const several = paperOf(torrent.id, { type: 'application/pdf', pages: 2, open: [0, 1, 1.1], read });
  await given([several]);
  const key = keyOf(several);
  const openNow = async () => (await saved(root, torrent.id, key)).open;
  await call('change_paper', { paper: `${key}#2`, kept: true });
  assert.deepEqual(await openNow(), [0]);
  await call('change_paper', { paper: `${key}#2`, kept: false });
  assert.deepEqual(await openNow(), [0, 1, 1.1]);

  await call('log_work', { car: 'torrent', jobs: ['cabin-filter'], on: '2025-01-15', papers: [`${key}#2`] });
  await call('change_paper', { paper: `${key}#2`, kept: true });
  await call('change_paper', { paper: `${key}#2`, kept: false });
  assert.deepEqual(await openNow(), [0, 1.1]);
});

test('if one of several receipts is about another car, that one gets a copy', async () => {
  const several = paperOf(torrent.id, { type: 'application/pdf', pages: 2, open: [0, 1], read: pagesWith('FOR THE TORRENT', 'FOR THE CIVIC') });
  await given([several]);
  const before = await filesIn(root);
  const { text, key } = await call('log_work', { car: 'civic', on: '2026-08-08', jobs: ['oil'], papers: [`${keyOf(several)}#2`] });
  const [id = ''] = (await saved(root, civic.id, key)).papers as string[];
  const { open: _, version: _version, id: _id, at: _at, car: _car, by: _by, ...rest } = several;
  assert.deepEqual(without(await saved(root, civic.id, id.split('/')[1]!), 'version', 'id', 'car', 'by'), rest, text);
  assert.deepEqual((await saved(root, torrent.id, keyOf(several))).open, [0]);
  await call('undo', { key });
  assert.deepEqual(without(await filesIn(root), `${REMOVED}/${id}.pdf`), before);
});

test('a paper moves to the right car with all that was made from it', async () => {
  const first = { ...paperOf(torrent.id), 'from a newer version': 1 };
  const second = paperOf(torrent.id, { with: first.id });
  const work = { ...fromApp(torrent, 'work', first, { on: '2026-07-07', jobs: ['cabin-filter'], papers: [first.id, second.id] }, ['shop']), 'from a newer version': 2 };
  await given([first, second], [work]);
  const before = await filesIn(root);
  const { text, failed } = await call('change_paper', { paper: keyOf(second), car: 'civic' });
  assert.equal(failed, false, text);
  assert.match(text, /^Moved from the 2008 Pontiac Torrent to the 2026 Honda Civic Hybrid\. Everything has a new key now:\n- the paper .*\n- the paper .*\n- Jul 7, 2026: Cabin air filter replaced\. \(key /);

  const now = await filesIn(root);
  const moved = Object.entries(now).filter(([place]) => place.startsWith(`${civic.id}/`) && !(place in before)).map(([, content]) => content as Record<string, unknown>).filter((content) => typeof content === 'object');
  const [entryNow] = moved.filter(({ kind }) => kind === 'work');
  const papersNow = moved.filter(({ kind }) => kind === 'paper');
  assert.deepEqual(entryNow, { ...without({ ...work }, 'at'), id: entryNow!.id, car: civic.id, papers: papersNow.map(({ id }) => id) });
  assert.deepEqual(papersNow.map((paper) => paper.with), [undefined, papersNow[0]!.id]);
  assert.equal(papersNow[0]!['from a newer version'], 1);
  assert.deepEqual(papersNow.map(({ id }) => now[`${String(id)}.txt`]), [first, second].map(({ id }) => before[`${id}.txt`]));
  for (const { id } of [first, second, work]) assert.deepEqual(Object.keys(now).filter((place) => place.includes(id)), []);

  await call('undo', { key: keyOf(entryNow as { id: string }) });
  assert.deepEqual(await filesIn(root), before);
});

test('a list stays when a receipt goes that seemed to be on it, and that one waits for an entry again', async () => {
  const told: Told = { on: '2026-09-09', lines: [['Replace cabin air filter', 42.5]] };
  const list = paperOf(torrent.id, { name: 'log.csv', type: 'text/csv' });
  const file = paperOf(torrent.id, { type: 'application/pdf', pages: 2, read: await pagesOf([told], [{ on: '2026-09-21', lines: [['Replace wiper blades', 31]] }]) });
  const lines = [['2026-09-01', 'oil'], ['2026-09-02', 'tire-rotation'], ['2026-09-09', 'cabin-filter']].map(([on = '', job]) => ({ ...entry(torrent, 'work', on, { jobs: [job!] }), papers: [list.id, ...(on === told.on ? [file.id] : [])] }));
  await given([list, file], [...lines, fromApp(torrent, 'work', file, { on: '2026-09-21', jobs: ['wipers'] })]);
  const before = await filesIn(root);
  const { text } = await call('change_paper', { paper: keyOf(file), car: 'civic' });
  const [, key = ''] = /- the paper “receipt\.txt” \(key (\S+)\)\n- Sep 21, 2026: /.exec(text) ?? [];
  assert.match(text, /\n\nThis stays with the 2008 Pontiac Torrent, .*:\n- Sep 9, 2026: Cabin air filter replaced\. \(key \S+\)\n\n/);
  assert.match(text, new RegExp(`\\nWithout an entry there: ${key}#1\\. Log what is on it for the 2026 Honda Civic Hybrid, with this key in papers\\.\\n`));
  assert.deepEqual((await saved(root, civic.id, key)).open, [0]);
  assert.deepEqual(await Promise.all(lines.map(async (line) => (await saved(root, torrent.id, keyOf(line))).papers)), lines.map(() => [list.id]));
  assert.equal(await isThere(...filePath(list)), true);

  const logged = await call('log_work', { car: 'civic', on: told.on, jobs: ['cabin-filter'], papers: [`${key}#1`] });
  assert.equal((await saved(root, civic.id, key)).open, undefined, logged.text);
  await call('undo', { key: logged.key });
  await call('undo', { key });
  assert.deepEqual(await filesIn(root), before);
});

test('what a receipt had ticked off and closed is open again when it moves or its entry goes', async () => {
  const [wrong, gone] = [paperOf(torrent.id), paperOf(torrent.id)];
  const noise = entry(torrent, 'noticed', '2026-10-01', { text: 'Chirps', over: { on: '2026-10-04', how: 'fixed' } });
  const works = [fromApp(torrent, 'work', wrong, { on: '2026-10-04', jobs: ['air-filter'], fixes: [noise.id] }), fromApp(torrent, 'work', gone, { on: '2026-10-08', jobs: ['hinges'] })];
  const todos = works.map((work, index) => ({ ...entry(torrent, 'to-do', `2026-09-0${index + 3}`, { text: ['New air filter', 'Oil the doors'][index]!, job: work.jobs[0]!, done: work.on }), at: work.at }));
  await given([wrong, gone], [noise, ...works, ...todos]);
  const isOpen = async (one: Entry) => { const now = await saved(root, torrent.id, keyOf(one)); return !('done' in now) && !('over' in now); };

  assert.match((await call('change_paper', { paper: keyOf(wrong), car: 'civic' })).text, /\n\nOpen again: “Chirps”, “New air filter”\.\n/);
  assert.deepEqual([await isOpen(noise), await isOpen(todos[0]!), await isOpen(todos[1]!)], [true, true, false]);
  const { text, key } = await call('delete_entry', { key: keyOf(works[1]!) });
  assert.match(text, /\n\nOpen again: “Oil the doors”\./);
  assert.equal(await isOpen(todos[1]!), true);
  await call('undo', { key: key || keyOf(works[1]!) });
  assert.equal(await isOpen(todos[1]!), false);
});

test('a paper stays where it is if that would put a log wrong', async () => {
  const [mine, twice, far] = [paperOf(torrent.id), paperOf(torrent.id), paperOf(torrent.id)];
  await given([mine, twice, far], [
    { ...entry(torrent, 'work', '2026-06-01', { jobs: ['drive-belt'] }), papers: [mine.id] },
    fromApp(torrent, 'work', twice, { on: '2026-06-02', jobs: ['wipers'] }), entry(civic, 'work', '2026-06-02', { jobs: ['wipers'] }),
    fromApp(torrent, 'work', far, { on: '2026-06-03', jobs: ['oil'], odometer: miles(120_000) }), entry(civic, 'mileage', '2026-06-04', { odometer: miles(900) }),
  ]);
  const before = await filesIn(root);
  const refused: [paper: Paper, why: RegExp][] = [
    [mine, /^Nothing was moved, because the owner wrote an entry that has this paper: Jun 1, 2026/],
    [twice, /^Nothing was moved, because the 2026 Honda Civic Hybrid has this already:\n- Jun 2, 2026/],
    [far, /^Nothing was moved, because an entry from this paper doesn’t fit the 2026 Honda Civic Hybrid\. The reason: 120,000 mi on Jun 3, 2026 doesn’t fit the log/],
  ];
  for (const [paper, why] of refused) assert.match((await call('change_paper', { paper: keyOf(paper), car: 'civic' })).text, why);
  assert.deepEqual(await filesIn(root), before);
});

test('a paper that needs no entry is kept, and waits again if the owner wants that', async () => {
  const card = paperOf(torrent.id);
  await given([card]);
  assert.match((await call('change_paper', { paper: keyOf(card), kept: true })).text, /^It needs no entry any more: /);
  assert.equal((await saved(root, torrent.id, keyOf(card))).kept, true);
  assert.equal(await waits(card), false);
  assert.match((await call('change_paper', { paper: keyOf(card), kept: true })).text, /^Nothing was changed, because this paper is kept without an entry already/);
  await call('change_paper', { paper: keyOf(card), kept: false });
  assert.equal((await saved(root, torrent.id, keyOf(card))).kept, undefined);
  assert.equal(await waits(card), true);

  const { text } = await call('change_paper', { paper: 'warranty.txt', car: 'civic', kept: true });
  const [, key = ''] = /^Saved as a paper of the 2026 Honda Civic Hybrid\. It needs no entry: “warranty\.txt” \(key (\S+)\)$/.exec(text) ?? [];
  assert.equal((await saved(root, civic.id, key)).kept, true, text);
  assert.equal(await isThere(INBOX, 'warranty.txt'), false);
});

test('a deleted paper lies where it can be taken back from', async () => {
  const [paper, used] = [paperOf(torrent.id), paperOf(torrent.id)];
  await given([paper, used], [fromApp(torrent, 'work', used, { on: '2025-05-05', jobs: ['oil'] })]);
  const before = await filesIn(root);
  assert.match((await call('delete_entry', { key: keyOf(used) })).text, /^Nothing was deleted, because this paper is behind something in the log:\n- May 5, 2025/);
  assert.match((await call('delete_entry', { key: keyOf(paper) })).text, /^Deleted the paper “receipt\.txt”/);
  assert.equal(await isThere(torrent.id, `${keyOf(paper)}.json`), false);
  assert.deepEqual((await readdir(join(root, REMOVED, torrent.id))).filter((name) => name.startsWith(keyOf(paper))), [`${keyOf(paper)}.txt`]);
  assert.match((await call('delete_entry', { key: 'advert.txt' })).text, /^Took “advert\.txt” out of the inbox\./);
  assert.equal(await isThere(REMOVED, INBOX, 'advert.txt'), true);

  assert.match((await call('undo', { key: 'advert.txt' })).text, /^Taken back:\n- “advert\.txt” is back in the inbox/);
  assert.match((await call('undo', { key: keyOf(paper) })).text, /^Taken back:\n- The paper “receipt\.txt” .* is back with the 2008 Pontiac Torrent/);
  assert.deepEqual(await filesIn(root), before);
});

test('an entry that is deleted leaves its paper, which waits again', async () => {
  const paper = paperOf(torrent.id);
  const work = fromApp(torrent, 'work', paper, { on: '2025-04-04', jobs: ['oil'] });
  await given([paper], [work]);
  const { text } = await call('delete_entry', { key: keyOf(work) });
  assert.ok(text.includes(`Its paper ${keyOf(paper)} is still there and has no entry now.`), text);
  assert.equal(await waits(paper), true);
});

test('of several receipts in one file, the one whose entry is deleted waits again', async () => {
  const [one, other]: Told[] = [{ on: '2026-08-03', lines: [['Replace cabin air filter', 42.5]] }, { on: '2026-08-17', lines: [['Replace wiper blades', 31]] }];
  const file = paperOf(torrent.id, { type: 'application/pdf', pages: 2, read: await pagesOf([one!], [other!]) });
  const second = fromApp(torrent, 'work', file, { on: other!.on, jobs: ['wipers'] });
  const works = [{ ...second, id: `${second.id.slice(0, -5)}2-work`, on: one!.on, jobs: ['cabin-filter'] } as typeof second, second];
  await given([file], works);
  assert.equal(await waits(file), false);
  const { text } = await call('delete_entry', { key: keyOf(second) });
  assert.ok(text.includes(`The receipt that it was made from has no entry now: ${keyOf(file)}#2.`), text);
  assert.deepEqual([(await saved(root, torrent.id, keyOf(file))).open, await waits(file)], [[1], true]);
  const logged = await call('log_work', { car: 'torrent', on: other!.on, jobs: ['wipers'], papers: [keyOf(file)] });
  assert.equal((await saved(root, torrent.id, keyOf(file))).open, undefined, logged.text);
});
