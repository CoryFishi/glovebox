import type { Units } from '../core/format.ts';

const CHOICES: [units: Units, text: string, more: string][] = [
  ['us', 'US', 'Miles, °F and psi'],
  ['metric', 'Metric', 'Kilometers, °C and kPa'],
];

export function UnitSwitch({ units, onUnits }: { units: Units; onUnits: (units: Units) => void }) {
  return (
    <div className="segments" role="group" aria-label="Units">
      {CHOICES.map(([choice, text, more]) => (
        <button key={choice} type="button" aria-pressed={choice === units} title={more} onClick={() => onUnits(choice)}>
          {text}
        </button>
      ))}
    </div>
  );
}
