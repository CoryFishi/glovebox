import { formatChange, formatReading, type Units } from '../core/format.ts';
import type { CheckUp } from '../core/records.ts';
import { comparableTo, cut, measuredIn, usualRange, type Measured } from './measured.ts';

/** Which few values say most about a car right now, and how they read at a glance. */

export interface Vital {
  /** The reading it stands for, or the one that weighs most in it. */
  id: string;
  name: string;
  number: string;
  unit: string;
  /** Outside its usual range. */
  look: boolean;
  /** Since the last check-up that compares: '+6.2', or 'steady'. `null` if there is none. */
  moved: string | null;
  /** 'up to 239 °F', for one that needs a look and has nothing to compare with. */
  usual: string | null;
}

const MOST = 5;

/** What to show if nothing stands out. */
const USUALLY = ['coolant', 'voltage', 'correction', 'rpm', 'hybrid_battery'];

/** The names in the list of readings are longer, because more of them stand side by side. */
const NAMES: Record<string, string> = {
  correction: 'Fuel correction',
  coolant: 'Coolant',
  hybrid_battery: 'Hybrid battery',
  throttle: 'Throttle',
  manifold_pressure: 'Intake pressure',
  lambda_1: 'Mixture',
};

/** Both trims of a bank are one correction, and both voltages are one system. */
const kindOf = (id: string) => (id.includes('_trim_') ? 'correction' : id === 'plug_voltage' ? 'voltage' : id);

export function vitalsOf(checkUp: CheckUp, earlier: CheckUp[], units: Units): Vital[] {
  const measured = measuredIn(checkUp, earlier, units).filter(({ now, swings }) => now && !swings);
  const unusual = measured.filter(({ unusual }) => unusual);
  const changed = measured.filter(({ change }) => change);
  const kinds = new Set([...unusual, ...changed].map(({ id }) => kindOf(id)).concat(USUALLY));
  const find = (id: string) => measured.find((row) => row.id === id);

  return [...kinds]
    .flatMap((kind): Vital | [] => {
      if (kind === 'correction') return correctionOf(checkUp, earlier, measured, units) ?? [];
      const row = find(kind) ?? (kind === 'voltage' ? find('plug_voltage') : undefined);
      // An engine that stands still has no idle worth showing.
      if (!row?.now || (kind === 'rpm' && checkUp.engine === 'off')) return [];
      const [number, unit] = cut(formatReading(row.id, row.now.average, row.unit, units));
      const look = unusual.some(({ id }) => kindOf(id) === kind);
      return {
        id: row.id,
        name: kind === 'rpm' && checkUp.engine === 'idling' ? 'Idle' : kind === 'voltage' ? '12-volt system' : (NAMES[kind] ?? row.name),
        number,
        unit,
        look,
        moved: row.before && row.limit ? movedBy(row.before.average, row.now.average, row, row.limit, units) : null,
        usual: look ? usualRange(row, units) : null,
      };
    })
    .slice(0, MOST);
}

/** Less than a quarter of what counts as a change is scatter, as in compare.ts. */
function movedBy(before: number, now: number, { id, unit }: Pick<Measured, 'id' | 'unit'>, limit: number, units: Units): string {
  if (Math.abs(now - before) < limit / 4) return 'steady';
  const [difference] = cut(formatChange(id, before, now, unit, units));
  return difference === 'same' ? 'steady' : difference;
}

/** Long and short term added up, on the side of the engine that needs more of it. The rule in compare.ts adds them up too. */
function correctionOf(checkUp: CheckUp, earlier: CheckUp[], measured: Measured[], units: Units): Vital | null {
  if (checkUp.engine === 'off') return null;
  const before = comparableTo(checkUp, earlier);
  const total = ({ readings }: CheckUp, bank: number) => {
    const long = readings[`long_trim_${bank}`]?.average;
    return long === undefined ? null : long + (readings[`short_trim_${bank}`]?.average ?? 0);
  };
  const [worst] = [1, 2]
    .flatMap((bank) => {
      const now = total(checkUp, bank);
      return now === null ? [] : [{ bank, now }];
    })
    .sort((a, b) => Math.abs(b.now) - Math.abs(a.now));
  if (!worst) return null;
  const rows = measured.filter(({ id }) => id === `long_trim_${worst.bank}` || id === `short_trim_${worst.bank}`);
  const row = rows.find(({ unusual }) => unusual) ?? rows[0];
  if (!row) return null;
  const then = before ? total(before, worst.bank) : null;
  const [number, unit] = cut(formatReading(row.id, worst.now, '%', units));
  const look = rows.some(({ unusual }) => unusual);
  return {
    id: row.id,
    name: 'Fuel correction',
    number,
    unit,
    look,
    moved: then !== null && row.limit ? movedBy(then, worst.now, row, row.limit, units) : null,
    usual: look ? usualRange(row, units) : null,
  };
}
