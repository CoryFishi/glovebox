/** A picture with one brightness for each of its dots. */
export interface Dots {
  data: Uint8Array;
  width: number;
  height: number;
}

/** A straight line with something brighter on one side of it. */
export interface Line {
  /** Where the bright side is. */
  angle: number;
  /** How far the line is from the middle of the picture in that direction. */
  off: number;
}

/** How far around a dot `calmed` looks. */
const REACH = 5;
/** How many degrees and dots are counted as the same line. */
const TURN = 2;
const WIDE = 2;
const TURNS = 360 / TURN;
/** How many lines are kept for each side of a sheet. */
const LINES = 8;

/** Each dot gets the middle brightness of those around it. Print and other small things vanish, and long edges stay sharp. */
export function calmed({ data, width, height }: Dots): Dots {
  const calm = new Uint8Array(data.length);
  const counts = new Uint16Array(256);
  for (let y = 0; y < height; y++) {
    counts.fill(0);
    let [middle, darker, all] = [0, 0, 0];
    const [top, low] = [Math.max(0, y - REACH) * width, Math.min(height - 1, y + REACH) * width];
    const count = (x: number, by: number) => {
      if (x < 0 || x >= width) return;
      for (let at = top + x; at <= low + x; at += width) {
        const value = data[at]!;
        counts[value]! += by;
        if (value < middle) darker += by;
        all += by;
      }
    };
    for (let x = 0; x < REACH; x++) count(x, 1);
    for (let x = 0; x < width; x++) {
      count(x + REACH, 1);
      count(x - REACH - 1, -1);
      while (darker > all / 2) darker -= counts[--middle]!;
      while (darker + counts[middle]! <= all / 2) darker += counts[middle++]!;
      calm[y * width + x] = middle;
    }
  }
  return { data: calm, width, height };
}

/** The clearest lines that could be the top, right, lower and left edge of something bright. */
export function linesIn(dots: Dots): [Line[], Line[], Line[], Line[]] {
  const offs = Math.ceil(Math.hypot(dots.width, dots.height) / WIDE) + 3;
  const votes = votesFor(dots, offs);
  return [90, 180, 270, 360].map((toward) => clearest(votes, offs, toward, Math.min(dots.width, dots.height) * 3)) as [Line[], Line[], Line[], Line[]];
}

/** Every dot on an edge votes for the lines it may lie on. */
function votesFor({ data, width, height }: Dots, offs: number): Float32Array {
  const votes = new Float32Array(TURNS * offs);
  const [cos, sin] = [Math.cos, Math.sin].map((of) => Float32Array.from({ length: TURNS }, (_, turn) => of((turn * TURN * Math.PI) / 180))) as [Float32Array, Float32Array];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const at = y * width + x;
      const [across, down] = [data[at + 2]! - data[at - 2]!, data[at + 2 * width]! - data[at - 2 * width]!];
      const steep = Math.hypot(across, down);
      if (steep < 8) continue;
      const toward = Math.round((Math.atan2(down, across) * 180) / Math.PI / TURN) + TURNS;
      for (let near = -3; near <= 3; near++) {
        const turn = (toward + near) % TURNS;
        votes[turn * offs + Math.round(((x - width / 2) * cos[turn]! + (y - height / 2) * sin[turn]!) / WIDE + offs / 2)]! += Math.min(steep, 60);
      }
    }
  }
  return votes;
}

function clearest(votes: Float32Array, offs: number, toward: number, least: number): Line[] {
  const lines: Line[] = [];
  while (lines.length < LINES) {
    let [most, turn, off] = [0, 0, 0];
    for (let near = -45 / TURN; near < 45 / TURN; near++) {
      const one = (Math.round(toward / TURN + near) + TURNS) % TURNS;
      for (let at = one * offs + 1; at < (one + 1) * offs - 1; at++) {
        const sum = votes[at]! + (votes[at - 1]! + votes[at + 1]!) / 2;
        if (sum > most) [most, turn, off] = [sum, one, at - one * offs];
      }
    }
    if (most < least) break;
    lines.push({ angle: (turn * TURN * Math.PI) / 180, off: (off - offs / 2) * WIDE });
    // Its neighbors are the same line once more.
    for (let near = -3; near <= 3; near++) {
      const one = (turn + near + TURNS) % TURNS;
      votes.fill(0, one * offs + Math.max(0, off - 3), one * offs + Math.min(offs, off + 4));
    }
  }
  return lines;
}
