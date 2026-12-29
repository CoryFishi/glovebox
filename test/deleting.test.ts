import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OfCar } from '../src/web/actions.ts';
import { carNow } from '../src/core/now.ts';
import { newPaper, type GloveboxRecord } from '../src/core/records.ts';
import { removeEntry, removePapers } from '../src/web/log/changes.ts';
import { Shelf } from '../src/web/shelf.ts';
import { entry, TODAY, torrent } from './log.ts';

/** What else changes in the log when an entry or a receipt goes, and that Undo puts all of it back. */

const receipt = newPaper(torrent.id, { by: 'owner', type: 'application/pdf', hash: 'a'.repeat(16) }, new Date('2026-11-22T10:00:00Z'));
const grinds = entry(torrent, 'noticed', '2026-11-01', { text: 'Grinds when braking', over: { on: '2026-11-21', how: 'fixed' } });
const pads = entry(torrent, 'to-do', '2026-11-02', { text: 'Replace the front brake pads', job: 'front-pads' });
const work = (...jobs: string[]) => entry(torrent, 'work', '2026-11-21', { jobs, fixes: [grinds.id], papers: [receipt.id] });
/** As filing ticks it off, with the moment of the work. */
const tickedBy = ({ on, at }: { on: string; at: string }) => ({ ...pads, done: on, at });

async function open(...records: GloveboxRecord[]) {
  const shelf = new Shelf();
  await shelf.save(torrent, ...records);
  const said = { text: '', undo: () => {} };
  const all = () => shelf.state().records!;
  const now = () => carNow(torrent, all(), 'us', TODAY);
  const page = (): OfCar => ({ shelf, now: now(), demo: false, units: 'us', say: (text, undo) => void Object.assign(said, { text, undo }) });
  const find = <R extends GloveboxRecord>({ id }: R) => all().find((record) => record.id === id) as R | undefined;
  return { page, said, find, all };
}

/** Everything but when it was last changed. */
const withoutMoments = (records: readonly GloveboxRecord[]) => new Map(records.map(({ at: _, ...record }) => [record.id, record]));

test('a problem that two repairs from one file had fixed is open again without both, and closed after Undo', async () => {
  const [first, second] = [work('front-pads'), work('front-rotors')];
  const { page, said, find, all } = await open(grinds, receipt, first, second);
  const before = withoutMoments(all());
  removePapers(page(), [receipt], [first, second]);
  assert.equal(said.text, 'Deleted the file and 2 entries. “Grinds when braking” is open again.');
  assert.deepEqual([find(grinds)!.over, find(first), find(second), find(receipt)], [undefined, undefined, undefined, undefined]);
  said.undo();
  assert.deepEqual(withoutMoments(all()), before);
});

test('a reminder that was ticked off with work is open again without it, and ticked off after Undo', async () => {
  const done = work('front-pads');
  for (const remove of [(page: OfCar) => removeEntry(page, done), (page: OfCar) => removePapers(page, [receipt], [done])]) {
    const { page, said, find, all } = await open(receipt, done, tickedBy(done));
    const before = withoutMoments(all());
    remove(page());
    assert.match(said.text, /^Deleted the .+\. “Replace the front brake pads” is open again\.$/);
    assert.deepEqual([find(pads)!.done, find(done)], [undefined, undefined]);
    said.undo();
    assert.deepEqual(withoutMoments(all()), before);
  }
});

test('a reminder stays ticked off if other work in the log did the same', async () => {
  const [done, twice] = [work('front-pads'), entry(torrent, 'work', '2026-11-21', { jobs: ['front-pads'] })];
  const { page, said, find } = await open(receipt, done, twice, tickedBy(done));
  removeEntry(page(), done);
  assert.equal(said.text, 'Deleted the work and its receipt.');
  assert.equal(find(pads)!.done, '2026-11-21');
});

test('a reminder that also names the receipt is open again and no longer names it', async () => {
  const done = work('front-pads');
  const { page, said, find, all } = await open(receipt, done, { ...tickedBy(done), papers: [receipt.id] });
  const before = withoutMoments(all());
  removePapers(page(), [receipt], [done]);
  const { done: day, papers } = find(pads)!;
  assert.deepEqual([day, papers], [undefined, undefined]);
  said.undo();
  assert.deepEqual(withoutMoments(all()), before);
});
