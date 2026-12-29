import { core } from './core.ts';

/**
 * Everything Glovebox is able to send. A command that is not on these lists is
 * refused before it reaches the adapter, so no bug can clear codes, run a test
 * or write to a car.
 */
export const isReadOnly: (command: string) => boolean = core.of('guard', 'isReadOnly');
