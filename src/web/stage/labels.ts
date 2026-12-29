/**
 * Where the labels stand. Each is a sign on a post: the post is planted on its
 * part and goes straight up, the words stand beside its top. Signs are stacked
 * like stairs, so no post runs through another sign. Posts that would stand too
 * close move apart and lean over at the bottom.
 */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Sign {
  id: string;
  width: number;
  height: number;
  /** The foot of the post on the screen. */
  x: number;
  y: number;
  /** What the sign must not cover: its part on the screen. */
  part: Rect;
  /** How far the post stands from the edge of the sign. Half the width puts it in the middle. */
  post: number;
}

export interface Placed {
  id: string;
  left: number;
  top: number;
  /** Where its post stands. */
  post: number;
  /** The words stand left of the post instead of right. */
  flipped: boolean;
}

/** What the signs stand around. */
export interface Scene {
  /** The upper edge of the car between two places. */
  roof(left: number, right: number): number;
  /** The most a post may stick out over its part. */
  longest: number;
  /** How the signs stood before. */
  flips?: ReadonlyMap<string, boolean>;
}

const GAP = 6;

const meets = (a: Rect, b: Rect) => a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP;

/** Whether there is room for the words of all labels, or only for their signs. Beside the picture stands a list with the words. */
export function roomForWords(signs: readonly { width: number; height: number }[], free: Rect): boolean {
  const taken = signs.reduce((sum, { width, height }) => sum + (width + GAP) * (height + GAP), 0);
  return signs.length <= 3 || taken < 0.1 * (free.right - free.left) * (free.bottom - free.top);
}

export function placeSigns(signs: readonly Sign[], free: Rect, scene: Scene): Placed[] {
  // Few signs: try every way. Many: turn only those that don't fit.
  const ways = signs.length <= 6 ? 2 ** signs.length : 1;
  const posts = apart(signs, free);
  let best: { cost: number; placed: Placed[] } | null = null;
  for (let way = 0; way < ways; way++) {
    const flipped = signs.map(({ width, post }, i) => (ways > 1 ? Boolean(way & (1 << i)) : posts[i]! - post + width > free.right));
    const tried = stand(signs, posts, flipped, free, scene);
    if (!best || tried.cost < best.cost) best = tried;
  }
  return best?.placed ?? [];
}

/** Moves posts that are closer than half a diamond apart, evenly to both sides. */
function apart(signs: readonly Sign[], free: Rect): number[] {
  const posts = signs.map(({ x, post }) => Math.max(free.left + post, Math.min(free.right - post, x)));
  const order = [...signs.keys()].sort((a, b) => posts[a]! - posts[b]!);
  for (let round = 0; round < 12; round++) {
    for (let n = 1; n < order.length; n++) {
      const [a, b] = [order[n - 1]!, order[n]!];
      const missing = Math.max(signs[a]!.post, signs[b]!.post) + 8 - (posts[b]! - posts[a]!);
      if (missing <= 0) continue;
      const room = [posts[a]! - free.left - signs[a]!.post, free.right - signs[b]!.post - posts[b]!] as const;
      const left = Math.min(room[0], Math.max(missing / 2, missing - room[1]));
      posts[a]! -= left;
      posts[b]! += missing - left;
    }
  }
  return posts;
}

function stand(signs: readonly Sign[], posts: number[], flipped: boolean[], free: Rect, { roof, longest, flips }: Scene): { cost: number; placed: Placed[] } {
  let cost = 0;
  const lefts = signs.map(({ id, width, post }, i) => {
    const wanted = flipped[i] ? posts[i]! + post - width : posts[i]! - post;
    const left = Math.max(free.left, Math.min(free.right - width, wanted));
    // A post at the side of its sign or even outside looks torn off.
    cost += Math.abs(left - wanted) * 4;
    if (flipped[i]) cost += 8;
    if (flips?.has(id) && flips.get(id) !== flipped[i]) cost += 60;
    return left;
  });

  /** Over the car if the post doesn't get too long, else just over the part. */
  const bottoms = signs.map(({ width, height, part, y }, i) => {
    const over = Math.min(roof(lefts[i]! - GAP, lefts[i]! + width + GAP) - 14, part.top - 18);
    const bottom = Math.max(over, Math.min(y, part.top) - longest);
    return Math.max(free.top + height, Math.min(free.bottom, bottom));
  });

  const meet = (i: number, k: number) => lefts[i]! < lefts[k]! + signs[k]!.width + GAP && lefts[k]! < lefts[i]! + signs[i]!.width + GAP;
  /** The post of `k` comes up where `i` stands, so `i` has to be over it. */
  const over = (i: number, k: number) => posts[k]! > lefts[i]! - 4 && posts[k]! < lefts[i]! + signs[i]!.width + 4;

  // From the lowest to the highest. Only a sign that has to be over none of the others can be next.
  const order: number[] = [];
  const waiting = new Set(signs.keys());
  while (waiting.size > 0) {
    const list = [...waiting];
    const ready = list.filter((i) => !list.some((k) => k !== i && over(i, k)));
    if (ready.length === 0) cost += 400;
    const next = (ready.length > 0 ? ready : list).reduce((low, i) => (bottoms[i]! > bottoms[low]! ? i : low));
    for (const k of order) if (meet(next, k)) bottoms[next] = Math.min(bottoms[next]!, bottoms[k]! - signs[k]!.height - GAP);
    order.push(next);
    waiting.delete(next);
  }
  // Back down from the upper edge, if there wasn't enough room.
  for (const [place, i] of order.toReversed().entries()) {
    bottoms[i] = Math.max(bottoms[i]!, free.top + signs[i]!.height);
    for (const k of order.toReversed().slice(0, place)) if (meet(i, k)) bottoms[i] = Math.max(bottoms[i]!, bottoms[k]! + signs[i]!.height + GAP);
  }

  const placed = signs.map(({ id, width, height, y, part }, i) => {
    const left = lefts[i]!;
    const top = bottoms[i]! - height;
    if (bottoms[i]! > free.bottom) cost += 5000;
    const covers = left < part.right && left + width > part.left && top < part.bottom && bottoms[i]! > part.top;
    if (covers) cost += 900;
    cost += Math.abs(y - bottoms[i]!) * 0.5;
    return { id, left, top, post: posts[i]!, flipped: flipped[i]! };
  });
  return { cost, placed };
}

/** One of several cars side by side, with its name on a plate. */
export interface Named {
  id: string;
  plate: { width: number; height: number };
  /** The amber sign over the plate of a car that needs a look. */
  flag: { width: number; height: number } | null;
  /** Right over the middle of the car. */
  x: number;
  y: number;
  car: Rect;
}

/**
 * Where the plates stand, by their middle at the lower edge: in one line, or on
 * two levels. `null` if one of them couldn't stand over its own car and no
 * other. Then nobody could tell which name belongs to which car.
 */
export function placeNames(cars: readonly Named[], free: Rect): { x: number; y: number }[] | null {
  const order = [...cars.keys()].sort((a, b) => cars[a]!.x - cars[b]!.x);
  // The line of cars runs up or down on the screen, so the upper level needs a bit more than the height of a plate.
  const slope = Math.max(0, ...order.slice(1).map((i, n) => Math.abs(cars[i]!.y - cars[order[n]!]!.y)));
  const level = Math.max(0, ...cars.map(({ plate }) => plate.height)) + GAP + slope;
  // All in one line, every other one higher, or the others.
  for (const lifted of [() => 0, (n: number) => n % 2, (n: number) => 1 - (n % 2)]) {
    const places = cars.map(({ x, y, plate }, i) => ({ x: Math.max(free.left + plate.width / 2, Math.min(free.right - plate.width / 2, x)), y: y - lifted(order.indexOf(i)) * level }));
    if (clear(cars, places, free)) return places;
  }
  return null;
}

function clear(cars: readonly Named[], places: readonly { x: number; y: number }[], free: Rect): boolean {
  const rects = cars.map(({ plate, flag }, i): Rect[] => {
    const { x, y } = places[i]!;
    const top = y - plate.height;
    const own = { left: x - plate.width / 2, right: x + plate.width / 2, top, bottom: y };
    return flag ? [own, { left: x - flag.width / 2, right: x + flag.width / 2, top: top - GAP - flag.height, bottom: top - GAP }] : [own];
  });
  return cars.every(({ x, plate }, i) => {
    const place = places[i]!;
    if (Math.abs(place.x - x) > plate.width * 0.3 || rects[i]!.some(({ top }) => top < free.top)) return false;
    return cars.every((other, k) => {
      if (k === i) return true;
      if (rects[i]!.some((rect) => meets(rect, other.car) || rects[k]!.some((one) => meets(rect, one)))) return false;
      // Its end may not come closer to the middle of another car than to that of its own.
      const reach = other.x > x ? place.x + plate.width / 2 - x : x - place.x + plate.width / 2;
      return reach < Math.abs(other.x - x) * 0.66;
    });
  });
}
