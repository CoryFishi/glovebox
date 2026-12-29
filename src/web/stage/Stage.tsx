import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Looks } from '../../core/looks.ts';
import type { Part } from '../../core/parts.ts';
import { placeAt } from '../../core/places.ts';
import { desktop } from '../desktop.ts';
import { Bay, type Trouble } from './bay.ts';
import { listen } from './hands.ts';
import { Signs } from './signs.ts';
import './stage.css';
import { describe } from './words.ts';

export interface StageCar {
  id: string;
  /** Stands on its license plate. */
  name: string;
  /** A short name for its sign when several stand side by side. */
  plate?: string;
  looks: Looks;
  /** Marks the car when several stand side by side. */
  needsLook: boolean;
}

/** Something that lights up in the car, with a label beside it. */
export interface Mark {
  id: string;
  parts: Part[];
  /** Two or three words. */
  label: string;
  /** Links it to the list: '1'. */
  number?: string;
  /** Amber for what needs a look. Neutral for everything else. */
  tone: 'look' | 'neutral';
}

export interface StageProps {
  cars: StageCar[];
  /** The car in front. `null` shows them all side by side, an empty list an empty bay. */
  current: string | null;
  /** The body turns to glass and shows what is inside. */
  inside: boolean;
  marks: Mark[];
  /** The camera goes there and the rest fades. `null` shows the whole car. */
  focus: Part[] | null;
  /** What a running check-up is reading. */
  working: Part[] | null;
  /** How far the interface reaches over each edge, in CSS pixels. The car stays in what is free. */
  inset: { left: number; right: number; top: number; bottom: number };
  onPickCar: (id: string) => void;
  /** A part was clicked, or `null` for the empty floor. */
  onPickPart: (part: Part | null) => void;
  onPickMark: (id: string) => void;
}

const AGAIN = desktop ? 'close Glovebox and open it again' : 'reload the page';
const CANNOT_DRAW = desktop
  ? 'This computer can’t draw the 3D car. A newer driver for its graphics card may help.'
  : 'This browser can’t draw the 3D car. Turning on graphics acceleration in its settings may help.';

const TROUBLE: Record<Trouble, string> = {
  graphics: `${CANNOT_DRAW} Everything else works without it.`,
  file: `The 3D car didn’t load. To try again, ${AGAIN}. Everything else works without it.`,
  stopped: `The 3D car has stopped. If it doesn’t come back by itself, ${AGAIN}.`,
};

/** The 3D car. Fills its parent. */
export function Stage(props: StageProps) {
  const { cars, current, inside, marks, focus, working, inset, onPickCar, onPickMark } = props;
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const hovered = useRef<HTMLParagraphElement>(null);
  const latest = useRef(props);
  const stage = useRef<{ bay: Bay; signs: Signs } | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);

  useLayoutEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const [box, canvas, name] = [root.current!, view.current!, hovered.current!];
    const signs = new Signs(box, () => stage.current?.bay.wake());
    let bay: Bay;
    try {
      bay = new Bay(canvas, signs, {
        onPickCar: (id) => latest.current.onPickCar(id),
        onPickPart: (part) => latest.current.onPickPart(part),
        onTrouble: setTrouble,
        onHover({ part, car }, x, y) {
          const { cars, current } = latest.current;
          const over = cars.find(({ id }) => id === (car ?? current));
          const words = car ? over?.name : part && over && placeAt(part, over.looks)?.name;
          name.hidden = !words;
          if (!words) return;
          name.textContent = words;
          const left = Math.min(x + 14, box.clientWidth - name.offsetWidth - 8);
          name.style.transform = `translate(${left}px, ${Math.max(8, y - name.offsetHeight - 10)}px)`;
        },
      });
    } catch (error) {
      console.error(error);
      signs.dispose();
      setTrouble('graphics');
      return;
    }
    stage.current = { bay, signs };
    const stop = listen(canvas, {
      drag: (across, down) => bay.drag(across, down),
      release: (across, down) => bay.release(across, down),
      zoom: (factor, x, y) => bay.zoom(factor, x, y),
      turn: (across, down) => bay.turn(across, down),
      home: () => bay.home(),
      click: (x, y, reach) => void bay.click(x, y, reach),
      hover: (at) => void bay.hover(at),
    });
    signs.adopt();
    bay.show(latest.current);
    return () => {
      stop();
      signs.dispose();
      bay.dispose();
      stage.current = null;
    };
  }, []);

  // A page that only renders again must not wake the graphics card.
  const wish = useMemo(() => JSON.stringify([cars, current, inside, marks, focus, working, inset]), [cars, current, inside, marks, focus, working, inset]);
  useLayoutEffect(() => {
    stage.current?.signs.adopt();
    stage.current?.bay.show(latest.current);
  }, [wish]);

  const edges = { '--left': `${inset.left}px`, '--right': `${inset.right}px`, '--top': `${inset.top}px`, '--bottom': `${inset.bottom}px` } as CSSProperties;
  return (
    <div className="stage" ref={root} style={edges}>
      <div className="picture" ref={view} role="img" aria-label={describe(props)} tabIndex={0} />
      <div className="edges" />
      {current !== null && (
        <svg className="posts" aria-hidden="true">
          {marks.map(({ id }) => (
            <g key={id} data-post={id}>
              <path />
              <circle r="3" />
            </g>
          ))}
        </svg>
      )}
      {current === null
        ? cars.map(({ id, name, plate = name, needsLook }) => (
            <button key={id} type="button" className="car-name" data-sign={id} aria-label={needsLook ? `${name}, needs a look` : name} onClick={() => onPickCar(id)}>
              {needsLook && <span className="flag" />}
              <span className="plate" aria-current="true">
                {plate}
              </span>
            </button>
          ))
        : marks.map(({ id, label, number, tone }) => (
            <button key={id} type="button" className="sign" data-sign={id} data-tone={tone} onClick={() => onPickMark(id)}>
              {tone === 'look' ? <span className="flag">{number && <span>{number}</span>}</span> : <span className="dot" />}
              <span className="words">{label}</span>
            </button>
          ))}
      <p className="hovered" ref={hovered} hidden aria-hidden="true" />
      {trouble && (
        <div className="trouble" role="status">
          <p>{TROUBLE[trouble]}</p>
        </div>
      )}
    </div>
  );
}
