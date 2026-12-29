import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECKS } from '../src/core/checks.ts';
import { jobOf } from '../src/core/jobs.ts';
import { STORIES } from '../src/core/stories.ts';

const suspects = new Set(STORIES.flatMap(({ suspects = [] }) => suspects.map(([text]) => text)));

test('for every suspect there is a way to tell, or it takes a shop', () => {
  assert.deepEqual([...suspects].filter((text) => !(text in CHECKS)), []);
  assert.deepEqual(Object.keys(CHECKS).filter((text) => !suspects.has(text)), []);
  const forShop = Object.values(CHECKS).filter(({ check }) => !check).length;
  assert.ok(forShop < suspects.size / 5, `${forShop} of ${suspects.size} say nothing`);
});

test('no fault gives the same advice twice in a row, except about connectors, wires and parts', () => {
  for (const { title, suspects = [] } of STORIES) {
    const said = suspects.flatMap(([text]) => (/itself|onnector|wire/.test(text) ? [] : (CHECKS[text]?.check ?? [])));
    const twice = said.filter((check, index) => said[index - 1] === check);
    assert.deepEqual(twice, [], title);
  }
});

test('checks are sentences that say what to look at, never what to buy, and nothing near a running engine', () => {
  for (const [text, { check, job }] of Object.entries(CHECKS)) {
    if (job) assert.ok(jobOf(job), `${text}: ${job}`);
    if (!check) continue;
    assert.match(check, /^[A-Z].*\.$/, text);
    assert.doesNotMatch(check, /['"]| {2}|\b(replace|buy)\b/, text);
    if (/connector|wire|hose|fuse/i.test(text) && /\b(unplug it|push|press|pull|swap|follow|open)\b/i.test(check)) assert.match(check, /car off|exhaust is cold|press the gas/, text);
    if (/engine (idles|idling)/.test(check)) assert.match(check, /Outdoors.*(away|distance)/, text);
  }
});
