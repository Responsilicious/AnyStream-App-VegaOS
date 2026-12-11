import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BrowseController, type BrowseState } from '../library/browseController';
import { scopeKey, type LibraryPrefsStore, type ViewScope } from '../library/prefsStore';
import {
  DEFAULT_VIEW,
  EMPTY_FILTERS,
  activeFilterCount,
  filterChips,
  pageNoun,
  removeChip,
  sameView,
  sortLabel,
  sortOptions,
  toggleGenre,
  validateView,
  watchLabel,
  watchOptions,
  yearPresets,
  type MediaPage,
} from '../library/viewState';
import { describeError } from '../providers/jellyfin';
import type { Library, LibraryCapabilities, LibraryFacets, LibraryView, MediaItem, MediaProvider } from '../providers/types';
import type { BrowseMemory } from '../screens/BrowseScreen';
import { colors } from '../theme';
import { Chip, PosterTile, Sheet, SheetRow, Status, TButton } from './parts';
import { posterColumns, t } from './theme';

interface Props {
  provider: MediaProvider;
  page: MediaPage;
  prefs: LibraryPrefsStore;
  onOpen: (item: MediaItem) => void;
  memory: { current: BrowseMemory | undefined };
  /** Width the grid has (the window less any rail and cutouts), and room to leave under it for the tab bar. */
  width: number;
  bottomInset: number;
}

const PAGE_SIZE = 60;

interface Ready {
  library: Library;
  scope: ViewScope;
  caps: LibraryCapabilities;
  facets: LibraryFacets;
  controller: BrowseController<MediaItem>;
}

type Phase = { name: 'loading' } | { name: 'error'; message: string } | { name: 'ready' } | { name: 'empty-library' };

/**
 * Movies and Series for touch: library pills, Sort and Filter buttons with removable filter chips, then a poster
 * grid that loads more as it scrolls. Filters and sort are the server's, with the same saved views as the TV
 * pages (library/viewState.ts), edited in a sheet and applied with one button.
 */
export function TouchBrowse({ provider, page, prefs, onOpen, memory, width, bottomInset }: Props) {
  const { height } = useWindowDimensions();
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [library, setLibrary] = useState<Library | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [ready, setReady] = useState<Ready | null>(null);
  const [results, setResults] = useState<BrowseState<MediaItem> | null>(null);
  const [sheet, setSheet] = useState<{ kind: 'sort' | 'filters'; draft: LibraryView; pending: boolean; error: string | null } | null>(null);
  const [chipError, setChipError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const openedId = useRef<string | undefined>(undefined);
  const attempt = useRef(0);
  const listRef = useRef<FlatList<MediaItem>>(null);

  useEffect(() => {
    let cancelled = false;
    setPhase({ name: 'loading' });
    const kind = page === 'series' ? 'tvshows' : 'movies';
    provider.getLibraries().then(
      all => {
        if (cancelled) {
          return;
        }
        const found = all.filter(l => l.kind === kind);
        setLibraries(found);
        const remembered = memory.current && found.find(l => l.id === memory.current?.libraryId);
        setLibrary(remembered ?? found[0] ?? null);
        if (found.length === 0) {
          setPhase({ name: 'empty-library' });
        }
      },
      e => !cancelled && setPhase({ name: 'error', message: describeError(e) }),
    );
    return () => {
      cancelled = true;
    };
    // memory is stable for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, page, retry]);

  useEffect(() => {
    if (!library) {
      return undefined;
    }
    const mine = ++attempt.current;
    const abort = new AbortController();
    const scope: ViewScope = { provider: provider.kind, serverId: provider.session.server.id, userId: provider.session.userId, libraryId: library.id, page };
    const key = scopeKey(scope);
    let controller: BrowseController<MediaItem> | undefined;
    let unsubscribe: (() => void) | undefined;

    const start = (caps: LibraryCapabilities, facets: LibraryFacets, initial: LibraryView) => {
      controller = new BrowseController<MediaItem>(
        {
          query: (v, s, limit, signal) => provider.queryLibrary(library, v, s, limit, signal),
          count: caps.exactCounts ? (v, signal) => provider.countLibrary(library, v, signal) : undefined,
        },
        { pageSize: PAGE_SIZE, onCommit: v => prefs.save(scope, v) },
        initial,
      );
      unsubscribe = controller.subscribe(setResults);
      setReady({ library, scope, caps, facets, controller });
      return controller;
    };

    setPhase({ name: 'loading' });
    setReady(null);
    setResults(null);
    setChipError(null);

    const kept = memory.current;
    if (kept && kept.scope === key && kept.state.loaded) {
      const c = start(kept.caps, kept.facets, kept.state.applied);
      c.restore(kept.state);
      openedId.current = kept.focusedId;
      setPhase({ name: 'ready' });
    } else {
      openedId.current = undefined;
      (async () => {
        try {
          const caps = await provider.getLibraryCapabilities(library, abort.signal);
          const facets: LibraryFacets = caps.genres ? await provider.getLibraryFacets(library, abort.signal) : { genres: [] };
          if (mine !== attempt.current) {
            return;
          }
          const checked = validateView(prefs.get(scope) ?? DEFAULT_VIEW, page, caps, facets);
          const c = start(caps, facets, checked.view);
          const result = await c.apply(checked.view);
          if (mine !== attempt.current) {
            return;
          }
          if (result.outcome === 'failed') {
            setPhase({ name: 'error', message: describeError(result.error) });
          } else if (result.outcome === 'applied') {
            setPhase({ name: 'ready' });
          }
        } catch (e) {
          if (mine === attempt.current && !abort.signal.aborted) {
            setPhase({ name: 'error', message: describeError(e) });
          }
        }
      })();
    }

    return () => {
      abort.abort();
      if (memory.current?.scope === key) {
        memory.current = { ...memory.current, focusedId: openedId.current };
      }
      unsubscribe?.();
      controller?.dispose();
    };
    // prefs and memory are stable for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, library, page, retry]);

  useEffect(() => {
    if (ready && results?.loaded) {
      memory.current = {
        scope: scopeKey(ready.scope),
        libraryId: ready.library.id,
        caps: ready.caps,
        facets: ready.facets,
        state: results,
        focusedId: openedId.current,
      };
    }
  }, [ready, results, memory]);

  const applied = results?.applied ?? DEFAULT_VIEW;
  const columns = posterColumns(width - t.margin * 2);
  const tileWidth = Math.floor((width - t.margin * 2 - (columns - 1) * t.gap) / columns);
  const rowHeight = Math.round(tileWidth * t.poster.ratio) + 44 + t.gap;
  const items = results?.items ?? [];

  // Back from a title: bring the poster that was opened back into view.
  const restoreIndex = openedId.current ? items.findIndex(i => i.id === openedId.current) : -1;
  const restoreRow = restoreIndex >= 0 ? Math.floor(restoreIndex / columns) : -1;

  const applyView = async (next: LibraryView) => {
    if (!ready) {
      return false;
    }
    setChipError(null);
    const result = await ready.controller.apply(next);
    if (result.outcome === 'failed') {
      setChipError(`Couldn't update the list. ${describeError(result.error)}`);
      return false;
    }
    if (result.outcome === 'applied') {
      openedId.current = undefined;
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
    return true;
  };

  const applySheet = async () => {
    if (!sheet || sheet.pending) {
      return;
    }
    if (sameView(sheet.draft, applied)) {
      setSheet(null);
      return;
    }
    setSheet({ ...sheet, pending: true, error: null });
    const ok = await applyView(sheet.draft);
    if (ok) {
      setSheet(null);
    } else {
      setSheet(s => (s ? { ...s, pending: false, error: 'Couldn’t load those results.' } : s));
    }
  };

  const chips = ready ? filterChips(applied.filters, ready.facets, page) : [];
  const filterCount = activeFilterCount(applied.filters);
  const noun = pageNoun(page);

  const toolbar = (
    <View>
      {libraries.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.toolbarRow}>
          {libraries.map(l => (
            <Chip
              key={l.id}
              label={l.name}
              selected={library?.id === l.id}
              onPress={() => {
                if (l.id !== library?.id) {
                  memory.current = undefined;
                  setLibrary(l);
                }
              }}
            />
          ))}
        </ScrollView>
      ) : null}
      {ready ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.toolbarRow}>
          <Chip label={sortLabel(applied.sort)} icon="sort" trailing="chevronDown" onPress={() => setSheet({ kind: 'sort', draft: applied, pending: false, error: null })} />
          <Chip
            label={filterCount > 0 ? `Filters · ${filterCount}` : 'Filters'}
            icon="sliders"
            selected={filterCount > 0}
            onPress={() => setSheet({ kind: 'filters', draft: applied, pending: false, error: null })}
          />
          {chips.map(chip => (
            <Chip key={chip.id} label={chip.label} trailing="close" onPress={() => void applyView({ ...applied, filters: removeChip(applied.filters, chip.target) })} />
          ))}
        </ScrollView>
      ) : null}
      {results?.total != null && phase.name === 'ready' ? (
        <Text style={styles.count}>
          {results.total} {pageNoun(page, results.total)}
        </Text>
      ) : null}
      {chipError ? <Text style={styles.error}>{chipError}</Text> : null}
    </View>
  );

  if (phase.name !== 'ready' || !ready || !results) {
    return (
      <View style={styles.screen}>
        {toolbar}
        <Status
          loading={phase.name === 'loading'}
          error={phase.name === 'error' ? phase.message : null}
          onRetry={() => setRetry(n => n + 1)}
          empty={phase.name === 'empty-library' ? (page === 'series' ? 'No TV libraries on this server.' : 'No movie libraries on this server.') : undefined}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {items.length === 0 ? (
        <>
          {toolbar}
          {filterCount > 0 ? (
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>No {noun} match these filters</Text>
              <TButton label="Clear filters" onPress={() => void applyView({ ...applied, filters: EMPTY_FILTERS })} style={styles.clear} />
            </View>
          ) : (
            <Status empty="This library is empty." />
          )}
        </>
      ) : (
        <FlatList
          ref={listRef}
          key={`grid-${columns}`}
          data={items}
          numColumns={columns}
          keyExtractor={item => item.id}
          ListHeaderComponent={toolbar}
          columnWrapperStyle={styles.columns}
          contentContainerStyle={{ paddingBottom: bottomInset + t.margin }}
          renderItem={({ item, index }) => (
            <View style={{ width: tileWidth, marginRight: (index + 1) % columns === 0 ? 0 : t.gap, marginBottom: t.gap }}>
              <PosterTile
                item={item}
                width={tileWidth}
                subtitle={item.year ? String(item.year) : undefined}
                onPress={i => {
                  openedId.current = i.id;
                  if (memory.current) {
                    memory.current = { ...memory.current, focusedId: i.id };
                  }
                  onOpen(i);
                }}
              />
            </View>
          )}
          initialNumToRender={Math.max(columns * 4, (restoreRow + 3) * columns)}
          onLayout={() => {
            if (restoreRow > 1) {
              listRef.current?.scrollToOffset({ offset: Math.max(0, restoreRow * rowHeight - height * 0.3), animated: false });
            }
          }}
          windowSize={7}
          onEndReached={() => void ready.controller.loadMore()}
          onEndReachedThreshold={0.8}
          ListFooterComponent={results.loadingMore ? <ActivityIndicator color={colors.accent} style={styles.more} /> : null}
        />
      )}

      <Sheet
        visible={!!sheet}
        title={sheet?.kind === 'sort' ? 'Sort by' : 'Filters'}
        onClose={() => {
          ready.controller.cancelApply();
          setSheet(null);
        }}>
        {sheet?.kind === 'sort'
          ? sortOptions(page, ready.caps).map(option => (
              <SheetRow
                key={option}
                label={sortLabel(option)}
                selected={sheet.draft.sort === option}
                onPress={() => {
                  // One tap is the choice: sorting needs no Apply.
                  setSheet(null);
                  if (option !== applied.sort) {
                    void applyView({ ...applied, sort: option });
                  }
                }}
              />
            ))
          : null}
        {sheet?.kind === 'filters' ? (
          <FilterBody
            page={page}
            caps={ready.caps}
            facets={ready.facets}
            draft={sheet.draft}
            onDraft={draft => setSheet(s => (s ? { ...s, draft, error: null } : s))}
          />
        ) : null}
        {sheet?.kind === 'filters' ? (
          <View style={styles.sheetActions}>
            {sheet.error ? <Text style={styles.error}>{sheet.error}</Text> : null}
            <View style={styles.sheetButtons}>
              <TButton label="Clear" onPress={() => setSheet(s => (s ? { ...s, draft: { ...s.draft, filters: EMPTY_FILTERS } } : s))} style={styles.sheetButton} />
              <TButton label={sheet.pending ? 'Loading…' : 'Show results'} primary disabled={sheet.pending} onPress={() => void applySheet()} style={styles.sheetButtonWide} />
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function FilterBody({
  page,
  caps,
  facets,
  draft,
  onDraft,
}: {
  page: MediaPage;
  caps: LibraryCapabilities;
  facets: LibraryFacets;
  draft: LibraryView;
  onDraft: (draft: LibraryView) => void;
}) {
  const watch = watchOptions(page, caps);
  const years = caps.years ? yearPresets(new Date().getFullYear()) : [];
  const f = draft.filters;
  return (
    <View style={styles.filterBody}>
      {watch.length > 0 ? (
        <>
          <Text style={styles.group}>Watched</Text>
          <View style={styles.wrap}>
            <View style={styles.wrapItem}>
              <Chip label="Any" selected={f.watchStatus === null} onPress={() => onDraft({ ...draft, filters: { ...f, watchStatus: null } })} />
            </View>
            {watch.map(w => (
              <View key={w} style={styles.wrapItem}>
                <Chip label={watchLabel(w)} selected={f.watchStatus === w} onPress={() => onDraft({ ...draft, filters: { ...f, watchStatus: w } })} />
              </View>
            ))}
          </View>
        </>
      ) : null}
      {years.length > 0 ? (
        <>
          <Text style={styles.group}>{page === 'series' ? 'First aired' : 'Released'}</Text>
          <View style={styles.wrap}>
            <View style={styles.wrapItem}>
              <Chip label="Any" selected={f.year === null} onPress={() => onDraft({ ...draft, filters: { ...f, year: null } })} />
            </View>
            {years.map(y => (
              <View key={y.id} style={styles.wrapItem}>
                <Chip
                  label={y.label}
                  selected={!!f.year && f.year.from === y.range.from && f.year.to === y.range.to}
                  onPress={() => onDraft({ ...draft, filters: { ...f, year: y.range } })}
                />
              </View>
            ))}
          </View>
        </>
      ) : null}
      {caps.genres && facets.genres.length > 0 ? (
        <>
          <Text style={styles.group}>Genres</Text>
          <View style={styles.wrap}>
            {facets.genres.map(g => (
              <View key={g.key} style={styles.wrapItem}>
                <Chip label={g.label} selected={f.genreKeys.includes(g.key)} onPress={() => onDraft({ ...draft, filters: toggleGenre(f, g.key) })} />
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  toolbarRow: { paddingHorizontal: t.margin, paddingVertical: 6 },
  count: { color: colors.textMuted, fontSize: t.text.small, paddingHorizontal: t.margin, marginTop: 2, marginBottom: 8 },
  error: { color: colors.danger, fontSize: t.text.small, paddingHorizontal: t.margin, marginBottom: 6 },
  columns: { paddingHorizontal: t.margin },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTitle: { color: colors.text, fontSize: t.text.heading, fontWeight: '800', textAlign: 'center' },
  clear: { marginTop: 16 },
  more: { marginVertical: 20 },
  filterBody: { paddingHorizontal: 8 },
  group: { color: colors.textMuted, fontSize: t.text.small, fontWeight: '800', textTransform: 'uppercase', marginTop: 14, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  wrapItem: { marginBottom: 8 },
  sheetActions: { paddingHorizontal: 8, paddingTop: 16 },
  sheetButtons: { flexDirection: 'row' },
  sheetButton: { flex: 1, marginRight: 10 },
  sheetButtonWide: { flex: 2 },
});
