import { formatMoney } from '../../core/format.ts';
import type { Looks } from '../../core/looks.ts';
import { papersText } from '../../core/logbook.ts';
import { happenedOn, type Paper } from '../../core/records.ts';
import { unbroken } from '../../core/words.ts';
import type { OfCar } from '../actions.ts';
import { pageOfEntry } from '../EntryRow.tsx';
import { Thumb } from '../papers/Thumb.tsx';
import { Arrow, Flag } from '../parts.tsx';
import { link } from '../route.ts';
import { lit, pointAt, together, whileOn } from '../scene.ts';
import type { Mark } from '../stage/Stage.tsx';
import { tell, type Context, type Told } from './telling.ts';
import { dayIn, foldText, isFold, sumOf, type Fold, type Line, type Logged } from './timeline.ts';
import { marksFor } from './work-draft.ts';

type Of = Pick<OfCar, 'now' | 'demo' | 'units'>;

interface Props extends Of {
  lines: readonly Line[];
  /** What stands above them, see `dayIn`. */
  of: string;
  context: Context;
  /** By entry, see `receiptsBy`. */
  receipts: ReadonlyMap<string, readonly Paper[]>;
  /** The line of a receipt that the search has found, by entry. */
  quotes: ReadonlyMap<string, string>;
  /** The folds that are open. */
  open: readonly string[];
  onOpen: (open: string[]) => void;
}

/** What happened, one line for each entry, or for several that say little by themselves. */
export function Lines({ lines, of, context, receipts, quotes, open, onOpen, ...shared }: Props) {
  const entryLine = (entry: Logged) => (
    <EntryLine key={entry.id} {...shared} entry={entry} told={tell(entry, of, context)} receipts={receipts.get(entry.id) ?? []} quote={quotes.get(entry.id)} />
  );
  return (
    <ul className="rows log-lines">
      {lines.map((line) => {
        if (!isFold(line)) return entryLine(line);
        const isOpen = open.includes(line.id);
        return (
          <li key={line.id}>
            <FoldLine fold={line} of={of} context={context} isOpen={isOpen} onOpen={() => onOpen(isOpen ? open.filter((id) => id !== line.id) : [...open, line.id])} />
            {isOpen && <ul className="rows log-lines log-folded">{line.entries.map(entryLine)}</ul>}
          </li>
        );
      })}
    </ul>
  );
}

/** They have more to say than the others, so they stand out. */
const BIG: readonly Logged['kind'][] = ['work', 'noticed', 'asked'];

interface EntryProps extends Of {
  entry: Logged;
  told: Told;
  receipts: readonly Paper[];
  quote: string | undefined;
}

function EntryLine({ entry, told, receipts, quote, ...shared }: EntryProps) {
  const { what, also, facts, more, cost, needsLook, partners } = told;
  // What the search has found stands first, and nothing else beside it.
  const texts = quote ? [] : [...(also ? [also] : []), ...more];
  return (
    <li {...whileOn(marksOf(entry, told, shared.now.looks), (marks) => pointAt(marks ?? []))}>
      <a className={BIG.includes(entry.kind) ? 'log-line log-big' : 'log-line'} href={link(pageOfEntry(entry, shared))}>
        <strong>
          {needsLook && <Flag small />}
          {what}
        </strong>
        {cost && <span className="log-cost">{formatMoney(cost)}</span>}
        <span className="soft">{unbroken(facts)}</span>
        {quote && <span className="log-quote">On the receipt: “{quote}”</span>}
        {texts.map((text) => (
          <span className="log-more" key={text}>
            {text}
          </span>
        ))}
        {receipts[0] && (
          <>
            <Thumb preview={receipts[0].preview} />
            <span className="hidden">With its {papersText(receipts)}</span>
          </>
        )}
      </a>
      {partners.length > 0 && (
        <p className="log-partners">
          {partners.map(({ says, entry: partner }) => (
            <a key={partner.id} className="quiet" href={link(pageOfEntry(partner, shared))}>
              {says}
            </a>
          ))}
        </p>
      )}
    </li>
  );
}

/** More names than this hide the car. */
const MOST_MARKS = 4;

const marksOf = (entry: Logged, { places }: Told, looks: Looks): Mark[] =>
  (entry.kind === 'work' ? together([...marksFor(looks, entry.jobs), ...lit(looks, entry.places ?? [])]) : lit(looks, places)).slice(0, MOST_MARKS);

function FoldLine({ fold, of, context, isOpen, onOpen }: { fold: Fold; of: string; context: Context; isOpen: boolean; onOpen: () => void }) {
  const [newest, oldest] = [fold.entries[0]!, fold.entries.at(-1)!].map(happenedOn);
  const sum = sumOf(fold);
  const days = new Set([oldest!, newest!].map((day) => dayIn(day, of)).filter(Boolean));
  return (
    <button type="button" className="log-line log-fold" aria-expanded={isOpen} onClick={onOpen}>
      <strong>
        {foldText(fold, context.legs, context.units)}
        <Arrow to="right" />
      </strong>
      {sum && <span className="log-cost">{formatMoney(sum)}</span>}
      <span className="soft">{[...days].join(fold.entries.length === 2 ? ' and ' : ' to ') || 'Days not known'}</span>
    </button>
  );
}
