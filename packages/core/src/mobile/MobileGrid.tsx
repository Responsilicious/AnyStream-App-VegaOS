import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeInsets } from '../platform';
import { describeError } from '../providers/jellyfin';
import type { MediaItem } from '../providers/types';
import { posterColumns, useLayout } from './layout';
import { space, useTheme } from './theme';
import { Empty, PosterCard, Skeleton, TopBar } from './ui';

const GAP = space.m;
const ROW_GAP = space.l;

/** A titled poster grid for a list that loads in one go: a genre, or everything in Continue Watching. */
export function MobileGrid({ title, load, onOpen, onBack }: { title: string; load: () => Promise<MediaItem[]>; onOpen: (item: MediaItem) => void; onBack: () => void }) {
  const { c } = useTheme();
  const insets = useSafeInsets();
  const { cls, width, margin } = useLayout();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [measured, setMeasured] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setItems(null);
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

  const inner = (measured ?? width - insets.left - insets.right) - 2 * margin;
  const columns = posterColumns(inner, cls);
  const tile = Math.floor((inner - (columns - 1) * GAP) / columns);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} onLayout={e => setMeasured(e.nativeEvent.layout.width)}>
      <TopBar title={title} onBack={onBack} />
      {error ? (
        <Empty icon="info" title={`Couldn't load ${title}`} body={error} action="Try again" onAction={() => setAttempt(n => n + 1)} />
      ) : !items ? (
        <View style={{ paddingHorizontal: margin, paddingTop: space.s, gap: ROW_GAP }} accessibilityLabel={`Loading ${title}`}>
          {[0, 1, 2].map(r => (
            <View key={r} style={{ flexDirection: 'row', gap: GAP }}>
              {Array.from({ length: columns }, (_, i) => (
                <View key={i} style={{ gap: space.s }}>
                  <Skeleton width={tile} height={Math.round(tile * 1.5)} />
                  <Skeleton width={Math.round(tile * 0.7)} height={12} rounded={4} />
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : items.length === 0 ? (
        <Empty icon="grid" title="Nothing here" body="There are no titles in this list yet." />
      ) : (
        <FlatList
          key={columns}
          data={items}
          numColumns={columns}
          keyExtractor={i => i.id}
          columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
          contentContainerStyle={{ paddingHorizontal: margin, paddingTop: space.s, paddingBottom: insets.bottom + space.xxl, gap: ROW_GAP }}
          renderItem={({ item }) => <PosterCard item={item} width={tile} onPress={onOpen} />}
          initialNumToRender={columns * 4}
          windowSize={7}
        />
      )}
    </View>
  );
}
