import { useEffect, useRef, useState, type ReactNode } from 'react';
import { unbroken } from '../core/words.ts';
import { link, type Route } from './route.ts';

/** What just happened, at the bottom of the screen, with a way back where there is one. */
export interface Message {
  text: string;
  undo?: (() => void | Promise<void>) | undefined;
  /** Where to see what it is about. */
  see?: Route | undefined;
  /** Nothing but a question, which also stands on the page about receipts. */
  isAsked?: boolean | undefined;
}

/** Without a text, the last message goes away. */
export type Say = (text: string, undo?: Message['undo'], see?: Route, isAsked?: boolean) => void;

/** `isInView` says that the page itself shows what the message is about. Then only a screen reader needs it. */
export function MessageBar({ message, isInView, onDone }: { message: Message | null; isInView: boolean; onDone: () => void }) {
  useEffect(() => {
    // With something to press it stays until the next page, so nobody has to hurry.
    if (!message || message.undo || message.see) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  function close() {
    onDone();
    // The pressed button goes away, and the keyboard needs a place to go on from.
    document.querySelector<HTMLElement>('.column')?.focus({ preventScroll: true });
  }

  function undo() {
    // What it has to say comes after this message.
    close();
    void message?.undo?.();
  }

  // The button is many steps away for the keyboard.
  const latest = useRef(undo);
  useEffect(() => {
    latest.current = undo;
  });
  const canUndo = message?.undo !== undefined;
  useEffect(() => {
    if (!canUndo) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
      // In a text field it takes back what was typed.
      if (event.target instanceof HTMLElement && event.target.matches('textarea, input:not([type=radio])')) return;
      event.preventDefault();
      latest.current();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [canUndo]);

  return (
    <div className="message" role="status">
      {message && isInView && <p className="hidden">{message.text}</p>}
      {message && !isInView && (
        <p>
          <span className="what">{unbroken(message.text)}</span>
          <span className="ways">
            {message.see && (
              <a className="quiet" href={link(message.see)} onClick={close}>
                Look
              </a>
            )}
            {message.undo && (
              <button type="button" className="quiet" title="Ctrl+Z" aria-keyshortcuts="Control+Z Meta+Z" onClick={undo}>
                Undo
              </button>
            )}
            <button type="button" className="quiet" onClick={close}>
              Close
            </button>
          </span>
        </p>
      )}
    </div>
  );
}

/** Copies a text. If the browser refuses, it shows the text to copy by hand. */
export function CopyButton({ text, copied, say, className = 'button', children }: { text: () => string; copied: string; say: Say; className?: string; children: ReactNode }) {
  const [byHand, setByHand] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.select(), [byHand]);

  async function copy() {
    const content = text();
    try {
      await navigator.clipboard.writeText(content);
      setByHand(null);
      say(copied);
    } catch {
      setByHand(content);
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={() => void copy()}>
        {children}
      </button>
      {byHand !== null && (
        <label className="by-hand">
          This browser won’t copy by itself. Copy the text from here:
          <textarea ref={field} readOnly rows={6} value={byHand} />
        </label>
      )}
    </>
  );
}

/** Needs a look. A number links it to the same sign in the picture. */
export function Flag({ number, small = false }: { number?: number; small?: boolean }) {
  return (
    <span className={small ? 'flag small' : 'flag'} aria-hidden="true">
      {number !== undefined && <span>{number}</span>}
    </span>
  );
}

/** One system of the car: a diamond, a ring, or a dashed ring if the car didn't say. Always with words beside it. */
export function Sign({ state }: { state: 'look' | 'quiet' | 'no-answer' }) {
  if (state === 'look') return <Flag small />;
  return <span className={state === 'quiet' ? 'ring' : 'ring dashed'} aria-hidden="true" />;
}

export function Check() {
  return (
    <svg className="check" viewBox="0 0 14 12" width="14" height="12" aria-hidden="true">
      <path d="m1.5 6.5 3.75 3.75L12.5 1.75" fill="none" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

/** Keeps '12-volt' and '5-31' on one line. It stays one element, because loose pieces of text drift apart in a flex or grid parent. */
export function Whole({ children }: { children: string }) {
  return (
    <span>
      {children.split(/(\d+-\w+)/).map((part, index) =>
        index % 2 === 0 ? (
          part
        ) : (
          <span key={index} className="whole">
            {part}
          </span>
        ),
      )}
    </span>
  );
}

export function Arrow({ to }: { to: 'left' | 'right' | 'down' }) {
  return (
    <svg className="arrow" data-to={to} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d="M4 1.5 8.5 6 4 10.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}
