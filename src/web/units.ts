import { unitsFor, type Units } from '../core/format.ts';

/** A small choice of this browser. Losing it does no harm, so a refusal is ignored. */
export const recallUnits = (): Units => {
  try {
    const chosen = localStorage.getItem('units');
    if (chosen === 'us' || chosen === 'metric') return chosen;
  } catch {}
  return unitsFor(navigator.language);
};

export const rememberUnits = (units: Units): void => {
  try {
    localStorage.setItem('units', units);
  } catch {}
};
