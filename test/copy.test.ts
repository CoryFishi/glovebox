import assert from 'node:assert/strict';
import test from 'node:test';
import { openCopy, packCopy } from '../src/core/copy.ts';
import { newPaper, paperPath, parseRecord, type GloveboxRecord } from '../src/core/records.ts';
import { zip } from '../src/core/zip.ts';
import { civic, entry, torrent } from './log.ts';

const AT = new Date('2026-12-27T18:00:00Z');
const bytes = (text: string) => new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>;
const receipt = newPaper(torrent.id, { by: 'owner', type: 'image/webp', hash: 'ab12', name: 'receipt.jpg' }, AT);
const oil = entry(torrent, 'work', '2026-12-20', { jobs: ['oil'], papers: [receipt.id] });
const records: GloveboxRecord[] = [torrent, civic, receipt, oil];

test('a copy without receipts is a text that older versions can read', async () => {
  const packed = packCopy({ records: [torrent, civic], files: new Map() });
  assert.equal(packed.ending, 'json');
  assert.deepEqual(JSON.parse(packed.content as string), { glovebox: 1, records: [torrent, civic] });
  assert.deepEqual(await openCopy(bytes(packed.content as string)), { records: [torrent, civic], files: new Map() });
});

test('a copy with receipts is laid out like the folder, and nothing gets lost in it', async () => {
  const packed = packCopy({ records, files: new Map([[receipt.id, bytes('a picture')]]) });
  assert.equal(packed.ending, 'zip');
  const opened = await openCopy(packed.content as Uint8Array);
  assert.deepEqual(opened?.records, records);
  assert.equal(new TextDecoder().decode(opened?.files.get(receipt.id)), 'a picture');
});

test('the folder itself can be packed too, with other files in it', async () => {
  const text = (record: GloveboxRecord) => bytes(JSON.stringify(record));
  const packed = zip([
    ['Cars/2008-pontiac-torrent/car.json', text(torrent)],
    [`Cars/${paperPath(receipt).join('/')}`, bytes('a picture')],
    [`Cars/${receipt.id}.json`, text(receipt)],
    ['Cars/2008-pontiac-torrent/holiday.json', bytes('{"not":"ours"}')],
    ['Cars/2008-pontiac-torrent/plan.json', bytes('{"broken')],
    // Somebody has put the record of one car into the folder of another.
    ['Cars/2026-honda-civic-hybrid/20261220T180000Z-work.json', text(oil)],
    ['Cars/Inbox/new.pdf', bytes('%PDF')],
  ]);
  const opened = await openCopy(packed);
  assert.deepEqual(opened?.records, [torrent, receipt]);
  assert.deepEqual([...opened!.files.keys()], [receipt.id]);
});

test('what a newer version has added stays as it is, whatever it looks like', async () => {
  const added = { widget: { kind: 'widget', id: 'abc', at: 'whatever', extra: 'hello' }, odd: { $undef: true, more: 1 }, number: { $ref: 1 }, list: [{ $num: 'NaN' }, { $date: 5 }] };
  const newer = { ...torrent, ...added } as GloveboxRecord;
  assert.deepEqual(parseRecord(newer), newer);
  const packed = packCopy({ records: [newer], files: new Map() });
  assert.deepEqual(JSON.parse(packed.content as string).records, [newer]);
  assert.deepEqual((await openCopy(bytes(packed.content as string)))?.records, [newer]);
  assert.deepEqual((await openCopy(packCopy({ records: [newer, receipt], files: new Map([[receipt.id, bytes('a picture')]]) }).content as Uint8Array))?.records, [newer, receipt]);
});

test('other files are no copies', async () => {
  assert.equal(await openCopy(bytes('Date,Odometer,Service')), null);
  assert.equal(await openCopy(bytes('{"some":"file"}')), null);
  assert.equal(await openCopy(zip([['invoice.pdf', bytes('%PDF')], ['receipts/may.csv', bytes('Date')]])), null);
  await assert.rejects(openCopy(packCopy({ records, files: new Map([[receipt.id, bytes('a picture')]]) }).content.slice(0, 300) as Uint8Array));
});
