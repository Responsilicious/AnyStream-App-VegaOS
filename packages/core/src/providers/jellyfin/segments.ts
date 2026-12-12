import { ticksToMs } from '../../util/ticks';
import { cleanSegments } from '../segments';
import type { MediaSegment, SegmentKind } from '../types';
import type { JellyfinHttp } from './http';

/** Jellyfin 10.10+ `MediaSegmentDto`. Types the app has no button for (Preview, Commercial, Unknown) are ignored. */
interface JellyfinSegment {
  Type?: string;
  StartTicks?: number;
  EndTicks?: number;
}

const JELLYFIN_KINDS: Record<string, SegmentKind> = {
  Intro: 'intro',
  Recap: 'recap',
  Outro: 'credits',
};

/** One entry of the Intro Skipper plugin's own endpoint (servers older than 10.10). Times are seconds. */
interface SkipperSegment {
  Valid?: boolean;
  IntroStart?: number;
  IntroEnd?: number;
  Start?: number;
  End?: number;
}

const SKIPPER_KINDS: Record<string, SegmentKind> = {
  Introduction: 'intro',
  Intro: 'intro',
  Recap: 'recap',
  Credits: 'credits',
  Outro: 'credits',
};

/** Emby marks intros and credits as chapters with a `MarkerType`. */
interface EmbyChapter {
  StartPositionTicks?: number;
  MarkerType?: string;
}

/**
 * Intro, recap and credits markers for one title. Jellyfin 10.10+ serves them at `/MediaSegments` (filled by
 * the Intro Skipper plugin, or any other segment provider); older servers with that plugin answer at its own
 * endpoint instead. Emby puts them in the item's chapters. Markers are a nicety: every failure means none.
 */
export async function fetchSegments(http: JellyfinHttp, userId: string, itemId: string, signal?: AbortSignal): Promise<MediaSegment[]> {
  if (http.dialect === 'emby') {
    return attempt(() => fetchEmbyMarkers(http, userId, itemId, signal));
  }
  const native = await attempt(() => fetchMediaSegments(http, itemId, signal));
  if (native.length > 0 || signal?.aborted) {
    return native;
  }
  return attempt(() => fetchSkipperSegments(http, itemId, signal));
}

async function attempt(fn: () => Promise<MediaSegment[]>): Promise<MediaSegment[]> {
  try {
    return cleanSegments(await fn());
  } catch {
    return [];
  }
}

async function fetchMediaSegments(http: JellyfinHttp, itemId: string, signal?: AbortSignal): Promise<MediaSegment[]> {
  const response = await http.get<{ Items?: JellyfinSegment[] }>(`/MediaSegments/${encodeURIComponent(itemId)}`, { signal });
  const segments: MediaSegment[] = [];
  for (const raw of response?.Items ?? []) {
    const kind = raw.Type ? JELLYFIN_KINDS[raw.Type] : undefined;
    if (kind) {
      segments.push({ kind, startMs: ticksToMs(raw.StartTicks), endMs: ticksToMs(raw.EndTicks) });
    }
  }
  return segments;
}

async function fetchSkipperSegments(http: JellyfinHttp, itemId: string, signal?: AbortSignal): Promise<MediaSegment[]> {
  const response = await http.get<Record<string, SkipperSegment | undefined>>(
    `/Episode/${encodeURIComponent(itemId)}/IntroSkipperSegments`,
    { signal },
  );
  const segments: MediaSegment[] = [];
  for (const [key, raw] of Object.entries(response ?? {})) {
    const kind = SKIPPER_KINDS[key];
    if (!kind || !raw || raw.Valid === false) {
      continue;
    }
    const start = raw.IntroStart ?? raw.Start;
    const end = raw.IntroEnd ?? raw.End;
    if (typeof start === 'number' && typeof end === 'number') {
      segments.push({ kind, startMs: Math.round(start * 1000), endMs: Math.round(end * 1000) });
    }
  }
  return segments;
}

async function fetchEmbyMarkers(http: JellyfinHttp, userId: string, itemId: string, signal?: AbortSignal): Promise<MediaSegment[]> {
  const raw = await http.get<{ Chapters?: EmbyChapter[]; RunTimeTicks?: number }>(`/Users/${userId}/Items/${itemId}`, {
    query: { Fields: 'Chapters' },
    signal,
  });
  const at = (type: string) => raw?.Chapters?.find(c => c.MarkerType === type)?.StartPositionTicks;
  const segments: MediaSegment[] = [];
  const introStart = at('IntroStart');
  const introEnd = at('IntroEnd');
  if (introEnd !== undefined) {
    segments.push({ kind: 'intro', startMs: ticksToMs(introStart ?? 0), endMs: ticksToMs(introEnd) });
  }
  const creditsStart = at('CreditsStart');
  if (creditsStart !== undefined && raw?.RunTimeTicks) {
    segments.push({ kind: 'credits', startMs: ticksToMs(creditsStart), endMs: ticksToMs(raw.RunTimeTicks) });
  }
  return segments;
}
