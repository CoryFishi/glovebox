import { useState } from 'react';
import { formatOn } from '../../core/days.ts';
import { openNoticed } from '../../core/logbook.ts';
import { causesFor, findSymptoms, SYMPTOM_GROUPS, symptomsFor, type Symptom, type SymptomGroup, type SymptomId } from '../../core/symptoms.ts';
import type { OfCar } from '../actions.ts';
import { SearchField } from '../fields.tsx';
import { Arrow } from '../parts.tsx';
import { pointsAt } from '../scene.ts';
import './wrong.css';

interface Props extends OfCar {
  /** `null` for something that isn't in the list. `typed` is what the owner wrote. */
  onChoose: (symptom: SymptomId | null, typed: string) => void;
  label?: string;
  /** Stands in the field from the start, such as what the owner wrote earlier. */
  begin?: string;
  /** Without the last row, where the owner's own words are in the log already. */
  onlyList?: boolean;
  autoFocus?: boolean;
}

/** Enough to choose from without having to read a page. */
const MOST = 6;

/** Finds what the car does by the words its owner has for it, or by looking through the groups. */
export function Finder({ now: { looks, entries }, onChoose, label = 'What does it do?', begin = '', onlyList = false, autoFocus = false }: Props) {
  const [text, setText] = useState(begin);
  const [opened, setOpened] = useState<SymptomGroup[]>([]);
  const all = symptomsFor(looks);
  const found = findSymptoms(text, looks);
  const typed = text.trim();
  const open = openNoticed(entries);
  // 'My car makes a sound' tells nothing apart, and then the search gives back everything.
  const isTold = typed !== '' && found.length < all.length;
  const toggle = (group: SymptomGroup) => setOpened(opened.includes(group) ? opened.filter((one) => one !== group) : [...opened, group]);

  function row(symptom: Symptom) {
    const known = open.find((entry) => entry.symptom === symptom.id);
    return (
      <li key={symptom.id}>
        <button type="button" onClick={() => onChoose(symptom.id, typed)} {...pointsAt(looks, causesFor(symptom, looks).map(({ place }) => place))}>
          {symptom.name}
          {known && <span className="soft">In your log since {formatOn(known.on)}</span>}
        </button>
      </li>
    );
  }
  return (
    <SearchField label={label} value={text} onChange={setText} placeholder="Squeaky brakes, smells like eggs" autoFocus={autoFocus}>
      {isTold && found.length === 0 && <p className="soft">Nothing in the list fits these words.{!onlyList && ' You can log them as they are.'}</p>}
      {(isTold || (typed !== '' && !onlyList)) && (
        <ul className="rows found">
          {isTold && found.slice(0, MOST).map(row)}
          {!onlyList && (
            <li>
              <button type="button" onClick={() => onChoose(null, typed)}>
                {isTold && found.length > 0 ? 'None of these' : 'My own words'}
                <span className="soft wrong-own">Log “{typed}” as it is</span>
              </button>
            </li>
          )}
        </ul>
      )}
      {(!isTold || found.length === 0) && (
        <ul className="rows found">
          {SYMPTOM_GROUPS.map(([group, name]) => {
            const isOpen = opened.includes(group);
            return (
              <li key={group}>
                <button type="button" className="wrong-group" aria-expanded={isOpen} onClick={() => toggle(group)}>
                  {name}
                  <Arrow to="right" />
                </button>
                {isOpen && <ul className="rows found wrong-members">{all.filter((symptom) => symptom.group === group).map(row)}</ul>}
              </li>
            );
          })}
        </ul>
      )}
    </SearchField>
  );
}
