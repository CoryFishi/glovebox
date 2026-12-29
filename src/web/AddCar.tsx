import { useEffect, useState } from 'react';
import { BODIES, CHOICES, choiceOf, drawnAs, guessLooks, looksOf, PAINTS, type Body, type Choice as Engine, type Looks } from '../core/looks.ts';
import { makeNames, modelsOf } from '../core/makes.ts';
import { nameFrom, readName, titleOf, withoutEnd } from '../core/name.ts';
import { carId, changed, newCar, type CarRecord } from '../core/records.ts';
import './add-car.css';
import { Choice, Field, FormPage, mayFocus, TextField, useProblems } from './fields.tsx';
import type { Say } from './parts.tsx';
import { go, leaveForm, link } from './route.ts';
import type { Shelf } from './shelf.ts';
import { SideView } from './SideView.tsx';

interface Props {
  cars: CarRecord[];
  /** Changing this one instead of adding one. */
  car?: CarRecord;
  shelf: Shelf;
  /** Called with every change, so the car in the bay can follow. */
  onLooks: (name: string, looks: Looks) => void;
  say: Say;
}

const BODY_NAMES: Record<Body, string> = {
  suv: 'SUV', sedan: 'Sedan', coupe: 'Coupe', convertible: 'Convertible', hatchback: 'Hatchback', wagon: 'Wagon', pickup: 'Pickup', minivan: 'Minivan', van: 'Van',
};
const ENGINE_NAMES: Record<Engine, string> = {
  three: '3 cylinders', four: '4 cylinders', 'straight-six': 'Inline 6', six: 'V6', eight: 'V8', diesel: 'Diesel', hybrid: 'Hybrid', 'plug-in': 'Plug-in hybrid', electric: 'Electric',
};

const FIRST_YEAR = 1930;
/** Next year's cars are sold by the summer. */
const YEARS = Array.from({ length: new Date().getFullYear() + 2 - FIRST_YEAR }, (_, index) => String(FIRST_YEAR + index)).reverse();

type Typed = Record<'year' | 'make' | 'model' | 'nickname', string>;

/** Older versions had one field for everything, so a name can also be 'Betsy' or '2008 Torrent'. */
function typedFor(car: CarRecord | undefined): Typed {
  const { year, make, model } = readName(withoutEnd(car?.name ?? ''));
  const nickname = car?.nickname ?? '';
  if (!year && !make) return { year: '', make: '', model: '', nickname: nickname || model };
  const [, first = '', rest = model] = (!make && /^(\S+) (.+)$/.exec(model)) || [];
  return { year: year ?? '', make: make ?? first, model: rest, nickname };
}

/** Say what it is, and the car in the bay becomes that kind of car. What doesn't fit can be changed below. */
export function AddCar({ cars, car, shelf, onLooks, say }: Props) {
  const [before] = useState(() => typedFor(car));
  const [typed, setTyped] = useState(before);
  /** What the owner chose by hand. The model decides about the rest, also when it is typed later. */
  const [chosen, setChosen] = useState<{ body?: Body; engine?: Engine; paint?: string }>(() => {
    if (!car) return {};
    const looks = looksOf(car);
    return { body: looks.body, engine: choiceOf(looks), paint: looks.paint };
  });
  const { problems, refuse } = useProblems<keyof Typed>();

  const [year, make, model, nickname] = [typed.year, typed.make.trim(), typed.model.trim(), typed.nickname.trim()];
  const isUntouched = car !== undefined && (['year', 'make', 'model'] as const).every((field) => typed[field] === before[field]);
  const isOnlyNickname = isUntouched && !year && !make;
  const name = isOnlyNickname ? nickname : isUntouched ? car.name : nameFrom({ year, make, model }) + (car ? car.name.slice(withoutEnd(car.name).length) : '');
  const guess = guessLooks(name);
  const { body = guess.body, engine = choiceOf(guess), paint = guess.paint } = chosen;
  const title = nickname || name || 'Your car';

  useEffect(() => onLooks(title, { body, ...drawnAs(body, engine), paint }), [onLooks, title, body, engine, paint]);

  const change = (field: keyof Typed) => (value: string) => {
    setTyped((last) => ({ ...last, [field]: value }));
    if (Object.keys(problems).length > 0) refuse({});
  };
  const leave = car && (() => leaveForm({ demo: car.pretend === true, page: 'car', car: car.id }));

  function save() {
    // It says so in both cases, or a car with an electric name would be electric again.
    const looks = { electric: false, body, ...drawnAs(body, engine), paint };
    const isMissing = isOnlyNickname ? { nickname: !nickname && 'Type a name for the car.' } : !isUntouched && { year: !year && 'Pick the year.', make: !make && 'Type the make.', model: !model && 'Type the model.' };
    if (isMissing && refuse(isMissing)) return;
    const called = nickname && nickname !== name ? nickname : undefined;
    if (car) {
      void shelf.save(changed(car, { name, nickname: called, looks })).then(() => shelf.state().forgetful || say('Saved.'));
      return leave?.();
    }
    const taken = (id: string) => cars.find((one) => one.id === id);
    // Two of the same kind need names to tell them apart.
    const twin = taken(carId(name)) && called ? taken(carId(`${name} ${called}`)) : taken(carId(name));
    if (refuse({ nickname: twin && `You already have this car: ${titleOf(twin)}. If this is another one, give it a name.` })) return;
    const added = { ...newCar(name), id: carId(taken(carId(name)) ? `${name} ${called}` : name), ...(called && { nickname: called }), looks };
    void shelf.save(added).then(() => go({ demo: false, page: 'car', car: added.id }));
  }

  const first = !car && cars.length === 0;
  return (
    <FormPage
      title={car ? 'Edit this car' : first ? 'Add your first car' : 'Add a car'}
      save={car ? 'Save changes' : 'Add this car'}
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
      <div className="which-car">
        <Field label="Year" problem={problems.year}>
          {(given) => (
            <select {...given} value={year} onChange={({ target }) => change('year')(target.value)} autoFocus={!car && mayFocus()}>
              <option value="" />
              {(year && !YEARS.includes(year) ? [...YEARS, year] : YEARS).map((one) => (
                <option key={one}>{one}</option>
              ))}
            </select>
          )}
        </Field>
        <TextField label="Make" value={typed.make} onChange={change('make')} most={30} suggestions={makeNames} problem={problems.make} />
        <TextField label="Model" value={typed.model} onChange={change('model')} most={40} suggestions={modelsOf(make)} problem={problems.model} />
        <TextField label="Name (optional)" value={typed.nickname} onChange={change('nickname')} most={40} problem={problems.nickname} />
      </div>
      <fieldset>
        <legend>Body</legend>
        <div className="bodies">
          {BODIES.map((one) => (
            <label key={one}>
              <input type="radio" name="body" checked={one === body} onChange={() => setChosen((last) => ({ ...last, body: one }))} />
              <span>
                <SideView body={one} />
              </span>
              {BODY_NAMES[one]}
            </label>
          ))}
        </div>
      </fieldset>
      <Choice label="Engine" isGrid options={CHOICES.map((one) => [one, ENGINE_NAMES[one]] as const)} value={engine} onChange={(one) => setChosen((last) => ({ ...last, engine: one }))} />
      <fieldset>
        <legend>Paint</legend>
        <div className="paints">
          {PAINTS.map(({ name: paintName, color }) => (
            <label key={color}>
              <input type="radio" name="paint" checked={color === paint} onChange={() => setChosen((last) => ({ ...last, paint: color }))} />
              <span style={{ background: color }} />
              {paintName}
            </label>
          ))}
        </div>
      </fieldset>
    </FormPage>
  );
}
