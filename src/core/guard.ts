/**
 * Everything Glovebox is able to send. A command that is not on these lists is
 * refused before it reaches the adapter, so no bug can clear codes, run a test
 * or write to a car.
 */

/** Adapter setup. Nothing here goes out to the car. */
const ADAPTER = /^AT(Z|I|D|WS|PC|RV|DPN|E0|L0|S1|H1|AT[012]|ST[0-9A-F]{2}|SP[0-9A])$/;

/** Classic OBD-II: live data, freeze frame, the three code lists, car information. */
const CLASSIC = /^(01[0-9A-F]{2}|02[0-9A-F]{2}00|03|07|0A|09[0-9A-F]{2})$/;

/** The newer standard (SAE J1979-2): the same data as identifiers, and the code lists. */
const NEWER = /^(22F[458][0-9A-F]{2}|194233(08|04)(FF|02)|195533)$/;

export function isReadOnly(command: string): boolean {
  return ADAPTER.test(command) || CLASSIC.test(command) || NEWER.test(command);
}

export function assertReadOnly(command: string): void {
  if (!isReadOnly(command)) {
    throw new Error(`Glovebox only reads from cars, so it refused to send "${command}".`);
  }
}
