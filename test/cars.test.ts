import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Triangle, Vector3 } from 'three';
import { BODIES, ENGINES, type Body } from '../src/core/looks.ts';
import { PARTS, partsOf, type Part } from '../src/core/parts.ts';
import { copiesOf, FINISH, NONE, only, sorted, standing, unpack, type Copy, type Mesh, type Shape, type Sorted, type Vec3 } from '../src/web/stage/model.ts';
import { axes, toHood } from '../src/web/stage/view.ts';
import { pack } from '../tools/cars/pack.ts';
import { Rays } from '../tools/cars/rays.ts';

const folder = new URL('../public/cars/', import.meta.url);
const unzip = (file: Uint8Array) => unpack(Uint8Array.from(gunzipSync(file)).buffer);
const read = (name: string) => unzip(readFileSync(new URL(`${name}.bin`, folder)));

/** A body the way the stage draws it, with a wheel in all four places. */
function standingCar(body: Body) {
  const { header, meshes } = read(`body-${body}`);
  const { size, wheels } = header as unknown as Shape;
  const { wheel, ...others } = meshes;
  return { size, wheels, list: header.list, shell: meshes.shell!, sheets: [...Object.values(others), standing(wheel!, wheels)].map(sorted) };
}

const ready = new Map<Body, { shape: Shape } & Record<'shell' | 'skin' | 'cabin' | 'under', Rays>>();
/** What a look meets in each mesh of a body. Getting ready for that takes longest, so all tests of a body share it. */
function looksAt(body: Body) {
  let found = ready.get(body);
  if (!found) {
    const { header, meshes } = read(`body-${body}`);
    const shape = { ...header, ...meshes } as unknown as Shape;
    const { shell, skin, cabin, chassis, wheel, wheels } = shape;
    found = { shape, shell: new Rays([shell]), skin: new Rays([skin]), cabin: new Rays([cabin]), under: new Rays([chassis, standing(wheel, wheels)]) };
    ready.set(body, found);
  }
  return found;
}
const nearest = (those: Rays[], ...look: Parameters<Rays['distance']>) => Math.min(...those.map((rays) => rays.distance(...look)));

const partsIn = (meshes: Sorted[]) => PARTS.filter((_, i) => meshes.some(({ first }) => first[i + 1]! > first[i]!));
const middle = ({ min, max }: Copy, axis: number) => (min[axis]! + max[axis]!) / 2;

function whole(name: string, { position, finish, shade, index }: Mesh) {
  const finishes = new Set<number>(Object.values(FINISH));
  assert.ok(index.length > 0 && index.length % 3 === 0, `${name} has no triangles`);
  assert.ok(index.every((vertex) => vertex < finish.length), `${name}: a triangle has a corner that isn't there`);
  assert.ok(position.every(Number.isFinite), `${name}: a corner is nowhere`);
  assert.ok(finish.every((value) => finishes.has(value)), `${name}: a surface nobody knows`);
  assert.ok(shade.some((value) => value < 200) || name.endsWith('skin'), `${name} came without its shade`);
}

test('every car that can be chosen has its files, and there are no others', () => {
  const names = BODIES.flatMap((body) => [`body-${body}`, ...ENGINES[body].map((engine) => `inside-${body}-${engine}`)]);
  assert.deepEqual(readdirSync(folder).sort(), names.map((name) => `${name}.bin`).sort());
});

for (const body of BODIES) {
  test(`${body}: the body stands on four wheels`, () => {
    const { header, meshes, rest } = read(`body-${body}`);
    const { size, wheels, plate, shadow } = header as unknown as Shape;
    for (const [name, mesh] of Object.entries(meshes)) whole(`${body} ${name}`, mesh);
    for (const name of ['shell', 'glass', 'skin', 'cabin', 'chassis', 'wheel']) assert.ok(meshes[name], `no ${name}`);
    assert.equal(wheels.length, 4);
    for (const { at, radius, front, mirrored } of wheels) {
      assert.equal(at[0] > 0, front);
      // The outer side of a wheel is drawn to +z.
      assert.equal(at[2] < 0, mirrored);
      assert.ok(Math.abs(at[1] - radius) < 0.01, 'a wheel floats or sinks');
    }
    assert.ok(plate.at[0] < Math.min(...wheels.map(({ at }) => at[0])) && Math.abs(plate.at[2]) < 0.01, 'the plate is not at the back');
    assert.ok(plate.at[1] > 0.2 && plate.at[1] < size.height);
    assert.equal(rest.length, shadow.columns * shadow.rows);
    const [middle, edge] = [rest[(shadow.rows / 2) * shadow.columns + shadow.columns / 2]!, rest[0]!];
    assert.ok(middle < edge / 2, 'no shadow under the car');
  });

  test(`${body}: every wheel stands on the floor and has its brake and its suspension in it`, () => {
    const { wheels, sheets } = standingCar(body);
    const [tires, ...others] = (['tires', 'brakes-front', 'brakes-rear', 'suspension-front', 'suspension-rear'] as const).map((part) => copiesOf(part, sheets));
    assert.equal(tires!.length, 4);
    for (const { at: [x, , z], radius, front } of wheels) {
      const here = (copy: Copy) => copy.min[0] < x && copy.max[0] > x && middle(copy, 2) * z > 0;
      const outer = ({ min, max }: Copy) => (z < 0 ? -min[2] : max[2]);
      const [tire, ...more] = tires!.filter(here);
      assert.ok(tire && more.length === 0, 'a wheel without a tire');
      assert.ok(Math.abs(tire.min[1]) < 0.002 && Math.abs(tire.max[1] - 2 * radius) < 0.01, `a tire from ${tire.min[1]} to ${tire.max[1]} m`);
      const [brake, springs] = [others[front ? 0 : 1]!, others[front ? 2 : 3]!].map((copies) => {
        assert.equal(copies.length, 2);
        const found = copies.filter(here);
        assert.equal(found.length, 1);
        assert.ok(outer(found[0]!) < outer(tire), 'it sticks out of the wheel');
        return found[0]!;
      });
      for (const axis of [0, 1]) assert.ok(brake!.min[axis]! > tire.min[axis]! && brake!.max[axis]! < tire.max[axis]!, 'a brake that doesn’t fit into its wheel');
      assert.ok(springs!.min[1] > 0.1 && springs!.max[1] > tire.max[1] - 0.2);
    }
  });

  test(`${body}: the headlights have a back, and the lining of the wheel openings reaches the panels`, () => {
    const { shape: { size, wheels, glass }, shell: panels, skin: lining, under } = looksAt(body);

    const lamp = PARTS.indexOf('headlights');
    let covers = 0;
    for (let i = 0; i < glass.index.length; i += 3) {
      const corners = [...glass.index.subarray(i, i + 3)];
      if (glass.part![corners[0]!] !== lamp) continue;
      covers++;
      const [x, y, z] = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + glass.position[3 * corner + axis]!, 0) / 3) as [number, number, number];
      // Straight from the front, and from the corner of the car towards its middle.
      for (const [dx, dz] of [[-1, 0], [-0.8, -0.6 * Math.sign(z)]] as const) {
        const back = nearest([panels, lining], x, y, z, dx, 0, dz, 1);
        assert.ok(back < 1, 'one looks through a headlight into the car');
        assert.ok(back < under.distance(x, y, z, dx, 0, dz, 1), 'one sees the suspension through a headlight');
      }
    }
    assert.ok(covers > 0);

    for (const { at: [x, y, z] } of wheels) {
      const out = Math.sign(z);
      let found = 0;
      // Seen from the side, from in front of the wheel over it to behind it.
      for (let angle = 0.1; angle < 2.9; angle += 0.1) {
        const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
        const way = lining.distance(x, y, z, dx, dy, 0, 1) + 0.003;
        const panel = panels.first([x + way * dx, y + way * dy, out * size.width], [0, 0, -out], 0.7 * size.width);
        // Low behind the rear wheel of a pickup there is neither.
        if (!panel) continue;
        found++;
        assert.ok(lining.distance(x, y, panel[2] - out * 0.025, dx, dy, 0, way + 0.01) < way + 0.01, `a slot at ${(angle * 57.3).toFixed(0)}°`);
      }
      assert.ok(found > 24, `only ${found} places with a panel around a wheel`);
    }
  });

  test(`${body}: through the windows one sees neither the ground nor what is under the car`, () => {
    const { shape: { size, glass }, shell, skin, cabin, under } = looksAt(body);
    const [x, z] = [size.length / 2, size.width / 2];
    const ground = new Rays([{ position: Float32Array.of(-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z), index: Uint32Array.of(0, 1, 2, 0, 2, 3) }]);
    const windows = new Rays([only(glass, new Set())]);
    let looks = 0;
    // From all around and from as high as the camera goes.
    for (const rise of [0.1, 0.35, 0.6, 0.85, 1.08]) {
      for (let turn = 0; turn < 2 * Math.PI; turn += Math.PI / 9) {
        const { right, up, back } = axes({ turn, rise });
        const [dx, dy, dz] = [-back[0], -back[1], -back[2]];
        for (let across = -x; across < x; across += 0.04) {
          for (let high = -1; high < 1; high += 0.04) {
            const eye = [0, 1, 2].map((axis) => (axis === 1 ? size.height / 2 : 0) + across * right[axis]! + high * up[axis]! + 5 * back[axis]!) as [number, number, number];
            const pane = windows.distance(...eye, dx, dy, dz, 10);
            if (pane === 10 || nearest([shell, skin, cabin], ...eye, dx, dy, dz, pane) < pane) continue;
            looks++;
            const behind = [eye[0] + (pane + 0.01) * dx, eye[1] + (pane + 0.01) * dy, eye[2] + (pane + 0.01) * dz] as const;
            // Either something in the car ends the look, or it leaves through another window.
            const end = nearest([shell, skin, cabin, windows], ...behind, dx, dy, dz, 10);
            const found = nearest([under, ground], ...behind, dx, dy, dz, end);
            assert.equal(found, end, `turned ${turn.toFixed(1)}, ${rise} up: something at ${[dx, dy, dz].map((way, axis) => (behind[axis]! + found * way).toFixed(2)).join(' ')}`);
          }
        }
      }
    }
    assert.ok(looks > 5000, `only ${looks} looks through a window`);
  });

  test(`${body}: nothing stands in front of the taillights`, () => {
    const { shape: { size, shell }, shell: panels } = looksAt(body);
    const own = sorted(shell);
    const lamp = PARTS.indexOf('taillights');
    const lights = new Rays([{ position: own.position, index: own.index.subarray(own.first[lamp], own.first[lamp + 1]) }]);
    const lamps = copiesOf('taillights', [own]);
    assert.equal(lamps.length, 2);
    for (const { min, max } of lamps) {
      let seen = 0;
      for (let i = 0; i < 100; i++) {
        const [y, z] = [min[1] + (((i % 10) + 0.5) / 10) * (max[1] - min[1]), min[2] + ((Math.floor(i / 10) + 0.5) / 10) * (max[2] - min[2])];
        const light = lights.distance(-size.length, y, z, 1, 0, 0, size.length);
        if (light === size.length) continue;
        seen++;
        assert.equal(panels.distance(-size.length, y, z, 1, 0, 0, light), light, `something covers it at ${y.toFixed(2)} ${z.toFixed(2)}`);
      }
      assert.ok(seen > 70, `only ${seen} % of its box is light`);
    }
  });

  test(`${body}: no red light shows in the cabin`, () => {
    const { shape: { shell: { position, finish } }, shell, skin } = looksAt(body);
    let count = 0;
    for (let vertex = 0; vertex < finish.length; vertex++) {
      if (finish[vertex] !== FINISH.taillight) continue;
      count++;
      const [x, y, z] = position.subarray(3 * vertex, 3 * vertex + 3) as unknown as Vec3;
      for (const across of [-0.5, 0, 0.5]) {
        const long = Math.hypot(0.8, 0.2, z - across);
        const way: Vec3 = [-0.8 / long, -0.2 / long, (z - across) / long];
        const before = long - 0.001;
        assert.ok(nearest([shell, skin], x + 0.8, y + 0.2, across, ...way, before) < before, `one sees it at ${[x, y, z].map((value) => value.toFixed(2)).join(' ')}`);
      }
    }
    assert.ok(count > 100);
  });

  test(`${body}: no pane is folded, which would show as bright dashes on it`, () => {
    const { position, normal, index } = looksAt(body).shape.glass;
    const at = (values: Float32Array, vertex: number) => new Vector3().fromArray(values, 3 * vertex);
    let folded = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
      const piece = new Triangle(at(position, a), at(position, b), at(position, c));
      const outside = at(normal, a).add(at(normal, b)).add(at(normal, c)).normalize();
      folded += Math.max(0, -piece.getNormal(new Vector3()).dot(outside) * piece.getArea());
    }
    assert.ok(folded < 0.0001, `${(folded * 10000).toFixed(1)} cm² of it lie on top of the rest`);
  });

  for (const engine of ENGINES[body]) {
    test(`${body} with ${engine}: everything that can light up is there, and where it belongs`, () => {
      const { size, wheels, list, shell, sheets } = standingCar(body);
      const { header, meshes } = read(`inside-${body}-${engine}`);
      whole(`${body} ${engine}`, meshes.parts!);
      const under = sorted(meshes.parts!);

      // Each part is in one of the two files, and on its list once.
      const names = (parts: readonly Part[]) => [...parts].sort();
      assert.deepEqual(names(list), names(partsIn(sheets)));
      assert.deepEqual(names(header.list), names(partsIn([under])));
      assert.deepEqual(names([...list, ...header.list]), names([...partsOf({ body, engine })]));
      // An electric car is drawn from the same files.
      const electric = partsOf({ body, engine, electric: true });
      assert.deepEqual(names([...list, ...partsIn([sorted(only(meshes.parts!, electric))])]), names([...electric]));

      const found = new Map([...partsOf({ body, engine })].map((part) => [part, copiesOf(part, [...sheets, under])]));
      for (const [part, copies] of found) {
        assert.equal(copies.length, part === 'tires' ? 4 : /^(brakes-|suspension-|headlights|taillights)/.test(part) ? 2 : 1, part);
        for (const { min, max, at } of copies) {
          // The round lens of a pickup's taillight stands out by a few millimetres.
          const long = size.length / 2 + 0.005;
          const inside = [0, 1, 2].every((axis) => {
            const [low, high] = [[-long, long], [-0.002, size.height], [-size.width / 2, size.width / 2]][axis] as [number, number];
            return min[axis]! > low && max[axis]! < high;
          });
          assert.ok(inside, `${part} is outside of the car`);
          // On a closed car the light of a part is on the hood, so it matters which ones have it over them.
          const way = toHood(shell, at, size.height);
          if (/^(engine|battery|intake-pipe|radiator|coil-\d|oil-.+|belt|brake-fluid|washer-tank|cabin-filter|ac-compressor)$/.test(part)) assert.ok(way > 0.02 && way < 0.85, `the hood is ${way} m over ${part}`);
          if (/^(diagnostic-plug|fuse-box|fuel-pump|fuel-tank|silencer|suspension-rear|taillights)$/.test(part)) assert.equal(way, 0, `there is no hood over ${part}`);
        }
      }

      const box = (part: Part) => found.get(part)![0]!;
      const axle = Math.max(...wheels.map(({ at }) => at[0]));
      for (const { min } of found.get('headlights')!) assert.ok(min[0] > axle);
      for (const { min, max } of found.get('taillights')!) {
        assert.ok(max[0] < Math.min(...wheels.map(({ at }) => at[0])));
        assert.ok(min[2] > 0.2 || max[2] < -0.2, 'the taillights would draw a red line across the glass car');
      }
      // What is on the passenger's side of the car has a z above 0.
      assert.ok(box('brake-fluid').max[2] < 0 && box('brake-fluid').max[0] < axle, 'the brake fluid isn’t before the driver');
      assert.ok(box('cabin-filter').min[2] > 0 && box('cabin-filter').max[0] < axle, 'the cabin filter isn’t behind the glove box');
      // A van goes on far above its windshield's foot.
      const foot = (body === 'van' ? 0.54 : 0.6) * size.height;
      const wipers = box('wipers');
      assert.ok(wipers.min[0] > 0 && wipers.min[1] > foot && wipers.max[1] < 0.75 * size.height && wipers.min[2] < -0.4 && wipers.max[2] > 0.4, 'the wipers aren’t at the windshield');
      const steering = box('steering');
      assert.ok(steering.min[2] < -0.6 && steering.max[2] > 0.6 && steering.max[1] > foot, 'the steering doesn’t reach from the wheels to the driver');
      // What belongs to the engine is on it.
      const block = box('engine');
      for (const part of ['oil-cap', 'oil-filter', 'belt', 'ac-compressor'] as const) {
        const own = found.get(part)?.[0];
        const off = own ? Math.max(...own.min.map((low, axis) => Math.max(low - block.max[axis]!, block.min[axis]! - own.max[axis]!))) : 0;
        assert.ok(off < 0.03, `${part} is ${off} m away from the engine`);
      }
      assert.ok(box('oil-cap').max[1] > middle(block, 1));
    });
  }
}

test('a mesh comes out of a file as it went in', () => {
  const corners = [[-1.2, 0.3, 0.02], [2.25, 0.301, 0.5], [0, 1.7, 0.9], [0.0005, 1.6, 0.8], [2.2, 0.4, 0.1]];
  const facing = [[0, 1, 0], [0, 0, -1], [-0.6, 0, 0.8], [0.6, -0.48, -0.64], [1, 0, 0]];
  const mesh: Mesh = {
    position: Float32Array.from(corners.flat()),
    normal: Float32Array.from(facing.flat()),
    finish: Uint8Array.of(16, 17, 0, 25, 3),
    shade: Uint8Array.of(0, 255, 128, 7, 90),
    part: Uint8Array.of(0, 1, 255, 1, 2),
    index: Uint32Array.of(0, 1, 2, 2, 1, 3, 0, 3, 4),
  };
  const near = (one: Float32Array, two: Float32Array, off: number) => one.forEach((value, i) => assert.ok(Math.abs(value - two[i]!) <= off, `${value} became ${two[i]}`));
  // The last name is one that this app doesn't know.
  const list = ['tires', 'battery', 'tow-hook'];
  const { header, meshes, rest } = unzip(pack({ one: { ...mesh, bits: 12 }, half: { ...mesh, part: null, half: true } }, { note: 'kept', list }, Uint8Array.of(1, 2, 3)));
  assert.equal(header.note, 'kept');
  assert.deepEqual([...rest], [1, 2, 3]);
  const one = meshes.one!;
  near(mesh.position, one.position, 0.0003);
  near(mesh.normal, one.normal, 0.002);
  assert.deepEqual([one.finish, one.shade, one.index], [mesh.finish, mesh.shade, mesh.index]);
  assert.deepEqual([...one.part!], [PARTS.indexOf('tires'), PARTS.indexOf('battery'), NONE, PARTS.indexOf('battery'), NONE]);

  const both = meshes.half!;
  const count = corners.length;
  assert.equal(both.finish.length, 2 * count);
  for (let i = 0; i < count; i++) {
    assert.equal(both.position[3 * (count + i) + 2], -both.position[3 * i + 2]!);
    assert.equal(both.normal[3 * (count + i) + 2], -both.normal[3 * i + 2]!);
  }
  // The other half goes round the other way, so its outside stays outside.
  assert.deepEqual([...both.index.slice(9, 12)], [count, count + 2, count + 1]);
});
