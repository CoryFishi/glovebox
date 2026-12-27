import { useState, type FormEvent } from 'react';
import type { Units } from '../core/format.ts';
import { carId, newCar, type CarRecord } from '../core/records.ts';
import { Example } from './Example.tsx';
import { go, link } from './route.ts';
import type { Shelf } from './shelf.ts';

/** The first thing a new visitor sees, and later the way to add another car. */
export function AddCar({ cars, shelf, units }: { cars: CarRecord[]; shelf: Shelf; units: Units }) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const first = cars.length === 0;

  function add(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === '') return setProblem('Type a name for the car first.');
    const twin = cars.find(({ id }) => id === carId(name));
    if (twin) return setProblem(`You already have this car: ${twin.name}.`);
    const car = newCar(name);
    void shelf.save(car).then(() => go({ demo: false, page: 'car', car: car.id }));
  }

  return (
    <section className={first ? 'welcome' : 'narrow'}>
      <h1>{first ? 'Check your car, keep the results, ask Claude' : 'Add a car'}</h1>
      {first && (
        <p>
          Glovebox reads trouble codes and sensor readings through a small Bluetooth adapter and saves every check-up. Claude can then tell you what may be wrong and what has changed
          since last time.
        </p>
      )}
      <form onSubmit={add} noValidate>
        <label htmlFor="car">Which car is it?</label>
        <input
          id="car"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setProblem('');
          }}
          placeholder="2008 Pontiac Torrent"
          autoComplete="off"
          maxLength={80}
          aria-describedby={problem ? 'car-problem' : undefined}
          aria-invalid={problem !== ''}
        />
        {problem && (
          <p id="car-problem" role="alert">
            {problem}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="button main">
            Add this car
          </button>
          {first && (
            <a className="button" href={link({ demo: true, page: 'car' })}>
              Try it with pretend cars
            </a>
          )}
        </div>
      </form>
      {first && <Example units={units} />}
      {first && (
        <dl className="facts">
          <div>
            <dt>What you need</dt>
            <dd>
              A Bluetooth LE adapter for the car’s diagnostic socket, such as the Veepeak OBDCheck BLE, and Chrome or Edge on a computer or Android phone.
            </dd>
          </div>
          <div>
            <dt>What it does to the car</dt>
            <dd>It only reads. It can’t clear codes or change anything.</dd>
          </div>
          <div>
            <dt>Where your data goes</dt>
            <dd>It stays in this browser until you copy it yourself.</dd>
          </div>
          <div>
            <dt>How well it is tested</dt>
            <dd>So far only with pretend cars. The first real ones are next.</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
