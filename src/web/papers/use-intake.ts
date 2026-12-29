import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Intake, IntakeState } from '../scan/intake.ts';

const Current = createContext<Intake | null>(null);
export const IntakeProvider = Current.Provider;

/** Takes in papers: the one of the owner's cars, or the one of the pretend cars. */
export function useIntake(): Intake {
  const intake = useContext(Current);
  if (!intake) throw new Error('This page has nothing that takes in papers.');
  return intake;
}

export function useIntakeState(): IntakeState {
  const { subscribe, state } = useIntake();
  return useSyncExternalStore(subscribe, state);
}
