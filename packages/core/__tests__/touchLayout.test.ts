jest.mock(
  'react-native',
  () => ({ Dimensions: { get: () => ({ width: 1920, height: 1080, scale: 1, fontScale: 1 }) } }),
  { virtual: true },
);

import { edgeFor, posterColumns, windowClassFor } from '../src/touch/theme';

describe('windowClassFor', () => {
  it('follows the Material width breakpoints', () => {
    expect(windowClassFor(390)).toBe('compact'); // phone, portrait
    expect(windowClassFor(599)).toBe('compact');
    expect(windowClassFor(600)).toBe('medium'); // small tablet or folded-open foldable, portrait
    expect(windowClassFor(839)).toBe('medium');
    expect(windowClassFor(844)).toBe('expanded'); // phone on its side
    expect(windowClassFor(1280)).toBe('expanded'); // tablet, landscape
  });

  it('gives wider windows wider margins', () => {
    expect(edgeFor('compact')).toBeLessThan(edgeFor('medium'));
    expect(edgeFor('medium')).toBeLessThan(edgeFor('expanded'));
  });
});

describe('posterColumns', () => {
  it('keeps at least three posters across a phone', () => {
    expect(posterColumns(358)).toBe(3);
  });

  it('adds columns as the window widens, up to ten', () => {
    expect(posterColumns(800)).toBe(6);
    expect(posterColumns(1200)).toBe(9);
    expect(posterColumns(4000)).toBe(10);
  });
});
