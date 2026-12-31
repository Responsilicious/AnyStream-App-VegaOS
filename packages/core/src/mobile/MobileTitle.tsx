import type { ComponentType, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { platform, useSafeInsets } from '../platform';
import { describeError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider, MediaVersion, StartChoice, TrackSelection } from '../providers/types';
import {
  canStartAgain,
  episodePrimary,
  episodeStatus,
  episodesOfSeason,
  hasTrackChoices,
  initialEpisode,
  moviePrimary,
  NO_PREFERENCE,
  progressOf,
  seasonTabs,
  selectionFor,
  startChoice,
  trackSummary,
  updatePreference,
  type TrackPreference,
} from '../titlePage';
import { useBack } from '../useBack';
import { episodeLabel, formatRuntimeCompact, formatTimeLeft } from '../util/format';
import { Icon, type IconName } from './Icon';
import { useLayout } from './layout';
import { radius, space, TARGET, useTheme } from './theme';
import { Artwork, Btn, Chip, Empty, IconBtn, PosterCard, Progress, SectionHeader, Sheet, Shelf, Skeleton, TopBar, Txt } from './ui';

interface Props {
  provider: MediaProvider;
  /** A movie, or a series (an episode card opens its series with that episode chosen). */
  item: MediaItem;
  entryEpisodeId?: string;
  /** `choice` carries the version and tracks picked on this page, when they differ from the defaults. */
  onPlay: (item: MediaItem, choice?: StartChoice) => void;
  onOpen: (item: MediaItem) => void;
  /** Back on a pushed page; Close in the pane beside a grid; none when there is nothing to leave to. */
  onBack?: () => void;
  backIcon?: 'back' | 'close';
  /** "Also on Office" when another server has this title. */
  alsoOn?: { label: string; onPress: () => void };
  /** Shown in the detail pane of a two-pane layout: no edge-to-edge artwork under the status bar. */
  inPane?: boolean;
}

/** Wider than this (the page's own width, so a pane counts as itself), the poster sits beside the information. */
const SIDE_BY_SIDE = 600;
/** Overviews longer than this get a More link; shorter ones fit in three lines anyway. */
const LONG_OVERVIEW = 160;

/**
 * The title page for a movie or a series (docs/android-app.md). On a phone: the backdrop edge to edge, the title,
 * the one button that says what it will play, quick actions, the synopsis and people, then the episodes by
 * season and More like this. On wider windows and panes the poster sits beside the information.
 */
export function MobileTitle({ provider, item, entryEpisodeId, onPlay, onOpen, onBack, backIcon = 'back', alsoOn, inPane }: Props) {
  const { c } = useTheme();
  const insets = useSafeInsets();
  const layout = useLayout();
  const isSeries = item.kind === 'series' || item.kind === 'season';
  const seriesId = item.kind === 'season' && item.seriesId ? item.seriesId : item.id;

  const [width, setWidth] = useState(layout.width);
  const [full, setFull] = useState<MediaItem>(item);
  const [loaded, setLoaded] = useState(false);
  const [episodes, setEpisodes] = useState<MediaItem[] | null>(isSeries ? null : []);
  const [similar, setSimilar] = useState<MediaItem[]>([]);
  const [season, setSeason] = useState<number | null>(null);
  const [currentId, setCurrentId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MediaItem | null>(null);
  const [tracksOpen, setTracksOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [versions, setVersions] = useState<MediaVersion[]>([]);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [selection, setSelection] = useState<TrackSelection>({ subtitleIndex: -1 });
  // Kept by language for the whole visit, so each episode starts with the same audio and subtitles.
  const preference = useRef<TrackPreference>(NO_PREFERENCE);

  useBack(() => {
    if (menu) {
      setMenu(null);
      setActionError(null);
      return true;
    }
    if (tracksOpen) {
      setTracksOpen(false);
      return true;
    }
    return false;
  });

  const shownId = useRef(seriesId);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    if (shownId.current !== seriesId) {
      // A new title starts afresh: nothing carried over from the last one.
      shownId.current = seriesId;
      setFull(item);
      setLoaded(false);
      setEpisodes(isSeries ? null : []);
      setSimilar([]);
      setSeason(null);
      setCurrentId(undefined);
      setExpanded(false);
      preference.current = NO_PREFERENCE;
    }
    (async () => {
      try {
        const [detail, eps] = await Promise.all([provider.getItem(seriesId), isSeries ? provider.getEpisodes(seriesId) : Promise.resolve([])]);
        if (cancelled) {
          return;
        }
        setFull(detail);
        setLoaded(true);
        if (isSeries) {
          setEpisodes(eps);
          const start = initialEpisode(eps, entryEpisodeId);
          setCurrentId(start?.id);
          setSeason(s => s ?? start?.seasonIndex ?? seasonTabs(eps)[0]?.season ?? 1);
        }
      } catch (e) {
        if (!cancelled) {
          setError(describeError(e));
        }
      }
    })();
    provider.getSimilar(seriesId).then(
      found => !cancelled && setSimilar(found),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
    // `item` is only the stub shown while loading; the title it names is `seriesId`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, seriesId, isSeries, entryEpisodeId, attempt]);

  const current = useMemo(() => episodes?.find(e => e.id === currentId), [episodes, currentId]);
  const target = isSeries ? current : loaded ? full : undefined;
  const targetId = target?.id;

  // Each movie and episode is its own file with its own versions and tracks.
  useEffect(() => {
    let cancelled = false;
    setVersions([]);
    setVersionId(null);
    setSelection({ subtitleIndex: -1 });
    if (!targetId) {
      return undefined;
    }
    provider
      .getVersions(targetId)
      .then(found => {
        if (!cancelled && found.length > 0) {
          setVersions(found);
          setVersionId(found[0].id);
          setSelection(selectionFor(found[0], preference.current));
        }
      })
      .catch(() => {
        // Without versions the title plays the server's defaults and the page offers no track choices.
      });
    return () => {
      cancelled = true;
    };
  }, [provider, targetId]);

  const version = versions.find(v => v.id === versionId) ?? versions[0];
  const choice = startChoice(version, versions, selection);

  const refresh = useCallback(() => setAttempt(n => n + 1), []);

  const chooseVersion = (next: MediaVersion) => {
    setVersionId(next.id);
    // Track numbers belong to one file, so a new version starts from the remembered languages.
    setSelection(selectionFor(next, preference.current));
  };

  const chooseTracks = (change: Partial<TrackSelection>) => {
    preference.current = updatePreference(preference.current, version, change);
    setSelection(s => ({ ...s, ...change }));
  };

  // Another episode is another file: look up its tracks so it plays with the same languages.
  const playEpisode = async (episode: MediaItem, fromStart = false) => {
    const start = fromStart ? { ...episode, resumeMs: 0 } : episode;
    if (episode.id === targetId) {
      onPlay(start, choice);
      return;
    }
    try {
      const found = await provider.getVersions(episode.id);
      onPlay(start, found.length > 0 ? startChoice(found[0], found, selectionFor(found[0], preference.current)) : undefined);
    } catch {
      onPlay(start);
    }
  };

  const setWatched = async (which: MediaItem, played: boolean) => {
    if (busy) {
      return;
    }
    setActionError(null);
    setBusy(true);
    try {
      await provider.setPlayed(which.id, played);
      setMenu(null);
      if (which.id === full.id) {
        // Watched clears the saved position on the server; mirror that straight away.
        setFull(f => ({ ...f, played, resumeMs: 0 }));
      }
      if (isSeries) {
        refresh();
      }
    } catch (e) {
      setActionError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async () => {
    setActionError(null);
    const next = !full.favorite;
    setFull(f => ({ ...f, favorite: next }));
    try {
      await provider.setFavorite(full.id, next);
    } catch (e) {
      setFull(f => ({ ...f, favorite: !next }));
      setActionError(describeError(e));
    }
  };

  const share = () => {
    const text = full.year ? `${full.title} (${full.year})` : full.title;
    Share.share({ message: text, title: full.title }).catch(() => undefined);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) {
      setWidth(w);
    }
  };

  const wide = width >= SIDE_BY_SIDE && (inPane || layout.cls !== 'compact');
  const margin = width >= SIDE_BY_SIDE ? 24 : 16;
  const closeLabel = backIcon === 'close' ? 'Close' : 'Back';
  const CastButton = (platform() as unknown as { CastButton?: ComponentType<Record<string, unknown>> }).CastButton;
  const cast = CastButton ? (
    <View style={[styles.castBox, { backgroundColor: wide ? 'transparent' : 'rgba(0,0,0,0.45)' }]} accessibilityLabel="Cast">
      <CastButton style={{ width: 24, height: 24 }} tintColor={wide ? (c.text as string) : '#FFFFFF'} />
    </View>
  ) : null;

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <TopBar onBack={onBack} backIcon={backIcon} padTop={!inPane} right={cast} />
        <Empty icon="info" title={`Couldn't load ${item.title}`} body={error} action="Try again" onAction={refresh} />
      </View>
    );
  }

  const primary = isSeries ? (current ? episodePrimary(current) : undefined) : loaded ? moviePrimary(full) : undefined;
  const tabs = episodes ? seasonTabs(episodes) : [];
  const list = episodes && season !== null ? episodesOfSeason(episodes, season) : [];
  const runtimeMs = !isSeries && version?.runtimeMs ? version.runtimeMs : full.runtimeMs;
  const seasons = tabs.filter(t => t.season !== 0).length;
  const meta = [
    full.year ? String(full.year) : '',
    full.officialRating ?? '',
    isSeries ? (seasons > 0 ? (seasons === 1 ? '1 season' : `${seasons} seasons`) : '') : formatRuntimeCompact(runtimeMs),
    full.communityRating ? `★ ${full.communityRating.toFixed(1)}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  const genres = (full.genres ?? []).slice(0, 4).join(', ');
  const progress = target ? progressOf(target) : 0;
  const posterWidth = layout.cls === 'compact' ? 112 : 132;
  const thumbWidth = width >= SIDE_BY_SIDE ? 192 : 136;

  const playPrimary = () => {
    if (target && primary) {
      onPlay(primary.kind === 'replay' ? { ...target, resumeMs: 0 } : target, choice);
    }
  };

  const actions = (
    <View style={styles.actions}>
      {target && canStartAgain(target) ? (
        <Action icon="rotate" label="Start again" onPress={() => onPlay({ ...target, resumeMs: 0 }, choice)} />
      ) : null}
      <Action icon="check" label="Watched" a11y={full.played ? 'Mark unwatched' : 'Mark watched'} selected={!!full.played} disabled={busy || !loaded} onPress={() => void setWatched(full, !full.played)} />
      <Action icon="heart" label="Favourite" a11y={full.favorite ? 'Remove from favourites' : 'Add to favourites'} selected={!!full.favorite} disabled={!loaded} onPress={() => void toggleFavorite()} />
      <Action icon="share" label="Share" onPress={share} />
      {hasTrackChoices(version) || versions.length > 1 ? (
        <Action icon="captions" label="Audio & subtitles" a11y={`Audio and subtitles: ${trackSummary(version, selection)}`} onPress={() => setTracksOpen(true)} />
      ) : null}
    </View>
  );

  const info = (
    <View style={{ gap: space.s }}>
      <Txt variant="headline" style={{ marginTop: wide ? 0 : space.xs }}>
        {full.title}
      </Txt>
      {meta ? (
        <Txt variant="bodySmall" color={c.textMuted}>
          {meta}
        </Txt>
      ) : null}
      {genres ? (
        <Txt variant="labelSmall" color={c.textFaint} lines={1}>
          {genres}
        </Txt>
      ) : null}
      {version && version.badges.length > 0 ? (
        <View style={styles.badges}>
          {version.badges.map(b => (
            <View key={b} style={[styles.badge, { borderColor: c.outlineStrong }]}>
              <Txt variant="labelSmall" color={c.textMuted}>
                {b}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}

      {target && primary ? (
        <View style={{ marginTop: space.s, gap: space.s }}>
          <Btn icon="play" label={primary.label} onPress={playPrimary} style={wide ? { alignSelf: 'flex-start', minWidth: 240 } : undefined} />
          {progress > 0 ? (
            <View style={styles.progressRow}>
              <Progress value={progress} style={{ flex: 1 }} />
              <Txt variant="labelSmall" color={c.textMuted}>
                {formatTimeLeft(target)}
              </Txt>
            </View>
          ) : null}
        </View>
      ) : !loaded || (isSeries && episodes === null) ? (
        <Skeleton width={wide ? 240 : '100%'} height={TARGET} rounded={radius.pill} style={{ marginTop: space.s }} />
      ) : null}

      {actions}
      {alsoOn ? <Btn kind="outlined" icon="server" label={alsoOn.label} onPress={alsoOn.onPress} style={{ alignSelf: wide ? 'flex-start' : 'stretch' }} /> : null}
      {actionError && !menu ? (
        <Txt variant="bodySmall" color={c.error}>
          {actionError}
        </Txt>
      ) : null}

      {full.overview ? (
        <View style={{ marginTop: space.s }}>
          <Txt variant="body" color={c.textMuted} lines={expanded ? undefined : 3}>
            {full.overview}
          </Txt>
          {full.overview.length > LONG_OVERVIEW ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={expanded ? 'Show less of the overview' : 'Show more of the overview'}
              onPress={() => setExpanded(x => !x)}
              hitSlop={8}
              style={styles.more}>
              <Txt variant="label" color={c.accent}>
                {expanded ? 'Less' : 'More'}
              </Txt>
            </Pressable>
          ) : null}
        </View>
      ) : !loaded ? (
        <View style={{ gap: space.s, marginTop: space.s }}>
          <Skeleton width="100%" height={14} rounded={4} />
          <Skeleton width="92%" height={14} rounded={4} />
          <Skeleton width="60%" height={14} rounded={4} />
        </View>
      ) : null}
      {full.cast && full.cast.length > 0 ? <Fact label="Cast" value={full.cast.slice(0, 8).join(', ')} /> : null}
      {full.directors && full.directors.length > 0 ? (
        <Fact label={full.directors.length > 1 ? 'Directors' : 'Director'} value={full.directors.slice(0, 3).join(', ')} />
      ) : null}
    </View>
  );

  const backdropUri = full.backdropUrl ?? full.landscapeUrl ?? item.backdropUrl ?? item.landscapeUrl;
  const header = wide ? (
    <>
      <TopBar onBack={onBack} backIcon={backIcon} padTop={!inPane} right={cast} />
      <View style={[styles.sideRow, { paddingHorizontal: margin }]}>
        <Artwork
          uri={full.posterUrl ?? item.posterUrl}
          title={full.title}
          style={{ width: Math.min(280, Math.max(160, Math.round(width * 0.3))), aspectRatio: 2 / 3 }}
        />
        <View style={{ flex: 1 }}>{info}</View>
      </View>
    </>
  ) : (
    <>
      <View>
        <Artwork uri={backdropUri} title={full.title} rounded={0} style={{ width: '100%', aspectRatio: 16 / 9 }} />
        {/* A soft fade into the page, built from stacked bands so it needs no gradient module. */}
        <View style={styles.fade} pointerEvents="none">
          {[0.15, 0.35, 0.6, 0.85].map(o => (
            <View key={o} style={{ flex: 1, backgroundColor: c.background, opacity: o }} />
          ))}
        </View>
        <View style={[styles.topRow, { top: (inPane ? 0 : insets.top) + space.s, paddingHorizontal: space.s }]}>
          {onBack ? <IconBtn icon={backIcon} label={closeLabel} tone="scrim" onPress={onBack} /> : <View />}
          {cast}
        </View>
      </View>
      <View style={{ paddingHorizontal: margin, marginTop: -space.xl }}>{info}</View>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} onLayout={onLayout}>
      <ScrollView contentContainerStyle={{ paddingBottom: (inPane ? 0 : insets.bottom) + space.xxl }}>
        {header}

        {isSeries ? (
          <View style={{ marginTop: space.l }}>
            <SectionHeader title="Episodes" margin={margin} />
            {episodes === null ? (
              <View style={{ paddingHorizontal: margin, gap: space.m, marginTop: space.s }}>
                {[0, 1, 2].map(n => (
                  <View key={n} style={styles.episode}>
                    <Skeleton width={thumbWidth} height={Math.round((thumbWidth * 9) / 16)} rounded={radius.s} />
                    <View style={{ flex: 1, gap: space.s }}>
                      <Skeleton width="80%" height={14} rounded={4} />
                      <Skeleton width="40%" height={12} rounded={4} />
                    </View>
                  </View>
                ))}
              </View>
            ) : episodes.length === 0 ? (
              <Txt variant="bodySmall" color={c.textMuted} style={{ paddingHorizontal: margin }}>
                No episodes found for this series.
              </Txt>
            ) : (
              <>
                {tabs.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: margin, gap: space.s }}>
                    {tabs.map(tab => (
                      <Chip key={tab.season} label={tab.label} selected={tab.season === season} onPress={() => setSeason(tab.season)} />
                    ))}
                  </ScrollView>
                ) : null}
                <View style={{ paddingHorizontal: margin, marginTop: space.s }}>
                  {list.map(ep => (
                    <EpisodeRow
                      key={ep.id}
                      episode={ep}
                      current={ep.id === currentId}
                      thumbWidth={thumbWidth}
                      onPress={() => void playEpisode(ep)}
                      onLongPress={() => {
                        setActionError(null);
                        setMenu(ep);
                      }}
                    />
                  ))}
                </View>
              </>
            )}
          </View>
        ) : null}

        {similar.length > 0 ? (
          <View style={{ marginTop: space.l }}>
            <SectionHeader title="More like this" margin={margin} />
            <Shelf data={similar} keyOf={s => s.id} margin={margin} render={s => <PosterCard item={s} width={posterWidth} onPress={onOpen} />} />
          </View>
        ) : null}
      </ScrollView>

      {menu ? (
        <Sheet
          title={[episodeLabel(menu), menu.title].filter(Boolean).join('  ·  ')}
          subtitle={episodeStatus(menu)}
          error={actionError}
          onClose={() => {
            setMenu(null);
            setActionError(null);
          }}
          options={[
            {
              label: progressOf(menu) > 0 ? 'Resume' : 'Play',
              icon: 'play',
              onPress: () => {
                setMenu(null);
                void playEpisode(menu);
              },
            },
            {
              label: 'Play from the start',
              icon: 'rotate',
              onPress: () => {
                setMenu(null);
                void playEpisode(menu, true);
              },
            },
            {
              label: menu.played ? 'Mark unwatched' : 'Mark watched',
              icon: 'check',
              onPress: () => void setWatched(menu, !menu.played),
            },
          ]}
        />
      ) : null}

      {tracksOpen ? (
        <Sheet title="Audio & subtitles" subtitle={trackSummary(version, selection)} onClose={() => setTracksOpen(false)}>
          {versions.length > 1 ? (
            <TrackSection title="Version">
              {versions.map(v => (
                <OptionRow
                  key={v.id}
                  label={v.name}
                  detail={[v.badges.join('  ·  '), formatRuntimeCompact(v.runtimeMs)].filter(Boolean).join('  ·  ')}
                  selected={v.id === version?.id}
                  onPress={() => chooseVersion(v)}
                />
              ))}
            </TrackSection>
          ) : null}
          {(version?.tracks?.audio.length ?? 0) > 0 ? (
            <TrackSection title="Audio">
              {version!.tracks!.audio.map(a => (
                <OptionRow key={a.index} label={a.label} selected={a.index === selection.audioIndex} onPress={() => chooseTracks({ audioIndex: a.index })} />
              ))}
            </TrackSection>
          ) : null}
          {(version?.tracks?.subtitles.length ?? 0) > 0 ? (
            <TrackSection title="Subtitles">
              <OptionRow label="Off" selected={selection.subtitleIndex < 0} onPress={() => chooseTracks({ subtitleIndex: -1 })} />
              {version!.tracks!.subtitles.map(t => (
                <OptionRow
                  key={t.index}
                  label={t.label}
                  detail={t.isForced ? 'Forced' : undefined}
                  selected={t.index === selection.subtitleIndex}
                  onPress={() => chooseTracks({ subtitleIndex: t.index })}
                />
              ))}
            </TrackSection>
          ) : null}
          <View style={{ paddingHorizontal: space.xl, paddingTop: space.m }}>
            <Btn label="Done" kind="tonal" onPress={() => setTracksOpen(false)} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

/** A quick action: a tonal circle with its name underneath. */
function Action({
  icon,
  label,
  a11y,
  selected,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  a11y?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }]}>
      <View style={[styles.actionCircle, { backgroundColor: selected ? c.accentContainer : c.surfaceHigh }]}>
        <Icon name={icon} color={selected ? c.onAccentContainer : c.text} size={22} filled={selected} />
      </View>
      <Txt variant="labelSmall" color={c.textMuted} center lines={2}>
        {label}
      </Txt>
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <Txt variant="bodySmall" color={c.textMuted} lines={2}>
      <Txt variant="bodySmall" color={c.text}>
        {label}:{' '}
      </Txt>
      {value}
    </Txt>
  );
}

function EpisodeRow({
  episode,
  current,
  thumbWidth,
  onPress,
  onLongPress,
}: {
  episode: MediaItem;
  current: boolean;
  thumbWidth: number;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { c } = useTheme();
  const p = progressOf(episode);
  const runtime = formatRuntimeCompact(episode.runtimeMs);
  const status = episodeStatus(episode);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${episodeLabel(episode)} ${episode.title}. ${status}. Play`}
      accessibilityHint="Long press for more options"
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: c.outline }}
      style={({ pressed }) => [styles.episode, { opacity: pressed ? 0.8 : 1 }]}>
      <View>
        <Artwork
          uri={episode.thumbUrl ?? episode.landscapeUrl}
          title={episode.title}
          rounded={radius.s}
          style={{ width: thumbWidth, height: Math.round((thumbWidth * 9) / 16) }}
        />
        {p > 0 ? <Progress value={p} style={styles.epProgress} /> : null}
        {episode.played ? (
          <View style={[styles.played, { backgroundColor: c.accent }]}>
            <Icon name="check" color={c.onAccent} size={12} />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="label" lines={2}>
          {episode.index !== undefined ? `${episode.index}. ` : ''}
          {episode.title}
        </Txt>
        <Txt variant="labelSmall" color={current ? c.accent : c.textFaint} lines={1}>
          {episode.played || p > 0 ? [runtime, status].filter(Boolean).join('  ·  ') : status}
        </Txt>
        {episode.overview ? (
          <Txt variant="bodySmall" color={c.textMuted} lines={2}>
            {episode.overview}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

function TrackSection({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: space.s }}>
      <Txt variant="labelSmall" color={c.accent} style={{ paddingHorizontal: space.xl, paddingVertical: space.s }}>
        {title.toUpperCase()}
      </Txt>
      {children}
    </View>
  );
}

function OptionRow({ label, detail, selected, onPress }: { label: string; detail?: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={[label, detail].filter(Boolean).join(', ')}
      accessibilityState={{ checked: selected, selected }}
      onPress={onPress}
      android_ripple={{ color: c.outline }}
      style={styles.option}>
      <View style={[styles.radio, { borderColor: selected ? (c.accent as string) : c.outlineStrong }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: c.accent }]} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="body" color={selected ? c.accent : c.text}>
          {label}
        </Txt>
        {detail ? (
          <Txt variant="bodySmall" color={c.textMuted}>
            {detail}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  topRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  castBox: { width: TARGET, height: TARGET, borderRadius: TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  sideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl, marginTop: space.s },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  badge: { borderWidth: 1, borderRadius: space.xs, paddingHorizontal: 6, paddingVertical: 1 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.s },
  action: { width: 76, minHeight: TARGET, alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  actionCircle: { width: TARGET, height: TARGET, borderRadius: TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  more: { minHeight: TARGET, justifyContent: 'center', alignSelf: 'flex-start' },
  episode: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, minHeight: TARGET },
  epProgress: { position: 'absolute', left: 6, right: 6, bottom: 6 },
  played: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  option: { minHeight: 56, paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.l },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
});
