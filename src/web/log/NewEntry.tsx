import type { OfCar } from '../actions.ts';
import type { Known, NewKind } from '../route.ts';
import { Choose } from './Choose.tsx';
import { FuelForm } from './FuelForm.tsx';
import { NoticedForm } from './NoticedForm.tsx';
import { AskedForm, MileageForm, NoteForm } from './SmallForms.tsx';
import { TodoForm } from './TodoForm.tsx';
import { WorkForm } from './WorkForm.tsx';

interface Props extends OfCar {
  /** Without it, the page asks. */
  kind: NewKind | undefined;
  /** What is already known about it. */
  about: Known;
}

export function NewEntry({ kind, ...props }: Props) {
  switch (kind) {
    case 'work':
      return <WorkForm {...props} />;
    case 'noticed':
      return <NoticedForm {...props} />;
    case 'fuel':
      return <FuelForm {...props} />;
    case 'mileage':
      return <MileageForm {...props} />;
    case 'asked':
      return <AskedForm {...props} />;
    case 'to-do':
      return <TodoForm {...props} />;
    case 'note':
      return <NoteForm {...props} />;
    default:
      return <Choose {...props} />;
  }
}
