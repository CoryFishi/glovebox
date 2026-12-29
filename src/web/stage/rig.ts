import type { Vec3 } from './model.ts';
import { Glide } from './motion.ts';
import { add, axes, frame, lensFor, project, rayAt, shortWay, type Angle, type Eye, type Free } from './view.ts';

/** What the camera should show. */
export interface Aim {
  /** Everything that has to be in the picture. */
  points: readonly Vec3[];
  /** The side it is best seen from. */
  angle: Angle;
  /** Where on the canvas. */
  free: Free;
}

/** Radians for each pixel of a drag. */
const TURN = 0.0052;
const RISE = 0.0032;
const LOWEST = 0.03;
const HIGHEST = 1.08;
/** The camera keeps this much away from the paint, in metres. */
const CLOSEST = 1.3;
const FARTHEST = Math.log(1.35);

/** In seconds: a journey to another view, following a hand, and running out after it lets go. */
const JOURNEY = 1.3;
const HAND = 0.14;
const THROW = 0.9;

const range = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The camera: it glides to what it should show, and can be turned and moved by hand. */
export class Rig {
  /** The whole canvas without what the interface covers. */
  area: Free = { left: 0, top: 0, width: 1, height: 1 };
  /** Whether somebody has turned the car away from the view it had by itself. */
  moved = false;

  private aim: Aim | null = null;
  private readonly turn = new Glide(0);
  private readonly rise = new Glide(0);
  /** Logarithms, so near and far feel the same. */
  private readonly zoom = new Glide(0);
  private readonly far = new Glide(2);
  private readonly at = [new Glide(0), new Glide(0), new Glide(0)] as const;
  /** Where the middle of the picture went because someone zoomed in on another place. */
  private shift: Vec3 = [0, 0, 0];
  private pace = JOURNEY;
  private travels = false;

  get angle(): Angle {
    return { turn: this.turn.value, rise: this.rise.value };
  }
  get eye(): Eye {
    return { at: [this.at[0].value, this.at[1].value, this.at[2].value], far: Math.exp(this.far.value) };
  }
  get lens(): number {
    return lensFor(this.area);
  }
  /** Where the camera itself is. */
  get position(): Vec3 {
    const { at, far } = this.eye;
    return add(at, axes(this.angle).back, far);
  }

  /** Another view. `keep` leaves the angle as it is, `jump` is there at once. */
  show(aim: Aim, { keep = false, jump = false } = {}): void {
    const first = !this.aim;
    this.aim = aim;
    this.travels = true;
    if (!keep) this.home();
    if (jump || first) {
      for (const one of [this.turn, this.rise, this.zoom]) one.jump(one.goal);
      this.follow();
      for (const one of [this.far, ...this.at]) one.jump(one.goal);
      this.travels = false;
    }
  }

  /** What should be seen has changed a little, but not the view. Whoever has turned the car keeps their angle. */
  adjust(aim: Aim): void {
    const before = this.aim?.angle;
    this.aim = aim;
    if (!this.moved && before && (before.turn !== aim.angle.turn || before.rise !== aim.angle.rise)) this.home();
  }

  /** Back to where the view began. */
  home(): void {
    if (!this.aim) return;
    const { turn, rise } = this.aim.angle;
    this.turn.goal = shortWay(turn, this.turn.value);
    this.rise.goal = rise;
    this.zoom.goal = 0;
    this.shift = [0, 0, 0];
    this.moved = false;
    this.travels = true;
    this.pace = JOURNEY;
  }

  /** Goes back to an angle someone had chosen before. */
  back({ turn, rise }: Angle): void {
    this.turn.goal = shortWay(turn, this.turn.value);
    this.rise.goal = rise;
    this.moved = true;
  }

  /** By pixels of a drag, or by keys. */
  drag(across: number, down: number, pace = HAND): void {
    this.turn.goal -= across * TURN;
    this.rise.goal = range(this.rise.goal + down * RISE, LOWEST, HIGHEST);
    this.pace = pace;
    this.moved = true;
  }

  /** Lets go of the car while it turns, in pixels a second. */
  release(across: number, down: number): void {
    this.drag(range(across, -2600, 2600) * 0.17, range(down, -1500, 1500) * 0.1, THROW);
  }

  /** Below 1 is closer. The place under the pointer stays where it is. */
  zoomBy(factor: number, x: number, y: number): void {
    if (!this.aim) return;
    const { points } = this.aim;
    const fit = this.fit();
    const { right, up, back } = axes(this.angle);
    // Up to the paint, not to the middle of the car.
    const front = Math.max(...points.map((point) => add(point, fit.at, -1).reduce((sum, value, axis) => sum + value * back[axis]!, 0)));
    const before = Math.exp(this.zoom.goal);
    this.zoom.goal = range(this.zoom.goal + Math.log(factor), Math.min(0, Math.log((front + CLOSEST) / fit.far)), FARTHEST);
    const after = Math.exp(this.zoom.goal);
    if (after < before) {
      const metres = (fit.far * (before - after)) / this.lens;
      const { left, top, width, height } = this.area;
      const shift = add(add(this.shift, right, (x - left - width / 2) * metres), up, -(y - top - height / 2) * metres);
      // The middle of the picture stays in the car.
      this.shift = shift.map((value, axis) => {
        const all = points.map((point) => point[axis]! - fit.at[axis]!);
        return range(value, Math.min(0, ...all) * 0.9, Math.max(0, ...all) * 0.9);
      }) as Vec3;
    } else if (before < 1) {
      const left = Math.max(0, (1 - after) / (1 - before));
      this.shift = this.shift.map((value) => value * left) as Vec3;
    }
    this.pace = Math.max(this.pace === JOURNEY ? HAND : this.pace, 0.3);
    this.moved = true;
  }

  private fit(): Eye {
    const { points, free } = this.aim!;
    return frame(points, this.angle, free, this.area, this.lens);
  }

  private follow(): void {
    const { at, far } = this.fit();
    this.far.goal = Math.log(far) + this.zoom.value;
    this.at.forEach((one, axis) => (one.goal = at[axis]! + this.shift[axis]!));
  }

  step(dt: number, still: boolean): boolean {
    if (!this.aim) return false;
    const pace = still ? 0 : this.pace;
    let moves = this.turn.step(dt, pace);
    moves = this.rise.step(dt, pace) || moves;
    moves = this.zoom.step(dt, still ? 0 : Math.min(pace, 0.35)) || moves;
    this.follow();
    const behind = still ? 0 : this.travels ? JOURNEY : HAND;
    let arrives = true;
    for (const one of [this.far, ...this.at]) {
      if (!one.step(dt, behind)) continue;
      moves = true;
      if (Math.abs(one.value - one.goal) > 0.004) arrives = false;
    }
    if (arrives) this.travels = false;
    return moves;
  }

  /** Where a place in the bay is on the canvas, in CSS pixels, and its distance. */
  see(point: Vec3): [x: number, y: number, far: number] {
    return project(point, this.angle, this.eye, this.area, this.lens);
  }

  ray(x: number, y: number): { from: Vec3; to: Vec3 } {
    return rayAt(x, y, this.angle, this.eye, this.area, this.lens);
  }
}
