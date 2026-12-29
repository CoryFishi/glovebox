import type { Looks } from '../../core/looks.ts';
import type { PlaceId } from '../../core/places.ts';
import { pointsAt } from '../scene.ts';
import { takeInto } from './go-on.ts';

export interface Pick {
  id: string;
  name: string;
  /** Lights up while it is pointed at. */
  places?: readonly PlaceId[];
}

interface Props {
  label: string;
  looks: Looks;
  options: readonly Pick[];
  onPick: (id: string) => void;
}

/** Likely answers right after a field, each one tap away. */
export function Picks({ label, looks, options, onPick }: Props) {
  if (options.length === 0) return null;
  return (
    <div className="log-picks" role="group" aria-label={label}>
      <span className="soft">{label}</span>
      {options.map(({ id, name, places = [] }) => (
        <button type="button" key={id} className="quiet" onClick={({ currentTarget }) => takeInto(currentTarget.parentElement?.previousElementSibling, () => onPick(id))} {...pointsAt(looks, places)}>
          {name}
        </button>
      ))}
    </div>
  );
}
