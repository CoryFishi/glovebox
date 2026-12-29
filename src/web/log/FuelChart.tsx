import { useId, useState, type PointerEvent } from 'react';
import { formatOn } from '../../core/days.ts';
import { formatDistance, formatEconomy, type Units } from '../../core/format.ts';
import type { Leg } from '../../core/fuel.ts';
import { economyIn, nearest, plotOf } from './chart.ts';
import './sums.css';

interface Props {
  /** At least two, oldest first. */
  legs: readonly Leg[];
  /** Liters per kilometer over all of them, also those that are too old to be here. */
  usual: number;
  units: Units;
  today: string;
}

/** The fuel economy from tank to tank, with the last one in large type, or the one that is pointed at. */
export function FuelChart({ legs, usual, units, today }: Props) {
  const [pointed, setPointed] = useState<number | null>(null);
  const id = useId();
  const { points, lines, average } = plotOf(legs, usual, units);
  const index = Math.min(pointed ?? Infinity, legs.length - 1);
  const [leg, point] = [legs[index]!, points[index]!];
  const tell = (use: number) => formatEconomy(use, units);
  const day = (on: string) => (on.startsWith(today.slice(0, 4)) ? formatOn(on).replace(/, \d{4}$/, '') : formatOn(on.slice(0, 7)));

  const uses = legs.map(({ use }) => use).sort((a, b) => economyIn(a, units) - economyIn(b, units));

  function follow(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setPointed(nearest(points, ((event.clientX - left) / width) * 100));
  }
  return (
    <section className="log-chart" aria-labelledby={id}>
      <h2 className="hidden" id={id}>
        Fuel economy
      </h2>
      <p className="log-readout">
        <Economy use={leg.use} units={units} />
        <span className="soft">{pointed === null ? 'last tank' : day(leg.on)}</span>
      </p>
      <div className="log-plot" onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setPointed(null)}>
        {lines.map(({ value, y }) => (
          <span key={value} className="log-gridline" style={{ top: `${y}%` }}>
            {value}
          </span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="log-average" d={`M0 ${average}H100`} />
          <path className="log-curve" d={`M${points.map(({ x, y }) => `${x} ${y}`).join('L')}`} />
        </svg>
        {pointed !== null && <i className="log-crosshair" style={{ left: `${point.x}%` }} />}
        <i className="log-dot" style={{ left: `${point.x}%`, top: `${point.y}%` }} />
        <input
          type="range"
          aria-label="Fuel economy by tank"
          min={0}
          max={legs.length - 1}
          value={index}
          aria-valuetext={`${tell(leg.use)} on ${formatOn(leg.on)}, over ${formatDistance(leg.km, units)}`}
          onChange={({ target }) => setPointed(Number(target.value))}
          onFocus={() => setPointed(index)}
          onBlur={() => setPointed(null)}
        />
      </div>
      <p className="log-axis">
        <span>{day(legs[0]!.on)}</span>
        <span className="log-usual">average {economyIn(usual, units).toFixed(1)}</span>
        <span>{day(legs.at(-1)!.on)}</span>
      </p>
      <p className="hidden">
        The last {legs.length} tanks were between {tell(uses[0]!)} and {tell(uses.at(-1)!)}.
      </p>
    </section>
  );
}

/** '17.6' large and 'mpg' small */
export function Economy({ use, units }: { use: number; units: Units }) {
  const [number, ...unit] = formatEconomy(use, units).split(' ');
  return (
    <span className="log-figure">
      {number} <small>{unit.join(' ')}</small>
    </span>
  );
}
