import { useLayoutEffect, useMemo, useRef } from 'react';
import { formatOn } from '../../core/days.ts';
import { formatMoney } from '../../core/format.ts';
import { doneIn, entryText, unsureText } from '../../core/logbook.ts';
import { theModel } from '../../core/name.ts';
import { asksOn, type CarNow } from '../../core/now.ts';
import { isSpreadsheet } from '../../core/papers/file-type.ts';
import { mattersIn } from '../../core/papers/matters.ts';
import { readIn } from '../../core/papers/stack.ts';
import { cameIn, happenedOn, papersIn, type Entry, type Paper } from '../../core/records.ts';
import { unbroken } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import { desktop } from '../desktop.ts';
import { useDraft } from '../fields.tsx';
import { keyOf, link } from '../route.ts';
import { useScene } from '../scene.ts';
import { AddPapers, hasCamera } from './AddPapers.tsx';
import { StuckAsk, WaitingAsk } from './Asks.tsx';
import { factsOf, kindOf, titleIn, whatOf } from './in-words.ts';
import './papers.css';
import { useAbout } from './ReceiptView.tsx';
import { Thumb } from './Thumb.tsx';
import { useIntake, useIntakeState } from './use-intake.ts';

type Shared = Omit<OfCar, 'now'>;

interface OfOne {
  now: CarNow;
  paper: Paper;
}

const FIRST_ASKS = 3;
const FIRST_FILED = 12;

/** Everything on paper: how to get it in, what needs its owner, and what became of it. */
export function Papers({ cars, ...shared }: Shared & { cars: CarNow[] }) {
  useScene({});
  const { demo } = shared;
  const { stuck } = useIntakeState();
  const names = cars.map(({ car }) => car.name);
  const waiting = cars.flatMap((now) => now.waiting.map((paper): OfOne => ({ now, paper }))).sort(newestFirst);
  const filed = useMemo(() => cars.flatMap(filedOf).sort(newestFirst), [cars]);
  // Whoever comes back from a receipt finds the list as it was.
  const [{ showsAsks, showsFiled }, change] = useDraft(() => ({ showsAsks: false, showsFiled: false }));

  const asks = [
    ...stuck.toSorted((a, b) => b.at - a.at).map((one) => <StuckAsk key={one.id} stuck={one} cars={cars} units={shared.units} demo={demo} />),
    ...waiting.map(({ now, paper }) => <WaitingAsk key={paper.id} {...shared} now={now} paper={paper} names={names} />),
  ];
  const count = stuck.length + asksOn(waiting.map(({ paper }) => paper));
  const isAsking = asks.length > 0;
  const isEmpty = !isAsking && filed.length === 0;

  const whole = useRef<HTMLElement>(null);
  const open = asks.map(({ key }) => key).join(' ');
  const before = useRef(open);
  useLayoutEffect(() => {
    // The answer took its own button away, and maybe the whole list.
    if (open !== before.current && document.activeElement === document.body) whole.current?.querySelector<HTMLElement>('h2[tabindex], h1:not(:has(~ section > h2[tabindex]))')?.focus({ preventScroll: true });
    before.current = open;
  }, [open]);
  return (
    <section className="page papers" ref={whole}>
      <h1 tabIndex={-1}>Receipts</h1>
      {isAsking && (
        <section>
          <h2 tabIndex={-1}>{count === 1 ? '1 receipt needs you' : `${count} receipts need you`}</h2>
          <ul className="rows asks">{showsAsks ? asks : asks.slice(0, FIRST_ASKS)}</ul>
          {!showsAsks && asks.length > FIRST_ASKS && (
            <div className="actions">
              <button type="button" className="quiet" onClick={() => change({ showsAsks: true })}>
                Show all {count}
              </button>
            </div>
          )}
        </section>
      )}
      {isEmpty && (
        <p className="lead">
          {hasCamera() ? 'Take a photo of a receipt.' : 'Drop a receipt anywhere in this window, or paste it.'} Glovebox reads it, finds the right car and fills in the log.
        </p>
      )}
      <AddPapers demo={demo} isAside={isAsking} />
      {filed.length > 0 && (
        <section>
          <h2 tabIndex={-1}>Filed</h2>
          <ul className="rows">
            {(showsFiled ? filed : filed.slice(0, FIRST_FILED)).map(({ now, paper }) => (
              <li key={paper.id}>
                <Filed {...shared} now={now} paper={paper} names={names} />
              </li>
            ))}
          </ul>
          {!showsFiled && filed.length > FIRST_FILED && (
            <div className="actions">
              <button type="button" className="quiet" onClick={() => change({ showsFiled: true })}>
                Show all {filed.length}
              </button>
            </div>
          )}
        </section>
      )}
      {isEmpty && demo && <Pretend />}
      {isEmpty && <WhatItReads demo={demo} />}
      {!demo && desktop && (
        <section>
          <h2>Straight from a scanner</h2>
          <p>Let your scanner save into the folder “Inbox”. Whatever lands there is filed while Glovebox is open.</p>
          <div className="actions">
            <button type="button" className="quiet" onClick={() => void desktop?.inbox.show()}>
              Open the Inbox
            </button>
          </div>
        </section>
      )}
    </section>
  );
}

const newestFirst = (a: OfOne, b: OfOne) => cameIn(b.paper) - cameIn(a.paper) || b.paper.id.localeCompare(a.paper.id);

/** Further pages of an invoice stand with its first one. */
function filedOf(now: CarNow): OfOne[] {
  const waits = new Set(now.waiting.map(({ id }) => id));
  const here = new Set(now.papers.map(({ id }) => id));
  const isFirst = ({ id, with: first }: Paper) => !waits.has(id) && !(first && here.has(first));
  return now.papers.filter(isFirst).map((paper) => ({ now, paper }));
}

function Filed({ paper, names: all, ...shared }: { paper: Paper; /** Those of all cars. */ names: readonly string[] } & Shared & { now: CarNow }) {
  const { now, units } = shared;
  const made = now.entries.filter((entry) => papersIn(entry).includes(paper.id));
  // The reminders from it stand with its work.
  const entries = made.filter(({ kind }) => kind !== 'to-do');
  const whose = all.length > 1 && theModel(now.car.name, all).replace(/^the /, '');
  const [entry] = entries;
  const names = entry?.kind === 'work' ? doneIn(entry) : [];
  return (
    <a className="paper-row" href={link(at(shared, { open: { is: 'paper', id: keyOf(paper) } }))}>
      <Thumb preview={paper.preview} />
      {!entry ? (
        <OnlyKept {...shared} paper={paper} whose={whose} />
      ) : entries.length > 1 ? (
        <Several {...shared} paper={paper} entries={entries} count={made.length} whose={whose} />
      ) : (
        <>
          <strong>
            {names.length > 2 ? names[0] : unbroken(entryText(entry, units, now.care.model))}
            {names.length > 2 && <span className="and-more"> and {names.length - 1} more</span>}
          </strong>
          <Cost entry={entry} />
          <span className="soft">{[dayOf(entry), 'shop' in entry && entry.shop, whose].filter(Boolean).join(', ')}</span>
          {unsureText(entry) && <span className="paper-unsure">{unsureText(entry)}</span>}
        </>
      )}
    </a>
  );
}

const dayOf = (entry: Entry) => {
  const day = happenedOn(entry);
  return day && formatOn(day);
};

const Cost = ({ entry }: { entry: Entry }) => 'cost' in entry && entry.cost && <span className="log-cost">{formatMoney(entry.cost)}</span>;

interface OfPaper extends Pick<OfCar, 'now' | 'units' | 'shelf'> {
  paper: Paper;
  whose: string | false;
}

/** A service history, or some receipts in one file. */
function Several({ paper, entries, count, whose, ...shared }: OfPaper & { entries: readonly Entry[]; /** With its reminders. */ count: number }) {
  const about = useAbout(shared);
  const { now } = shared;
  const matters = useMemo(() => mattersIn([readIn(paper)], about, [now]), [paper, about, now]);
  const days = entries.map((entry) => happenedOn(entry)).filter(Boolean).sort();
  const time = days.length > 0 && [...new Set([days[0]!, days.at(-1)!])].map(formatOn).join(' to ');
  return (
    <>
      <strong>
        {titleIn(matters, paper, entries)}
        {matters.length === 1 && `, ${count} entries`}
      </strong>
      <span className="soft">{[time, whose].filter(Boolean).join(', ') || paper.name}</span>
    </>
  );
}

function OnlyKept({ paper, whose, ...shared }: OfPaper) {
  const about = useAbout(shared);
  const { now, units } = shared;
  const matter = useMemo(() => mattersIn([readIn(paper)], about, [now])[0], [paper, about, now]);
  return (
    <>
      <strong>{isSpreadsheet(paper.type) ? 'Spreadsheet' : matter ? kindOf(matter) : 'Paper'}, only kept</strong>
      <span className="soft">{[matter && factsOf(matter), matter?.is === 'visit' && unbroken(whatOf(matter.visit, units)), whose].filter(Boolean).join(', ') || paper.name}</span>
    </>
  );
}

/** Shows on the pretend cars how it goes, with a receipt nobody has to look for. */
function Pretend() {
  const intake = useIntake();
  async function add() {
    const picture = await fetch('scan/pretend/receipt.webp').then((answer) => answer.blob());
    await intake.add([new File([picture], 'Corner Garage.webp', { type: 'image/webp' })]);
  }
  return (
    <section>
      <h2>Try it out</h2>
      <p>This is a photo of a pretend receipt, slightly crooked, as people take them.</p>
      <button type="button" className="pretend-receipt" onClick={() => void add()}>
        <img src="scan/pretend/receipt.webp" alt="A pretend receipt from the Corner Garage" draggable={false} />
        <span className="button">Read this one</span>
      </button>
    </section>
  );
}

function WhatItReads({ demo }: { demo: boolean }) {
  return (
    <dl className="facts">
      <div>
        <dt>What you can add</dt>
        <dd>Photos and PDFs of receipts and invoices, also several at once. A service history, your own spreadsheet or the export of another app works too.</dd>
      </div>
      <div>
        <dt>What goes into the log</dt>
        <dd>The day, the mileage, the shop, the work and the cost. If something isn’t clear, Glovebox asks.</dd>
      </div>
      <div>
        <dt>Where it stays</dt>
        <dd>
          {demo ? 'With the pretend cars, until you close this page.' : desktop ? 'On this computer. It’s read here too, and the original stays with the entry.' : 'On this device. It’s read here too, and the original stays with the entry.'}
        </dd>
      </div>
    </dl>
  );
}
