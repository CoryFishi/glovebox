import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { waitingOn, withoutOpen, type Waiting } from '../../core/papers/file-paper.ts';
import { mattersIn, type Matter } from '../../core/papers/matters.ts';
import type { About, Visit } from '../../core/papers/paper.ts';
import { readIn, stackOf } from '../../core/papers/stack.ts';
import { happenedOn, papersIn, type Entry, type Paper, type Piece } from '../../core/records.ts';
import { at, type OfCar } from '../actions.ts';
import { mayFocus } from '../fields.tsx';
import { kindOf } from '../papers/in-words.ts';
import { useAbout } from '../papers/ReceiptView.tsx';
import { FIELDS, piecesIn, type Field } from '../papers/sheets.ts';
import { keyOf, link, type Known } from '../route.ts';

/** What the forms know from a receipt: a new entry is filled in from it, and an old one is checked against it. */

export interface FromPaper {
  /** What lies in front of the car, see `OnPaper`. */
  papers: readonly Paper[];
  first: readonly Piece[];
  marked: readonly Piece[];
  isNear: boolean;
  /** What was read about this entry. */
  visit: Visit | null;
  /** 'a receipt' and 'an estimate', each with its first page. */
  sources: readonly { name: string; paper: Paper }[];
  /** For a new entry, so that it keeps its receipt. */
  names: { papers: string[] };
  /** The papers without the question that a new entry answers. */
  settled: () => Paper[];
  /** Shows only what this field was read from, and that up close. */
  show: (field: Field | null) => void;
  /** The first one that wasn't clear. */
  unsure: Field | undefined;
}

interface Found extends Pick<FromPaper, 'papers' | 'visit' | 'sources'> {
  matters: readonly Matter[];
  waiting: Waiting | undefined;
}

interface Asked extends OfCar {
  entry?: Entry | undefined;
  about?: Known;
}

export function useFromPaper({ entry, about = {}, ...shared }: Asked): FromPaper | null {
  const { now } = shared;
  const rules = useAbout(shared);
  // As it was when the form was opened. Which question comes first changes with every answer.
  const [found] = useState(() => (entry ? behind(entry, now, rules) : wanted(about, now, rules)));
  const [field, show] = useState<Field | null>(null);
  if (!found) return null;
  const { papers, visit, sources, matters, waiting } = found;
  const unsure = (entry && 'auto' in entry && entry.auto?.unsure) || [];
  const own = field && visit ? piecesIn(visit, field) : [];
  return {
    papers,
    visit,
    sources,
    first: matters.flatMap((matter) => (matter.is === 'visit' ? FIELDS.flatMap((one) => piecesIn(matter.visit, one)) : [])),
    marked: own,
    isNear: own.length > 0,
    // The jobs stand at the top anyway.
    unsure: FIELDS.find((one) => one !== 'jobs' && unsure.includes(one)),
    names: { papers: papers.map(({ id }) => id) },
    settled: () => (waiting ? withoutOpen(waiting, new Date()) : []),
    show,
  };
}

/** The one that a link to a new entry names. */
function wanted({ paper: key, part = '0' }: Known, now: OfCar['now'], rules: About): Found | null {
  const paper = key && now.papers.find((one) => keyOf(one) === key);
  if (!paper) return null;
  const papers = stackOf(paper, now.papers);
  const open = papers.find((one) => now.waiting.includes(one));
  const waiting = open && waitingOn(open, now, rules, new Date())[Number(part)];
  const matters = waiting ? [waiting.matter] : mattersIn(papers.map(readIn), rules, [now]);
  return { papers, matters, waiting, sources: [], visit: visitsIn(matters)[0] ?? null };
}

/** Everything an entry has: its invoice, and maybe the estimate and the parts receipt too. */
function behind(entry: Entry, now: OfCar['now'], rules: About): Found | null {
  const own = papersIn(entry).flatMap((id) => now.papers.find((paper) => paper.id === id) ?? []);
  if (own.length === 0) return null;
  const stacks = own.map((paper) => stackOf(paper, now.papers)).filter(([first], index, all) => all.findIndex(([other]) => other === first) === index);
  const papers = stacks.flat();
  const matters = mattersIn(papers.map(readIn), rules, [now]);
  const visits = visitsIn(matters);
  const visit = visits.find(({ on }) => on?.value === happenedOn(entry)) ?? visits[0] ?? null;
  const sources = stacks.flatMap((stack) => {
    const [matter] = stacks.length === 1 && visit ? [{ is: 'visit', visit } as const] : mattersIn(stack.map(readIn), rules, [now]);
    const name = matter ? kindOf(matter).toLowerCase() : 'paper';
    return stack[0] ? { paper: stack[0], name: `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}` } : [];
  });
  // Another receipt in the same file has nothing to do with it.
  return { papers, visit, sources, waiting: undefined, matters: papers.length === 1 ? matters.filter((matter) => matter.is === 'visit' && matter.visit === visit) : matters };
}

const visitsIn = (matters: readonly Matter[]): Visit[] => matters.flatMap((matter) => (matter.is === 'visit' ? matter.visit : []));

/** As long as somebody is in this field, the receipt shows where that stands. */
export function ReadHere({ from, field, children }: { from: FromPaper | null; field: Field; children: ReactNode }) {
  const here = useRef<HTMLDivElement>(null);
  const [isWanted] = useState(from?.unsure === field);
  useLayoutEffect(() => {
    const wanted = isWanted ? here.current?.querySelector<HTMLElement>('input, textarea') : null;
    if (!wanted) return;
    // That's what somebody opens the entry for.
    if (mayFocus()) return wanted.focus();
    const next = requestAnimationFrame(() => wanted.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(next);
  }, [isWanted]);
  if (!from) return children;
  return (
    <div className="read-here" ref={here} onFocus={() => from.show(field)} onBlur={() => from.show(null)}>
      {children}
    </div>
  );
}

/** What stands below the title of a form with a receipt beside it. */
export function FromText({ from: { visit, sources }, ...shared }: Pick<OfCar, 'now' | 'demo'> & { from: FromPaper }) {
  if (sources.length === 0) {
    if (!visit || FIELDS.every((field) => piecesIn(visit, field).length === 0)) return 'Type what the receipt says.';
    return visit.is === 'estimate' ? 'Filled in from the estimate. Add the day, the mileage and the cost.' : 'Filled in from the receipt. Check it, then save.';
  }
  return (
    <>
      From{' '}
      {sources.map(({ name, paper }, index) => (
        <Fragment key={paper.id}>
          {index > 0 && (index === sources.length - 1 ? ' and ' : ', ')}
          <a href={link(at(shared, { open: { is: 'paper', id: keyOf(paper) } }))}>{name}</a>
        </Fragment>
      ))}
    </>
  );
}
