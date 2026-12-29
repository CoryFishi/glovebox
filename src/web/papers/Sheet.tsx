import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import type { Paper, Piece } from '../../core/records.ts';
import { drawPaper } from '../scan/open.ts';
import { OutOfReach, type Shelf } from '../shelf.ts';
import { boxOf, framesOf, type Frame } from './sheets.ts';

interface Props {
  paper: Paper;
  /** Counted from 0. */
  page: number;
  shelf: Shelf;
  /** What was read on this page and has to stand out. */
  marked: readonly Piece[];
  /** Brings it closer until that can be read. */
  isNear: boolean;
  name: string;
}

/** Enough to read small print once it is enlarged. A photo isn't kept any sharper. */
const LARGE = 2200;

/** One page of the original, in front of the car. A click enlarges it. */
export function Sheet({ paper, page, shelf, marked, isNear, name }: Props) {
  /** What to begin with in the large one. */
  const [start, setStart] = useState<Place | null>(null);
  const { place, style } = useCloseUp(isNear ? marked : []);
  // Drawing it again would take it away for a moment.
  const [wasNear, setWasNear] = useState(isNear);
  useEffect(() => {
    if (isNear) setWasNear(true);
  }, [isNear]);
  const drawn = { source: sourceOf(paper, shelf), page, turned: turnOf(paper, page), preview: page === 0 ? paper.preview : undefined, marked, name };
  function enlarge({ currentTarget, detail, clientX, clientY }: MouseEvent<HTMLButtonElement>) {
    const on = currentTarget.querySelector('.sheet-page')?.getBoundingClientRect();
    const { left, top, right, bottom } = boxOf(marked);
    // `detail` is 0 for a press on the keyboard, which has no place.
    if (on && detail > 0) setStart({ x: (clientX - on.left) / on.width, y: (clientY - on.top) / on.height });
    else setStart(marked.length > 0 ? { x: (left + right) / 2, y: (top + bottom) / 2 } : TOP);
  }
  return (
    <>
      <button type="button" className="sheet" aria-label={`Enlarge: ${name}`} onClick={enlarge} ref={place} style={style}>
        <Picture {...drawn} longest={wasNear ? LARGE : Math.min(LARGE, Math.round(900 * devicePixelRatio))} />
      </button>
      {start && (
        <Large start={start} onClose={() => setStart(null)}>
          <Picture {...drawn} longest={LARGE} />
        </Large>
      )}
    </>
  );
}

/** The height of a line, in pixels, that is easy to read. */
const LEGIBLE = 24;

/** How far to go in, and where to. Whatever has to be seen stays in the picture as a whole. */
function useCloseUp(marked: readonly Piece[]) {
  const place = useRef<HTMLButtonElement>(null);
  const [zoom, setZoom] = useState(1);
  const { left, top, right, bottom } = boxOf(marked);
  const line = marked.reduce((sum, { height }) => sum + height, 0) / marked.length;
  const hasPlace = marked.length > 0;
  useLayoutEffect(() => {
    const around = place.current;
    const page = around?.querySelector<HTMLElement>('.sheet-page');
    if (!hasPlace || !around || !page) return setZoom(1);
    const measure = () => {
      const wide = (0.86 * around.clientWidth) / ((right - left) * page.offsetWidth);
      const tall = (0.8 * around.clientHeight) / ((bottom - top) * page.offsetHeight);
      // A phone has room for a few lines only.
      const height = Math.min(LEGIBLE, around.clientHeight / 8);
      setZoom(Math.max(1, Math.min(height / (line * page.offsetHeight), wide, tall, LARGE / page.offsetHeight)));
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(around);
    watcher.observe(page);
    return () => watcher.disconnect();
  }, [hasPlace, left, top, right, bottom, line]);
  return { place, style: (hasPlace ? { '--zoom': zoom, '--x': (left + right) / 2, '--y': (top + bottom) / 2 } : {}) as CSSProperties };
}

export const turnOf = ({ turned }: Paper, page: number) => (turned?.[page] ?? 0) as Turned;

/** The last one asked for, because a PDF only stays open as long as it comes with the same file, see `drawPaper`. */
let last: { id: string; shelf: Shelf; found: ReturnType<Source['load']> } | null = null;

export const sourceOf = (paper: Paper, shelf: Shelf): Source => ({
  id: paper.id,
  folder: shelf.state().folder?.state,
  load() {
    if (last?.id !== paper.id || last.shelf !== shelf) {
      const found = shelf.file(paper).then((file) => file && { file, type: paper.type });
      const asked = (last = { id: paper.id, shelf, found });
      // It can be there the next time.
      const forget = () => void (last === asked && (last = null));
      found.then((file) => file ?? forget(), forget);
    }
    return last.found;
  },
});

/** In shares of the page. */
interface Place {
  x: number;
  y: number;
}

const TOP: Place = { x: 0.5, y: 0 };

/** Over the whole window, and as wide as it takes to read it. A page wider than that begins with `start` in the middle. */
export function Large({ start = TOP, onClose, children }: { start?: Place; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [{ x, y }] = useState(start);
  useEffect(() => {
    const shown = dialog.current!;
    shown.showModal();
    const watcher = new ResizeObserver(() => {
      const page = shown.querySelector<HTMLElement>('.sheet-page');
      if (page) shown.scrollTo(page.offsetLeft + x * page.offsetWidth - shown.clientWidth / 2, page.offsetTop + y * page.offsetHeight - shown.clientHeight / 2);
    });
    // The page only gets its shape once it is drawn, and until then nobody else has moved it.
    watcher.observe(shown.firstElementChild!);
    const stop = () => watcher.disconnect();
    for (const way of ['wheel', 'pointerdown', 'keydown']) shown.addEventListener(way, stop, { once: true, passive: true });
    return () => {
      stop();
      shown.close();
    };
  }, [x, y]);
  return (
    // Escape belongs to the dialog, and the page behind it would go back with it.
    <dialog className="large-sheet" aria-label="The receipt, enlarged" ref={dialog} onClose={onClose} onClick={onClose} onKeyDown={(event) => event.stopPropagation()}>
      <div className="large-page">{children}</div>
      <button type="button" className="button main" autoFocus>
        Close
      </button>
    </dialog>
  );
}

type Turned = 0 | 90 | 180 | 270;

export interface Source {
  id: string;
  /** How its folder is doing. When that changes, it may be there after all. */
  folder?: string | undefined;
  /** `null` if it isn't there. */
  load(): Promise<{ file: Blob; type: string } | null>;
}

interface PictureProps {
  source: Source;
  page: number;
  turned?: Turned;
  /** Stands there until the page is drawn. */
  preview?: string | undefined;
  marked?: readonly Piece[];
  name: string;
  /** Of its longest side, in pixels. */
  longest?: number;
}

type State = 'drawing' | 'drawn' | keyof typeof TOLD;

const TOLD = {
  gone: 'The file isn’t on this device, so there is no picture of it.',
  away: 'The original is in your folder, and Glovebox can’t get at it right now. Connect the folder again to see it.',
  broken: 'Glovebox can’t show this page. Open the original to see it.',
};

export function Picture({ source, page, turned = 0, preview, marked = [], name, longest = LARGE }: PictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<State>('drawing');
  /** Width by height. Until it is known, that of a letter page. */
  const [shape, setShape] = useState(8.5 / 11);
  const load = useRef(source.load);
  useEffect(() => {
    load.current = source.load;
  });

  useEffect(() => {
    let isOn = true;
    setState('drawing');
    const draw = async (): Promise<State> => {
      const found = await load.current();
      if (!found) return 'gone';
      const picture = await drawPaper(found.file, found.type, page, longest, turned);
      const on = canvas.current;
      if (isOn && on) {
        on.width = picture.width;
        on.height = picture.height;
        on.getContext('2d')?.drawImage(picture, 0, 0);
        setShape(picture.width / picture.height);
      }
      picture.close();
      return 'drawn';
    };
    draw().then(
      (next) => isOn && setState(next),
      (error: unknown) => {
        // Whoever left before it was drawn has closed the file.
        if (!isOn) return;
        console.error(error);
        setState(error instanceof OutOfReach ? 'away' : 'broken');
      },
    );
    return () => void (isOn = false);
  }, [source.id, source.folder, page, turned, longest]);

  if (state !== 'drawing' && state !== 'drawn') return <span className="no-sheet">{TOLD[state]}</span>;
  return (
    <span className="sheet-page" style={{ '--shape': shape } as CSSProperties} data-state={state}>
      <span className="sheet-face">
        {state === 'drawing' && preview && <img src={preview} alt="" draggable={false} onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setShape(naturalWidth / naturalHeight)} />}
        <canvas ref={canvas} role="img" aria-label={name} />
        {state === 'drawn' && framesOf(marked, shape).map((frame, index) => <span key={index} className="sheet-mark" style={placeOf(frame)} />)}
      </span>
    </span>
  );
}

const placeOf = ({ left, top, width, height }: Frame): CSSProperties => ({ left: `${left * 100}%`, top: `${top * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });
