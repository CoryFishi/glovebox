import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { isAt, pointsTo } from '../../core/clues.ts';
import { fitsOf, isNone } from '../../core/finder/fits.ts';
import { partBehind } from '../../core/finder/suspects.ts';
import { carefulAt, jobOf } from '../../core/jobs.ts';
import { nameOf } from '../../core/logbook.ts';
import type { Problem } from '../../core/places.ts';
import type { NoticedEntry } from '../../core/records.ts';
import type { Cause } from '../../core/symptoms.ts';
import { lower } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import type { CarView } from '../CarView.tsx';
import { Check, Flag } from '../parts.tsx';
import { keyOf, link, type Open } from '../route.ts';
import { whileOn } from '../scene.ts';
import { useGlide } from './glide.ts';
import { suspectMarks, type Suspect } from './suspects.ts';

/** More names than this hide the car on a phone. */
const FEW = 3;

interface Tied {
  /** What goes to the car. */
  view: Pick<Parameters<typeof CarView>[0], 'fewer' | 'focus' | 'onPickMark'> & { marks: ReturnType<typeof suspectMarks> };
  /** What goes to the list. */
  list: Pick<ListProps, 'suspects' | 'amber' | 'chosen' | 'onChoose' | 'onPoint' | 'list'>;
}

/**
 * Ties the list to the car. All suspects light up with their numbers until the pointer is on one, and the camera goes
 * to the one that is chosen. `amber` is the number of the one to look at next.
 */
export function useSuspects(suspects: Suspect[], amber: number | null): Tied {
  // By their words, because the numbers move up whenever one is ruled out.
  const [pointed, setPointed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);

  const one = suspects.find(({ cause, place }) => place && cause.text === chosen);
  const lit = suspects.filter((suspect) => suspect.place && (suspect === one || suspect.cause.text === pointed));
  const marks = suspectMarks(lit.length > 0 ? lit : suspects, amber);
  const parts = (one ? [one] : suspects).flatMap(({ place }) => place?.parts ?? []);

  function pick(mark: string) {
    const suspect = suspects.find(({ number }) => mark === `suspect ${number}`);
    if (!suspect) return;
    setChosen(suspect.cause.text);
    list.current?.children[suspects.indexOf(suspect)]?.scrollIntoView({ block: 'nearest' });
  }
  return {
    view: { marks, fewer: marks.slice(0, FEW), focus: parts.length > 0 ? [...new Set(parts)] : null, onPickMark: pick },
    list: { suspects, amber, chosen, onPoint: setPointed, onChoose: (cause) => setChosen(cause === chosen ? null : cause), list },
  };
}

/**
 * Ticks suspects off and takes them back. `area` holds the list of suspects and what is ruled out: rows glide from one
 * to the other, and the keyboard goes on where the button it was on is gone. `save` gets all that is ruled out then.
 */
export function useTicking(suspects: readonly Suspect[], ruledOut: readonly string[], save: (ruledOut: string[], text: string) => void) {
  const area = useRef<HTMLDivElement>(null);
  useGlide(area, ruledOut.join());
  const goOn = useRef<((area: HTMLElement) => HTMLElement | null | undefined) | null>(null);
  useLayoutEffect(() => {
    if (area.current) goOn.current?.(area.current)?.focus();
    goOn.current = null;
  }, [ruledOut.length]);

  function isFine(text: string) {
    const place = suspects.findIndex(({ cause }) => cause.text === text);
    goOn.current = (area) => {
      const boxes = area.querySelectorAll<HTMLElement>('.wrong-fine');
      return boxes[Math.min(place, boxes.length - 1)] ?? area.querySelector<HTMLElement>('.wrong-shop');
    };
    save([...ruledOut, text], `Ruled out: ${text}`);
  }
  function takeBack(text: string) {
    goOn.current = (area) => area.querySelector<HTMLElement>(`[data-cause="${CSS.escape(text)}"] .wrong-fine`);
    save(ruledOut.filter((one) => one !== text), `Back on the list: ${text}`);
  }
  return { area, isFine, takeBack };
}

interface ListProps extends Pick<OfCar, 'now' | 'demo'> {
  suspects: Suspect[];
  amber: number | null;
  chosen: string | null;
  onChoose: (cause: string) => void;
  onPoint: (cause: string | null) => void;
  list: RefObject<HTMLOListElement | null>;
  /** What else the last check-up found. */
  faults: readonly Problem[];
  /** What else the owner noticed. */
  noticed?: readonly NoticedEntry[];
  /** Where the owner noticed it. */
  own?: readonly string[];
  /** Ticks one off. Without it, the list is only there to read. */
  onFine?: (cause: Cause) => void;
}

/** The usual suspects: what it can be, where that is and how to tell. */
export function Suspects({ suspects, list, ...shared }: ListProps) {
  if (suspects.length === 0) return null;
  const careful = carefulAt(suspects.flatMap(({ cause, place }) => (cause.check && place ? [place.id] : [])), shared.now.looks);
  return (
    <>
      {careful && <p>{careful}</p>}
      <ol className="wrong-suspects" ref={list}>
        {suspects.map((suspect) => (
          <Row key={suspect.cause.text} {...shared} suspect={suspect} />
        ))}
      </ol>
    </>
  );
}

function Row({ suspect: { number, cause, place }, amber, chosen, onChoose, onPoint, faults, noticed = [], own = [], onFine, ...shared }: Omit<ListProps, 'suspects' | 'list'> & { suspect: Suspect }) {
  const { text, check } = cause;
  const job = cause.job ? jobOf(cause.job) : null;
  const part = partBehind(cause, shared.now.looks);
  /** A part that explains two things at once is a better guess. */
  const also: { open: Open; title: string }[] = place
    ? [
        ...faults.filter((fault) => isAt(fault, [place.id])).map(({ id, title }) => ({ open: { is: 'problem' as const, id }, title })),
        ...noticed.filter((entry) => pointsTo(entry).includes(place.id)).map((entry) => ({ open: { is: 'noticed' as const, id: keyOf(entry) }, title: nameOf(entry) })),
      ]
    : [];
  return (
    <li
      data-cause={text}
      {...whileOn(text, onPoint)}
      // After a click the focus goes on to the next row by itself. That one alone would light up then, though nobody points at it.
      onFocus={({ target }) => target.matches(':focus-visible') && onPoint(text)}
    >
      {number === amber ? (
        <Flag number={number} />
      ) : (
        <span className="wrong-number" aria-hidden="true">
          {number}
        </span>
      )}
      <h3>
        {place ? (
          <button type="button" className="wrong-show" aria-pressed={chosen === text} onClick={() => onChoose(text)}>
            {text}
          </button>
        ) : (
          text
        )}
      </h3>
      {place && <p className="soft">{place.name}</p>}
      <p className="wrong-check">{check ?? 'It takes a shop to tell.'}</p>
      {place && own.includes(place.id) && <p className="wrong-hint">You noticed it here.</p>}
      {also.map(({ open, title }) => (
        <p key={open.id} className="wrong-hint">
          Also a suspect for{' '}
          <a className="quiet" href={link(at(shared, { open }))}>
            {title}
          </a>
        </p>
      ))}
      {job && (
        <p className="soft">
          If that’s it:{' '}
          <a className="quiet" href={link(at(shared, { open: { is: 'job', id: job.id } }))}>
            {lower(job.name)}
          </a>
        </p>
      )}
      {part && !isNone(fitsOf(part, shared.now.care)) && (
        <p className="soft">
          Once you’re sure:{' '}
          <a className="quiet" href={link(at(shared, { open: { is: 'part', id: part.id } }))}>
            {lower(part.name)} for this car
          </a>
        </p>
      )}
      {onFine && <Fine text={text} onFine={() => onFine(cause)} />}
    </li>
  );
}

/** With its words, because a box alone could also mean 'it is this one'. */
function Fine({ text, onFine }: { text: string; onFine: () => void }) {
  const [isDone, setDone] = useState(false);
  // Somebody who ticks two boxes at once changes the entry between the click and the end of the wait.
  const latest = useRef(onFine);
  useLayoutEffect(() => void (latest.current = onFine));
  function finish() {
    setDone(true);
    // Long enough to see the box filled before the row goes away.
    setTimeout(() => latest.current(), 320);
  }
  return (
    <button type="button" className="wrong-fine" aria-label={`Checked, it’s fine: ${text}`} disabled={isDone} onClick={finish}>
      <span className={isDone ? 'box done' : 'box'} />
      Checked, it’s fine
    </button>
  );
}

/** What was checked and is not it. Each can come back, because a second look sometimes tells something else. */
export function RuledOut({ causes, onBack }: { causes: readonly string[]; onBack: (cause: string) => void }) {
  return (
    <section className="wrong-out">
      <h3>Ruled out</h3>
      <ul className="rows chosen">
        {/* The last one on top, because that is where it was just seen to go. */}
        {causes.toReversed().map((text) => (
          <li key={text} data-cause={text}>
            <Check />
            <s>{text}</s>
            <button type="button" className="quiet" aria-label={`Take it back: ${text}`} onClick={() => onBack(text)}>
              Take it back
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
