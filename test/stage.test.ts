import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeNames, placeSigns, roomForWords, type Named, type Placed, type Rect, type Sign } from '../src/web/stage/labels.ts';
import { PARTS, type Part } from '../src/core/parts.ts';
import { copiesOf, NONE, only, sorted, standing, type Mesh, type Vec3 } from '../src/web/stage/model.ts';
import { Glide, LEVELS, Pace, Sweep } from '../src/web/stage/motion.ts';
import { axes, beside, bounds, corners, frame, freeArea, hitBox, middleOf, ontoHood, project, rayAt, shortWay, toOutside, wayOut, worthOf, worthOfLight, type Free } from '../src/web/stage/view.ts';

const CAR = corners([-2.35, 0, -0.95], [2.35, 1.72, 0.95]);
const AIR = { side: 0.05, top: 0.1, bottom: 0.05 };
const SCREENS: Free[] = [
  freeArea(1440, 900, { left: 416, right: 0, top: 48, bottom: 0 }, AIR),
  freeArea(1000, 700, { left: 416, right: 0, top: 48, bottom: 0 }, AIR),
  freeArea(390, 420, { left: 0, right: 0, top: 48, bottom: 0 }, AIR),
];
const degrees = (value: number) => (value * Math.PI) / 180;
const close = (a: number, b: number, off = 1e-6) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);

test('the camera stands as close as the free area allows, from every side', () => {
  for (const free of SCREENS) {
    for (let turn = -180; turn <= 180; turn += 15) {
      for (const rise of [2, 8, 30, 60]) {
        const angle = { turn: degrees(turn), rise: degrees(rise) };
        const eye = frame(CAR, angle, free);
        const seen = CAR.map((point) => project(point, angle, eye, free));
        const [left, right] = [Math.min(...seen.map(([x]) => x)), Math.max(...seen.map(([x]) => x))];
        const [top, bottom] = [Math.min(...seen.map(([, y]) => y)), Math.max(...seen.map(([, y]) => y))];
        assert.ok(left > free.left - 0.01 && right < free.left + free.width + 0.01, `too wide from ${turn}`);
        assert.ok(top > free.top - 0.01 && bottom < free.top + free.height + 0.01, `too high from ${turn}`);
        // It fills the area in one direction and stands in the middle of it.
        assert.ok(Math.abs(right - left - free.width) < 0.01 || Math.abs(bottom - top - free.height) < 0.01, `too small from ${turn}`);
      }
    }
  }
});

test('from the driver’s side the nose points to the left', () => {
  const free = SCREENS[0]!;
  const angle = { turn: degrees(-36), rise: degrees(7) };
  const eye = frame(CAR, angle, free);
  const [nose] = project([2.3, 0.6, 0], angle, eye, free);
  const [tail] = project([-2.3, 0.6, 0], angle, eye, free);
  assert.ok(nose < tail);
});

test('a ray goes through the point under the pointer', () => {
  const free = SCREENS[1]!;
  const angle = { turn: degrees(50), rise: degrees(20) };
  const eye = frame(CAR, angle, free);
  const point: Vec3 = [1.2, 0.8, -0.4];
  const [x, y, far] = project(point, angle, eye, free);
  const { from, to } = rayAt(x, y, angle, eye, free);
  const way = Math.hypot(point[0] - from[0], point[1] - from[1], point[2] - from[2]);
  assert.ok(way >= far);
  point.forEach((value, axis) => close(from[axis]! + to[axis]! * way, value));
  assert.ok(hitBox({ from, to }, [1.1, 0.7, -0.5], [1.3, 0.9, -0.3]) < way);
  assert.equal(hitBox({ from, to }, [-1.1, 0.7, 0.5], [-0.9, 0.9, 0.7]), Infinity);
  assert.equal(hitBox({ from: [0, 1, 0], to: [1, 0, 0] }, [2, 0, -1], [3, 2, 1]), 2);
  assert.equal(hitBox({ from: [0, 5, 0], to: [1, 0, 0] }, [2, 0, -1], [3, 2, 1]), Infinity);
});

test('a turn takes the short way round', () => {
  close(shortWay(degrees(170), degrees(-170)), degrees(-190));
  close(shortWay(degrees(-36), degrees(700)), degrees(684));
  close(shortWay(1, 1), 1);
});

const overlap = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** What must hold for labels wherever the parts are. */
function check(signs: Sign[], placed: Placed[], free: Rect) {
  const rects = signs.map(({ id, width, height }) => {
    const { left, top } = placed.find((one) => one.id === id)!;
    return { left, top, right: left + width, bottom: top + height };
  });
  rects.forEach((rect, i) => {
    const { id, part } = signs[i]!;
    const { post } = placed.find((one) => one.id === id)!;
    assert.ok(post >= rect.left && post <= rect.right, `${id} lost its post`);
    assert.ok(rect.left >= free.left - 0.01 && rect.right <= free.right + 0.01, `${id} sticks out at the side`);
    assert.ok(rect.top >= free.top - 0.01 && rect.bottom <= free.bottom + 0.01, `${id} sticks out above or below`);
    assert.ok(!overlap(rect, part), `${id} covers its part`);
    rects.forEach((other, k) => {
      if (k <= i) return;
      assert.ok(!overlap(rect, other), `${id} covers ${signs[k]!.id}`);
    });
    // Posts run from the sign down to the part.
    rects.forEach((other, k) => {
      if (k === i || other.top < rect.bottom) return;
      assert.ok(post <= other.left || post >= other.right || other.top > signs[i]!.y, `the post of ${id} runs through ${signs[k]!.id}`);
    });
  });
}

const sign = (id: string, x: number, y: number, width = 150): Sign => ({ id, x, y, width, height: 32, post: 16, part: { left: x - 14, right: x + 14, top: y - 10, bottom: y + 10 } });

test('labels stand apart, in the free area and beside their parts', () => {
  const free = { left: 440, top: 60, right: 1420, bottom: 880 };
  const roof = (left: number) => (left < 800 ? 380 : 230);
  const signs = [sign('coil', 720, 470), sign('sensor', 735, 520), sign('converter', 860, 640), sign('battery', 690, 480), sign('tank', 1180, 610), sign('pipe', 1370, 640)];
  check(signs, placeSigns(signs, free, { roof, longest: 340 }), free);
});

test('labels fit on a phone, too', () => {
  const free = { left: 8, top: 56, right: 382, bottom: 412 };
  const signs = [sign('coil', 90, 250), sign('sensor', 100, 262), sign('converter', 170, 290), sign('pipe', 350, 290)];
  check(signs, placeSigns(signs, free, { roof: () => 180, longest: 150 }), free);
});

test('many labels keep the rules', () => {
  const free = { left: 440, top: 60, right: 1420, bottom: 880 };
  const signs = Array.from({ length: 9 }, (_, i) => sign(String(i), 520 + i * 95, 560 + ((i * 37) % 90), 120));
  check(signs, placeSigns(signs, free, { roof: () => 420, longest: 340 }), free);
});

test('close to a part its label stands right over it', () => {
  const free = { left: 440, top: 60, right: 1420, bottom: 880 };
  const near = sign('sensor', 900, 480);
  // The roof is far out of the picture.
  const [placed] = placeSigns([near], free, { roof: () => -900, longest: 70 });
  check([near], [placed!], free);
  assert.ok(near.y - placed!.top < 120);
});

test('a label doesn’t change sides for a few pixels', () => {
  const free = { left: 440, top: 60, right: 1420, bottom: 880 };
  const at = (x: number, flips?: Map<string, boolean>) => placeSigns([sign('pipe', x, 600)], free, { roof: () => 300, longest: 340, flips })[0]!.flipped;
  assert.equal(at(1200), false);
  assert.equal(at(1410), true);
  // On its way back it stays flipped although the other side would do.
  assert.equal(at(1280, new Map([['pipe', true]])), true);
  assert.equal(at(1290, new Map([['pipe', false]])), false);
});

test('labels show only their signs where many words don’t fit', () => {
  const phone = { left: 10, top: 56, right: 380, bottom: 380 };
  const desk = { left: 458, top: 56, right: 1430, bottom: 780 };
  const labels = (count: number) => Array.from({ length: count }, () => ({ width: 160, height: 32 }));
  assert.equal(roomForWords(labels(3), phone), true);
  assert.equal(roomForWords(labels(5), phone), false);
  assert.equal(roomForWords(labels(6), desk), true);
  assert.equal(roomForWords(labels(15), desk), false);
});

/** Cars in a row, the first one closest, like the camera sees them. */
const garage = (count: number, first: number, step: number, plate = 90, flagged = [0]): Named[] =>
  Array.from({ length: count }, (_, i) => {
    const x = first + i * step;
    return { id: String(i), plate: { width: plate, height: 30 }, flag: flagged.includes(i) ? { width: 28, height: 28 } : null, x, y: 300 + i * 2, car: { left: x - step * 0.6, right: x + step * 0.6, top: 312 + i * 2, bottom: 360 } };
  });

test('names stand over their own cars, in one line or on two levels', () => {
  const desk = { left: 458, top: 56, right: 1430, bottom: 780 };
  const line = placeNames(garage(5, 560, 170), desk)!;
  line.forEach(({ x, y }, i) => assert.deepEqual([x, y], [560 + i * 170, 300 + i * 2]));

  const phone = { left: 10, top: 56, right: 380, bottom: 380 };
  const levels = placeNames(garage(4, 60, 85), phone)!;
  assert.deepEqual(levels.map(({ y }, i) => 300 + i * 2 - y), [0, 38, 0, 38]);
  assert.deepEqual(levels.map(({ x }) => x), [60, 145, 230, 315]);
});

test('names that would stand over other cars are left out', () => {
  const phone = { left: 10, top: 56, right: 380, bottom: 380 };
  assert.equal(placeNames(garage(6, 40, 60), phone), null);
  // A long name over a small car.
  assert.equal(placeNames(garage(3, 60, 120, 230), phone), null);
  // No room for the amber signs over the plates.
  assert.equal(placeNames(garage(3, 60, 120), { ...phone, top: 260 }), null);
  assert.deepEqual(placeNames([], phone), []);
});

test('a part is looked at from the side of the car it is closest to', () => {
  const side = (x: number, z: number) => Math.round((wayOut([x, 0.6, z], 4.7, 1.9) * 180) / Math.PI);
  assert.ok(Math.abs(side(2.1, 0)) < 5, 'the radiator from the front');
  assert.ok(Math.abs(Math.abs(side(-2.1, 0)) - 180) < 5, 'the silencer from the back');
  assert.ok(Math.abs(side(0.75, -0.45) + 90) < 20, 'the socket from the driver’s door');
  assert.ok(Math.abs(side(-1.4, 0.9) - 90) < 20, 'the fuel cap from the passenger’s side');
});

test('what shines through the paint is looked at from its side of the car, and on the hood from above', () => {
  const [length, width] = [4.7, 1.9];
  for (const x of [0.8, 1.4, 2]) {
    for (const z of [-0.7, -0.3, 0, 0.3, 0.7]) {
      const angle = beside([x, 1, z], length, width, true);
      const eye = frame(corners([x - 0.4, 0.8, z - 0.4], [x + 0.4, 1.2, z + 0.4]), angle, SCREENS[0]!);
      const { back } = axes(angle);
      // From the camera to the part nothing comes near the roof, which begins behind the windshield.
      assert.ok(eye.at[0] + back[0] * eye.far > x + 0.5, `behind the hood at ${x}, ${z}`);
      assert.ok(eye.at[1] + back[1] * eye.far > 1.5, `too low at ${x}, ${z}`);
    }
    assert.ok(beside([x, 1, -0.6], length, width, true).turn < beside([x, 1, 0.6], length, width, true).turn);
  }
  // In the middle it is the driver's side, like the whole car.
  assert.ok(beside([1.5, 1, 0], length, width, true).turn < 0);
  // Behind a wheel one looks at that wheel.
  for (const x of [1.4, -1.4]) for (const z of [0.45, -0.45]) assert.equal(Math.sign(Math.sin(beside([x, 0.4, z], length, width, false).turn)), Math.sign(z));
});

test('light that comes through the paint is looked at from where it is large and close to its part', () => {
  const [length, width] = [4.7, 1.9];
  const at = { shafts: [1.4, 0.4, 0], silencer: [-2, 0.3, 0], filter: [0.9, 1, 0.4] } satisfies Record<string, Vec3>;
  close(toOutside(at.shafts, 0, length, width), 0.95);
  close(toOutside(at.shafts, Math.PI, length, width), 3.75);
  close(toOutside(at.filter, Math.PI / 2, length, width), 0.55);
  const worth = (place: Vec3, turn: number, area: number, rise = 0.2) => worthOfLight({ turn: degrees(turn), rise }, area, toOutside(place, degrees(turn), length, width));
  assert.ok(worth(at.shafts, -15, 0.12) > worth(at.shafts, -75, 0.03), 'the drive shafts from the front, not from their end');
  assert.ok(worth(at.silencer, 165, 0.1) > worth(at.silencer, -15, 0.1), 'the silencer from the back, not through the whole car');
  assert.ok(worth(at.shafts, -15, 0.12) > worth(at.shafts, -15, 0.12, 0.58), 'not from so high that the light of low parts comes out at the windows');
  assert.ok(worth(at.filter, 15, 0.06, 0.58) > worth(at.filter, 15, 0.03), 'but from above what lies flat');
});

test('light lies flat on the hood, and what has no hood above it stays in its place', () => {
  const tire = { min: [1.05, 0, 0.66], max: [1.71, 0.66, 0.87], at: [1.4, 0.6, 0.87] } satisfies Record<string, Vec3>;
  // Or the camera would show only the top of it.
  assert.deepEqual(ontoHood(0, 1, tire), { scale: 1, shift: 0 });
  const airbox = { min: [1, 0.6, 0], max: [1.4, 0.9, 0.4], at: [1.2, 0.85, 0.2] } satisfies Record<string, Vec3>;
  assert.deepEqual(ontoHood(0.2, 0, airbox), { scale: 1, shift: 0 });
  const { scale, shift } = ontoHood(0.2, 1, airbox);
  close(airbox.at[1] * scale + shift, 1.05);
  close((airbox.max[1] - airbox.min[1]) * scale, 0.1);
  const cap = { min: [1, 0.8, 0], max: [1.05, 0.85, 0.05], at: [1.02, 0.85, 0.02] } satisfies Record<string, Vec3>;
  assert.equal(ontoHood(0.2, 1, cap).scale, 1);
});

test('a box goes around others', () => {
  const box = bounds([{ min: [0, 1, 2], max: [1, 2, 3] }, { min: [-1, 1.5, 2.5], max: [0.5, 4, 2.6] }]);
  assert.deepEqual(box, { min: [-1, 1, 2], max: [1, 4, 3] });
  assert.deepEqual(middleOf(box), [0, 2.5, 2.5]);
});

test('a view through the engine is worth less than an open one', () => {
  const from = (turn: number, seen: number, alone: number) => worthOf({ turn: degrees(turn), rise: 0.2 }, seen, alone, degrees(-90));
  assert.ok(from(-75, 300, 320) > from(-15, 300, 900));
  assert.ok(from(-105, 200, 210) > from(75, 260, 270));
  assert.equal(from(-75, 0, 320), 0);
});

test('a glide ends at its goal and doesn’t overshoot', () => {
  const glide = new Glide(0);
  glide.goal = 10;
  let highest = 0;
  let frames = 0;
  while (glide.step(1 / 60, 1)) {
    highest = Math.max(highest, glide.value);
    assert.ok(++frames < 200);
  }
  assert.equal(glide.value, 10);
  assert.ok(highest <= 10);
  glide.goal = -3;
  assert.equal(glide.step(1 / 60, 0), false);
  assert.equal(glide.value, -3);
});

test('a sweep takes its time in both directions', () => {
  const sweep = new Sweep();
  sweep.goal = 1;
  let frames = 0;
  while (sweep.step(1 / 60, 0.9)) frames++;
  assert.ok(frames >= 54 && frames <= 55, String(frames));
  assert.equal(sweep.value, 1);
  sweep.goal = 0;
  sweep.step(0.3, 0.9);
  sweep.goal = 1;
  sweep.step(0.3, 0.9);
  assert.equal(sweep.value, 1);
  sweep.goal = 0;
  assert.equal(sweep.step(0.01, 0), true);
  assert.equal(sweep.value, 0);
});

/** One triangle for every entry: what it belongs to and where it is, 0.2 m wide and 0.1 m high. */
const triangles = (...each: [part: Part | null, at: Vec3, across?: number][]): Mesh => ({
  position: Float32Array.from(each.flatMap(([, [x, y, z], across = 0]) => [x - 0.1, y, z, x + 0.1, y, z, x, y + 0.1, z + across])),
  normal: new Float32Array(9 * each.length),
  finish: new Uint8Array(3 * each.length),
  shade: new Uint8Array(3 * each.length).fill(255),
  part: Uint8Array.from(each.flatMap(([part]) => Array<number>(3).fill(part ? PARTS.indexOf(part) : NONE))),
  index: Uint32Array.from({ length: 3 * each.length }, (_, i) => i),
});
const at = ({ min, max }: { min: Vec3; max: Vec3 }) => min.map((low, axis) => Math.round(50 * (low + max[axis]!)) / 100);

test('the triangles of a part lie side by side, and those of none come last', () => {
  const mesh = sorted(triangles(['tires', [1, 0, 1]], [null, [0, 0, 0]], ['engine', [1, 1, 0]], ['tires', [-1, 0, 1]]));
  const [engine, tires] = [PARTS.indexOf('engine'), PARTS.indexOf('tires')];
  assert.deepEqual([...mesh.index], [6, 7, 8, 0, 1, 2, 9, 10, 11, 3, 4, 5]);
  assert.deepEqual([mesh.first[engine], mesh.first[engine + 1]], [0, 3]);
  assert.deepEqual([mesh.first[tires], mesh.first[tires + 1]], [3, 9]);
  assert.deepEqual([mesh.first[NONE], mesh.first[NONE + 1]], [9, 12]);
  assert.deepEqual([...sorted({ ...mesh, part: null }).index], [...mesh.index]);
});

test('what a car doesn’t have is left out, and what is no part stays', () => {
  const mesh = triangles(['engine', [1, 1, 0]], [null, [0, 0, 0]], ['tires', [1, 0, 1]], ['engine', [1, 2, 0]]);
  assert.deepEqual([...only(mesh, new Set<Part>(['tires', 'battery'])).index], [3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...only({ ...mesh, part: null }, new Set()).index], [...mesh.index]);
});

test('there is one of most parts, and one of a pair on each side', () => {
  const wheels = [[1, -1], [1, 1], [-1, -1], [-1, 1]].map(([x, z]) => ({ at: [x!, 0.3, z!] as Vec3, radius: 0.3, front: x! > 0, mirrored: z! < 0 }));
  const meshes = [standing(triangles(['tires', [0, 0, 0]]), wheels), triangles(['headlights', [2, 0, 0.5]], ['headlights', [2, 0, -0.5], 0.8], ['oil-cap', [1, 1, 0.2]], ['oil-cap', [1, 2, -0.4]])].map(sorted);
  assert.deepEqual(copiesOf('tires', meshes).map(at).sort(), [[-1, 0.35, -1], [-1, 0.35, 1], [1, 0.35, -1], [1, 0.35, 1]].sort());
  // Two pieces of one thing, whatever side they are on.
  assert.deepEqual(copiesOf('oil-cap', meshes).map(at), [[1, 1.55, -0.1]]);
  assert.deepEqual(copiesOf('battery', meshes), []);
  // A lamp that reaches over to the other side ends in the middle of the car.
  const [, left] = copiesOf('headlights', meshes);
  assert.deepEqual([left!.min[2], left!.max[2]].map((z) => Math.round(10 * z) / 10), [-0.5, 0]);
  // A label needs a place on its surface.
  assert.ok(meshes[1]!.position.some((x, i, all) => i % 3 === 0 && x === left!.at[0] && all[i + 2] === left!.at[2]));
});

const run = (pace: Pace, ms: (level: number) => number, frames = 400) => {
  for (let i = 0; i < frames; i++) pace.add(ms(pace.level));
  return pace.level;
};

test('slow graphics get a simpler picture', () => {
  assert.equal(run(new Pace(), () => 16.7), 0);
  assert.equal(run(new Pace(), (level) => [60, 30, 16.7, 16.7][level]!), 2);
  assert.equal(run(new Pace(), (level) => [200, 120, 60, 35][level]!), LEVELS.length - 1);
});

test('a slow screen doesn’t cost quality', () => {
  // 30 pictures a second whatever is drawn, like a laptop that saves power.
  assert.equal(run(new Pace(), () => 33.3), 0);
  // A window in the background isn’t slow graphics.
  assert.equal(run(new Pace(), () => 1000), 0);
});
