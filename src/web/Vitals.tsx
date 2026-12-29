import { useMemo } from 'react';
import type { Units } from '../core/format.ts';
import type { Looks } from '../core/looks.ts';
import type { Part } from '../core/parts.ts';
import type { CheckUp } from '../core/records.ts';
import { comparableTo, shortMonth } from './measured.ts';
import { openReading } from './opening.ts';
import { Flag } from './parts.tsx';
import { usePartsOf, usePointing } from './pointing.ts';
import { vitalsOf } from './vital-signs.ts';
import './vitals.css';

export interface VitalsProps {
  checkUp: CheckUp;
  /** Newest first. */
  earlier: CheckUp[];
  looks: Looks;
  units: Units;
  /** Lights up what a value is about, `null` when the pointer leaves it. */
  onPoint: (parts: Part[] | null) => void;
  /** Opens all readings. */
  onOpen: () => void;
}

/** The few values that say most about the car, over the lower edge of the stage. */
export function Vitals({ checkUp, earlier, looks, units, onPoint, onOpen }: VitalsProps) {
  const vitals = useMemo(() => vitalsOf(checkUp, earlier, units), [checkUp, earlier, units]);
  const partsOf = usePartsOf(looks);
  const pointing = usePointing(onPoint);
  const before = comparableTo(checkUp, earlier);
  const since = before && ` since ${shortMonth(before.at, checkUp.at)}`;
  // Said once, it holds for the others too.
  const first = vitals.findIndex(({ moved }) => moved);

  if (vitals.length === 0) return null;
  return (
    <ul className="vitals" aria-label="At a glance">
      {vitals.map(({ id, name, number, unit, look, moved, usual }, index) => (
        <li key={name}>
          <button
            type="button"
            title="See all readings"
            onClick={() => {
              openReading(id);
              onOpen();
            }}
            {...pointing(partsOf(id))}
          >
            <span className="vital-name">
              {look && <Flag small />}
              {name}
              {look && <span className="hidden">, needs a look</span>}
            </span>{' '}
            <span className="vital-number" key={number}>
              {number}
              {/^[%°]$/.test(unit) ? '' : ' '}
              <small>{unit}</small>
            </span>{' '}
            {moved ? (
              <span className="vital-moved">
                {moved}
                <span className={index === first ? undefined : 'hidden'}>{since}</span>
              </span>
            ) : (
              usual && <span className="vital-moved">usual is {usual}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
