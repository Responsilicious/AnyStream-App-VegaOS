/**
 * Touch gestures on the picture (docs/player-skip.md), as VLC, MX Player and most phone players do them:
 * a sideways drag seeks, a vertical drag on the left half sets brightness, on the right half volume. The
 * direction is decided once, when the finger has clearly moved, and holds until it lifts.
 */
export type DragKind = 'seek' | 'brightness' | 'volume';

/** Movement before a drag counts as one; a smaller wobble is a tap. */
export const DRAG_START = 12;
/** Vertical drags that start this close (as a share of the height) to the top or bottom are left to the system. */
export const EDGE_SHARE = 0.06;
/** A vertical drag over this share of the screen height moves a level from 0 to 100%. */
export const LEVEL_SPAN_SHARE = 0.75;

/**
 * What a drag is, once it has moved `dx`, `dy` from a start at (`x0`, `y0`) on a `width` × `height` screen.
 * Null while it is still too small to tell, or when it is a vertical drag from an edge.
 */
export function classifyDrag(dx: number, dy: number, x0: number, y0: number, width: number, height: number): DragKind | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax <= DRAG_START && ay <= DRAG_START) {
    return null;
  }
  if (ax > ay) {
    return 'seek';
  }
  if (height > 0 && (y0 < height * EDGE_SHARE || y0 > height * (1 - EDGE_SHARE))) {
    return null;
  }
  return x0 < width / 2 ? 'brightness' : 'volume';
}

/** The level after dragging `dy` (down is positive, so up raises it) from `start`, clamped to 0..1. */
export function dragLevel(start: number, dy: number, height: number): number {
  const span = height * LEVEL_SPAN_SHARE;
  if (span <= 0) {
    return start;
  }
  return Math.min(1, Math.max(0, start - dy / span));
}

/**
 * Brightness is drawn as a dark veil over the picture, which works on every platform without touching system
 * settings: 1 is the picture as it is, 0 the darkest the veil goes (never black, so the film stays visible).
 */
export const MAX_DIM = 0.85;
export function veilOpacity(brightness: number): number {
  return (1 - Math.min(1, Math.max(0, brightness))) * MAX_DIM;
}

/** A value that lasts for the app session, so the next episode keeps the viewer's volume and brightness. */
function sessionValue(initial: number) {
  let value = initial;
  return {
    get: () => value,
    set: (next: number) => {
      value = Math.min(1, Math.max(0, next));
    },
  };
}

export const sessionVolume = sessionValue(1);
export const sessionBrightness = sessionValue(1);

// ---- Taps (touch screens) ---------------------------------------------------------------------------------

/** Two taps this close together on the left or right third of the picture skip back or forward. */
export const DOUBLE_TAP_MS = 300;

export type TapSide = 'left' | 'middle' | 'right';

/** Which third of a `width`-wide picture a tap at `x` landed in. */
export function tapSide(x: number, width: number): TapSide {
  const third = width / 3;
  return x < third ? 'left' : x > 2 * third ? 'right' : 'middle';
}

/**
 * What a tap on the picture does on a touch screen. A single tap plays or pauses (and shows the controls). A
 * quick second tap on the same side third skips instead, so a tap on a side third `wait`s for
 * {@link DOUBLE_TAP_MS} before it pauses; a tap in the middle third pauses at once.
 */
export type TapAction = 'toggle' | 'wait' | 'skipBack' | 'skipForward';
export function touchTapAction(side: TapSide, previous: { at: number; side: TapSide } | null, now: number): TapAction {
  if (side !== 'middle' && previous && previous.side === side && now - previous.at < DOUBLE_TAP_MS) {
    return side === 'left' ? 'skipBack' : 'skipForward';
  }
  return side === 'middle' ? 'toggle' : 'wait';
}
