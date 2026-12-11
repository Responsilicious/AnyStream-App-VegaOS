import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { describeError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider } from '../providers/types';
import {
  canStartAgain,
  episodePrimary,
  episodeStatus,
  episodesOfSeason,
  initialEpisode,
  moviePrimary,
  seasonTabs,
  seriesMeta,
  movieMeta,
} from '../titlePage';
import { episodeLabel } from '../util/format';
import { Art, Button, IconButton, Notice, Poster, ProgressBar, progressOf, Row, Sheet } from './parts';
import { edgeFor, touchColors as c, touchType as t } from './theme';
import { useWindowClass } from './useWindowClass';

interface Props {
  provider: MediaProvider;
  /** A movie, or a series (an episode card opens its series with that episode chosen). */
  item: MediaItem;
  entryEpisodeId?: string;
  onPlay: (item: MediaItem) => void;
  onOpen: (item: MediaItem) => void;
  /** Back on a pushed page; Close in the pane beside a grid; none when there is nothing to leave to. */
  onBack?: () => void;
  backIcon?: 'back' | 'close';
  /** "Also on Office" when another server has this title. */
  alsoOn?: { label: string; onPress: () => void };
}

/**
 * Touch title page for a movie or a series (docs/touch-ui.md): artwork, the one button that says what it will
 * play, quick actions, the synopsis, then the episodes by season or More like this. On wide windows the artwork
 * sits beside the information instead of above it.
 */
export function TouchTitle({ provider, item, entryEpisodeId, onPlay, onOpen, onBack, backIcon = 'back', alsoOn }: Props) {
  const { cls, width } = useWindowClass();
  const edge = edgeFor(cls);
  const isSeries = item.kind === 'series' || item.kind === 'season';
  const [full, setFull] = useState<MediaItem>(item);
  const [episodes, setEpisodes] = useState<MediaItem[] | null>(isSeries ? null : []);
  const [similar, setSimilar] = useState<MediaItem[]>([]);
  const [season, setSeason] = useState<number | null>(null);
  const [current, setCurrent] = useState<MediaItem | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [menu, setMenu] = useState<MediaItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const seriesId = item.kind === 'season' && item.seriesId ? item.seriesId : item.id;

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const [detail, eps] = await Promise.all([provider.getItem(seriesId), isSeries ? provider.getEpisodes(seriesId) : Promise.resolve([])]);
        if (cancelled) {
          return;
        }
        setFull(detail);
        if (isSeries) {
          setEpisodes(eps);
          const start = initialEpisode(eps, entryEpisodeId);
          setCurrent(start);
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
  }, [provider, seriesId, isSeries, entryEpisodeId, attempt]);

  const refresh = useCallback(() => setAttempt(n => n + 1), []);

  const setWatched = async (target: MediaItem, played: boolean) => {
    setActionError(null);
    try {
      await provider.setPlayed(target.id, played);
      setMenu(null);
      refresh();
    } catch (e) {
      setActionError(describeError(e));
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

  if (error) {
    return (
      <View style={{ flex: 1 }}>
        {onBack ? (
          <View style={{ padding: edge - 8 }}>
            <IconButton icon={backIcon} label={backIcon === 'close' ? 'Close' : 'Back'} onPress={onBack} />
          </View>
        ) : null}
        <Notice text={`Couldn't load ${item.title}. ${error}`} action="Try again" onAction={refresh} />
      </View>
    );
  }

  const target = isSeries ? current : full;
  const primary = isSeries ? (current ? episodePrimary(current) : undefined) : moviePrimary(full);
  const tabs = episodes ? seasonTabs(episodes) : [];
  const list = episodes && season !== null ? episodesOfSeason(episodes, season) : [];
  const meta = isSeries ? seriesMeta(full, episodes ?? []) : movieMeta(full);
  const sideBySide = cls !== 'compact' && width > 700;
  const posterWidth = cls === 'compact' ? 112 : 132;

  const artwork = (
    <View style={sideBySide ? styles.artSide : undefined}>
      <Art uri={full.backdropUrl ?? full.landscapeUrl ?? item.backdropUrl} title={full.title} style={styles.backdrop} />
      <View style={styles.shade} />
      {onBack ? (
        <View style={[styles.topLeft, { left: edge - 8 }]}>
          <IconButton icon={backIcon} label={backIcon === 'close' ? 'Close' : 'Back'} onPress={onBack} onScrim />
        </View>
      ) : null}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={sideBySide ? [styles.sideRow, { paddingHorizontal: edge, paddingTop: 12 }] : undefined}>
        {artwork}
        <View style={[styles.info, { paddingHorizontal: sideBySide ? 0 : edge }, sideBySide ? { flex: 1, marginLeft: 20 } : { marginTop: -36 }]}>
          <Text style={styles.title} accessibilityRole="header">
            {full.title}
          </Text>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          {target && primary ? (
            <View>
              <Button kind="primary" icon="play" label={primary.label} onPress={() => onPlay(target)} style={styles.play} />
              <ProgressBar value={progressOf(target)} />
            </View>
          ) : isSeries && !episodes ? (
            <ActivityIndicator color={c.accent} style={{ marginVertical: 12 }} />
          ) : null}
          <View style={styles.quick}>
            {target && canStartAgain(target) ? <Button label="Start again" onPress={() => onPlay({ ...target, resumeMs: 0 })} style={styles.quickButton} /> : null}
            {!isSeries ? (
              <Button label={full.played ? 'Watched ✓' : 'Mark watched'} onPress={() => void setWatched(full, !full.played)} style={styles.quickButton} />
            ) : null}
            <Button label={full.favorite ? 'Favourite ♥' : 'Favourite ♡'} onPress={() => void toggleFavorite()} style={styles.quickButton} />
            {alsoOn ? <Button label={alsoOn.label} onPress={alsoOn.onPress} style={styles.quickButton} /> : null}
          </View>
          {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
          {full.overview ? <Text style={styles.overview}>{full.overview}</Text> : null}
          {full.cast && full.cast.length > 0 ? (
            <Text style={styles.small} numberOfLines={2}>
              Cast: {full.cast.slice(0, 6).join(', ')}
            </Text>
          ) : null}
        </View>
      </View>

      {isSeries && tabs.length > 0 ? (
        <View style={{ marginTop: 20 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: edge, gap: 8 }}>
            {tabs.map(tab => (
              <Button key={tab.season} kind={tab.season === season ? 'chipOn' : 'chip'} label={tab.label} onPress={() => setSeason(tab.season)} />
            ))}
          </ScrollView>
          <View style={{ paddingHorizontal: edge, marginTop: 14, gap: 14 }}>
            {list.map(ep => (
              <Pressable
                key={ep.id}
                accessibilityRole="button"
                accessibilityLabel={`${episodeLabel(ep)} ${ep.title}. ${episodeStatus(ep)}. Play`}
                accessibilityHint="Long press for more options"
                onPress={() => onPlay(ep)}
                onLongPress={() => setMenu(ep)}
                style={({ pressed }) => [styles.episode, pressed && { opacity: 0.7 }]}>
                <View style={styles.epArtFrame}>
                  <Art uri={ep.thumbUrl ?? ep.landscapeUrl} title={ep.title} style={styles.epArt} />
                  <ProgressBar value={progressOf(ep)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.epTitle} numberOfLines={2}>
                    {ep.index !== undefined ? `${ep.index}. ` : ''}
                    {ep.title}
                  </Text>
                  <Text style={[styles.small, ep.id === current?.id && { color: c.accent }]}>{episodeStatus(ep)}</Text>
                  {cls !== 'compact' && ep.overview ? (
                    <Text style={styles.small} numberOfLines={2}>
                      {ep.overview}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: 24 }}>
        <Row title="More like this" data={similar} keyOf={i => i.id} edge={edge} render={s => <Poster item={s} width={posterWidth} onPress={onOpen} />} />
      </View>

      {menu ? (
        <Sheet
          title={`${episodeLabel(menu)} ${menu.title}`}
          error={actionError}
          onClose={() => {
            setMenu(null);
            setActionError(null);
          }}
          actions={[
            { label: menu.resumeMs > 0 ? 'Resume' : 'Play', onPress: () => (setMenu(null), onPlay(menu)) },
            ...(menu.resumeMs > 0 ? [{ label: 'Start again', onPress: () => (setMenu(null), onPlay({ ...menu, resumeMs: 0 })) }] : []),
            { label: menu.played ? 'Mark unwatched' : 'Mark watched', onPress: () => void setWatched(menu, !menu.played) },
          ]}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sideRow: { flexDirection: 'row', alignItems: 'flex-start' },
  artSide: { width: '46%', borderRadius: 14, overflow: 'hidden' },
  backdrop: { width: '100%', aspectRatio: 16 / 9 },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 60, backgroundColor: 'rgba(11,16,27,0.35)' },
  topLeft: { position: 'absolute', top: 8 },
  info: { gap: 8 },
  title: { color: c.text, fontSize: t.display, fontWeight: '700', letterSpacing: -0.4 },
  meta: { color: c.textMuted, fontSize: 13 },
  play: { marginTop: 6, minHeight: 48 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  quickButton: { minHeight: 40, paddingHorizontal: 14 },
  overview: { color: c.textMuted, fontSize: t.body, lineHeight: 21, marginTop: 4 },
  small: { color: c.textMuted, fontSize: t.caption, marginTop: 2 },
  error: { color: c.danger, fontSize: t.body },
  episode: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  epArtFrame: { borderRadius: 8, overflow: 'hidden' },
  epArt: { width: 128, height: 72 },
  epTitle: { color: c.text, fontSize: t.body, fontWeight: '600' },
});
