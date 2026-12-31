import { layoutFor, navStyleFor, posterColumns, windowClassFor } from '../src/mobile/adaptive';
import { DEFAULT_SETTINGS, bitrateFor, parseSettings } from '../src/mobile/settings';
import type { Posture } from '../src/platform';

const FLAT: Posture = { posture: 'flat', separating: false, hingeStart: 0, hingeEnd: 0 };

describe('mobile window classes', () => {
  test('compact, medium and expanded by width', () => {
    expect(windowClassFor(412)).toBe('compact');
    expect(windowClassFor(600)).toBe('medium');
    expect(windowClassFor(839)).toBe('medium');
    expect(windowClassFor(840)).toBe('expanded');
  });

  test('navigation: bar on phones, rail on tablets, drawer on wide windows', () => {
    expect(navStyleFor('compact', 412)).toBe('bar');
    expect(navStyleFor('medium', 700)).toBe('rail');
    expect(navStyleFor('expanded', 1000)).toBe('rail');
    expect(navStyleFor('expanded', 1280)).toBe('drawer');
  });

  test('poster columns: at least 3 on a phone, at most 8', () => {
    expect(posterColumns(380, 'compact')).toBe(3);
    expect(posterColumns(700, 'medium')).toBe(5);
    expect(posterColumns(2400, 'expanded')).toBe(8);
  });

  test('two panes on expanded windows and on a foldable held like a book', () => {
    expect(layoutFor(412, 915, FLAT).twoPane).toBe(false);
    expect(layoutFor(915, 412, FLAT).twoPane).toBe(true);
    expect(layoutFor(700, 840, { ...FLAT, posture: 'book', separating: true, hingeStart: 350, hingeEnd: 350 }).twoPane).toBe(true);
    expect(layoutFor(700, 840, FLAT).twoPane).toBe(false);
  });
});

describe('mobile settings', () => {
  test('missing or broken settings fall back to the defaults', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS);
  });

  test('saved values are kept, wrong types are ignored', () => {
    const parsed = parseSettings(JSON.stringify({ backgroundAudio: true, skipSeconds: 30, theme: 7 }));
    expect(parsed.backgroundAudio).toBe(true);
    expect(parsed.skipSeconds).toBe(30);
    expect(parsed.theme).toBe(DEFAULT_SETTINGS.theme);
  });

  test('quality caps', () => {
    expect(bitrateFor('auto')).toBeUndefined();
    expect(bitrateFor('original')).toBeUndefined();
    expect(bitrateFor('720')).toBe(4_000_000);
  });
});
