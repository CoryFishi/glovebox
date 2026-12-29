import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { demoRecords } from '../core/demo.ts';
import type { Units } from '../core/format.ts';
import { dayOf } from '../core/days.ts';
import type { Looks } from '../core/looks.ts';
import { more } from '../core/more.ts';
import { plateAmong, titleOf } from '../core/name.ts';
import { asksOn, carNow } from '../core/now.ts';
import { papers } from '../core/papers.ts';
import { carsIn, type GloveboxRecord } from '../core/records.ts';
import { at } from './actions.ts';
import { AddCar } from './AddCar.tsx';
import { Bar } from './Bar.tsx';
import { Bay, SlotProvider } from './Bay.tsx';
import { Setup } from './care/Setup.tsx';
import { CarPage } from './CarPage.tsx';
import { CheckUpRun } from './CheckUpRun.tsx';
import { DataPage } from './DataPage.tsx';
import { DesktopShelf } from './desktop-shelf.ts';
import { desktop } from './desktop.ts';
import { Garage } from './Garage.tsx';
import { NEW_ISSUE, SOURCE } from './links.ts';
import { useLoaded } from './loaded.ts';
import { EditEntry } from './log/EditEntry.tsx';
import { NewEntry } from './log/NewEntry.tsx';
import { DropArea } from './papers/DropArea.tsx';
import { Papers } from './papers/Papers.tsx';
import { Reading } from './papers/Reading.tsx';
import { IntakeProvider } from './papers/use-intake.ts';
import { MessageBar, type Message, type Say } from './parts.tsx';
import { go, goInstead, isLeaving, keyOf, link, useRoute, type Route } from './route.ts';
import { InboxInMemory, inboxOfApp, inboxOfBrowser } from './scan/inbox.ts';
import { Intake } from './scan/intake.ts';
import { BrowserShelf, Shelf } from './shelf.ts';
import { arrive } from './spots.ts';
import type { StageCar } from './stage/Stage.tsx';
import { recallUnits, rememberUnits } from './units.ts';
import { TYPICAL, Welcome } from './Welcome.tsx';

const ownShelf = desktop ? new DesktopShelf(desktop) : new BrowserShelf();
const demoShelf = new Shelf();

const ownIntake = new Intake({ shelf: ownShelf, inbox: desktop ? inboxOfApp(desktop) : inboxOfBrowser() });
const demoIntake = new Intake({ shelf: demoShelf, inbox: new InboxInMemory(), demo: true });

/** The records, once everything has loaded that can read them. Until then those from before, so that nobody loses a form. */
function useReadable(shelf: Shelf, records: GloveboxRecord[] | null, onMissing: () => void): GloveboxRecord[] | null {
  const hasPapers = records?.some(({ kind }) => kind === 'paper') ?? false;
  const isLoaded = useLoaded(papers, hasPapers, onMissing);
  const last = useRef<{ shelf: Shelf; records: GloveboxRecord[] | null }>({ shelf, records: null });
  if (isLoaded || !hasPapers) last.current = { shelf, records };
  return last.current.shelf === shelf ? last.current.records : null;
}

/** The car being added or changed, as it stands in the bay while its owner is still typing. */
const DRAFT = 'draft';

export function App() {
  const route = useRoute();
  const { demo, page } = route;
  const shelf = demo ? demoShelf : ownShelf;
  const { records: all, forgetful, folder } = useSyncExternalStore(shelf.subscribe, shelf.state);
  const [units, setUnits] = useState(recallUnits);
  const [message, setMessage] = useState<(Message & { at: number }) | null>(null);
  const say = useCallback<Say>((text, undo, see, isAsked) => setMessage(text ? { text, undo, see, isAsked, at: performance.now() } : null), []);
  const sayMissing = useCallback(() => say('Glovebox couldn’t load everything. Check your connection. It keeps trying by itself.'), [say]);
  const records = useReadable(shelf, all, sayMissing);
  const hasExample = useLoaded(more, demo, sayMissing);
  /** Adds to what was just said, and one Undo takes back both. */
  const sayAlso = useCallback<Say>((text, undo, see, isAsked) => {
    setMessage((last) => ({
      text: last ? `${last.text} ${text}` : text,
      undo: oneAfterTheOther(undo, last?.undo),
      see: last?.see ?? see,
      isAsked: isAsked && (!last || last.isAsked),
      at: performance.now(),
    }));
  }, []);
  const hush = useCallback(() => setMessage(null), []);
  /** When somebody last pressed something. */
  const pressed = useRef(0);
  useEffect(() => {
    const onPress = ({ timeStamp }: Event) => void (pressed.current = timeStamp);
    const kinds = ['pointerdown', 'keydown'];
    for (const kind of kinds) addEventListener(kind, onPress, true);
    return () => kinds.forEach((kind) => removeEventListener(kind, onPress, true));
  }, []);
  const changeUnits = useCallback((chosen: Units) => {
    setUnits(chosen);
    rememberUnits(chosen);
  }, []);
  /** The check-up that was made a moment ago. Its page tells once, one after another, what it found. */
  const [fresh, setFresh] = useState<string | null>(null);
  const greeted = useCallback(() => setFresh(null), []);

  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      setToday(dayOf(new Date()));
      void ownShelf.load();
    };
    load();
    // Picks up what changed in another tab or in the folder, because not every drive says so by itself.
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    // Whoever leaves the page open overnight comes back to it on another day.
    const clock = setInterval(() => setToday(dayOf(new Date())), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
      clearInterval(clock);
    };
  }, []);

  useEffect(() => {
    if (demo && hasExample && !demoShelf.state().records) void demoRecords().then((made) => demoShelf.save(...made));
  }, [demo, hasExample]);

  const intake = demo ? demoIntake : ownIntake;
  const { stuck } = useSyncExternalStore(intake.subscribe, intake.state);
  useEffect(() => intake.start(say, sayAlso), [intake, say, sayAlso]);

  const cars = useMemo(() => records && carsIn(records).map((car) => carNow(car, records, units, today)), [records, units, today]);
  const own = cars?.map(({ car }) => car) ?? [];
  const about = page !== 'add' && page !== 'data' && page !== 'papers';
  // With only one car, there is no choice to make.
  const now = about ? (cars?.find(({ car }) => car.id === route.car) ?? (route.car === undefined && cars?.length === 1 ? cars[0] : undefined)) : undefined;
  const shown = now?.car;

  const [draft, setDraft] = useState<{ name: string; looks: Looks } | null>(null);
  const drafting = page === 'add' || page === 'looks';
  useEffect(() => {
    if (!drafting) setDraft(null);
  }, [drafting]);
  const showDraft = useCallback((name: string, looks: Looks) => setDraft({ name, looks }), []);

  useEffect(() => {
    document.title = shown ? `${titleOf(shown)} – Glovebox` : 'Glovebox';
  }, [shown]);

  const column = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [controls, setControls] = useState<HTMLElement | null>(null);
  const [bench, setBench] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ controls, bench }), [controls, bench]);
  // The tabs of a car are one place, and so are its check-ups. Whoever goes through them stays where they are.
  const { tab: _, entry, ...rest } = route;
  const place = link({ ...rest, ...(shown && { car: shown.id }), ...(page === 'edit' && { entry }) });
  const lastPlace = useRef(place);
  useLayoutEffect(() => {
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    // Whoever moves on has read it, and it would cover the next form. What a form just saved is told on the page it leads to,
    // and a computer busy with receipts can take seconds to get there. Undo would be gone before anybody saw it.
    const isRead = ({ at }: { at: number }) => performance.now() - at > (pressed.current > at ? 1000 : 10_000);
    setMessage((last) => (last && isRead(last) ? null : last));
    arrive();
  }, [place]);

  let content: ReactNode = null;
  if (records && cars) {
    if (page === 'data') content = <DataPage records={records} cars={own} folder={folder} shelf={ownShelf} units={units} onUnits={changeUnits} say={say} />;
    else if (page === 'add') content = <AddCar cars={own} shelf={shelf} onLooks={showDraft} say={say} />;
    else if (page === 'papers') content = <Papers cars={cars} demo={demo} units={units} shelf={shelf} say={say} />;
    else if (cars.length === 0 && route.car === undefined) content = <Welcome />;
    else if (route.car === undefined && !now) content = <Garage cars={cars} demo={demo} units={units} />;
    else if (!now) content = <NotHere />;
    else if (page === 'looks') content = <AddCar key={now.car.id} cars={own} car={now.car} shelf={shelf} onLooks={showDraft} say={say} />;
    else if (page === 'check-up') content = <CheckUpRun key={now.car.id} now={now} cars={own} demo={demo} shelf={shelf} say={say} onDone={setFresh} />;
    else {
      const shared = { now, demo, units, shelf, say };
      if (page === 'setup') content = <Setup key={now.car.id} {...shared} />;
      else if (page === 'new') content = <NewEntry key={place} {...shared} kind={route.kind} about={route.about ?? {}} />;
      else if (page === 'edit') {
        const wanted = now.entries.find((one) => keyOf(one) === entry);
        content = wanted ? <EditEntry key={place} {...shared} entry={wanted} /> : <Gone to={at(shared, { tab: 'log' })} />;
      } else content = <CarPage key={now.car.id} {...shared} route={route} onUnits={changeUnits} fresh={fresh} onGreeted={greeted} kept={!forgetful} />;
    }
  }

  const names = (cars ?? []).map(({ car }) => titleOf(car));
  const inBay: StageCar[] = (cars ?? []).map(({ car, looks, verdict }) => ({
    id: car.id,
    plate: plateAmong(titleOf(car), names),
    ...(page === 'looks' && draft && car === shown ? draft : { name: titleOf(car), looks }),
    needsLook: verdict.look,
  }));
  if (page === 'add' && draft) inBay.push({ id: DRAFT, ...draft, needsLook: false });
  if (cars && inBay.length === 0) inBay.push(TYPICAL);
  const isInView = !!message?.isAsked && (page === 'papers' || (!!message.see && link(message.see) === link(route)));
  const front = page === 'add' ? (draft ? DRAFT : null) : (shown?.id ?? (inBay.length === 1 ? inBay[0]!.id : null));

  return (
    <IntakeProvider value={intake}>
      <Bar route={route} cars={cars} shown={shown} waiting={stuck.length + asksOn((cars ?? []).flatMap(({ waiting }) => waiting))} bar={bar} />
      <main className="column" ref={column} tabIndex={-1}>
        {folder?.unreadable ? (
          page !== 'data' && (
            <aside className="notice" role="alert">
              <p>
                {folder.unreadable.length === 1
                  ? `Glovebox can’t read the file “${folder.unreadable[0]}”, so it leaves it alone. Your changes don’t get into it.`
                  : `Glovebox can’t read ${folder.unreadable.length} files in your folder, so it leaves them alone. Your changes don’t get into them.`}
              </p>
              <a href={link({ demo: false, page: 'data' })}>Go to your data</a>
            </aside>
          )
        ) : (
          forgetful &&
          !demo && (
            <aside className="notice" role="alert">
              <p>{desktop ? 'The folder with your cars can’t be written to. Save a copy before you close Glovebox.' : 'This browser isn’t keeping what you log. Save a copy before you close the page.'}</p>
              <a href={link({ demo: false, page: 'data' })}>Go to your data</a>
            </aside>
          )
        )}
        {folder && folder.state !== 'connected' && page !== 'data' && (
          <aside className="notice">
            <p>What you log doesn’t reach the folder “{folder.name}” right now.</p>
            <a href={link({ demo: false, page: 'data' })}>Reconnect it</a>
          </aside>
        )}
        <SlotProvider value={slots}>{content}</SlotProvider>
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
      </main>
      <Bay cars={inBay} current={front} onPickCar={(car) => own.some(({ id }) => id === car) && go({ demo, page: 'car', car })} bar={bar} column={column} onSlot={setControls} onBench={setBench} />
      <div className="news">
        <Reading />
        <MessageBar message={message} isInView={isInView} onDone={hush} />
      </div>
      <DropArea car={shown?.id} say={say} />
    </IntakeProvider>
  );
}

function oneAfterTheOther(...steps: Message['undo'][]): Message['undo'] {
  const all = steps.filter((step) => step !== undefined);
  if (all.length === 0) return undefined;
  return async () => {
    for (const step of all) await step();
  };
}

/** For the address of something that was deleted. */
function Gone({ to }: { to: Route }) {
  useEffect(() => {
    // Whoever deletes it from its own page is about to leave anyway.
    const timer = setTimeout(() => isLeaving() || goInstead(to), 60);
    return () => clearTimeout(timer);
  });
  return null;
}

function NotHere() {
  return (
    <section className="page">
      <h1>This car isn’t {desktop ? 'here' : 'in this browser'}</h1>
      <p>It was deleted, or it was saved {desktop ? 'on another computer' : 'in another browser'}. You can bring it here with a copy.</p>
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
