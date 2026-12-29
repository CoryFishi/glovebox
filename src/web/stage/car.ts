import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RedFormat, Vector2, Vector3, Vector4, type IUniform, type Material } from 'three';
import type { Body, Looks } from '../../core/looks.ts';
import { PARTS, partsOf, type Part } from '../../core/parts.ts';
import { makeShadow } from './floor.ts';
import { copiesOf, loadInside, loadShape, NONE, only, sorted, type Copy, type Mesh as Baked, type Shape, type Sorted, type Vec3 } from './model.ts';
import { Glide, Sweep } from './motion.ts';
import { makePlate, type Plate } from './plate.ts';
import { KINDS, makeSurface, STATES, type Kind } from './surface.ts';
import { ontoHood, outermost, outline, toHood, type Box } from './view.ts';

/** A mesh on the graphics card, sorted by part. */
interface Sheet {
  mesh: Sorted;
  all: BufferGeometry;
  /** What can light up, and what can't. */
  parts: BufferGeometry;
  rest: BufferGeometry;
}

function sheetOf(baked: Baked): Sheet {
  const mesh = sorted(baked);
  const { position, normal, finish, shade, part, index, first } = mesh;
  const kind = new Uint8Array(finish.length * 4);
  for (let i = 0; i < finish.length; i++) {
    kind[4 * i] = finish[i]!;
    kind[4 * i + 1] = shade[i]!;
    kind[4 * i + 2] = part?.[i] ?? NONE;
  }
  const all = new BufferGeometry();
  all.setAttribute('position', new BufferAttribute(position, 3));
  all.setAttribute('normal', new BufferAttribute(normal, 3));
  all.setAttribute('kind', new BufferAttribute(kind, 4));
  all.setIndex(new BufferAttribute(index, 1));
  return { mesh, all, parts: stretch(all, 0, first[NONE]!), rest: stretch(all, first[NONE]!, index.length) };
}

/** Some of the triangles of a geometry, to be drawn on their own. */
function stretch(all: BufferGeometry, from: number, to: number): BufferGeometry {
  const made = new BufferGeometry();
  for (const name of ['position', 'normal', 'kind']) made.setAttribute(name, all.getAttribute(name));
  made.setIndex(all.getIndex());
  made.setDrawRange(from, to - from);
  return made;
}

/** Something that can light up. */
interface Known {
  /** Its place in PARTS, which is also its color for the picker. */
  state: number;
  copies: Copy[];
  pieces: BufferGeometry[];
}

function knownIn(sheets: Sheet[]): Map<Part, Known> {
  const known = new Map<Part, Known>();
  PARTS.forEach((part, state) => {
    const pieces = sheets.flatMap(({ all, mesh: { first } }) => (first[state] === first[state + 1] ? [] : [stretch(all, first[state]!, first[state + 1]!)]));
    if (pieces.length > 0) known.set(part, { state, pieces, copies: copiesOf(part, sheets.map(({ mesh }) => mesh)) });
  });
  return known;
}

/** A body, ready to be drawn by any number of cars. */
export interface Outside {
  shape: Shape;
  sheets: Record<'shell' | 'glass' | 'skin' | 'cabin' | 'chassis' | 'wheel', Sheet>;
  parts: Map<Part, Known>;
  shadow: DataTexture;
  /** What the camera has to see, and the outline that labels keep clear of. */
  points: Vec3[];
  outline: Vec3[];
}

/** Everything under the hood and the floor, ready to be drawn. */
export interface Guts {
  sheet: Sheet;
  parts: Map<Part, Known>;
}

async function outsideOf(body: Body): Promise<Outside> {
  const shape = await loadShape(body);
  const { columns, rows, light } = shape.shadow;
  const shadow = new DataTexture(light, columns, rows, RedFormat);
  shadow.magFilter = LinearFilter;
  shadow.minFilter = LinearMipmapLinearFilter;
  shadow.generateMipmaps = true;
  shadow.unpackAlignment = 1;
  shadow.needsUpdate = true;
  const { shell, glass, skin, cabin, chassis, wheel } = shape;
  const sheets = { shell: sheetOf(shell), glass: sheetOf(glass), skin: sheetOf(skin), cabin: sheetOf(cabin), chassis: sheetOf(chassis), wheel: sheetOf(wheel) };
  return { shape, sheets, parts: knownIn(Object.values(sheets)), shadow, points: outermost(shell.position), outline: outline(shell.position) };
}

async function gutsOf(looks: Looks): Promise<Guts> {
  const sheet = sheetOf(only(await loadInside(looks.body, looks.engine), partsOf(looks)));
  return { sheet, parts: knownIn([sheet]) };
}

/** Cars with the same one look the same, apart from their paint. */
export const keyOf = ({ body, engine, electric }: Looks): string => `${body}-${engine}${electric ? '-electric' : ''}`;

/** Files are read once. One that failed is asked for again next time. */
const outsides = new Map<string, Promise<Outside>>();
const insides = new Map<string, Promise<Guts>>();
function once<T>(known: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const found = known.get(key);
  if (found) return found;
  const loading = load();
  known.set(key, loading);
  loading.catch(() => known.delete(key));
  return loading;
}
export const outside = (body: Body): Promise<Outside> => once(outsides, body, () => outsideOf(body));
export const guts = (looks: Looks): Promise<Guts> => once(insides, keyOf(looks), () => gutsOf(looks));

/** Gives the graphics card its memory back. What was read stays and can be drawn again. */
export async function release(): Promise<void> {
  const free = (sheets: Sheet[], known: Map<Part, Known>) => {
    for (const { all, parts, rest } of sheets) for (const one of [all, parts, rest]) one.dispose();
    for (const { pieces } of known.values()) for (const piece of pieces) piece.dispose();
  };
  const [bodies, engines] = await Promise.all([Promise.allSettled(outsides.values()), Promise.allSettled(insides.values())]);
  for (const body of bodies) {
    if (body.status !== 'fulfilled') continue;
    free(Object.values(body.value.sheets), body.value.parts);
    body.value.shadow.dispose();
  }
  for (const engine of engines) if (engine.status === 'fulfilled') free([engine.value.sheet], engine.value.parts);
}

/** How a part looks: amber, neutral light, brighter under the pointer, stepping back, or forward below zero. */
export type Shine = [amber: number, neutral: number, hover: number, back: number];

const AMBER = { value: new Color('#ffb020').convertLinearToSRGB() };

/** How long things take, in seconds. */
const SWEEP = 0.9;
const SHINE = 0.16;
/** A check-up reads several things a second. Each part flashes up at once and glows on for a while. */
const FLASH = 0.05;
const AFTERGLOW = 0.7;

/** The hood is over these as well, but one gets to them from below. */
const FROM_BELOW: ReadonlySet<Part> = new Set<Part>(['axle-shafts', 'catalyst', 'suspension-front', 'steering']);

/** One sees these on a closed car, so they light up right where they are. */
export const IN_SIGHT: ReadonlySet<Part> = new Set<Part>(['tires', 'headlights', 'taillights', 'wipers', 'brakes-front', 'brakes-rear']);

/** What draws a part once more, for the light that comes through others and around it. */
interface Light {
  behind: Mesh[];
  glow: Mesh[];
  /** How far above it the closed hood is, or 0 if it stays in its place. */
  hood: number;
  /** How far it is up there: 0 is in its place, 1 on the hood. */
  up: number;
}

/** What the wheels of the front and of the rear axle hide. */
const BEHIND_WHEELS: readonly ReadonlySet<Part>[] = [new Set<Part>(['brakes-front', 'suspension-front', 'steering', 'belt', 'ac-compressor']), new Set<Part>(['brakes-rear', 'suspension-rear'])];

/** One car in the bay. */
export class Car {
  readonly key: string;
  readonly outside: Outside;
  readonly group = new Group();
  /** Its marked parts once more, for the shine around them. */
  readonly glow = new Group();
  readonly shown = new Glide(0);
  readonly place = new Glide(0);
  readonly lift = new Glide(1);
  readonly glass = new Sweep();
  readonly plate: Plate;
  /** Everything that can light up. What the body hides is missing until its file is here. */
  parts: ReadonlyMap<Part, Known>;
  /** It has everything that can be seen in glass. */
  complete = false;

  private readonly quiet = new Glide(1);
  /** The wheels of the front and of the rear axle turn to glass on their own. */
  private readonly axles = BEHIND_WHEELS.map((hidden) => ({ hidden, wanted: false, sweep: new Sweep() }));
  private readonly now = new Float32Array(STATES * 4);
  private readonly goal = new Float32Array(STATES * 4);
  private readonly uniforms;
  private readonly materials = new Map<Kind, Material>();
  private readonly all: Record<string, IUniform>;
  private readonly painted: Mesh[];
  private readonly clear: Mesh[];
  private readonly wheel: Mesh;
  private readonly ghosts: Mesh[];
  /** What hides something: on a closed car, and on one of glass. */
  private readonly closed: Mesh[];
  private readonly open: Mesh[];
  private readonly masks: Mesh[];
  private readonly lights = new Map<Part, Light>();
  private readonly ground: Mesh;
  private calm = false;

  /** `light` and `floor` are the uniforms all cars share. */
  constructor(outside: Outside, looks: Looks, light: Record<string, IUniform>, floor: Record<string, IUniform>, sharp: number, changed: () => void) {
    this.key = keyOf(looks);
    this.outside = outside;
    this.parts = outside.parts;
    const { shape, shadow, sheets } = outside;
    const { x, z } = shape.shadow;
    this.uniforms = {
      paint: { value: new Color() },
      spot: { value: new Vector3() },
      states: { value: Array.from({ length: STATES }, () => new Vector4(0, 0, 0, 0)) },
      shadow: { value: shadow },
      shadowAt: { value: new Vector4(x[0], z[0], 1 / (x[1] - x[0]), 1 / (z[1] - z[0])) },
      veil: { value: 9 },
      axles: { value: new Vector2(9, 9) },
      shown: { value: 0 },
      swap: { value: new Vector3() },
      lift: { value: 1 },
      quiet: { value: 1 },
      amber: AMBER,
    };
    this.all = { ...light, ...this.uniforms };

    // The body first: it hides most of the rest, which then doesn't have to be drawn.
    this.painted = [this.put(sheets.shell.all, 'body', 0), this.put(sheets.cabin.all, 'body', 1), this.put(sheets.skin.all, 'body', 1)];
    const chassis = this.put(sheets.chassis.all, 'solid', 2);
    this.wheel = this.put(sheets.wheel.all, 'wheel', 2);
    // Lamps, wipers and the steering wheel stay as they are when the rest turns to glass.
    const fittings = [this.put(sheets.shell.parts, 'fitting', 3), this.put(sheets.cabin.parts, 'fitting', 3)];
    this.clear = [
      ...fittings, this.put(sheets.cabin.rest, 'ghost-depth', 5), this.put(sheets.cabin.rest, 'ghost', 6), this.put(sheets.shell.rest, 'ghost-depth', 7), this.put(sheets.shell.rest, 'ghost', 8),
    ];
    this.ghosts = [this.put(sheets.wheel.all, 'wheel-ghost-depth', 5), this.put(sheets.wheel.all, 'wheel-ghost', 6)];
    const [windows, covers] = [this.put(sheets.glass.rest, 'pane', 9), this.put(sheets.glass.parts, 'pane', 9)];
    this.closed = [...this.painted, chassis, this.wheel, windows, covers];
    this.open = [chassis, this.wheel, ...fittings, covers];
    // The skin closes the gaps between the panels.
    this.masks = [...[sheets.shell, sheets.skin, sheets.glass].map(({ all }) => this.put(all, 'mask', -1, this.glow)), this.put(sheets.wheel.all, 'wheel-mask', -1, this.glow)];
    this.plate = makePlate(shape.plate, this.all, sharp, changed);
    this.plate.mesh.renderOrder = 2;
    this.group.add(this.plate.mesh);

    this.ground = new Mesh(new PlaneGeometry(x[1] - x[0], z[1] - z[0]).rotateX(-Math.PI / 2), makeShadow(this.all, floor));
    // Rows run along z, and the first one has the lowest z.
    const uv = this.ground.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.ground.position.set((x[0] + x[1]) / 2, 0.001, (z[0] + z[1]) / 2);
    this.ground.renderOrder = -1;
    this.group.add(this.ground);
  }

  private material(kind: Kind): Material {
    let made = this.materials.get(kind);
    if (!made) this.materials.set(kind, (made = makeSurface(kind, this.all)));
    return made;
  }

  private put(geometry: BufferGeometry, kind: Kind, order: number, group = this.group): Mesh {
    const mesh = new Mesh(geometry, this.material(kind));
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }

  /** Everything a car is ever drawn with, for the graphics card to get ready. */
  samples(): Group {
    const all = new Group();
    for (const kind of KINDS) this.put(this.outside.sheets.wheel.all, kind, 0, all);
    return all;
  }

  /** What the body hides comes later, from a file of its own. */
  fill({ sheet, parts }: Guts): void {
    if (this.complete) return;
    this.complete = true;
    this.parts = new Map([...this.parts, ...parts]);
    const inner = this.put(sheet.all, 'inner', 3);
    this.clear.push(inner);
    this.open.push(inner);
  }

  set paint(color: string) {
    this.uniforms.paint.value.set(color);
  }

  /** Which side of the line between two cars is drawn: 1 in front of it, -1 behind it, 0 is all of it. */
  cut(side: number, at: number, line: number): void {
    this.uniforms.swap.value.set(side, at, line);
  }

  /** `rest` is how everything without a shine of its own looks. */
  light(shines: ReadonlyMap<Part, Shine>, rest: number, quiet: number, calm: boolean): void {
    this.goal.fill(0);
    for (let i = 3; i < this.goal.length; i += 4) this.goal[i] = rest;
    for (const [part, shine] of shines) {
      const found = this.parts.get(part);
      if (!found) continue;
      this.goal.set(shine, 4 * found.state);
      if (shine[0] > 0 || shine[1] > 0) this.lightOf(part);
    }
    this.quiet.goal = quiet;
    this.calm = calm;
  }

  /** Lets one look through the wheels, if they hide one of these parts. */
  reveal(parts: readonly Part[]): void {
    for (const axle of this.axles) axle.wanted = parts.some((part) => axle.hidden.has(part));
  }

  private lightOf(part: Part): Light | undefined {
    const found = this.parts.get(part);
    let light = this.lights.get(part);
    if (light || !found) return light;
    const { shell, size } = this.outside.shape;
    light = {
      behind: found.pieces.flatMap((piece) => [this.put(piece, 'behind-depth', 10), this.put(piece, 'behind', 11)]),
      glow: found.pieces.map((piece) => this.put(piece, IN_SIGHT.has(part) ? 'glow-seen' : found.copies.length > 1 ? 'glow-side' : 'glow', 0, this.glow)),
      hood: IN_SIGHT.has(part) || FROM_BELOW.has(part) ? 0 : toHood(shell, found.copies[0]!.at, size.height),
      up: 0,
    };
    for (const mesh of [...light.behind, ...light.glow]) mesh.visible = false;
    this.lights.set(part, light);
    return light;
  }

  /** Whether the light of a part is on the hood while that is closed. */
  underHood(part: Part): boolean {
    return (this.lightOf(part)?.hood ?? 0) > 0;
  }

  /**
   * Where the light of a part is, and with it its label. While the hood is
   * closed it lies on top of it, or a hose behind a headlight would look like a
   * broken headlight. `up` asks for another moment than now.
   */
  shining(part: Part, copy: Copy, up = this.lights.get(part)?.up ?? 0): Box & { at: Vec3 } {
    const { scale, shift } = ontoHood(this.lightOf(part)?.hood ?? 0, up, copy);
    const moved = ([x, y, z]: Vec3): Vec3 => [x, y * scale + shift, z];
    return { at: moved(copy.at), min: moved(copy.min), max: moved(copy.max) };
  }

  /** Something shines, so the pass for that is worth its time. */
  get glows(): boolean {
    return this.glow.children.some(({ visible }) => visible);
  }

  step(dt: number, still: boolean): boolean {
    const seconds = (value: number) => (still ? 0 : value);
    const { uniforms, now, goal } = this;
    let moves = this.shown.step(dt, seconds(0.7), 0.002);
    moves = this.lift.step(dt, seconds(0.3), 0.002) || moves;
    moves = this.place.step(dt, seconds(1.1)) || moves;
    moves = this.quiet.step(dt, seconds(0.6), 0.002) || moves;
    moves = this.glass.step(dt, seconds(SWEEP)) || moves;
    for (const { wanted, sweep } of this.axles) {
      sweep.goal = wanted ? this.glass.goal : 0;
      moves = sweep.step(dt, seconds(SWEEP)) || moves;
    }
    const share = (seconds: number) => 1 - Math.exp(-dt / seconds);
    const [usual, flash, fade] = [still ? 1 : share(SHINE), share(FLASH), share(AFTERGLOW)];
    for (let i = 0; i < now.length; i++) {
      const off = goal[i]! - now[i]!;
      if (off === 0) continue;
      // Its light comes up while its stepping back goes down. The fade is no movement, and without it the light would flicker.
      const pace = this.calm && i % 2 === 1 ? (off > 0 === (i % 4 === 1) ? flash : fade) : usual;
      now[i] = Math.abs(off) < 0.004 ? goal[i]! : now[i]! + off * pace;
      moves = true;
    }
    uniforms.states.value.forEach((state, i) => state.fromArray(now, 4 * i));

    const { size } = this.outside.shape;
    // From just before the nose to just behind the tail.
    const reach = size.length / 2 + 0.3;
    const glass = this.glass.value;
    const veil = reach + 0.3 * size.height - glass * (2 * reach + 0.3 * size.height);
    uniforms.veil.value = veil;
    this.edges(({ sweep }) => sweep.value);
    let seen = false;
    for (const [part, light] of this.lights) {
      const { state, copies } = this.parts.get(part)!;
      const [amber, neutral] = [now[4 * state]!, now[4 * state + 1]!];
      const { at } = copies[0]!;
      // It sinks into the car where the paint turns to glass, along the same edge as in the shader.
      light.up = Math.max(0, Math.min(1, (veil + 0.2 - at[0] - 0.3 * at[1]) / 0.4));
      const { scale, shift } = ontoHood(light.hood, light.up, copies[0]!);
      for (const mesh of light.behind) mesh.visible = glass > 0 && amber + neutral > 0.01;
      for (const mesh of light.glow) {
        mesh.visible = amber > 0.01 || neutral > 1.7;
        mesh.scale.y = scale;
        mesh.position.y = shift;
        seen ||= mesh.visible && IN_SIGHT.has(part);
      }
    }
    for (const mesh of this.masks) mesh.visible = seen && glass < 1;
    for (const mesh of this.painted) mesh.visible = glass < 1;
    for (const mesh of this.clear) mesh.visible = glass > 0;
    this.wheel.visible = this.axles.some(({ sweep }) => sweep.value < 1);
    for (const mesh of this.ghosts) mesh.visible = this.axles.some(({ sweep }) => sweep.value > 0);
    uniforms.shown.value = this.shown.value;
    uniforms.lift.value = this.lift.value;
    uniforms.quiet.value = this.quiet.value;
    this.group.visible = this.shown.value > 0.001;
    this.dissolve(this.shown.value < 1);
    this.group.position.z = this.place.value;
    this.glow.position.z = this.place.value;
    uniforms.spot.value.z = this.place.value;
    return moves;
  }

  /** Where the wheels of both axles turn to glass: `share` 0 is just before them, 1 just behind. */
  private edges(share: (axle: Car['axles'][number]) => number): void {
    const { wheels } = this.outside.shape;
    const [front, rear] = this.axles.map((axle, i) => {
      const { at, radius } = wheels.find((wheel) => wheel.front === (i === 0))!;
      return at[0] + 1.6 * radius + 0.2 - share(axle) * (2.6 * radius + 0.4);
    });
    this.uniforms.axles.value.set(front!, rear!);
  }

  /** For the mirror image: neither the ground nor things one would hardly see in it. */
  mirroring(on: boolean): void {
    this.ground.visible = !on;
    this.dissolve(!on && this.shown.value < 1);
  }

  /** While a car comes or goes, one looks through it at what is behind. Fading to the color of the wall alone would leave a hole in the car next to it. */
  private dissolve(on: boolean): void {
    for (const { material } of [...this.painted, ...this.open, this.plate.mesh] as { material: Material }[]) if (!material.transparent) material.alphaToCoverage = on;
  }

  /** Runs `draw` with everything that can hide something, or with these parts alone, and the number of its part as its color. */
  identified(glass: boolean, only: ReadonlySet<Part> | undefined, draw: () => void): void {
    const chosen = new Set(only ? [...only].flatMap((part) => this.lightOf(part)?.behind ?? []) : glass ? this.open : this.closed);
    const before = (this.group.children as Mesh[]).map((mesh) => [mesh, mesh.material, mesh.visible] as const);
    for (const [mesh] of before) {
      mesh.visible = chosen.has(mesh);
      mesh.material = this.material(mesh === this.wheel ? 'wheel-ids' : 'ids');
    }
    // As it will be once everything has come to rest.
    this.edges(({ wanted }) => Number(wanted && glass));
    draw();
    this.edges(({ sweep }) => sweep.value);
    for (const [mesh, material, visible] of before) {
      mesh.material = material;
      mesh.visible = visible;
    }
  }

  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as Material).dispose();
    this.plate.dispose();
  }
}
