import type { Posture } from '../platform';

/**
 * Material window size classes by width, recomputed on rotation, folding and split screen (docs/android-app.md):
 * compact under 600 dp (phones upright), medium under 840 (small tablets, open foldables upright), expanded from
 * 840 (tablets, open foldables and phones on their side).
 */
export type WindowClass = 'compact' | 'medium' | 'expanded';

export function windowClassFor(width: number): WindowClass {
  if (width < 600) {
    return 'compact';
  }
  return width < 840 ? 'medium' : 'expanded';
}

/** Screen margin by window class. */
export function marginFor(cls: WindowClass): number {
  return cls === 'compact' ? 16 : 24;
}

/** Poster columns for a grid this wide: 3 on a phone upright, up to 8 on a tablet. */
export function posterColumns(width: number, cls: WindowClass): number {
  const min = cls === 'compact' ? 3 : cls === 'medium' ? 4 : 5;
  return Math.max(min, Math.min(8, Math.floor((width + 8) / 140)));
}

/** How the app navigates at this size: a bottom bar on compact, a rail on medium and expanded, a drawer from 1200. */
export type NavStyle = 'bar' | 'rail' | 'drawer';

export function navStyleFor(cls: WindowClass, width: number): NavStyle {
  if (cls === 'compact') {
    return 'bar';
  }
  return width >= 1200 ? 'drawer' : 'rail';
}

export interface LayoutInfo {
  cls: WindowClass;
  width: number;
  height: number;
  landscape: boolean;
  margin: number;
  nav: NavStyle;
  posture: Posture;
  /** Two panes side by side (list and detail): expanded windows, or a foldable held like a book. */
  twoPane: boolean;
}

export function layoutFor(width: number, height: number, posture: Posture): LayoutInfo {
  const cls = windowClassFor(width);
  return {
    cls,
    width,
    height,
    landscape: width > height,
    margin: marginFor(cls),
    nav: navStyleFor(cls, width),
    posture,
    twoPane: cls === 'expanded' || (posture.posture === 'book' && width >= 600),
  };
}
