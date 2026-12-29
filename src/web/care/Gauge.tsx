import type { CSSProperties } from 'react';
import './care.css';

/** How much of the interval has passed. The words beside it say the same, so nobody has to hear it. */
export function Gauge({ passed, large = false }: { passed: number | null; large?: boolean }) {
  return <span className={large ? 'care-gauge large' : 'care-gauge'} style={{ '--passed': passed ?? 0 } as CSSProperties} aria-hidden="true" />;
}
