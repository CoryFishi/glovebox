import { readName } from '../core/name.ts';
import type { CarNow } from '../core/now.ts';
import type { OfCar } from './actions.ts';
import { nextJob } from './NextUp.tsx';
import { Flag } from './parts.tsx';
import { link } from './route.ts';
import { useScene } from './scene.ts';

interface Props extends Pick<OfCar, 'demo' | 'units'> {
  cars: CarNow[];
}

/** All cars at once: which one needs a look, and what comes next for the others. */
export function Garage({ cars, ...shared }: Props) {
  useScene({});
  const look = cars.filter(({ verdict }) => verdict.look).length;
  return (
    <section className="page garage">
      <h1 tabIndex={-1}>Your cars</h1>
      {look > 0 && (
        <p className="verdict">
          <Flag />
          {look < cars.length ? `${look} of ${cars.length} ${look === 1 ? 'needs' : 'need'} a look` : look === 2 ? 'Both need a look' : 'All of them need a look'}
        </p>
      )}
      <ul className="rows">
        {cars.map((now) => (
          <li key={now.car.id}>
            <CarRow {...shared} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CarRow({ now, demo, units }: Pick<OfCar, 'now' | 'demo' | 'units'>) {
  const { car, verdict, suggestions, care } = now;
  const { year, make, model } = readName(car.name);
  const [first, ...others] = suggestions.filter(({ look }) => look);
  const next = suggestions.find(({ look }) => !look)?.title ?? nextJob(care, units);
  return (
    <a className="car-row" href={link({ demo, page: 'car', car: car.id })}>
      <span className="made">{[year, make].filter(Boolean).join(' ')} </span>
      <strong>{model}</strong>
      <span className="why">
        {verdict.look && <Flag small />}
        {first ? `${first.title}${others.length > 0 ? `, and ${others.length} more` : ''}` : verdict.text}
      </span>
      {next && <span className="soft">Next: {next}</span>}
    </a>
  );
}
