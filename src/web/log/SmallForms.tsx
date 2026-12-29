import { useRef } from 'react';
import { dayOf, formatOn } from '../../core/days.ts';
import { formatDistance, NOT_A_MILEAGE } from '../../core/format.ts';
import { askedText } from '../../core/logbook.ts';
import { firstYear } from '../../core/name.ts';
import { happenedOn, type Asked, type Mileage, type Note } from '../../core/records.ts';
import { keep } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { DayField, isNoDay, kmText, mayFocus, MileageField, TextField, Tick, useDraft } from '../fields.tsx';
import { given, written } from './changes.ts';
import { EntryForm, kmFrom, leaveEntry, mileageWithout, type FormOf } from './EntryForm.tsx';
import { useFromPaper } from './from-paper.tsx';
import { amountIn } from './meant.ts';
import { useRefusal } from './refusal.ts';

/** The forms that hardly have more than one field. */

export function MileageForm({ entry, about = {}, ...shared }: FormOf<Mileage>) {
  const { now, units } = shared;
  const { care, car } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const [{ mileage, on }, change] = useDraft(() => {
    const amount = about.text ? amountIn(about.text, units) : null;
    const read = from?.visit;
    return { mileage: entry ? kmText(entry.odometer, units) : amount?.kind === 'mileage' ? amount.typed : kmText(read?.odometer?.value, units), on: entry?.on ?? read?.on?.value ?? care.today };
  });
  const { problems, refuse } = useRefusal({ mileage, on });

  function save() {
    const km = kmFrom(mileage, entry?.odometer, units);
    const isRefused = refuse({ mileage: km === undefined ? 'Type what the dash shows.' : km === null && NOT_A_MILEAGE, on: isNoDay(on) && 'Pick the day you read it.' });
    if (isRefused || km === undefined || km === null) return;
    if (!keep(shared, entry ? 'Saved the changes.' : `Logged ${formatDistance(km, units)}.`, written('mileage', now, entry, { on, odometer: km, ...(!entry && from?.names) }), ...(from?.settled() ?? []))) return;
    leaveEntry(shared);
  }

  return (
    <>
      <CarView {...shared} receipt={from ?? undefined} />
      <EntryForm {...shared} kind="mileage" entry={entry} from={from} onSave={save}>
        <MileageField
          label="What does the dash show?"
          mileage={mileageWithout(entry, now)}
          units={units}
          on={on || care.today}
          value={mileage}
          onChange={(next) => change({ mileage: next })}
          problem={problems.mileage}
          // The only thing to do here, so a phone may bring up its number keys at once.
          autoFocus
        />
        <DayField label="When?" value={on} onChange={(next) => change({ on: next })} today={care.today} since={firstYear(car.name)} problem={problems.on} />
      </EntryForm>
    </>
  );
}

/** How much of a message fits into the place of a code. */
const MESSAGE = 80;

/** The car's own display asks for service. */
export function AskedForm({ entry, about = {}, ...shared }: FormOf<Asked>) {
  const { now, units } = shared;
  const { care, car } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const display = care.model?.display;
  const known = display?.codes ?? [];
  const [{ codes, on, mileage, isDone }, change] = useDraft(() => ({
    codes: entry?.codes ?? (known.length === 1 ? known.map(({ id }) => id) : []),
    on: entry?.on ?? care.today,
    mileage: kmText(entry?.odometer, units),
    isDone: entry?.over !== undefined,
  }));
  const { problems, refuse } = useRefusal({ codes, on, mileage });
  const ticks = useRef<HTMLFieldSetElement>(null);
  // From another version of Glovebox, or from before this car had a model.
  const others = codes.filter((code) => !known.some(({ id }) => id === code));

  function save() {
    const km = kmFrom(mileage, entry?.odometer, units);
    const filled = codes.map((code) => code.trim()).filter(Boolean);
    const isRefused = refuse({
      codes: filled.length === 0 && (display ? 'Tick what the display shows.' : 'Type what the car shows.'),
      on: isNoDay(on) && 'Pick the day it came on.',
      mileage: km === null && NOT_A_MILEAGE,
    });
    if (filled.length === 0) ticks.current?.querySelector('input')?.focus();
    if (isRefused) return;
    const asked = written('asked', now, entry, { on, codes: filled, ...given({ odometer: km ?? undefined, over: isDone ? (entry?.over ?? care.today) : undefined }), ...(!entry && from?.names) });
    if (!keep(shared, entry ? 'Saved the changes.' : `${askedText(asked, care.model)}.`, asked, ...(from?.settled() ?? []))) return;
    leaveEntry(shared);
  }

  return (
    <>
      <CarView {...shared} receipt={from ?? undefined} />
      <EntryForm {...shared} kind="asked" entry={entry} from={from} {...(!entry && display && { lead: display.what })} onSave={save}>
        {display ? (
          <fieldset className="log-ticks" ref={ticks} aria-describedby={problems.codes && 'log-codes'}>
            <legend>What does it show?</legend>
            {problems.codes && (
              <p id="log-codes" className="problem" role="alert">
                {problems.codes}
              </p>
            )}
            {[...known, ...others.map((id) => ({ id, name: id, means: '' }))].map(({ id, name, means }) => (
              <Tick key={id} checked={codes.includes(id)} onChange={(isIn) => change({ codes: isIn ? [...codes, id] : codes.filter((code) => code !== id) })} more={means}>
                {name}
              </Tick>
            ))}
          </fieldset>
        ) : (
          <TextField label="What does it show?" value={codes[0] ?? ''} onChange={(text) => change({ codes: [text] })} placeholder="Oil change due" most={MESSAGE} autoFocus={mayFocus()} problem={problems.codes} />
        )}
        <div className="beside">
          <DayField label="Since when?" value={on} onChange={(next) => change({ on: next })} today={care.today} since={firstYear(car.name)} problem={problems.on} />
          <MileageField mileage={mileageWithout(entry, now)} units={units} on={on || care.today} value={mileage} onChange={(next) => change({ mileage: next })} problem={problems.mileage} />
        </div>
        {entry && (
          <Tick checked={isDone} onChange={(next) => change({ isDone: next })} more={entry.over ? `Since ${formatOn(entry.over)}` : 'Only needed if the work isn’t in the log.'}>
            It’s taken care of
          </Tick>
        )}
      </EntryForm>
    </>
  );
}

/** Anything worth remembering. */
export function NoteForm({ entry, about = {}, ...shared }: FormOf<Note>) {
  const { now } = shared;
  const { care, car } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const [{ text, on }, change] = useDraft(() => ({ text: entry?.text ?? about.text ?? '', on: entry ? happenedOn(entry) : (from?.visit?.on?.value ?? care.today) }));
  const { problems, refuse } = useRefusal({ text, on });

  function save() {
    if (refuse({ text: text.trim() === '' && 'Type what you want to remember.', on: isNoDay(on) && 'Pick a day.' })) return;
    // The moment it is written says the day, until that isn't the day it is about.
    const isToday = !entry && on === dayOf(new Date());
    const note = written('note', now, entry, { text: text.trim(), ...(!isToday && { on }), ...(!entry && from?.names) });
    if (!keep(shared, entry ? 'Saved the changes.' : 'Saved the note.', note, ...(from?.settled() ?? []))) return;
    leaveEntry(shared);
  }

  return (
    <>
      <CarView {...shared} receipt={from ?? undefined} />
      <EntryForm {...shared} kind="note" entry={entry} from={from} onSave={save}>
        <TextField label="What do you want to remember?" value={text} onChange={(next) => change({ text: next })} placeholder="The spare key is in the desk" most={2000} lines={4} autoFocus={mayFocus()} problem={problems.text} />
        <DayField label="When?" value={on} onChange={(next) => change({ on: next })} today={care.today} since={firstYear(car.name)} problem={problems.on} />
      </EntryForm>
    </>
  );
}
