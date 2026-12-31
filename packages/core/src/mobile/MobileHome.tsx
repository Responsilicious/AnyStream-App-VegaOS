import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { buildHome, cardActions, continueKey, initialFeatured, isEmpty, type CardAction, type HomeData, type LibraryRow } from '../home';
import { describeError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider } from '../providers/types';
import type { HiddenContinueStore } from '../storage/hiddenStore';
import { useSafeInsets } from '../platform';
import { cardTitle, continueCaption, formatMeta, recentSubtitle, upNextSubtitle } from '../util/format';
import { useLayout } from './layout';
import { radius, space, useTheme } from './theme';
import { Artwork, Btn, Chip, Empty, IconBtn, LandscapeCard, PosterCard, Progress, progressOf, SectionHeader, Sheet, Shelf, Skeleton, Txt } from './ui';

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
  'play-from-start': 'Play from the start',
  details: 'Details',
  'mark-watched': 'Mark as watched',
  'remove-from-row': 'Remove from Continue Watching',
};

interface Props {
  provider: MediaProvider;
  hidden: HiddenContinueStore;
  serverName: string;
  userInitial: string;
  onServer: () => void;
  onSettings: () => void;
  onPlay: (item: MediaItem) => void;
  onOpen: (item: MediaItem) => void;
  onGenre: (name: string) => void;
  onViewAllContinue: () => void;
}

/**
 * Home (docs/android-app.md): a hero for where you left off (or what's next, or what's new), Continue
 * Watching, Next Up, Recently Added per library and genre chips. A tap resumes Continue Watching and opens
 * everything else; a long press gives the card menu. Pull down to refresh.
 */
export function MobileHome(props: Props) {
  const { provider, hidden, onPlay, onOpen } = props;
  const { c } = useTheme();
  const insets = useSafeInsets();
  const { cls, width, margin, nav } = useLayout();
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

  // Card sizes: posters about a third of a phone's width, wide cards a bit less than the screen.
  const content = width - (nav === 'bar' ? 0 : nav === 'rail' ? 88 : 260);
  const poster = cls === 'compact' ? Math.round((content - 2 * margin - 2 * space.m) / 3.3) : 140;
  const wide = cls === 'compact' ? Math.round(content * 0.7) : 300;

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + space.s, paddingHorizontal: margin }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Server: ${props.serverName}. Switch server`}
        onPress={props.onServer}
        style={[styles.server, { backgroundColor: c.surfaceHigh }]}>
        <View style={[styles.dot, { backgroundColor: c.success }]} />
        <Txt variant="label" lines={1} style={{ maxWidth: 220 }}>
          {props.serverName}
        </Txt>
      </Pressable>
      <View style={{ flex: 1 }} />
      {nav === 'bar' ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Settings and profile" onPress={props.onSettings} style={styles.avatarHit}>
          <View style={[styles.avatar, { backgroundColor: c.accent }]}>
            <Txt variant="label" color={c.onAccent}>
              {props.userInitial}
            </Txt>
          </View>
        </Pressable>
      ) : null}
    </View>
  );

  if (error) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <Empty icon="server" title="Couldn't load Home" body={error} action="Try again" onAction={reload} />
      </View>
    );
  }
  if (!home) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <View style={{ paddingHorizontal: margin, gap: space.l, marginTop: space.l }}>
          <Skeleton width="100%" height={cls === 'compact' ? 220 : 300} rounded={radius.m} />
          <Skeleton width={160} height={20} rounded={4} />
          <View style={{ flexDirection: 'row', gap: space.m }}>
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} width={poster} height={poster * 1.5} />
            ))}
          </View>
        </View>
      </View>
    );
  }

  const featured = initialFeatured(home);
  const featuredIsContinue = !!featured && home.continuePlaying[0]?.id === featured.id;
  const continueRow = home.continuePlaying.filter(item => !(featuredIsContinue && item.id === featured?.id));
  const upNext = home.upNext.filter(item => item.id !== featured?.id);
  const heroSide = cls !== 'compact';

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: space.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              reload();
            }}
            colors={[c.accent as string]}
            progressBackgroundColor={c.surfaceHigh}
            progressViewOffset={insets.top}
          />
        }>
        {header}
        {isEmpty(home) ? <Empty icon="movies" title="Nothing here yet" body="Add films or shows to this server and they'll appear here." /> : null}

        {featured ? (
          <View style={[styles.hero, { marginHorizontal: margin, backgroundColor: c.surface, flexDirection: heroSide ? 'row' : 'column' }]}>
            <Pressable accessibilityLabel={`${cardTitle(featured)}, open`} onPress={() => onOpen(featured)} style={heroSide ? { flex: 1.3 } : undefined}>
              <Artwork uri={featured.backdropUrl ?? featured.landscapeUrl ?? featured.thumbUrl} title={cardTitle(featured)} style={{ width: '100%', aspectRatio: 16 / 9 }} rounded={0} />
              {progressOf(featured) > 0 ? <Progress value={progressOf(featured)} height={4} style={styles.heroProgress} /> : null}
            </Pressable>
            <View style={[styles.heroInfo, heroSide && { flex: 1, justifyContent: 'center' }]}>
              <Txt variant="labelSmall" color={c.accent}>
                {featuredIsContinue ? 'CONTINUE WATCHING' : home.upNext[0]?.id === featured.id ? 'UP NEXT' : 'NEW'}
              </Txt>
              <Txt variant={cls === 'compact' ? 'title' : 'headline'} lines={2}>
                {cardTitle(featured)}
              </Txt>
              <Txt variant="bodySmall" color={c.textMuted} lines={1}>
                {[featured.kind === 'episode' ? upNextSubtitle(featured) : formatMeta(featured), continueCaption(featured)].filter(Boolean).join('  ·  ')}
              </Txt>
              {heroSide && featured.overview ? (
                <Txt variant="bodySmall" color={c.textMuted} lines={3}>
                  {featured.overview}
                </Txt>
              ) : null}
              <View style={styles.heroButtons}>
                <Btn icon="play" label={featured.resumeMs > 0 ? 'Resume' : 'Play'} onPress={() => onPlay(featured)} grow={!heroSide} />
                <IconBtn icon="info" label="Details" tone="tonal" onPress={() => onOpen(featured)} />
              </View>
            </View>
          </View>
        ) : null}

        {continueRow.length > 0 ? (
          <>
            <SectionHeader
              title="Continue Watching"
              margin={margin}
              action={home.continueMore.length > 0 ? 'See all' : undefined}
              onAction={props.onViewAllContinue}
            />
            <Shelf
              data={continueRow}
              keyOf={i => i.id}
              margin={margin}
              render={item => (
                <LandscapeCard
                  item={item}
                  width={wide}
                  title={cardTitle(item)}
                  subtitle={continueCaption(item)}
                  playIcon
                  onPress={onPlay}
                  onLongPress={i => setMenu({ item: i, inContinue: true })}
                />
              )}
            />
          </>
        ) : null}

        {upNext.length > 0 ? (
          <>
            <SectionHeader title="Next Up" margin={margin} />
            <Shelf
              data={upNext}
              keyOf={i => i.id}
              margin={margin}
              render={item => (
                <LandscapeCard
                  item={item}
                  width={wide}
                  title={item.seriesTitle ?? item.title}
                  subtitle={upNextSubtitle(item)}
                  onPress={onOpen}
                  onLongPress={i => setMenu({ item: i, inContinue: false })}
                />
              )}
            />
          </>
        ) : null}

        {home.recentlyAdded.map(row => (
          <View key={row.library.id}>
            <SectionHeader title={`New in ${row.library.name}`} margin={margin} />
            <Shelf
              data={row.items}
              keyOf={i => i.id}
              margin={margin}
              render={item => (
                <PosterCard item={item} width={poster} caption={recentSubtitle(item)} onPress={onOpen} onLongPress={i => setMenu({ item: i, inContinue: false })} />
              )}
            />
          </View>
        ))}

        {home.genres.length > 0 ? (
          <>
            <SectionHeader title="Genres" margin={margin} />
            <View style={[styles.genres, { paddingHorizontal: margin }]}>
              {home.genres.map(g => (
                <Chip key={g.name} label={g.name} onPress={() => props.onGenre(g.name)} />
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>

      {menu ? (
        <Sheet
          title={cardTitle(menu.item)}
          subtitle={formatMeta(menu.item)}
          error={menuError}
          onClose={() => {
            setMenu(null);
            setMenuError(null);
          }}
          options={cardActions(menu.item, menu.inContinue).map(a => ({
            label: ACTION_LABELS[a],
            icon: a === 'resume' || a === 'play-from-start' ? 'play' : a === 'details' ? 'info' : a === 'mark-watched' ? 'check' : 'close',
            onPress: () => void run(menu.item, a),
          }))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: space.s, marginBottom: space.s },
  server: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 40, paddingHorizontal: space.m, borderRadius: radius.pill },
  dot: { width: 8, height: 8, borderRadius: 4 },
  avatarHit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: radius.m, overflow: 'hidden', marginBottom: space.s },
  heroProgress: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  heroInfo: { padding: space.l, gap: space.xs },
  heroButtons: { flexDirection: 'row', gap: space.s, marginTop: space.s, alignItems: 'center' },
  genres: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.s },
});
