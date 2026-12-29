import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changed, freeMoment, newEntry, parseRecord, recordId, unknownIn, type CarRecord, type GloveboxRecord, type NoticedEntry, type Plan, type Work } from '../src/core/records.ts';
import { isSame, onTop, takenBack, together } from '../src/core/versions.ts';
import { civic, entry, torrent } from './log.ts';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 27, 18, minute));
/** What a record says, no matter since when. */
const said = ({ at: _, ...record }: GloveboxRecord) => record;

const squeal: NoticedEntry = newEntry('noticed', torrent.id, { by: 'owner', on: '2026-12-20', symptom: 'brake-squeal', text: 'Only when cold' }, at(0));
const plan: Plan = newEntry('plan', torrent.id, { use: 'hard', jobs: { oil: { every: { km: 8000 } }, wipers: { off: true } }, later: { 'due:oil': { on: '2027-01-20' } } }, at(0));

test('a change goes on top of what somebody else has changed', () => {
  // Claude closes the problem while the owner still has it open in a form.
  const closed = changed(squeal, { over: { on: '2026-12-26', how: 'fixed' } }, at(1));
  const mine = changed(squeal, { text: 'Only when cold, from the front left', places: ['front-brakes'] }, at(2));
  const both = onTop(closed, { before: squeal, after: mine });
  assert.deepEqual(said(both), { ...said(mine), over: closed.over });
  assert.ok(both.at > mine.at && both.at > closed.at);

  // The other way round it is the same, whoever comes first.
  const other = onTop(mine, { before: squeal, after: closed });
  assert.ok(isSame(other, both));
  // They are two changes even if they have the same time.
  assert.deepEqual(said(onTop({ ...closed, at: mine.at }, { before: squeal, after: mine })), said(both));
});

test('where both changed the same field, the change wins', () => {
  const theirs = changed(squeal, { text: 'Always' }, at(5));
  const mine = changed(squeal, { text: 'Never' }, at(2));
  assert.equal(onTop(theirs, { before: squeal, after: mine }).text, 'Never');
  const { text: _, ...cleared } = mine;
  assert.ok(!('text' in onTop(theirs, { before: squeal, after: cleared })));
});

test('nobody else changed it, so the change is all there is', () => {
  const mine = changed(squeal, { text: 'Never' }, at(2));
  assert.equal(onTop(squeal, { before: squeal, after: mine }), mine);
  // The file is from a backup.
  assert.equal(onTop({ ...squeal, at: at(-60).toISOString() }, { before: squeal, after: mine }), mine);
  // It got there before.
  assert.equal(onTop(mine, { before: null, after: mine }), mine);
});

test('two changes to one plan are both in it', () => {
  const theirs = changed(plan, { jobs: { ...plan.jobs, 'cabin-filter': { off: true } }, engine: 'v6' }, at(1));
  const mine = changed(plan, { jobs: { oil: { every: { km: 5000 } } }, later: {}, checked: { P0171: { on: '2026-12-27', fine: ['a cracked hose'] } } }, at(2));
  assert.deepEqual(said(onTop(theirs, { before: plan, after: mine })), {
    ...said(plan), engine: 'v6', jobs: { oil: { every: { km: 5000 } }, 'cabin-filter': { off: true } }, later: {}, checked: { P0171: { on: '2026-12-27', fine: ['a cracked hose'] } },
  });
});

test('lists take what was added and lose what was taken out', () => {
  const work: Work = newEntry('work', torrent.id, { by: 'owner', on: '2026-12-20', jobs: ['oil', 'wipers'], fixes: ['a'] }, at(0));
  const theirs = changed(work, { jobs: ['oil', 'wipers', 'cabin-filter'], fixes: ['a', 'b'] }, at(1));
  const { fixes: _, ...mine } = changed(work, { jobs: ['wipers', 'air-filter'] }, at(2));
  const both = onTop<Work>(theirs, { before: work, after: mine });
  assert.deepEqual([both.jobs, both.fixes], [['wipers', 'cabin-filter', 'air-filter'], ['b']]);
  // A list that has to be there stays there, even with nothing in it.
  assert.deepEqual(onTop(changed(work, { title: 'Tidied up' }, at(1)), { before: work, after: changed(work, { jobs: [] }, at(2)) }).jobs, []);
});

test('a price, a day it ended or a deadline is never put together from two', () => {
  const work: Work = newEntry('work', torrent.id, { by: 'owner', on: '2026-12-20', jobs: ['oil'], cost: { amount: 40, currency: 'USD' } }, at(0));
  const theirs = changed(work, { cost: { amount: 40, currency: 'CAD' } }, at(1));
  const mine = changed(work, { cost: { amount: 55, currency: 'USD' } }, at(2));
  assert.deepEqual(onTop(theirs, { before: work, after: mine }).cost, { amount: 55, currency: 'USD' });
});

test('a car and a plan that were filled in on two devices become one', () => {
  const here: CarRecord = { ...torrent, at: at(1).toISOString(), vinEnd: '1234', looks: { body: 'suv', engine: 'v6', paint: '#7a1f1f' } };
  const there: CarRecord = { ...torrent, at: at(2).toISOString(), name: 'The Torrent' };
  for (const one of [together(here, there), together(there, here)]) assert.deepEqual(said(one), { ...said(here), name: 'The Torrent' });

  const phone = newEntry('plan', torrent.id, { since: '2008-05', jobs: { wipers: { every: { months: 6 } } } }, at(3));
  const { jobs, ...rest } = together(plan, phone);
  assert.deepEqual([rest.use, rest.since, jobs], ['hard', '2008-05', { oil: { every: { km: 8000 } }, wipers: { off: true, every: { months: 6 } } }]);

  // An entry that was only copied has nothing to be put together.
  const later = changed(squeal, { text: 'Never' }, at(2));
  assert.equal(together(later, squeal), later);
});

test('taking a change back leaves what came after it', () => {
  const mine = changed(squeal, { text: 'Never', over: { on: '2026-12-24', how: 'went away' } }, at(1));
  assert.deepEqual(said(takenBack(mine, { before: squeal, after: mine })), said(squeal));
  const later = changed(mine, { ruledOut: ['worn front brake pads'] }, at(2));
  const back = takenBack(later, { before: squeal, after: mine });
  assert.deepEqual(said(back), { ...said(squeal), ruledOut: ['worn front brake pads'] });
  assert.ok(back.at > later.at);

  // Somebody has corrected the very same thing since. That isn't part of the change.
  const work: Work = newEntry('work', torrent.id, { by: 'owner', on: '2026-12-20', jobs: ['oil'], shop: 'Lopez' }, at(0));
  const filled = changed(work, { jobs: ['oil', 'air-filter'], shop: 'Lopez & Sons', cost: { amount: 40, currency: 'USD' }, text: 'The shop said: Belt is worn.', auto: {} }, at(1));
  const corrected = changed(filled, { jobs: ['oil', 'air-filter', 'wipers'], cost: { amount: 45, currency: 'USD' }, text: 'The shop said: Belt is worn. It isn’t.' }, at(2));
  assert.deepEqual(said(takenBack(corrected, { before: work, after: filled })), {
    ...said(work), jobs: ['oil', 'wipers'], cost: { amount: 45, currency: 'USD' }, text: 'The shop said: Belt is worn. It isn’t.',
  });
  const { shop: _, ...emptied } = changed(filled, {}, at(2));
  assert.equal(takenBack<Work>(emptied, { before: work, after: filled }).shop, undefined, 'what was cleared stays cleared');
});

test('a note that is changed back is still from the day it was written', () => {
  const note = newEntry('note', torrent.id, { by: 'owner', text: 'Smells of gas' }, new Date(2026, 9, 3, 12));
  const mine = changed(note, { text: 'Smells of oil', on: '2026-10-03' });
  const back = takenBack(mine, { before: note, after: mine });
  assert.deepEqual([back.text, back.on], ['Smells of gas', '2026-10-03']);
});

test('what a newer version has added stays in a record', () => {
  const newer = { ...squeal, photos: ['front-left.jpg'], over: { on: '2026-12-26', how: 'fixed', by: 'Main Street Auto' } };
  const read = parseRecord(JSON.parse(JSON.stringify(newer)));
  assert.deepEqual(read, newer);
  assert.deepEqual(unknownIn(read!), { photos: ['front-left.jpg'] });
  assert.deepEqual(unknownIn(squeal), {});
  // But not what makes it something this version can't understand.
  assert.equal(parseRecord({ ...squeal, over: { on: '2026-12-26', how: 'traded in' } }), null);
});

test('a new entry gets a second that nobody has taken', () => {
  const [first, second] = [entry(civic, 'work', '2026-12-20', { jobs: ['oil'] }), entry(civic, 'fuel', '2026-12-20', { liters: 30, full: true })];
  const taken = [first, { ...first, id: recordId(civic.id, 'work', new Date(Date.parse(first.at) + 1000)) }, second];
  const when = new Date(first.at);
  assert.equal(freeMoment(taken, 'work', civic.id, when).getTime(), when.getTime() + 2000);
  assert.equal(freeMoment(taken, 'work', civic.id, when, -1).getTime(), when.getTime() - 1000);
  assert.equal(freeMoment(taken, 'note', civic.id, when), when);
  assert.equal(freeMoment([plan], 'plan', torrent.id, when), when, 'there is only one plan');
});
