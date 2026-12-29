import { useEffect, useRef, useState } from 'react';
import type { Say } from '../parts.tsx';
import { filesIn } from './dropped.ts';
import { useIntake } from './use-intake.ts';

/** Papers can be dropped and pasted on every page. */
export function DropArea({ car, say }: { /** The one in view, for papers that don’t say whose they are. */ car: string | undefined; say: Say }) {
  const intake = useIntake();
  const [isOver, setOver] = useState(false);
  const inView = useRef(car);
  useEffect(() => {
    inView.current = car;
  });

  useEffect(() => {
    let isOwn = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const leave = () => setOver(false);
    const add = (files: File[]) => {
      if (files.length > 0) void intake.add(files, { car: inView.current });
      else say('There was nothing in it that Glovebox can read.');
    };

    // A picture of the page itself can be dragged too.
    const begin = () => (isOwn = true);
    const end = () => (isOwn = false);
    const over = (event: DragEvent) => {
      if (isOwn || !event.dataTransfer?.types.includes('Files')) return;
      // Otherwise the browser would leave the page and open the file.
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      setOver(true);
      // It says so over and over while something is held over the page. That tells the end of it better than all the enters and leaves of its elements.
      clearTimeout(timer);
      timer = setTimeout(leave, 500);
    };
    const drop = (event: DragEvent) => {
      if (isOwn || !event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      clearTimeout(timer);
      leave();
      filesIn(event.dataTransfer).then(add, () => say('Glovebox couldn’t open what you dropped. Try it file by file.'));
    };
    const paste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length === 0) return;
      // Some programs copy a picture of the text along with it, and a field only wants the text.
      const isTyping = event.target instanceof HTMLElement && event.target.matches('input, textarea') && event.clipboardData?.types.includes('text/plain');
      if (isTyping) return;
      event.preventDefault();
      add(files);
    };

    const listeners = { dragstart: begin, dragend: end, dragenter: over, dragover: over, drop, paste };
    const all = Object.entries(listeners) as [string, EventListener][];
    for (const [name, listener] of all) addEventListener(name, listener);
    return () => {
      clearTimeout(timer);
      for (const [name, listener] of all) removeEventListener(name, listener);
    };
  }, [intake, say]);

  return (
    isOver && (
      <div className="drop-area">
        <p>Drop it here. Glovebox reads it and puts it into the log.</p>
      </div>
    )
  );
}
