import { useEffect, useRef, type RefObject } from 'react';
import { plateAmong, titleOf } from '../core/name.ts';
import type { CarNow } from '../core/now.ts';
import type { CarRecord } from '../core/records.ts';
import { Flag } from './parts.tsx';
import { link, type Route } from './route.ts';

interface Props {
  route: Route;
  /** `null` until they are loaded. */
  cars: CarNow[] | null;
  shown: CarRecord | undefined;
  /** How many papers need their owner. */
  waiting: number;
  bar: RefObject<HTMLElement | null>;
}

/** In the desktop app this is the window's title bar too. */
export function Bar({ route, cars, shown, waiting, bar }: Props) {
  const { demo, page } = route;
  const current = (is: boolean) => (is ? 'page' : undefined);
  const names = (cars ?? []).map(({ car }) => titleOf(car));

  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Brings the car's plate into view where they don't all fit. Only sideways, so the page itself stays put.
    const plate = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (plate) row.current?.scrollTo({ left: plate.offsetLeft - (row.current.clientWidth - plate.offsetWidth) / 2 });
  }, [shown?.id, page]);

  return (
    <header className="bar" ref={bar}>
      <a className="name" href={link({ demo, page: 'car' })}>
        Glovebox
      </a>
      <div className="plates" ref={row}>
        {cars && cars.length > 0 && (
          <nav aria-label="Cars">
            {cars.map(({ car, verdict }) => (
              <a key={car.id} className="plate" href={link({ demo, page: 'car', car: car.id })} aria-current={current(car.id === shown?.id)} title={car.name}>
                <span aria-hidden="true">{plateAmong(titleOf(car), names)}</span>
                <span className="hidden">{titleOf(car)}</span>
                {verdict.look && <span className="hidden">, needs a look</span>}
                {verdict.look && <Flag small />}
              </a>
            ))}
          </nav>
        )}
        {!demo && cars && cars.length > 0 && (
          <a className="more add-car" href={link({ demo, page: 'add' })} aria-current={current(page === 'add')}>
            Add a car
          </a>
        )}
      </div>
      {cars && (
        <a className="more papers-link" href={link({ demo, page: 'papers' })} aria-current={current(page === 'papers')}>
          <svg className="slip" viewBox="0 0 16 18" width="16" height="18" aria-hidden="true">
            <path d="M2 1.5h12v15l-3-2-3 2-3-2-3 2zM5 5.75h6M5 9.25h6" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span className="word">Receipts</span>
          {waiting > 0 && (
            <>
              {' '}
              <span className="count" aria-hidden="true">
                {waiting}
              </span>
              <span className="hidden">, {waiting === 1 ? '1 needs you' : `${waiting} need you`}</span>
            </>
          )}
        </a>
      )}
      {!demo && cars && (
        <a className="more" href={link({ demo, page: 'data' })} aria-current={current(page === 'data')}>
          {cars.length > 0 ? 'Your data' : 'Bring your cars'}
        </a>
      )}
      {demo && (
        <aside className="pretend">
          <p>Pretend cars. Nothing is saved.</p>
          <a href={link({ demo: false, page: 'car' })}>Use your own car</a>
        </aside>
      )}
    </header>
  );
}
