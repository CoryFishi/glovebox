import { useState } from 'react';
import { MODELS } from '../core/models/index.ts';
import type { Part } from '../core/parts.ts';
import { listed } from '../core/words.ts';
import { desktop } from './desktop.ts';
import { link } from './route.ts';
import { useScene } from './scene.ts';
import type { StageCar } from './stage/Stage.tsx';

/** Stands in the bay until there is a real one. */
export const TYPICAL: StageCar = { id: 'typical', name: 'Your car', looks: { body: 'suv', engine: 'four', paint: '#b4b8bb' }, needsLook: false };

const SOCKET: Part[] = ['diagnostic-plug'];

/** The first thing a new owner sees. */
export function Welcome() {
  const [near, setNear] = useState(false);
  useScene({
    inside: true,
    marks: [{ id: 'socket', parts: SOCKET, label: 'The adapter goes here', tone: 'neutral' }],
    focus: near ? SOCKET : null,
    onPickMark: () => setNear(!near),
    onPickPart: (part) => setNear(part !== null && SOCKET.includes(part)),
  });
  return (
    <section className="page welcome">
      <h1>Know what your car needs next</h1>
      <p className="lead">
        Drop in your receipts, and Glovebox reads them and keeps the log. It tells you what comes next and shows you where in the car it is. With a small Bluetooth adapter, it reads trouble
        codes and sensors too.
      </p>
      <div className="actions">
        <a className="button main" href={link({ demo: false, page: 'add' })}>
          Add your first car
        </a>
        <a className="button" href={link({ demo: false, page: 'papers' })}>
          Start with a receipt
        </a>
        <a className="quiet" href={link({ demo: true, page: 'car' })}>
          Try a pretend car
        </a>
      </div>
      <dl className="facts">
        <div>
          <dt>What you need</dt>
          <dd>
            Nothing for the log and the care plan. To read the car: a Bluetooth LE adapter for its{' '}
            <button type="button" className="quiet" aria-pressed={near} onClick={() => setNear(!near)}>
              diagnostic socket
            </button>
            , such as the Veepeak OBDCheck BLE{desktop ? '.' : ', and Chrome or Edge on a computer or Android phone.'}
          </dd>
        </div>
        <div>
          <dt>Where the care plan comes from</dt>
          <dd>From the owner’s manuals of the {listed(MODELS.map(({ name }) => name))}. Other cars get common rules until somebody adds theirs.</dd>
        </div>
        <div>
          <dt>What it does to your car</dt>
          <dd>It only reads. It can’t clear codes or change anything.</dd>
        </div>
        <div>
          <dt>Where your data goes</dt>
          <dd>{desktop ? 'It stays in a folder on this computer.' : 'It stays in this browser until you copy it yourself.'}</dd>
        </div>
        <div>
          <dt>How well it is tested</dt>
          <dd>So far only with pretend cars. The first real ones are next.</dd>
        </div>
      </dl>
    </section>
  );
}
