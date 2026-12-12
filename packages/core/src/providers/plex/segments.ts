import { cleanSegments } from '../segments';
import type { MediaSegment, SegmentKind } from '../types';
import type { PlexHttp } from './http';

/** A marker as Plex lists it with `includeMarkers=1`. Offsets are milliseconds. */
interface PlexMarker {
  type?: string;
  startTimeOffset?: number;
  endTimeOffset?: number;
}

/** Plex detects intros and credits (Plex Pass analysis); it has no recap marker. Commercials are ignored. */
const PLEX_KINDS: Record<string, SegmentKind> = {
  intro: 'intro',
  credits: 'credits',
};

/** Intro and credits markers for one title. Markers are a nicety: any failure means none. */
export async function fetchPlexSegments(http: PlexHttp, id: string, signal?: AbortSignal): Promise<MediaSegment[]> {
  try {
    const response = await http.get<{ MediaContainer?: { Metadata?: Array<{ Marker?: PlexMarker[] }> } }>(
      `/library/metadata/${encodeURIComponent(id)}`,
      { query: { includeMarkers: 1 }, signal },
    );
    const markers = response?.MediaContainer?.Metadata?.[0]?.Marker ?? [];
    const segments: MediaSegment[] = [];
    for (const marker of markers) {
      const kind = marker.type ? PLEX_KINDS[marker.type] : undefined;
      if (kind && typeof marker.startTimeOffset === 'number' && typeof marker.endTimeOffset === 'number') {
        segments.push({ kind, startMs: marker.startTimeOffset, endMs: marker.endTimeOffset });
      }
    }
    return cleanSegments(segments);
  } catch {
    return [];
  }
}
