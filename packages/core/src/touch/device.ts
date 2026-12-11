import { useEffect, useState } from 'react';
import { Dimensions, useWindowDimensions } from 'react-native';
import { hasPlatform, platform, type Insets, type WindowMode } from '../platform';

/**
 * Phones and tablets get the touch interface in this folder; TVs, and any platform that says nothing about its
 * form factor (Vega), keep the 10-foot screens.
 */
export function isTouchUi(): boolean {
  if (!hasPlatform()) {
    return false;
  }
  const form = platform().formFactor;
  return form === 'phone' || form === 'tablet';
}

/**
 * Also answers before the platform is registered (module-level sizes are worked out at import, which happens
 * before the shell calls setPlatform): then a screen whose shorter side is 600 or more counts as a tablet.
 */
export function isTablet(): boolean {
  if (hasPlatform() && platform().formFactor) {
    return platform().formFactor === 'tablet';
  }
  const screen = Dimensions.get('screen');
  return Math.min(screen.width, screen.height) >= 600;
}

const ZERO: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

/** Sets the window mode while the calling screen is shown (no-op on TVs). */
export function useWindowMode(mode: WindowMode, enabled = true): void {
  useEffect(() => {
    if (enabled && isTouchUi()) {
      platform().systemUi?.setMode(mode);
    }
  }, [mode, enabled]);
}

/**
 * How far the system bars and cutout reach in, refreshed when the window changes size (rotation) and shortly
 * after, because the bars settle a moment after the window does.
 */
export function useInsets(): Insets {
  const { width, height } = useWindowDimensions();
  const [insets, setInsets] = useState<Insets>(ZERO);
  useEffect(() => {
    const ui = hasPlatform() ? platform().systemUi : undefined;
    if (!ui) {
      return undefined;
    }
    let live = true;
    const read = () =>
      ui.getInsets().then(
        next => {
          if (live) {
            setInsets(current =>
              current.top === next.top && current.bottom === next.bottom && current.left === next.left && current.right === next.right
                ? current
                : next,
            );
          }
        },
        () => undefined,
      );
    void read();
    const timers = [150, 500, 1200].map(ms => setTimeout(read, ms));
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
  }, [width, height]);
  return insets;
}

/** Layout width at launch, for sizes that only need a rough answer before the first layout. */
export function launchWidth(): number {
  return Dimensions.get('window').width;
}
