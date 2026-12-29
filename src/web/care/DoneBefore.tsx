import { useRef, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { dueText, lastText, type CareItem } from '../../core/care.ts';
import { distanceUnit, type Units } from '../../core/format.ts';
import type { OfCar } from '../actions.ts';
import { MileageField, NumberField, Tick, typedKm } from '../fields.tsx';
import { Arrow } from '../parts.tsx';
import { pointsAt } from '../scene.ts';
import { earliestYear, wrongWith, type Answers, type Foreseen, type Memory } from './answers.ts';
import { Gauge } from './Gauge.tsx';
import { inPlace } from './in-place.ts';
import { PastDay } from './PastDay.tsx';
import { passedOf } from './visits.ts';

interface Props extends OfCar {
  past: Answers['past'];
  onPast: (past: Answers['past']) => void;
  foreseen: Foreseen;
  /** The job that is being filled in. */
  open: string | null;
  onOpen: (job: string | null) => void;
  /** Jobs that couldn't be saved like this. */
  refused: readonly string[];
}

/** The jobs that the log says nothing about, one line each. Only what somebody remembers opens. */
export function DoneBefore({ past, onPast, foreseen, open, onOpen, refused, ...shared }: Props) {
  const { before, gaps } = foreseen;
  const list = useRef<HTMLUListElement>(null);
  const rest = gaps.filter(({ job }) => typeof past[job.id] !== 'object');
  const isGivenUp = rest.length > 0 && rest.every(({ job }) => past[job.id] === 'unknown');

  function answer(job: string, memory: Memory | 'unknown') {
    const { [job]: _, ...others } = past;
    onPast(memory === 'unknown' || memory.on || memory.mileage ? { ...others, [job]: memory } : others);
  }
  function giveUp(isUnknown: boolean) {
    const known = Object.entries(past).filter(([, memory]) => memory !== 'unknown');
    onPast(Object.fromEntries([...known, ...(isUnknown ? rest.map(({ job }) => [job.id, 'unknown'] as const) : [])]));
  }
  /** Closes the open row. The keyboard goes on from there or from the next one. */
  function close(step: 0 | 1) {
    const index = gaps.findIndex(({ job }) => job.id === open);
    flushSync(() => onOpen(null));
    const rows = list.current?.children;
    (rows?.[index + step] ?? rows?.[index])?.querySelector('button')?.focus();
  }

  if (before.young && !before.since) return <p>First, say when it was bought. Most jobs of a young car count from that day.</p>;
  if (gaps.length === 0) return <p>Nothing is missing. Every job is in the log or counts from when the car was new.</p>;
  return (
    <>
      <p>The log doesn’t say when these were last done. Pick the ones you remember.</p>
      <ul className="rows care-list setup-list" ref={list}>
        {gaps.map((item) => {
          const { id } = item.job;
          return (
            <li key={id}>
              <Row
                {...shared}
                item={item}
                memory={past[id]}
                foreseen={foreseen}
                isOpen={open === id}
                onOpen={() => onOpen(open === id ? null : id)}
                onAnswer={(memory) => answer(id, memory)}
                onClose={close}
                isRefused={refused.includes(id)}
              />
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <Tick checked={isGivenUp} onChange={giveUp} more="Then they count as due, because nobody can say that they aren’t.">
          I don’t know the others
        </Tick>
      )}
    </>
  );
}

interface RowProps extends OfCar {
  /** What the plan makes of the answers so far. */
  item: CareItem;
  memory: Memory | 'unknown' | undefined;
  foreseen: Foreseen;
  isOpen: boolean;
  onOpen: () => void;
  onAnswer: (memory: Memory | 'unknown') => void;
  onClose: (step: 0 | 1) => void;
  isRefused: boolean;
}

function Row(props: RowProps) {
  const { item, memory, foreseen, isOpen, onOpen, isRefused, units, now } = props;
  const last = lastText(item, units);
  const wrong = typeof memory === 'object' ? wrongWith({ ...memory, mileage: typedKm(memory.mileage, units) }, foreseen) : null;
  const result = wrong ?? resultOf(item, foreseen, units);
  return (
    <>
      <button type="button" className="care-row" aria-expanded={isOpen} onClick={({ currentTarget }) => inPlace(currentTarget, onOpen)} {...pointsAt(now.looks, item.job.places)}>
        <strong>{item.job.done}</strong>
        {memory === 'unknown' && <span className="soft beside-name">Not known</span>}
        {!isOpen && last && <span className="due">{typeof memory === 'object' && !memory.on ? `About ${last}` : last}</span>}
        {!isOpen && memory !== 'unknown' && result && <span className="soft">{result}</span>}
        <Arrow to="down" />
      </button>
      {isOpen && <Fields {...props} result={result} isWrong={isRefused && wrong !== null} />}
      <Gauge passed={passedOf(item, foreseen.care)} />
    </>
  );
}

/** What comes of an answer: 'Next: Mar 2027, at about 121,000 mi'. `null` as long as nobody can say. */
function resultOf(item: CareItem, foreseen: Foreseen, units: Units): string | null {
  if (item.unknown) return 'It counts as due, until you log it.';
  if (item.state === 'no-record') return null;
  const text = dueText(item, foreseen.care, units);
  return item.state === 'later' && !item.withOil ? `Next: ${text.replace(/^At /, 'at ')}` : text;
}

function Fields({ memory, foreseen: { before }, onAnswer, onClose, isWrong, result, units }: RowProps & { result: string | null; isWrong: boolean }) {
  const { on, mileage } = typeof memory === 'object' ? memory : { on: '', mileage: '' };
  const field = { label: 'Mileage then', value: mileage, onChange: (next: string) => onAnswer({ on, mileage: next }), problem: isWrong && result ? result : undefined };

  function onKeyDown(event: KeyboardEvent) {
    const isDone = event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.ctrlKey && !event.metaKey;
    if (!isDone && event.key !== 'Escape') return;
    // Otherwise Enter would save the whole form.
    event.preventDefault();
    onClose(isDone ? 1 : 0);
  }
  return (
    <div className="setup-past" onKeyDown={onKeyDown}>
      <PastDay label="When?" hint="A year is enough." value={on} onChange={(next) => onAnswer({ on: next, mileage })} today={before.today} from={earliestYear(before)} />
      {/* Without a day there is nothing to compare it with. */}
      {on ? <MileageField {...field} mileage={before.mileage} units={units} on={on} /> : <NumberField {...field} unit={distanceUnit(units)} />}
      <p role="status">{!isWrong && result}</p>
      {memory !== 'unknown' && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            onAnswer('unknown');
            onClose(0);
          }}
        >
          I don’t know
        </button>
      )}
    </div>
  );
}
