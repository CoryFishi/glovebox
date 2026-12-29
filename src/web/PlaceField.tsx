import type { Looks } from '../core/looks.ts';
import type { Part } from '../core/parts.ts';
import { placeAt, placesOf, systemName, type PlaceId } from '../core/places.ts';
import { Field } from './fields.tsx';
import { Check } from './parts.tsx';
import { pointsAt } from './scene.ts';

interface Props {
  label?: string;
  looks: Looks;
  /** Ids from places.ts. */
  places: readonly string[];
  onPlaces: (places: string[]) => void;
  /** Something else lies in front of the car. */
  isHidden?: boolean;
}

/** Where in the car. The page around it lets its owner pick in the picture too: `<CarView marks={lit(looks, places)} onPickPart={(part) => onPlaces(picked(looks, places, part))} />` */
export function PlaceField({ label = 'Where in the car?', looks, places, onPlaces, isHidden = false }: Props) {
  const all = placesOf(looks);
  const systems = Map.groupBy(all, ({ system }) => system);
  return (
    <Field label={label} hint={!isHidden && 'Or pick it in the picture.'}>
      {(given) => (
        <>
          {places.length > 0 && (
            <ul className="rows chosen">
              {all
                .filter(({ id }) => places.includes(id))
                .map(({ id, name }) => (
                  <li key={id} {...pointsAt(looks, [id])}>
                    <Check />
                    <span>{name}</span>
                    <button type="button" className="quiet" aria-label={`Remove: ${name}`} onClick={() => onPlaces(places.filter((place) => place !== id))}>
                      Remove
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <select {...given} value="" onChange={({ target }) => onPlaces([...places, target.value])}>
            <option value="">{places.length > 0 ? 'Add another part' : 'Choose a part'}</option>
            {[...systems].map(([system, members]) => (
              <optgroup key={system} label={systemName(system, looks)}>
                {members
                  .filter(({ id }) => !places.includes(id))
                  .map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </>
      )}
    </Field>
  );
}

/** What is picked after a click on a part in the picture. A second click takes it back. */
export function picked(looks: Looks, places: readonly string[], part: Part | null): PlaceId[] {
  const place = part && placeAt(part, looks);
  const known = placesOf(looks).flatMap(({ id }) => (places.includes(id) ? id : []));
  if (!place) return known;
  return known.includes(place.id) ? known.filter((id) => id !== place.id) : [...known, place.id];
}
