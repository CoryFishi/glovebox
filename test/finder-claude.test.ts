import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partsText, partText } from '../src/core/finder/for-claude.ts';
import { storesFor } from '../src/core/finder/where.ts';
import { supplyOf } from '../src/core/finder/supplies.ts';
import { carNow, type CarNow } from '../src/core/now.ts';
import { newCar, type CarRecord, type Entry } from '../src/core/records.ts';
import { carReport } from '../src/core/report.ts';
import { entry, miles, newestFirst, TODAY, torrent } from './log.ts';

const now = (car: CarRecord, ...entries: Entry[]): CarNow => carNow(car, [car, ...newestFirst(...entries)], 'us', TODAY);
const engine = entry(torrent, 'plan', '2026-01-01', { engine: '3.4' });
const pickup = newCar('2015 Ford F-150');

test('Claude hears what fits, who says so, and where every store looks for it', () => {
  const car = now(torrent, engine, entry(torrent, 'work', '2026-06-20', { jobs: ['oil'], parts: 'Mobil 1 5W-30; oil filter PF47', odometer: miles(113_000) }));
  const text = partText('oil filters', car, 'us');
  assert.match(text, /^\*\*Oil filter\*\*\n/);
  assert.match(text, /- From the owner’s manual of the 2008 Pontiac Torrent \(https:\S+\): ACDelco PF47\.\n/);
  assert.match(text, /- Last time: “oil filter PF47” on Jun 20, 2026 at 113,000 mi\.\n/);
  assert.match(text, /- Not on the shopping list\.\n/);
  assert.match(text, /- Jobs that take it: change the oil and filter/);
  for (const { store, link } of storesFor(supplyOf('oil-filter')!, car)) assert.ok(text.includes(`- ${store.name}: `) && text.includes(link), store.name);
});

test('Claude asks for the engine before it names one number of two', () => {
  const text = partText('oil-filter', now(torrent), 'us');
  assert.match(text, /ACDelco PF47 with the 3\.4-liter V6; ACDelco PF48 with the 3\.6-liter V6 \(GXP\)\./);
  assert.match(text, /The owner hasn’t said which engine it has, so ask first\. 3\.4-liter V6: The 8th character of the VIN/);
  assert.doesNotMatch(partText('oil-filter', now(torrent, engine), 'us'), /ask first/);
});

test('where nobody knows what fits, Claude is told not to name a number from memory', () => {
  const text = partText('brake pads', now(pickup), 'us');
  assert.match(text, /Nobody has written down what fits this car, so don’t name a part number from memory/);
  assert.match(text, /A store finds it by year 2015, make Ford, model F-150\. Ask the owner for the engine\./);
  assert.match(text, /“brake pads” can also mean: rear brake pads\./);
  assert.doesNotMatch(partText('washer fluid', now(pickup), 'us'), /Nobody has written down/, 'any of them will do');
  assert.match(partText('roof rack', now(pickup), 'us'), /^\*\*roof rack\*\*\nThis isn’t one of the parts Glovebox knows/);
});

test('Claude isn’t sent shopping for what this car doesn’t have', () => {
  const text = partText('power steering fluid', now(torrent, engine), 'us');
  assert.match(text, /This one has electric steering/);
  assert.doesNotMatch(text, /https:\/\/www\.(?:amazon|rockauto)/);
});

test('the whole list comes with what is due and with what went in last time', () => {
  const car = now(torrent, engine,
    entry(torrent, 'work', '2025-06-20', { jobs: ['oil'], parts: 'Mobil 1 5W-30; oil filter PF47', odometer: miles(100_000) }),
    entry(torrent, 'mileage', '2026-12-20', { odometer: miles(116_000) }),
    entry(torrent, 'to-do', '2026-12-21', { text: 'Buy oil filter (ACDelco PF47)', buy: { supply: 'oil-filter', fits: 'ACDelco PF47' }, job: 'oil' }),
    entry(torrent, 'to-do', '2026-12-21', { text: 'Buy engine oil', buy: { supply: 'engine-oil' }, job: 'oil', done: '2026-12-23' }));
  const text = partsText(car, 'us');
  assert.match(text, /^\*\*Shopping list\*\*\n- Oil filter: ACDelco PF47, or .*\. On the list since Dec 21, 2026\.\n\n/);
  assert.match(text, /- Change the oil and filter \(.+\): engine oil, 4\.0 qt of SAE 5W-30 that meets GM6094M, bought already, on Dec 23, 2026; oil filter, ACDelco PF47, on the shopping list since Dec 21, 2026\./);
  assert.match(text, /\*\*What was put in last time\*\*, as the log has it\n(?:- .+\n)*- Oil filter: “oil filter PF47” on Jun 20, 2025/);
  assert.match(carReport(car, 'us'), /## Shopping list\n\n?- Oil filter: ACDelco PF47/);
  assert.match(carReport(car, 'us'), /Bought: engine oil/i);
  assert.doesNotMatch(carReport(now(torrent, engine), 'us'), /## Shopping list/);
});
