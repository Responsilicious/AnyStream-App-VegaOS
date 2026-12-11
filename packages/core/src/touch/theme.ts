import { isTablet } from './device';

/**
 * The touch interface's sizes, in layout units (dp) rather than the TV's 1080p design pixels: text and targets
 * follow Material's phone sizes, a little larger on tablets. Colours are the TV app's (theme.ts), so the two
 * interfaces look like one product.
 */
const K = isTablet() ? 1.15 : 1;

const r = (n: number) => Math.round(n * K);

export const t = {
  /** Smallest comfortable touch target. */
  target: 48,
  margin: r(16),
  gap: r(12),
  radius: r(10),
  text: {
    hero: r(26),
    title: r(22),
    heading: r(18),
    body: r(15),
    small: r(13),
    tiny: r(11),
  },
  /** Poster cards in rows; grids size theirs to fill the width. */
  poster: { width: r(112), ratio: 1.5 },
  /** 16:9 cards for Continue Watching and Up Next. */
  wide: { width: r(240) },
  /** Bottom tab bar height, not counting the navigation bar inset. */
  tabBar: 58,
  /** Side rail width on wide screens. */
  rail: 84,
};

/** At this window width and over, navigation moves from the bottom tab bar to a rail on the left. */
export const RAIL_MIN_WIDTH = 820;

/** Grid columns for posters at a given content width: about one per poster width, never fewer than three. */
export function posterColumns(width: number): number {
  return Math.max(3, Math.floor(width / (t.poster.width + t.gap)));
}

/** Columns for 16:9 cards. */
export function wideColumns(width: number): number {
  return Math.max(1, Math.floor(width / (t.wide.width + t.gap)));
}
