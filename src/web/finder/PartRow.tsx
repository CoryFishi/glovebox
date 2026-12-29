import type { ReactNode } from 'react';
import { fitsOf, saidOf, type Fit, type Said } from '../../core/finder/fits.ts';
import { boughtSince, onList } from '../../core/finder/list.ts';
import type { Supply } from '../../core/finder/supplies.ts';
import { at, type OfCar } from '../actions.ts';
import { Arrow } from '../parts.tsx';
import { link } from '../route.ts';
import { pointsAt } from '../scene.ts';
import './finder.css';
import { dayText, putOn } from './shopping.ts';

/** What to read out at the counter, large, and what belongs to it. */
export const Says = ({ said }: { said: readonly Said[] }) =>
  said.map(({ large, small }) => (
    <span key={large + small} className="said">
      {large && <strong>{large}</strong>} {small && <span className="soft">{small}</span>}
    </span>
  ));

interface Props extends Pick<OfCar, 'now' | 'demo' | 'units'> {
  supply: Supply;
  /** What fits, where a job decides about it. */
  fits?: readonly Fit[];
  /** What to say about it instead. */
  said?: readonly Said[] | undefined;
  /** Why it stands here. */
  children?: ReactNode;
  /** What can be done with it, at the end of its line. */
  side?: ReactNode;
}

/** One part in a list with the class `part-rows`. It leads to its page. */
export function PartRow({ supply, fits, said, children, side, ...shared }: Props) {
  const { looks, care } = shared.now;
  return (
    <li>
      <a href={link(at(shared, { open: { is: 'part', id: supply.id } }))} {...pointsAt(looks, supply.places)}>
        <span className="part-name">{supply.name}</span>
        <Says said={said ?? saidOf(supply, fits ?? fitsOf(supply, care), shared.units)} />
        {children && <span className="soft">{children}</span>}
        {!side && <Arrow to="right" />}
      </a>
      {side && <span className="part-side">{side}</span>}
    </li>
  );
}

/** What has happened to a part already, or the way onto the list. */
export function Listed({ supply, job, ...shared }: OfCar & { supply: Supply; job?: string | undefined }) {
  if (onList(supply, shared.now)) return <span className="soft">On your list</span>;
  const bought = boughtSince(supply, shared.now);
  if (bought) return <span className="soft">Bought {dayText(bought, shared.now)}</span>;
  return <Add name={supply.name} onAdd={() => putOn(shared, [{ wanted: supply, job }])} />;
}

const toRow = (button: HTMLElement) => button.closest('li')?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });

/** The button is gone afterwards. The keyboard goes on from its row, or where `onLeave` takes it. */
export const Add = ({ name, onAdd, onLeave = toRow }: { name: string; onAdd: () => void; onLeave?: (button: HTMLElement) => void }) => (
  <button
    type="button"
    className="quiet add"
    aria-label={`Add to list: ${name}`}
    onClick={({ currentTarget }) => {
      onLeave(currentTarget);
      onAdd();
    }}
  >
    Add to list
  </button>
);
