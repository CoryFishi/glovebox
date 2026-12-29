import { otherTimes, workFor } from '../../core/clues.ts';
import { nameOf, onDay, placesIn } from '../../core/logbook.ts';
import type { NoticedEntry } from '../../core/records.ts';
import { causesFor, symptomOf } from '../../core/symptoms.ts';
import { lower } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { EntryRow } from '../EntryRow.tsx';
import { Check } from '../parts.tsx';
import { keyOf, link } from '../route.ts';
import { lit } from '../scene.ts';
import { InLog } from './InLog.tsx';
import { overText, saidText, sinceText } from './words.ts';

/** How it ended, and the way back in case it didn't. */
export function Over({ entry, ...shared }: OfCar & { entry: NoticedEntry }) {
  const { now, units } = shared;
  const { looks, entries } = now;
  const { ruledOut = [], over } = entry;
  const symptom = entry.symptom ? symptomOf(entry.symptom) : null;
  const works = workFor(entry, entries);
  const said = saidText(entry);
  const own = placesIn(entry);
  const { before, after } = otherTimes(entry, entries);
  const again = after.find((other) => !other.over);

  const marks = lit(looks, own.length > 0 ? own : repaired());
  /** A visit to the shop often has other work in it, which has nothing to do with this. */
  function repaired() {
    const places = works.flatMap(placesIn);
    const usual = symptom ? causesFor(symptom, looks).map(({ place }) => place) : [];
    const likely = places.filter((place) => usual.includes(place));
    return likely.length > 0 ? likely : places;
  }
  const fix = link(at(shared, { page: 'new', kind: 'work', about: { fixes: [keyOf(entry)], places: own } }));
  return (
    <>
      <CarView {...shared} marks={marks} focus={marks.length > 0 ? marks.flatMap(({ parts }) => parts) : null} />
      <div className="wrong-facts">
        <p className="verdict">
          <Check />
          {overText(entry, now.care.today)}
        </p>
        {said && <p className="lead wrong-said">“{said}”</p>}
        <p className="soft">{sinceText(entry, now, units)}</p>
      </div>
      {again && <p>It came back {again.on === now.care.today ? 'today' : onDay(again.on)}.</p>}
      <div className="actions">
        {again ? (
          <a className="button main" href={link(at(shared, { open: { is: 'noticed', id: keyOf(again) } }))}>
            Go to that entry
          </a>
        ) : (
          <a className="button main" href={link(at(shared, { page: 'new', kind: 'noticed', about: { places: own, ...(entry.symptom ? { symptom: entry.symptom } : { text: nameOf(entry) }) } }))}>
            It’s back
          </a>
        )}
        <a className="quiet wrong-change" href={link(at(shared, { page: 'edit', entry: keyOf(entry) }))}>
          Change it
        </a>
      </div>
      {(works.length > 0 || over?.how === 'fixed') && (
        <section>
          <h2>What fixed it</h2>
          {works.length > 0 ? (
            <ul className="rows">
              {works.map((work) => (
                <li key={work.id}>
                  <EntryRow {...shared} entry={work} />
                </li>
              ))}
            </ul>
          ) : (
            <p>
              The log doesn’t say.{' '}
              <a className="quiet" href={fix}>
                Log the repair
              </a>
            </p>
          )}
        </section>
      )}
      <InLog
        {...shared}
        lists={[
          ['It came back later.', after.filter((other) => other !== again)],
          ['You’d had this before.', before],
        ]}
      />
      {ruledOut.length > 0 && (
        <section>
          <h2>Ruled out then</h2>
          <p>{ruledOut.map((text, index) => (index === 0 ? text : lower(text))).join('; ')}.</p>
        </section>
      )}
      {symptom && (
        <a className="quiet wrong-means" href={link(at(shared, { open: { is: 'symptom', id: symptom.id } }))}>
          What it usually means
        </a>
      )}
    </>
  );
}
