import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { alike } from '../core/compare.ts';
import { explainBank } from '../core/codes.ts';
import { formatDay, formatReading, type Units } from '../core/format.ts';
import type { Looks } from '../core/looks.ts';
import type { Part } from '../core/parts.ts';
import type { CheckUp, Sampled } from '../core/records.ts';
import { meaningOf } from './meanings.ts';
import { changeText, comparableTo, cut, measuredIn, placeOn, shortDay, usualText, type Measured, type Scale } from './measured.ts';
import { openReading, useWantedReading } from './opening.ts';
import { usePartsOf, usePointing } from './pointing.ts';
import './readings.css';
import { UnitSwitch } from './UnitSwitch.tsx';

export interface ReadingsProps {
  checkUp: CheckUp;
  /** Newest first. */
  earlier: CheckUp[];
  looks: Looks;
  units: Units;
  onUnits: (units: Units) => void;
  /** Lights up what a reading is about, null when the pointer leaves it. */
  onPoint: (parts: Part[] | null) => void;
}

/** What the owner would look under. Temperatures stand together, wherever in the engine they are measured. */
const TOPICS = ['Fuel mixture', 'Engine', 'Temperatures', 'Air and fuel supply', 'Exhaust', 'Electrical', 'Counters'] as const;
const topicOf = ({ group, unit }: Measured) => (unit === '°C' ? 'Temperatures' : group);

/** Everything the car measured, and how it compares with the time before. */
export function Readings({ checkUp, earlier, looks, units, onUnits, onPoint }: ReadingsProps) {
  const measured = useMemo(() => measuredIn(checkUp, earlier, units), [checkUp, earlier, units]);
  const partsOf = usePartsOf(looks);
  const pointing = usePointing(onPoint);
  const wanted = useWantedReading();
  const id = useId();
  const before = comparableTo(checkUp, earlier);

  if (measured.every(({ now }) => !now)) {
    return (
      <div className="readings">
        <p>The car didn’t give any readings.</p>
        <p className="soft">Start the engine, or at least switch the ignition on, and run the check-up again.</p>
      </div>
    );
  }
  return (
    <div className="readings">
      <div className="readings-top">
        <Key checkUp={checkUp} before={before} usual />
        <UnitSwitch units={units} onUnits={onUnits} />
      </div>
      <p className="soft">{introTo(checkUp, before, earlier)}</p>
      {TOPICS.map((topic) => {
        const rows = measured.filter((row) => topicOf(row) === topic);
        return (
          rows.length > 0 && (
            <section key={topic} aria-labelledby={`${id}${topic}`}>
              <h2 id={`${id}${topic}`}>{topic}</h2>
              <ul>
                {rows.map((row) => (
                  <Row
                    key={row.id}
                    row={row}
                    checkUp={checkUp}
                    earlier={earlier}
                    units={units}
                    pointing={pointing(partsOf(row.id))}
                    wanted={row.id === wanted}
                  />
                ))}
              </ul>
            </section>
          )
        );
      })}
    </div>
  );
}

/** What the numbers are, and which check-up they stand beside if it isn't simply the last one. */
function introTo(checkUp: CheckUp, before: CheckUp | undefined, [last]: CheckUp[]): string {
  const day = (one: CheckUp) => shortDay(one.at, checkUp.at);
  if (!last) return 'Averages over a few seconds. From the second check-up on, you also see what has moved.';
  if (!before) return 'Averages over a few seconds. The engine was never doing the same before, so there is nothing to compare them with.';
  if (before !== last) return `Averages over a few seconds. On ${day(last)} the engine was doing something else, so they stand beside ${day(before)}.`;
  return 'Averages over a few seconds. Open one to see what it means and what it was before.';
}

/** A few of them, for the page about one problem or one part. Shows nothing if the car reported none. */
export function ReadingList({ ids, checkUp, earlier, units }: { ids: string[]; checkUp: CheckUp; earlier: CheckUp[]; units: Units }) {
  const measured = useMemo(() => measuredIn(checkUp, earlier, units), [checkUp, earlier, units]);
  const rows = ids.flatMap((id) => measured.filter((row) => row.id === id && row.now));
  if (rows.length === 0) return null;
  return (
    <div className="readings">
      <ul>
        {rows.map((row) => (
          <Row key={row.id} row={row} checkUp={checkUp} earlier={earlier} units={units} />
        ))}
      </ul>
      {rows.some(({ scale }) => scale) && <Key checkUp={checkUp} before={comparableTo(checkUp, earlier)} usual={rows.some(({ usual }) => usual)} />}
    </div>
  );
}

/** What the marks on the tracks mean, drawn with the marks themselves. */
function Key({ checkUp, before, usual }: { checkUp: CheckUp; before: CheckUp | undefined; usual: boolean }) {
  return (
    <p className="readings-key">
      <span>
        <i className="reading-now" />
        {shortDay(checkUp.at, checkUp.at)}
      </span>
      {before && (
        <span>
          <i className="reading-before" />
          {shortDay(before.at, checkUp.at)}
        </span>
      )}
      {usual && (
        <span>
          <i className="reading-usual" />
          usual
        </span>
      )}
    </p>
  );
}

interface RowProps {
  row: Measured;
  checkUp: CheckUp;
  earlier: CheckUp[];
  units: Units;
  pointing?: ReturnType<ReturnType<typeof usePointing>>;
  /** Somebody chose it over the picture. */
  wanted?: boolean;
}

function Row({ row, checkUp, earlier, units, pointing, wanted = false }: RowProps) {
  const { name, now, before, usual, scale, trend, change, unusual, swings, unit } = row;
  const [open, setOpen] = useState(false);
  const more = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!wanted) return;
    // Changing the page puts out what was lit in the car, so the light of this row has to come after that.
    const timer = setTimeout(() => {
      openReading(null);
      setOpen(true);
      button.current?.focus({ preventScroll: true });
      button.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
    return () => clearTimeout(timer);
  }, [wanted]);
  const words = [unusual, change && changeText(change, unit, units, checkUp.at), !now && 'The car gave no answer this time.'].filter(Boolean);
  return (
    <li className={unusual || change ? 'reading moved' : 'reading'}>
      <button ref={button} type="button" className="reading-row" aria-expanded={open} aria-controls={open ? more : undefined} onClick={() => setOpen(!open)} {...pointing}>
        <span className="reading-name">{name}</span> <Value row={row} value={now} units={units} />
        {scale && now && <Track scale={scale} usual={usual} now={now} before={before} swings={swings} unusual={unusual !== null} />}
        {row.limit && trend.length > 2 && <Trend trend={trend} limit={row.limit} />}
        {words.length > 0 && (
          <span className="reading-words">
            {unusual && <span className="hidden">Needs a look: </span>}
            {words.join(' ')}
          </span>
        )}
      </button>
      {open && (
        <div id={more} className="reading-more">
          <More row={row} checkUp={checkUp} earlier={earlier} units={units} />
        </div>
      )}
    </li>
  );
}

function Value({ row: { id, unit, swings }, value, units }: { row: Measured; value: Sampled | null; units: Units }) {
  if (!value) return <span className="reading-value none">–</span>;
  const [number, small] = cut(formatReading(id, value.average, unit, units));
  if (!swings) return <Figure number={number} unit={small} />;
  const [low, high] = [value.low, value.high].map((edge) => cut(formatReading(id, edge, unit, units))[0]);
  if (low === high) return <Figure number={number} unit={small} />;
  return (
    <span className="reading-value">
      {low}
      <small className="to"> to </small>
      {high} <small className="reading-unit">{small}</small>
    </span>
  );
}

/** Numbers end at the same place in every row, and the unit stands behind it in a column of its own. */
const Figure = ({ number, unit }: { number: string; unit: string }) => (
  <span className="reading-value">
    {number}
    {/^[%°]$/.test(unit) ? '' : ' '}
    <small className="reading-unit">{unit}</small>
  </span>
);

interface TrackProps {
  scale: Scale;
  usual: Measured['usual'];
  now: Sampled;
  before: Sampled | null;
  swings: boolean;
  unusual: boolean;
}

const between = (scale: Scale, low: number, high: number) => ({ left: `${placeOn(scale, low) * 100}%`, right: `${(1 - placeOn(scale, high)) * 100}%` });

function Track({ scale, usual, now, before, swings, unusual }: TrackProps) {
  const at = ({ average }: Sampled) => ({ left: `${placeOn(scale, average) * 100}%` });
  return (
    <span className="reading-track" aria-hidden="true">
      {usual && <i className="reading-usual" style={between(scale, usual.low ?? scale.from, usual.high ?? scale.to)} />}
      {before && !swings && <i className="reading-before" style={at(before)} />}
      {swings ? <i className="reading-swing" style={between(scale, now.low, now.high)} /> : <i className={unusual ? 'flag small' : 'reading-now'} style={at(now)} />}
    </span>
  );
}

/** Its height is worth two and a half times what counts as a change, so ordinary scatter stays flat. */
function Trend({ trend, limit }: { trend: Measured['trend']; limit: number }) {
  const [width, height, edge] = [64, 22, 3];
  const times = trend.map(({ at }) => Date.parse(at));
  const values = trend.map(({ value }) => value.average);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const half = Math.max(high - low, 2.5 * limit) / 2;
  const scale = { from: (low + high) / 2 - half, to: (low + high) / 2 + half };
  const points = values.map((value, index) => [
    edge + ((times[index]! - times[0]!) / (times.at(-1)! - times[0]! || 1)) * (width - 2 * edge),
    height - edge - placeOn(scale, value) * (height - 2 * edge),
  ]);
  const [x, y] = points.at(-1)!;
  return (
    <svg className="reading-trend" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <polyline points={points.map((point) => point.map((number) => number.toFixed(1)).join()).join(' ')} />
      <circle cx={x} cy={y} r={2.5} />
    </svg>
  );
}

const MOST_ROWS = 8;
const DOING: Record<CheckUp['engine'], string> = {
  off: 'engine off',
  idling: 'idling',
  running: 'above idle',
  driving: 'driving',
  'on and off': 'engine on and off',
  unknown: 'engine speed unknown',
};
const doing = ({ engine, warm }: CheckUp, now: CheckUp) => (engine !== now.engine ? DOING[engine] : warm === null ? 'temperature unknown' : warm ? 'warm engine' : 'cold engine');

/** What a reading means, and what it was in every check-up. */
function More({ row, checkUp, earlier, units }: Omit<RowProps, 'pointing' | 'wanted'>) {
  const { id, name, usual, scale, swings, unusual } = row;
  const [whole, setWhole] = useState(false);
  const all = [checkUp, ...earlier].filter(({ readings }) => readings[id]);
  const rows = whole ? all : all.slice(0, MOST_ROWS);
  const meaning = [meaningOf(id), usualText(row, units, checkUp), explainBank(name)].filter(Boolean).join(' ');
  const drawn = scale && row.now && rows.filter((one) => alike(one, checkUp)).length > 1;
  return (
    <>
      {meaning && <p>{meaning}</p>}
      <div className={swings ? 'reading-past swings' : 'reading-past'}>
        {drawn && <Course scale={scale} usual={usual} rows={rows.map((one) => (alike(one, checkUp) ? one.readings[id]! : null))} swings={swings} unusual={unusual !== null} />}
        <table>
          <caption className="hidden">{name} in every check-up</caption>
          <thead className="hidden">
            <tr>
              <th scope="col">Check-up</th>
              <th scope="col">Engine</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((one) => {
              const same = alike(one, checkUp);
              return (
                <tr key={one.id} className={same ? undefined : 'unlike'}>
                  <th scope="row">{formatDay(one.at)}</th>
                  <td>{same ? <span className="hidden">Doing the same</span> : <span>{doing(one, checkUp)}</span>}</td>
                  <td>
                    <Value row={row} value={one.readings[id]!} units={units} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {all.length > rows.length && (
        <button type="button" className="quiet" onClick={() => setWhole(true)}>
          Show all {all.length}
        </button>
      )}
    </>
  );
}

interface CourseProps extends Pick<TrackProps, 'scale' | 'usual' | 'swings' | 'unusual'> {
  /** Newest first. `null` where the engine was doing something else. */
  rows: (Sampled | null)[];
}

/** The track once more, standing on end: every row of the table is one check-up. */
function Course({ scale, usual, rows, swings, unusual }: CourseProps) {
  const spots = rows.flatMap((value, index) => (value ? [{ value, down: (index + 0.5) / rows.length }] : []));
  return (
    <div className="reading-course" aria-hidden="true">
      {usual && <i className="reading-usual" style={between(scale, usual.low ?? scale.from, usual.high ?? scale.to)} />}
      {!swings && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={spots.map(({ value, down }) => `${placeOn(scale, value.average) * 100},${down * 100}`).join(' ')} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {spots.map(({ value, down }, index) => {
        const top = `${down * 100}%`;
        if (swings) return <i key={down} className="reading-swing" style={{ ...between(scale, value.low, value.high), top }} />;
        return <i key={down} className={index > 0 ? 'reading-once' : unusual ? 'flag small' : 'reading-now'} style={{ left: `${placeOn(scale, value.average) * 100}%`, top }} />;
      })}
    </div>
  );
}
