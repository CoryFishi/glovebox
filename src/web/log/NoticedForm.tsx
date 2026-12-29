import { useLayoutEffect, useRef } from 'react';
import { formatOn } from '../../core/days.ts';
import { withoutFix } from '../../core/fixes.ts';
import { NOT_A_MILEAGE } from '../../core/format.ts';
import { nameOf, openNoticed } from '../../core/logbook.ts';
import { firstYear } from '../../core/name.ts';
import { placesOf } from '../../core/places.ts';
import { only, type NoticedEntry } from '../../core/records.ts';
import { causesFor, symptomOf, type SymptomId } from '../../core/symptoms.ts';
import { at, keep, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { DayField, isNoDay, kmText, mayFocus, MileageField, TextField, Tick, useDraft } from '../fields.tsx';
import { Check } from '../parts.tsx';
import { picked, PlaceField } from '../PlaceField.tsx';
import { finishForm, keyOf, link, type Known } from '../route.ts';
import { lit } from '../scene.ts';
import { StopFirst } from '../wrong/Around.tsx';
import { Finder } from '../wrong/Finder.tsx';
import { given, written } from './changes.ts';
import { EntryForm, kmFrom, leaveEntry, mileageWithout, type FormOf } from './EntryForm.tsx';
import { useFromPaper } from './from-paper.tsx';
import { Picks } from './Picks.tsx';
import { useRefusal } from './refusal.ts';

interface Draft {
  /** Whether the owner said what it is, from the list or in their own words. */
  isTold: boolean;
  /** Missing for own words. */
  symptom: string | undefined;
  /** What the owner wrote about it. It stays, whatever is picked from the list. */
  text: string;
  places: string[];
  on: string;
  mileage: string;
  isOver: boolean;
}

/** As many as somebody can tell apart at a glance. */
const FEW = 5;

/** Something the owner heard, saw, smelled or felt. */
export function NoticedForm({ entry, about = {}, ...shared }: FormOf<NoticedEntry>) {
  const { now, units } = shared;
  const { looks, entries, care, car } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const [draft, change] = useDraft((): Draft => (entry ? draftOf(entry, units) : draftFrom(about, care.today)));
  const { isTold, places, on, isOver } = draft;
  const { problems, refuse } = useRefusal({ what: isTold && draft.text, on, mileage: draft.mileage });
  const symptom = draft.symptom ? symptomOf(draft.symptom) : null;
  const known = symptom && !entry ? openNoticed(entries).find((one) => one.symptom === symptom.id) : undefined;
  const whole = useFocusAfter(isTold);

  const usual = symptom ? [...new Set(causesFor(symptom, looks).flatMap(({ place }) => place ?? []))].filter((id) => !places.includes(id)) : [];
  const options = placesOf(looks)
    .filter(({ id }) => usual.includes(id))
    .sort((a, b) => usual.indexOf(a.id) - usual.indexOf(b.id))
    .slice(0, FEW);

  function save() {
    const km = kmFrom(draft.mileage, entry?.odometer, units);
    const ended = isOver ? entry?.over?.on : undefined;
    const isRefused = refuse({
      what: !isTold ? 'Pick what fits, or log it in your own words.' : !draft.symptom && draft.text.trim() === '' && 'Say what the car does.',
      on: isNoDay(on) ? 'Pick the day it began.' : ended !== undefined && on > ended.slice(0, on.length) && `It was over on ${formatOn(ended)}, so it began before that.`,
      mileage: km === null && NOT_A_MILEAGE,
    });
    if (!isTold) whole.current?.querySelector('input')?.focus();
    if (isRefused) return;
    const { over, ruledOut } = entry ?? {};
    const noticed = written('noticed', now, entry, {
      on,
      ...given({ odometer: km ?? undefined, symptom: draft.symptom, places, text: draft.text }),
      ...(over && isOver && { over }),
      // They are causes of the symptom it was before.
      ...(ruledOut && draft.symptom === entry?.symptom && { ruledOut }),
      ...(!entry && from?.names),
    });
    // Work that counts as its repair would close it again.
    const works = entry && over && !isOver ? only(entries, 'work').filter(({ fixes }) => fixes?.includes(entry.id)) : [];
    if (!keep(shared, entry ? 'Saved the changes.' : `Logged “${nameOf(noticed)}”.`, noticed, ...works.map((work) => withoutFix(work, noticed.id)), ...(from?.settled() ?? []))) return;
    if (entry) leaveEntry(shared);
    else finishForm(at(shared, { open: { is: 'noticed', id: keyOf(noticed) } }));
  }

  return (
    <>
      <CarView {...shared} marks={lit(looks, places)} onPickPart={(part) => part && change({ places: picked(looks, places, part) })} receipt={from ?? undefined} />
      <EntryForm {...shared} kind="noticed" entry={entry} from={from} onSave={save}>
        <div className="log-what" ref={whole}>
          {!isTold ? (
            <>
              {problems.what && (
                <p className="problem" role="alert">
                  {problems.what}
                </p>
              )}
              <Finder
                {...shared}
                begin={draft.symptom ? '' : draft.text}
                autoFocus={mayFocus()}
                onChoose={(id: SymptomId | null, typed) => change({ isTold: true, symptom: id ?? undefined, ...(!id && { text: [typed, draft.symptom && draft.text].filter(Boolean).join('\n') }) })}
              />
            </>
          ) : draft.symptom ? (
            <>
              <fieldset>
                <legend>What does it do?</legend>
                <ul className="rows chosen">
                  <li>
                    <Check />
                    <span>{symptom?.name ?? draft.symptom}</span>
                    <button type="button" className="quiet" onClick={() => change({ isTold: false })}>
                      Change
                    </button>
                  </li>
                </ul>
              </fieldset>
              {symptom && <StopFirst driving={symptom.driving} flag />}
              {symptom && (
                <p>
                  {known && `It’s in your log already, since ${formatOn(known.on)}. `}
                  <a className="quiet" href={link(at(shared, { open: known ? { is: 'noticed', id: keyOf(known) } : { is: 'symptom', id: symptom.id } }))}>
                    {known ? 'Open that entry' : 'See what it usually means'}
                  </a>
                </p>
              )}
            </>
          ) : (
            <>
              <TextField label="What does it do?" value={draft.text} onChange={(text) => change({ text })} most={2000} lines={2} problem={problems.what} />
              <button type="button" className="quiet" onClick={() => change({ isTold: false })}>
                Look for it in the list
              </button>
            </>
          )}
        </div>
        {isTold && (
          <>
            <div className="beside">
              <DayField label="Since when?" value={on} onChange={(next) => change({ on: next })} today={care.today} since={firstYear(car.name)} problem={problems.on} />
              <MileageField mileage={mileageWithout(entry, now)} units={units} on={on || care.today} value={draft.mileage} onChange={(mileage) => change({ mileage })} problem={problems.mileage} />
            </div>
            <div className="log-with-picks">
              <PlaceField label="Where do you notice it?" looks={looks} places={places} onPlaces={(next) => change({ places: next })} isHidden={from !== null} />
              <Picks label="Usual places:" looks={looks} options={options.map(({ id, name }) => ({ id, name, places: [id] }))} onPick={(id) => change({ places: [...places, id] })} />
            </div>
            {draft.symptom && (
              <TextField label="In your own words" value={draft.text} onChange={(text) => change({ text })} placeholder="Only when it’s cold, from the front left" most={2000} lines={3} />
            )}
            {entry?.over && (
              <Tick checked={isOver} onChange={(next) => change({ isOver: next })} more="Untick this if it still goes on.">
                {entry.over.how === 'fixed' ? 'Fixed' : 'Went away'}, {formatOn(entry.over.on)}
              </Tick>
            )}
          </>
        )}
      </EntryForm>
    </>
  );
}

/** After a choice, what was pressed is gone. The keyboard goes on where the choice can be changed. */
function useFocusAfter(isTold: boolean) {
  const whole = useRef<HTMLDivElement>(null);
  const last = useRef(isTold);
  useLayoutEffect(() => {
    if (last.current !== isTold && isTold) whole.current?.querySelector<HTMLElement>('textarea, button')?.focus({ preventScroll: true });
    last.current = isTold;
  }, [isTold]);
  return whole;
}

const draftOf = (entry: NoticedEntry, units: OfCar['units']): Draft => ({
  isTold: true,
  symptom: entry.symptom,
  text: entry.text ?? '',
  places: entry.places ?? [],
  on: entry.on,
  mileage: kmText(entry.odometer, units),
  isOver: entry.over !== undefined,
});

function draftFrom({ symptom, text = '', places = [] }: Known, today: string): Draft {
  const known = symptom && symptomOf(symptom) ? symptom : undefined;
  return { isTold: known !== undefined || text !== '', symptom: known, text, places: [...places], on: today, mileage: '', isOver: false };
}
