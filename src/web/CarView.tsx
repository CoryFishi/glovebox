import { useEffect, useState } from 'react';
import type { Part } from '../core/parts.ts';
import { placeAt, type Problem } from '../core/places.ts';
import { at, type OfCar } from './actions.ts';
import { OverStage, useWide } from './Bay.tsx';
import { canBeSeen, ReceiptView, type OnPaper } from './papers/ReceiptView.tsx';
import { go, goInstead, isForm, isOpenable, link, readRoute, stepBack, type Open } from './route.ts';
import { useIsPointed, useScene } from './scene.ts';
import type { Mark } from './stage/Stage.tsx';

interface Props extends Pick<OfCar, 'now' | 'demo' | 'units' | 'shelf'> {
  /** What lights up as long as this page stands there. See `lit` in scene.ts. An id such as 'job oil' or 'place battery' opens that page when its label is clicked. */
  marks?: Mark[];
  /** The same with fewer names, for a picture too small for all of them. */
  fewer?: Mark[] | undefined;
  /** What the camera goes to. The whole car if there is nothing. */
  focus?: Part[] | null;
  /** Starts in glass, whatever is lit. */
  glass?: boolean;
  /** What needs a look on this page. The newest check-up decides if nobody else does. */
  problems?: Problem[];
  /** A click on a part or on its label, or `null` for the floor. Without it, the page about the part opens, but never over a form. */
  onPickPart?: (part: Part | null) => void;
  /** For marks with an id that no page stands for. */
  onPickMark?: (id: string) => void;
  /** The receipt this page is about. It lies in front of the car until its owner wants to see the car. */
  receipt?: OnPaper | undefined;
}

type View = 'outside' | 'inside' | 'receipt';

const NONE: Mark[] = [];

const OF_CAR = [
  ['outside', 'Outside'],
  ['inside', 'Inside'],
] as const;

/**
 * The car beside a page: what lights up in it, and the switch between paint and glass. Every page about a car has
 * exactly one. What the mouse or the keyboard is on comes on top, see `pointsAt` in scene.ts.
 */
export function CarView({ now, demo, units, shelf, marks = [], fewer, focus = null, glass = false, problems = now.problems, onPickPart, onPickMark, receipt }: Props) {
  const { looks } = now;
  const isPointed = useIsPointed();
  const isLit = glass || marks.length > 0 || focus !== null || isPointed;
  const [chosen, setChosen] = useState<View | null>(null);
  const [wasLit, setWasLit] = useState(isLit);
  useEffect(() => {
    if (isLit) setWasLit(true);
  }, [isLit]);
  const onPaper = receipt && canBeSeen(receipt) ? receipt : null;
  // Whatever is lit inside has to be seen, until the owner prefers the outside. Once in glass it stays, so the car doesn't change with every move of the pointer.
  const view: View = chosen === 'receipt' && !onPaper ? 'outside' : (chosen ?? (onPaper ? 'receipt' : isLit || wasLit ? 'inside' : 'outside'));
  const inside = view === 'receipt' ? isLit || wasLit : view === 'inside';
  const wide = useWide();
  /** On a phone, the names of parts would lie on the receipt, and there is no room for three views beside its pages. */
  const isTight = !wide && onPaper !== null;
  const views: (readonly [View, string])[] = [...(isTight ? [[inside ? 'inside' : 'outside', 'Car'] as const] : OF_CAR), ...(onPaper ? [['receipt', 'Receipt'] as const] : [])];

  const [inForm] = useState(() => isForm(location.hash));
  const isOpen = () => readRoute(location.hash).open !== undefined;
  const show = (open: Open) => (isOpen() ? goInstead : go)(at({ now, demo }, { open }));
  function open(part: Part | null) {
    if (inForm) return;
    if (part === null) return isOpen() ? stepBack(at({ now, demo })) : undefined;
    const problem = problems.find(({ main }) => main?.parts.includes(part));
    const place = placeAt(part, looks);
    if (problem) show({ is: 'problem', id: problem.id });
    else if (place) show({ is: 'place', id: place.id });
  }
  useScene({
    inside,
    marks: isTight && view === 'receipt' ? NONE : marks,
    fewer: isTight && view === 'receipt' ? undefined : fewer,
    focus,
    onPickPart: onPickPart ?? open,
    onPickMark(mark) {
      const [is = '', ...id] = mark.split(' ');
      const [part] = marks.find((one) => one.id === mark)?.parts ?? [];
      if (part && onPickPart) onPickPart(part);
      else if (isOpenable(is) && !inForm) show({ is, id: id.join(' ') });
      else onPickMark?.(mark);
    },
  });

  return (
    <OverStage>
      <div className="view-switch">
        {view === 'receipt' && onPaper ? (
          <ReceiptView now={now} units={units} shelf={shelf} {...onPaper} />
        ) : (
          <p className="soft">{inside ? 'A typical car. Parts may sit elsewhere in yours.' : !inForm && <a href={link(at({ now, demo }, { page: 'looks' }))}>Change its looks</a>}</p>
        )}
        <div className="segments" role="group" aria-label={onPaper ? 'What the picture shows' : 'View of the car'}>
          {views.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setChosen(id)}>
              {name}
            </button>
          ))}
        </div>
      </div>
    </OverStage>
  );
}
