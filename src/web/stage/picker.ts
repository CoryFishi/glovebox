import { Camera, Matrix4, NearestFilter, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { PARTS, type Part } from '../../core/parts.ts';
import type { Car } from './car.ts';
import type { Copy, Vec3 } from './model.ts';
import { axes, bounds, corners, frame, middleOf, toOutside, wayOut, worthOf, worthOfLight, type Angle, type Free } from './view.ts';

const LARGEST = 31;

/** From where parts are looked for: all around the car, from low and from above. */
const TURNS = Array.from({ length: 12 }, (_, i) => ((i * 30 - 165) * Math.PI) / 180);
const RISES = [0.2, 0.58];
const TILE = 44;

/** Finds out which part is where by drawing each in a color of its own. */
export class Picker {
  private readonly renderer: WebGLRenderer;
  private readonly spot = new WebGLRenderTarget(LARGEST, LARGEST, { minFilter: NearestFilter, magFilter: NearestFilter });
  private readonly around = new WebGLRenderTarget(TILE * TURNS.length, TILE * RISES.length, { minFilter: NearestFilter, magFilter: NearestFilter });
  private readonly camera = new Camera();
  private readonly known = new Map<string, Angle>();

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.camera.matrixAutoUpdate = false;
  }

  /** `only` leaves everything else away. */
  private draw(car: Car, target: WebGLRenderTarget, glass: boolean, only?: ReadonlySet<Part>): void {
    const { renderer } = this;
    car.identified(glass, only, () => {
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(target);
      renderer.render(car.group, this.camera);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(1);
    });
  }

  /** The part closest to a place on the canvas, at most `reach` pixels away. Only what is really seen counts. */
  async at(car: Car, view: Camera, x: number, y: number, reach: number, width: number, height: number): Promise<{ part?: Part; floor?: boolean }> {
    const size = Math.min(LARGEST, 2 * reach + 1);
    const { camera, spot } = this;
    const glass = car.glass.goal === 1;
    // The whole picture, moved and stretched until only the place around the pointer is left.
    const [across, up] = [(2 * x) / width - 1, 1 - (2 * y) / height];
    const [wide, high] = [width / size, height / size];
    camera.matrix.copy(view.matrix);
    camera.matrixWorldNeedsUpdate = true;
    camera.projectionMatrix.copy(view.projectionMatrix).premultiply(new Matrix4().set(wide, 0, 0, -across * wide, 0, high, 0, -up * high, 0, 0, 1, 0, 0, 0, 0, 1));
    spot.viewport.set(0, 0, size, size);
    this.draw(car, spot, glass);
    const pixels = new Uint8Array(size * size * 4);
    await this.renderer.readRenderTargetPixelsAsync(spot, 0, 0, size, size, pixels);
    let nearest = Infinity;
    let found: Part | undefined;
    const middle = (size - 1) / 2;
    for (let i = 0; i < size * size; i++) {
      if (pixels[4 * i + 3] === 0) continue;
      const part = PARTS[pixels[4 * i]!];
      const off = Math.hypot((i % size) - middle, Math.floor(i / size) - middle);
      if (part && off < nearest) [nearest, found] = [off, part];
    }
    if (found) return { part: found };
    // Glass with nothing behind it is as good as the empty floor. Paint isn't.
    return { floor: glass || pixels[4 * (middle * size + middle) + 3] === 0 };
  }

  /** The side these copies of parts are seen best from: in glass, on the closed car, or as light, which comes through everything. */
  best(car: Car, parts: readonly Part[], copies: readonly Copy[], how: 'glass' | 'closed' | 'light'): Angle {
    const box = bounds(copies);
    const middle = middleOf(box);
    const key = `${car.key}:${parts.join()}:${middle.map((value) => value.toFixed(1)).join()}:${how}`;
    const known = this.known.get(key);
    if (known) return known;
    const { renderer, camera, around } = this;
    const { length, width } = car.outside.shape.size;
    const half = middle.map((at, axis) => Math.max(0.3, box.max[axis]! - at)) as Vec3;
    const points = corners([middle[0] - half[0], middle[1] - half[1], middle[2] - half[2]], [middle[0] + half[0], middle[1] + half[1], middle[2] + half[2]]);
    const free: Free = { left: 0, top: 0, width: TILE, height: TILE };
    const lens = TILE * 2.6;
    const angles = RISES.flatMap((rise) => TURNS.map((turn) => ({ turn, rise })));
    const eyes = angles.map((angle) => frame(points, angle, free, free, lens));
    const wanted = new Set(parts.map((part) => PARTS.indexOf(part)));
    /** How much of the parts there is to see from each angle. */
    const count = (only?: ReadonlySet<Part>) => {
      around.scissorTest = true;
      angles.forEach((angle, i) => {
        const { at, far } = eyes[i]!;
        const { right, up, back } = axes(angle);
        const eye = at.map((value, axis) => value + back[axis]! * far) as Vec3;
        camera.matrix.set(right[0], up[0], back[0], eye[0], right[1], up[1], back[1], eye[1], right[2], up[2], back[2], eye[2] + car.group.position.z, 0, 0, 0, 1);
        camera.matrixWorldNeedsUpdate = true;
        const edge = (0.35 * TILE) / 2 / lens;
        camera.projectionMatrix.makePerspective(-edge, edge, edge, -edge, 0.35, 40);
        const [x, y] = [(i % TURNS.length) * TILE, Math.floor(i / TURNS.length) * TILE];
        around.viewport.set(x, y, TILE, TILE);
        around.scissor.set(x, y, TILE, TILE);
        this.draw(car, around, how === 'glass', only);
      });
      const pixels = new Uint8Array(around.width * around.height * 4);
      renderer.readRenderTargetPixels(around, 0, 0, around.width, around.height, pixels);
      const seen = angles.map(() => 0);
      for (let i = 0; i < around.width * around.height; i++) {
        if (pixels[4 * i + 3] === 0 || !wanted.has(pixels[4 * i]!)) continue;
        seen[Math.floor((i % around.width) / TILE) + TURNS.length * Math.floor(Math.floor(i / around.width) / TILE)]! += 1;
      }
      return seen;
    };
    const alone = count(new Set(parts));
    const seen = how === 'light' ? [] : count();
    const outward = wayOut(middle, length, width);
    let best = { worth: 0, angle: { turn: outward, rise: 0.3 } };
    angles.forEach((angle, i) => {
      const worth = how === 'light' ? worthOfLight(angle, alone[i]! * eyes[i]!.far ** 2, toOutside(middle, angle.turn, length, width)) : worthOf(angle, seen[i]!, alone[i]!, outward);
      if (worth > best.worth) best = { worth, angle };
    });
    this.known.set(key, best.angle);
    return best.angle;
  }

  dispose(): void {
    this.spot.dispose();
    this.around.dispose();
  }
}
