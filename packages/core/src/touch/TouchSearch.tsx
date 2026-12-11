import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { MediaItem } from '../providers/types';
import { KIND_FILTERS } from '../search';
import { ALL_SOURCES, type SearchController, type SearchScope, type SearchSnapshot } from '../search/controller';
import { hitsOn } from '../search/match';
import type { SearchGroup, SourceHit } from '../search/model';
import { cardBadge, copyChoices, searchStatus, sourceLabels } from '../search/sources';
import { colors } from '../theme';
import { cardTitle, typeYearSubtitle } from '../util/format';
import { Icon } from './Icon';
import { Chip, IconButton, Sheet, SheetRow, WideTile } from './parts';
import { SourceSheet } from './SourceSheet';
import { t, wideColumns } from './theme';

interface Props {
  controller: SearchController;
  activeKey: string | undefined;
  defaultScope: SearchScope;
  onOpen: (item: MediaItem, alternatives: SourceHit[]) => void;
  onSwitchOpen: (hit: SourceHit) => Promise<string | undefined>;
  width: number;
  bottomInset: number;
}

type Menu = { name: 'copies'; group: SearchGroup; mode: 'open' | 'switch' } | { name: 'scope' };

/**
 * Search with the phone's own keyboard, across every connected server (docs/cross-server-search.md): the same
 * controller and rules as the TV screen, results as 16:9 cards with the server badge when there are several.
 */
export function TouchSearch({ controller, activeKey, defaultScope, onOpen, onSwitchOpen, width, bottomInset }: Props) {
  const [snapshot, setSnapshot] = useState<SearchSnapshot>(() => controller.snapshot());
  const [menu, setMenu] = useState<Menu | undefined>(undefined);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => controller.subscribe(setSnapshot), [controller]);

  useEffect(() => {
    const { request } = controller.snapshot();
    if (!request.query && request.scope !== defaultScope) {
      controller.setRequest({ ...request, scope: defaultScope });
    }
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  const sources = controller.sources();
  const labels = useMemo(() => sourceLabels(sources), [sources]);
  const many = sources.length > 1;
  const { query, filter, scope } = snapshot.request;
  const status = searchStatus(snapshot, labels);
  const failed = snapshot.states.filter(st => st.status === 'unavailable' || st.status === 'timed-out' || st.status === 'denied');
  const loading = snapshot.pending > 0 && snapshot.groups.length === 0;

  const choose = (group: SearchGroup) => {
    Keyboard.dismiss();
    controller.remember({ key: group.key, hitKeys: group.hits.map(h => h.key) });
    const here = hitsOn(group, activeKey);
    const others = group.hits.filter(h => h.sourceKey !== activeKey);
    if (here.length === 1) {
      onOpen(here[0].item, others);
    } else if (here.length > 1) {
      setMenu({ name: 'copies', group, mode: 'open' });
    } else {
      setMenu({ name: 'copies', group, mode: 'switch' });
    }
  };

  const columns = wideColumns(width - t.margin * 2);
  const cardWidth = Math.floor((width - t.margin * 2 - (columns - 1) * t.gap) / columns);
  const scopeLabel = scope === ALL_SOURCES ? `All servers (${sources.length})` : labels.get(scope) ?? 'One server';

  return (
    <View style={styles.screen}>
      <View style={styles.field}>
        <Icon name="search" size={20} color={colors.textMuted} />
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={text => controller.setRequest({ ...snapshot.request, query: text })}
          placeholder={many ? 'Search all your servers' : 'Search your library'}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => Keyboard.dismiss()}
          selectionColor={colors.accent}
          accessibilityLabel="Search"
        />
        {query ? <IconButton icon="close" label="Clear search" size={18} onPress={() => controller.setRequest({ ...snapshot.request, query: '' })} /> : null}
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {KIND_FILTERS.map(entry => (
            <Chip key={entry.filter} label={entry.label} selected={filter === entry.filter} onPress={() => controller.setRequest({ ...snapshot.request, filter: entry.filter })} />
          ))}
          {many ? <Chip label={scopeLabel} icon="server" trailing="chevronDown" onPress={() => setMenu({ name: 'scope' })} /> : null}
        </ScrollView>
      </View>

      {status.line ? <Text style={styles.status}>{status.line}</Text> : null}
      {failed.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {failed.map(st => (
            <Chip key={st.source.key} label={`Retry ${labels.get(st.source.key) ?? st.source.label}`} onPress={() => controller.retry(st.source.key)} />
          ))}
        </ScrollView>
      ) : null}

      {loading ? <ActivityIndicator color={colors.accent} size="large" style={styles.spinner} /> : null}
      {status.empty ? <Text style={styles.empty}>{status.empty}</Text> : null}
      {!query.trim() && !loading ? (
        <Pressable style={styles.hint} onPress={() => inputRef.current?.focus()}>
          <Text style={styles.empty}>Find a movie, series or episode by its title.</Text>
        </Pressable>
      ) : null}

      {snapshot.groups.length > 0 ? (
        <FlatList
          key={`results-${columns}`}
          data={snapshot.groups}
          numColumns={columns}
          keyExtractor={group => group.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: t.margin, paddingTop: 6, paddingBottom: bottomInset + t.margin }}
          renderItem={({ item: group, index }) => (
            <View style={{ marginRight: (index + 1) % columns === 0 ? 0 : t.gap, marginBottom: t.gap + 4 }}>
              <WideTile
                title={cardTitle(group.display.item)}
                subtitle={typeYearSubtitle(group.display.item)}
                badge={many ? cardBadge(group, labels, sources, activeKey).label : undefined}
                imageUrl={group.display.item.landscapeUrl}
                width={cardWidth}
                onPress={() => choose(group)}
              />
            </View>
          )}
        />
      ) : null}

      <Sheet visible={menu?.name === 'scope'} title="Search which servers?" onClose={() => setMenu(undefined)}>
        {[{ scope: ALL_SOURCES, label: 'All servers' }, ...sources.map(src => ({ scope: src.key, label: labels.get(src.key) ?? src.label }))].map(option => (
          <SheetRow
            key={option.scope}
            label={option.label}
            selected={option.scope === scope}
            onPress={() => {
              controller.setRequest({ ...snapshot.request, scope: option.scope });
              setMenu(undefined);
            }}
          />
        ))}
      </Sheet>

      {menu?.name === 'copies' ? (
        <SourceSheet
          title={cardTitle(menu.group.display.item)}
          choices={copyChoices(menu.mode === 'open' ? hitsOn(menu.group, activeKey) : menu.group.hits, labels)}
          mode={menu.mode}
          onOpen={hit => {
            setMenu(undefined);
            onOpen(hit.item, menu.group.hits.filter(h => h.sourceKey !== activeKey));
          }}
          onSwitch={onSwitchOpen}
          onClose={() => setMenu(undefined)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: t.margin,
    marginTop: 4,
    paddingLeft: 12,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, color: colors.text, fontSize: t.text.body, marginLeft: 8, paddingVertical: 0 },
  chips: { paddingHorizontal: t.margin, paddingVertical: 10 },
  status: { color: colors.textMuted, fontSize: t.text.small, paddingHorizontal: t.margin, marginBottom: 4 },
  spinner: { marginTop: 40 },
  empty: { color: colors.textMuted, fontSize: t.text.body, textAlign: 'center', marginTop: 24, paddingHorizontal: 24 },
  hint: { paddingVertical: 8 },
});
