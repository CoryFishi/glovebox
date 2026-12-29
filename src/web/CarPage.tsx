import { Activity, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { daysBetween, formatOn } from '../core/days.ts';
import { formatDistance, formatGuess } from '../core/format.ts';
import { jobFor } from '../core/jobs.ts';
import { madeOf } from '../core/name.ts';
import { placesOf } from '../core/places.ts';
import { only, type CarRecord } from '../core/records.ts';
import { stackOf } from '../core/papers/stack.ts';
import { symptomOf } from '../core/symptoms.ts';
import { at, type OfCar } from './actions.ts';
import { OverStage, topEdge, useWide } from './Bay.tsx';
import { Care } from './care/Care.tsx';
import { JobPage } from './care/JobPage.tsx';
import { CheckUps } from './CheckUps.tsx';
import { PartPage } from './finder/PartPage.tsx';
import { Parts } from './finder/Parts.tsx';
import { ForClaude } from './ForClaude.tsx';
import { Log } from './log/Log.tsx';
import { Overview } from './Overview.tsx';
import { PaperPage } from './papers/PaperPage.tsx';
import { Arrow, Check, Flag } from './parts.tsx';
import { PlacePage } from './PlacePage.tsx';
import { ProblemPage } from './ProblemPage.tsx';
import { goInstead, keyOf, link, stepBack, type Open, type Route } from './route.ts';
import { pointAtParts } from './scene.ts';
import { shownOf, type Shown } from './shown.ts';
import { fit } from './type-size.ts';
import { Vitals } from './Vitals.tsx';
import { NoticedPage } from './wrong/NoticedPage.tsx';
import { SymptomPage } from './wrong/SymptomPage.tsx';

interface Props extends OfCar {
  route: Route;
  onUnits: (units: OfCar['units']) => void;
  /** The check-up that was made a moment ago. What it found lights up one after another. */
  fresh: string | null;
  /** Called once that has begun, so it doesn't happen again on a later visit. */
  onGreeted: () => void;
  /** Whether it is on the disk and not only on this page. */
  kept: boolean;
}

const TABS = [
  [undefined, 'Overview'],
  ['care', 'Care'],
  ['parts', 'Parts'],
  ['log', 'Log'],
  ['readings', 'Check-ups'],
] as const;

/** One car: what to do next, what it needs, what happened to it and what it says itself. */
export function CarPage({ route, onUnits, fresh, onGreeted, kept, ...shared }: Props) {
  const { now, demo, units } = shared;
  const { car, looks, checkUps, verdict } = now;

  /** What a page about one thing was opened from. It waits behind that page and keeps everything that was unfolded in it. */
  const [list, setList] = useState(() => (route.open ? at(shared) : route));
  if (!route.open && link(route) !== link(list)) setList(route);
  const { tab } = list;

  const index = tab === 'readings' ? Math.max(0, checkUps.findIndex((checkUp) => keyOf(checkUp) === list.entry)) : 0;
  const shown = useMemo(() => shownOf(now, index, units), [now, index, units]);

  const detail = route.open ? pageOf(route.open, shown, shared) : null;
  const isLost = route.open !== undefined && detail === null;
  useEffect(() => {
    // It was deleted, or this check-up doesn't know it.
    if (isLost) stepBack(list);
  }, [isLost, list]);
  useEffect(() => {
    if (detail === null) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) stepBack(list);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  /** Whether the check-up ran a moment ago. */
  const [greets] = useState(fresh !== null && fresh === checkUps[0]?.id);
  useEffect(onGreeted, [onGreeted]);

  // Over the picture where there is room for both, and among the words where there isn't.
  const wide = useWide();
  const vitals = shown && (
    <Vitals
      checkUp={shown.checkUp}
      earlier={shown.earlier}
      looks={looks}
      units={units}
      onPoint={(parts) => pointAtParts(looks, parts)}
      onOpen={() => goInstead(at(shared, { tab: 'readings', entry: index > 0 ? keyOf(shown.checkUp) : undefined }))}
    />
  );
  const amongWords = wide ? null : vitals;

  return (
    <>
      {/* A receipt lies where the car was, and these have nothing to do with it. */}
      {wide && vitals && route.open?.is !== 'paper' && <OverStage>{vitals}</OverStage>}
      <Activity mode={detail === null ? 'visible' : 'hidden'}>
        <div className="page car">
          <CarTitle car={car} />
          <div className="now">
            <p className="verdict" aria-live="polite">
              {verdict.look && <Flag />}
              {verdict.text}
            </p>
            {greets && (
              <p className="saved">
                <Check />
                {kept && !demo ? 'Saved.' : 'Check-up done.'} {!demo && 'You can unplug the adapter now.'}
              </p>
            )}
            <Mileage {...shared} />
          </div>
          <div className="actions">
            <a className="button main" href={link(at(shared, { page: 'new' }))}>
              Log something
            </a>
            {now.takesAdapter && (
              <a className="button" href={link(at(shared, { page: 'check-up' }))}>
                Run a check-up
              </a>
            )}
            <div className="for-claude">
              <ForClaude {...shared} question={(car) => `What should I do next on ${car}?`} both />
            </div>
          </div>
          <Tabs chosen={tab} onChoose={(chosen) => goInstead(at(shared, { tab: chosen }))} />
          <Panel of={link(list)} tab={tab}>
            {tab === 'care' ? (
              <Care {...shared} />
            ) : tab === 'parts' ? (
              <Parts {...shared} />
            ) : tab === 'log' ? (
              <Log {...shared} />
            ) : tab === 'readings' ? (
              <CheckUps {...shared} shown={shown} vitals={amongWords} onUnits={onUnits} />
            ) : (
              <Overview {...shared} shown={shown} vitals={amongWords} greets={greets} />
            )}
          </Panel>
        </div>
      </Activity>
      {detail !== null && (
        <div className="page detail" key={`${route.open?.is} ${route.open?.id}`}>
          <button type="button" className="back" onClick={() => stepBack(list)}>
            <Arrow to="left" />
            Back
          </button>
          {detail}
        </div>
      )}
    </>
  );
}

/** What was opened, or `null` if this car doesn't have it. */
function pageOf({ is, id }: Open, shown: Shown | undefined, shared: OfCar): ReactNode {
  const { looks, entries, papers } = shared.now;
  if (is === 'job') {
    const job = jobFor(id, looks);
    return job && <JobPage {...shared} job={job} />;
  }
  if (is === 'part') return <PartPage {...shared} id={id} />;
  if (is === 'paper') {
    const paper = papers.find((one) => keyOf(one) === id);
    // Every page of an invoice leads to the whole of it.
    return paper ? <PaperPage {...shared} paper={stackOf(paper, papers)[0] ?? paper} /> : null;
  }
  if (is === 'symptom') {
    const symptom = symptomOf(id);
    return symptom && <SymptomPage {...shared} symptom={symptom} />;
  }
  if (is === 'noticed') {
    const entry = only(entries, 'noticed').find((one) => keyOf(one) === id);
    return entry ? <NoticedPage {...shared} entry={entry} /> : null;
  }
  if (is === 'place') {
    const place = placesOf(looks).find((one) => one.id === id);
    return place ? <PlacePage {...shared} shown={shown} place={place} /> : null;
  }
  const problem = shown?.problems.find((one) => one.id === id);
  return shown && problem ? <ProblemPage {...shared} shown={shown} problem={problem} /> : null;
}

/** "2008 Pontiac" small and "Torrent" as large as it fits, or "2008 Pontiac Torrent" and what its owner calls it. */
function CarTitle({ car }: { car: CarRecord }) {
  const { made, model } = madeOf(car);
  return (
    <h1 className="car-title">
      {made && <span className="made">{made} </span>}
      <span className="model" style={fit(model)}>
        {model}
      </span>
    </h1>
  );
}

/** Everything in the care plan goes by it, so it is always in sight and easy to put right. */
function Mileage(shared: OfCar) {
  const { mileage, today } = shared.now.care;
  const { last, now } = mileage;
  if (!last || now === null) return null;
  const isRead = daysBetween(last.on, today) === 0;
  return (
    <p className="soft">
      <span title={isRead ? undefined : `${formatDistance(last.km, shared.units)} on ${formatOn(last.on)}`}>
        {isRead ? formatDistance(last.km, shared.units) : `About ${formatGuess(now, shared.units)}`}
      </span>
      {', '}
      <a className="quiet" href={link(at(shared, { page: 'new', kind: 'mileage' }))}>
        update the mileage
      </a>
    </p>
  );
}

/** What the chosen tab shows. Whoever comes from further down starts at the top of it. */
function Panel({ of, tab, children }: { of: string; tab: Tab; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef(of);
  useLayoutEffect(() => {
    if (last.current === of) return;
    last.current = of;
    const tabs = panel.current?.previousElementSibling;
    if (tabs && tabs.getBoundingClientRect().top < topEdge()) tabs.scrollIntoView({ block: 'start' });
  }, [of]);
  return (
    <div className="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab ?? 'overview'}`} ref={panel}>
      {children}
    </div>
  );
}

type Tab = Route['tab'];

function Tabs({ chosen, onChoose }: { chosen: Tab; onChoose: (tab: Tab) => void }) {
  const list = useRef<HTMLDivElement>(null);
  function move(event: KeyboardEvent) {
    const current = TABS.findIndex(([tab]) => tab === chosen);
    const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + TABS.length) % TABS.length;
    onChoose(TABS[target]?.[0]);
    (list.current?.children[target] as HTMLElement | undefined)?.focus();
  }
  return (
    <div className="tabs" role="tablist" aria-label="About this car" ref={list} onKeyDown={move}>
      {TABS.map(([tab, name]) => (
        <button
          key={name}
          type="button"
          role="tab"
          id={`tab-${tab ?? 'overview'}`}
          aria-controls="panel"
          aria-selected={tab === chosen}
          tabIndex={tab === chosen ? 0 : -1}
          onClick={() => onChoose(tab)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
