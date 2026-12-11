import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { KindFilter, MediaItem } from '../providers/types';
import { KIND_FILTERS } from '../search';
import type { SearchController, SearchScope, SearchSnapshot } from '../search/controller';
import { hitsOn } from '../search/match';
import type { SearchGroup, SourceHit } from '../search/model';
import { cardBadge, copyChoices, searchStatus, sourceLabels } from '../search/sources';
import { cardTitle, typeYearSubtitle } from '../util/format';
import { Icon } from './Icon';
import { Art, Button, Sheet } from './parts';
import { edgeFor, posterColumns, touchColors as c, touchType as t } from './theme';
import { useWindowClass } from './useWindowClass';

interface Props {
  controller: SearchController;
  activeKey: string | undefined;
  defaultScope: SearchScope;
  onOpen: (item: MediaItem, alternatives: SourceHit[]) => void;
  onSwitchOpen: (hit: SourceHit) => Promise<string | undefined>;
}

const GAP = 12;

/**
 * Touch Search (docs/touch-ui.md): the phone's own keyboard instead of the TV's on-screen one, the same
 * cross-server search underneath (docs/cross-server-search.md). A title on another server asks before it switches.
 */
export function TouchSearch({ controller, activeKey, defaultScope, onOpen, onSwitchOpen }: Props) {
  const { cls, width } = useWindowClass();
  const edge = edgeFor(cls);
  const [snapshot, setSnapshot] = useState<SearchSnapshot>(() => controller.snapshot());
  const [menu, setMenu] = useState<{ group: SearchGroup; mode: 'open' | 'switch' } | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  useEffect(() => controller.subscribe(setSnapshot), [controller]);
  useEffect(() => {
    const { request } = controller.snapshot();
    if (!request.query && request.scope !== defaultScope) {
      controller.setRequest({ ...request, scope: defaultScope });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  const sources = controller.sources();
  const labels = useMemo(() => sourceLabels(sources), [sources]);
  const { query, filter } = snapshot.request;
  const status = searchStatus(snapshot, labels);
  const failed = snapshot.states.filter(st => st.status === 'unavailable' || st.status === 'timed-out' || st.status === 'denied');
  const columns = posterColumns(width - 2 * edge);
  const tile = Math.floor((width - 2 * edge - (columns - 1) * GAP) / columns);

  const choose = (group: SearchGroup) => {
    const here = hitsOn(group, activeKey);
    const others = group.hits.filter(h => h.sourceKey !== activeKey);
    controller.remember({ key: group.key, hitKeys: group.hits.map(h => h.key) });
    if (here.length === 1) {
      onOpen(here[0].item, others);
    } else {
      setMenuError(null);
      setMenu({ group, mode: here.length > 1 ? 'open' : 'switch' });
    }
  };

  const pick = async (hit: SourceHit) => {
    if (!menu) {
      return;
    }
    if (menu.mode === 'open') {
      setMenu(null);
      onOpen(hit.item, menu.group.hits.filter(h => h.sourceKey !== activeKey));
      return;
    }
    setSwitching(true);
    setMenuError(null);
    const problem = await onSwitchOpen(hit);
    setSwitching(false);
    if (problem) {
      setMenuError(problem);
    } else {
      setMenu(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: edge, paddingTop: 12, gap: 12 }}>
        <Text style={styles.title} accessibilityRole="header">
          Search
        </Text>
        <View style={styles.field}>
          <Icon name="search" color={c.textMuted} size={18} />
          <TextInput
            value={query}
            onChangeText={text => controller.setRequest({ ...snapshot.request, query: text })}
            placeholder={sources.length > 1 ? 'Search all your servers' : 'Films, series, episodes'}
            placeholderTextColor={c.textMuted}
            style={styles.input}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel="Search"
            selectionColor={c.accent}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => controller.setRequest({ ...snapshot.request, query: '' })} hitSlop={10}>
              <Icon name="close" color={c.textMuted} size={16} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {KIND_FILTERS.map(k => (
            <Button
              key={k.filter}
              kind={k.filter === filter ? 'chipOn' : 'chip'}
              label={k.label}
              onPress={() => controller.setRequest({ ...snapshot.request, filter: k.filter as KindFilter })}
            />
          ))}
        </ScrollView>
        {status.line ? <Text style={styles.status}>{status.line}</Text> : null}
        {failed.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {failed.slice(0, 3).map(st => (
              <Button key={st.source.key} kind="chip" label={`Retry ${labels.get(st.source.key) ?? ''}`} onPress={() => controller.retry(st.source.key)} />
            ))}
          </View>
        ) : null}
      </View>
      {snapshot.groups.length === 0 ? (
        <View style={styles.empty}>
          {snapshot.pending > 0 ? <ActivityIndicator color={c.accent} /> : <Text style={styles.status}>{status.empty ?? (query.trim() ? '' : 'Type to search your library.')}</Text>}
        </View>
      ) : (
        <FlatList
          key={columns}
          data={snapshot.groups}
          numColumns={columns}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          keyExtractor={g => g.key}
          columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
          contentContainerStyle={{ padding: edge, gap: 16 }}
          renderItem={({ item: group }) => {
            const item = group.display.item;
            const badge = cardBadge(group, labels, sources, activeKey);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${cardTitle(item)}, ${typeYearSubtitle(item)}, ${badge.label}`}
                onPress={() => choose(group)}
                style={({ pressed }) => [{ width: tile }, pressed && { opacity: 0.7 }]}>
                <View style={{ borderRadius: 10, overflow: 'hidden' }}>
                  <Art uri={item.posterUrl ?? item.thumbUrl} title={cardTitle(item)} style={{ width: tile, height: Math.round(tile * 1.5) }} />
                </View>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {item.kind === 'episode' ? `${cardTitle(item)}: ${item.title}` : cardTitle(item)}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {typeYearSubtitle(item)}
                </Text>
                {sources.length > 1 ? (
                  <Text style={[styles.cardSub, badge.current && { color: c.accent }]} numberOfLines={1}>
                    {badge.label}
                  </Text>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}
      {menu ? (
        <Sheet
          title={cardTitle(menu.group.display.item)}
          subtitle={menu.mode === 'switch' ? 'Not on this server. Open it on another? The app switches server first.' : 'More than one copy here. Which one?'}
          error={menuError}
          onClose={() => !switching && setMenu(null)}
          actions={copyChoices(menu.mode === 'open' ? hitsOn(menu.group, activeKey) : menu.group.hits, labels).map(choice => ({
            label: `${choice.label}${choice.detail ? `  ·  ${choice.detail}` : ''}`,
            disabled: switching,
            onPress: () => void pick(choice.hit),
          }))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: c.text, fontSize: t.title + 2, fontWeight: '700' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderStrong,
  },
  input: { flex: 1, color: c.text, fontSize: 16, paddingVertical: 8 },
  status: { color: c.textMuted, fontSize: 13 },
  empty: { flex: 1, alignItems: 'center', paddingTop: 48 },
  cardTitle: { color: c.text, fontSize: 13, fontWeight: '600', marginTop: 6 },
  cardSub: { color: c.textMuted, fontSize: 11, marginTop: 2 },
});
