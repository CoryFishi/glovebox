import type { CheckUp } from '../core/records.ts';
import { Arrow, CopyButton, type Say } from './parts.tsx';

const NETWORKS: Record<string, string> = {
  1: 'J1850 PWM',
  2: 'J1850 VPW',
  3: 'ISO 9141-2',
  4: 'KWP2000, slow start',
  5: 'KWP2000, fast start',
  6: 'CAN, 11-bit, 500 kbit/s',
  7: 'CAN, 29-bit, 500 kbit/s',
  8: 'CAN, 11-bit, 250 kbit/s',
  9: 'CAN, 29-bit, 250 kbit/s',
};

export function About({ checkUp, say, onDelete }: { checkUp: CheckUp; say: Say; onDelete: () => void }) {
  const tests = Object.entries(checkUp.selfTests ?? {});
  const named = (wanted: boolean) => tests.filter(([, done]) => done === wanted).map(([name]) => name.toLowerCase()).join(', ');
  const rows: [string, string][] = [
    ['Standard', checkUp.standard === 'newer' ? 'OBD on UDS (SAE J1979-2), the newer one' : 'OBD-II (SAE J1979), the classic one'],
    ['Network', NETWORKS[checkUp.protocol] ?? `Number ${checkUp.protocol}`],
    ['Adapter', checkUp.adapter],
    ['Car software', checkUp.software.join(', ') || 'Not reported'],
    ['Self-tests finished', named(true) || 'None'],
    ['Self-tests still to run', named(false) || 'None'],
  ];
  return (
    <details>
      <summary>
        <Arrow to="right" />
        How this check-up was made
      </summary>
      <dl className="pairs">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="actions quiet-ones">
        <CopyButton className="quiet" text={() => checkUp.log.join('\n')} copied="Copied. The VIN is left out." say={say}>
          Copy the raw data
        </CopyButton>
        <button type="button" className="quiet" onClick={onDelete}>
          Delete this check-up
        </button>
      </div>
    </details>
  );
}
