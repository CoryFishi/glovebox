import type { CarLayout, Vec3 } from '@caruspex/xray/layout';
import { F, Kit } from '@caruspex/xray/parts/kit';
import { boxOf, piece, type Piece } from './mesh.ts';
import { facing, plus, unit } from './site.ts';

/** How steeply Caruspex's column falls where it ends. */
const FALL = 0.63;
/** Where the shaft reaches the rack: that far out it gets past the gearbox and the drive shaft of every engine. */
const OUT = 0.389;

/** Two forks at right angles and the cross between them, one shaft from `from`, the other one towards `to`. */
function joint(k: Kit, at: Vec3, from: Vec3, to: Vec3) {
  const fork = () => {
    k.finish(F.Steel).with([0, -0.027, 0], () => k.cyl(0.0165, 0.022, 'y'));
    for (const x of [-0.0145, 0.0145]) k.with([x, -0.005, 0], () => k.box(0.006, 0.034, 0.021, 0.002));
    k.with([0, -0.027, 0.015], () => k.bolt(0.0055), [Math.PI / 2, 0, 0]);
  };
  k.with(at, fork, facing(from));
  k.with(at, () => {
    fork();
    k.finish(F.Alu).cyl(0.0055, 0.037, 'x').cyl(0.0055, 0.037, 'z');
  }, facing(plus([0, 0, 0], to, -1), Math.PI / 2));
}

/** Caruspex's steering wheel has a column up to the bulkhead. This leads on from there to the rack. */
export function steeringShaft(column: Piece, layout: CarLayout, quality: number): Piece {
  const k = new Kit(quality);
  const down: Vec3 = [Math.cos(FALL), -Math.sin(FALL), 0];
  // The column ends in a round boot.
  const points = Array.from({ length: column.position.length / 3 }, (_, i) => [...column.position.subarray(3 * i, 3 * i + 3)] as Vec3);
  const far = ([x, y]: Vec3) => x * down[0] + y * down[1];
  const end = Math.max(...points.map(far));
  const { min, max } = boxOf({ position: Float32Array.from(points.filter((point) => far(point) > end - 0.0005).flat()) });
  const boot = min.map((low, axis) => (low + max[axis]!) / 2) as Vec3;

  const { center, radius } = layout.wheels.find((wheel) => wheel.front)!;
  const size = Math.min(1.25, Math.max(0.85, radius / 0.315));
  const rack: Vec3 = [center[0] - 0.112 * size - 0.008, center[1] - 0.056 * size, OUT];
  const back: Vec3 = [-Math.cos(0.38), Math.sin(0.38), 0];

  const [upper, lower] = [plus(boot, down, 0.052), plus(rack, back, 0.118)];
  const way = plus(lower, upper, -1);
  const long = Math.hypot(...way);
  k.finish(F.Steel).with(boot, () => k.with([0, 0.012, 0], () => k.cyl(0.0095, 0.024, 'y')), facing(down));
  joint(k, upper, down, unit(way));
  k.finish(F.Steel).with(upper, () => {
    k.with([0, 0.03 + long * 0.29, 0], () => k.cyl(0.0112, long * 0.58, 'y'));
    k.with([0, 0.03 + long * 0.58, 0], () => k.ring(0.0135, 0.008, 0.012, 'y'));
    k.finish(F.Alu).with([0, long * 0.68, 0], () => k.cyl(0.0085, long * 0.52, 'y'));
  }, facing(way));
  joint(k, lower, unit(way), plus([0, 0, 0], back, -1));
  k.with(rack, () => {
    k.finish(F.Alu).turn([[-0.008, 0], [-0.008, 0.022], [0, 0.025], [0.024, 0.025], [0.032, 0.022], [0.056, 0.0215], [0.061, 0.0255], [0.069, 0.0255], [0.072, 0.0215], [0.072, 0]], 'y');
    k.finish(F.Rubber).turn([[0.07, 0.019], [0.077, 0.0175], [0.081, 0.012], [0.081, 0]], 'y');
    k.finish(F.Steel).with([0, 0.092, 0], () => k.cyl(0.0088, 0.03, 'y'));
    for (const z of [-0.0225, 0.0225]) k.with([0, 0.069, z], () => k.bolt(0.0045));
  }, facing(back));
  return piece(k.build(), (own) => own, 'steering');
}
