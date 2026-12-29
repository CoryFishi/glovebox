import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STORES, type Wanted } from '../src/core/finder/stores.ts';
import { SUPPLIES } from '../src/core/finder/supply-list.ts';
import type { SupplyId } from '../src/core/finder/supplies.ts';

const TORRENT = { year: '2008', make: 'Pontiac', model: 'Torrent' };
const CIVIC = { year: '2026', make: 'Honda', model: 'Civic Hybrid' };
const supplies = Object.entries(SUPPLIES).map(([id, { name }]) => ({ supply: id as SupplyId, part: name }));

const at = (id: string, wanted: Wanted) => STORES.find((store) => store.id === id)!.link(wanted);
const links = (wanted: Wanted) => STORES.map(({ link }) => link(wanted)).filter((link) => link !== null);

test('no store stands there twice, and each says what it is good for', () => {
  for (const key of ['id', 'name'] as const) assert.equal(new Set(STORES.map((store) => store[key])).size, STORES.length);
  for (const { id, what, makes = [] } of STORES) {
    assert.ok(what.length > 10 && what.length < 50, id);
    assert.deepEqual(makes, makes.map((make) => make.toLowerCase()), id);
  }
});

test('every part can be bought for both cars, inside the US and outside', () => {
  for (const car of [TORRENT, CIVIC]) {
    for (const { supply, part } of supplies) {
      const open = STORES.filter(({ link }) => link({ car, part, supply }));
      assert.ok(open.length > 2, supply);
      assert.ok(open.some(({ country }) => !country), supply);
    }
  }
});

test('an address opens the store itself, and holds nothing but the car and the part', () => {
  const cars: Wanted['car'][] = [TORRENT, CIVIC, { year: '2018', make: 'Ford', model: 'F-150' }, {}];
  const allowed = { partnum: null, searchText: null, q: null, text: null, k: null, _nkw: null, query: null, i: 'automotive', referer: 'v2' };
  for (const store of STORES) {
    const home = new URL(store.link({ car: CIVIC, part: 'Tires', supply: 'tires' }) ?? store.link({ car: CIVIC, part: 'Alternator', supply: 'alternator' }) ?? store.link({ car: CIVIC, part: 'Oil filter', supply: 'oil-filter' })!).host;
    for (const car of cars) {
      for (const { supply, part } of supplies) {
        for (const fits of [undefined, 'ACDelco PF47', '235/40R18 91W']) {
          const link = store.link({ car, part, supply, ...(fits && { fits }) });
          if (link === null) continue;
          const { protocol, host, hash, username, searchParams } = new URL(link);
          assert.deepEqual([protocol, host, hash, username], ['https:', home, '', ''], link);
          for (const [name, value] of searchParams) {
            assert.ok(name in allowed, link);
            const fixed = allowed[name as keyof typeof allowed];
            if (fixed) assert.equal(value, fixed);
            else for (const word of value.split(' ')) assert.ok(`${car.year} ${car.make} ${car.model} ${part} ${fits}`.includes(word), link);
          }
        }
      }
    }
  }
});

test('what the owner calls the car stays at home', () => {
  const named = { car: { year: '2008', model: 'Grandpa’s truck' }, part: 'Oil filter', supply: 'oil-filter', vin: '1GTEST00000000000' } as Wanted;
  assert.ok(links(named).length > 2);
  for (const link of links(named)) assert.doesNotMatch(decodeURIComponent(link), /grandpa|truck|1GTEST/i);
});

test('odd words don’t break an address', () => {
  for (const odd of ['', '  ', 'a&b=c#d?e/f', '../..', '"><script>', '100 % „neu“ 🔧', '\ud83d', 'a\n\tb\0c', 'x'.repeat(5000), 'Citroën']) {
    for (const link of [...links({ car: { year: odd, make: odd, model: odd }, part: odd, fits: odd }), ...links({ car: { ...TORRENT, model: odd }, part: 'Alternator', supply: 'alternator' })]) {
      const { host, hash } = new URL(link);
      assert.ok(host.endsWith('.com') && hash === '' && link.length < 1200, link);
    }
  }
});

test('RockAuto opens the right shelf of a car it knows, and one step earlier for any other', () => {
  const pads = { part: 'Front brake pads', supply: 'front-pads' } as const;
  assert.equal(at('rockauto', { car: TORRENT, engine: '3.6-liter V6 (GXP)', ...pads }), 'https://www.rockauto.com/en/catalog/pontiac,2008,torrent,3.6l+v6,1441015,brake+&+wheel+hub,brake+pad,1684');
  assert.equal(at('rockauto', { car: CIVIC, ...pads }), 'https://www.rockauto.com/en/catalog/honda,2026,civic,2.0l+l4+electric/gas,3459115,brake+&+wheel+hub,brake+pad,1684');
  assert.equal(at('rockauto', { car: TORRENT, ...pads }), 'https://www.rockauto.com/en/catalog/pontiac,2008,torrent');
  assert.equal(at('rockauto', { car: { year: '2015', make: 'Chevy', model: 'Silverado 1500' }, ...pads }), 'https://www.rockauto.com/en/catalog/chevrolet,2015,silverado+1500');
});

test('a part number is looked for as it is, an oil grade or a length isn’t one', () => {
  const asked = (fits: string) => at('rockauto', { car: TORRENT, part: 'Oil filter', supply: 'oil-filter', fits });
  assert.equal(asked('ACDelco PF47'), 'https://www.rockauto.com/en/partsearch/?partnum=PF47');
  assert.equal(asked('Honda 15400-PLM-A02'), 'https://www.rockauto.com/en/partsearch/?partnum=15400-PLM-A02');
  for (const none of ['SAE 75W-90', 'DEXRON-VI', 'DOT 3', '24 in', '24-inch', 'Group 75']) assert.equal(asked(none), 'https://www.rockauto.com/en/catalog/pontiac,2008,torrent', none);
  assert.equal(at('amazon', { car: TORRENT, part: 'Oil filter', fits: 'ACDelco PF47' }), 'https://www.amazon.com/s?k=ACDelco%20PF47&i=automotive');
});

test('AutoZone shows only what fits if it is sure how the model is written, and searches otherwise', () => {
  const filter = { part: 'Oil filter', supply: 'oil-filter' } as const;
  assert.equal(at('autozone', { car: CIVIC, ...filter }), 'https://www.autozone.com/filters-and-pcv/oil-filter/honda/civic/2026');
  assert.equal(at('autozone', { car: { year: '2018', make: 'Ford', model: 'F-150' }, ...filter }), 'https://www.autozone.com/searchresult?searchText=2018%20Ford%20F-150%20Oil%20filter');
  assert.equal(at('autozone', { car: TORRENT, part: 'gauge cluster' }), 'https://www.autozone.com/searchresult?searchText=2008%20Pontiac%20Torrent%20gauge%20cluster');
});

test('the Honda store has the hybrids as models of their own', () => {
  const pads = { part: 'Front brake pads', supply: 'front-pads' } as const;
  assert.equal(at('honda-parts', { car: CIVIC, ...pads }), 'https://www.hondapartsnow.com/oem-2026-honda-civic_hybrid-brake_pad_set.html');
  assert.equal(at('honda-parts', { car: { year: '2026', make: 'Honda', model: 'CR-V Hybrid' }, ...pads }), 'https://www.hondapartsnow.com/oem-2026-honda-cr_v_hybrid-brake_pad_set.html');
});

test('tires are looked for by size, or by the car if nobody knows the size', () => {
  const tires = { part: 'Tires', supply: 'tires' } as const;
  assert.equal(at('discount-tire', { car: CIVIC, ...tires, fits: '235/40R18 91W' }), 'https://www.discounttire.com/fitmentresult/tires/size/235-40-18');
  assert.equal(at('discount-tire', { car: CIVIC, ...tires }), 'https://www.discounttire.com/vehicle-tires/honda/civic/2026');
  assert.equal(at('discount-tire', { car: CIVIC, part: 'Oil filter', supply: 'oil-filter' }), null);
});

test('nobody is sent to a junkyard for brakes or for what wears out', () => {
  for (const { supply, part } of supplies.filter(({ supply }) => /pads|rotors|caliper|tires|belt|hose|filter|struts|shocks|bearing|plugs|bulb|wiper|catalytic/.test(supply))) assert.equal(at('hollander', { car: TORRENT, part, supply }), null, supply);
  assert.equal(at('hollander', { car: TORRENT, part: 'Alternator', supply: 'alternator' }), 'https://www.hollanderparts.com/used-auto-parts/2008/pontiac/torrent/electrical/601-alternator');
});
