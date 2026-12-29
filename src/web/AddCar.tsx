import { useEffect, useState } from 'react';
import { BODIES, ENGINES, guessLooks, looksOf, PAINTS, type Body, type Drive, type Looks } from '../core/looks.ts';
import { carId, changed, newCar, type CarRecord } from '../core/records.ts';
import './add-car.css';
import { Choice, FormPage, mayFocus, TextField, useProblems } from './fields.tsx';
import type { Say } from './parts.tsx';
import { go, leaveForm, link } from './route.ts';
import type { Shelf } from './shelf.ts';
import { SideView } from './SideView.tsx';

interface Props {
  cars: CarRecord[];
  /** Changing how this one looks instead of adding one. */
  car?: CarRecord;
  shelf: Shelf;
  /** Called with every change, so the car in the bay can follow. */
  onLooks: (name: string, looks: Looks) => void;
  say: Say;
}

const BODY_NAMES: Record<Body, string> = { suv: 'SUV', sedan: 'Sedan', hatchback: 'Hatchback', pickup: 'Pickup', minivan: 'Minivan' };
const DRIVE_NAMES: Record<Drive, string> = { four: '4 cylinders', six: 'V6', eight: 'V8', hybrid: 'Hybrid', electric: 'Electric' };

/** Whether it is electric can be chosen against its name, so here it can also be `false`. */
type Chosen = Partial<Omit<Looks, 'electric'>> & { electric?: boolean };

/** Type a name, and the car in the bay becomes that kind of car. What doesn't fit can be changed below. */
export function AddCar({ cars, car, shelf, onLooks, say }: Props) {
  const [name, setName] = useState(car?.name ?? '');
  /** What the owner chose by hand. The name decides about the rest, also when it is typed later. */
  const [chosen, setChosen] = useState<Chosen>(() => (car ? { electric: false, ...looksOf(car) } : {}));
  const { problems, refuse } = useProblems<'name'>();

  const { body, engine, paint, electric = false } = looksOf({ name, looks: { ...guessLooks(name), ...chosen } });
  const drive: Drive = electric ? 'electric' : engine;
  const choose = (choice: Chosen) => setChosen((last) => ({ ...last, ...choice }));
  useEffect(() => onLooks(name.trim() || 'Your car', { body, engine, paint, ...(electric && { electric }) }), [onLooks, name, body, engine, paint, electric]);

  const leave = car && (() => leaveForm({ demo: car.pretend === true, page: 'car', car: car.id }));
  function save() {
    const looks = { body, engine, paint, electric };
    if (car) {
      void shelf.save(changed(car, { looks })).then(() => shelf.state().forgetful || say('Saved how it looks.'));
      return leave?.();
    }
    const twin = cars.find(({ id }) => id === carId(name));
    if (refuse({ name: name.trim() === '' ? 'Type a name for the car first.' : twin && `You already have this car: ${twin.name}.` })) return;
    const added = { ...newCar(name), looks };
    void shelf.save(added).then(() => go({ demo: false, page: 'car', car: added.id }));
  }

  const first = !car && cars.length === 0;
  return (
    <FormPage
      title={car ? 'Change its looks' : first ? 'Add your first car' : 'Add a car'}
      lead={
        car ? (
          'Make it look like yours. What is in its log stays as it is.'
        ) : (
          <>
            Or <a href={link({ demo: false, page: 'papers' })}>start with a receipt</a>. Glovebox adds the car that it is for.
          </>
        )
      }
      save={car ? 'Save the looks' : 'Add this car'}
      onSave={save}
      onCancel={leave}
      extra={
        first && (
          <a className="quiet" href={link({ demo: true, page: 'car' })}>
            Try a pretend car
          </a>
        )
      }
    >
      {!car && (
        <TextField
          label="Which car is it?"
          value={name}
          onChange={(next) => {
            setName(next);
            if (problems.name) refuse({});
          }}
          placeholder="2008 Pontiac Torrent"
          most={80}
          hint={name.trim() ? `Drawn as ${inWords(body, drive)}.` : 'The car changes while you type.'}
          problem={problems.name}
          autoFocus={mayFocus()}
        />
      )}
      <fieldset>
        <legend>Body</legend>
        <div className="bodies">
          {BODIES.map((one) => (
            <label key={one}>
              <input type="radio" name="body" checked={one === body} onChange={() => choose({ body: one })} />
              <span>
                <SideView body={one} />
              </span>
              {BODY_NAMES[one]}
            </label>
          ))}
        </div>
      </fieldset>
      <Choice
        label="Engine"
        options={[...ENGINES[body], 'electric' as const].map((one) => [one, DRIVE_NAMES[one]] as const)}
        value={drive}
        onChange={(one) => choose(one === 'electric' ? { electric: true } : { engine: one, electric: false })}
      />
      <fieldset>
        <legend>Paint</legend>
        <div className="paints">
          {PAINTS.map(({ name: paintName, color }) => (
            <label key={color}>
              <input type="radio" name="paint" checked={color === paint} onChange={() => choose({ paint: color })} />
              <span style={{ background: color }} />
              {paintName}
            </label>
          ))}
        </div>
      </fieldset>
      {first && (
        <p className="soft">
          The log and the care plan work at once. For a check-up you need a Bluetooth LE adapter, such as the Veepeak OBDCheck BLE. It goes into the socket under the dashboard, near
          the steering wheel.
        </p>
      )}
    </FormPage>
  );
}

/** 'an SUV with a V6', 'a hybrid sedan' */
function inWords(body: Body, drive: Drive): string {
  const kind = body === 'suv' ? 'SUV' : body;
  if (drive === 'hybrid') return `a hybrid ${kind}`;
  if (drive === 'electric') return `an electric ${kind}`;
  return `${body === 'suv' ? 'an' : 'a'} ${kind} with ${drive === 'four' ? '4 cylinders' : `a ${DRIVE_NAMES[drive]}`}`;
}
