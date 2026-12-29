import { useLayoutEffect, useRef } from 'react';
import { faultsAt, otherTimes, workBefore, workSince } from '../../core/clues.ts';
import { causesLeft } from '../../core/for-claude.ts';
import { nameOf, placesIn } from '../../core/logbook.ts';
import { placesOf } from '../../core/places.ts';
import { changed, type NoticedEntry } from '../../core/records.ts';
import { causesFor, symptomOf, type SymptomId } from '../../core/symptoms.ts';
import { at, keep, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { Flag } from '../parts.tsx';
import { keyOf, link } from '../route.ts';
import { lit, pointsAt, together } from '../scene.ts';
import { Ask, CarSays, StopFirst } from './Around.tsx';
import { Finder } from './Finder.tsx';
import { Helped, InLog } from './InLog.tsx';
import { Over } from './Over.tsx';
import { Shop } from './Shop.tsx';
import { RuledOut, Suspects, useSuspects, useTicking } from './Suspects.tsx';
import { suspectsIn } from './suspects.ts';
import { backText, headingText, saidText, shopText, sinceText, stuckText, suspectsText } from './words.ts';
import './wrong.css';

/** Something the owner noticed: what it can be, where to look, and how it ended. */
export function NoticedPage({ entry, ...shared }: OfCar & { entry: NoticedEntry }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isOver = entry.over !== undefined;
  const wasOver = useRef(isOver);
  useLayoutEffect(() => {
    // The button that ended it is gone.
    if (wasOver.current !== isOver) heading.current?.focus();
    wasOver.current = isOver;
  }, [isOver]);

  const name = headingText(entry);
  return (
    <>
      <h1 tabIndex={-1} ref={heading} className={name.length > 40 ? 'wrong-long' : undefined}>
        {!isOver && <Flag />}
        {name}
      </h1>
      {isOver ? <Over {...shared} entry={entry} /> : <Going {...shared} entry={entry} />}
    </>
  );
}

/** Work in progress: one suspect after the other, until it is found or a shop has to look. */
function Going({ entry, ...shared }: OfCar & { entry: NoticedEntry }) {
  const { now, units } = shared;
  const { looks, entries, problems, care } = now;
  const symptom = entry.symptom ? symptomOf(entry.symptom) : null;
  const suspects = suspectsIn(symptom ? causesLeft(symptom, entry, now) : [], looks);
  const { view, list } = useSuspects(suspects, 1);
  const own = placesIn(entry);
  const { ruledOut = [] } = entry;
  /** Where it can come from. What was ruled out counts too, because somebody can miss a crack in a hose. */
  const places = [...new Set([...own, ...(symptom ? causesFor(symptom, looks).flatMap(({ place }) => place ?? []) : [])])];
  const faults = faultsAt(places, problems);

  const save = (text: string, changes: Partial<NoticedEntry>) => keep(shared, text, changed(entry, changes));
  const { area, isFine, takeBack } = useTicking(suspects, ruledOut, (causes, text) => {
    const { ruledOut: _, ...rest } = entry;
    keep(shared, text, changed<NoticedEntry>(causes.length > 0 ? { ...entry, ruledOut: causes } : rest, {}));
  });

  const said = saidText(entry);
  const { before } = otherTimes(entry, entries);
  const [last] = before;
  const left = [...own, ...suspects.flatMap(({ place }) => place?.id ?? [])];
  // Whoever has ruled a part out has looked at it since that work.
  const [since] = workSince(entry, left, entries);
  const isNext = suspects.length === 0 && ruledOut.length > 0;
  const forShop = shopText(entry, now, faults);
  const asking = { ...shared, question: (car: string) => `“${nameOf(entry)}” is in the log of ${car}. What should I check next, and how?` };
  return (
    <>
      <CarView {...shared} {...view} marks={together([...view.marks, ...lit(looks, own)])} focus={view.focus ?? marksOf(own, looks)} />
      {symptom && <StopFirst driving={symptom.driving} />}
      <div className="wrong-facts">
        {said && <p className="lead wrong-said">“{said}”</p>}
        <p className="soft">
          {sinceText(entry, now, units)}
          {own.length > 0 && '. '}
          <Where {...shared} places={own} />
        </p>
        {last && (
          <p className="soft">
            <a className="quiet" href={link(at(shared, { open: { is: 'noticed', id: keyOf(last) } }))}>
              {backText(last)}
            </a>
          </p>
        )}
      </div>
      {symptom && (
        // In one breath, so that the first suspect is still in sight.
        <div className="wrong-told">
          <p>{symptom.means}</p>
          {symptom.driving?.advice === 'soon' && <p>{symptom.driving.text}</p>}
        </div>
      )}
      <div className="actions">
        <a className="button main" href={link(at(shared, { page: 'new', kind: 'work', about: { fixes: [keyOf(entry)], places: own } }))}>
          It’s fixed
        </a>
        <button type="button" className="button" onClick={() => save(`“${nameOf(entry)}” went away.`, { over: { on: care.today, how: 'went away' } })}>
          It went away
        </button>
        <a className="quiet wrong-change" href={link(at(shared, { page: 'edit', entry: keyOf(entry) }))}>
          Change it
        </a>
      </div>
      {since && <Helped {...shared} entry={entry} work={since} />}

      <div className="wrong-work" ref={area}>
        {symptom && !isNext && (
          <section>
            <h2>Usual suspects</h2>
            <p className="soft">{suspectsText(suspects.length, ruledOut.length)}</p>
            <Suspects {...shared} {...list} faults={faults} own={own} onFine={({ text }) => isFine(text)} />
            <Ask {...asking}>{stuckText(suspects.length)}</Ask>
          </section>
        )}
        {isNext && <Shop {...shared} text={forShop} isNext />}
        {ruledOut.length > 0 && <RuledOut causes={ruledOut} onBack={takeBack} />}
      </div>
      {!symptom && (
        <section>
          <h2>Find out what it can be</h2>
          <p>Choose what fits best, and the usual suspects for it show up here.</p>
          <Finder {...shared} begin={entry.text?.replace(/\s+/g, ' ')} onlyList onChoose={(id: SymptomId | null) => id && save(`Found in the list: ${symptomOf(id)?.name}`, { symptom: id })} />
          <Ask {...asking}>Nothing fits?</Ask>
        </section>
      )}

      <CarSays {...shared} symptom={symptom} places={places} left={left} since={entry.on} />
      <InLog
        {...shared}
        lists={[
          ['Done shortly before it began. Look first at what was touched then.', workBefore(entry, places, entries, looks)],
          ['You’ve had this before. If it keeps coming back, its cause may still be there.', before],
        ]}
      />
      {!isNext && <Shop {...shared} text={forShop} isNext={false} />}
    </>
  );
}

const marksOf = (places: readonly string[], looks: OfCar['now']['looks']) => {
  const parts = lit(looks, places).flatMap((mark) => mark.parts);
  return parts.length > 0 ? parts : null;
};

function Where({ places, now, demo }: Pick<OfCar, 'now' | 'demo'> & { places: readonly string[] }) {
  return placesOf(now.looks)
    .filter(({ id }) => places.includes(id))
    .map(({ id, name }, index) => (
      <span key={id}>
        {index > 0 && ', '}
        <a className="quiet" href={link(at({ now, demo }, { open: { is: 'place', id } }))} {...pointsAt(now.looks, [id])}>
          {name}
        </a>
      </span>
    ));
}
