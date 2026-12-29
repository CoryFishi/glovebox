import { core } from './core.ts';

export interface QrCode {
  /** Width and height in squares, with the light edge. The SVG gets the viewBox `0 0 size size`. */
  size: number;
  /** The dark squares, as the `d` of one path. */
  path: string;
}
/**
 * The code a phone's camera reads an address from. Draw it dark on a light ground in dark mode too, with the edge that
 * comes along, because phones read nothing else reliably. `shape-rendering="crispEdges"` keeps the squares together.
 */
export const qrCode: (address: string) => QrCode = core.of('qr', 'qrCode');
