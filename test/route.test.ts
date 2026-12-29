import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyOf, link, readRoute, type Route } from '../src/web/route.ts';

const car = '2008-pontiac-torrent';

test('every place on the page has an address that leads back to it', () => {
  const routes: Route[] = [
    { demo: false, page: 'car' },
    { demo: true, page: 'car', car },
    { demo: false, page: 'car', car, tab: 'care' },
    { demo: false, page: 'car', car, tab: 'parts' },
    { demo: false, page: 'car', car, open: { is: 'job', id: 'oil' } },
    { demo: false, page: 'car', car, open: { is: 'part', id: 'oil-filter' } },
    { demo: true, page: 'car', car, open: { is: 'paper', id: '20261227T180000Z-paper' } },
    { demo: false, page: 'car', car, open: { is: 'noticed', id: '20261227T180000Z-noticed' } },
    { demo: false, page: 'setup', car },
    { demo: false, page: 'new', car, about: {} },
    { demo: false, page: 'new', car, kind: 'work', about: { jobs: ['oil', 'tire-rotation'], places: ['intake-hose'], fixes: ['20261227T180000Z-noticed'], text: 'Joe’s, a & b?' } },
    { demo: false, page: 'new', car, kind: 'noticed', about: { symptom: 'brake-squeal' } },
    { demo: true, page: 'edit', car, entry: '20261227T180000Z-work' },
    { demo: false, page: 'add' },
    { demo: false, page: 'papers' },
    { demo: true, page: 'papers' },
  ];
  for (const route of routes) assert.deepEqual(readRoute(link(route)), route, link(route));
});

test('addresses from before and from nowhere lead somewhere', () => {
  assert.deepEqual(readRoute(`#/car/${car}/history`), { demo: false, page: 'car', car, tab: 'log' });
  assert.deepEqual(readRoute(`#/car/${car}/from-the-future/1`), { demo: false, page: 'car', car });
  assert.deepEqual(readRoute(`#/car/${car}/new/from-the-future?also=this`), { demo: false, page: 'new', car, about: {} });
  assert.deepEqual(readRoute('#/car/%E0%A4%A'), { demo: false, page: 'car', car: '%E0%A4%A' });
});

test('an entry is found by what follows its car', () => {
  assert.equal(keyOf({ id: `${car}/20261227T180000Z-work` }), '20261227T180000Z-work');
});
