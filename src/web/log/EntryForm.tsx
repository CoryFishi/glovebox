import type { ReactNode } from 'react';
import type { Units } from '../../core/format.ts';
import { mileageOf } from '../../core/mileage.ts';
import type { Entry } from '../../core/records.ts';
import { at, type OfCar } from '../actions.ts';
import { FormPage, kmText, typedKm } from '../fields.tsx';
import { finishForm, leaveForm, type Known, type NewKind } from '../route.ts';
import { removeEntry } from './changes.ts';
import './entry.css';
import { FromText, type FromPaper } from './from-paper.tsx';

/** What the forms of all kinds of entries share. */

/** What a form gets: an entry to change, or what is known about a new one. */
export type FormOf<E extends Entry> = OfCar & { entry?: E; about?: Known };

const TITLES: Record<NewKind, { add: string; edit: string; save: string }> = {
  work: { add: 'Log work', edit: 'Edit the work', save: 'Save work' },
  noticed: { add: 'Something’s wrong', edit: 'Edit the problem', save: 'Save problem' },
  fuel: { add: 'Log fuel', edit: 'Edit the fill-up', save: 'Save fuel' },
  mileage: { add: 'Log the mileage', edit: 'Edit the mileage', save: 'Save mileage' },
  asked: { add: 'The car asks for service', edit: 'Edit the service message', save: 'Save message' },
  'to-do': { add: 'Set a reminder', edit: 'Edit the reminder', save: 'Save reminder' },
  note: { add: 'Write a note', edit: 'Edit the note', save: 'Save note' },
};

/** What a new one of these says can be read on a receipt. */
const READ: readonly NewKind[] = ['work', 'fuel', 'mileage'];

interface Props extends OfCar {
  kind: NewKind;
  /** Missing for a new one. */
  entry: Entry | undefined;
  lead?: ReactNode;
  /** The receipt that lies beside it. */
  from?: FromPaper | null;
  onSave: () => void;
  children: ReactNode;
}

/** The page around the form of an entry, new or old. */
export function EntryForm({ kind, entry, lead, from, onSave, children, ...shared }: Props) {
  const { add, edit, save } = TITLES[kind];
  const leave = () => leaveEntry(shared);
  const remove = entry && (
    <button
      type="button"
      className="quiet"
      onClick={() => {
        removeEntry(shared, entry);
        focusList();
        // The page of a problem is gone with it.
        if (entry.kind === 'noticed') finishForm(at(shared, { tab: 'log' }));
        else leave();
      }}
    >
      Delete it
    </button>
  );
  return (
    <FormPage title={entry ? edit : add} lead={lead ?? (from && (entry || READ.includes(kind)) && <FromText {...shared} from={from} />)} save={entry ? 'Save changes' : save} onSave={onSave} onCancel={leave} extra={remove}>
      {children}
    </FormPage>
  );
}

/** On the next page, a deleted entry can't have the focus anymore, so the list gets it. */
const focusList = () => addEventListener('hashchange', () => document.querySelector<HTMLElement>('.log-timeline')?.focus({ preventScroll: true }), { once: true });

/** Back to where its visitor was before the form, or to the log. For `turnsIt` see `leaveForm`. */
export const leaveEntry = (shared: OfCar, turnsIt?: boolean): void => leaveForm(at(shared, { tab: 'log' }), turnsIt);

/** An entry must not be measured against itself. */
export const mileageWithout = (entry: Entry | undefined, { entries, care }: OfCar['now']) =>
  entry ? mileageOf(entries.filter(({ id }) => id !== entry.id), care.today) : care.mileage;

/** What was typed as a mileage, see `typedKm`. One that nobody touched stays exactly what it was, because its field shows it rounded. */
export const kmFrom = (text: string, before: number | undefined, units: Units): number | null | undefined => (before !== undefined && text === kmText(before, units) ? before : typedKm(text, units));

