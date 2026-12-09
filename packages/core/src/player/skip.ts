import { FINAL_CREDITS_SLACK_MS, UP_NEXT_FALLBACK_MS } from '../config';
import type { MediaItem, MediaSegment } from '../providers/types';

/**
 * What the player offers at the current position (docs/player-skip.md):
 * - `skip`: a Skip Intro, Skip Recap or Skip Credits button that jumps to `targetMs`.
 * - `upNext`: the closing credits of an episode that has a next one. Skip Credits and Up Next are one thing: a
 *   card with the next episode, a countdown and Play now.
 */
export type SkipPrompt =
  | { kind: 'skip'; label: string; segment: MediaSegment; targetMs: number }
  | { kind: 'upNext'; startMs: number };

const LABELS: Record<MediaSegment['kind'], string> = {
  intro: 'Skip Intro',
  recap: 'Skip Recap',
  credits: 'Skip Credits',
};

/** The button goes away this close to a segment's end: by the time it is pressed there is nothing left to skip. */
const HIDE_BEFORE_END_MS = 1500;

/** True for a credits segment that runs to (nearly) the end of the file, as opposed to credits mid-way. */
export function isFinalCredits(segment: MediaSegment, durationMs: number): boolean {
  return segment.kind === 'credits' && durationMs > 0 && segment.endMs >= durationMs - FINAL_CREDITS_SLACK_MS;
}

export function skipPromptAt(
  segments: MediaSegment[],
  positionMs: number,
  durationMs: number,
  hasNext: boolean,
): SkipPrompt | null {
  const segment = segments.find(s => positionMs >= s.startMs && positionMs < s.endMs - HIDE_BEFORE_END_MS);
  if (segment) {
    if (hasNext && isFinalCredits(segment, durationMs)) {
      return { kind: 'upNext', startMs: segment.startMs };
    }
    return { kind: 'skip', label: LABELS[segment.kind], segment, targetMs: segment.endMs };
  }
  // No credits marker: Up Next still shows near the end, as other players do.
  const hasFinalCredits = segments.some(s => isFinalCredits(s, durationMs));
  if (hasNext && !hasFinalCredits && durationMs > UP_NEXT_FALLBACK_MS * 2) {
    const startMs = durationMs - UP_NEXT_FALLBACK_MS;
    if (positionMs >= startMs) {
      return { kind: 'upNext', startMs };
    }
  }
  return null;
}

/**
 * The episode after `current` in a series' episode list (seasons in order). Specials (season 0) are skipped
 * unless the viewer is watching specials, and nothing comes after the last episode.
 */
export function nextEpisodeAfter(episodes: MediaItem[], current: MediaItem): MediaItem | undefined {
  const at = episodes.findIndex(e => e.id === current.id);
  if (at < 0) {
    return undefined;
  }
  const inSpecials = (episodes[at].seasonIndex ?? current.seasonIndex) === 0;
  return episodes.slice(at + 1).find(e => inSpecials || e.seasonIndex !== 0);
}

/** "S2:E5", or "" when the numbers are unknown. */
export function episodeCode(item: MediaItem): string {
  if (item.seasonIndex === undefined || item.index === undefined) {
    return '';
  }
  return `S${item.seasonIndex}:E${item.index}`;
}

/**
 * Swipe to seek: how far a horizontal drag of `dx` layout units moves, in whole steps (so the preview moves in
 * the same 10 s jumps as the remote). `stepWidth` is the drag length of one step, in the same units.
 */
export function swipeSeekDelta(dx: number, stepWidth: number, stepMs: number): number {
  if (stepWidth <= 0) {
    return 0;
  }
  const steps = Math.trunc(dx / stepWidth);
  return steps === 0 ? 0 : steps * stepMs;
}

/** "+30s", "−1:20" for the seek preview. */
export function formatSeekDelta(deltaMs: number): string {
  const sign = deltaMs < 0 ? '−' : '+';
  const total = Math.round(Math.abs(deltaMs) / 1000);
  if (total < 60) {
    return `${sign}${total}s`;
  }
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${sign}${m}:${s < 10 ? '0' : ''}${s}`;
}
