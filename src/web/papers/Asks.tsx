import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { formatOn } from '../../core/days.ts';
import { jobOf, type JobId } from '../../core/jobs.ts';
import { plateAmong, theModel, titleOf } from '../../core/name.ts';
import type { CarNow } from '../../core/now.ts';
import { stillAsks, waitingOn, withoutOpen, type Waiting } from '../../core/papers/file-paper.ts';
import type { Answers } from '../../core/papers/filing.ts';
import type { Matter } from '../../core/papers/matters.ts';
import { changed, papersIn, type Paper } from '../../core/records.ts';
import { unbroken } from '../../core/words.ts';
import { at, keep, type OfCar } from '../actions.ts';
import { desktop } from '../desktop.ts';
import { DayField, isNoDay } from '../fields.tsx';
import { JobField } from '../JobField.tsx';
import { keyOf, link } from '../route.ts';
import type { Stuck } from '../scan/intake.ts';
import { areHardToRead, itemOf } from '../scan/item.ts';
import { stuckText } from '../scan/news.ts';
import { openFile } from '../scan/open.ts';
import { hasCamera, PickFiles } from './AddPapers.tsx';
import { askText, daysOf, factsOf, kindOf, whatOf } from './in-words.ts';
import { useAbout } from './ReceiptView.tsx';
import { Large, Picture } from './Sheet.tsx';
import { Thumb } from './Thumb.tsx';
import { useIntake } from './use-intake.ts';

/** What only the owner can say about a paper. Every answer is one press wherever that is possible. */

/** More cars than that are behind "Another car". */
const MOST_CARS = 3;

/** Something that can't even be kept with a car yet. */
export function StuckAsk({ stuck, cars, units, demo }: { stuck: Stuck; cars: readonly CarNow[] } & Pick<OfCar, 'units' | 'demo'>) {
  const intake = useIntake();
  const { id, names, why, isBlurred } = stuck;
  const days = why.is === 'car' && !isBlurred && why.matters.length > 1 && daysOf(why.matters);
  function tryAgain() {
    // An update takes the reader of an older page away. The paper waits in this browser until the new page is there.
    if (why.is === 'reader' && !desktop && !demo) location.reload();
    else void intake.again();
  }
  return (
    <li className="ask">
      <StuckThumb stuck={stuck} />
      <div className="ask-words">
        <h3>{stuckText(stuck)}</h3>
        {why.is === 'car' && !isBlurred && why.matters.length === 1 && <Facts matter={why.matters[0]!} units={units} isNamed />}
        {days && <p className="soft">{days}</p>}
        <div className="actions">
          {isBlurred && names.length === 1 && <AnotherPhoto of={id} main />}
          {why.is === 'car' && <WhichOne {...why.which} id={id} cars={cars} isPlain={!isBlurred && !why.which.other} />}
          {why.is === 'long' && (
            <button type="button" className="button" onClick={() => void intake.despite(id)}>
              Read it anyway
            </button>
          )}
          {(why.is === 'reader' || why.is === 'full' || (why.is === 'shut' && why.why === 'held')) && (
            <button type="button" className="button" onClick={tryAgain}>
              Try again
            </button>
          )}
          <button type="button" className="quiet" onClick={() => void intake.leaveOut(id)}>
            Leave it out
          </button>
        </div>
      </div>
    </li>
  );
}

interface WhichProps {
  id: string;
  cars: readonly CarNow[];
  choices: readonly string[];
  /** A car that isn't in the log yet. */
  other?: string | undefined;
  /** Whether the question right above is the one about the car. */
  isPlain: boolean;
}

function WhichOne({ id, cars, choices, other, isPlain }: WhichProps) {
  const intake = useIntake();
  const [showsAll, setShowsAll] = useState(false);
  const names = [...cars.map(({ car }) => titleOf(car)), ...(other ? [other] : [])];
  // Even the unlikely ones can be right. The name on the paper may be misread.
  const sorted = [...choices, ...cars.map(({ car }) => car.id).filter((one) => !choices.includes(one))].flatMap((one) => cars.find(({ car }) => car.id === one) ?? []);
  const shown = showsAll ? sorted : sorted.slice(0, Math.min(MOST_CARS, Math.max(1, choices.length)));
  return (
    <>
      {other && (
        <button type="button" className="button main" onClick={() => void intake.isForNew(id)}>
          Add {theModel(other, names)}
        </button>
      )}
      {shown.map(({ car }) => (
        <button key={car.id} type="button" className={isPlain ? 'plate to-press' : 'button'} title={car.name} onClick={() => void intake.isFor([id], car.id)}>
          {isPlain ? (
            <>
              <span aria-hidden="true">{plateAmong(titleOf(car), names)}</span>
              <span className="hidden">{capital(theModel(titleOf(car), names))}</span>
            </>
          ) : (
            `It’s for ${theModel(titleOf(car), names)}`
          )}
        </button>
      ))}
      {shown.length < sorted.length && (
        <button type="button" className="quiet" onClick={() => setShowsAll(true)}>
          Another car
        </button>
      )}
    </>
  );
}

function StuckThumb({ stuck: { names, preview } }: { stuck: Stuck }) {
  const intake = useIntake();
  const [isLarge, setLarge] = useState(false);
  const [name = ''] = names;
  if (!preview) return <Thumb preview={undefined} />;
  async function load() {
    const file = await intake.file(name);
    if (!file) return null;
    const opened = await openFile(file);
    const kept = await opened.keep(0);
    opened.close();
    return kept;
  }
  return (
    <>
      <button type="button" className="thumb-button" aria-label={`Enlarge “${name}”`} onClick={() => setLarge(true)}>
        <Thumb preview={preview} />
      </button>
      {isLarge && (
        <Large onClose={() => setLarge(false)}>
          <Picture source={{ id: name, load }} page={0} preview={preview} name={name} />
        </Large>
      )}
    </>
  );
}

/** A paper that is kept with its car, but isn't in the log yet. */
export function WaitingAsk({ paper, names, ...shared }: { paper: Paper; /** Those of all cars. */ names: readonly string[] } & OfCar) {
  const all = useWaiting(paper, shared);
  const { now, units } = shared;
  return all.map((waiting, part) => (
    <li className="ask" key={partKey(waiting, part)}>
      <a className="thumb-button" href={link(at(shared, { open: { is: 'paper', id: keyOf(paper) } }))} aria-label={`Open ${kindOf(waiting.matter).toLowerCase()}`}>
        <Thumb preview={paper.preview} />
      </a>
      <div className="ask-words">
        <Asked {...shared} waiting={waiting} part={part} level="h3">
          <Facts matter={waiting.matter} units={units} whose={names.length > 1 && theModel(now.car.name, names)} />
        </Asked>
      </div>
    </li>
  ));
}

interface FactsProps extends Pick<OfCar, 'units'> {
  matter: Matter;
  /** The question above says already where it is from. */
  isNamed?: boolean;
  /** 'the Camry', if there are others. */
  whose?: string | false;
}

/** So that its owner knows which one it is. */
export function Facts({ matter, units, isNamed = false, whose = false }: FactsProps) {
  const isFromShop = matter.is === 'visit' && matter.visit.shop?.sure === true;
  const what = matter.is === 'visit' ? whatOf(matter.visit, units) : '';
  return [[!isNamed && !isFromShop && kindOf(matter), factsOf(matter, !isNamed), whose].filter(Boolean).join(', '), what].filter(Boolean).map((line) => (
    <p key={line} className="soft">
      {unbroken(line)}
    </p>
  ));
}

/** The next part takes the number of the one that was answered, but none of its answers. */
export const partKey = ({ matter }: Waiting, part: number): string => `${matter.is === 'visit' ? matter.visit.pages.join() : ''}:${part}`;

export function useWaiting(paper: Paper, shared: Pick<OfCar, 'now' | 'units' | 'shelf'>): Waiting[] {
  const about = useAbout(shared);
  const { now } = shared;
  return useMemo(() => (now.waiting.includes(paper) ? waitingOn(paper, now, about, new Date()) : []), [paper, now, about]);
}

/**
 * One thing that waits: what its owner is asked, and the answers. A receipt can leave both its day and its work open. A
 * paper has no place for half an answer, so the first is kept here until the last is given.
 *
 * `part`: which of the things that wait on this paper, as `useWaiting` counts them.
 */
export function Asked({ waiting, part, level: Heading, children, ...shared }: { waiting: Waiting; part: number; level: 'h2' | 'h3'; children?: ReactNode } & OfCar) {
  const intake = useIntake();
  const { now } = shared;
  const { matter, papers } = waiting;
  const [given, setGiven] = useState<Answers | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = waiting.question && given ? stillAsks(waiting, given, now, new Date()) : waiting.question;
  /** The button that was pressed is gone now, and what comes next should be read out. */
  const toHeading = () => heading.current?.focus({ preventScroll: true });
  function ask(answers: Answers | null) {
    // On a phone, the message about this paper would lie on top of the answers.
    if (answers) shared.say('');
    flushSync(() => setGiven(answers));
    toHeading();
  }
  function settle(answers: Answers) {
    const all = { ...given, ...answers };
    const next = stillAsks(waiting, all, now, new Date());
    if (next && next.ask !== question?.ask) return ask(all);
    setGiven(null);
    void intake.settle(waiting, all);
  }

  const isBlurred = question !== null && !given && areHardToRead(papers.map(itemOf));
  return (
    <>
      <Heading ref={heading} tabIndex={-1}>
        {isBlurred ? 'This is hard to read. Another photo may help.' : question ? askText(question, matter) : 'This isn’t in the log yet.'}
      </Heading>
      {children}
      {isBlurred ? (
        <div className="actions">
          {papers.length === 1 && <AnotherPhoto of={papers[0]!.id} main />}
          <button type="button" className={papers.length === 1 ? 'quiet' : 'button'} onClick={() => ask({})}>
            Answer it yourself
          </button>
          <KeepIt {...shared} waiting={waiting} />
        </div>
      ) : (
        <Choices key={question?.ask} {...shared} waiting={waiting} question={question} part={part} onAnswer={settle} onClose={toHeading}>
          {given ? (
            <button type="button" className="quiet" onClick={() => ask(null)}>
              Back
            </button>
          ) : (
            <KeepIt {...shared} waiting={waiting} />
          )}
        </Choices>
      )}
    </>
  );
}

function KeepIt({ waiting, ...shared }: { waiting: Waiting } & OfCar) {
  // A paper can't say which of two receipts on one page is done with.
  const text = waiting.sharesPage ? 'The receipts on this page are kept, and nothing more goes into the log.' : 'It’s kept, and nothing went into the log.';
  return (
    <button type="button" className="quiet" onClick={() => keep(shared, text, ...onlyKept(waiting, shared.now, new Date()))}>
      Just keep it
    </button>
  );
}

interface ChoicesProps extends OfCar {
  waiting: Waiting;
  question: Waiting['question'];
  part: number;
  onAnswer: (answers: Answers) => void;
  onClose: () => void;
  /** The way out. */
  children: ReactNode;
}

function Choices({ waiting, question, part, onAnswer: settle, onClose, children, ...shared }: ChoicesProps) {
  const { now } = shared;
  const { matter, papers } = waiting;
  const [first] = papers;
  const [isOpen, setOpen] = useState(false);
  const form = (kind?: 'work' | 'fuel') => link(at(shared, { page: 'new', ...(kind && { kind }), about: { paper: keyOf(first!), ...(part > 0 && { part: String(part) }) } }));

  function open() {
    shared.say('');
    setOpen(true);
  }
  function close() {
    setOpen(false);
    onClose();
  }
  if (isOpen && question?.ask === 'day') return <DayAnswer {...shared} onDay={(on) => settle({ on })} onCancel={close} />;
  if (isOpen && question?.ask === 'work') return <WorkAnswer {...shared} isBought={matter.is === 'visit' && matter.visit.is === 'parts'} onWork={settle} onCancel={close} />;
  const answers = {
    day: () => (
      <>
        {question?.ask === 'day' &&
          question.choices.slice(0, 4).map((day) => (
            <button key={day} type="button" className="button" onClick={() => settle({ on: day })}>
              {formatOn(day)}
            </button>
          ))}
        {question?.ask === 'day' && question.choices.length === 0 && (
          <button type="button" className="button" onClick={() => settle({ on: now.care.today })}>
            Today
          </button>
        )}
        <button type="button" className="quiet" onClick={open}>
          Another day
        </button>
      </>
    ),
    work: () => (
      <>
        {question?.ask === 'work' &&
          question.choices.slice(0, 4).map((job) => (
            <button key={job} type="button" className="button" onClick={() => settle({ jobs: [job] })}>
              {jobOf(job)?.done}
            </button>
          ))}
        <button type="button" className={question?.ask === 'work' && question.choices.length > 0 ? 'quiet' : 'button'} onClick={open}>
          {question?.ask === 'work' && question.choices.length > 0 ? 'Something else' : 'Choose the work'}
        </button>
      </>
    ),
    done: () => <YesOrNotYet onAnswer={(done) => settle({ done })} />,
    fitted: () => <YesOrNotYet onAnswer={(done) => settle({ done })} />,
    fuel: () => (
      <a className="button" href={form('fuel')}>
        Fill it in
      </a>
    ),
    what: () => (
      <>
        <a className="button" href={form('work')}>
          Work on the car
        </a>
        <a className="button" href={form('fuel')}>
          Fuel
        </a>
        <a className="quiet" href={form()}>
          Something else
        </a>
      </>
    ),
  };
  return (
    <div className="actions">
      {question ? (
        answers[question.ask]()
      ) : (
        <button type="button" className="button" onClick={() => settle({})}>
          Put it into the log
        </button>
      )}
      {children}
    </div>
  );
}

function YesOrNotYet({ onAnswer }: { onAnswer: (done: boolean) => void }) {
  return (
    <>
      <button type="button" className="button" onClick={() => onAnswer(true)}>
        Yes
      </button>
      <button type="button" className="button" onClick={() => onAnswer(false)}>
        Not yet
      </button>
    </>
  );
}

/** Takes the place of the one that is hard to read. `of` is the id of the question or of the paper. */
export function AnotherPhoto({ of, main = false }: { of: string; main?: boolean }) {
  const intake = useIntake();
  return (
    <PickFiles camera={hasCamera()} className={main ? 'button main' : 'quiet'} onFiles={(files) => void intake.add(files, { insteadOf: of })}>
      {hasCamera() ? 'Take another photo' : 'Choose another photo'}
    </PickFiles>
  );
}

/** Stands where the button was that opened it. */
function More({ children }: { children: ReactNode }) {
  const more = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => more.current?.querySelector('input')?.focus({ preventScroll: true }), []);
  return (
    <div className="ask-more" ref={more}>
      {children}
    </div>
  );
}

function DayAnswer({ now, onDay, onCancel }: Pick<OfCar, 'now'> & { onDay: (day: string) => void; onCancel: () => void }) {
  const [day, setDay] = useState('');
  return (
    <More>
      <DayField label="Day" value={day} onChange={setDay} today={now.care.today} />
      <div className="actions">
        <button type="button" className="button main" disabled={isNoDay(day)} onClick={() => onDay(day)}>
          Save
        </button>
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </More>
  );
}

function WorkAnswer({ now, units, isBought, onWork, onCancel }: Pick<OfCar, 'now' | 'units'> & { isBought: boolean; onWork: (answers: { jobs: JobId[]; title?: string; done?: boolean }) => void; onCancel: () => void }) {
  const [jobs, setJobs] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const isEmpty = jobs.length === 0 && title.trim() === '';
  const answer = (done?: boolean) => onWork({ jobs: jobs as JobId[], ...(title.trim() && { title: title.trim() }), ...(done !== undefined && { done }) });
  return (
    <More>
      <JobField label="Find the job" now={now} units={units} jobs={jobs} onJobs={setJobs} title={title} onTitle={setTitle} offers={isBought} />
      <div className="actions">
        <button type="button" className="button main" disabled={isEmpty} onClick={() => answer(isBought ? true : undefined)}>
          {isBought ? 'They’re in the car' : 'Save'}
        </button>
        {isBought && (
          <button type="button" className="button" disabled={isEmpty} onClick={() => answer(false)}>
            Not in the car yet
          </button>
        )}
        <button type="button" className={isBought ? 'quiet' : 'button'} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </More>
  );
}

/** The paper stays with the car, and nobody asks about it any more. */
export function onlyKept(waiting: Waiting, { entries }: CarNow, at: Date): Paper[] {
  const left = withoutOpen(waiting, at, true);
  // Another receipt in the same file still has a question.
  if (left.some(({ open }) => open)) return left;
  const isInLog = (id: string) => entries.some((entry) => papersIn(entry).includes(id));
  return (left.length > 0 ? left : waiting.papers).map((paper) => (isInLog(paper.id) ? paper : changed(paper, { kept: true }, at)));
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
