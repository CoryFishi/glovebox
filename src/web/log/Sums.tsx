import { useMemo } from 'react';
import { costsOf, type Costs } from '../../core/costs.ts';
import { formatMoney } from '../../core/format.ts';
import { averageUse, legsOf } from '../../core/fuel.ts';
import type { OfCar } from '../actions.ts';
import { currencyOf } from '../fields.tsx';
import { Arrow } from '../parts.tsx';
import { Economy, FuelChart } from './FuelChart.tsx';
import './sums.css';

/** More would lie too close together to point at one. */
const MOST = 12;
/** Fewer make no line. */
const LEAST = 3;

interface Props extends OfCar {
  /** Whether the earlier years are unfolded. */
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
}

/** What the car cost and how much fuel it takes, as far as the log knows. */
export function Sums({ now, units, isOpen, onOpen }: Props) {
  const { entries, care } = now;
  const costs = useMemo(() => costsOf(entries), [entries]);
  const legs = useMemo(() => legsOf(entries), [entries]);
  // Whoever paid in two currencies this year sees the one they pay with now.
  const newest = costs.find(({ year, currency }) => year === costs[0]?.year && currency === currencyOf(entries)) ?? costs[0];
  const others = costs.filter((of) => of !== newest);
  const [usual, last] = [averageUse(legs), legs.at(-1)];
  if (!newest && !last) return null;
  const hasChart = usual !== null && legs.length >= LEAST;
  return (
    <div className="log-sums" data-chart={hasChart || undefined}>
      {(newest || !hasChart) && (
        <section className="log-costs">
          <h2 className="hidden">{newest ? 'Costs' : 'Fuel economy'}</h2>
          <dl>
            {newest && newest.work > 0 && <Sum name={`Work in ${newest.year}`} value={whole(newest.work, newest)} />}
            {newest && newest.fuel > 0 && <Sum name={`Fuel in ${newest.year}`} value={whole(newest.fuel, newest)} />}
            {!hasChart && last && <Sum name="Last tank" value={<Economy use={last.use} units={units} />} />}
          </dl>
          {others.length > 0 && (
            <button type="button" className="log-unfold soft" aria-expanded={isOpen} onClick={() => onOpen(!isOpen)}>
              {others.every(({ year }) => year !== newest?.year) ? 'Earlier years' : 'Other costs'}
              <Arrow to="right" />
            </button>
          )}
        </section>
      )}
      {hasChart && <FuelChart legs={legs.slice(-MOST)} usual={usual} units={units} today={care.today} />}
      {isOpen && others.length > 0 && <Years costs={others} />}
    </div>
  );
}

const whole = (amount: number, { currency }: Pick<Costs, 'currency'>) => formatMoney({ amount: Math.round(amount), currency });

function Sum({ name, value }: { name: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="soft">{name}</dt>
      <dd className="log-figure">{value}</dd>
    </div>
  );
}

const PARTS = [
  ['work', 'Work'],
  ['fuel', 'Fuel'],
] as const;

function Years({ costs }: { costs: Costs[] }) {
  const parts = PARTS.filter(([part]) => costs.some((of) => of[part] > 0));
  return (
    <table className="log-years">
      <thead>
        <tr>
          <th scope="col">Year</th>
          {parts.map(([part, name]) => (
            <th key={part} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {costs.map((of) => (
          <tr key={of.year + of.currency}>
            <th scope="row">{of.year}</th>
            {parts.map(([part]) => (
              <td key={part}>{of[part] > 0 ? whole(of[part], of) : '–'}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
