import { core } from './core.ts';

/** Only the last four characters of a VIN may be kept or said. */
export const withoutVin: (text: string) => string = core.of('vin', 'withoutVin');
