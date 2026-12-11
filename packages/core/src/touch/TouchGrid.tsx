import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { describeError } from '../providers/jellyfin';
import type { MediaItem } from '../providers/types';
import { Notice, Poster, ScreenHeader } from './parts';
import { edgeFor, posterColumns, touchColors as c } from './theme';
import { useWindowClass } from './useWindowClass';

const GAP = 12;

/** A titled poster grid for a list that loads in one go: a genre, or everything in Continue Playing. */
export function TouchGrid({ title, load, onOpen, onBack }: { title: string; load: () => Promise<MediaItem[]>; onOpen: (item: MediaItem) => void; onBack: () => void }) {
  const { cls, width } = useWindowClass();
  const edge = edgeFor(cls);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    load().then(
      found => !cancelled && setItems(found),
      e => !cancelled && setError(describeError(e)),
    );
    return () => {
      cancelled = true;
    };
    // `load` is rebuilt on every render by the caller; the title says what it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, attempt]);

  const columns = posterColumns(width - 2 * edge);
  const tile = Math.floor((width - 2 * edge - (columns - 1) * GAP) / columns);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={title} onBack={onBack} edge={edge} />
      {error ? (
        <Notice text={`Couldn't load ${title}. ${error}`} action="Try again" onAction={() => setAttempt(n => n + 1)} />
      ) : !items ? (
        <ActivityIndicator color={c.accent} size="large" style={{ marginTop: 64 }} />
      ) : items.length === 0 ? (
        <Notice text="Nothing here." />
      ) : (
        <FlatList
          key={columns}
          data={items}
          numColumns={columns}
          keyExtractor={i => i.id}
          columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
          contentContainerStyle={{ paddingHorizontal: edge, paddingBottom: 24, gap: 16 }}
          renderItem={({ item }) => <Poster item={item} width={tile} onPress={onOpen} />}
        />
      )}
    </View>
  );
}
