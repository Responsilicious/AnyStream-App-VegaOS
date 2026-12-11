import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { buildHome, cardActions, continueKey, initialFeatured, isEmpty, type CardAction, type HomeData, type LibraryRow } from '../home';
import { describeError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider } from '../providers/types';
import type { HiddenContinueStore } from '../storage/hiddenStore';
import { colors } from '../theme';
import { cardTitle, continueCaption, continueSubtitle, formatMeta, recentSubtitle, upNextSubtitle } from '../util/format';
import { Chip, PosterTile, SectionTitle, Sheet, SheetRow, Status, TButton, WideTile } from './parts';
import { t } from './theme';

interface Props {
  provider: MediaProvider;
  hidden: HiddenContinueStore;
  onOpen: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  onGenre: (name: string) => void;
  onViewAllContinue: () => void;
  /** Space the screen leaves at the top (status bar) and bottom (tab bar). */
  topInset: number;
  bottomInset: number;
  sideInset: number;
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  return promise.then(
    value => ({ ok: true, value }),
    error => ({ ok: false, error }),
  );
}

async function loadRecentlyAdded(provider: MediaProvider): Promise<LibraryRow[]> {
  const libraries = await provider.getLibraries();
  return Promise.all(
    libraries.map(async (library): Promise<LibraryRow> => {
      const found = await settle(provider.getRecentlyAdded(library.id));
      return { library, items: found.ok ? found.value : [] };
    }),
  );
}

export const ACTION_LABELS: Record<CardAction, string> = {
  resume: 'Resume',
  'play-from-start': 'Play from the start',
  details: 'Details',
  'mark-watched': 'Mark watched',
  'remove-from-row': 'Remove from Continue Watching',
};

/**
 * Home for phones and tablets: a featured title across the top, then Continue Watching and Up Next as 16:9
 * cards, a row of posters per library, and genre chips. The same rows and rules as the TV Home (home.ts); pull
 * down to refresh, long press a card for its actions.
 */
export function TouchHome({ provider, hidden, onOpen, onPlay, onGenre, onViewAllContinue, topInset, bottomInset, sideInset }: Props) {
  const { width, height } = useWindowDimensions();
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [menuItem, setMenuItem] = useState<{ item: MediaItem; inContinue: boolean } | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      const [resume, next, latest, genres] = await Promise.all([
        settle(provider.getContinuePlaying()),
        settle(provider.getUpNext()),
        settle(loadRecentlyAdded(provider)),
        settle(provider.getGenres()),
      ]);
      if (cancelled) {
        return;
      }
      setRefreshing(false);
      const all = [resume, next, latest, genres];
      const failed = all.find(r => !r.ok);
      if (failed && all.every(r => !r.ok)) {
        setError(describeError((failed as { error: unknown }).error));
        return;
      }
      setHome(
        buildHome({
          resume: resume.ok ? resume.value : [],
          now: Date.now(),
          hidden: hidden.get(),
          upNext: next.ok ? next.value : [],
          recentlyAdded: latest.ok ? latest.value : [],
          genres: genres.ok ? genres.value : [],
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [provider, attempt, hidden]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setAttempt(n => n + 1);
  }, []);

  const runAction = useCallback(
    async (item: MediaItem, action: CardAction) => {
      setMenuError(null);
      if (action === 'details') {
        setMenuItem(null);
        onOpen(item);
      } else if (action === 'resume') {
        setMenuItem(null);
        onPlay(item);
      } else if (action === 'play-from-start') {
        setMenuItem(null);
        onPlay({ ...item, resumeMs: 0 });
      } else if (action === 'remove-from-row') {
        hidden.hide(continueKey(item), item.lastPlayed ?? Date.now());
        setMenuItem(null);
        setAttempt(n => n + 1);
      } else {
        try {
          await provider.markPlayed(item.id);
          setMenuItem(null);
          setAttempt(n => n + 1);
        } catch (e) {
          setMenuError(describeError(e));
        }
      }
    },
    [hidden, onOpen, onPlay, provider],
  );

  const pad = { paddingTop: topInset, paddingBottom: bottomInset };

  if (error) {
    return (
      <View style={[styles.screen, pad]}>
        <Status error={error} onRetry={() => setAttempt(n => n + 1)} />
      </View>
    );
  }
  if (!home) {
    return (
      <View style={[styles.screen, pad]}>
        <Status loading />
      </View>
    );
  }

  const featured = initialFeatured(home);
  const contentWidth = width - sideInset * 2;
  // The featured picture: 16:9 on a phone held upright, shorter when the screen is wide so the rows show too.
  const heroHeight = Math.round(Math.min((contentWidth * 9) / 16, height * 0.5)) + topInset;
  const wideWidth = Math.min(t.wide.width, Math.round(contentWidth * 0.72));

  const wideRow = (
    key: string,
    title: string,
    items: MediaItem[],
    subtitle: (item: MediaItem) => string,
    options: { progress?: boolean; caption?: (item: MediaItem) => string; inContinue?: boolean; viewAll?: () => void } = {},
  ) =>
    items.length === 0 ? null : (
      <View key={key} style={styles.section}>
        <SectionTitle title={title} action={options.viewAll ? { label: 'See all', onPress: options.viewAll } : undefined} />
        <FlatList
          horizontal
          data={items}
          keyExtractor={item => `${key}:${item.id}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.rowContent, { paddingHorizontal: t.margin + sideInset }]}
          ItemSeparatorComponent={Gap}
          renderItem={({ item }) => (
            <WideTile
              title={cardTitle(item)}
              subtitle={subtitle(item)}
              caption={options.caption?.(item)}
              imageUrl={item.landscapeUrl}
              progress={options.progress && item.runtimeMs ? item.resumeMs / item.runtimeMs : 0}
              width={wideWidth}
              onPress={() => onOpen(item)}
              onLongPress={() => setMenuItem({ item, inContinue: !!options.inContinue })}
            />
          )}
        />
      </View>
    );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomInset + t.margin }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.accent} colors={[colors.accent]} progressViewOffset={topInset} />}>
        {featured ? (
          <Hero item={featured} height={heroHeight} topInset={topInset} sideInset={sideInset} onPlay={onPlay} onOpen={onOpen} />
        ) : (
          <View style={{ height: topInset }} />
        )}

        {isEmpty(home) ? <Status empty="Nothing to show yet. Add something to your library, or open Movies or Series." /> : null}

        {wideRow('continue', 'Continue Watching', home.continuePlaying, continueSubtitle, {
          progress: true,
          caption: continueCaption,
          inContinue: true,
          viewAll: home.continueMore.length > 0 ? onViewAllContinue : undefined,
        })}
        {wideRow('next', 'Up Next', home.upNext, upNextSubtitle)}

        {home.recentlyAdded.map(row => (
          <View key={row.library.id} style={styles.section}>
            <SectionTitle title={`New in ${row.library.name}`} />
            <FlatList
              horizontal
              data={row.items}
              keyExtractor={item => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.rowContent, { paddingHorizontal: t.margin + sideInset }]}
              ItemSeparatorComponent={Gap}
              renderItem={({ item }) =>
                item.kind === 'episode' ? (
                  <WideTile
                    title={cardTitle(item)}
                    subtitle={recentSubtitle(item)}
                    imageUrl={item.landscapeUrl}
                    width={wideWidth}
                    onPress={() => onOpen(item)}
                    onLongPress={() => setMenuItem({ item, inContinue: false })}
                  />
                ) : (
                  <PosterTile
                    item={item}
                    width={t.poster.width}
                    subtitle={recentSubtitle(item)}
                    onPress={onOpen}
                    onLongPress={i => setMenuItem({ item: i, inContinue: false })}
                  />
                )
              }
            />
          </View>
        ))}

        {home.genres.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title="Genres" />
            <View style={[styles.genres, { paddingHorizontal: t.margin + sideInset }]}>
              {home.genres.map(genre => (
                <View key={genre.name} style={styles.genreChip}>
                  <Chip label={genre.name} onPress={() => onGenre(genre.name)} />
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <Sheet visible={!!menuItem} title={menuItem ? cardTitle(menuItem.item) : undefined} onClose={() => setMenuItem(null)}>
        {menuItem
          ? cardActions(menuItem.item, menuItem.inContinue).map(action => (
              <SheetRow key={action} label={ACTION_LABELS[action]} onPress={() => void runAction(menuItem.item, action)} />
            ))
          : null}
        {menuError ? <Text style={styles.menuError}>{menuError}</Text> : null}
      </Sheet>
    </View>
  );
}

function Gap() {
  return <View style={{ width: t.gap }} />;
}

/** The featured title: its picture edge to edge under the status bar, fading into the page, with Play and Details. */
function Hero({
  item,
  height,
  topInset,
  sideInset,
  onPlay,
  onOpen,
}: {
  item: MediaItem;
  height: number;
  topInset: number;
  sideInset: number;
  onPlay: (item: MediaItem) => void;
  onOpen: (item: MediaItem) => void;
}) {
  const image = item.backdropUrl ?? item.landscapeUrl;
  const resumable = item.resumeMs > 0;
  return (
    <Pressable onPress={() => onOpen(item)} accessibilityRole="button" accessibilityLabel={`${cardTitle(item)}, details`} style={{ height }}>
      {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      {/* A stepped fade: no gradient view on the device, so three translucent bands do the job. */}
      <View style={[styles.fade, { top: 0, height: topInset + 24, backgroundColor: 'rgba(11,16,27,0.45)' }]} />
      <View style={[styles.fade, { bottom: 0, height: height * 0.55, backgroundColor: 'rgba(11,16,27,0.35)' }]} />
      <View style={[styles.fade, { bottom: 0, height: height * 0.38, backgroundColor: 'rgba(11,16,27,0.45)' }]} />
      <View style={[styles.fade, { bottom: 0, height: height * 0.2, backgroundColor: 'rgba(11,16,27,0.6)' }]} />
      <View style={[styles.heroText, { left: t.margin + sideInset, right: t.margin + sideInset }]}>
        <Text style={styles.heroTitle} numberOfLines={2}>
          {cardTitle(item)}
        </Text>
        <Text style={styles.heroMeta} numberOfLines={1}>
          {item.kind === 'episode' ? upNextSubtitle(item) : formatMeta(item)}
        </Text>
        <View style={styles.heroActions}>
          <TButton label={resumable ? 'Resume' : 'Play'} icon="play" primary onPress={() => onPlay(item)} style={styles.heroButton} />
          <TButton label="Details" onPress={() => onOpen(item)} style={styles.heroButton} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  section: { marginTop: 22 },
  rowContent: { paddingBottom: 2 },
  genres: { flexDirection: 'row', flexWrap: 'wrap' },
  genreChip: { marginBottom: 8 },
  fade: { position: 'absolute', left: 0, right: 0 },
  heroText: { position: 'absolute', bottom: 12 },
  heroTitle: { color: colors.text, fontSize: t.text.hero, fontWeight: '800' },
  heroMeta: { color: colors.textMuted, fontSize: t.text.small, marginTop: 4 },
  heroActions: { flexDirection: 'row', marginTop: 12 },
  heroButton: { marginRight: 10, minWidth: 120 },
  menuError: { color: colors.danger, fontSize: t.text.small, padding: 12 },
});
