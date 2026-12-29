import { useEffect, useMemo, useState } from 'react';
import { readName } from '../../core/name.ts';
import { aboutFor } from '../../core/papers/matters.ts';
import type { About } from '../../core/papers/paper.ts';
import type { Paper, Piece } from '../../core/records.ts';
import type { OfCar } from '../actions.ts';
import { OnBench } from '../Bay.tsx';
import { Arrow } from '../parts.tsx';
import { Sheet } from './Sheet.tsx';
import { hasPicture, pageWith, sheetsOf } from './sheets.ts';

/** How to understand papers here and today. */
export const useAbout = ({ now, units, shelf }: Pick<OfCar, 'now' | 'units' | 'shelf'>): About =>
  // Whenever the log changes, `now` is another one.
  useMemo(() => aboutFor(shelf.state().records ?? [], units, now.care.today, navigator.language), [now, units, shelf]);

export interface OnPaper {
  /** All that belong together, in the order of `stackOf`. */
  papers: readonly Paper[];
  /** What the page beside it is about. The first page that has any of it is the one to begin with. */
  first?: readonly Piece[];
  /** What stands out on them, with pages counted through all of them. */
  marked?: readonly Piece[];
  /** Brings what stands out so close that it can be read. */
  isNear?: boolean;
}

export const canBeSeen = ({ papers }: OnPaper): boolean => papers.some(hasPicture);

/** The original in front of the car. Gives back what stands beside the switch between the views. */
export function ReceiptView({ papers, first = [], marked = [], isNear = false, ...shared }: OnPaper & Pick<OfCar, 'now' | 'units' | 'shelf'>) {
  const about = useAbout(shared);
  const pages = useMemo(() => sheetsOf(papers, about), [papers, about]);
  const begin = Math.max(0, pageWith(pages, first));
  const [chosen, setChosen] = useState(begin);
  useEffect(() => setChosen(begin), [begin]);
  const wanted = pageWith(pages, marked);
  useEffect(() => {
    if (wanted >= 0) setChosen(wanted);
  }, [wanted]);

  const at = Math.min(chosen, pages.length - 1);
  const page = pages[at];
  if (!page) return null;
  const where = `${at + 1} of ${pages.length}`;
  const name = `Receipt for the ${readName(shared.now.car.name).model}${pages.length > 1 ? `, page ${where}` : ''}`;
  return (
    <>
      <OnBench>
        <Sheet {...page} shelf={shared.shelf} marked={marked.filter((piece) => piece.page === page.number)} isNear={isNear} name={name} />
      </OnBench>
      {pages.length === 1 ? (
        <p className="soft">{matchMedia('(pointer: coarse)').matches ? 'Tap it to read it.' : 'Click it to read it.'}</p>
      ) : (
        <div className="leaf">
          <p className="soft" aria-live="polite">
            <span className="hidden">Page </span>
            {where}
            {page.isOlder && <span className="leaf-note"> An earlier photo</span>}
          </p>
          <div className="stepper">
            <button type="button" aria-label="Previous page" aria-disabled={at === 0} onClick={() => setChosen(Math.max(0, at - 1))}>
              <Arrow to="left" />
            </button>
            <button type="button" aria-label="Next page" aria-disabled={at === pages.length - 1} onClick={() => setChosen(Math.min(pages.length - 1, at + 1))}>
              <Arrow to="right" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
