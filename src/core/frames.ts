import { core } from './core.ts';

/** What one of the car's computers said, put back together from its lines. */
export interface Answer {
  /** '7E8' on 11-bit cars, the last two digits of the address ('10') on all others. */
  computer: string;
  data: number[];
}
export interface Reply {
  answers: Answer[];
  /** Part of a message was lost or garbled, so asking again is worthwhile. */
  damaged: boolean;
}
/**
 * Turns the adapter's lines into messages. Expects headers to be switched on.
 * `protocol` is the adapter's own number for it: 6 and 8 are CAN with short
 * addresses, 7 and 9 CAN with long ones, 1 to 5 are the older systems.
 */
export const parseReply: (lines: string[], protocol: string) => Reply = core.of('frames', 'parseReply');
export const toBytes: (hex: string) => number[] = core.of('frames', 'toBytes');
export const toHex: (byte: number) => string = core.of('frames', 'toHex');
