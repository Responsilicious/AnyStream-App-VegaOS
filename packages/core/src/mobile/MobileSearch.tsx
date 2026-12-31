import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeInsets } from '../platform';
import type { KindFilter, MediaItem } from '../providers/types';
import { KIND_FILTERS } from '../search';
import { ALL_SOURCES, type SearchController, type SearchScope, type SearchSnapshot } from '../search/controller';
import { hitsOn } from '../search/match';
import type { SearchGroup, SourceHit } from '../search/model';
import { cardBadge, copyChoices, searchStatus, sourceLabels } from '../search/sources';
import { useBack } from '../useBack';
import { cardTitle, typeYearSubtitle } from '../util/format';
import { Icon } from './Icon';
import { posterColumns, useLayout } from './layout';
import { radius, space, TARGET, useTheme } from './theme';
import { Artwork, Chip, Empty, IconBtn, PosterCard, SectionHeader, Sheet, Skeleton, Txt } from './ui';

interface Props {
  controller: SearchController;
  activeKey: string | undefined;
  defaultScope: SearchScope;
  onOpen: (item: MediaItem, alternatives: SourceHit[]) => void;
  onSwitchOpen: (hit: SourceHit) => Promise<string | undefined>;
}

const GAP = space.m;
const RECENT_MAX = 8;
/** Recent searches for this session only: memory, never saved. Newest first. */
const recent: string[] = [];

function rememberQuery(query: string) {
  const term = query.trim();
  if (!term) {
    return;
  }
  const at = recent.findIndex(r => r.toLowerCase() === term.toLowerCase());
  if (at >= 0) {
    recent.splice(at, 1);
  }
  recent.unshift(term);
  recent.length = Math.min(recent.length, RECENT_MAX);
}

type Section = 'movies' | 'shows' | 'episodes' | 'other';
const SECTION_TITLES: Record<Section, string> = { movies: 'Movies', shows: 'Shows', episodes: 'Episodes', other: 'More' };

function sectionOf(group: SearchGroup): Section {
  switch (group.kind) {
    case 'movie':
      return 'movies';
    case 'series':
      return 'shows';
    case 'episode':
      return 'episodes';
    default:
      return 'other';
  }
}

/** One row of the results list: a section heading, a row of posters, or one episode. */
type Row =
  | { type: 'header'; key: string; title: string; count: number }
  | { type: 'posters'; key: string; groups: SearchGroup[] }
  | { type: 'episode'; key: string; group: SearchGroup };

/**
 * Search (docs/android-app.md): the phone's own keyboard and a large rounded field, the same cross-server search
 * underneath (docs/cross-server-search.md). Results come grouped as Movies, Shows and Episodes. A title only on
 * another server asks before the app switches server to open it.
 */
export function MobileSearch({ controller, activeKey, defaultScope, onOpen, onSwitchOpen }: Props) {
  const { c } = useTheme();
  const insets = useSafeInsets();
  const { cls, width, margin, nav } = useLayout();
  const [snapshot, setSnapshot] = useState<SearchSnapshot>(() => controller.snapshot());
  const [menu, setMenu] = useState<{ group: SearchGroup; mode: 'open' | 'switch' } | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [scopeSheet, setScopeSheet] = useState(false);
  const [recents, setRecents] = useState<string[]>(() => [...recent]);
  const [measured, setMeasured] = useState<number | null>(null);
  const input = useRef<TextInput>(null);

  useEffect(() => controller.subscribe(setSnapshot), [controller]);
  useEffect(() => {
    const { request } = controller.snapshot();
    // Only when the screen opens: a scope the viewer picks stays until they change it.
    if (!request.query && request.scope !== defaultScope) {
      controller.setRequest({ ...request, scope: defaultScope });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  useBack(() => {
    if (menu) {
      if (!switching) {
        setMenu(null);
      }
      return true;
    }
    if (scopeSheet) {
      setScopeSheet(false);
      return true;
    }
    return false;
  });

  const sources = controller.sources();
  const labels = useMemo(() => sourceLabels(sources), [sources]);
  const many = sources.length > 1;
  const { query, filter, scope } = snapshot.request;
  const status = searchStatus(snapshot, labels);
  const failed = snapshot.states.filter(st => st.status === 'unavailable' || st.status === 'timed-out' || st.status === 'denied');
  const setQuery = (text: string) => controller.setRequest({ ...snapshot.request, query: text });
  const commit = (text: string) => {
    rememberQuery(text);
    setRecents([...recent]);
  };

  const content = measured ?? width - insets.left - insets.right - (nav === 'bar' ? 0 : nav === 'rail' ? 88 : 260);
  const inner = content - 2 * margin;
  const columns = posterColumns(inner, cls);
  const tile = Math.floor((inner - (columns - 1) * GAP) / columns);
  const thumb = cls === 'compact' ? 136 : 176;

  const rows = useMemo(() => {
    const bySection = new Map<Section, SearchGroup[]>();
    for (const g of snapshot.groups) {
      const s = sectionOf(g);
      bySection.set(s, [...(bySection.get(s) ?? []), g]);
    }
    const out: Row[] = [];
    for (const s of ['movies', 'shows', 'episodes', 'other'] as Section[]) {
      const groups = bySection.get(s);
      if (!groups?.length) {
        continue;
      }
      out.push({ type: 'header', key: `h-${s}`, title: SECTION_TITLES[s], count: groups.length });
      if (s === 'episodes') {
        groups.forEach(g => out.push({ type: 'episode', key: g.key, group: g }));
      } else {
        for (let i = 0; i < groups.length; i += columns) {
          out.push({ type: 'posters', key: `${s}-${i}`, groups: groups.slice(i, i + columns) });
        }
      }
    }
    return out;
  }, [snapshot.groups, columns]);

  const choose = (group: SearchGroup) => {
    commit(query);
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
    if (!menu || switching) {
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

  const badgeOf = (group: SearchGroup) => (many ? cardBadge(group, labels, sources, activeKey) : null);

  const renderRow = ({ item: row }: { item: Row }) => {
    if (row.type === 'header') {
      return <SectionHeader title={`${row.title}  ·  ${row.count}`} margin={margin} />;
    }
    if (row.type === 'posters') {
      return (
        <View style={{ flexDirection: 'row', gap: GAP, paddingHorizontal: margin, marginBottom: space.l }}>
          {row.groups.map(group => {
            const item = group.display.item;
            const badge = badgeOf(group);
            return (
              <PosterCard
                key={group.key}
                item={{ ...item, title: cardTitle(item) }}
                width={tile}
                onPress={() => choose(group)}
                caption={[item.year ? String(item.year) : '', badge?.label ?? ''].filter(Boolean).join('  ·  ') || ' '}
              />
            );
          })}
        </View>
      );
    }
    const item = row.group.display.item;
    const badge = badgeOf(row.group);
    const sub = [typeYearSubtitle(item), badge?.label].filter(Boolean).join('  ·  ');
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${cardTitle(item)}, ${item.title}, ${sub}`}
        onPress={() => choose(row.group)}
        android_ripple={{ color: c.outline }}
        style={[styles.episode, { paddingHorizontal: margin }]}>
        <Artwork uri={item.thumbUrl ?? item.landscapeUrl ?? item.posterUrl} title={cardTitle(item)} style={{ width: thumb, height: Math.round((thumb * 9) / 16) }} rounded={radius.s} />
        <View style={styles.fill}>
          <Txt variant="label" lines={1}>
            {cardTitle(item)}
          </Txt>
          <Txt variant="bodySmall" lines={2}>
            {item.title}
          </Txt>
          <Txt variant="labelSmall" color={badge?.current ? c.accent : c.textFaint} lines={1}>
            {sub}
          </Txt>
        </View>
      </Pressable>
    );
  };

  const term = query.trim();
  const scopeLabel = scope === ALL_SOURCES ? `All servers (${sources.length})` : labels.get(scope) ?? 'One server';

  let body;
  if (!term) {
    body =
      recents.length > 0 ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: space.xxl }}>
          <SectionHeader
            title="Recent searches"
            margin={margin}
            action="Clear"
            onAction={() => {
              recent.length = 0;
              setRecents([]);
            }}
          />
          {recents.map(r => (
            <Pressable
              key={r}
              accessibilityRole="button"
              accessibilityLabel={`Search for ${r}`}
              onPress={() => setQuery(r)}
              android_ripple={{ color: c.outline }}
              style={[styles.recent, { paddingLeft: margin, paddingRight: margin - space.m }]}>
              <Icon name="timer" color={c.textMuted} size={20} />
              <Txt variant="body" lines={1} style={styles.fill}>
                {r}
              </Txt>
              <IconBtn
                icon="close"
                size={18}
                label={`Remove ${r} from recent searches`}
                onPress={() => {
                  const at = recent.indexOf(r);
                  if (at >= 0) {
                    recent.splice(at, 1);
                  }
                  setRecents([...recent]);
                }}
              />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Empty icon="search" title={many ? 'Search all your servers' : 'Search your library'} body="Find movies, shows and episodes by title." />
      );
  } else if (snapshot.groups.length === 0 && snapshot.pending > 0) {
    body = (
      <View style={{ paddingHorizontal: margin, paddingTop: space.l, gap: space.l }} accessibilityLabel="Searching">
        <Skeleton width={120} height={20} rounded={4} />
        <View style={{ flexDirection: 'row', gap: GAP }}>
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} width={tile} height={Math.round(tile * 1.5)} />
          ))}
        </View>
      </View>
    );
  } else if (snapshot.groups.length === 0) {
    body = (
      <Empty
        icon="search"
        title={status.empty ?? `No results for “${term}”`}
        body={filter !== 'all' ? 'Try searching everything.' : 'Check the spelling or try fewer words.'}
        action={filter !== 'all' ? 'Search everything' : undefined}
        onAction={() => controller.setRequest({ ...snapshot.request, filter: 'all' })}
      />
    );
  } else {
    body = (
      <FlatList
        data={rows}
        keyExtractor={r => r.key}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: space.xxl }}
        initialNumToRender={8}
        windowSize={7}
      />
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: c.background }]} onLayout={e => setMeasured(e.nativeEvent.layout.width)}>
      <View style={{ paddingTop: insets.top + space.m, paddingHorizontal: margin, gap: space.s }}>
        <Pressable onPress={() => input.current?.focus()} style={[styles.field, { backgroundColor: c.surfaceHigh }]} accessible={false}>
          <Icon name="search" color={c.textMuted} size={22} />
          <TextInput
            ref={input}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={e => commit(e.nativeEvent.text)}
            placeholder={many ? 'Search all your servers' : 'Movies, shows, episodes'}
            placeholderTextColor={c.textFaint}
            style={[styles.input, { color: c.text }]}
            autoFocus={false}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            enterKeyHint="search"
            accessibilityLabel="Search"
            selectionColor={c.accent as string}
            cursorColor={c.accent as string}
            maxFontSizeMultiplier={1.6}
          />
          {query ? (
            <IconBtn
              icon="close"
              size={20}
              label="Clear search"
              onPress={() => {
                setQuery('');
                input.current?.focus();
              }}
            />
          ) : null}
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: margin, gap: space.s, paddingTop: space.xs }}>
        {many ? <Chip label={scopeLabel} icon="server" onPress={() => setScopeSheet(true)} /> : null}
        {KIND_FILTERS.map(k => (
          <Chip
            key={k.filter}
            label={k.filter === 'series' ? 'Shows' : k.label}
            selected={k.filter === filter}
            onPress={() => controller.setRequest({ ...snapshot.request, filter: k.filter as KindFilter })}
          />
        ))}
      </ScrollView>
      {term && (status.line || failed.length > 0) ? (
        <View style={{ paddingHorizontal: margin, gap: space.xs }}>
          {status.line ? (
            <Txt variant="bodySmall" color={c.textMuted} style={{ paddingTop: space.xs }}>
              {status.line}
            </Txt>
          ) : null}
          {failed.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {failed.slice(0, 3).map(st => (
                <Chip key={st.source.key} icon="replay10" label={`Retry ${labels.get(st.source.key) ?? ''}`} onPress={() => controller.retry(st.source.key)} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.fill}>{body}</View>
      {scopeSheet ? (
        <Sheet
          title="Search on"
          onClose={() => setScopeSheet(false)}
          options={[
            { scope: ALL_SOURCES, label: `All servers (${sources.length})` },
            ...sources.map(src => ({ scope: src.key, label: labels.get(src.key) ?? src.label })),
          ].map(o => ({
            label: o.label,
            selected: o.scope === scope,
            icon: 'server' as const,
            onPress: () => {
              setScopeSheet(false);
              controller.setRequest({ ...snapshot.request, scope: o.scope });
            },
          }))}
        />
      ) : null}
      {menu ? (
        <Sheet
          title={cardTitle(menu.group.display.item)}
          subtitle={
            switching
              ? 'Switching server…'
              : menu.mode === 'switch'
                ? 'Not on this server. Open it on another? The app switches server first.'
                : 'More than one copy here. Which one?'
          }
          error={menuError}
          onClose={() => !switching && setMenu(null)}
          options={copyChoices(menu.mode === 'open' ? hitsOn(menu.group, activeKey) : menu.group.hits, labels).map(choice => ({
            label: choice.label,
            detail: choice.detail || undefined,
            icon: 'server' as const,
            onPress: () => void pick(choice.hit),
          }))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 56,
    paddingLeft: space.l,
    paddingRight: space.xs,
    borderRadius: radius.pill,
  },
  input: { flex: 1, fontSize: 17, paddingVertical: space.m, minHeight: TARGET },
  recent: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.l },
  episode: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, minHeight: 72 },
});
