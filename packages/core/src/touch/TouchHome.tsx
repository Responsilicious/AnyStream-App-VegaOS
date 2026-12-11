import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { buildHome, cardActions, continueKey, initialFeatured, isEmpty, type CardAction, type HomeData, type LibraryRow } from '../home';
import { describeError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider } from '../providers/types';
import type { HiddenContinueStore } from '../storage/hiddenStore';
import { cardTitle, continueCaption, continueSubtitle, formatMeta, recentSubtitle, upNextSubtitle } from '../util/format';
import { Art, Button, Notice, Poster, ProgressBar, progressOf, Row, Sheet, WideTile } from './parts';
import { edgeFor, touchColors as c, touchType as t } from './theme';
import { useWindowClass } from './useWindowClass';

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
const settle = <T,>(p: Promise<T>): Promise<Settled<T>> =>
  p.then(
    value => ({ ok: true as const, value }),
    error => ({ ok: false as const, error }),
  );

async function loadRecentlyAdded(provider: MediaProvider): Promise<LibraryRow[]> {
  const libraries = await provider.getLibraries();
  return Promise.all(
    libraries.map(async library => {
      const found = await settle(provider.getRecentlyAdded(library.id));
      return { library, items: found.ok ? found.value : [] };
    }),
  );
}

const ACTION_LABELS: Record<CardAction, string> = {
  resume: 'Resume',
  'play-from-start': 'Start again',
  details: 'Details',
  'mark-watched': 'Mark watched',
  'remove-from-row': 'Remove from Continue Playing',
};

interface Props {
  provider: MediaProvider;
  hidden: HiddenContinueStore;
  serverName: string;
  onServer: () => void;
  onPlay: (item: MediaItem) => void;
  onOpen: (item: MediaItem) => void;
  onGenre: (name: string) => void;
  onViewAllContinue: () => void;
}

/**
 * Touch Home (docs/touch-ui.md): the server pill, a Continue Watching card for the title you were last on, then
 * the same rows as the TV Home. Tapping a card resumes Continue Playing and opens everything else; a long press
 * gives the card menu. Pull down to refresh.
 */
export function TouchHome({ provider, hidden, serverName, onServer, onPlay, onOpen, onGenre, onViewAllContinue }: Props) {
  const { cls, width } = useWindowClass();
  const edge = edgeFor(cls);
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [menu, setMenu] = useState<{ item: MediaItem; inContinue: boolean } | null>(null);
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

  const reload = useCallback(() => setAttempt(n => n + 1), []);

  const run = useCallback(
    async (item: MediaItem, action: CardAction) => {
      setMenuError(null);
      if (action === 'details') {
        setMenu(null);
        onOpen(item);
      } else if (action === 'resume') {
        setMenu(null);
        onPlay(item);
      } else if (action === 'play-from-start') {
        setMenu(null);
        onPlay({ ...item, resumeMs: 0 });
      } else if (action === 'remove-from-row') {
        hidden.hide(continueKey(item), item.lastPlayed ?? Date.now());
        setMenu(null);
        reload();
      } else {
        try {
          await provider.markPlayed(item.id);
          setMenu(null);
          reload();
        } catch (e) {
          setMenuError(describeError(e));
        }
      }
    },
    [hidden, onOpen, onPlay, provider, reload],
  );

  const header = (
    <View style={[styles.header, { paddingHorizontal: edge }]}>
      <Text style={styles.logo} accessibilityRole="header" accessibilityLabel="AnyStream">
        Any<Text style={{ color: c.accent }}>Stream</Text>
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Server: ${serverName}. Switch server`}
        onPress={onServer}
        style={({ pressed }) => [styles.serverPill, pressed && { opacity: 0.7 }]}>
        <Text style={styles.serverText} numberOfLines={1}>
          {serverName}
        </Text>
        <Text style={styles.caret}>▾</Text>
      </Pressable>
    </View>
  );

  if (error) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <Notice text={`Couldn't load Home. ${error}`} action="Try again" onAction={reload} />
      </View>
    );
  }
  if (!home) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <View style={styles.loading}>
          <ActivityIndicator color={c.accent} size="large" />
        </View>
      </View>
    );
  }

  const featured = initialFeatured(home);
  const featuredIsContinue = !!featured && home.continuePlaying[0]?.id === featured.id;
  const continueRow = home.continuePlaying.filter(item => item.id !== featured?.id || !featuredIsContinue);
  const wideWidth = cls === 'compact' ? Math.min(240, Math.round(width * 0.58)) : 260;
  const posterWidth = cls === 'compact' ? 112 : 132;
  const sideBySide = cls !== 'compact';

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 24 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={c.accent}
          colors={[c.accent]}
          progressBackgroundColor={c.surface}
          onRefresh={() => {
            setRefreshing(true);
            reload();
          }}
        />
      }>
      {header}
      {isEmpty(home) ? <Notice text="Nothing here yet. Add films and shows to your server and they'll show up here." /> : null}
      {featured ? (
        <View style={[styles.featured, { marginHorizontal: edge, flexDirection: sideBySide ? 'row' : 'column' }]}>
          <Pressable accessibilityLabel={`${cardTitle(featured)} artwork`} onPress={() => onOpen(featured)} style={sideBySide ? { flex: 1.2 } : undefined}>
            <Art uri={featured.backdropUrl ?? featured.landscapeUrl ?? featured.thumbUrl} title={cardTitle(featured)} style={styles.featuredArt} />
            <ProgressBar value={progressOf(featured)} />
          </Pressable>
          <View style={[styles.featuredInfo, sideBySide && { flex: 1, justifyContent: 'center' }]}>
            <Text style={styles.kicker}>{featuredIsContinue ? 'CONTINUE WATCHING' : home.upNext[0]?.id === featured.id ? 'UP NEXT' : 'NEW'}</Text>
            <Text style={styles.featuredTitle} numberOfLines={2}>
              {cardTitle(featured)}
            </Text>
            <Text style={styles.meta} numberOfLines={2}>
              {[featured.kind === 'episode' ? upNextSubtitle(featured) : formatMeta(featured), continueCaption(featured)].filter(Boolean).join('  ·  ')}
            </Text>
            {sideBySide && featured.overview ? (
              <Text style={styles.overview} numberOfLines={3}>
                {featured.overview}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Button
                kind="primary"
                icon="play"
                label={featured.resumeMs > 0 ? 'Resume' : 'Play'}
                onPress={() => onPlay(featured)}
                style={{ flexGrow: sideBySide ? 0 : 1 }}
              />
              <Button label="Details" onPress={() => onOpen(featured)} />
            </View>
          </View>
        </View>
      ) : null}
      <Row
        title="Continue Playing"
        data={continueRow}
        keyOf={continueKey}
        edge={edge}
        onSeeAll={home.continueMore.length > 0 ? onViewAllContinue : undefined}
        render={item => (
          <WideTile
            item={item}
            width={wideWidth}
            title={cardTitle(item)}
            subtitle={[continueSubtitle(item), continueCaption(item)].filter(Boolean).join('  ·  ')}
            onPress={onPlay}
            onLongPress={i => setMenu({ item: i, inContinue: true })}
          />
        )}
      />
      <Row
        title="Up Next"
        data={home.upNext.filter(item => item.id !== featured?.id)}
        keyOf={i => i.id}
        edge={edge}
        render={item => (
          <WideTile
            item={item}
            width={wideWidth}
            title={cardTitle(item)}
            subtitle={upNextSubtitle(item)}
            onPress={onOpen}
            onLongPress={i => setMenu({ item: i, inContinue: false })}
          />
        )}
      />
      {home.recentlyAdded.map(row => (
        <Row
          key={row.library.id}
          title={`Recently Added in ${row.library.name}`}
          data={row.items}
          keyOf={i => i.id}
          edge={edge}
          render={item =>
            item.kind === 'episode' ? (
              <WideTile item={item} width={wideWidth} title={cardTitle(item)} subtitle={recentSubtitle(item)} onPress={onOpen} />
            ) : (
              <Poster item={item} width={posterWidth} onPress={onOpen} />
            )
          }
        />
      ))}
      {home.genres.length > 0 ? (
        <View style={{ paddingHorizontal: edge }}>
          <Text style={styles.rowTitle} accessibilityRole="header">
            Browse by genre
          </Text>
          <View style={styles.genres}>
            {home.genres.map(g => (
              <Button key={g.name} kind="chip" label={g.name} onPress={() => onGenre(g.name)} />
            ))}
          </View>
        </View>
      ) : null}
      {menu ? (
        <Sheet
          title={cardTitle(menu.item)}
          subtitle={menu.item.kind === 'episode' ? upNextSubtitle(menu.item) : undefined}
          error={menuError}
          onClose={() => {
            setMenu(null);
            setMenuError(null);
          }}
          actions={cardActions(menu.item, menu.inContinue).map(action => ({
            label: ACTION_LABELS[action],
            onPress: () => void run(menu.item, action),
          }))}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: 12 },
  logo: { flex: 1, color: c.text, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  serverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    maxWidth: 200,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  serverText: { color: c.text, fontSize: 13, fontWeight: '500', flexShrink: 1 },
  caret: { color: c.textMuted, fontSize: 12 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 120 },
  featured: { backgroundColor: c.surface, borderRadius: 14, overflow: 'hidden', marginBottom: 24 },
  featuredArt: { width: '100%', aspectRatio: 16 / 9 },
  featuredInfo: { padding: 16, gap: 6 },
  kicker: { color: c.accent, fontSize: 12, fontWeight: '600', letterSpacing: 0.7 },
  featuredTitle: { color: c.text, fontSize: t.title, fontWeight: '700' },
  meta: { color: c.textMuted, fontSize: 13 },
  overview: { color: c.textMuted, fontSize: t.body, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  rowTitle: { color: c.text, fontSize: t.heading, fontWeight: '600', marginBottom: 10 },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
