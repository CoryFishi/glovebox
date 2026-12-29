import { servicesOf } from '../../core/care.ts';
import { formatOn } from '../../core/days.ts';
import { partsBought, settledItems } from '../../core/finder/bought.ts';
import { piecesOf } from '../../core/finder/last.ts';
import { noticedAfter } from '../../core/fixes.ts';
import { NOT_A_MILEAGE, type Units } from '../../core/format.ts';
import type { Job } from '../../core/jobs.ts';
import { nameOf, placesIn } from '../../core/logbook.ts';
import type { Looks } from '../../core/looks.ts';
import { firstYear } from '../../core/name.ts';
import { headed, partsText, textBeside } from '../../core/papers/filing.ts';
import type { Visit } from '../../core/papers/paper.ts';
import { changed, only, type Entry, type Work } from '../../core/records.ts';
import { firstLine } from '../../core/words.ts';
import { keep, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { Choice, costText, currencyOf, DayField, isNoDay, kmText, MileageField, MoneyField, More, TextField, Tick, typedMoney, useDraft } from '../fields.tsx';
import { JobField } from '../JobField.tsx';
import { picked, PlaceField } from '../PlaceField.tsx';
import { keyOf } from '../route.ts';
import { lit, pointsAt, together } from '../scene.ts';
import { given, latest, written } from './changes.ts';
import { EntryForm, kmFrom, leaveEntry, mileageWithout, type FormOf } from './EntryForm.tsx';
import { ReadHere, useFromPaper } from './from-paper.tsx';
import { takeInto } from './go-on.ts';
import { Picks } from './Picks.tsx';
import { useRefusal } from './refusal.ts';
import { draftFrom, likelyJobs, marksFor, messageFor, shopsIn, type WorkDraft } from './work-draft.ts';

/** Something that was done to the car, by its owner or by a shop. */
export function WorkForm({ entry, about = {}, ...shared }: FormOf<Work>) {
  const { now, units } = shared;
  const { looks, entries, care, car } = now;
  const from = useFromPaper({ ...shared, entry, about });
  const [draft, change] = useDraft((): WorkDraft => (entry ? draftOf(entry, units) : { ...draftFrom(about, entries, care.today), ...(from?.visit && draftOfVisit(from.visit, units)) }));
  const { jobs, along, title, places, on, doneBy, shop, fixes, todos } = draft;
  const currency = entry?.cost?.currency ?? from?.visit?.cost?.value.currency ?? currencyOf(entries);

  // A receipt says by itself what else was done, and what was bought.
  const offered = entry || from ? [] : goesAlong(jobs, now);
  const done = [...jobs, ...along.filter((id) => offered.some((job) => job.id === id))];
  const bought = entry || from || doneBy === 'shop' ? '' : partsBought(done, on || care.today, now);
  const parts = draft.parts ?? bought;
  const isPicked = done.length > 0 || title !== '';
  const { problems, refuse } = useRefusal({ jobs: isPicked, on, mileage: draft.mileage, cost: draft.cost });
  const cause = about.fixes && only(entries, 'noticed').find((noticed) => about.fixes?.includes(keyOf(noticed)));
  const question = cause ? `What fixed “${nameOf(cause)}”?` : 'What was done?';
  const likely = isPicked ? [] : likelyJobs(about, now);
  // What stands above the search isn't due once more below it.
  const others = { ...now, care: { ...care, items: care.items.filter(({ job }) => !likely.some(({ id }) => id === job.id)) } };
  const known = [...fixes, ...(entry?.fixes ?? [])];
  const fixable = only(entries, 'noticed').filter(({ id, over, on: began }) => known.includes(id) || (!over && began.slice(0, on.length) <= on));
  // Old work has nothing to do with what is on the list today.
  const reminders = entry ? [] : only(entries, 'to-do').filter((todo) => !todo.done && !todo.buy && (todos.includes(todo.id) || (todo.job !== undefined && done.includes(todo.job))));

  function save() {
    const km = kmFrom(draft.mileage, entry?.odometer, units);
    const cost = typedMoney(draft.cost, currency);
    const isRefused = refuse({
      jobs: !isPicked && 'Pick a job, or type what was done.',
      on: isNoDay(on) && 'Pick the day it was done.',
      mileage: km === null && NOT_A_MILEAGE,
      cost: cost === null && 'Type the cost as a number, such as 48.20.',
    });
    if (isRefused) return;
    const { text } = draft;
    const work = written('work', now, entry, {
      on,
      jobs: done,
      ...given({ odometer: km ?? undefined, title, places, doneBy, shop: doneBy === 'shop' ? shop : '', cost: cost ?? undefined, parts: parts.split(/\s*;\s*/).filter(Boolean).join('; '), text, fixes }),
      ...(!entry && from?.names),
    });
    const noticed = noticedAfter(entries, entry ? latest(entries, entry) : null, work);
    const ticked = reminders.filter(({ id }) => todos.includes(id)).map((todo) => changed(todo, { done: on }));
    const settled = entry ? [] : settledItems({ lines: piecesOf(parts), jobs: done, on, done: true }, now);
    if (!keep(shared, messageFor(work, !entry, noticed), work, ...noticed, ...ticked, ...settled, ...(from?.settled() ?? []))) return;
    leaveEntry(shared, cause !== undefined);
  }

  const marks = marksFor(looks, done);
  return (
    <>
      <CarView
        {...shared}
        marks={together([...marks, ...lit(looks, places)])}
        // What a job lights up is told already.
        onPickPart={(part) => part && !marks.some(({ parts }) => parts.includes(part)) && change({ places: picked(looks, places, part) })}
        receipt={from ?? undefined}
      />
      <EntryForm {...shared} kind="work" entry={entry} from={from} onSave={save}>
        {likely.length > 0 && <Likely label={question} looks={looks} jobs={likely} onPick={(id) => change({ jobs: [id] })} />}
        <ReadHere from={from} field="jobs">
          <JobField
            label={likely.length > 0 ? 'Something else' : question}
            now={others}
            units={units}
            jobs={jobs}
            onJobs={(next) => change({ jobs: next })}
            title={title}
            onTitle={(next) => change({ title: next })}
            problem={problems.jobs}
            // What is due has nothing to do with what fixed a problem, or with what is on a receipt.
            offers={!cause && !from}
          />
        </ReadHere>
        {offered.length > 0 && <Along looks={looks} offered={offered} along={along} onAlong={(next) => change({ along: next })} />}
        {(title !== '' || places.length > 0) && <PlaceField looks={looks} places={places} onPlaces={(next) => change({ places: next })} isHidden={from !== null} />}
        {fixable.length > 0 && (
          <Ticks legend="Did this fix something?" chosen={fixes} onChosen={(next) => change({ fixes: next })}>
            {fixable.map((noticed) => ({ id: noticed.id, name: nameOf(noticed), more: `Since ${formatOn(noticed.on)}`, lights: pointsAt(looks, placesIn(noticed)) }))}
          </Ticks>
        )}
        {reminders.length > 0 && (
          <Ticks legend="Tick off the reminder?" chosen={todos} onChosen={(next) => change({ todos: next })}>
            {reminders.map(({ id, text }) => ({ id, name: firstLine(text) }))}
          </Ticks>
        )}
        <div className="beside">
          <ReadHere from={from} field="on">
            <DayField label="When?" value={on} onChange={(next) => change({ on: next })} today={care.today} since={firstYear(car.name)} problem={problems.on} />
          </ReadHere>
          <ReadHere from={from} field="odometer">
            <MileageField mileage={mileageWithout(entry, now)} units={units} on={on || care.today} value={draft.mileage} onChange={(next) => change({ mileage: next })} problem={problems.mileage} />
          </ReadHere>
        </div>
        <Choice label="Who did it?" options={[['owner', 'I did it'], ['shop', 'A shop']]} value={doneBy} onChange={(next) => change({ doneBy: next })} />
        {doneBy === 'shop' && (
          <div className="log-with-picks">
            <ReadHere from={from} field="shop">
              <TextField label="Which shop?" value={shop} onChange={(next) => change({ shop: next })} most={120} />
            </ReadHere>
            {/* The receipt says which one. */}
            {!from && <Picks label="From the log:" looks={looks} options={shopsIn(entries, shop).map((name) => ({ id: name, name }))} onPick={(name) => change({ shop: name })} />}
          </div>
        )}
        <ReadHere from={from} field="cost">
          <MoneyField label="Cost" value={draft.cost} onChange={(next) => change({ cost: next })} currency={currency} problem={problems.cost} />
        </ReadHere>
        <More key={bought} label="Add parts or a note" open={parts !== '' || draft.text !== ''}>
          <ReadHere from={from} field="parts">
            {/* One in each line, while the log has them in one. */}
            <TextField label="Parts used" value={parts.replaceAll('; ', '\n')} onChange={(next) => change({ parts: next.replaceAll('\n', '; ').slice(0, 500) })} placeholder={'Mobil 1 5W-30, 5 qt\nFilter PF47'} most={500} lines={3} />
          </ReadHere>
          <ReadHere from={from} field="advice">
            <TextField label="Note" value={draft.text} onChange={(next) => change({ text: next })} most={2000} lines={3} />
          </ReadHere>
        </More>
      </EntryForm>
    </>
  );
}

/** The usual jobs for it, before the search through all of them. */
function Likely({ label, looks, jobs, onPick }: { label: string; looks: Looks; jobs: Job[]; onPick: (id: string) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <ul className="rows found">
        {jobs.map(({ id, done, places }) => (
          <li key={id}>
            <button type="button" onClick={({ currentTarget }) => takeInto(currentTarget.closest('fieldset')?.nextElementSibling, () => onPick(id))} {...pointsAt(looks, places)}>
              {done}
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** What the plan puts together with these jobs. */
function goesAlong(jobs: readonly string[], { care }: OfCar['now']): Job[] {
  const led = servicesOf(care).filter(({ items: [main] }) => main && jobs.includes(main.job.id));
  const along = new Map(led.flatMap(({ items }) => items.slice(1).map(({ job }) => [job.id, job] as const)));
  return [...along.values()].filter(({ id }) => !jobs.includes(id));
}

function Along({ looks, offered, along, onAlong }: { looks: Looks; offered: Job[]; along: string[]; onAlong: (along: string[]) => void }) {
  return (
    <Ticks legend="Done at the same time?" chosen={along} onChosen={onAlong}>
      {offered.map(({ id, done, places }) => ({ id, name: done, lights: pointsAt(looks, places) }))}
    </Ticks>
  );
}

interface TicksProps {
  legend: string;
  chosen: string[];
  onChosen: (chosen: string[]) => void;
  children: { id: Entry['id']; name: string; more?: string; lights?: ReturnType<typeof pointsAt> }[];
}

function Ticks({ legend, chosen, onChosen, children }: TicksProps) {
  return (
    <fieldset className="log-ticks">
      <legend>{legend}</legend>
      {children.map(({ id, name, more, lights }) => (
        <div key={id} {...lights}>
          <Tick checked={chosen.includes(id)} onChange={(isIn) => onChosen(isIn ? [...chosen, id] : chosen.filter((one) => one !== id))} more={more}>
            {name}
          </Tick>
        </div>
      ))}
    </fieldset>
  );
}

const draftOf = (work: Work, units: OfCar['units']): WorkDraft => ({
  jobs: work.jobs,
  along: [],
  title: work.title ?? '',
  places: work.places ?? [],
  on: work.on,
  mileage: kmText(work.odometer, units),
  // A receipt can name a shop without saying what it did.
  doneBy: work.doneBy ?? (work.shop ? 'shop' : undefined),
  shop: work.shop ?? '',
  cost: costText(work.cost?.amount),
  parts: work.parts ?? '',
  text: work.text ?? '',
  fixes: work.fixes ?? [],
  todos: [],
});

/** What a receipt says, clear or not, because its owner looks it over before it is saved. */
function draftOfVisit({ is, on, odometer, shop, cost, jobs, others, parts, advice, meant = [] }: Visit, units: Units): Partial<WorkDraft> {
  const { title = '', more } = headed([...new Set(others.map(({ value }) => value))]);
  // An offer says neither when it was taken nor what that cost in the end.
  const isOffer = is === 'estimate';
  return {
    jobs: [...new Set<string>([...jobs.map(({ value }) => value), ...meant])],
    title,
    on: (!isOffer && on?.value) || '',
    mileage: isOffer ? '' : kmText(odometer?.value, units),
    doneBy: is === 'parts' ? 'owner' : is === 'work' || isOffer || shop ? 'shop' : undefined,
    shop: is === 'parts' ? '' : (shop?.value ?? ''),
    cost: isOffer ? '' : costText(cost?.value.amount),
    parts: partsText(parts) ?? '',
    text: textBeside({ more, seller: is === 'parts' ? shop?.value : undefined, advice }) ?? '',
  };
}
