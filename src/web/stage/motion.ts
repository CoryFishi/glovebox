/** Moves a number to its goal like a well damped spring: it starts softly, never overshoots and comes to rest there. */
export class Glide {
  value: number;
  goal: number;
  private speed = 0;

  constructor(value: number) {
    this.value = value;
    this.goal = value;
  }

  jump(value: number): void {
    this.value = value;
    this.goal = value;
    this.speed = 0;
  }

  /** `seconds` is about the time to get there. Says whether it still moves. `near` is close enough. */
  step(dt: number, seconds: number, near = 0.0005): boolean {
    const off = this.value - this.goal;
    if (seconds <= 0 || (Math.abs(off) < near && Math.abs(this.speed) * seconds < near * 4)) {
      this.jump(this.goal);
      return false;
    }
    const pull = 5 / seconds;
    const push = this.speed + pull * off;
    const left = Math.exp(-pull * dt);
    this.value = this.goal + (off + push * dt) * left;
    this.speed = (this.speed - push * pull * dt) * left;
    return true;
  }
}

/** Runs from 0 to 1 in a fixed time and back, softly at both ends. */
export class Sweep {
  private at = 0;
  private to = 0;

  get goal(): number {
    return this.to;
  }
  set goal(to: number) {
    this.to = to;
  }
  get value(): number {
    return this.at * this.at * (3 - 2 * this.at);
  }

  step(dt: number, seconds: number): boolean {
    if (this.at === this.to) return false;
    const most = seconds > 0 ? dt / seconds : 1;
    this.at += Math.max(-most, Math.min(most, this.to - this.at));
    return true;
  }
}

/** How finely the picture is drawn. */
export interface Level {
  /** The most pixels of the screen per CSS pixel. */
  ratio: number;
  /** The car mirrors itself in the floor. */
  mirror: boolean;
}

export const LEVELS: readonly Level[] = [
  { ratio: 2, mirror: true },
  { ratio: 1.25, mirror: true },
  { ratio: 1, mirror: false },
  { ratio: 0.7, mirror: false },
];

/**
 * Watches how long pictures take while something moves and goes a level down
 * when they come too slowly. If that doesn't help, the screen itself is slow
 * or something else keeps the computer busy, so it goes back and stops asking.
 */
export class Pace {
  level: number;
  private times: number[] = [];
  private before: number | null = null;
  private settled = false;

  constructor(level = 0) {
    this.level = level;
  }

  /** `ms` between two pictures in a row. Says whether the level has changed. */
  add(ms: number): boolean {
    // A long pause is a hidden window, not a slow picture.
    if (this.settled || ms > 500) return false;
    this.times.push(ms);
    if (this.times.length < 24) return false;
    const sorted = this.times.sort((a, b) => a - b);
    const usual = sorted[12]!;
    this.times = [];
    if (this.before !== null && usual > this.before * 0.85) {
      this.settled = true;
      this.level -= 1;
      return true;
    }
    if (usual < 24) {
      this.before = null;
      return false;
    }
    if (this.level >= LEVELS.length - 1) return false;
    this.before = usual;
    this.level += 1;
    return true;
  }
}
