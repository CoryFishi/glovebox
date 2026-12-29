import { placeNames, placeSigns, roomForWords, type Named, type Rect, type Scene, type Sign } from './labels.ts';
import { Glide } from './motion.ts';

/** A part on the canvas that has a label. */
export interface Labelled {
  id: string;
  /** Where its post stands, and what the label must not cover. */
  x: number;
  y: number;
  part: Rect;
  /** The camera has gone to it, so it keeps its words even if there is room for no others. */
  main: boolean;
}

interface Item {
  element: HTMLElement;
  /** Its words, or the plate with the name of a car. */
  words: HTMLElement;
  flag: HTMLElement | null;
  /** Its post, if it has one. */
  line: SVGPathElement | null;
  end: SVGCircleElement | null;
  /** How wide it is without its words. */
  rest: number;
  left: Glide;
  top: Glide;
  flipped: boolean;
  shown: boolean;
}

const sizeOf = (element: HTMLElement) => ({ width: element.offsetWidth, height: element.offsetHeight });

/** Keeps the labels React has made beside what they belong to. */
export class Signs {
  private readonly items = new Map<string, Item>();
  private readonly layer: HTMLElement;
  private readonly sizes: ResizeObserver;

  constructor(layer: HTMLElement, changed: () => void) {
    this.layer = layer;
    // Also once the typeface has arrived.
    this.sizes = new ResizeObserver(changed);
  }

  /** After React has changed them. */
  adopt(): void {
    const found = new Map([...this.layer.querySelectorAll<HTMLElement>('[data-sign]')].map((element) => [element.dataset.sign!, element]));
    for (const [id, item] of this.items) {
      if (found.get(id) === item.element) continue;
      this.sizes.unobserve(item.words);
      this.items.delete(id);
    }
    for (const [id, element] of found) {
      if (this.items.has(id)) continue;
      const post = this.layer.querySelector(`[data-post="${CSS.escape(id)}"]`);
      const words = element.querySelector<HTMLElement>('.words, .plate')!;
      this.items.set(id, {
        element,
        words,
        flag: element.querySelector<HTMLElement>('.flag'),
        line: post?.querySelector('path') ?? null,
        end: post?.querySelector('circle') ?? null,
        rest: element.offsetWidth - words.offsetWidth,
        left: new Glide(0),
        top: new Glide(0),
        flipped: false,
        shown: false,
      });
      this.sizes.observe(words);
    }
  }

  /** Labels on posts. Says whether they still move. Those that aren't in `list` disappear. */
  place(list: readonly Labelled[], free: Rect, scene: Omit<Scene, 'flips'>, dt: number, still: boolean): boolean {
    const known = list.flatMap((one) => {
      const item = this.items.get(one.id);
      if (!item?.line) return [];
      const { width, height } = { width: item.words.offsetWidth + item.rest, height: item.element.offsetHeight };
      return [{ ...one, item, width, height }];
    });
    const roomy = roomForWords(known, free);
    const signs = known.map(({ id, x, y, part, main, width, height }): Sign & { short: boolean } => {
      const short = !roomy && !main;
      return { id, x, y, part, width: short ? height : width, height, post: height / 2, short };
    });
    const flips = new Map(known.filter(({ item }) => item.shown).map(({ id, item }) => [id, item.flipped]));
    let moves = false;
    placeSigns(signs, free, { ...scene, flips }).forEach(({ left, top, post: stands, flipped: turned }, i) => {
      const { item, x, y, width, height } = known[i]!;
      const { element, line, end } = item;
      const { short } = signs[i]!;
      // The words of a sign without words come up under the pointer, on the side where they have room.
      const flipped = short ? stands + width > free.right : turned;
      item.left.goal = left;
      item.top.goal = top;
      if (item.shown) {
        moves = item.left.step(dt, still ? 0 : 0.22, 0.1) || moves;
        moves = item.top.step(dt, still ? 0 : 0.22, 0.1) || moves;
      } else {
        item.left.jump(left);
        item.top.jump(top);
      }
      item.flipped = flipped;
      element.toggleAttribute('data-flipped', flipped);
      element.toggleAttribute('data-short', short);
      element.style.transform = `translate(${item.left.value.toFixed(1)}px, ${item.top.value.toFixed(1)}px)`;
      const post = item.left.value + (flipped && !short ? width - height / 2 : height / 2);
      const above = item.top.value + height / 2 < y;
      const from = item.top.value + (above ? height : 0);
      // Straight down, and only the last piece leans over to the part.
      const lean = Math.min(Math.abs(y - from), Math.abs(x - post) * 1.4);
      line!.setAttribute('d', `M${post.toFixed(1)} ${from.toFixed(1)}V${(above ? y - lean : y + lean).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);
      end!.setAttribute('cx', x.toFixed(1));
      end!.setAttribute('cy', y.toFixed(1));
    });
    this.show(new Set(known.map(({ id }) => id)));
    return moves;
  }

  /** The names of cars that stand side by side. `x` and `y` are right over the middle of a car. */
  name(list: readonly { id: string; x: number; y: number; car: Rect }[], free: Rect): void {
    const cars = list.flatMap((one): (Named & { item: Item })[] => {
      const item = this.items.get(one.id);
      return item && !item.line ? [{ ...one, item, plate: sizeOf(item.words), flag: item.flag && sizeOf(item.flag) }] : [];
    });
    const places = placeNames(cars, free);
    cars.forEach(({ item: { element }, x, y }, i) => {
      const place = places?.[i] ?? { x, y };
      element.toggleAttribute('data-short', !places);
      element.style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
    this.show(new Set(cars.map(({ id }) => id)));
  }

  /** Whether the words of a label can be read. */
  readable(id: string): boolean {
    const element = this.items.get(id)?.element;
    return element?.dataset.shown !== undefined && element.dataset.short === undefined;
  }

  private show(ids: ReadonlySet<string>): void {
    for (const [id, item] of this.items) {
      const shown = ids.has(id);
      if (item.shown === shown) continue;
      item.shown = shown;
      item.element.toggleAttribute('data-shown', shown);
      item.line?.parentElement?.toggleAttribute('data-shown', shown);
    }
  }

  dispose(): void {
    this.sizes.disconnect();
    this.items.clear();
  }
}
