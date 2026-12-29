import { Camera, Color, Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Looks } from '../../core/looks.ts';
import type { Part } from '../../core/parts.ts';
import { Car, guts, IN_SIGHT, keyOf, outside, release, type Shine } from './car.ts';
import { makeFloor } from './floor.ts';
import { makeGlow } from './glow.ts';
import type { Rect } from './labels.ts';
import { makeLight } from './light.ts';
import type { Copy, Vec3 } from './model.ts';
import { Glide, LEVELS, Pace, Sweep } from './motion.ts';
import { Picker } from './picker.ts';
import { Rig, type Aim } from './rig.ts';
import type { Labelled, Signs } from './signs.ts';
import type { StageProps } from './Stage.tsx';
import { add, axes, beside, bounds, corners, freeArea, hitBox, middleOf, type Angle } from './view.ts';

/** Cars stand this far apart, from middle to middle. */
const BAY = 2.75;
/** The space a car takes until its file is here. */
const ROOM = corners([-2.35, 0, -0.95], [2.35, 1.6, 0.95]);

const degrees = (turn: number, rise: number): Angle => ({ turn: (turn * Math.PI) / 180, rise: (rise * Math.PI) / 180 });
/** From the driver's side with the nose to the left, a little higher to see the engine. */
const PAINTED = degrees(-37, 6.5);
const INSIDE = degrees(-41, 15);

/** One place in the row, and what stands there. */
interface Stand {
  z: number;
  /** What was asked for last. */
  wanted: string;
  car: Car | null;
  /** The car before it, until the change has run over it. */
  leaving: Car | null;
  change: Sweep;
}

const around = (points: readonly (readonly [x: number, y: number, far: number])[]): Rect => ({
  left: Math.min(...points.map(([x]) => x)),
  right: Math.max(...points.map(([x]) => x)),
  top: Math.min(...points.map(([, y]) => y)),
  bottom: Math.max(...points.map(([, y]) => y)),
});

/** Without a graphics card the browser draws with the processor, which takes many times longer. */
function drawnBySoftware(renderer: WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
}

/** Why there is no car to see: this browser can't, a file is missing, or the graphics card has given up. */
export type Trouble = 'graphics' | 'file' | 'stopped';

export interface Answers {
  onPickCar(id: string): void;
  onPickPart(part: Part | null): void;
  /** The pointer is over a part, over a car whose name can't be read, or over nothing. */
  onHover(over: { part?: Part; car?: string }, x: number, y: number): void;
  /** Something didn't load, or it works again. */
  onTrouble(trouble: Trouble | null): void;
}

/** The scene behind the component: it draws when something changes and rests otherwise. */
export class Bay {
  private readonly canvas = document.createElement('canvas');
  private readonly renderer: WebGLRenderer;
  private readonly world = new Scene();
  private readonly shine = new Scene();
  private readonly row = new Group();
  private readonly camera = new Camera();
  private readonly light = makeLight();
  private readonly floor = makeFloor(this.light.uniforms, BAY);
  private readonly mirror = new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  private readonly glow = makeGlow();
  private readonly rig = new Rig();
  private readonly picker: Picker;
  private readonly pace: Pace;
  private readonly stands = new Map<string, Stand>();
  private readonly middle = new Glide(0);
  private readonly reach = new Glide(0);
  private readonly sizes: ResizeObserver;
  private readonly less = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly stop = new AbortController();

  private readonly view: HTMLElement;
  private readonly signs: Signs;
  private readonly answers: Answers;
  private props: StageProps | null = null;
  /** What the camera shows, to notice when that changes. `focus` is empty for the whole car. */
  private shows: { car: string | null; focus: string; inside: boolean } | null = null;
  /** The angle someone had turned the car to before the camera went to a part. */
  private before: { car: string; angle: Angle } | null = null;
  /** Which of its parts the post of a mark stands on. */
  private readonly feet = new Map<string, number>();
  /** Which of four tires or two lamps a label is at, and the ones the camera went to. It stays with them, however the car is turned. */
  private readonly nearest = new Map<Part, number>();
  private readonly held = new Map<Part, number>();
  private pointer: { x: number; y: number } | null = null;
  private hovered: Part | null = null;
  private hoveredCar: string | null = null;
  private frame = 0;
  private last = 0;
  /** Something has changed that isn't a movement. */
  private stale = true;
  private colors = true;
  private lost = false;
  private gone = false;

  constructor(view: HTMLElement, signs: Signs, answers: Answers) {
    this.view = view;
    this.signs = signs;
    this.answers = answers;
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true });
    // The shaders write what the screen shows, so nothing is left to convert.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.canvas.setAttribute('aria-hidden', 'true');
    view.prepend(this.canvas);
    this.world.add(this.floor.wall, this.floor.floor, this.row, this.glow.mesh);
    this.camera.matrixAutoUpdate = false;
    this.picker = new Picker(this.renderer);
    this.pace = new Pace(drawnBySoftware(this.renderer) ? LEVELS.length - 1 : 0);

    const { signal } = this.stop;
    this.sizes = new ResizeObserver(() => this.wake());
    this.sizes.observe(view);
    // The background has a transition of a millisecond, which tells when night or day comes.
    view.addEventListener('transitionend', () => ((this.colors = true), this.wake()), { signal });
    this.less.addEventListener('change', () => this.wake(), { signal });
    this.canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        // Otherwise the browser never gives it back.
        event.preventDefault();
        this.lost = true;
        this.answers.onTrouble('stopped');
      },
      { signal },
    );
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.lost = false;
        this.answers.onTrouble(null);
        this.wake();
      },
      { signal },
    );
  }

  /** Everything the page wants to see. Can be called as often as it likes. */
  show(props: StageProps): void {
    this.props = props;
    const { cars, current } = props;
    const ids = new Set(cars.map(({ id }) => id));
    for (const [id, stand] of this.stands) {
      if (ids.has(id)) continue;
      this.stands.delete(id);
      this.remove(stand.car);
      this.remove(stand.leaving);
    }
    cars.forEach(({ id, name, looks }, i) => {
      // The first one on the left, seen from the driver's side.
      const z = ((cars.length - 1) / 2 - i) * BAY;
      let stand = this.stands.get(id);
      if (!stand) this.stands.set(id, (stand = { z, wanted: '', car: null, leaving: null, change: new Sweep() }));
      stand.z = z;
      const here = current === null || current === id;
      if (here) this.fetch(stand, id, looks);
      const { car } = stand;
      if (!car) return;
      car.shown.goal = here ? 1 : 0;
      if (car.shown.value === 0) car.place.jump(z);
      else car.place.goal = z;
      if (stand.wanted === keyOf(looks)) car.paint = looks.paint;
      car.plate.write(name);
      car.glass.goal = props.inside && current === id && car.complete ? 1 : 0;
      car.lift.goal = this.hoveredCar === id && current === null ? 1.35 : 1;
    });
    const at = current === null ? 0 : (this.stands.get(current)?.z ?? 0);
    this.middle.goal = at;
    this.reach.goal = current === null ? (Math.max(0, cars.length - 1) / 2) * BAY : 0;
    this.shed();
    this.look();
    this.wake();
  }

  private get car(): Car | null {
    const current = this.props?.current;
    return (current && this.stands.get(current)?.car) || null;
  }

  /** Gets the files a car needs and puts it in its place. */
  private fetch(stand: Stand, id: string, looks: Looks): void {
    const wanted = keyOf(looks);
    const { props } = this;
    if (stand.wanted !== wanted) {
      stand.wanted = wanted;
      // In glass the new one must be complete, or it would flash empty.
      Promise.all([outside(looks.body), props!.inside ? guts(looks) : null])
        .then(async ([body, engine]) => {
          const late = () => this.gone || stand.wanted !== wanted || !this.stands.has(id);
          if (late()) return;
          const car = new Car(body, looks, this.light.uniforms, this.floor.uniforms, this.renderer.capabilities.getMaxAnisotropy(), () => this.wake());
          if (engine) car.fill(engine);
          await this.prepare(car);
          if (late()) return car.dispose();
          this.place(stand, car);
          this.answers.onTrouble(null);
          if (this.props) this.show(this.props);
          this.fill(stand, looks);
        })
        .catch((error: unknown) => {
          if (stand.wanted !== wanted) return;
          stand.wanted = '';
          // Better no car than the wrong one.
          this.remove(stand.car);
          stand.car = null;
          this.fail(error);
        });
    } else if (stand.car && !stand.car.complete) {
      this.fill(stand, looks);
    }
  }

  /**
   * Whatever the graphics card has never drawn before stops the picture, for up
   * to half a second. So it draws all of it once before the car is there, where
   * nobody sees it.
   */
  private async prepare(car: Car): Promise<void> {
    if (this.lost) return;
    const { renderer, camera, world, mirror, glow } = this;
    const samples = car.samples();
    await Promise.all([car.group, samples, glow.mesh].map((all) => renderer.compileAsync(all, camera, world)));
    if (this.gone || this.lost) return;
    renderer.setRenderTarget(mirror);
    renderer.render(samples, camera);
    renderer.setRenderTarget(null);
  }

  /** What the body hides, as soon as there is time for it. */
  private fill(stand: Stand, looks: Looks): void {
    const { car } = stand;
    if (!car || car.complete) return;
    guts(looks)
      .then((found) => {
        if (this.gone || car.complete || stand.car !== car) return;
        car.fill(found);
        if (this.props) this.show(this.props);
      })
      .catch((error: unknown) => this.props?.inside && this.fail(error));
  }

  private fail(error: unknown): void {
    if (this.gone) return;
    console.error(error);
    this.answers.onTrouble('file');
  }

  private place(stand: Stand, car: Car): void {
    const old = stand.car;
    stand.car = car;
    car.place.jump(stand.z);
    this.row.add(car.group);
    this.shine.add(car.glow);
    if (!old) return;
    this.remove(stand.leaving);
    stand.leaving = null;
    car.shown.jump(old.shown.value);
    if (old.glass.value > 0 && car.complete) {
      car.glass.goal = 1;
      car.glass.step(1, 0);
    }
    if (this.less.matches || (old.outside === car.outside && !car.complete)) {
      this.remove(old);
      return;
    }
    // Both stand there while the change runs from the nose to the tail.
    stand.leaving = old;
    stand.change = new Sweep();
    stand.change.goal = 1;
  }

  private remove(car: Car | null): void {
    if (!car) return;
    this.row.remove(car.group);
    this.shine.remove(car.glow);
    car.dispose();
  }

  /** Which parts light up, and how far the rest steps back. */
  private shed(): void {
    const { car, props } = this;
    if (!props) return;
    const { marks, focus, working } = props;
    for (const { car: other } of this.stands.values()) if (other !== car) other?.light(new Map(), 0, 1, false);
    if (!car) return;
    const focused = new Set(focus);
    const shines = new Map<Part, Shine>();
    // The smaller a part, the more light it takes to find it. Over 1.7 it shines around itself.
    // Neither a whole engine nor a row of coils may do that, because it looks like steam. Around the wipers it would be fog, so what is long and thin, or just too large to shine, steps forward: only the part itself is brighter.
    const white = (part: Part, all: readonly Part[]): Shine => {
      const copy = car.parts.get(part)?.copies[0];
      if (!copy) return [0, 1.2, 0, 0];
      // On the closed hood this light is all one sees of a part, so everything up to the size of an air filter box gets it. On the doors it would look like smoke.
      if (!props.inside && car.underHood(part) && all.length < 3 && copy.area < 1) return [0, 2, 0, 0];
      const long = Math.max(...copy.max.map((value, axis) => value - copy.min[axis]!));
      const small = 0.4 / long;
      const thin = (0.2 * long) / copy.area;
      const forward = small > 1.7 ? 0 : Math.max(0, Math.min(1, 2 * Math.max(small, thin) - 2.8));
      return [0, Math.min(all.length > 2 ? 1.5 : 2, Math.max(1.2, small, Math.min(1.65, thin))), 0, -forward];
    };
    for (const part of focused) shines.set(part, [0, 0, 0.2, 0]);
    // Amber last, because it wins.
    for (const { parts, tone } of [...marks].sort((a, b) => Number(a.tone === 'look') - Number(b.tone === 'look'))) {
      const strength = focused.size === 0 ? 1 : parts.some((part) => focused.has(part)) ? 1 : 0.4;
      for (const part of parts) shines.set(part, tone === 'look' ? [strength, 0, 0, 0] : white(part, parts));
    }
    for (const part of working ?? []) if (!shines.get(part)?.[0]) shines.set(part, white(part, working!));
    if (this.hovered) {
      const [amber, neutral, , back] = shines.get(this.hovered) ?? [0, 0, 0, 0];
      shines.set(this.hovered, [amber, neutral, 1, back]);
    }
    const looks = marks.some(({ tone }) => tone === 'look');
    const rest = focused.size > 0 ? 0.88 : looks ? 0.62 : working ? 0.8 : marks.length > 0 ? 0.4 : 0;
    car.light(shines, rest, focused.size > 0 ? 0.35 : looks || working ? 0.7 : 1, Boolean(working));
    car.reveal([...focused, ...marks.flatMap(({ parts }) => parts)]);
  }

  /** The parts the camera should go to, if this car has them. In glass it waits for the engine, which hides some of them from most sides. */
  private get focused(): Part[] {
    const { car, props } = this;
    if (!props || !car || (props.inside && !car.complete)) return [];
    return props.focus?.filter((part) => car.parts.has(part)) ?? [];
  }

  /** The copy of a part to show. The closest one is seen best, but a label doesn't jump to another for a few centimetres. */
  private copy(car: Car, part: Part): Copy {
    const { copies } = car.parts.get(part)!;
    const held = copies[this.held.get(part) ?? -1];
    if (held) return held;
    const eye = add(this.rig.position, [0, 0, -car.place.value]);
    const far = ({ at }: Copy) => Math.hypot(...add(at, eye, -1));
    let best = copies[this.nearest.get(part) ?? 0] ?? copies[0]!;
    for (const copy of copies) if (far(copy) < far(best) - 0.25) best = copy;
    this.nearest.set(part, copies.indexOf(best));
    return best;
  }

  private aim(): Aim {
    const { car, props, rig } = this;
    const { cars, current, inside, marks, inset } = props!;
    const { clientWidth: width, clientHeight: height } = this.view;
    rig.area = freeArea(width, height, inset, { side: 0, top: 0, bottom: 0 });
    const free = (side: number, top: number, bottom: number) => freeArea(width, height, inset, { side, top, bottom });
    if (current === null) {
      const points = [...this.stands.values()].flatMap(({ z, car }) => (car?.outside.points ?? ROOM).map((point) => add(point, [0, 0, z])));
      const angle = cars.length < 2 ? PAINTED : degrees(-Math.max(16, 28 - 2.5 * cars.length), 11);
      // Names and amber signs stand over the cars.
      return { points: points.length > 0 ? points : ROOM, angle, free: free(0.05, Math.max(0.16, 96 / rig.area.height), 0.06) };
    }
    const place: Vec3 = [0, 0, this.stands.get(current)?.z ?? 0];
    const { focused } = this;
    if (focused.length > 0) {
      const copies = focused.map((part) => this.copy(car!, part));
      const onHood = !inside && focused.some((part) => car!.underHood(part));
      const box = bounds(focused.map((part, i) => car!.shining(part, copies[i]!, inside ? 0 : 1)));
      const middle = middleOf(box);
      // A small part keeps enough around it to know where it is. On smooth paint that takes more.
      const half = middle.map((value, axis) => Math.max(onHood ? 0.4 : 0.23, box.max[axis]! - value)) as Vec3;
      const points = corners(add(middle, half, -1), add(middle, half));
      const { length, width: wide } = car!.outside.shape.size;
      const inSight = focused.every((part) => IN_SIGHT.has(part));
      // Of a pair that isn't in sight the light comes from behind a wheel.
      const throughPaint = onHood || (!inside && !inSight && focused.every((part) => car!.parts.get(part)!.copies.length > 1));
      const angle = throughPaint ? beside(middle, length, wide, onHood) : this.picker.best(car!, focused, copies, inside ? 'glass' : inSight ? 'closed' : 'light');
      return { points: points.map((point) => add(point, place)), angle, free: free(0.14, 0.27, 0.16) };
    }
    const points = car?.outside.points ?? ROOM;
    const labels = marks.length > 0;
    return { points: points.map((point) => add(point, place)), angle: inside ? INSIDE : PAINTED, free: labels ? free(0.055, 0.2, 0.06) : free(0.055, 0.08, 0.07) };
  }

  /** Sends the camera to what the page wants to show. */
  private look(): void {
    const { props, rig } = this;
    if (!props || this.view.clientWidth === 0) return;
    const { current: car, inside } = props;
    const { focused, shows } = this;
    const focus = focused.join();
    const same = shows?.car === car;
    const stays = same && shows.focus === focus;
    if (!stays) {
      this.held.clear();
      for (const part of focused) {
        this.copy(this.car!, part);
        this.held.set(part, this.nearest.get(part)!);
      }
    }
    const aim = this.aim();
    this.shows = { car, focus, inside };
    if (stays) {
      if (shows.inside === inside) rig.adjust(aim);
      // Whoever has turned the car wants to see it turn to glass from there.
      else rig.show(aim, { keep: rig.moved });
      return;
    }
    if (same && focus && !shows.focus) this.before = rig.moved ? { car: car!, angle: rig.angle } : null;
    rig.show(aim);
    if (same && !focus && this.before?.car === car) rig.back(this.before.angle);
  }

  drag(across: number, down: number): void {
    this.rig.drag(across, down);
    this.wake();
  }
  turn(across: number, down: number): void {
    this.rig.drag(across * 44, down * 44, 0.4);
    this.wake();
  }
  release(across: number, down: number): void {
    this.rig.release(across, down);
    this.wake();
  }
  zoom(factor: number, x: number, y: number): void {
    this.rig.zoomBy(factor, x, y);
    this.wake();
  }
  home(): void {
    this.rig.home();
    this.wake();
  }

  /** What is under the pointer: a part, a car, or nothing. */
  private async under(x: number, y: number, reach: number): Promise<{ part?: Part; car?: string; floor?: boolean } | null> {
    const { props } = this;
    if (!props || this.lost) return null;
    if (props.current === null) {
      const ray = this.rig.ray(x, y);
      let nearest = Infinity;
      let found: string | undefined;
      for (const [id, { car, z }] of this.stands) {
        if (!car) continue;
        const { length, width, height } = car.outside.shape.size;
        const way = hitBox(ray, [-length / 2, 0, z - width / 2], [length / 2, height, z + width / 2]);
        if (way < nearest) [nearest, found] = [way, id];
      }
      return found ? { car: found } : { floor: true };
    }
    const { car } = this;
    if (!car) return { floor: true };
    const hit = await this.picker.at(car, this.camera, x, y, reach, this.view.clientWidth, this.view.clientHeight);
    return this.gone ? null : hit;
  }

  async click(x: number, y: number, reach: number): Promise<void> {
    const found = await this.under(x, y, reach);
    if (!found) return;
    if (found.car) this.answers.onPickCar(found.car);
    else if (found.part) this.answers.onPickPart(found.part);
    else if (found.floor) this.answers.onPickPart(null);
  }

  async hover(at: { x: number; y: number } | null): Promise<void> {
    this.pointer = at;
    const found = at && (await this.under(at.x, at.y, 3));
    // It has left before the answer came.
    if (at && !this.pointer) return;
    const [part, car] = [found?.part ?? null, found?.car ?? null];
    this.view.toggleAttribute('data-over', Boolean(part || car));
    this.answers.onHover({ ...(part && { part }), ...(car && !this.signs.readable(car) && { car }) }, at?.x ?? 0, at?.y ?? 0);
    if (part === this.hovered && car === this.hoveredCar) return;
    this.hovered = part;
    this.hoveredCar = car;
    if (this.props) this.show(this.props);
  }

  /** A picture is needed. */
  wake(): void {
    this.stale = true;
    this.next();
  }

  private next(): void {
    if (this.frame || this.gone) return;
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    this.frame = 0;
    if (this.gone || this.lost || !this.props) return;
    const running = this.last > 0;
    const passed = running ? now - this.last : 16;
    const dt = Math.min(0.1, passed / 1000);
    const still = this.less.matches;
    this.look();
    const moves = this.step(dt, still);
    if (moves && running) this.pace.add(passed);
    if (moves || this.stale) this.draw(moves);
    this.stale = false;
    const labels = this.label(dt, still);
    this.last = moves || labels ? now : 0;
    if (this.last > 0) this.next();
    // Something else may be under a pointer that rests.
    else if (running && this.pointer) void this.hover(this.pointer);
  }

  private step(dt: number, still: boolean): boolean {
    let moves = this.rig.step(dt, still);
    moves = this.middle.step(dt, still ? 0 : 1.1) || moves;
    moves = this.reach.step(dt, still ? 0 : 1.1) || moves;
    for (const stand of this.stands.values()) {
      moves = stand.car?.step(dt, still) || moves;
      if (stand.leaving && stand.car) moves = this.changing(stand, dt, still) || moves;
    }
    return moves;
  }

  private changing(stand: Stand, dt: number, still: boolean): boolean {
    const [car, old] = [stand.car!, stand.leaving!];
    const moves = stand.change.step(dt, still ? 0 : 0.8);
    old.shown.jump(car.shown.value);
    old.place.jump(car.place.value);
    old.step(dt, still);
    const reach = Math.max(car.outside.shape.size.length, old.outside.shape.size.length) / 2 + 0.6;
    const at = reach - stand.change.value * 2 * reach;
    if (moves) {
      car.cut(1, at, 1);
      old.cut(-1, at, 1);
      return true;
    }
    car.cut(0, 0, 0);
    this.remove(old);
    stand.leaving = null;
    return true;
  }

  private draw(moves: boolean): void {
    const { renderer, camera, rig, floor, light, row, mirror, view, glow } = this;
    const { clientWidth: width, clientHeight: height } = view;
    if (width === 0 || height === 0) return;
    const level = LEVELS[this.pace.level]!;
    // At rest a slow computer has time for a fine picture.
    const finest = Math.min(devicePixelRatio, moves ? level.ratio : level.ratio < 1 ? 1 : 2);
    if (renderer.getPixelRatio() !== finest) renderer.setPixelRatio(finest);
    const [wide, high] = [Math.floor(width * finest), Math.floor(height * finest)];
    if (this.canvas.width !== wide || this.canvas.height !== high) renderer.setSize(width, height, false);

    if (this.colors) {
      this.colors = false;
      const bay = new Color(getComputedStyle(view).backgroundColor);
      const day = bay.g > 0.18 ? 1 : 0;
      light.set(day, bay);
      renderer.setClearColor(bay.convertLinearToSRGB(), 1);
      glow.uniforms.day.value = day;
    }

    const { area, lens } = rig;
    const { left, top } = area;
    const [x, y] = [left + area.width / 2, top + area.height / 2];
    const eye = rig.position;
    const near = 0.35;
    const k = near / lens;
    const { right, up, back } = axes(rig.angle);
    camera.matrix.set(right[0], up[0], back[0], eye[0], right[1], up[1], back[1], eye[1], right[2], up[2], back[2], eye[2], 0, 0, 0, 1);
    camera.matrixWorldNeedsUpdate = true;
    camera.projectionMatrix.makePerspective(-x * k, (width - x) * k, y * k, -(height - y) * k, near, 90);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    light.uniforms.eye!.value.set(...eye);

    const { uniforms } = floor;
    uniforms.screen.value.set(wide, high);
    uniforms.row.value.x = this.middle.value;
    uniforms.row.value.y = this.reach.value;
    // Under the words at the side there is no floor. Those at the lower edge stand on it, where it goes out. It always does, because the page may go on right below.
    const below = height - top - area.height;
    uniforms.clear.value.set((left > 0 ? left - 16 : -1) * finest, (height - below * 0.45) * finest, (left > 0 ? area.width * 0.36 : 1) * finest, (below * 0.6 + area.height * 0.16) * finest);
    uniforms.glow.value.set(x * finest, (top + area.height * 0.46) * finest, area.width * 0.75 * finest, area.height * 0.5 * finest);

    renderer.info.reset();
    const cars = [...this.stands.values()].flatMap(({ car, leaving }) => [car, leaving]).filter((car) => car?.group.visible) as Car[];
    uniforms.mirrors.value = level.mirror && cars.length > 0 ? 1 : 0;
    if (uniforms.mirrors.value) {
      mirror.setSize(Math.max(1, wide >> 1), Math.max(1, high >> 1));
      floor.floor.visible = floor.wall.visible = glow.mesh.visible = false;
      row.scale.y = -1;
      light.uniforms.flip!.value = -1;
      light.uniforms.eye!.value.y *= -1;
      for (const car of cars) car.mirroring(true);
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(mirror);
      renderer.render(this.world, camera);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(1);
      for (const car of cars) car.mirroring(false);
      light.uniforms.eye!.value.y *= -1;
      light.uniforms.flip!.value = 1;
      row.scale.y = 1;
      floor.floor.visible = floor.wall.visible = true;
      uniforms.image.value = mirror.texture;
    }
    const glows = cars.some((car) => car.glows);
    glow.mesh.visible = glows;
    if (glows) {
      glow.image.setSize(Math.ceil(width / 3), Math.ceil(height / 3));
      glow.uniforms.screen.value.set(wide, high);
      glow.uniforms.painted.value = 1 - (this.car?.glass.value ?? 1);
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(glow.image);
      renderer.render(this.shine, camera);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(1);
    }
    renderer.render(this.world, camera);
  }

  /** Says whether the labels still move. */
  private label(dt: number, still: boolean): boolean {
    const { props, rig, car } = this;
    const { left, top, width, height } = rig.area;
    const free: Rect = { left: left + 10, top: top + 8, right: left + width - 10, bottom: top + height - 8 };
    const seen = (points: readonly Vec3[], z: number) => points.map((point) => rig.see(add(point, [0, 0, z])));
    if (props!.current === null) {
      const cars = [...this.stands].flatMap(([id, { car, z }]) => (car ? [{ id, z, car }] : []));
      // All at the same height over the floor, so they hang in a straight line.
      const high = Math.max(0, ...cars.map(({ car }) => car.outside.shape.size.height)) + 0.15;
      this.signs.name(
        cars.map(({ id, z, car }) => {
          const [x, y] = rig.see([-0.2, high, z]);
          return { id, x, y: y - 6, car: around(seen(car.outside.outline, z)) };
        }),
        free,
      );
      return false;
    }
    const outline = car && car.shown.value > 0.5 ? seen(car.outside.outline, car.place.value) : [];
    if (outline.length === 0) return this.signs.place([], free, { roof: () => Infinity, longest: 0 }, dt, still);
    const focused = new Set(this.focused);
    const marks = props!.marks.flatMap(({ id, parts }): Labelled[] => {
      const known = parts.flatMap((part) => {
        if (!car!.parts.has(part)) return [];
        return [car!.shining(part, this.copy(car!, part))];
      });
      const ends = seen(known.map(({ at }) => at), car!.place.value).map(([x, y]) => ({ x, y, seen: x > left && x < left + width && y > top && y < top + height }));
      // The one that is highest on the screen has the shortest post, but it doesn't jump to another for a few pixels.
      const before = ends[this.feet.get(id) ?? -1];
      let best = before?.seen ? before : undefined;
      for (const end of ends) if (end.seen && end.y < (best ? best.y - (best === before ? 40 : 0) : Infinity)) best = end;
      if (!best) return [];
      this.feet.set(id, ends.indexOf(best));
      const { x, y } = best;
      const part = around(seen(known.flatMap(({ min, max }) => corners(min, max)), car!.place.value));
      // Something as long as the car can't be kept clear, only the place the post stands on.
      const large = (part.right - part.left) * (part.bottom - part.top) > 0.12 * width * height;
      return [{ id, x, y, part: large ? { left: x - 16, right: x + 16, top: y - 16, bottom: y + 16 } : part, main: parts.some((name) => focused.has(name)) }];
    });
    const whole = around(outline);
    // Closer than this there is no room over the car, and labels stand right by their parts.
    const close = Math.max(1, (whole.right - whole.left) / width, (whole.bottom - whole.top) / height);
    const roof = (from: number, to: number) => outline.reduce((high, [x, y]) => (x > from && x < to && y < high ? y : high), Infinity);
    return this.signs.place(marks, free, { roof, longest: (0.42 * height) / close ** 1.5 }, dt, still);
  }

  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.stop.abort();
    this.sizes.disconnect();
    for (const { car, leaving } of this.stands.values()) {
      this.remove(car);
      this.remove(leaving);
    }
    this.stands.clear();
    this.floor.dispose();
    this.glow.dispose();
    this.mirror.dispose();
    this.picker.dispose();
    void release();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
