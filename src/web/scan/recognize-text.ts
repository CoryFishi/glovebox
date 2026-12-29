import { LETTERS } from './recognize-letters.ts';

/** Makes text of what a network says about a line of print. */

/** The network looks at a line in steps of so many dots. */
export const STEP = 8;

/** The first kind stands for 'nothing new here', the last for a space. */
const KINDS = ['', ...LETTERS, ' '];

export interface Sign {
  text: string;
  /** How sure the network is of it, from 0 to 1. */
  sure: number;
  /** At which step it stands. */
  at: number;
}

/**
 * For each step, `output` has how likely each kind is. A wide letter stays the likeliest for several steps, and two of the
 * same letter have 'nothing new' in between.
 */
export function signsIn(output: Float32Array): Sign[] {
  const steps = Math.floor(output.length / KINDS.length);
  const likely = (step: number, kind = 0) => output[step * KINDS.length + kind]!;
  const signs: { kind: number; sure: number; at: number }[] = [];
  let before = 0;
  for (let step = 0; step < steps; step++) {
    let best = 0;
    for (let kind = 1; kind < KINDS.length; kind++) if (likely(step, kind) > likely(step, best)) best = kind;
    const sure = likely(step, best);
    const last = signs.at(-1);
    if (best !== 0 && best !== before) signs.push({ kind: best, sure, at: step });
    else if (best !== 0 && last && sure > last.sure) Object.assign(last, { sure, at: step });
    before = best;
  }
  return signs.map(({ kind, sure, at }, index) => {
    const [last, next] = [signs[index - 1], signs[index + 1]];
    // It also has to be sure that there is nothing else next to it, like the point in 18.50.
    let clear = 1;
    for (let step = last ? Math.ceil((last.at + at) / 2) : 0; step < (next ? (at + next.at) / 2 : steps); step++) {
      if (step === at) continue;
      const other = step < at ? last : next;
      clear = Math.min(clear, likely(step) + likely(step, kind) + (other && other.kind !== kind ? likely(step, other.kind) : 0));
    }
    return { text: KINDS[kind]!, sure: sure * clear, at };
  });
}

/** `sure` is how likely all of it is right. A space only counts where it can be a point that got lost. */
export function textOf(signs: readonly Sign[]): { text: string; sure: number } {
  const said = signs.map((sign) => sign.text);
  const text = said.join('').replace(/ +/g, ' ').trim();
  return { text, sure: signs.reduce((product, sign, at) => product * (sign.text !== ' ' || canBePoint(said, at) ? sign.sure : 1), text ? 1 : 0) };
}

/** Between two digits, but not next to a day or a time: '10/12/2026 4:41'. */
function canBePoint(said: readonly string[], at: number): boolean {
  if (!/\d/.test(said[at - 1] ?? '') || !/\d/.test(said[at + 1] ?? '')) return false;
  const [before, after] = [said.slice(0, at).join('').split(' ').at(-1)!, said.slice(at + 1).join('').split(' ')[0]!];
  return !/[/:]/.test(before + after);
}
