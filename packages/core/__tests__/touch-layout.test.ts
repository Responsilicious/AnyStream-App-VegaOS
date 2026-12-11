import { isTouchUi } from '../src/touch/device';
import { posterColumns, t, wideColumns } from '../src/touch/theme';

describe('touch layout', () => {
  it('keeps the TV interface when no platform says otherwise', () => {
    expect(isTouchUi()).toBe(false);
  });

  it('fits about one poster per poster width, never fewer than three', () => {
    expect(posterColumns(200)).toBe(3);
    expect(posterColumns(360)).toBe(Math.max(3, Math.floor(360 / (t.poster.width + t.gap))));
    expect(posterColumns(1200)).toBeGreaterThan(posterColumns(600));
  });

  it('shows at least one wide card per row', () => {
    expect(wideColumns(100)).toBe(1);
    expect(wideColumns(1200)).toBeGreaterThanOrEqual(4);
  });
});
