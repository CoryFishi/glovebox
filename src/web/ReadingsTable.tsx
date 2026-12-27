import { Fragment, useState } from 'react';
import { alike, changesOf, codesOf } from '../core/compare.ts';
import { formatChange, formatDay, formatRange, formatReading, type Units } from '../core/format.ts';
import { SHOWN } from '../core/readings.ts';
import type { CheckUp } from '../core/records.ts';

const FEW = 5;

interface Props {
  checkUps: CheckUp[];
  units: Units;
  onUnits: (units: Units) => void;
  onDelete: (checkUp: CheckUp) => void;
}

export function ReadingsTable({ checkUps, units, onUnits, onDelete }: Props) {
  const [all, setAll] = useState(false);
  const [latest, ...earlier] = checkUps;
  if (!latest) return null;

  const older = all ? earlier : earlier.slice(0, FEW);
  const before = earlier.find((checkUp) => alike(checkUp, latest));
  const moved = new Set(changesOf(latest, earlier).map(({ id }) => id));
  const columns = [latest, ...older];
  const reported = SHOWN.filter(({ id }) => columns.some(({ readings }) => readings[id]));
  const width = columns.length + (before ? 2 : 1);

  const row = (name: string, now: string, change: string, rest: string[], notable = false) => (
    <tr key={name} className={notable ? 'moved' : undefined}>
      <th scope="row">{name}</th>
      <td>{now}</td>
      {before && <td>{change}</td>}
      {rest.map((value, index) => (
        <td key={older[index]?.id}>{value}</td>
      ))}
    </tr>
  );

  return (
    <section className="readings">
      <div className="heading">
        <h2>{earlier.length > 0 ? 'Readings over time' : 'Readings'}</h2>
        <fieldset>
          <legend className="hidden">Units</legend>
          {(['us', 'metric'] as const).map((choice) => (
            <label key={choice}>
              <input type="radio" name="units" checked={units === choice} onChange={() => onUnits(choice)} />
              {choice === 'us' ? '°F and miles' : '°C and km'}
            </label>
          ))}
        </fieldset>
      </div>
      <p className="soft">Averages from watching the car for a few seconds. Bold rows have moved more than usual.</p>
      {/* Focusable, so the keyboard can scroll it. */}
      <div className="scroll" tabIndex={0} role="region" aria-label="Readings of every check-up">
        <table>
          <thead>
            <tr>
              <th scope="col">Reading</th>
              <th scope="col">{formatDay(latest.at)}</th>
              {before && <th scope="col">Change since {formatDay(before.at)}</th>}
              {older.map(({ id, at }) => (
                <th key={id} scope="col">
                  {formatDay(at)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row('Engine', engine(latest), '', older.map(engine))}
            {row('Codes', codes(latest), '', older.map(codes))}
          </tbody>
          {[...Map.groupBy(reported, ({ group }) => group)].map(([group, readings]) => (
            <tbody key={group}>
              <tr className="group">
                <th scope="rowgroup" colSpan={width}>
                  {group}
                </th>
              </tr>
              {readings.map(({ id, name, unit, swings }) => {
                const show = ({ readings: { [id]: reading } }: CheckUp) => {
                  if (!reading) return '–';
                  return swings ? formatRange(id, reading.low, reading.high, unit, units) : formatReading(id, reading.average, unit, units);
                };
                const [now, then] = [latest.readings[id]?.average, before?.readings[id]?.average];
                const change = swings || now === undefined || then === undefined ? '' : formatChange(id, then, now, unit, units);
                return row(name, show(latest), change, older.map(show), moved.has(id));
              })}
            </tbody>
          ))}
          <tfoot>
            <tr>
              <th scope="row">Remove a check-up</th>
              {columns.map((checkUp, index) => (
                <Fragment key={checkUp.id}>
                  <td>
                    <button type="button" className="quiet" aria-label={`Delete the check-up from ${formatDay(checkUp.at)}`} onClick={() => onDelete(checkUp)}>
                      Delete
                    </button>
                  </td>
                  {index === 0 && before && <td />}
                </Fragment>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {earlier.length > FEW && !all && (
        <button type="button" className="button" onClick={() => setAll(true)}>
          Show all {checkUps.length} check-ups
        </button>
      )}
    </section>
  );
}

const engine = ({ engine: doing, warm }: CheckUp) => doing + (warm === null ? '' : warm ? ', warm' : ', cold');

const codes = (checkUp: CheckUp) => [...codesOf(checkUp).keys()].join(', ') || (checkUp.codes.stored === null ? 'no answer' : 'none');
