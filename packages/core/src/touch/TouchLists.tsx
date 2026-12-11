import { useEffect, useState } from 'react';
import { BackHandler, FlatList, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { selectContinuePlaying } from '../home';
import { describeError } from '../providers/jellyfin';
import type { GenreTile, MediaItem, MediaProvider } from '../providers/types';
import type { HiddenContinueStore } from '../storage/hiddenStore';
import { colors } from '../theme';
import { cardTitle, continueCaption, continueSubtitle } from '../util/format';
import { useInsets } from './device';
import { PosterTile, Status, TopHeader, WideTile } from './parts';
import { posterColumns, t, wideColumns } from './theme';

function useBack(onBack: () => void) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
}

/** The genres as picture tiles, two or more to a row. Shown as a section inside the shell. */
export function TouchGenres({ provider, onGenre, width, bottomInset }: { provider: MediaProvider; onGenre: (name: string) => void; width: number; bottomInset: number }) {
  const [genres, setGenres] = useState<GenreTile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError(null);
    provider.getGenres().then(
      found => !cancelled && setGenres(found),
      e => !cancelled && setError(describeError(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [provider, attempt]);

  if (!genres) {
    return <Status loading={!error} error={error} onRetry={() => setAttempt(n => n + 1)} />;
  }
  const columns = Math.max(2, Math.floor((width - t.margin * 2) / 170));
  const tile = Math.floor((width - t.margin * 2 - (columns - 1) * t.gap) / columns);
  return (
    <FlatList
      key={`genres-${columns}`}
      data={genres}
      numColumns={columns}
      keyExtractor={g => g.name}
      contentContainerStyle={{ paddingHorizontal: t.margin, paddingTop: 4, paddingBottom: bottomInset + t.margin }}
      ListEmptyComponent={<Status empty="No genres on this server." />}
      renderItem={({ item, index }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.name}
          onPress={() => onGenre(item.name)}
          style={({ pressed }) => [
            styles.genre,
            { width: tile, height: Math.round(tile * 0.5), marginRight: (index + 1) % columns === 0 ? 0 : t.gap },
            pressed && styles.pressed,
          ]}>
          {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
          <View style={styles.genreShade} />
          <Text style={styles.genreName} numberOfLines={2}>
            {item.name}
          </Text>
        </Pressable>
      )}
    />
  );
}

/** One genre's titles, newest first, as a poster grid. */
export function TouchGenreTitles({ provider, genre, onOpen, onBack }: { provider: MediaProvider; genre: string; onOpen: (item: MediaItem) => void; onBack: () => void }) {
  useBack(onBack);
  const insets = useInsets();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError(null);
    provider.getByGenre(genre, 'all', 200).then(
      found => !cancelled && setItems(found),
      e => !cancelled && setError(describeError(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [provider, genre, attempt]);

  const inner = width - insets.left - insets.right;
  const columns = posterColumns(inner - t.margin * 2);
  const tile = Math.floor((inner - t.margin * 2 - (columns - 1) * t.gap) / columns);
  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <TopHeader title={genre} onBack={onBack} />
      {!items ? (
        <Status loading={!error} error={error} onRetry={() => setAttempt(n => n + 1)} />
      ) : (
        <FlatList
          key={`g-${columns}`}
          data={items}
          numColumns={columns}
          keyExtractor={i => i.id}
          ListEmptyComponent={<Status empty={`Nothing in ${genre} yet.`} />}
          contentContainerStyle={{ paddingHorizontal: t.margin, paddingBottom: insets.bottom + t.margin }}
          renderItem={({ item, index }) => (
            <View style={{ marginRight: (index + 1) % columns === 0 ? 0 : t.gap, marginBottom: t.gap }}>
              <PosterTile item={item} width={tile} subtitle={item.year ? String(item.year) : undefined} onPress={onOpen} />
            </View>
          )}
        />
      )}
    </View>
  );
}

/** See all for Continue Watching. */
export function TouchContinue({ provider, hidden, onOpen, onBack }: { provider: MediaProvider; hidden: HiddenContinueStore; onOpen: (item: MediaItem) => void; onBack: () => void }) {
  useBack(onBack);
  const insets = useInsets();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    provider.getContinuePlaying().then(
      found => {
        if (!cancelled) {
          const { row, more } = selectContinuePlaying(found, Date.now(), hidden.get());
          setItems([...row, ...more]);
        }
      },
      e => !cancelled && setError(describeError(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [provider, hidden]);

  const inner = width - insets.left - insets.right;
  const columns = wideColumns(inner - t.margin * 2);
  const tile = Math.floor((inner - t.margin * 2 - (columns - 1) * t.gap) / columns);
  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <TopHeader title="Continue Watching" onBack={onBack} />
      {!items ? (
        <Status loading={!error} error={error} />
      ) : (
        <FlatList
          key={`c-${columns}`}
          data={items}
          numColumns={columns}
          keyExtractor={i => i.id}
          ListEmptyComponent={<Status empty="Nothing in progress." />}
          contentContainerStyle={{ paddingHorizontal: t.margin, paddingBottom: insets.bottom + t.margin }}
          renderItem={({ item, index }) => (
            <View style={{ marginRight: (index + 1) % columns === 0 ? 0 : t.gap, marginBottom: t.gap + 4 }}>
              <WideTile
                title={cardTitle(item)}
                subtitle={continueSubtitle(item)}
                caption={continueCaption(item)}
                imageUrl={item.landscapeUrl}
                progress={item.runtimeMs ? item.resumeMs / item.runtimeMs : 0}
                width={tile}
                onPress={() => onOpen(item)}
              />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  pressed: { opacity: 0.6 },
  genre: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface, marginBottom: t.gap, justifyContent: 'flex-end' },
  genreShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,16,27,0.5)' },
  genreName: { color: colors.text, fontSize: t.text.heading, fontWeight: '800', padding: 10 },
});
