import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatOn } from '../../core/days.ts';
import { noticedAfter } from '../../core/fixes.ts';
import { formatDistance, formatMoney, formatVolume, type Units } from '../../core/format.ts';
import { jobOf } from '../../core/jobs.ts';
import { nameOf, unsureText } from '../../core/logbook.ts';
import { contradicts } from '../../core/mileage.ts';
import { theModel } from '../../core/name.ts';
import type { Waiting } from '../../core/papers/file-paper.ts';
import { maybeFixed } from '../../core/papers/filing.ts';
import type { Matter } from '../../core/papers/matters.ts';
import type { Said, Visit } from '../../core/papers/paper.ts';
import { stackOf } from '../../core/papers/stack.ts';
import { carsIn, changed, happenedOn, only, papersIn, paperPath, type Entry, type Paper, type Piece, type Work } from '../../core/records.ts';
import { listed, unbroken } from '../../core/words.ts';
import { at, keep, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { desktop } from '../desktop.ts';
import { EntryRow, pageOfEntry } from '../EntryRow.tsx';
import { useDraft } from '../fields.tsx';
import { entriesFrom, originalsText, removePapers } from '../log/changes.ts';
import { keyOf, link } from '../route.ts';
import { whileOn } from '../scene.ts';
import { areHardToRead, itemOf } from '../scan/item.ts';
import { OutOfReach } from '../shelf.ts';
import { AnotherPhoto, Asked, Facts, partKey, useWaiting } from './Asks.tsx';
import { kindOf, leftOutTexts, partWords, titleIn } from './in-words.ts';
import { Print } from './Print.tsx';
import { canBeSeen, useAbout } from './ReceiptView.tsx';
import { FIELDS, piecesIn } from './sheets.ts';
import { useIntake } from './use-intake.ts';
import { useMatters } from './use-matters.ts';

const FIRST_ENTRIES = 8;

/** One receipt: what was read on it, what became of that, and the original in front of the car. */
export function PaperPage({ paper, ...shared }: OfCar & { paper: Paper }) {
  const { now } = shared;
  const about = useAbout(shared);
  const papers = useMemo(() => stackOf(paper, now.papers), [paper, now.papers]);
  const { matters, isKnown } = useMatters(papers, about, shared);
  const waiting = useWaiting(papers.find((one) => now.waiting.includes(one)) ?? papers[0]!, shared);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    // The answer took its own button away.
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [now]);

  const [pointed, setPointed] = useState<readonly Piece[] | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  // What a blurred photo seems to say is mostly nonsense.
  const isBlurred = useMemo(() => areHardToRead(papers.map(itemOf)), [papers]);
  const parts = matters.map((matter) => ({ matter, lines: linesOf(matter, shared.units).filter(({ isClear }) => isClear || !isBlurred) }));
  const lines = parts.flatMap((part) => part.lines);

  const entries = now.entries.filter((entry) => papersIn(entry).some((id) => papers.some((one) => one.id === id))).sort((a, b) => Number(a.kind === 'to-do') - Number(b.kind === 'to-do'));
  const name = titleIn(matters, papers[0]!, entries);
  const isFiled = waiting.length === 0 && entries.length > 0;
  const isSeen = canBeSeen({ papers });
  const marked = pointed ?? lines.find((line) => line.key === held)?.from ?? inDoubt(waiting, entries, matters);
  return (
    <>
      <CarView {...shared} receipt={{ papers, first: lines.flatMap(({ from }) => from), marked }} />
      <h1 tabIndex={-1} ref={heading} className={name.length > 22 ? 'paper-long' : undefined}>
        {name}
      </h1>
      <p className="lead">{leadIn(matters, papers)}</p>
      {waiting.map((one, part) => (
        <section key={partKey(one, part)}>
          <Asked {...shared} waiting={one} part={part} level="h2">
            {waiting.length > 1 && <Facts matter={one.matter} units={shared.units} />}
          </Asked>
        </section>
      ))}
      {waiting.length === 0 && <InTheLog {...shared} papers={papers} matters={matters} entries={entries} />}
      {only(entries, 'work').map((work) => (
        <DidItFix key={work.id} {...shared} work={work} />
      ))}
      {parts.map(
        ({ matter, lines }, index) =>
          // The entries of a list stand above already.
          (lines.length > 0 || (matter.is === 'list' ? !isFiled : isKnown && !isBlurred)) && (
            <section key={index}>
              <h2>{parts.length > 1 ? partName(matter, matters) : 'What was read'}</h2>
              {lines.length > 0 ? (
                <>
                  {index === 0 && isSeen && <p className="soft">{isTouched() ? 'Tap a line to see it on the receipt.' : 'Point at a line to find it on the receipt, or click it to see it up close.'}</p>}
                  <ul className="rows read-lines">
                    {lines.map(({ key, label, text, below, from, isClear }) => (
                      <li key={key}>
                        <button type="button" aria-pressed={held === key} onClick={() => setHeld(held === key ? null : key)} {...(from.length > 0 && whileOn(from, setPointed))}>
                          <span className="soft">{label}</span>
                          <span>
                            {text}
                            {[below, !isClear && 'Not clear'].filter(Boolean).map((more) => (
                              <span key={String(more)} className="read-more">
                                {more}
                              </span>
                            ))}
                          </span>
                        </button>
                        {held === key && isSeen && from.length > 0 && <Print papers={papers} about={about} shelf={shared.shelf} from={from} name={`${text}, on the receipt`} />}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>{nothingText(matter, papers)}</p>
              )}
            </section>
          ),
      )}
      <Ways {...shared} papers={papers} />
    </>
  );
}

const isTouched = () => matchMedia('(pointer: coarse)').matches;

/** Where on the paper that stands which its owner is asked about. */
function inDoubt([waiting]: readonly Waiting[], entries: readonly Entry[], matters: readonly Matter[]): readonly Piece[] {
  if (waiting) return waiting.question?.ask === 'day' && waiting.matter.is === 'visit' ? piecesIn(waiting.matter.visit, 'on') : [];
  const [matter, ...others] = matters;
  const unsure = entries.flatMap((entry) => ('auto' in entry && entry.auto?.unsure) || []);
  return matter?.is === 'visit' && others.length === 0 ? FIELDS.filter((field) => field !== 'jobs' && unsure.includes(field)).flatMap((field) => piecesIn(matter.visit, field)) : [];
}

const shopOf = (matter: Matter) => (matter.is === 'visit' ? matter.visit.shop?.value : undefined);
const dayOf = (matter: Matter) => (matter.is === 'visit' && matter.visit.on ? formatOn(matter.visit.on.value) : undefined);

function leadIn(matters: readonly Matter[], [paper]: readonly Paper[]): string {
  const [first, ...others] = matters;
  const shops = [...new Set(matters.flatMap((matter) => shopOf(matter) ?? []))];
  const facts = others.length > 0 ? [shops.length > 0 && `From ${listed(shops)}`] : first?.is === 'list' ? [paper?.name, `${first.listed.length} entries`] : first ? [shopOf(first) && kindOf(first), dayOf(first)] : [];
  return facts.filter(Boolean).join(', ') || (paper?.name ?? '');
}

/** The day too if both are from the same shop. */
function partName(matter: Matter, matters: readonly Matter[]): string {
  const name = shopOf(matter) ?? kindOf(matter);
  return [name, matters.filter((one) => (shopOf(one) ?? kindOf(one)) === name).length > 1 && dayOf(matter)].filter(Boolean).join(', ');
}

function nothingText(matter: Matter, [first]: readonly Paper[]): string {
  if (matter.is === 'list') return `It’s a list with ${matter.listed.length === 1 ? '1 entry' : `${matter.listed.length} entries`}.`;
  if (first && !first.read && first.pages) return 'Nobody has read it yet.';
  return 'Nothing that Glovebox knows what to do with.';
}

interface Line {
  key: string;
  label: string;
  text: string;
  below?: string | undefined;
  from: readonly Piece[];
  isClear: boolean;
}

/** What was understood, each with its place on the paper. */
function linesOf(matter: Matter, units: Units): Line[] {
  if (matter.is === 'list') return [];
  const { visit } = matter;
  const { is, on, odometer, shop, cost, liters, jobs, others, parts, advice, meant = [] } = visit;
  const one = <T,>(label: string, said: Said<T> | undefined, text: (value: T) => string): Omit<Line, 'key'>[] => (said ? [{ label, text: text(said.value), from: said.from, isClear: said.sure }] : []);
  const many = (label: string, all: readonly Omit<Line, 'key' | 'label'>[]) => all.map((line, index) => ({ ...line, label: index === 0 ? label : '' }));
  const lines = [
    ...one('Day', on, formatOn),
    ...one('Mileage', odometer, (km) => formatDistance(km, units)),
    ...one('Shop', shop, String),
    // The total of a gas station can have a coffee in it.
    ...one(is === 'fuel' ? 'Fuel cost' : 'Total', cost, formatMoney),
    ...one('Fuel', liters, (value) => formatVolume(value, units)),
    ...many(WORK[is], [
      ...jobs.map(({ value, from, sure }) => ({ text: jobOf(value)?.[is === 'estimate' ? 'name' : 'done'] ?? value, from, isClear: sure })),
      ...others.map(({ value, from, sure }) => ({ text: value, from, isClear: sure })),
    ]),
    ...many(is === 'estimate' ? 'Offer' : 'For', meant.flatMap((id) => jobOf(id)?.name ?? []).map((text) => ({ text, from: [], isClear: true }))),
    ...many('Parts', parts.map(({ value, from, sure }) => ({ text: partWords(value).what, below: partWords(value).number, from, isClear: sure }))),
    ...many('Advice', advice.map(({ text, from }) => ({ text: `“${text}”`, from, isClear: true }))),
  ];
  return lines.map((line, index) => ({ ...line, key: `${visit.pages[0] ?? 0} ${index}` }));
}

const WORK: Record<Visit['is'], string> = { work: 'Work', parts: 'Work', fuel: 'Work', estimate: 'Offer', other: 'Work' };

function InTheLog({ papers, matters, entries, ...shared }: OfCar & { papers: readonly Paper[]; matters: readonly Matter[]; entries: readonly Entry[] }) {
  const { now } = shared;
  const [{ showsAll }, change] = useDraft(() => ({ showsAll: false }));
  const alike = leftOutOf(entries, matters);
  const missing = useMemo(() => leftOutTexts(matters, now, shared.units), [matters, now, shared.units]);
  if (entries.length === 0) {
    const [first] = matters;
    const kind = first?.is === 'visit' && first.visit.is !== 'other' ? (first.visit.is === 'fuel' ? 'fuel' : 'work') : undefined;
    return (
      <section>
        <h2>Not in the log</h2>
        <p>It’s only kept with {theModel(now.car.name, carsIn(shared.shelf.state().records ?? []).map(({ name }) => name))}.</p>
        <div className="actions">
          <a className="button" href={link(at(shared, { page: 'new', ...(kind && { kind }), about: { paper: keyOf(papers[0]!) } }))}>
            Put it into the log
          </a>
        </div>
      </section>
    );
  }
  return (
    <section>
      <h2>In the log</h2>
      {alike.length > 1 && <UnsureOfAll {...shared} all={alike} />}
      <ul className="rows">
        {(showsAll ? entries : entries.slice(0, FIRST_ENTRIES)).map((entry) => (
          <li key={entry.id}>
            <EntryRow {...shared} entry={entry}>
              {entry.kind === 'to-do' && (entry.done ? 'Reminder, done' : 'Reminder')}
            </EntryRow>
            {unsureText(entry) && !(alike.length > 1 && alike.some(({ of }) => of === entry)) && <Unsure {...shared} entry={entry} matters={matters} />}
          </li>
        ))}
      </ul>
      {!showsAll && entries.length > FIRST_ENTRIES && (
        <div className="actions">
          <button type="button" className="quiet" onClick={() => change({ showsAll: true })}>
            Show all {entries.length}
          </button>
        </div>
      )}
      {missing.map((text) => (
        <p key={text} className="soft">
          {unbroken(text)}
        </p>
      ))}
    </section>
  );
}

/** What the paper seems to say about an entry. */
function readFor(entry: Entry, matters: readonly Matter[]): Pick<Work, 'odometer' | 'cost'> & { isClear?: boolean } {
  for (const matter of matters) {
    if (matter.is === 'list') {
      const line = matter.listed.find(({ kind, filled }) => kind === entry.kind && 'on' in filled && filled.on === happenedOn(entry));
      if (line) return { ...(line.filled as Partial<Work>), isClear: !line.unsure?.includes('odometer') };
    } else if (matters.length === 1 || matter.visit.on?.value === happenedOn(entry)) {
      const { odometer, cost } = matter.visit;
      return { odometer: odometer?.value, cost: cost?.value, isClear: odometer?.sure === true };
    }
  }
  return {};
}

interface LeftOut {
  of: Entry;
  /** What the list says. */
  odometer: number;
}

/** The lines of a list whose mileage alone is in doubt. Nobody wants to be asked about each of them. */
const leftOutOf = (entries: readonly Entry[], matters: readonly Matter[]): LeftOut[] =>
  matters.some(({ is }) => is === 'list')
    ? entries.flatMap((of) => {
        const { odometer } = readFor(of, matters);
        return 'auto' in of && of.auto?.unsure?.join() === 'odometer' && !(of as Work).odometer && odometer !== undefined ? { of, odometer } : [];
      })
    : [];

function UnsureOfAll({ all, ...shared }: OfCar & { all: readonly LeftOut[] }) {
  const { mileage } = shared.now.care;
  const isAgainst = all.every(({ of, odometer }) => contradicts(mileage, { on: happenedOn(of), km: odometer }));
  const settle = (text: string, isUsed: boolean) =>
    keep(shared, text, ...all.map(({ of: { auto: _, ...known }, odometer }: { of: Entry & Pick<Work, 'auto'>; odometer: number }) => changed({ ...known, ...(isUsed && { odometer }), by: 'owner' } as Entry, {})));
  return (
    <div className="unsure">
      <p>
        The mileage of {all.length} entries is left out, because it {isAgainst ? 'doesn’t fit the others' : 'isn’t certain'}.
      </p>
      <div className="actions">
        <button type="button" className="button" onClick={() => settle(`Saved with the mileage of ${all.length} entries.`, true)}>
          Use it anyway
        </button>
        <button type="button" className="button" onClick={() => settle('Left out.', false)}>
          Leave it out
        </button>
      </div>
    </div>
  );
}

/** Says what isn't certain, and what was left out because of that. */
function Unsure({ entry, matters, ...shared }: OfCar & { entry: Entry; matters: readonly Matter[] }) {
  const { now, units } = shared;
  const { auto, ...known } = entry as Work;
  const unsure = (auto?.unsure ?? []).filter((field) => field !== 'full');
  const leftOut = (['odometer', 'cost'] as const).filter((field) => unsure.includes(field) && known[field] === undefined);
  const read = readFor(entry, matters);
  const against = read.odometer === undefined ? null : contradicts(now.care.mileage, { on: happenedOn(entry), km: read.odometer });
  // What is blurred and doesn't fit either is nothing to choose.
  const odometer = leftOut.includes('odometer') && (read.isClear || !against) ? read.odometer : undefined;
  const cost = leftOut.includes('cost') ? read.cost : undefined;
  const found = [odometer !== undefined && formatDistance(odometer, units), cost && formatMoney(cost)].filter((one) => typeof one === 'string');
  const missing = [
    odometer !== undefined && `The mileage is left out: ${against ? `${formatDistance(odometer, units)} doesn’t fit ${formatDistance(against.km, units)} on ${formatOn(against.on)}` : `${formatDistance(odometer, units)} wasn’t clear`}.`,
    cost && `The cost is left out: ${formatMoney(cost)} wasn’t clear.`,
  ].filter((one) => typeof one === 'string');
  // The rest of what wasn't clear stands in the entry as it was read.
  const rest = unsureText({ ...known, auto: { unsure: unsure.filter((field) => !(field === 'odometer' && odometer !== undefined) && !(field === 'cost' && cost)) } } as Entry);
  const isOnlyMissing = found.length === 0 && unsure.every((field) => leftOut.some((one) => one === field));
  const form = link(pageOfEntry(entry, shared));
  const settle = (text: string, filled: Partial<Work> = {}) => keep(shared, text, changed({ ...known, ...filled, by: 'owner' }, {}));
  return (
    <div className="unsure">
      {[...missing, rest].filter(Boolean).map((text) => (
        <p key={text}>{unbroken(text)}</p>
      ))}
      <div className="actions">
        {found.length > 0 ? (
          <button type="button" className="button" onClick={() => settle(`Saved with ${listed(found)}.`, { ...(odometer !== undefined && { odometer }), ...(cost && { cost }) })}>
            Use {found.length === 1 ? 'it' : 'both'}
          </button>
        ) : isOnlyMissing ? (
          <a className="button" href={form}>
            Add {listed(leftOut.map((field) => (field === 'cost' ? 'the cost' : 'the mileage')))}
          </a>
        ) : (
          <button type="button" className="button" onClick={() => settle('Good. The entry stays as it is.')}>
            It’s right
          </button>
        )}
        {(found.length > 0 || isOnlyMissing) && (
          <button type="button" className="button" onClick={() => settle('Left out.')}>
            Leave {leftOut.length === 1 ? 'it' : 'them'} out
          </button>
        )}
        {!isOnlyMissing && (
          <a className="button" href={form}>
            Change it
          </a>
        )}
      </div>
    </div>
  );
}

/** Only the owner knows whether the noise is gone. */
function DidItFix({ work, ...shared }: OfCar & { work: Work }) {
  const { now } = shared;
  return maybeFixed(work, now).map((noticed) => {
    const after = changed(work, { fixes: [...(work.fixes ?? []), noticed.id] });
    return (
      <section key={noticed.id}>
        <h2>Did this fix “{nameOf(noticed)}”?</h2>
        <div className="actions">
          <button type="button" className="button" onClick={() => keep(shared, `“${nameOf(noticed)}” is fixed.`, after, ...noticedAfter(now.entries, work, after))}>
            Yes, it’s fixed
          </button>
        </div>
      </section>
    );
  });
}

/** A photo that was drawn anew is a JPEG, whatever it was before. */
const fileName = ({ name, ...paper }: Paper): string =>
  !name ? paperPath(paper)[1] : paper.type === 'image/jpeg' && !/\.jpe?g$/i.test(name) ? `${name.replace(/\.\w{2,5}$/, '')}.jpg` : name;

/** What can be done with the paper itself. */
function Ways({ papers, ...shared }: OfCar & { papers: readonly Paper[] }) {
  const { now, demo, shelf, say } = shared;
  const intake = useIntake();
  const [showsCars, setShowsCars] = useState(false);
  const [first] = papers;
  const cars = carsIn(shelf.state().records ?? []);
  const others = cars.filter(({ id }) => id !== now.car.id);
  const toCar = others.map((car) => (
    <button key={car.id} type="button" className="quiet" onClick={() => void intake.move(first!, car.id)}>
      It’s for {theModel(car.name, cars.map(({ name }) => name))}
    </button>
  ));
  async function save(paper: Paper) {
    const file = await shelf.file(paper).catch((error: unknown) => {
      if (error instanceof OutOfReach) return error;
      console.error(error);
      return null;
    });
    if (!file) return say('The file isn’t on this device.');
    if (file instanceof OutOfReach) return say('Glovebox can’t get at your folder right now. Connect it again, then save the file.');
    const address = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: address, download: fileName(paper) }).click();
    setTimeout(() => URL.revokeObjectURL(address), 60_000);
  }
  const open = (paper: Paper) =>
    desktop?.papers.open(paper).catch((error: unknown) => {
      console.error(error);
      say('It didn’t open. The file may be gone, or no program on this computer opens such files.');
    });
  const isInApp = desktop !== null && !demo;
  const made = entriesFrom(papers, now.entries);
  return (
    <section>
      <h2>{papers.length === 1 ? 'The original' : `The ${papers.length} originals`}</h2>
      <ul className="rows">
        {papers.map((paper) => (
          <li key={paper.id}>
            <button type="button" className="link-row" onClick={() => void (isInApp ? open(paper) : save(paper))}>
              <strong>{paper.name ?? paperPath(paper)[1]}</strong>
              <span className="soft as-link">{isInApp ? 'Open it' : 'Save it'}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="actions stacked quiet-ones">
        {papers.length === 1 && first?.type.startsWith('image/') && <AnotherPhoto of={first.id} />}
        {papers.length > 1 && (
          <button type="button" className="quiet" onClick={() => void intake.takeApart(first!)}>
            Separate the photos
          </button>
        )}
        {others.length === 1 || showsCars
          ? toCar
          : others.length > 1 && (
              <button type="button" className="quiet" onClick={() => setShowsCars(true)}>
                It’s for another car
              </button>
            )}
      </div>
      <div className="actions stacked quiet-ones">
        <button type="button" className="quiet" onClick={() => removePapers(shared, papers)}>
          Delete the {originalsText(papers)}
        </button>
        {made.length > 0 && (
          <button type="button" className="quiet" onClick={() => removePapers(shared, papers, made)}>
            Delete {originalsText(papers)} and {made.length === 1 ? 'entry' : `${made.length} entries`}
          </button>
        )}
      </div>
    </section>
  );
}
