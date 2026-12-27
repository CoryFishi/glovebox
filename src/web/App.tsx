import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { headlineOf } from '../core/compare.ts';
import { demoRecords } from '../core/demo.ts';
import { unitsFor, type Units } from '../core/format.ts';
import { carsIn, checkUpsOf, notesOf, type CarRecord, type GloveboxRecord } from '../core/records.ts';
import { AddCar } from './AddCar.tsx';
import { CarPage } from './CarPage.tsx';
import { CheckUpRun } from './CheckUpRun.tsx';
import { DataPage } from './DataPage.tsx';
import { NEW_ISSUE, SOURCE } from './links.ts';
import { MessageBar, type Message, type Say } from './parts.tsx';
import { link, useRoute, type Route } from './route.ts';
import { BrowserShelf, Shelf } from './shelf.ts';

const ownShelf = new BrowserShelf();
const demoShelf = new Shelf();

/** Small choices of this browser. Losing them does no harm, so a refusal is ignored. */
const recall = (name: string) => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
};
const remember = (name: string, value: string) => {
  try {
    localStorage.setItem(name, value);
  } catch {}
};

export function App() {
  const route = useRoute();
  const shelf = route.demo ? demoShelf : ownShelf;
  const { records, forgetful, folder } = useSyncExternalStore(shelf.subscribe, shelf.state);
  const [units, setUnits] = useState<Units>(() => {
    const chosen = recall('units');
    return chosen === 'us' || chosen === 'metric' ? chosen : unitsFor(navigator.language);
  });
  const [message, setMessage] = useState<Message | null>(null);
  const say = useCallback<Say>((text, undo) => setMessage({ text, ...(undo && { undo }) }), []);
  const hush = useCallback(() => setMessage(null), []);

  useEffect(() => {
    const load = () => {
      if (document.visibilityState === 'visible') void ownShelf.load();
    };
    load();
    // Picks up what changed in another tab or in the folder.
    document.addEventListener('visibilitychange', load);
    return () => document.removeEventListener('visibilitychange', load);
  }, []);

  useEffect(() => {
    if (route.demo && !demoShelf.state().records) void demoRecords().then((made) => demoShelf.save(...made));
  }, [route.demo]);

  const cars = carsIn(records ?? []);
  const wanted = route.car ?? (route.demo ? undefined : recall('car'));
  const car = cars.find(({ id }) => id === wanted) ?? (route.car ? undefined : cars[0]);
  const shown = route.page === 'car' || route.page === 'check-up' ? car : undefined;
  useEffect(() => {
    if (shown && !route.demo) remember('car', shown.id);
    document.title = shown ? `${shown.name} – Glovebox` : 'Glovebox';
  }, [shown, route.demo]);

  const main = useRef<HTMLElement>(null);
  const place = link(route);
  const lastPlace = useRef(place);
  useEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [place]);

  let page: ReactNode = null;
  if (records) {
    if (route.page === 'data') page = <DataPage records={records} cars={cars} folder={folder} shelf={ownShelf} say={say} />;
    else if (route.page === 'add' || (cars.length === 0 && !route.car)) page = <AddCar cars={cars} shelf={shelf} units={units} />;
    else if (!car) page = <NotHere />;
    else if (route.page === 'check-up') page = <CheckUpRun key={car.id} car={car} cars={cars} demo={route.demo} shelf={shelf} say={say} />;
    else {
      page = (
        <CarPage
          key={car.id}
          car={car}
          checkUps={checkUpsOf(records, car.id)}
          notes={notesOf(records, car.id)}
          units={units}
          onUnits={(chosen) => {
            setUnits(chosen);
            remember('units', chosen);
          }}
          demo={route.demo}
          shelf={shelf}
          say={say}
        />
      );
    }
  }

  return (
    <>
      <Top route={route} records={records} cars={cars} shown={shown} units={units} />
      {route.demo && (
        <aside>
          <p>These cars are pretend, and nothing you do here is saved.</p>
          <a href={link({ demo: false, page: 'car' })}>Use your own car</a>
        </aside>
      )}
      {forgetful && (
        <aside role="alert">
          <p>This browser isn’t keeping your check-ups. Save a copy before you close the page.</p>
          <a href={link({ demo: false, page: 'data' })}>Go to your data</a>
        </aside>
      )}
      {folder && folder.state !== 'connected' && route.page !== 'data' && (
        <aside>
          <p>New check-ups don’t reach the folder “{folder.name}” right now.</p>
          <a href={link({ demo: false, page: 'data' })}>Reconnect it</a>
        </aside>
      )}
      <main ref={main} tabIndex={-1}>
        {page}
      </main>
      <footer>
        <p>Glovebox only reads from the car. It doesn’t replace a mechanic.</p>
        <ul>
          <li>
            <a href={SOURCE}>Source code</a>
          </li>
          <li>
            <a href={NEW_ISSUE}>Report a problem</a>
          </li>
          <li>
            <a href="licenses.txt">Licenses</a>
          </li>
        </ul>
      </footer>
      <MessageBar message={message} onDone={hush} />
    </>
  );
}

function Top({ route, records, cars, shown, units }: { route: Route; records: GloveboxRecord[] | null; cars: CarRecord[]; shown: CarRecord | undefined; units: Units }) {
  const needsLook = ({ id }: CarRecord) => {
    const [latest, ...earlier] = checkUpsOf(records ?? [], id);
    return latest !== undefined && headlineOf(latest, earlier, units).look;
  };
  const current = (is: boolean) => (is ? 'page' : undefined);

  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    // Brings the car's tab into view where they don't all fit. Only sideways, so the page itself stays put.
    const tab = tabs.current?.querySelector<HTMLElement>('[aria-current]');
    if (tab) tabs.current?.scrollTo({ left: tab.offsetLeft - (tabs.current.clientWidth - tab.offsetWidth) / 2 });
  }, [shown?.id]);

  return (
    <header>
      <a className="name" href={link({ demo: false, page: 'car' })}>
        Glovebox
      </a>
      {cars.length > 0 && (
        <nav className="cars" aria-label="Cars" ref={tabs}>
          {cars.map((car) => (
            <a key={car.id} href={link({ demo: route.demo, page: 'car', car: car.id })} aria-current={current(car.id === shown?.id)}>
              {car.name}
              {needsLook(car) && <span className="hidden">, needs a look</span>}
              {needsLook(car) && <span className="lamp" title="Needs a look" />}
            </a>
          ))}
        </nav>
      )}
      {!route.demo && records && (
        <nav className="more" aria-label="More">
          {cars.length > 0 && (
            <a href={link({ demo: false, page: 'add' })} aria-current={current(route.page === 'add')}>
              Add a car
            </a>
          )}
          <a href={link({ demo: false, page: 'data' })} aria-current={current(route.page === 'data')}>
            {cars.length > 0 ? 'Your data' : 'Bring your data'}
          </a>
        </nav>
      )}
    </header>
  );
}

function NotHere() {
  return (
    <section className="narrow">
      <h1>This car isn’t in this browser</h1>
      <p>It was deleted, or it was saved in another browser. You can bring it here with a copy.</p>
      <div className="actions">
        <a className="button main" href={link({ demo: false, page: 'car' })}>
          Show my cars
        </a>
        <a className="button" href={link({ demo: false, page: 'data' })}>
          Add from a copy
        </a>
      </div>
    </section>
  );
}
