import { Dimensions, useWindowDimensions } from 'react-native';

/** The design in docs/design.md is drawn at 1920 × 1080. */
export const DESIGN_WIDTH = 1920;

/** The design is 16:9; the height it was drawn at. */
export const DESIGN_HEIGHT = 1080;

/**
 * Layout units per design pixel for a window of this size. A 16:9 TV gives the same answer either way. A
 * wider window (a phone in landscape is about 20:9) is limited by its height so the 1080-high design still
 * fits top to bottom, and the extra width goes to rows and grids. Height 0 or unknown falls back to width.
 */
export function designScale(windowWidth: number, windowHeight = 0): number {
  if (windowWidth <= 0) {
    return 1;
  }
  const byWidth = windowWidth / DESIGN_WIDTH;
  return windowHeight > 0 ? Math.min(byWidth, windowHeight / DESIGN_HEIGHT) : byWidth;
}

/**
 * Read once: a TV window never changes size. On phones and tablets these TV-layout sizes are only used by the
 * screens that lock landscape (sign-in, server settings, the player; see src/touch/), so the scale assumes the
 * window's long side is its width whichever way the device is held at start-up. Every TV size goes through this.
 */
const SCALE = (() => {
  const { width, height } = Dimensions.get('window');
  return designScale(Math.max(width, height), Math.min(width, height));
})();

/**
 * Design pixels to layout units. Use it for every size, text included, so the screen keeps its proportions
 * whether the platform reports the window as 1920 wide, 960 (a 2x density) or anything else.
 */
export function px(designPx: number): number {
  return Math.max(1, Math.round(designPx * SCALE));
}

/** The same conversion as a hook, for sizes worked out inside a component. */
export function useScale(): (designPx: number) => number {
  const { width, height } = useWindowDimensions();
  const k = designScale(width, height);
  return designPx => Math.max(1, Math.round(designPx * k));
}

/** What the window reports, for the start-up log: the first thing to check when sizes look wrong. */
export function describeWindow(): string {
  const window = Dimensions.get('window');
  const screen = Dimensions.get('screen');
  return (
    `window ${window.width}x${window.height} scale ${window.scale} fontScale ${window.fontScale}; ` +
    `screen ${screen.width}x${screen.height}; design scale ${SCALE.toFixed(3)}`
  );
}
