import type { CSSProperties } from 'react';

/** How wide the letters of Barlow Condensed run, in parts of their height. */
const NARROW = /[iljtfrI1.,'’\- ]/;
const WIDE = /[mwMW@%]/;
const widthOf = (text: string) => [...text].reduce((sum, letter) => sum + (NARROW.test(letter) ? 0.27 : WIDE.test(letter) ? 0.66 : 0.45), 0);

/** Up to here a name goes on one line. Longer ones break between their words. */
const ONE_LINE = 5.4;

/** Tells the style sheet how large a name can be set, so "Rio" and "Grand Cherokee" both fill the column. */
export function fit(text: string): CSSProperties {
  const whole = widthOf(text);
  const oneLine = whole <= ONE_LINE;
  const longest = Math.max(...text.split(/\s+/).map(widthOf));
  return { '--ems': (oneLine ? whole : longest).toFixed(2), '--most': oneLine ? '6.5rem' : '4.25rem' } as CSSProperties;
}
