import { useRef, type ReactNode } from 'react';
import { dueText, servicesOf } from '../../core/care.ts';
import type { Units } from '../../core/format.ts';
import { findJobs, jobsFor, thingIn, type Job } from '../../core/jobs.ts';
import type { Looks } from '../../core/looks.ts';
import type { Model } from '../../core/models/index.ts';
import type { Part } from '../../core/parts.ts';
import { placeAt, placesOf, type PlaceId } from '../../core/places.ts';
import { causesFor, findSymptoms, symptomsFor, type Symptom } from '../../core/symptoms.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { mayFocus, SearchField, useDraft } from '../fields.tsx';
import { AddPapers } from '../papers/AddPapers.tsx';
import { Arrow, Check } from '../parts.tsx';
import { goInstead, type Known, type NewKind } from '../route.ts';
import { lit, pointsAt } from '../scene.ts';
import './entry.css';
import { leaveEntry } from './EntryForm.tsx';
import { useFromPaper } from './from-paper.tsx';
import { amountIn, meantBy } from './meant.ts';

const KINDS: readonly [kind: NewKind, name: string, line: string][] = [
  ['work', 'Work done', 'Oil change, new tires, a repair'],
  ['noticed', 'Something’s wrong', 'A noise, a smell, a warning light'],
  ['fuel', 'Fuel', 'How much, and what it cost'],
  ['mileage', 'Mileage', 'What the dash shows'],
  ['asked', 'The car asks for service', 'A light or a message on the dash'],
  ['to-do', 'A reminder', 'For a day or a mileage'],
  ['note', 'A note', 'Anything worth remembering'],
];

/** As many of each as somebody can compare without reading a page. */
const FEW = { due: 3, here: 4 };

type Choice = (kind: NewKind, about?: Known) => void;

/** "Log something": finds out what, and goes on in the form for it with everything that is known by then. */
export function Choose({ about: known, ...props }: OfCar & { about: Known }) {
  const { now, units } = props;
  const { looks, care } = now;
  const from = useFromPaper({ ...props, about: known });
  const [{ typed, place }, change] = useDraft((): { typed: string; place: PlaceId | null } => ({ typed: '', place: null }));
  const whole = useRef<HTMLElement>(null);

  const choose: Choice = (kind, about = {}) => goInstead(at(props, { page: 'new', kind, about: { ...known, ...about, ...(place && { places: [place] }) } }));
  const pick = (part: Part | null) => {
    const next = part && placeAt(part, looks);
    if (next) change({ place: next.id === place ? null : next.id });
  };
  const kinds = KINDS.filter(([kind]) =>
    kind === 'asked' ? !care.model || care.model.display.codes.length > 0 : kind !== 'fuel' || !looks.electric,
  );
  const text = typed.trim();
  return (
    <>
      <CarView {...props} marks={lit(looks, [place])} onPickPart={pick} receipt={from ?? undefined} />
      <section className="page log-choose" ref={whole}>
        <button type="button" className="back" onClick={() => leaveEntry(props)}>
          <Arrow to="left" />
          Back
        </button>
        <h1 tabIndex={-1}>{from ? 'Log this receipt' : 'Log something'}</h1>
        <SearchField label={from ? 'What is it for?' : 'What happened?'} value={typed} onChange={(next) => change({ typed: next })} placeholder="Changed the oil, brakes squeal" hint={!place && !from && 'Or pick a part in the picture.'} autoFocus={mayFocus()}>
          {place && (
            <ul className="rows chosen">
              <li>
                <Check />
                <span>{placesOf(looks).find(({ id }) => id === place)?.name}</span>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    change({ place: null });
                    whole.current?.querySelector('input')?.focus({ preventScroll: true });
                  }}
                >
                  Remove
                </button>
              </li>
            </ul>
          )}
          {!from && (text ? PAPER.test(text) : !place) && <FromReceipt demo={props.demo} car={now.car.id} />}
          {text ? (
            <Meant text={text} looks={looks} units={units} kinds={kinds.map(([kind]) => kind)} onChoose={choose} model={care.model} />
          ) : place ? (
            <Here place={place} looks={looks} onChoose={choose} />
          ) : (
            <Everything {...props} hasReceipt={from !== null} kinds={kinds.map(([kind]) => kind)} onChoose={choose} />
          )}
        </SearchField>
      </section>
    </>
  );
}

/** What people type who hold one in their hands. */
const PAPER = /\b(receipts?|invoices?|bills?|photos?|scan|pdf)\b/i;

function FromReceipt({ demo, car }: { demo: boolean; car: string }) {
  return (
    <section className="log-found">
      <h2>Have a receipt?</h2>
      <p className="soft">Glovebox reads it and fills in the rest.</p>
      <AddPapers demo={demo} car={car} />
    </section>
  );
}

/** Before anything is typed: what is due anyway, and all there is to log. */
function Everything({ now, units, hasReceipt, kinds, onChoose }: OfCar & { hasReceipt: boolean; kinds: NewKind[]; onChoose: Choice }) {
  const { looks, care } = now;
  // A receipt is from another day.
  const due = hasReceipt ? [] : servicesOf(care).flatMap(({ items }) => items[0] ?? []).slice(0, FEW.due);
  return (
    <>
      {due.length > 0 && (
        <Group title="Just done?">
          {due.map((item) => (
            <Row key={item.job.id} name={item.job.done} line={dueText(item, care, units)} onClick={() => onChoose('work', { jobs: [item.job.id] })} {...pointsAt(looks, item.job.places)} />
          ))}
        </Group>
      )}
      <Group title={due.length > 0 ? 'Something else' : ''}>
        {kinds.map((kind) => (
          <KindRow key={kind} kind={kind} model={care.model} onClick={() => onChoose(kind)} />
        ))}
      </Group>
    </>
  );
}

interface MeantProps {
  text: string;
  looks: Looks;
  units: Units;
  kinds: NewKind[];
  model: Model | null;
  onChoose: Choice;
}

/** What the words can stand for. Whatever they are, they can be logged as they are. */
function Meant({ text, looks, units, kinds, model, onChoose }: MeantProps) {
  const found = amountIn(text, units);
  const amount = found && kinds.includes(found.kind) ? found : null;
  const groups = amount ? [] : meantBy(text, findJobs(text, looks), findSymptoms(thingIn(text), looks), kinds);
  return (
    <>
      {amount && (
        <Group>
          <KindRow kind={amount.kind} model={model} line={amount.text} onClick={() => onChoose(amount.kind, { text })} />
        </Group>
      )}
      {groups.map((group) =>
        group.is === 'work' ? (
          <Jobs key="work" jobs={group.jobs} looks={looks} onChoose={onChoose} />
        ) : group.is === 'wrong' ? (
          <Symptoms key="wrong" symptoms={group.symptoms} looks={looks} onChoose={onChoose} />
        ) : (
          <Group key={group.kind}>
            <KindRow kind={group.kind} model={model} onClick={() => onChoose(group.kind)} />
          </Group>
        ),
      )}
      <section className="log-found">
        <h2>In your own words</h2>
        <p className="soft">Log “{text}” as it is:</p>
        <div className="actions">
          <button type="button" className="button" onClick={() => onChoose('work', { text })}>
            As work
          </button>
          <button type="button" className="button" onClick={() => onChoose('noticed', { text })}>
            As a problem
          </button>
          <button type="button" className="button" onClick={() => onChoose('note', { text })}>
            As a note
          </button>
        </div>
      </section>
    </>
  );
}

/** What usually happens at the part that was clicked. */
function Here({ place, looks, onChoose }: { place: PlaceId; looks: Looks; onChoose: Choice }) {
  const jobs = jobsFor(looks).filter(({ places }) => (places as readonly string[]).includes(place));
  // Where it is a first suspect, the symptom says more about this part.
  const rankOf = (symptom: Symptom) => causesFor(symptom, looks).findIndex((cause) => cause.place === place);
  const symptoms = symptomsFor(looks)
    .filter((symptom) => rankOf(symptom) >= 0)
    .sort((a, b) => rankOf(a) - rankOf(b));
  return (
    <>
      <Jobs jobs={jobs.slice(0, FEW.here)} looks={looks} onChoose={onChoose}>
        <Row name={jobs.length > 0 ? 'Other work' : 'Log work here'} onClick={() => onChoose('work')} />
      </Jobs>
      <Symptoms symptoms={symptoms.slice(0, FEW.here)} looks={looks} onChoose={onChoose}>
        <Row name={symptoms.length > 0 ? 'Another problem' : 'Log a problem here'} onClick={() => onChoose('noticed')} />
      </Symptoms>
    </>
  );
}

interface FoundProps {
  looks: Looks;
  onChoose: Choice;
  /** One more row. */
  children?: ReactNode;
}

const Jobs = ({ jobs, looks, onChoose, children }: FoundProps & { jobs: Job[] }) => (
  <Group title="Work done">
    {jobs.map(({ id, done, places }) => (
      <Row key={id} name={done} onClick={() => onChoose('work', { jobs: [id] })} {...pointsAt(looks, places)} />
    ))}
    {children}
  </Group>
);

const Symptoms = ({ symptoms, looks, onChoose, children }: FoundProps & { symptoms: Symptom[] }) => (
  <Group title="Something’s wrong">
    {symptoms.map((symptom) => (
      <Row key={symptom.id} name={symptom.name} onClick={() => onChoose('noticed', { symptom: symptom.id })} {...pointsAt(looks, causesFor(symptom, looks).map(({ place }) => place))} />
    ))}
    {children}
  </Group>
);

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="log-found">
      {title && <h2>{title}</h2>}
      <ul className="rows found">{children}</ul>
    </section>
  );
}

function KindRow({ kind, model, line, onClick }: { kind: NewKind; model: Model | null; line?: string; onClick: () => void }) {
  const [, name = '', usual = ''] = KINDS.find(([one]) => one === kind) ?? [];
  return <Row isKind name={name} line={line ?? (kind === 'asked' && model ? model.display.name : usual)} onClick={onClick} />;
}

interface RowProps extends Partial<ReturnType<typeof pointsAt>> {
  name: string;
  line?: string;
  isKind?: boolean;
  onClick: () => void;
}

function Row({ name, line, isKind = false, ...does }: RowProps) {
  return (
    <li>
      <button type="button" className={isKind ? 'log-kind' : undefined} {...does}>
        {name}
        {line && <span className="soft">{line}</span>}
      </button>
    </li>
  );
}
