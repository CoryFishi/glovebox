import { useEffect, useRef, useState } from 'react';
import { runCheckUp, type Stage } from '../core/checkup.ts';
import { demoLink } from '../core/demo.ts';
import { CarError, type Link, type Trouble } from '../core/elm.ts';
import { ownerOf, recordId, type CarRecord, type CheckUp } from '../core/records.ts';
import { chooseAdapter, connect, hasBluetooth } from './bluetooth.ts';
import { NEW_ISSUE } from './links.ts';
import { CopyButton, type Say } from './parts.tsx';
import { link as linkTo } from './route.ts';
import type { Shelf } from './shelf.ts';

type Phase =
  | { is: 'ready' }
  | { is: 'running'; stage: Stage; part: number }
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
  car: CarRecord;
  cars: CarRecord[];
  demo: boolean;
  shelf: Shelf;
  say: Say;
}

export function CheckUpRun({ car, cars, demo, shelf, say }: Props) {
  const [phase, setPhase] = useState<Phase>({ is: 'ready' });
  const adapter = useRef<BluetoothDevice | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function start(which: 'same adapter' | 'choose' | 'choose from everything') {
    const { signal } = (abort.current = new AbortController());
    let lock: WakeLockSentinel | undefined;
    try {
      let link: Link;
      if (demo) link = demoLink(car.id);
      else {
        if (which !== 'same adapter' || !adapter.current) {
          const chosen = await chooseAdapter(which === 'choose from everything');
          if (!chosen) return;
          adapter.current = chosen;
        }
        setPhase({ is: 'running', stage: 'adapter', part: 0 });
        lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
        link = await connect(adapter.current, signal);
      }
      const checkUp = await runCheckUp(link, {
        car: car.id,
        pretend: demo,
        signal,
        onProgress: (stage, part) => setPhase({ is: 'running', stage, part }),
      });
      const { fits, other } = ownerOf(checkUp.vinEnd, car, cars);
      if (fits) await keep(checkUp, car);
      else setPhase({ is: 'mixed up', checkUp, other });
    } catch (error) {
      if (signal.aborted) return setPhase({ is: 'ready' });
      const known = error instanceof CarError && error.trouble !== 'cancelled' ? error.trouble : 'unexpected';
      const log = error instanceof CarError ? error.log : [];
      setPhase({ is: 'failed', trouble: known, details: [String(error), navigator.userAgent, ...log].join('\n') });
    } finally {
      void lock?.release();
    }
  }

  async function keep(checkUp: CheckUp, owner: CarRecord) {
    const learned = checkUp.vinEnd !== null && checkUp.vinEnd !== owner.vinEnd;
    await shelf.save(
      { ...checkUp, car: owner.id, id: recordId(owner.id, 'check-up', new Date(checkUp.at)) },
      ...(learned && !demo ? [{ ...owner, vinEnd: checkUp.vinEnd, at: new Date().toISOString() }] : []),
    );
    leave(owner);
    say(demo ? 'Check-up saved.' : 'Check-up saved. You can unplug the adapter now.');
  }

  /** Replaces this page in the history, so "back" doesn't lead into a finished check-up. */
  const leave = (to: CarRecord) => location.replace(linkTo({ demo, page: 'car', car: to.id }));

  if (phase.is === 'running') return <Running car={car} {...phase} onCancel={() => abort.current?.abort()} />;

  if (phase.is === 'failed') {
    const { title, fix } = HELP[phase.trouble];
    const again = phase.trouble === 'not-an-adapter' ? 'choose' : 'same adapter';
    return (
      <section className="narrow">
        <h1>{title}</h1>
        <p>{fix} Nothing was saved.</p>
        <div className="actions">
          <button type="button" className="button main" onClick={() => void start(again)}>
            Try again
          </button>
          {again !== 'choose' && (
            <button type="button" className="button" onClick={() => void start('choose')}>
              Choose another adapter
            </button>
          )}
        </div>
        <h2>If it keeps happening</h2>
        <p>
          Copy the details, then <a href={NEW_ISSUE}>report the problem on GitHub</a>. They hold what Glovebox and the car said to each other, without the VIN.
        </p>
        <CopyButton text={() => phase.details} copied="Copied." say={say}>
          Copy the details
        </CopyButton>
      </section>
    );
  }

  if (phase.is === 'mixed up') {
    const { checkUp, other } = phase;
    return (
      <section className="narrow">
        <h1>Is this the {car.name}?</h1>
        <p>
          The car says its VIN ends in {checkUp.vinEnd}. {other ? `That is the ${other.name}.` : `Until now, it ended in ${car.vinEnd}.`}
        </p>
        <div className="actions">
          {other && (
            <button type="button" className="button main" onClick={() => void keep(checkUp, other)}>
              Save to the {other.name}
            </button>
          )}
          <button type="button" className="button" onClick={() => void keep(checkUp, car)}>
            Save to the {car.name}
          </button>
          <button type="button" className="button" onClick={() => leave(car)}>
            Don’t save
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="narrow">
      <h1>Check the {car.name}</h1>
      <ol className="steps">
        <li>Park, and plug the adapter in. The socket is under the dashboard, near the steering wheel.</li>
        <li>Start the engine, but never in a closed garage. A hybrid has to show Ready on the dash. If the engine won’t start, switch the ignition on.</li>
        <li>{demo ? 'Start the check-up. Here in the demo, a pretend car answers.' : 'Choose the adapter from the list your browser opens. A Veepeak shows up as VEEPEAK.'}</li>
      </ol>
      <p className="soft">Check-ups compare best if the engine is warm and idling each time.</p>
      {demo ? (
        <button type="button" className="button main" onClick={() => void start('choose')}>
          Start the check-up
        </button>
      ) : hasBluetooth() ? (
        <div className="actions">
          <button type="button" className="button main" onClick={() => void start('choose')}>
            Choose the adapter
          </button>
          <button type="button" className="button" onClick={() => void start('choose from everything')}>
            It isn’t in the list
          </button>
        </div>
      ) : (
        <NoBluetooth />
      )}
    </section>
  );
}

const STAGES: [stage: Stage, text: string, share: number][] = [
  ['adapter', 'Connecting to the adapter', 0.1],
  ['car', 'Finding the car’s computers', 0.1],
  ['codes', 'Reading the codes', 0.15],
  ['readings', 'Watching the readings', 0.65],
];

function Running({ car, stage, part, onCancel }: { car: CarRecord; stage: Stage; part: number; onCancel: () => void }) {
  const current = STAGES.findIndex(([name]) => name === stage);
  const done = STAGES.slice(0, current).reduce((sum, [, , share]) => sum + share, 0) + (STAGES[current]?.[2] ?? 0) * part;
  return (
    <section className="narrow">
      <h1>Checking the {car.name}</h1>
      <p>Keep this page open and leave the engine as it is.</p>
      <progress max={1} value={done} aria-label="Check-up" />
      <ol className="stages">
        {STAGES.map(([name, text], index) => (
          <li key={name} aria-current={index === current ? 'step' : undefined} className={index < current ? 'done' : undefined}>
            {text}
            {index < current && <span className="hidden">, done</span>}
          </li>
        ))}
      </ol>
      <button type="button" className="button" onClick={onCancel}>
        Cancel
      </button>
    </section>
  );
}

function NoBluetooth() {
  // An iPad calls itself a Mac, but a Mac has no touch screen.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
  return (
    <div className="hint">
      <h2>This browser can’t use Bluetooth</h2>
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
