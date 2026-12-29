import { useEffect, useState } from 'react';
import type { CheckUp, Entry, Plan } from '../../core/records.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { goInstead, keyOf } from '../route.ts';
import { FuelForm } from './FuelForm.tsx';
import { NoticedForm } from './NoticedForm.tsx';
import { AskedForm, MileageForm, NoteForm } from './SmallForms.tsx';
import { TodoForm } from './TodoForm.tsx';
import { WorkForm } from './WorkForm.tsx';

export function EditEntry({ entry: now, ...shared }: OfCar & { entry: Entry }) {
  // What the fields were filled with. If Claude changes it meanwhile, `written` can tell who changed what.
  const [entry] = useState(now);
  switch (entry.kind) {
    case 'work':
      return <WorkForm {...shared} entry={entry} />;
    case 'noticed':
      return <NoticedForm {...shared} entry={entry} />;
    case 'fuel':
      return <FuelForm {...shared} entry={entry} />;
    case 'mileage':
      return <MileageForm {...shared} entry={entry} />;
    case 'asked':
      return <AskedForm {...shared} entry={entry} />;
    case 'to-do':
      return <TodoForm {...shared} entry={entry} />;
    case 'note':
      return <NoteForm {...shared} entry={entry} />;
    default:
      return <Elsewhere {...shared} entry={entry} />;
  }
}

/** A check-up is what the car said, and the plan has a page of its own. */
function Elsewhere({ entry, ...shared }: OfCar & { entry: CheckUp | Plan }) {
  const page = entry.kind === 'plan' ? at(shared, { page: 'setup' }) : at(shared, { tab: 'readings', entry: keyOf(entry) });
  useEffect(() => goInstead(page));
  return <CarView {...shared} />;
}
