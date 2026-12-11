import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { MediaItem, MediaProvider, MediaVersion, StartChoice, TrackSelection } from '../providers/types';
import { canStartAgain, hasTrackChoices, moviePrimary, movieMeta, progressOf, startChoice, trackSummary } from '../titlePage';
import { colors } from '../theme';
import { formatTimeLeft } from '../util/format';
import { useInsets } from './device';
import { PosterTile, SectionTitle, TButton } from './parts';
import { Backdrop, Badges, Fact, RoundAction, Synopsis, TrackSheet, VersionSheet, titleStyles as ts } from './TitleParts';
import { t } from './theme';

interface Props {
  provider: MediaProvider;
  item: MediaItem;
  onPlay: (item: MediaItem, choice?: StartChoice) => void;
  onOpen: (item: MediaItem) => void;
  onBack: () => void;
  alsoOn?: { label: string; onPress: () => void };
}

/**
 * A movie for touch (same rules as screens/MoviePage.tsx): backdrop, title and facts, a full-width Play or
 * Resume, round actions for the rest, then the synopsis, people and More like this. Play waits for the user's
 * own progress so it never says Play over a half-watched film.
 */
export function TouchMovie({ provider, item, onPlay, onOpen, onBack, alsoOn }: Props) {
  const insets = useInsets();
  const [movie, setMovie] = useState<MediaItem | null>(null);
  const [similar, setSimilar] = useState<MediaItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [versions, setVersions] = useState<MediaVersion[]>([]);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [selection, setSelection] = useState<TrackSelection>({ subtitleIndex: -1 });
  const [sheet, setSheet] = useState<'tracks' | 'versions' | null>(null);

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
    setMovie(null);
    setVersions([]);
    provider.getItem(item.id).then(
      loaded => !cancelled && setMovie(loaded),
      () => !cancelled && setError('Could not load this title.'),
    );
    provider.getSimilar(item.id).then(
      found => !cancelled && setSimilar(found),
      () => undefined,
    );
    provider.getVersions(item.id).then(
      found => {
        if (!cancelled && found.length > 0) {
          setVersions(found);
          setVersionId(found[0].id);
          setSelection({ audioIndex: found[0].defaultAudioIndex, subtitleIndex: -1 });
        }
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [provider, item.id, attempt]);

  const version = versions.find(v => v.id === versionId) ?? versions[0];

  const toggleFavorite = useCallback(async () => {
    if (!movie) {
      return;
    }
    const wanted = !movie.favorite;
    setMovie({ ...movie, favorite: wanted });
    try {
      await provider.setFavorite(movie.id, wanted);
    } catch {
      setMovie(current => (current ? { ...current, favorite: !wanted } : current));
    }
  }, [movie, provider]);

  const toggleWatched = useCallback(async () => {
    if (!movie || busy) {
      return;
    }
    const wanted = !movie.played;
    setBusy(true);
    try {
      await provider.setPlayed(movie.id, wanted);
      setMovie({ ...movie, played: wanted, resumeMs: 0 });
    } catch {
      // Unchanged: the button simply did nothing.
    } finally {
      setBusy(false);
    }
  }, [busy, movie, provider]);

  const base = movie ?? item;
  const shown = version?.runtimeMs ? { ...base, runtimeMs: version.runtimeMs } : base;
  const primary = movie ? moviePrimary(movie) : undefined;
  const choice = startChoice(version, versions, selection);
  const progress = movie ? progressOf(movie) : 0;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingLeft: insets.left, paddingRight: insets.right }}>
        <Backdrop uri={shown.backdropUrl ?? shown.landscapeUrl} onBack={onBack} />
        <View style={ts.body}>
          <Text style={ts.title}>{shown.title}</Text>
          <Text style={ts.meta}>{movieMeta(shown)}</Text>
          <Badges badges={version?.badges} />

          {progress > 0 && movie ? (
            <View style={ts.progressRow}>
              <View style={ts.progressTrack}>
                <View style={[ts.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
              <Text style={ts.progressText}>{formatTimeLeft(movie)}</Text>
            </View>
          ) : null}

          {error ? (
            <>
              <Text style={ts.error}>{error}</Text>
              <TButton label="Try again" onPress={() => setAttempt(n => n + 1)} style={ts.play} />
            </>
          ) : null}
          {!error && !movie ? <ActivityIndicator color={colors.accent} size="large" style={styles.spinner} /> : null}

          {movie && primary ? (
            <>
              <TButton
                label={primary.label}
                icon="play"
                primary
                onPress={() => onPlay(primary.kind === 'replay' ? { ...movie, resumeMs: 0 } : movie, choice)}
                style={ts.play}
              />
              {canStartAgain(movie) ? (
                <TButton label="Play from the start" icon="restart" onPress={() => onPlay({ ...movie, resumeMs: 0 }, choice)} style={ts.secondary} />
              ) : null}
              <View style={ts.actions}>
                <RoundAction label={movie.favorite ? 'Favourited' : 'Favourite'} icon={movie.favorite ? 'star' : 'starOutline'} active={!!movie.favorite} onPress={() => void toggleFavorite()} />
                <RoundAction label={movie.played ? 'Watched' : 'Mark watched'} icon="check" active={movie.played} onPress={() => void toggleWatched()} />
                {hasTrackChoices(version) ? <RoundAction label={trackSummary(version, selection)} icon="captions" onPress={() => setSheet('tracks')} /> : null}
                {versions.length > 1 ? <RoundAction label={version?.name ?? 'Version'} icon="sliders" onPress={() => setSheet('versions')} /> : null}
                {alsoOn ? <RoundAction label={alsoOn.label} icon="server" onPress={alsoOn.onPress} /> : null}
              </View>
            </>
          ) : null}

          {shown.overview ? <Synopsis text={shown.overview} /> : null}
          {shown.directors?.length ? <Fact label="Director" value={shown.directors.slice(0, 2).join(', ')} /> : null}
          {shown.cast?.length ? <Fact label="Starring" value={shown.cast.slice(0, 6).join(', ')} /> : null}
        </View>

        {similar.length > 0 ? (
          <View style={ts.section}>
            <SectionTitle title="More like this" />
            <FlatList
              horizontal
              data={similar}
              keyExtractor={m => m.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: t.margin }}
              ItemSeparatorComponent={() => <View style={{ width: t.gap }} />}
              renderItem={({ item: related }) => (
                <PosterTile item={related} width={t.poster.width} subtitle={related.year ? String(related.year) : undefined} onPress={onOpen} />
              )}
            />
          </View>
        ) : null}
      </ScrollView>

      <TrackSheet
        visible={sheet === 'tracks'}
        tracks={version?.tracks}
        selection={selection}
        onChoose={change => {
          setSelection(current => ({ ...current, ...change }));
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <VersionSheet
        visible={sheet === 'versions'}
        versions={versions}
        selectedId={version?.id}
        onChoose={next => {
          setVersionId(next.id);
          setSelection({ audioIndex: next.defaultAudioIndex, subtitleIndex: -1 });
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  spinner: { marginTop: 24, alignSelf: 'flex-start' },
});
