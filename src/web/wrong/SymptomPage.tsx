import { faultsAt, workBefore } from '../../core/clues.ts';
import { formatOn } from '../../core/days.ts';
import { openNoticed } from '../../core/logbook.ts';
import { only } from '../../core/records.ts';
import { causesFor, checkUpFor, type Symptom, type SymptomId } from '../../core/symptoms.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { Arrow } from '../parts.tsx';
import { go, goInstead, keyOf, link } from '../route.ts';
import { Ask, CarSays, Driving, StopFirst } from './Around.tsx';
import { Finder } from './Finder.tsx';
import { InLog } from './InLog.tsx';
import { Suspects, useSuspects } from './Suspects.tsx';
import { suspectsIn } from './suspects.ts';
import { stuckText, suspectsText } from './words.ts';
import './wrong.css';

/** What it can mean when a car does this, before or without logging it. */
export function SymptomPage({ symptom, ...shared }: OfCar & { symptom: Symptom }) {
  const { now } = shared;
  const { looks, entries, problems, care } = now;
  const suspects = suspectsIn(causesFor(symptom, looks), looks);
  // White, because nothing has to be wrong with this car.
  const { view, list } = useSuspects(suspects, null);
  const places = suspects.flatMap(({ place }) => place?.id ?? []);

  const known = openNoticed(entries).find((entry) => entry.symptom === symptom.id);
  const times = only(entries, 'noticed').filter((entry) => entry.symptom === symptom.id && entry.over);
  function look(id: SymptomId | null, typed: string) {
    if (id) goInstead(at(shared, { open: { is: 'symptom', id } }));
    else go(at(shared, { page: 'new', kind: 'noticed', about: { text: typed } }));
  }
  return (
    <>
      <CarView {...shared} {...view} />
      <h1 tabIndex={-1}>{symptom.name}</h1>
      <StopFirst driving={symptom.driving} flag />
      <p className="lead">{symptom.means}</p>
      {known && <p>It’s been in your log since {formatOn(known.on)}.</p>}
      <div className="actions">
        {known ? (
          <a className="button main" href={link(at(shared, { open: { is: 'noticed', id: keyOf(known) } }))}>
            Go to that entry
          </a>
        ) : (
          <a className="button main" href={link(at(shared, { page: 'new', kind: 'noticed', about: { symptom: symptom.id } }))}>
            Log it for my car
          </a>
        )}
      </div>
      <Driving driving={symptom.driving} />
      <section>
        <h2>Usual suspects</h2>
        <p className="soft">
          {suspectsText(suspects.length, null)}
          {checkUpFor(symptom) === 'blind' && ' A check-up doesn’t show this.'}
        </p>
        <Suspects {...shared} {...list} faults={faultsAt(places, problems)} />
        <Ask {...shared} question={(car) => `What can “${symptom.name}” mean on ${car}? What should I check first, and how?`}>
          {stuckText(suspects.length)}
        </Ask>
      </section>
      <CarSays {...shared} symptom={symptom} places={places} />
      <InLog
        {...shared}
        lists={[
          ['Done lately. If this is new, look first at what was touched then.', workBefore({ on: care.today }, places, entries, looks)],
          ['You’ve had this before.', times],
        ]}
      />
      <details className="wrong-other">
        <summary>
          <Arrow to="right" />
          Look for something else
        </summary>
        <Finder {...shared} onChoose={look} />
      </details>
    </>
  );
}
