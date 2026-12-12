import type { MediaSegment } from './types';

/** Shorter than this is a marking mistake, not a stretch worth a button. */
const MIN_SEGMENT_MS = 1000;

/** Drops unusable segments (empty, reversed, tiny), sorts by start and keeps one of each exact duplicate. */
export function cleanSegments(segments: MediaSegment[]): MediaSegment[] {
  const seen = new Set<string>();
  return segments
    .filter(s => Number.isFinite(s.startMs) && Number.isFinite(s.endMs) && s.startMs >= 0 && s.endMs - s.startMs >= MIN_SEGMENT_MS)
    .sort((a, b) => a.startMs - b.startMs)
    .filter(s => {
      const key = `${s.kind}:${s.startMs}:${s.endMs}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}
