import { colors } from '../theme';

/**
 * The phone and tablet interface (docs/touch-ui.md). Sizes are plain layout units (dp), not the TV's 1080p
 * design pixels: a phone already reports its window in dp, so nothing is scaled.
 */
export const touchColors = {
  ...colors,
  surfaceRaised: '#1E2A3D',
  bar: '#111827',
  border: 'rgba(184,195,211,0.16)',
  borderStrong: 'rgba(184,195,211,0.32)',
  accentSoft: 'rgba(103,216,239,0.16)',
  scrim: 'rgba(11,16,27,0.6)',
};

export const touchType = {
  display: 28,
  title: 22,
  heading: 17,
  body: 14,
  caption: 12,
  label: 11,
};

/** Minimum touch target (Material and Apple guidance). */
export const TOUCH_TARGET = 44;

/** Side margin of the content column by window class. */
export function edgeFor(cls: WindowClass): number {
  return cls === 'compact' ? 16 : cls === 'medium' ? 20 : 32;
}

export type WindowClass = 'compact' | 'medium' | 'expanded';

/**
 * Material window size classes by width: compact under 600 (phones in portrait), medium under 840 (phones on
 * their side, small tablets and folded-open foldables in portrait), expanded from 840 (tablets in landscape,
 * open foldables on their side).
 */
export function windowClassFor(width: number): WindowClass {
  if (width < 600) {
    return 'compact';
  }
  return width < 840 ? 'medium' : 'expanded';
}

/** Poster columns for a grid of this width: posters about 110–150 wide with 12 between. */
export function posterColumns(width: number): number {
  return Math.max(3, Math.min(10, Math.floor((width + 12) / 132)));
}
