import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOKED_UP, NUMBERS } from '../src/core/finder/numbers.ts';
import { supplyOf } from '../src/core/finder/supplies.ts';
import { MODELS } from '../src/core/models/index.ts';

const cars = MODELS.map((model) => ({ model, list: NUMBERS[model.name] ?? [], facts: Object.values(model.facts).flat() }));
const all = cars.flatMap(({ list }) => list);

test('every car with a model has its numbers, for parts and engines that exist', () => {
  assert.deepEqual(Object.keys(NUMBERS).sort(), MODELS.map(({ name }) => name).sort());
  for (const { model, list } of cars) {
    assert.ok(list.length > 15, model.name);
    for (const { supply, value, engine } of list) {
      assert.ok(supplyOf(supply), supply);
      if (engine) assert.ok(model.engines.some(({ id }) => id === engine), value);
    }
  }
});

test('every number says where it stands, with an address that opens', () => {
  assert.ok(new Date(LOOKED_UP) <= new Date());
  for (const { value, sources } of all) {
    assert.ok(sources.length > 0, value);
    assert.equal(new Set(sources.map(({ url }) => url)).size, sources.length, value);
    for (const { name, url } of sources) {
      const { protocol, username, hash, href } = new URL(url);
      assert.deepEqual([protocol, username, hash, href], ['https:', '', '', url]);
      assert.ok(name.length > 3, value);
    }
  }
});

test('nothing stands there twice, and nothing that the manual already says', () => {
  for (const { model, list, facts } of cars) {
    const keys = list.map(({ supply, value, engine, where }) => [supply, value, engine, where].join('|'));
    assert.deepEqual(keys.filter((key, index) => keys.indexOf(key) !== index), [], model.name);
    for (const { supply, value, amount } of list) {
      const own = facts.filter((fact) => [fact.supply].flat().includes(supply));
      assert.ok(!own.some((fact) => fact.value === value), value);
      if (amount) assert.ok(!own.some(({ tells }) => tells === 'amount'), value);
    }
  }
});

test('where the manual names a part, the number says what it is instead of, or somebody would buy both', () => {
  for (const { list, facts } of cars) {
    for (const { supply, value, engine, insteadOf } of list) {
      const named = facts.filter((fact) => [fact.supply].flat().includes(supply) && !fact.tells && (!engine || !fact.engine || fact.engine === engine)).map((fact) => fact.value);
      if (insteadOf) assert.ok(named.includes(insteadOf), value);
      else assert.deepEqual(named, [], value);
    }
  }
});

test('nobody is told to buy all of what breaks one at a time', () => {
  const counted = all.filter(({ amount }) => amount);
  assert.deepEqual([...new Set(counted.map(({ supply }) => supply))].sort(), ['front-rotors', 'rear-rotors', 'rear-shocks', 'spark-plugs']);
  for (const { value, where } of counted) assert.equal(where, undefined, value);
});

test('what is different on the two sides of a car is there for both', () => {
  for (const { model, list } of cars) {
    const on = (side: string) => list.filter(({ where }) => where?.toLowerCase().includes(side)).map(({ supply, engine, where }) => [supply, engine, where!.toLowerCase().replace(side, '')].join('|')).sort();
    assert.ok(on('driver').length > 0, model.name);
    assert.deepEqual(on('driver'), on('passenger'), model.name);
  }
});

test('the car itself is among those that take the same part', () => {
  for (const { model, list } of cars) {
    for (const { value, engine, sharedWith } of list) {
      if (!sharedWith) continue;
      const own = sharedWith.find((car) => model.name.endsWith(`${car.make} ${car.model}`) && model.years.every((year) => car.from <= year && year <= car.to));
      assert.ok(own, value);
      assert.equal(!!own.engine, !!engine, value);
      if (own.engine) assert.ok(model.engines.find(({ id }) => id === engine)!.name.startsWith(own.engine), value);
      assert.ok(sharedWith.length > 1 && sharedWith.every(({ from, to }) => from <= to), value);
      assert.equal(new Set(sharedWith.map((car) => JSON.stringify(car))).size, sharedWith.length, value);
    }
  }
});

test('a note is one short sentence', () => {
  for (const { value, note, where = '' } of all) {
    if (note) assert.match(note, /^[A-Z0-9].{5,90}\.$/, value);
    assert.doesNotMatch(`${value} ${note} ${where}`, /['"]/, value);
  }
});
