import { core } from './core.ts';

export const makeNames: readonly string[] = core.constant('makes', 'makeNames');
/** The common models of a make, however it is written. None if nobody has listed them. */
export const modelsOf: (make: string) => readonly string[] = core.of('makes', 'modelsOf');
