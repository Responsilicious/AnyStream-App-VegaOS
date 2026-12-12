import { DOUBLE_TAP_MS, tapSide, touchTapAction } from '../src/player/gestures';

describe('taps on the picture (touch screens)', () => {
  it('splits the picture into thirds', () => {
    expect(tapSide(10, 900)).toBe('left');
    expect(tapSide(450, 900)).toBe('middle');
    expect(tapSide(890, 900)).toBe('right');
  });

  it('plays or pauses at once on a tap in the middle', () => {
    expect(touchTapAction('middle', null, 1000)).toBe('toggle');
    expect(touchTapAction('middle', { at: 950, side: 'middle' }, 1000)).toBe('toggle');
  });

  it('waits on a side tap, in case a second tap makes it a skip', () => {
    expect(touchTapAction('left', null, 1000)).toBe('wait');
    expect(touchTapAction('right', { at: 900, side: 'left' }, 1000)).toBe('wait');
  });

  it('skips on a quick second tap on the same side', () => {
    expect(touchTapAction('left', { at: 1000, side: 'left' }, 1000 + DOUBLE_TAP_MS - 1)).toBe('skipBack');
    expect(touchTapAction('right', { at: 1000, side: 'right' }, 1200)).toBe('skipForward');
  });

  it('treats a slow second tap as a new single tap', () => {
    expect(touchTapAction('right', { at: 1000, side: 'right' }, 1000 + DOUBLE_TAP_MS)).toBe('wait');
  });
});
