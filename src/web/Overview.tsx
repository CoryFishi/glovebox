import { useEffect, useState, type ReactNode } from 'react';
import { codesOf, findingsOf, untold } from '../core/compare.ts';
import { dayOf, formatOn } from '../core/days.ts';
import type { SystemId, SystemNow } from '../core/places.ts';
import type { Suggestion } from '../core/suggestions.ts';
import { listed } from '../core/words.ts';
import { at, type OfCar } from './actions.ts';
import { CarView } from './CarView.tsx';
import { jobMarks, urgentMarks } from './marks.ts';
import { NextUp } from './NextUp.tsx';
import { Sign } from './parts.tsx';
import { link } from './route.ts';
import { lit, pointsAt, together, whileOn } from './scene.ts';
import type { Shown } from './shown.ts';
import type { Mark } from './stage/Stage.tsx';

interface Props extends OfCar {
  /** The newest check-up. */
  shown: Shown | undefined;
  /** The few most important values, where they don't stand over the picture. */
  vitals: ReactNode;
  /** Whether that check-up ran a moment ago. The car is still in glass then, and what was found comes one after another. */
  greets: boolean;
}

export function Overview({ shown, vitals, greets, ...shared }: Props) {
  const { looks, suggestions, entries } = shared.now;
  const told = useOneByOne(suggestions.filter(({ look }) => look).length, greets);
  const soFar = told === Infinity ? suggestions : suggestions.filter(({ look }) => look).slice(0, told);
  const [row, setRow] = useState<Suggestion | null>(null);
  /** The system whose places are unfolded, and the one that is being pointed at. */
  const [system, setSystem] = useState<SystemId | null>(null);
  const [hinted, setHinted] = useState<SystemNow | null>(null);

  const unfolded = shown?.systems.find(({ id }) => id === system);
  const urgent = urgentMarks(soFar, looks);
  // A car that was only just added stands there in its paint, to see if it looks right.
  const jobs = entries.length > 0 ? jobMarks(soFar, looks) : [];
  const markOf = ({ id, name, places }: SystemNow): Mark => ({ id: `system ${id}`, parts: places.flatMap(({ parts }) => parts), label: name, tone: 'neutral' });
  const light = (named: boolean): Mark[] => {
    if (row?.look) return urgent.filter(({ number }) => number === String(suggestions.indexOf(row) + 1));
    if (row && row.places.length > 0) return lit(looks, row.places);
    const other = hinted && hinted !== unfolded ? [markOf(hinted)] : [];
    if (unfolded) return together([...urgent, ...other, ...(named ? lit(looks, unfolded.places.map(({ id }) => id)) : []), markOf(unfolded)]);
    return together([...urgent, ...other, ...(named && other.length === 0 ? jobs : [])]);
  };

  return (
    <>
      <CarView {...shared} glass={greets} marks={light(true)} fewer={light(false)} onPickMark={(id) => id.startsWith('system ') && setSystem(id.slice(7) as SystemId)} />
      <NextUp {...shared} suggestions={soFar} onRow={setRow} />
      {shown && <LastCheckUp {...shared} shown={shown} vitals={vitals} greets={greets} unfolded={unfolded} onUnfold={setSystem} onPoint={setHinted} />}
    </>
  );
}

interface LastProps extends OfCar {
  shown: Shown;
  vitals: ReactNode;
  greets: boolean;
  unfolded: SystemNow | undefined;
  onUnfold: (system: SystemId | null) => void;
  onPoint: (system: SystemNow | null) => void;
}

function LastCheckUp({ shown: { checkUp, earlier, systems, problems }, vitals, greets, unfolded, onUnfold, onPoint, ...shared }: LastProps) {
  const { looks } = shared.now;
  const missing = untold(checkUp);
  const quiet = missing.length === 0 && codesOf(checkUp).size === 0 && problems.length === 0;
  // What needs a look is already told above, with its place in the car.
  const changes = findingsOf(checkUp, earlier, shared.units).filter(({ look }) => !look);
  const said = [quiet && 'no trouble codes', changes.length > 0 && `${changes.length === 1 ? 'one change' : `${changes.length} changes`} since the one before`].filter(Boolean);
  return (
    <section className="last">
      <h2>Last check-up</h2>
      <p>
        <a className="quiet" href={link(at(shared, { tab: 'readings' }))}>
          {formatOn(dayOf(checkUp.at))}
        </a>
        {said.length > 0 && `: ${said.join(', ')}.`}
      </p>
      {missing.length > 0 && <p>The car didn’t answer when asked for its {listed(missing)} codes, so there may be some.</p>}
      {vitals}
      {greets && changes.length > 0 && (
        <ul className="changes">
          {changes.map(({ text }) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      <ul className="systems">
        {alike(systems).map((group) => {
          const [{ state, text }] = group;
          const opened = group.find(({ id }) => id === unfolded?.id);
          return (
            <li key={text}>
              <Sign state={state} />
              <div className="names">
                {group.map((one) => (
                  <button key={one.id} type="button" aria-expanded={one === opened} onClick={() => onUnfold(one === opened ? null : one.id)} {...whileOn(one, onPoint)}>
                    {one.name}
                  </button>
                ))}
              </div>
              <p className="soft">{text}</p>
              {opened && (
                <ul className="places" aria-label={opened.name}>
                  {opened.places.map(({ id, name }) => (
                    <li key={id}>
                      <a href={link(at(shared, { open: { is: 'place', id } }))} {...pointsAt(looks, [id])}>
                        {name}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <p className="soft">Faults in the airbags, brakes, steering or body don’t show up in a check-up.</p>
    </section>
  );
}

/** Systems with the same thing to say stand together, so it is said once. What needs a look goes first. */
function alike(systems: SystemNow[]): [SystemNow, ...SystemNow[]][] {
  const groups = new Map<string, [SystemNow, ...SystemNow[]]>();
  for (const system of systems) {
    const group = groups.get(system.text);
    if (group) group.push(system);
    else groups.set(system.text, [system]);
  }
  const look = ([{ state }]: [SystemNow, ...SystemNow[]]) => (state === 'look' ? 0 : 1);
  return [...groups.values()].sort((a, b) => look(a) - look(b));
}

/** Counts up to all of them, one after another right after a check-up and at once otherwise. */
function useOneByOne(count: number, slowly: boolean): number {
  const [told, setTold] = useState(slowly && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Infinity);
  useEffect(() => {
    if (told >= count) return setTold(Infinity);
    const timer = setTimeout(() => setTold(told + 1), told === 0 ? 700 : 500);
    return () => clearTimeout(timer);
  }, [told, count]);
  return told;
}
