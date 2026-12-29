import { useEffect, useRef, useState } from 'react';
import { runCheckUp, type Stage } from '../core/checkup.ts';
import { demoLink } from '../core/demo.ts';
import { CarError, type Link, type Trouble } from '../core/elm.ts';
import type { Looks } from '../core/looks.ts';
import { more } from '../core/more.ts';
import { theCar, titleOf } from '../core/name.ts';
import type { CarNow } from '../core/now.ts';
import type { Part } from '../core/parts.ts';
import { placesOf } from '../core/places.ts';
import { READINGS } from '../core/readings.ts';
import { changed, ownerOf, recordId, type CarRecord, type CheckUp } from '../core/records.ts';
import { scroller, topOfWords } from './Bay.tsx';
import { chooseAdapter, connect, hasBluetooth, type Adapter } from './bluetooth.ts';
import { desktop, type Device } from './desktop.ts';
import { NEW_ISSUE } from './links.ts';
import { Check, CopyButton, type Say } from './parts.tsx';
import { goInstead } from './route.ts';
import { useScene } from './scene.ts';
import type { Shelf } from './shelf.ts';

type Phase =
  | { is: 'ready' }
  /** Only in the desktop app. A browser shows its own list. */
  | { is: 'choosing'; everything: boolean }
  | { is: 'running'; stage: Stage }
  | { is: 'failed'; trouble: keyof typeof HELP; details: string }
  | { is: 'mixed up'; checkUp: CheckUp; other: CarRecord | null };

const HELP: Record<Exclude<Trouble, 'cancelled'> | 'unexpected', { title: string; fix: string }> = {
  'no-bluetooth': { title: 'Bluetooth is off or missing', fix: 'Switch Bluetooth on for this device and try again.' },
  disconnected: {
    title: 'No connection to the adapter',
    fix: 'Push the adapter all the way in, stay close to it, and close other car apps that may be using it.',
  },
  silent: { title: 'The adapter doesn’t answer', fix: 'Unplug it, wait a few seconds and plug it back in.' },
  'no-car': {
    title: 'The adapter works, but the car doesn’t answer',
    fix: 'Start the engine, or at least switch the ignition on. A hybrid has to show Ready on the dash.',
  },
  'not-an-adapter': {
    title: 'Glovebox can’t talk to this device',
    fix: 'Pick your adapter from the list. A Veepeak shows up as VEEPEAK. Adapters that only have Wi-Fi or the older kind of Bluetooth don’t work.',
  },
  unexpected: { title: 'Something went wrong', fix: 'Try again. If it keeps happening, please report it with the details below.' },
};

interface Props {
  now: CarNow;
  cars: CarRecord[];
  demo: boolean;
  shelf: Shelf;
  say: Say;
  /** Called with the check-up that was just saved. */
  onDone: (checkUp: string) => void;
}

export function CheckUpRun({ now: { car, looks }, cars, demo, shelf, say, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>({ is: 'ready' });
  const [asked, setAsked] = useState<Asked | null>(null);
  const adapter = useRef<Adapter | null>(null);
  const abort = useRef<AbortController | null>(null);
  const search = useRef<Promise<unknown>>(Promise.resolve());
  const stop = () => {
    abort.current?.abort();
    desktop?.bluetooth.cancel();
  };
  useEffect(() => stop, []);

  const top = useRef<HTMLHeadingElement>(null);
  const shownPhase = useRef(phase.is);
  useEffect(() => {
    // What is on the page now is another one, so whoever listens or uses the keyboard starts at its top.
    if (shownPhase.current === phase.is) return;
    shownPhase.current = phase.is;
    top.current?.focus({ preventScroll: true });
    const page = scroller();
    page?.scrollTo(0, Math.min(page.scrollTop, topOfWords()));
  }, [phase.is]);

  useScene(sceneOf(phase, asked));

  async function start(which: 'same adapter' | 'choose' | 'choose from everything') {
    const attempt = (abort.current = new AbortController());
    const { signal } = attempt;
    let lock: WakeLockSentinel | undefined;
    try {
      let link: Link;
      if (demo) {
        await more.load();
        if (signal.aborted) return;
        link = demoLink(car.id);
      } else {
        if (which !== 'same adapter' || !adapter.current) {
          const everything = which === 'choose from everything';
          if (desktop) setPhase({ is: 'choosing', everything });
          // One search at a time. The one before has been stopped, but takes a moment to end.
          await search.current;
          if (signal.aborted) return;
          const searching = chooseAdapter(everything);
          search.current = searching.catch(() => {});
          const chosen = await searching;
          if (signal.aborted) return;
          if (!chosen) return setPhase({ is: 'ready' });
          adapter.current = chosen;
        }
        setPhase({ is: 'running', stage: 'adapter' });
        // Before the connection, which would stay open if this didn't come.
        await more.load();
        if (signal.aborted) return;
        lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
        link = await connect(adapter.current, signal);
      }
      setAsked(null);
      const checkUp = await runCheckUp(listenIn(link, looks, setAsked), {
        car: car.id,
        pretend: demo,
        signal,
        onProgress: (stage) => setPhase((last) => (last.is === 'running' && last.stage === stage ? last : { is: 'running', stage })),
      });
      const { fits, other } = ownerOf(checkUp.vinEnd, car, cars);
      if (fits) await keep(checkUp, car);
      else setPhase({ is: 'mixed up', checkUp, other });
    } catch (error) {
      if (signal.aborted) return abort.current === attempt ? setPhase({ is: 'ready' }) : undefined;
      const known = error instanceof CarError && error.trouble !== 'cancelled' ? error.trouble : 'unexpected';
      const log = error instanceof CarError ? error.log : [];
      setPhase({ is: 'failed', trouble: known, details: [String(error), navigator.userAgent, ...log].join('\n') });
    } finally {
      void lock?.release();
    }
  }

  async function keep(checkUp: CheckUp, owner: CarRecord) {
    // It took a while, and Claude may have renamed the car since.
    const latest = shelf.state().records?.find((record) => record.kind === 'car' && record.id === owner.id) as CarRecord | undefined;
    const { vinEnd } = checkUp;
    const learned = vinEnd !== null && vinEnd !== owner.vinEnd;
    const id = recordId(owner.id, 'check-up', new Date(checkUp.at));
    await shelf.save({ ...checkUp, car: owner.id, id }, ...(learned && !demo ? [changed(latest ?? owner, { vinEnd })] : []));
    onDone(id);
    leave(owner);
  }

  /** Replaces this page in the history, so "back" doesn't lead into a finished check-up. */
  const leave = (to: CarRecord) => goInstead({ demo, page: 'car', car: to.id });

  if (phase.is === 'choosing') {
    return (
      <Adapters
        title={top}
        everything={phase.everything}
        onCancel={() => {
          stop();
          setPhase({ is: 'ready' });
        }}
        onEverything={() => {
          stop();
          void start('choose from everything');
        }}
      />
    );
  }

  if (phase.is === 'running') return <Running title={top} car={car} stage={phase.stage} asked={asked} onCancel={() => abort.current?.abort()} />;

  if (phase.is === 'failed') {
    const { title, fix } = HELP[phase.trouble];
    // Without Bluetooth nobody has chosen one yet.
    const again = phase.trouble === 'not-an-adapter' || phase.trouble === 'no-bluetooth' ? 'choose' : 'same adapter';
    return (
      <section className="page">
        <h1 ref={top} tabIndex={-1}>
          {title}
        </h1>
        <p className="lead">{fix} Nothing was saved.</p>
        <div className="actions">
          <button type="button" className="button main" onClick={() => void start(again)}>
            Try again
          </button>
          {again !== 'choose' && !demo && (
            <button type="button" className="button" onClick={() => void start('choose')}>
              Choose another adapter
            </button>
          )}
        </div>
        <section>
          <h2>If it keeps happening</h2>
          <p>
            Copy the details, then <a href={NEW_ISSUE}>report the problem on GitHub</a>. They hold what Glovebox and the car said to each other, without the VIN.
          </p>
          <div className="actions">
            <CopyButton text={() => phase.details} copied="Copied." say={say}>
              Copy the details
            </CopyButton>
          </div>
        </section>
      </section>
    );
  }

  if (phase.is === 'mixed up') {
    const { checkUp, other } = phase;
    return (
      <section className="page">
        <h1 ref={top} tabIndex={-1}>
          Is this {theCar(titleOf(car))}?
        </h1>
        <p className="lead">
          The car says its VIN ends in {checkUp.vinEnd}. {other ? `That is ${theCar(titleOf(other))}.` : `Until now, it ended in ${car.vinEnd}.`}
        </p>
        <div className="actions stacked">
          {other && (
            <button type="button" className="button main" onClick={() => void keep(checkUp, other)}>
              Save to {theCar(titleOf(other))}
            </button>
          )}
          <button type="button" className="button" onClick={() => void keep(checkUp, car)}>
            Save to {theCar(titleOf(car))}
          </button>
          <button type="button" className="button" onClick={() => leave(car)}>
            Don’t save
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page">
      <h1 ref={top} tabIndex={-1}>
        Check {theCar(titleOf(car))}
      </h1>
      <ol className="steps">
        <li>
          <h2>Plug the adapter in</h2>
          <p>Park first. The socket is under the dashboard, near the steering wheel.</p>
        </li>
        <li>
          <h2>Start the engine</h2>
          <p>Only outdoors, never in a garage, not even with the door open. A hybrid has to show Ready on the dash. If it won’t start, or a warning told you to turn it off, only switch the ignition on.</p>
        </li>
        <li>
          <h2>{demo ? 'Start the check-up' : 'Connect'}</h2>
          <p>
            {demo
              ? 'Here in the demo, a pretend car answers.'
              : desktop
                ? 'Glovebox looks for adapters nearby. A Veepeak shows up as VEEPEAK.'
                : 'Choose the adapter from the list your browser opens. A Veepeak shows up as VEEPEAK.'}
          </p>
          {demo ? (
            <button type="button" className="button main" onClick={() => void start('choose')}>
              Start the check-up
            </button>
          ) : hasBluetooth() ? (
            <div className="actions">
              <button type="button" className="button main" onClick={() => void start('choose')}>
                {desktop ? 'Find the adapter' : 'Choose the adapter'}
              </button>
              {!desktop && (
                <button type="button" className="button" onClick={() => void start('choose from everything')}>
                  It isn’t in the list
                </button>
              )}
            </div>
          ) : (
            <NoBluetooth />
          )}
        </li>
      </ol>
      <p className="soft">Check-ups compare best if the engine is warm and idling each time.</p>
    </section>
  );
}

const SOCKET: Part[] = ['diagnostic-plug'];
const COMPUTERS: Part[] = ['engine-computer', 'wiring'];

/** The camera waits at the socket, then steps back to show what is being read. */
function sceneOf(phase: Phase, asked: Asked | null) {
  if (phase.is === 'running' && phase.stage !== 'adapter') {
    return { inside: true, working: phase.stage === 'car' ? COMPUTERS : phase.stage === 'codes' ? COMPUTERS.slice(0, 1) : (asked?.parts ?? null) };
  }
  if (phase.is === 'mixed up') return {};
  return {
    inside: true,
    focus: SOCKET,
    marks: [{ id: 'socket', parts: SOCKET, label: 'Diagnostic socket', tone: 'neutral' as const }],
    working: phase.is === 'running' ? SOCKET : null,
  };
}

/** What the car is being asked for right now, and where that is measured. */
interface Asked {
  name: string;
  parts: Part[];
}

/** Long enough to see where it is, short enough to get around. */
const GLANCE = 450;

/** Passes everything on and tells which reading a question is about. Several come per second, so it lets some go by. */
function listenIn(link: Link, looks: Looks, onAsk: (asked: Asked) => void): Link {
  const places = placesOf(looks);
  let last = 0;
  return {
    ...link,
    write(text) {
      // Both standards ask for the same numbers: 010C, or 22F40C on newer cars.
      const number = /^(?:01|22F4)([0-9A-F]{2})\s*$/.exec(text)?.[1];
      const reading = number && READINGS.find(({ pid }) => pid === Number.parseInt(number, 16));
      const place = reading && places.find(({ readings }) => readings.includes(reading.id));
      if (place && Date.now() - last >= GLANCE) {
        last = Date.now();
        onAsk({ name: reading.name, parts: place.parts });
      }
      return link.write(text);
    },
  };
}

const STAGES: [stage: Stage, text: string][] = [
  ['adapter', 'Connecting to the adapter'],
  ['car', 'Finding the car’s computers'],
  ['codes', 'Reading the codes'],
  ['readings', 'Watching the readings'],
];

type Title = React.RefObject<HTMLHeadingElement | null>;

function Running({ title, car, stage, asked, onCancel }: { title: Title; car: CarRecord; stage: Stage; asked: Asked | null; onCancel: () => void }) {
  const current = STAGES.findIndex(([name]) => name === stage);
  return (
    <section className="page">
      <h1 ref={title} tabIndex={-1}>
        Checking {theCar(titleOf(car))}
      </h1>
      <p className="lead">Keep Glovebox open and leave the engine as it is.</p>
      <ol className="stages">
        {STAGES.map(([name, text], index) => (
          <li key={name} aria-current={index === current ? 'step' : undefined} className={index < current ? 'done' : undefined}>
            <span>{text}</span>
            {index < current && (
              <>
                <Check />
                <span className="hidden">, done</span>
              </>
            )}
            {index === current && stage === 'readings' && asked && <span className="asked">{asked.name}</span>}
          </li>
        ))}
      </ol>
      <p className="hidden" role="log">
        {STAGES[current]?.[1]}
      </p>
      <button type="button" className="button" onClick={onCancel}>
        Cancel
      </button>
    </section>
  );
}

/** The desktop app has no list of its own for Bluetooth devices, so this is it. */
function Adapters({ title, everything, onEverything, onCancel }: { title: Title; everything: boolean; onEverything: () => void; onCancel: () => void }) {
  const [devices, setDevices] = useState<Device[]>([]);
  useEffect(() => desktop?.bluetooth.onDevices(setDevices), []);
  return (
    <section className="page">
      <h1 ref={title} tabIndex={-1}>
        Choose the adapter
      </h1>
      <p className="lead" role="status">
        {devices.length === 0 ? 'Looking for adapters nearby…' : everything ? 'These devices are nearby.' : 'A Veepeak shows up as VEEPEAK.'}
      </p>
      {devices.length > 0 && (
        <ul className="rows">
          {devices.map(({ id, name }) => (
            <li key={id}>
              <button type="button" className="device" onClick={() => desktop?.bluetooth.pick(id)}>
                {name || 'Device without a name'}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        {!everything && (
          <button type="button" className="button" onClick={onEverything}>
            It isn’t in the list
          </button>
        )}
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="soft">Push the adapter all the way in, switch the ignition on, and close other car apps that may be using it.</p>
    </section>
  );
}

function NoBluetooth() {
  // An iPad calls itself a Mac, but a Mac has no touch screen.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
  return (
    <div className="hint">
      <h3>This browser can’t use Bluetooth</h3>
      {apple ? (
        <p>
          On an iPhone or iPad, open this page in <a href="https://apps.apple.com/app/id1492822055">Bluefy</a>, a free browser that can. Nobody has tried that with Glovebox yet, so
          please <a href={NEW_ISSUE}>tell us how it goes</a>.
        </p>
      ) : (
        <p>Open this page in Chrome or Edge, on a computer or an Android phone.</p>
      )}
    </div>
  );
}
