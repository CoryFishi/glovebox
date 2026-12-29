/** What a mouse, fingers and keys do to the car. Places are CSS pixels on the canvas. */
export interface Hands {
  drag(across: number, down: number): void;
  /** Pixels a second at the end of a drag. */
  release(across: number, down: number): void;
  zoom(factor: number, x: number, y: number): void;
  home(): void;
  /** `reach` is how far off the finger may be. */
  click(x: number, y: number, reach: number): void;
  /** `null` once the pointer is gone. */
  hover(at: { x: number; y: number } | null): void;
  /** By keys, in steps. */
  turn(across: number, down: number): void;
}

/** A click may tremble this much. */
const STILL = 5;

const KEYS: Record<string, (on: Hands, view: HTMLElement) => void> = {
  ArrowLeft: (on) => on.turn(1, 0),
  ArrowRight: (on) => on.turn(-1, 0),
  ArrowUp: (on) => on.turn(0, 1),
  ArrowDown: (on) => on.turn(0, -1),
  '+': (on, view) => on.zoom(0.85, view.clientWidth / 2, view.clientHeight / 2),
  '=': (on, view) => on.zoom(0.85, view.clientWidth / 2, view.clientHeight / 2),
  '-': (on, view) => on.zoom(1 / 0.85, view.clientWidth / 2, view.clientHeight / 2),
  Home: (on) => on.home(),
};

/** Returns how to stop listening. */
export function listen(view: HTMLElement, on: Hands): () => void {
  const fingers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0, time: 0 };
  let moved = false;
  let speed = { across: 0, down: 0, time: 0 };
  const stop = new AbortController();
  const at = ({ clientX, clientY }: MouseEvent) => {
    const { left, top } = view.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  const listenTo = <K extends keyof HTMLElementEventMap>(name: K, then: (event: HTMLElementEventMap[K]) => void) => view.addEventListener(name, then, { signal: stop.signal, passive: false });

  listenTo('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const here = at(event);
    fingers.set(event.pointerId, here);
    view.setPointerCapture(event.pointerId);
    if (fingers.size > 1) {
      moved = true;
      return;
    }
    start = { ...here, time: event.timeStamp };
    speed = { across: 0, down: 0, time: event.timeStamp };
    moved = false;
    on.hover(null);
  });

  listenTo('pointermove', (event) => {
    const here = at(event);
    const before = fingers.get(event.pointerId);
    if (!before) {
      if (event.pointerType !== 'touch') on.hover(here);
      return;
    }
    if (!moved && Math.hypot(here.x - start.x, here.y - start.y) < STILL) return;
    fingers.set(event.pointerId, here);
    const [across, down] = [here.x - before.x, here.y - before.y];
    if (fingers.size > 1) {
      // Two fingers: what is between them grows and turns along.
      const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
      const apart = (one: { x: number; y: number }) => Math.max(20, Math.hypot(one.x - other.x, one.y - other.y));
      on.zoom(apart(before) / apart(here), (here.x + other.x) / 2, (here.y + other.y) / 2);
      on.drag(across / 2, down / 2);
      return;
    }
    if (!moved) view.dataset.drag = '';
    moved = true;
    on.drag(across, down);
    const passed = Math.max(1, event.timeStamp - speed.time) / 1000;
    const share = 1 - Math.exp(-passed / 0.04);
    speed = { across: speed.across + (across / passed - speed.across) * share, down: speed.down + (down / passed - speed.down) * share, time: event.timeStamp };
  });

  const lift = (event: PointerEvent) => {
    const here = fingers.get(event.pointerId);
    if (!here) return;
    const alone = fingers.size === 1;
    fingers.delete(event.pointerId);
    delete view.dataset.drag;
    if (event.type === 'pointercancel' || !alone) return;
    if (moved) {
      // Whoever holds the car still before letting go doesn't want it to run on.
      const rested = Math.exp(-(event.timeStamp - speed.time) / 60);
      on.release(speed.across * rested, speed.down * rested);
    } else if (event.timeStamp - start.time < 700) {
      on.click(start.x, start.y, event.pointerType === 'touch' ? 14 : 5);
    }
  };
  listenTo('pointerup', lift);
  listenTo('pointercancel', lift);
  listenTo('pointerleave', () => fingers.size === 0 && on.hover(null));
  listenTo('dblclick', () => on.home());
  listenTo('wheel', (event) => {
    event.preventDefault();
    // Lines and pages instead of pixels, and a pinch on a touchpad, which arrives as a wheel with the control key.
    const pixels = event.deltaY * [1, 32, 400][event.deltaMode]!;
    const { x, y } = at(event);
    on.zoom(Math.exp(Math.max(-240, Math.min(240, pixels)) * (event.ctrlKey ? 0.009 : 0.0016)), x, y);
  });
  listenTo('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const act = KEYS[event.key];
    if (!act) return;
    event.preventDefault();
    act(on, view);
  });
  return () => stop.abort();
}
