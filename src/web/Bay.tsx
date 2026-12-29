import { Component, createContext, lazy, Suspense, useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { pickMark, pickPart, useShownScene } from './scene.ts';
import { roomForWords } from './stage/labels.ts';
import type { Mark, StageCar, StageProps } from './stage/Stage.tsx';

// The words are there first. The picture is large and follows.
const Stage = lazy(() => import('./stage/Stage.tsx').then(({ Stage }) => ({ default: Stage })));

/** The same as in shell.css. */
const WIDE = matchMedia('(min-width: 60rem), (min-width: 40rem) and (orientation: landscape)');

/** Whether the picture stands behind everything or above the words. */
const isWide = () => WIDE.matches;
export const useWide = () => useSyncExternalStore(onWidth, isWide);

function onWidth(listener: () => void) {
  WIDE.addEventListener('change', listener);
  return () => WIDE.removeEventListener('change', listener);
}

/** What scrolls: the column on wide screens, the whole page on narrow ones. */
export const scroller = () => (isWide() ? document.querySelector('.column') : document.scrollingElement);

/** Where in the window the words begin that can be seen. Whatever is above slipped under the bar or the picture. */
export const topEdge = (): number => (isWide() ? document.querySelector('.column')?.getBoundingClientRect().top : document.querySelector('.bay')?.getBoundingClientRect().bottom) ?? 0;

/** How far it can scroll before the first words slip under the picture. */
export function topOfWords(): number {
  const bay = isWide() ? null : document.querySelector('.bay');
  return bay ? -parseFloat(getComputedStyle(bay).top) : 0;
}

const NOTHING = { left: 0, right: 0, top: 0, bottom: 0 };

/** Whether every mark can have its name beside it. How wide a name gets is a guess, but close enough for the sum of many. */
function allFit(marks: Mark[], free: typeof NOTHING): boolean {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return roomForWords(marks.map(({ label }) => ({ width: (3.75 + 0.42 * label.length) * rem, height: 2 * rem })), free);
}

interface Props {
  cars: StageCar[];
  current: string | null;
  onPickCar: (id: string) => void;
  /** What covers it on wide screens. */
  bar: RefObject<HTMLElement | null>;
  column: RefObject<HTMLElement | null>;
  onSlot: (slot: HTMLElement | null) => void;
  onBench: (bench: HTMLElement | null) => void;
}

/** The service bay with the cars in it. There is only one, and it stays for the whole visit. */
export function Bay({ cars, current, onPickCar, bar, column, onSlot, onBench }: Props) {
  const { fewer, ...scene } = useShownScene();
  const bay = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement | null>(null);
  const [inset, setInset] = useState<StageProps['inset']>(NOTHING);
  /** What nothing covers. */
  const [free, setFree] = useState(NOTHING);
  const slot = useCallback(
    (element: HTMLDivElement | null) => {
      controls.current = element;
      onSlot(element);
    },
    [onSlot],
  );

  useLayoutEffect(() => {
    const measure = () => {
      const [whole, above, beside, below] = [bay, bar, column, controls].map(({ current: element }) => element?.getBoundingClientRect());
      if (!whole || !above || !beside || !below) return;
      const wide = isWide();
      const next = {
        left: wide ? Math.round(beside.right - whole.left) : 0,
        right: 0,
        // While somebody reads on, the picture slides up behind the bar, and the car moves into what is left.
        top: Math.round(above.bottom - whole.top),
        // Above the words, the floor has to go out before the picture ends.
        bottom: Math.max(wide ? 0 : 32, below.height > 0 ? Math.round(whole.bottom - below.top) : 0),
      };
      const same = <T,>(last: T, next: T) => (JSON.stringify(last) === JSON.stringify(next) ? last : next);
      setInset((last) => same(last, next));
      setFree((last) => same(last, { left: next.left, right: Math.round(whole.width), top: next.top, bottom: Math.round(whole.height) - next.bottom }));
    };
    const observer = new ResizeObserver(measure);
    for (const { current: element } of [bay, bar, column, controls]) if (element) observer.observe(element);
    addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      removeEventListener('scroll', measure);
    };
  }, [bar, column]);

  return (
    <div className="bay" ref={bay} style={{ '--above': `${inset.top}px`, '--below': `${inset.bottom}px` } as CSSProperties}>
      <WithoutPicture>
        <Suspense>
          <Stage cars={cars} current={current} {...scene} marks={fewer && !allFit(scene.marks, free) ? fewer : scene.marks} inset={inset} onPickCar={onPickCar} onPickPart={pickPart} onPickMark={pickMark} />
        </Suspense>
      </WithoutPicture>
      <div className="bench" ref={onBench} />
      <div className="controls" ref={slot} />
    </div>
  );
}

interface Slots {
  controls: HTMLElement | null;
  bench: HTMLElement | null;
}
const Slot = createContext<Slots>({ controls: null, bench: null });
export const SlotProvider = Slot.Provider;

/** Puts something over the lower edge of the picture. The car moves up to make room for it. */
export function OverStage({ children }: { children: ReactNode }) {
  const { controls } = useContext(Slot);
  return controls && createPortal(children, controls);
}

/** Puts something in front of the car, such as the receipt a page is about. */
export function OnBench({ children }: { children: ReactNode }) {
  const { bench } = useContext(Slot);
  return bench && createPortal(children, bench);
}

/** Everything the picture shows also stands in the column, so Glovebox works without it. */
class WithoutPicture extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed ? <p className="no-picture">This device can’t draw the car. Everything the picture would show is in the text.</p> : this.props.children;
  }
}
