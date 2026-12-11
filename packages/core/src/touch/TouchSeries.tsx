import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { describeError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider, MediaVersion, StartChoice, TrackSelection } from '../providers/types';
import {
  canStartAgain,
  episodePrimary,
  episodeStatus,
  episodesOfSeason,
  hasTrackChoices,
  initialEpisode,
  NO_PREFERENCE,
  nextEpisode,
  pickCurrent,
  progressOf,
  seasonTabs,
  selectionFor,
  seriesMeta,
  startChoice,
  trackSummary,
  updatePreference,
  type TrackPreference,
} from '../titlePage';
import { colors } from '../theme';
import { episodeLabel } from '../util/format';
import { useInsets } from './device';
import { Icon } from './Icon';
import { Chip, ProgressLine, TButton } from './parts';
import { Backdrop, Badges, RoundAction, Synopsis, TrackSheet, VersionSheet, titleStyles as ts } from './TitleParts';
import { t } from './theme';

interface Props {
  provider: MediaProvider;
  series: MediaItem;
  entryEpisodeId?: string;
  onPlay: (episode: MediaItem, choice?: StartChoice) => void;
  onBack: () => void;
  alsoOn?: { label: string; onPress: () => void };
}

/**
 * A series for touch (same rules as screens/SeriesPage.tsx). The page leads with the episode to watch now and
 * a Play / Resume for it; below, season pills and the season's episodes as a list. Tapping an episode's picture
 * plays it; tapping its text makes it the selected episode, whose versions and tracks the buttons above use.
 */
export function TouchSeries({ provider, series, entryEpisodeId, onPlay, onBack, alsoOn }: Props) {
  const insets = useInsets();
  const { width } = useWindowDimensions();
  const [full, setFull] = useState<MediaItem>(series);
  const [episodes, setEpisodes] = useState<MediaItem[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [season, setSeason] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [favorite, setFavorite] = useState(!!series.favorite);
  const [versions, setVersions] = useState<MediaVersion[]>([]);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [selection, setSelection] = useState<TrackSelection>({ subtitleIndex: -1 });
  const [sheet, setSheet] = useState<'tracks' | 'versions' | null>(null);
  const preference = useRef<TrackPreference>(NO_PREFERENCE);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setEpisodes(null);
    provider.getItem(series.id).then(
      loaded => {
        if (!cancelled) {
          setFull(loaded);
          setFavorite(!!loaded.favorite);
        }
      },
      () => undefined,
    );
    provider.getEpisodes(series.id).then(
      found => {
        if (cancelled) {
          return;
        }
        const first = initialEpisode(found, entryEpisodeId);
        setEpisodes(found);
        setSelectedId(first?.id);
        setSeason(first?.seasonIndex ?? 1);
      },
      e => !cancelled && setError(describeError(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [provider, series.id, entryEpisodeId, attempt]);

  const selected = useMemo(() => episodes?.find(e => e.id === selectedId), [episodes, selectedId]);

  useEffect(() => {
    let cancelled = false;
    setVersions([]);
    setVersionId(null);
    setSelection({ subtitleIndex: -1 });
    if (!selectedId) {
      return undefined;
    }
    provider.getVersions(selectedId).then(
      found => {
        if (!cancelled && found.length > 0) {
          setVersions(found);
          setVersionId(found[0].id);
          setSelection(selectionFor(found[0], preference.current));
        }
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [provider, selectedId]);

  const version = versions.find(v => v.id === versionId) ?? versions[0];
  const tabs = useMemo(() => (episodes ? seasonTabs(episodes) : []), [episodes]);
  const list = useMemo(() => (episodes ? episodesOfSeason(episodes, season) : []), [episodes, season]);
  const next = selected && episodes ? nextEpisode(episodes, selected) : undefined;

  // Any episode other than the selected one plays with the languages chosen so far.
  const playOther = useCallback(
    async (episode: MediaItem) => {
      try {
        const found = await provider.getVersions(episode.id);
        onPlay(episode, startChoice(found[0], found, selectionFor(found[0], preference.current)));
      } catch {
        onPlay(episode);
      }
    },
    [onPlay, provider],
  );

  const toggleFavorite = useCallback(async () => {
    const wanted = !favorite;
    setFavorite(wanted);
    try {
      await provider.setFavorite(series.id, wanted);
    } catch {
      setFavorite(!wanted);
    }
  }, [favorite, provider, series.id]);

  const primary = selected ? episodePrimary(selected) : undefined;
  const choice = startChoice(version, versions, selection);
  const thumbWidth = Math.round(Math.min(width * 0.36, 200));

  return (
    <View style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingLeft: insets.left, paddingRight: insets.right }}>
        <Backdrop uri={full.backdropUrl ?? full.landscapeUrl} onBack={onBack} />
        <View style={ts.body}>
          <Text style={ts.title}>{full.title}</Text>
          <Text style={ts.meta}>{seriesMeta(full, episodes ?? [])}</Text>

          {selected && primary ? (
            <>
              <Text style={styles.selectedLine} numberOfLines={2}>
                {[episodeLabel(selected), selected.title].filter(Boolean).join('  ·  ')}
              </Text>
              <Badges badges={version?.badges} />
              <TButton
                label={primary.label}
                icon="play"
                primary
                onPress={() => onPlay(primary.kind === 'replay' ? { ...selected, resumeMs: 0 } : selected, choice)}
                style={ts.play}
              />
              {canStartAgain(selected) ? (
                <TButton label="Play episode from the start" icon="restart" onPress={() => onPlay({ ...selected, resumeMs: 0 }, choice)} style={ts.secondary} />
              ) : null}
              {selected.played && next ? (
                <TButton label={`Play next: ${episodeLabel(next)}`} onPress={() => void playOther(next)} style={ts.secondary} />
              ) : null}
            </>
          ) : null}

          <View style={ts.actions}>
            <RoundAction label={favorite ? 'Favourited' : 'Favourite'} icon={favorite ? 'star' : 'starOutline'} active={favorite} onPress={() => void toggleFavorite()} />
            {selected && hasTrackChoices(version) ? <RoundAction label={trackSummary(version, selection)} icon="captions" onPress={() => setSheet('tracks')} /> : null}
            {selected && versions.length > 1 ? <RoundAction label={version?.name ?? 'Version'} icon="sliders" onPress={() => setSheet('versions')} /> : null}
            {alsoOn ? <RoundAction label={alsoOn.label} icon="server" onPress={alsoOn.onPress} /> : null}
          </View>

          {full.overview ? <Synopsis text={full.overview} /> : null}

          {error ? (
            <>
              <Text style={ts.error}>{error}</Text>
              <TButton label="Try again" onPress={() => setAttempt(n => n + 1)} style={ts.play} />
            </>
          ) : null}
          {!error && episodes === null ? <ActivityIndicator color={colors.accent} size="large" style={styles.spinner} /> : null}
          {!error && episodes !== null && episodes.length === 0 ? <Text style={styles.empty}>No episodes found for this series.</Text> : null}
        </View>

        {tabs.length > 0 ? (
          <View style={ts.section}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.seasons}>
              {tabs.map(tab => (
                <Chip
                  key={tab.season}
                  label={tab.label}
                  selected={tab.season === season}
                  onPress={() => {
                    if (!episodes) {
                      return;
                    }
                    setSeason(tab.season);
                    setSelectedId(pickCurrent(episodesOfSeason(episodes, tab.season))?.id);
                  }}
                />
              ))}
            </ScrollView>
            {list.map(episode => (
              <EpisodeRow
                key={episode.id}
                episode={episode}
                thumbWidth={thumbWidth}
                selected={episode.id === selectedId}
                onPlay={() => (episode.id === selectedId ? onPlay(episode, choice) : void playOther(episode))}
                onSelect={() => {
                  setSelectedId(episode.id);
                  scrollRef.current?.scrollTo({ y: 0, animated: true });
                }}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <TrackSheet
        visible={sheet === 'tracks'}
        tracks={version?.tracks}
        selection={selection}
        onChoose={change => {
          preference.current = updatePreference(preference.current, version, change);
          setSelection(current => ({ ...current, ...change }));
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <VersionSheet
        visible={sheet === 'versions'}
        versions={versions}
        selectedId={version?.id}
        onChoose={nextVersion => {
          setVersionId(nextVersion.id);
          setSelection(selectionFor(nextVersion, preference.current));
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function EpisodeRow({
  episode,
  thumbWidth,
  selected,
  onPlay,
  onSelect,
}: {
  episode: MediaItem;
  thumbWidth: number;
  selected: boolean;
  onPlay: () => void;
  onSelect: () => void;
}) {
  const thumbHeight = Math.round((thumbWidth * 9) / 16);
  const image = episode.thumbUrl ?? episode.landscapeUrl;
  return (
    <View style={[styles.episode, selected && styles.episodeSelected]}>
      <View style={styles.episodeTop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${episodeLabel(episode)} ${episode.title}`}
          onPress={onPlay}
          style={({ pressed }) => [styles.thumb, { width: thumbWidth, height: thumbHeight }, pressed && styles.pressed]}>
          {image ? <Image source={{ uri: image }} style={{ width: thumbWidth, height: thumbHeight }} resizeMode="cover" /> : null}
          <View style={styles.playDisc}>
            <Icon name="play" size={18} color={colors.text} />
          </View>
          <ProgressLine progress={progressOf(episode)} style={styles.thumbProgress} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Select ${episodeLabel(episode)}`} onPress={onSelect} style={styles.episodeText}>
          <Text style={[styles.episodeTitle, selected && { color: colors.accent }]} numberOfLines={2}>
            {[episode.index !== undefined ? `${episode.index}.` : '', episode.title].filter(Boolean).join(' ')}
          </Text>
          <Text style={styles.episodeStatus} numberOfLines={1}>
            {episodeStatus(episode)}
          </Text>
        </Pressable>
      </View>
      {episode.overview ? (
        <Pressable onPress={onSelect}>
          <Text style={styles.episodeOverview} numberOfLines={selected ? 6 : 2}>
            {episode.overview}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  selectedLine: { color: colors.text, fontSize: t.text.heading, fontWeight: '700', marginTop: 14 },
  spinner: { marginTop: 24, alignSelf: 'flex-start' },
  empty: { color: colors.textMuted, fontSize: t.text.body, marginTop: 16 },
  seasons: { paddingHorizontal: t.margin, paddingBottom: 8 },
  episode: { paddingHorizontal: t.margin, paddingVertical: 10, marginHorizontal: 4, borderRadius: 10 },
  episodeSelected: { backgroundColor: colors.surface },
  episodeTop: { flexDirection: 'row', alignItems: 'center' },
  thumb: { borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surface },
  pressed: { opacity: 0.6 },
  playDisc: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 34,
    height: 34,
    marginLeft: -17,
    marginTop: -17,
    borderRadius: 17,
    backgroundColor: 'rgba(11,16,27,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbProgress: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  episodeText: { flex: 1, marginLeft: 12, minHeight: 48, justifyContent: 'center' },
  episodeTitle: { color: colors.text, fontSize: t.text.body, fontWeight: '700' },
  episodeStatus: { color: colors.textMuted, fontSize: t.text.small, marginTop: 4 },
  episodeOverview: { color: colors.textMuted, fontSize: t.text.small, lineHeight: Math.round(t.text.small * 1.45), marginTop: 8 },
});
