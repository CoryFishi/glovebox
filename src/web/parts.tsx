import { useEffect, useRef, useState, type ReactNode } from 'react';

/** What just happened, at the bottom of the screen, with a way back where there is one. */
export interface Message {
  text: string;
  undo?: () => void;
}

export type Say = (text: string, undo?: () => void) => void;

export function MessageBar({ message, onDone }: { message: Message | null; onDone: () => void }) {
  useEffect(() => {
    // With a way back it stays, so nobody has to hurry.
    if (!message || message.undo) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  return (
    <div className="message" role="status">
      {message && (
        <p>
          {message.text}
          {message.undo && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                message.undo?.();
                onDone();
              }}
            >
              Undo
            </button>
          )}
          <button type="button" className="quiet" onClick={onDone}>
            Close
          </button>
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

export function download(name: string, text: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
