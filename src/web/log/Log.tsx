import { useId, useMemo, useState } from 'react';
import { wordsOn } from '../../core/papers/pieces.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { useDraft } from '../fields.tsx';
import { link } from '../route.ts';
import { Lines } from './Lines.tsx';
import './log.css';
import { lineWith, receiptsBy } from './receipts.ts';
import { matcherOf } from './search.ts';
import { Sums } from './Sums.tsx';
import { contextOf, KINDS, wordsAbout } from './telling.ts';
import { groupName, groupsOf, type Logged, type LoggedKind } from './timeline.ts';

/** With fewer entries, nobody has to search. */
const MANY = 15;

interface View {
  text: string;
  kind: LoggedKind | '';
  /** Whether the search shows. */
  isFinding: boolean;
  /** What was unfolded, see `Fold`. */
  open: string[];
  years: boolean;
}

/** Everything that happened to the car, newest first. */
export function Log(props: OfCar) {
  const { now, units } = props;
  const entries = useMemo(() => now.entries.filter((entry): entry is Logged => entry.kind !== 'plan'), [now.entries]);
  const context = useMemo(() => contextOf(now, units), [now, units]);
  // Whoever comes back from an entry finds everything as it was.
  const [view, change] = useDraft((): View => ({ text: '', kind: '', isFinding: false, open: [], years: false }));
  const { text, kind, isFinding, open, years } = view;
  /** Whether the search was opened or closed here, and not found open by somebody who came back. */
  const [isSwitched, setSwitched] = useState(false);
  const showSearch = (isShown: boolean) => {
    setSwitched(true);
    change({ isFinding: isShown, text: '', kind: '' });
  };

  const isNarrow = isFinding && (text.trim() !== '' || kind !== '');
  const receipts = useMemo(() => receiptsBy(now), [now]);
  const { shown, quotes } = useMemo(() => {
    const quotes = new Map<string, string>();
    if (!isNarrow) return { shown: entries, quotes };
    const fits = matcherOf(text);
    const shown = entries.filter((entry) => {
      if (kind !== '' && entry.kind !== kind) return false;
      const about = wordsAbout(entry, context);
      if (fits(about)) return true;
      const own = receipts.get(entry.id) ?? [];
      if (own.length === 0 || !fits([about, ...own.map(wordsOn)].join(' '))) return false;
      const line = lineWith(text.trim().split(/\s+/).filter((word) => !matcherOf(word)(about)), own);
      if (line) quotes.set(entry.id, line);
      return true;
    });
    return { shown, quotes };
  }, [entries, context, receipts, isNarrow, text, kind]);
  const groups = groupsOf(shown, !isNarrow);

  if (entries.length === 0) {
    return (
      <>
        <CarView {...props} />
        <Empty {...props} />
      </>
    );
  }
  return (
    <>
      <CarView {...props} />
      {!isNarrow && <Sums {...props} isOpen={years} onOpen={(next) => change({ years: next })} />}
      <div className="log-timeline" tabIndex={-1} role="group" aria-label="Log">
        {isFinding && <Find view={view} onView={change} onClose={() => showSearch(false)} entries={entries} found={shown.length} isNarrow={isNarrow} autoFocus={isSwitched} />}
        {groups.map(({ of, lines }, index) => (
          <section key={of}>
            <div className={of ? 'log-heading' : 'log-heading hidden'}>
              <h2>{of ? groupName(of) : isNarrow ? 'Found' : 'Everything so far'}</h2>
              {index === 0 && !isFinding && entries.length > MANY && (
                <button type="button" className="quiet" autoFocus={isSwitched} onClick={() => showSearch(true)}>
                  Find an entry
                </button>
              )}
            </div>
            <Lines {...props} lines={lines} of={of} context={context} receipts={receipts} quotes={quotes} open={open} onOpen={(next) => change({ open: next })} />
          </section>
        ))}
      </div>
    </>
  );
}

interface FindProps {
  view: View;
  onView: (changes: Partial<View>) => void;
  onClose: () => void;
  entries: readonly Logged[];
  found: number;
  isNarrow: boolean;
  autoFocus: boolean;
}

function Find({ view: { text, kind }, onView, onClose, entries, found, isNarrow, autoFocus }: FindProps) {
  const id = useId();
  const kinds = KINDS.filter(([one]) => entries.some((entry) => entry.kind === one));
  return (
    <div className="log-find" role="search" onKeyDown={({ key }) => key === 'Escape' && onClose()}>
      <label className="hidden" htmlFor={id}>
        Search the log
      </label>
      <input id={id} type="search" autoComplete="off" placeholder="Search the log" value={text} autoFocus={autoFocus} onChange={({ target }) => onView({ text: target.value })} />
      <select aria-label="Which entries" value={kind} onChange={({ target }) => onView({ kind: target.value as View['kind'] })}>
        <option value="">Everything</option>
        {kinds.map(([one, name]) => (
          <option key={one} value={one}>
            {name}
          </option>
        ))}
      </select>
      <p className="soft">
        <span aria-live="polite">{!isNarrow ? `${entries.length} entries` : found > 0 ? `${found} of ${entries.length} entries` : 'Nothing in the log fits.'}</span>{' '}
        <button type="button" className="quiet" onClick={onClose}>
          {isNarrow ? 'Show everything' : 'Close the search'}
        </button>
      </p>
    </div>
  );
}

function Empty(props: OfCar) {
  return (
    <section className="log-empty">
      <h2 className="hidden">Log</h2>
      <p className="lead">The log remembers what was done to the car, when, and what it cost. From that, the care plan knows what is due next.</p>
      <p>Old receipts and service histories fill it by themselves. A photo or a PDF is enough.</p>
      <div className="actions">
        <a className="button main" href={link({ demo: props.demo, page: 'papers' })}>
          Add receipts
        </a>
        <a className="button" href={link(at(props, { page: 'setup' }))}>
          Set up the care plan
        </a>
      </div>
    </section>
  );
}
