import { bodyInput } from '@caruspex/xray/body/input';
import type { CarLayout } from '@caruspex/xray/layout';
import type { Vec3 } from '../../src/web/stage/model.ts';
import { carSurface } from './body/surface.ts';
import type { Piece } from './mesh.ts';

/** Heights below this stay as they are: the axles and everything under the floor. */
const FLOOR = 0.45;

export interface Fit {
  /** Where a point under the hood ends up. */
  lower: (point: Vec3) => Vec3;
  /** How much of the height above FLOOR is left, 1 for all. */
  share: number;
  /** Presses into the body what still looks out of it. */
  inside: (piece: Piece, room?: number) => Piece;
  lowered: (piece: Piece) => Piece;
}

/**
 * Caruspex builds engines of one height into cars of every height. This
 * lowers what is under the hood until the hood closes over it.
 */
export function fitOf(layout: CarLayout, pieces: Piece[]): Fit {
  const { f, cowl, cab } = carSurface(bodyInput(layout));
  const out = (x: number, y: number, z: number) => f(x, y, Math.abs(z));
  // The dashboard stays where it is, everything in front of the bulkhead moves.
  const front = (x: number) => Math.min(1, Math.max(0, (x - cowl + 0.3) / 0.25));
  let share = 1;
  for (const { position, part } of pieces) {
    if (part === 'wiring') continue;
    for (let i = 0; i < position.length; i += 3) {
      const [x, y, z] = [position[i]!, position[i + 1]!, position[i + 2]!];
      if (front(x) < 1 || y <= FLOOR || out(x, y, z) < -0.03) continue;
      let [low, high] = [FLOOR, y];
      while (high - low > 0.002) {
        const middle = (low + high) / 2;
        if (out(x, middle, z) < -0.03) low = middle;
        else high = middle;
      }
      share = Math.min(share, (low - FLOOR) / (y - FLOOR));
    }
  }
  share = Math.max(0.72, share);
  const at = (x: number) => 1 - front(x) * (1 - share);
  const lower = ([x, y, z]: Vec3): Vec3 => [x, y > FLOOR ? FLOOR + (y - FLOOR) * at(x) : y, z];
  const lowered = (piece: Piece): Piece => {
    const [position, normal] = [Float32Array.from(piece.position), Float32Array.from(piece.normal)];
    for (let i = 0; i < position.length; i += 3) {
      const [x, y, z] = [position[i]!, position[i + 1]!, position[i + 2]!];
      if (y <= FLOOR || front(x) === 0) continue;
      position[i + 1] = lower([x, y, z])[1];
      const up = normal[i + 1]! / at(x);
      const length = Math.hypot(normal[i]!, up, normal[i + 2]!) || 1;
      normal.set([normal[i]! / length, up / length, normal[i + 2]! / length], i);
    }
    return { ...piece, position, normal };
  };
  const inside = (piece: Piece, room = 0.02): Piece => {
    const position = Float32Array.from(piece.position);
    for (let i = 0; i < position.length; i += 3) {
      let [x, y, z] = [position[i]!, position[i + 1]!, position[i + 2]!];
      // Under the floor there is no body to stay inside of, and behind the cab of a pickup neither.
      if (y < FLOOR || (cab && x < cowl)) continue;
      for (let round = 0; round < 8; round++) {
        const away = out(x, y, z) + room;
        if (away <= 0) break;
        const step = 0.004;
        const slope = [out(x + step, y, z) - out(x - step, y, z), out(x, y + step, z) - out(x, y - step, z), out(x, y, z + step) - out(x, y, z - step)].map((d) => d / (2 * step));
        const size = Math.hypot(...slope) || 1;
        [x, y, z] = [x - (away * slope[0]!) / size / Math.max(0.5, size), y - (away * slope[1]!) / size / Math.max(0.5, size), z - (away * slope[2]!) / size / Math.max(0.5, size)];
      }
      position.set([x, y, z], i);
    }
    return { ...piece, position };
  };
  return { lower, share, inside, lowered };
}
