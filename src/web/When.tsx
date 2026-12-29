import { formatMoment } from '../core/format.ts';
import type { CheckUp } from '../core/records.ts';
import { engineText } from '../core/report.ts';
import { at, type OfCar } from './actions.ts';
import { Arrow } from './parts.tsx';
import { goInstead, keyOf, link } from './route.ts';
import type { Shown } from './shown.ts';

type Of = Pick<OfCar, 'now' | 'demo'> & { shown: Shown };

/** When the check-up was made, with the way to the ones before and after it. */
export function When({ shown: { checkUp, index }, ...shared }: Of) {
  const { checkUps } = shared.now;
  const turn = (by: number, name: string) => {
    const next = checkUps[index + by];
    return (
      // At either end it stays where it is, so nobody loses their place on the keyboard.
      <button type="button" aria-label={name} title={name} aria-disabled={!next} onClick={() => next && goInstead(at(shared, { tab: 'readings', entry: keyOf(next) }))}>
        <Arrow to={by > 0 ? 'left' : 'right'} />
      </button>
    );
  };
  return (
    <div className="when">
      <p>
        <time dateTime={checkUp.at}>{formatMoment(checkUp.at)}</time>
        <span className="soft">{engineText(checkUp)}</span>
      </p>
      {checkUps.length > 1 && (
        <div className="stepper" role="group" aria-label="Check-ups">
          {turn(1, 'Older check-up')}
          {turn(-1, 'Newer check-up')}
        </div>
      )}
    </div>
  );
}

/** Says so where somebody could take an old check-up for the newest one. */
export function Older({ shown: { checkUp, index }, ...shared }: Of) {
  if (index === 0) return null;
  return (
    <p className="older">
      You’re looking at {dayOf(checkUp)}.{' '}
      <a className="quiet" href={link(at(shared, { tab: 'readings' }))}>
        Go to the latest
      </a>
    </p>
  );
}

const dayOf = ({ at: moment }: CheckUp) => {
  const day = new Date(moment);
  return day.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(day.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};
