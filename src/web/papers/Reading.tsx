import { useEffect, useState } from 'react';
import { useIntakeState } from './use-intake.ts';

/** What is being read right now. Only shows once that takes a moment. */
export function Reading() {
  const { reading } = useIntakeState();
  const isReading = reading !== null;
  const [takesLonger, setTakesLonger] = useState(false);
  useEffect(() => {
    if (!isReading) return;
    const timer = setTimeout(() => setTakesLonger(true), 400);
    return () => {
      clearTimeout(timer);
      setTakesLonger(false);
    };
  }, [isReading]);

  const shown = takesLonger ? reading : null;
  return (
    <div className="being-read">
      {/* The name of every single file would be too much to listen to. */}
      <p className="hidden" role="status">
        {shown && (shown.of === 1 ? 'Reading your file.' : `Reading ${shown.of} files.`)}
      </p>
      {shown && (
        <p aria-hidden="true">
          <span className="being-read-name">
            {shown.of === 1 ? 'Reading' : `Reading ${shown.number} of ${shown.of}:`} {shown.name}
          </span>
          <span className="being-read-line" style={{ scale: `${(shown.number - 0.5) / shown.of} 1` }} />
        </p>
      )}
    </div>
  );
}
