import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeNames, modelsOf } from '../src/core/makes.ts';
import { madeOf, plateAmong, readName, theCar, theModel, titleOf, withEnd, withoutEnd } from '../src/core/name.ts';
import { newCar } from '../src/core/records.ts';
import { connectTo, newFolder, removeFolder, save } from './mcp-client.ts';

test('a name is split into year, make and model', () => {
  assert.deepEqual(readName('2008 Pontiac Torrent'), { year: '2008', make: 'Pontiac', model: 'Torrent', plate: 'TORRENT' });
  assert.deepEqual(readName('2026 Honda Civic Hybrid'), { year: '2026', make: 'Honda', model: 'Civic Hybrid', plate: 'CIVIC' });
  assert.deepEqual(readName(' 2014  land rover LR4 '), { year: '2014', make: 'land rover', model: 'LR4', plate: 'LR4' });
});

test('a name of any other kind stays whole', () => {
  assert.deepEqual(readName('Grandpa’s truck'), { year: null, make: null, model: 'Grandpa’s truck', plate: 'GRANDPAS' });
  assert.deepEqual(readName('Old Red'), { year: null, make: null, model: 'Old Red', plate: 'OLD RED' });
  assert.deepEqual(readName('2008 Torrent'), { year: '2008', make: null, model: 'Torrent', plate: 'TORRENT' });
  assert.deepEqual(readName('1969'), { year: '1969', make: null, model: '1969', plate: '1969' });
  assert.deepEqual(readName('Ford'), { year: null, make: null, model: 'Ford', plate: 'FORD' });
});

test('only a model gets an article, a nickname doesn’t', () => {
  assert.equal(theCar('2008 Pontiac Torrent'), 'the 2008 Pontiac Torrent');
  assert.equal(theCar('Pontiac Torrent'), 'the Pontiac Torrent');
  assert.equal(theCar('Grandpa’s truck'), 'Grandpa’s truck');
  assert.equal(theCar('The old Pontiac'), 'The old Pontiac');
});

test('two cars of the same model are told apart', () => {
  const torrent = '2008 Pontiac Torrent';
  assert.equal(theModel(torrent), 'the Torrent');
  assert.equal(theModel(torrent, [torrent, '2026 Honda Civic Hybrid']), 'the Torrent');
  assert.equal(theModel(torrent, [torrent, '2006 Pontiac Torrent']), 'the 2008 Torrent');
  assert.equal(theModel(torrent, [torrent, '2008 Chevrolet Torrent']), 'the 2008 Pontiac Torrent');
  assert.equal(theModel('Pontiac Torrent', ['Pontiac Torrent', torrent]), 'the Pontiac Torrent');
  assert.equal(theModel('Grandpa’s truck', ['Grandpa’s truck', torrent]), 'Grandpa’s truck');
});

test('the end of a VIN tells apart what even the year doesn’t', () => {
  const [mine, hers] = ['2023 Toyota Camry', withEnd('2023 Toyota Camry', '9852')];
  assert.deepEqual([hers, withoutEnd(hers), withoutEnd(mine)], ['2023 Toyota Camry …9852', mine, mine]);
  assert.equal(theModel(hers, [mine, hers]), 'the Camry …9852');
  assert.equal(theModel(mine, [mine, hers]), 'the 2023 Toyota Camry');
  assert.deepEqual([mine, hers, '2020 Toyota Camry', '2008 Pontiac Torrent'].map((name, _, all) => plateAmong(name, all)), ['CAMRY ’23', 'CAMRY …9852', 'CAMRY ’20', 'TORRENT']);
  assert.deepEqual([plateAmong(hers, [hers]), plateAmong('Old Red', ['Old Red', 'Old Red'])], ['CAMRY', 'OLD RED']);
});

test('a model that is only a number keeps its make', () => {
  assert.equal(theModel('Ram 2500'), 'the Ram 2500');
  assert.equal(theModel('2019 Mazda 3'), 'the Mazda 3');
  assert.equal(theModel('2019 Mazda 3', ['2019 Mazda 3', '2014 Mazda 3']), 'the 2019 Mazda 3');
  assert.equal(theModel('2020 Ford F-150'), 'the Ford F-150');
  assert.equal(theModel('2016 Honda CR-V'), 'the CR-V');
  assert.equal(theModel('2021 Toyota RAV4'), 'the RAV4');
});

test('what an owner calls a car goes first, and what it is stays with it', async () => {
  const name = '2008 Pontiac Torrent';
  assert.deepEqual([titleOf({ name }), titleOf({ name, nickname: 'Betsy' })], [name, 'Betsy']);
  assert.deepEqual(madeOf({ name }), { made: '2008 Pontiac', model: 'Torrent' });
  assert.deepEqual(madeOf({ name, nickname: 'Betsy' }), { made: name, model: 'Betsy' });
  const root = await newFolder();
  try {
    await save(root, [newCar('2026 Honda Civic'), { ...newCar(name), nickname: 'Betsy' }]);
    const { call, client } = await connectTo(root);
    try {
      const report = await call('get_car', { car: 'betsy' });
      assert.equal(report.failed, false);
      assert.equal(report.text.split('\n')[0], '# ' + name);
    } finally {
      await client.close();
    }
  } finally {
    await removeFolder(root);
  }
});

test('the makes that are suggested are read as makes, and each has its models', () => {
  for (const make of makeNames) {
    assert.equal(readName(`2008 ${make} Anything`).make, make);
    assert.ok(modelsOf(make).length > 0, make);
  }
  assert.deepEqual(modelsOf(' chevy '), modelsOf('Chevrolet'));
  assert.deepEqual(modelsOf('Unheard'), []);
});
