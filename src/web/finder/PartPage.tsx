import { useLayoutEffect, useRef } from 'react';
import { dueText } from '../../core/care.ts';
import { formatOn } from '../../core/days.ts';
import { clearFit, fitsOf, isNone, type Fit } from '../../core/finder/fits.ts';
import { partText } from '../../core/finder/for-claude.ts';
import { historyOf, type History } from '../../core/finder/last.ts';
import { asName, boughtSince, listedOn, onList, supplyNamed } from '../../core/finder/list.ts';
import { jobsTaking, supplyOf, type Supply } from '../../core/finder/supplies.ts';
import { storesFor } from '../../core/finder/where.ts';
import { jobFor } from '../../core/jobs.ts';
import { placesOf } from '../../core/places.ts';
import { lower } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import '../care/job.css';
import { pageOfEntry } from '../EntryRow.tsx';
import { Arrow, Check, Whole } from '../parts.tsx';
import { link } from '../route.ts';
import { lit, pointsAt } from '../scene.ts';
import { Ask } from '../wrong/Around.tsx';
import './finder.css';
import { Fitting, OtherCars } from './Fitting.tsx';
import { atMileage, buy, dayText, putOn, takeOff } from './shopping.ts';
import { Stores } from './Stores.tsx';

/** One part: what fits this car, and where to get it. `id` is one from finder/supplies.ts, or the words that the owner typed. */
export function PartPage({ id, ...shared }: OfCar & { id: string }) {
  const { looks, care } = shared.now;
  const supply = supplyOf(id) ?? supplyNamed(id);
  return supply ? <Known {...shared} supply={supply} fits={fitsOf(supply, care)} marks={lit(looks, supply.places)} /> : <Typed {...shared} words={id.trim()} />;
}

/** What nobody has written down for any car, such as a roof rack. */
function Typed({ words, ...shared }: OfCar & { words: string }) {
  return (
    <>
      <CarView {...shared} />
      <h1 tabIndex={-1} className="part-typed">
        <Whole>{asName(words)}</Whole>
      </h1>
      <p className="lead">This isn’t one of the parts Glovebox knows, so only the store can say which one fits.</p>
      <OnList {...shared} wanted={words} />
      <Stores {...shared} wanted={words} />
      <Prices {...shared} what={words} id={words} />
    </>
  );
}

function Known({ supply, fits, marks, ...shared }: OfCar & { supply: Supply; fits: Fit[]; marks: ReturnType<typeof lit> }) {
  const { now } = shared;
  const { name, what, places, check } = supply;
  const history = historyOf(supply, now);
  const clear = clearFit(supply, fits);
  const canBuy = !isNone(fits);
  return (
    <>
      <CarView {...shared} marks={marks} focus={marks.length > 0 ? marks.flatMap(({ parts }) => parts) : null} />
      <h1 tabIndex={-1}>
        <Whole>{name}</Whole>
      </h1>
      <p className="lead">{what ?? placesOf(now.looks).find(({ id }) => id === places[0])?.what}</p>
      <Fitting {...shared} supply={supply} fits={fits} history={history} />
      {canBuy && (
        <>
          <OnList {...shared} wanted={supply} />
          {fits.length > 0 && <Before {...shared} history={history} />}
          <Stores {...shared} wanted={supply} />
          <section>
            <h2>Before you pay</h2>
            <ul className="rows job-lines">
              {check.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </>
      )}
      {canBuy && <Jobs {...shared} supply={supply} />}
      {canBuy && <OtherCars fits={fits} isWornOut={!storesFor(supply, now).some(({ store }) => store.id === 'hollander')} />}
      {canBuy && <Prices {...shared} what={`${lower(name)}${clear ? ` (${clear})` : ''}`} id={supply.id} />}
    </>
  );
}

/** The way onto the list, or what happened to it there. */
function OnList({ wanted, ...shared }: OfCar & { wanted: Supply | string }) {
  const { now } = shared;
  const todo = onList(wanted, now);
  const bought = typeof wanted === 'string' ? null : boughtSince(wanted, now);
  const name = typeof wanted === 'string' ? wanted : wanted.name;
  const area = useRef<HTMLDivElement>(null);
  const isPressed = useRef(false);
  useLayoutEffect(() => {
    // The pressed button is gone, and the keyboard goes on from what took its place.
    if (isPressed.current) area.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    isPressed.current = false;
  }, [todo?.id]);
  const after = (act: () => void) => () => {
    isPressed.current = true;
    act();
  };
  return (
    <div className="part-list" ref={area}>
      {(todo || bought) && (
        <p>
          <Check />
          {todo ? `On your list since ${dayText(listedOn(todo), now)}` : `Bought ${dayText(bought!, now)}`}
        </p>
      )}
      <div className="actions">
        {todo ? (
          <>
            <button type="button" className="button" onClick={after(() => buy(shared, { todo, name }))}>
              I’ve bought it
            </button>
            <button type="button" className="quiet" onClick={after(() => takeOff(shared, { todo, name }))}>
              Take it off
            </button>
          </>
        ) : (
          <button type="button" className={bought ? 'button' : 'button main'} onClick={after(() => putOn(shared, [{ wanted }]))}>
            Put it on the list
          </button>
        )}
      </div>
    </div>
  );
}

/** What went in the last time, as the log has it. */
function Before({ history: { last, silent }, ...shared }: OfCar & { history: History }) {
  if (!last && !silent) return null;
  return (
    <section>
      <h2>Last time</h2>
      {last && (
        <ul className="rows">
          <li>
            <a className="link-row" href={link(pageOfEntry(last.work, shared))}>
              <strong>{asName(last.text)}</strong>
              <span className="soft">{atMileage(last.work, shared.units)}</span>
              <Arrow to="right" />
            </a>
          </li>
        </ul>
      )}
      {silent && (
        <p className="soft">
          {last ? 'It was changed again' : 'It was changed'} on {formatOn(silent.on)}, but the log doesn’t say what went in.{' '}
          <a className="quiet" href={link(pageOfEntry(silent, shared))}>
            Add it there
          </a>
        </p>
      )}
    </section>
  );
}

function Jobs({ supply, ...shared }: OfCar & { supply: Supply }) {
  const { units, now: { looks, care } } = shared;
  const jobs = jobsTaking(supply).flatMap((id) => {
    const job = jobFor(id, looks);
    const item = care.items.find((one) => one.job.id === id && one.state !== 'off');
    return job ? [{ job, when: supply.maybe?.[id] ?? (item ? dueText(item, care, units) : 'When it needs it') }] : [];
  });
  if (jobs.length === 0) return null;
  return (
    <section>
      <h2>{jobs.length === 1 ? 'The job that takes it' : 'The jobs that take it'}</h2>
      <ul className="rows">
        {jobs.map(({ job, when }) => (
          <li key={job.id}>
            <a className="link-row" href={link(at(shared, { open: { is: 'job', id: job.id } }))} {...pointsAt(looks, job.places)}>
              <strong>{job.name}</strong>
              <span className="soft">{when}</span>
              <Arrow to="right" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const Prices = ({ what, id, ...shared }: OfCar & { what: string; id: string }) => (
  <Ask {...shared} question={(car) => `Compare prices for ${car}: ${what.slice(0, 100)}. Where is it cheapest with shipping, and does it fit?`} about={() => partText(id, shared.now, shared.units)}>
    Want to know where it costs least?
  </Ask>
);
