import { UP_NEXT_FALLBACK_MS } from '../src/config';
import { classifyDrag, dragLevel, veilOpacity } from '../src/player/gestures';
import { currentRoute, playItem, playNext, type RouteStack } from '../src/navigation';
import { episodeCode, formatSeekDelta, nextEpisodeAfter, skipPromptAt, swipeSeekDelta } from '../src/player/skip';
import { JellyfinHttp } from '../src/providers/jellyfin/http';
import { fetchSegments } from '../src/providers/jellyfin/segments';
import { PlexHttp } from '../src/providers/plex/http';
import { fetchPlexSegments } from '../src/providers/plex/segments';
import { cleanSegments } from '../src/providers/segments';
import type { MediaItem, MediaSegment } from '../src/providers/types';
import { DEVICE, fakeFetch } from './helpers/fakes';

const MIN = 60000;
const DURATION = 45 * MIN;
const RECAP: MediaSegment = { kind: 'recap', startMs: 0, endMs: 60000 };
const INTRO: MediaSegment = { kind: 'intro', startMs: 90000, endMs: 150000 };
const CREDITS: MediaSegment = { kind: 'credits', startMs: DURATION - 2 * MIN, endMs: DURATION };

function episode(id: string, seasonIndex: number, index: number): MediaItem {
  return { id, title: `Episode ${id}`, kind: 'episode', resumeMs: 0, played: false, seasonIndex, index, seriesId: 'show' };
}

describe('skip prompts', () => {
  const segments = [RECAP, INTRO, CREDITS];

  it('offers Skip Recap and Skip Intro as separate buttons that jump to the end of their segment', () => {
    expect(skipPromptAt(segments, 10000, DURATION, true)).toMatchObject({ kind: 'skip', label: 'Skip Recap', targetMs: 60000 });
    expect(skipPromptAt(segments, 100000, DURATION, true)).toMatchObject({ kind: 'skip', label: 'Skip Intro', targetMs: 150000 });
    expect(skipPromptAt(segments, 70000, DURATION, true)).toBeNull();
  });

  it('hides a button in the last moments of its segment', () => {
    expect(skipPromptAt(segments, 149000, DURATION, true)).toBeNull();
  });

  it('turns closing credits into Up Next when there is a next episode, and Skip Credits when there is not', () => {
    expect(skipPromptAt(segments, DURATION - MIN, DURATION, true)).toEqual({ kind: 'upNext', startMs: CREDITS.startMs });
    expect(skipPromptAt(segments, DURATION - MIN, DURATION, false)).toMatchObject({ kind: 'skip', label: 'Skip Credits' });
  });

  it('keeps credits in the middle of a file as a plain Skip Credits', () => {
    const mid: MediaSegment = { kind: 'credits', startMs: 10 * MIN, endMs: 11 * MIN };
    expect(skipPromptAt([mid], 10.5 * MIN, DURATION, true)).toMatchObject({ kind: 'skip', label: 'Skip Credits', targetMs: 11 * MIN });
  });

  it('shows Up Next near the end when an episode has no credits marker', () => {
    expect(skipPromptAt([INTRO], DURATION - UP_NEXT_FALLBACK_MS - 5000, DURATION, true)).toBeNull();
    expect(skipPromptAt([INTRO], DURATION - 10000, DURATION, true)).toEqual({ kind: 'upNext', startMs: DURATION - UP_NEXT_FALLBACK_MS });
    expect(skipPromptAt([INTRO], DURATION - 10000, DURATION, false)).toBeNull();
  });
});

describe('next episode', () => {
  const list = [episode('s0e1', 0, 1), episode('a', 1, 1), episode('b', 1, 2), episode('sp', 0, 2), episode('c', 2, 1)];

  it('is the following episode, across seasons, skipping specials', () => {
    expect(nextEpisodeAfter(list, list[1])?.id).toBe('b');
    expect(nextEpisodeAfter(list, list[2])?.id).toBe('c');
    expect(nextEpisodeAfter(list, list[4])).toBeUndefined();
  });

  it('stays in the specials while watching specials', () => {
    expect(nextEpisodeAfter(list, list[0])?.id).toBe('a');
    expect(nextEpisodeAfter([list[0], list[3]], list[0])?.id).toBe('sp');
  });

  it('is unknown for an episode not in the list', () => {
    expect(nextEpisodeAfter(list, episode('x', 1, 9))).toBeUndefined();
  });

  it('labels episodes S1:E2', () => {
    expect(episodeCode(list[2])).toBe('S1:E2');
    expect(episodeCode({ ...list[2], index: undefined })).toBe('');
  });

  it('replaces the player in the stack, so Back still returns to the series page', () => {
    const series: MediaItem = { id: 'show', title: 'Show', kind: 'series', resumeMs: 0, played: false };
    let stack: RouteStack = [{ name: 'library', section: 'home' }, { name: 'series', item: series }];
    stack = playItem(stack, list[1]);
    stack = playNext(stack, list[2]);
    expect(stack).toHaveLength(3);
    expect(currentRoute(stack)).toEqual({ name: 'player', item: list[2] });
    expect(stack[1]).toMatchObject({ name: 'series', episodeId: 'b' });
  });
});

describe('swipe to seek', () => {
  it('moves in whole 10 s steps per stretch of drag, either way', () => {
    expect(swipeSeekDelta(40, 50, 10000)).toBe(0);
    expect(swipeSeekDelta(120, 50, 10000)).toBe(20000);
    expect(swipeSeekDelta(-160, 50, 10000)).toBe(-30000);
    expect(swipeSeekDelta(100, 0, 10000)).toBe(0);
  });

  it('labels the jump', () => {
    expect(formatSeekDelta(30000)).toBe('+30s');
    expect(formatSeekDelta(-80000)).toBe('−1:20');
  });
});

describe('cleanSegments', () => {
  it('drops empty, reversed and duplicate segments and sorts the rest', () => {
    expect(
      cleanSegments([CREDITS, { kind: 'intro', startMs: 5000, endMs: 5000 }, INTRO, INTRO, { kind: 'recap', startMs: 9000, endMs: 3000 }]),
    ).toEqual([INTRO, CREDITS]);
  });
});

describe('Jellyfin markers', () => {
  const ticks = (ms: number) => ms * 10000;

  it('reads /MediaSegments: Intro, Recap and Outro (credits); ignores other types', async () => {
    const { calls, fetchImpl } = fakeFetch(() => ({
      body: {
        Items: [
          { Type: 'Recap', StartTicks: ticks(0), EndTicks: ticks(60000) },
          { Type: 'Intro', StartTicks: ticks(90000), EndTicks: ticks(150000) },
          { Type: 'Preview', StartTicks: ticks(200000), EndTicks: ticks(260000) },
          { Type: 'Outro', StartTicks: ticks(CREDITS.startMs), EndTicks: ticks(DURATION) },
        ],
      },
    }));
    const http = new JellyfinHttp('https://jf.example', DEVICE, 'tok', fetchImpl);
    expect(await fetchSegments(http, 'u1', 'ep1')).toEqual([RECAP, INTRO, CREDITS]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jf.example/MediaSegments/ep1');
  });

  it("falls back to the Intro Skipper plugin's own endpoint on servers without /MediaSegments", async () => {
    const { calls, fetchImpl } = fakeFetch(call =>
      call.url.includes('/MediaSegments/')
        ? { status: 404 }
        : {
            body: {
              Introduction: { Valid: true, IntroStart: 90, IntroEnd: 150 },
              Credits: { Valid: false, IntroStart: 0, IntroEnd: 0 },
            },
          },
    );
    const http = new JellyfinHttp('https://jf.example', DEVICE, 'tok', fetchImpl);
    expect(await fetchSegments(http, 'u1', 'ep1')).toEqual([INTRO]);
    expect(calls[1].url).toBe('https://jf.example/Episode/ep1/IntroSkipperSegments');
  });

  it('means no markers when both answers fail', async () => {
    const { fetchImpl } = fakeFetch(() => 'throw');
    const http = new JellyfinHttp('https://jf.example', DEVICE, 'tok', fetchImpl);
    expect(await fetchSegments(http, 'u1', 'ep1')).toEqual([]);
  });

  it("reads Emby's intro and credits chapter markers", async () => {
    const { calls, fetchImpl } = fakeFetch(() => ({
      body: {
        RunTimeTicks: ticks(DURATION),
        Chapters: [
          { StartPositionTicks: ticks(0) },
          { StartPositionTicks: ticks(90000), MarkerType: 'IntroStart' },
          { StartPositionTicks: ticks(150000), MarkerType: 'IntroEnd' },
          { StartPositionTicks: ticks(CREDITS.startMs), MarkerType: 'CreditsStart' },
        ],
      },
    }));
    const http = new JellyfinHttp('https://emby.example', DEVICE, 'tok', fetchImpl, 'emby');
    expect(await fetchSegments(http, 'u1', 'ep1')).toEqual([INTRO, CREDITS]);
    expect(calls[0].url).toContain('/Users/u1/Items/ep1?Fields=Chapters');
  });
});

describe('Plex markers', () => {
  it('reads intro and credits markers from includeMarkers=1', async () => {
    const { calls, fetchImpl } = fakeFetch(() => ({
      body: {
        MediaContainer: {
          Metadata: [
            {
              ratingKey: '7',
              Marker: [
                { type: 'intro', startTimeOffset: 90000, endTimeOffset: 150000 },
                { type: 'commercial', startTimeOffset: 600000, endTimeOffset: 700000 },
                { type: 'credits', startTimeOffset: CREDITS.startMs, endTimeOffset: DURATION, final: true },
              ],
            },
          ],
        },
      },
    }));
    const http = new PlexHttp('http://plex.example:32400', DEVICE, 'tok', fetchImpl);
    expect(await fetchPlexSegments(http, '7')).toEqual([INTRO, CREDITS]);
    expect(calls[0].url).toContain('/library/metadata/7?includeMarkers=1');
  });

  it('means no markers when the server fails', async () => {
    const { fetchImpl } = fakeFetch(() => ({ status: 500 }));
    const http = new PlexHttp('http://plex.example:32400', DEVICE, 'tok', fetchImpl);
    expect(await fetchPlexSegments(http, '7')).toEqual([]);
  });
});

describe('brightness and volume swipes', () => {
  const W = 1000;
  const H = 500;

  it('waits until the finger has clearly moved', () => {
    expect(classifyDrag(5, -8, 100, 250, W, H)).toBeNull();
  });

  it('seeks on a sideways drag anywhere', () => {
    expect(classifyDrag(40, 10, 100, 250, W, H)).toBe('seek');
    expect(classifyDrag(-40, 10, 900, 250, W, H)).toBe('seek');
  });

  it('sets brightness on the left half and volume on the right half', () => {
    expect(classifyDrag(3, -40, 200, 250, W, H)).toBe('brightness');
    expect(classifyDrag(3, 40, 800, 250, W, H)).toBe('volume');
  });

  it('leaves vertical drags from the top or bottom edge to the system', () => {
    expect(classifyDrag(0, 40, 200, 10, W, H)).toBeNull();
    expect(classifyDrag(0, -40, 800, 495, W, H)).toBeNull();
  });

  it('moves the level with the drag: up raises it, three quarters of the height is the full range', () => {
    expect(dragLevel(0.5, -H * 0.375, H)).toBeCloseTo(1);
    expect(dragLevel(0.5, H * 0.1875, H)).toBeCloseTo(0.25);
    expect(dragLevel(0.9, -H, H)).toBe(1);
    expect(dragLevel(0.1, H, H)).toBe(0);
  });

  it('dims with a veil that never goes fully black', () => {
    expect(veilOpacity(1)).toBe(0);
    expect(veilOpacity(0)).toBeCloseTo(0.85);
  });
});
