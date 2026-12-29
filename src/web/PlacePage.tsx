import { dueText, otherJobs } from '../core/care.ts';
import { clearFit, fitsOf, fitText, isNone } from '../core/finder/fits.ts';
import { suppliesFor } from '../core/finder/supplies.ts';
import { placesIn } from '../core/logbook.ts';
import type { Place } from '../core/places.ts';
import { suspects } from '../core/suggestions.ts';
import { at, type OfCar } from './actions.ts';
import { CarView } from './CarView.tsx';
import { EntryRow } from './EntryRow.tsx';
import { numberOf, problemMarks, urgentMarks } from './marks.ts';
import { LookRow, pageFor } from './NextUp.tsx';
import { Arrow } from './parts.tsx';
import { ReadingList } from './Readings.tsx';
import { link } from './route.ts';
import { lit, together } from './scene.ts';
import type { Shown } from './shown.ts';
import { Older } from './When.tsx';

/** More of them are in the log. */
const MOST_ENTRIES = 5;

/** A part somebody wants to know about, whether or not anything is wrong. */
export function PlacePage({ shown, place, ...shared }: OfCar & { shown: Shown | undefined; place: Place }) {
  const { looks, entries, care, car, suggestions } = shared.now;
  const { id, name, what, parts } = place;
  const isOld = shown !== undefined && shown.index > 0;

  const suspected = isOld
    ? shown.problems
        .filter(({ main, suspects: causes }) => main?.id === id || causes.some((cause) => cause.place?.id === id))
        .map((problem) => ({ key: problem.id, title: problem.title, number: numberOf(problem, shown, suggestions), to: at(shared, { open: { is: 'problem', id: problem.id } }) }))
    : suggestions.flatMap((suggestion, index) =>
        suggestion.look && suspects(suggestion, id) ? { key: suggestion.id, title: suggestion.title, number: index + 1, to: pageFor(suggestion, shared) } : [],
      );
  const isHere = ({ places }: { places: readonly string[] }) => places.includes(id);
  const planned = care.items.filter(({ job, state }) => state !== 'off' && isHere(job));
  const others = otherJobs(car, care).filter(isHere);
  const sold = suppliesFor(looks).filter(isHere).map((supply) => ({ supply, fits: fitsOf(supply, care) })).filter(({ fits }) => !isNone(fits));
  const logged = entries.filter((entry) => (placesIn(entry) as string[]).includes(id));
  const measured = shown ? place.readings.filter((reading) => shown.checkUp.readings[reading]) : [];
  const amber = isOld ? problemMarks(shown, suggestions) : urgentMarks(suggestions, looks);

  return (
    <>
      <CarView {...shared} {...(shown && { problems: shown.problems })} marks={together([...amber, ...lit(looks, [id])])} focus={parts} />
      {shown && <Older {...shared} shown={shown} />}
      <h1 tabIndex={-1}>{name}</h1>
      <p className="lead">{what}</p>
      {suspected.length === 0 && <p>{silence(place, shown)}</p>}

      {suspected.length > 0 && (
        <section>
          <h2>Worth a look</h2>
          <ul className="rows">
            {suspected.map(({ key, title, number, to }) => (
              <li key={key}>
                <LookRow to={to} number={number} title={title}>
                  This part is one of the usual suspects.
                </LookRow>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        <a className="button" href={link(at(shared, { page: 'new', kind: 'work', about: { places: [id] } }))}>
          Log work here
        </a>
        <a className="button" href={link(at(shared, { page: 'new', kind: 'noticed', about: { places: [id] } }))}>
          Log a problem
        </a>
      </div>

      {planned.length + others.length > 0 && (
        <section>
          <h2>Care</h2>
          <ul className="rows">
            {planned.map((item) => (
              <li key={item.job.id}>
                <a className="link-row" href={link(at(shared, { open: { is: 'job', id: item.job.id } }))}>
                  <strong>{item.job.name}</strong>
                  <span className="soft">{dueText(item, care, shared.units)}</span>
                  <Arrow to="right" />
                </a>
              </li>
            ))}
            {others.map((job) => (
              <li key={job.id}>
                <a className="link-row" href={link(at(shared, { open: { is: 'job', id: job.id } }))}>
                  <strong>{job.name}</strong>
                  <span className="soft">When it needs it</span>
                  <Arrow to="right" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sold.length > 0 && (
        <section>
          <h2>Parts</h2>
          <ul className="rows">
            {sold.map(({ supply, fits }) => (
              <li key={supply.id}>
                <a className="link-row" href={link(at(shared, { open: { is: 'part', id: supply.id } }))}>
                  <strong>{supply.name}</strong>
                  {clearFit(supply, fits) && <span className="soft">{fitText(supply, fits, shared.units)}</span>}
                  <Arrow to="right" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {logged.length > 0 && (
        <section>
          <h2>In your log</h2>
          <ul className="rows">
            {logged.slice(0, MOST_ENTRIES).map((entry) => (
              <li key={entry.id}>
                <EntryRow {...shared} entry={entry} />
              </li>
            ))}
          </ul>
          {logged.length > MOST_ENTRIES && (
            <p className="soft">
              And {logged.length - MOST_ENTRIES} more in{' '}
              <a className="quiet" href={link(at(shared, { tab: 'log' }))}>
                the log
              </a>
              .
            </p>
          )}
        </section>
      )}

      {shown && measured.length > 0 && (
        <section>
          <h2>What the car measured</h2>
          <ReadingList ids={measured} checkUp={shown.checkUp} earlier={shown.earlier} units={shared.units} />
        </section>
      )}
    </>
  );
}

/** Nothing pointing here isn't always good news. */
function silence({ blind, system }: Place, shown: Shown | undefined): string {
  if (blind) return 'The car has no sensor for it, so only a look can tell how it is.';
  if (!shown) return 'A check-up can tell if a code points here.';
  const now = shown.systems.find(({ id }) => id === system);
  return now?.state === 'no-answer' ? `${now.text}, so this check-up can’t tell how it is.` : 'No code points here.';
}
