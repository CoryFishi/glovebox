import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoice, read } from './visit-text.ts';

/** What an invoice says that has nothing but this note about the work. With three spaces and a price behind it, the note is what was charged. */
function told(note: string) {
  const isPriced = /   \d/.test(note);
  const { jobs, others, advice } = read(invoice(note, ...(isPriced ? [] : ['Labor   95.00', 'Parts   80.00']), 'Tax   5.00', 'TOTAL   180.00'));
  return { jobs: jobs.join(' '), others, advice };
}

/** Each of the notes tells of these jobs, and there is nothing left to say in other words. */
function are(jobs: string, ...notes: string[]): void {
  for (const note of notes) assert.deepEqual(told(note), { jobs, others: [], advice: [] }, note);
}

test('in a sentence, each thing keeps its own verb', () => {
  assert.deepEqual(told('Changed the oil, front pads need to be replaced soon.'), { jobs: 'oil', others: [], advice: ['Front pads need to be replaced soon. [front-pads]'] });
  assert.deepEqual(told('Alignment recommended - replaced alternator.   175.00'), { jobs: '', others: ['Replaced alternator'], advice: ['Alignment recommended [alignment]'] });
  assert.deepEqual(told('Needs alignment, replaced front struts.'), { jobs: '', others: ['Replaced front struts'], advice: ['Needs alignment [alignment]'] });
  assert.deepEqual(told('Due for coolant flush, installed trailer hitch.'), { jobs: '', others: ['Installed trailer hitch'], advice: ['Due for coolant flush [coolant]'] });
  are('oil', 'Changed the oil. Air filter looks like new.', 'Changed the oil. Brake fluid flush not possible today.', 'Cabin air filter box was full of leaves. Cleaned it out and changed the oil.');
  are('oil tire-rotation', 'Did the oil, rotated the tires.');
  are('front-pads rear-pads', 'Replaced pads front and shoes rear.');
});

test('what somebody else has done, or will do, wasn’t done today', () => {
  are('oil', 'Changed the oil. Tires were rotated last month at another shop.', 'Changed the oil. Battery was replaced by the owner in May.', 'Changed the oil. Customer had the coolant flushed at the dealer.');
  assert.deepEqual(told('Changed the oil. Ordered front pads, will call when they are in.'), { jobs: 'oil', others: [], advice: ['Ordered front pads, will call when they are in. [front-pads]'] });
  assert.deepEqual(told('Rotation not possible, wheel locks are stripped.').jobs, '');
  are('wipers', 'Replaced wiper blades per customer request.');
});

test('what a note dates to an earlier day or mileage wasn’t done today', () => {
  are('', 'Battery was replaced on 12/02/2025, tested good today.', 'On 12/02/2025 we replaced the battery.', 'Tires replaced in 2024.', 'Coolant was last changed in May 2024.', 'Front brakes were done in the spring.');
  are('', 'Timing belt replaced at 98K.', 'Oil was last changed at 146,010 miles.', 'Rear pads were replaced on RO 4398, squeal is gone.', 'Per records, spark plugs were replaced.');
  // This visit was on 03/14/2026 at 151,204 miles.
  are('battery', 'Replaced battery 03/14/2026.', 'Replaced battery bought 12/02/2025.');
  are('coolant', 'Changed coolant at 151,204 miles.');
  are('spark-plugs', 'Replaced spark plugs due at 150,000 miles.');
  are('new-tires', 'Installed 60K tires.');
  are('oil', 'Changed oil per sticker.');
  are('tire-rotation', 'Rotated tires, last rotated at 146,000 miles.');
});

test('everything in the list behind a colon was done', () => {
  are('oil air-filter spark-plugs coolant', 'Performed 60k service: oil and filter, air filter, spark plugs, coolant.');
  are('air-filter cabin-filter wipers', 'Replaced: air filter, cabin filter and wipers.');
  are('oil brake-fluid coolant', 'Fluids changed: engine oil, brake fluid, coolant.');
  are('coolant-top-up washer-fluid', 'Topped off: coolant, washer fluid.');
});

test('a sentence without a thing of its own is about the thing before it', () => {
  are('battery', 'Tested battery, failed. Replaced it.', 'Battery was weak. Installed a new one.', 'Battery failed load test. Customer approved replacement. Replaced.', 'Battery would not hold a charge. Installed a new one.   175.00', 'Removed the old battery. Installed a new one.');
  are('air-filter', 'Air filter dirty. Replaced.', 'Checked air filter, dirty. Replaced it.', 'Air filter dirty. Called customer, approved. Replaced.');
  are('front-pads', 'Inspected the front pads, worn to 2 mm. Replaced them.', 'Removed front pads. Installed new ones.');
  are('drive-belt', 'Belt was cracked. Put a new one on.');
  are('coolant-top-up', 'Coolant low. Topped it off.', 'Checked coolant, low. Added a quart.');
  are('oil-top-up', 'Checked oil level, 1 qt low. Topped it off.');
  are('tire-pressure', 'Tires were low. Aired them up.', 'Tires were at 28 psi. Set them to 35.');
  assert.deepEqual(told('Pads worn to the metal on the front axle. Replaced pads and rotors.').jobs, 'front-pads');
});

test('a thing nobody has a job for is told together with what was done to it', () => {
  assert.deepEqual(told('Alternator was not charging. Installed a new one.'), { jobs: '', others: ['Alternator was not charging, installed a new one'], advice: [] });
  assert.deepEqual(told('Rear shocks were leaking. Replaced both.   175.00'), { jobs: '', others: ['Rear shocks were leaking, replaced both'], advice: [] });
  assert.deepEqual(told('Coolant leaking, replaced water pump.'), { jobs: '', others: ['Coolant leaking, replaced water pump'], advice: [] });
  assert.deepEqual(told('Headlights aimed.'), { jobs: '', others: ['Headlights aimed'], advice: [] });
  // Two of what? Better ask the owner.
  are('', 'Installed two new ones.', 'Replaced both.   175.00', 'Fixed it.');
});

test('a complaint in front of a repair is neither work nor a reminder', () => {
  assert.deepEqual(told('Battery not charging, replaced alternator   175.00'), { jobs: '', others: ['Battery not charging, replaced alternator'], advice: [] });
  assert.deepEqual(told('Headlight out, replaced fuse   175.00'), { jobs: '', others: ['Headlight out, replaced fuse'], advice: [] });
  assert.deepEqual(told('Removed the battery to get to the starter, replaced the starter.'), { jobs: '', others: ['Removed the battery to get to the starter, replaced the starter'], advice: [] });
});

test('what is worn stays a reminder when something else was repaired', () => {
  assert.deepEqual(told('Tires worn, replaced clockspring.'), { jobs: '', others: ['Replaced clockspring'], advice: ['Tires worn [new-tires]'] });
  assert.deepEqual(told('Pads thin, replaced hoses.'), { jobs: '', others: ['Replaced hoses'], advice: ['Pads thin'] });
  assert.deepEqual(told('Timing belt due, replaced complete kit.').jobs, 'timing-belt');
  assert.deepEqual(told('Timing belt due, replaced complete kit.').advice, []);
  are('new-tires', 'Replaced 4 tires due to dry rot   175.00');
});

test('the battery in the key isn’t the one in the car', () => {
  are('key-battery', 'Replaced the battery in the key.');
});

/** What an owner has written down for nobody else on a day in June, and how far the car had come by then. */
function own(...lines: string[]) {
  const { jobs, others, advice } = read(['6/7/2026 151,102 mi', ...lines].join('\n'));
  return { jobs, others, advice };
}

test('in an owner’s own note with the day and the mileage, a bare name says that it is new', () => {
  assert.deepEqual(read('6/7/2026, 151,102 mi: oil change, cabin filter, new wipers').jobs, ['oil', 'cabin-filter', 'wipers']);
  assert.deepEqual(own('- oil and filter', '- cabin filter', '- wiper blades').jobs, ['oil', 'cabin-filter', 'wipers']);
  assert.deepEqual(own('- floor mats', '- cabin filter').jobs, ['cabin-filter'], 'what no job is about doesn’t end the list');
  assert.deepEqual(own('front pads and rotors'), { jobs: ['front-pads'], others: [], advice: [] });
});

test('without the mileage, or with a round one, a bare name is only a question', () => {
  assert.deepEqual(read('6/7/2026: cabin filter, wiper blades').jobs, ['cabin-filter?', 'wipers?']);
  assert.deepEqual(read('6/7/2026, 151,000 mi: cabin filter, wiper blades').jobs, ['cabin-filter?', 'wipers?']);
});

test('“tires” and “brakes” alone leave open what was done to them', () => {
  assert.deepEqual(own('cabin filter', 'tires').jobs, ['cabin-filter', 'new-tires?']);
  assert.deepEqual(own('cabin filter', 'brakes').jobs, ['cabin-filter', 'front-pads?']);
});

test('what an owner still has in mind wasn’t done', () => {
  for (const lines of [['To do:', 'cabin filter', 'wiper blades'], ['Before winter:', 'cabin filter', 'wiper blades'], ['cabin filter - no'], ['bought a cabin filter but didn’t install it'], ['find a good price on struts']]) {
    assert.deepEqual(own(...lines), { jobs: [], others: [], advice: [] }, lines.join(' / '));
  }
  assert.deepEqual(own('changed the oil', 'cabin filter - no').jobs, ['oil']);
});

test('each line of a note keeps its own verb', () => {
  assert.deepEqual(own('changed the oil and filter', 'struts replaced'), { jobs: ['oil'], others: ['Struts replaced'], advice: [] });
  assert.deepEqual(own('installed the alternator myself', 'changed the oil'), { jobs: ['oil'], others: ['Installed the alternator myself'], advice: [] });
});

test('“as well” behind the work takes nothing back', () => {
  assert.deepEqual(own('changed the oil and did the cabin filter as well').jobs, ['oil', 'cabin-filter']);
  are('oil cabin-filter', 'Changed the oil. Replaced the cabin filter as well.');
});
