import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrowseController, type BrowseState } from '../library/browseController';
import { type LibraryPrefsStore, type ViewScope } from '../library/prefsStore';
import {
  DEFAULT_VIEW,
  EMPTY_FILTERS,
  genreLabel,
  pageNoun,
  sortLabel,
  sortOptions,
  toggleGenre,
  validateView,
  watchLabel,
  watchOptions,
  type MediaPage,
} from '../library/viewState';
import { describeError } from '../providers/jellyfin';
import type { Library, LibraryCapabilities, LibraryFacets, LibraryView, MediaItem, MediaProvider } from '../providers/types';
import { Button, Notice, Poster, ScreenHeader, Sheet } from './parts';
import { edgeFor, posterColumns, touchColors as c } from './theme';
import { useWindowClass } from './useWindowClass';

const PAGE_SIZE = 60;
const GAP = 12;

interface Ready {
  library: Library;
  caps: LibraryCapabilities;
  facets: LibraryFacets;
  controller: BrowseController<MediaItem>;
}

type SheetName = 'sort' | 'watch' | 'genre' | 'library';

interface Props {
  provider: MediaProvider;
  page: MediaPage;
  prefs: LibraryPrefsStore;
  /** Narrow windows push the title page; wide ones show it in the pane beside the grid. */
  onOpen: (item: MediaItem) => void;
  /** The pane beside the grid on expanded windows, or undefined to push pages instead. */
  renderDetail?: (item: MediaItem, close: () => void) => ReactNode;
}

/**
 * Touch Movies and Series (docs/touch-ui.md): library chips, Sort, a watch filter and genres as chips that open
 * bottom sheets, then a poster grid that fills the width and loads more as you scroll. On expanded windows a
 * tapped poster opens in a pane beside the grid (list and detail), so a foldable or tablet keeps both in view.
 */
export function TouchBrowse({ provider, page, prefs, onOpen, renderDetail }: Props) {
  const { cls, width } = useWindowClass();
  const edge = edgeFor(cls);
  const [libraries, setLibraries] = useState<Library[] | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [results, setResults] = useState<BrowseState<MediaItem> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const seq = useRef(0);
  const kind = page === 'movies' ? 'movies' : 'tvshows';

  useEffect(() => {
    let cancelled = false;
    setError(null);
    provider.getLibraries().then(
      all => {
        if (cancelled) {
          return;
        }
        const found = all.filter(l => l.kind === kind);
        setLibraries(found);
        setLibrary(current => found.find(l => l.id === current?.id) ?? found[0] ?? null);
      },
      e => !cancelled && setError(describeError(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [provider, kind, attempt]);

  useEffect(() => {
    if (!library) {
      return undefined;
    }
    const mine = ++seq.current;
    const abort = new AbortController();
    const scope: ViewScope = { provider: provider.kind, serverId: provider.session.server.id, userId: provider.session.userId, libraryId: library.id, page };
    let controller: BrowseController<MediaItem> | undefined;
    let unsubscribe: (() => void) | undefined;
    setReady(null);
    setResults(null);
    setSelected(null);
    (async () => {
      try {
        const caps = await provider.getLibraryCapabilities(library, abort.signal);
        const facets: LibraryFacets = caps.genres ? await provider.getLibraryFacets(library, abort.signal) : { genres: [] };
        if (mine !== seq.current) {
          return;
        }
        const checked = validateView(prefs.get(scope) ?? DEFAULT_VIEW, page, caps, facets);
        controller = new BrowseController<MediaItem>(
          {
            query: (v, s, limit, signal) => provider.queryLibrary(library, v, s, limit, signal),
            count: caps.exactCounts ? (v, signal) => provider.countLibrary(library, v, signal) : undefined,
          },
          { pageSize: PAGE_SIZE, onCommit: v => prefs.save(scope, v) },
          checked.view,
        );
        unsubscribe = controller.subscribe(setResults);
        setReady({ library, caps, facets, controller });
        const result = await controller.apply(checked.view);
        if (mine === seq.current && result.outcome === 'failed') {
          setError(describeError(result.error));
        }
      } catch (e) {
        if (mine === seq.current && !abort.signal.aborted) {
          setError(describeError(e));
        }
      }
    })();
    return () => {
      abort.abort();
      unsubscribe?.();
      controller?.dispose();
    };
    // prefs is stable for the life of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, library, page, attempt]);

  const twoPane = !!renderDetail && cls === 'expanded';
  // The grid's own width: the whole content column, or what the detail pane leaves.
  const gridWidth = twoPane ? Math.min(Math.round(width * 0.5), 560) : width;
  const columns = posterColumns(gridWidth - 2 * edge);
  const tile = Math.floor((gridWidth - 2 * edge - (columns - 1) * GAP) / columns);

  const view = results?.applied ?? DEFAULT_VIEW;
  const apply = (next: LibraryView) => {
    setSheet(null);
    void ready?.controller.apply(next).then(r => r.outcome === 'failed' && setError(describeError(r.error)));
  };

  const open = (item: MediaItem) => {
    if (twoPane) {
      setSelected(item);
    } else {
      onOpen(item);
    }
  };

  const title = page === 'movies' ? 'Movies' : 'Series';
  const chips = ready ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { paddingHorizontal: edge }]}>
      {libraries && libraries.length > 1 ? <Button kind="chip" label={`${library?.name ?? ''} ▾`} onPress={() => setSheet('library')} /> : null}
      <Button kind="chip" label={`Sort: ${sortLabel(view.sort)}`} onPress={() => setSheet('sort')} />
      {watchOptions(page, ready.caps).length > 0 ? (
        <Button
          kind={view.filters.watchStatus ? 'chipOn' : 'chip'}
          label={view.filters.watchStatus ? watchLabel(view.filters.watchStatus) : 'Watched: Any'}
          onPress={() => setSheet('watch')}
        />
      ) : null}
      {ready.caps.genres && ready.facets.genres.length > 0 ? (
        <Button
          kind={view.filters.genreKeys.length > 0 ? 'chipOn' : 'chip'}
          label={view.filters.genreKeys.length > 0 ? genreLabel(view.filters.genreKeys, ready.facets) : 'Genre'}
          onPress={() => setSheet('genre')}
        />
      ) : null}
      {view.filters.watchStatus || view.filters.genreKeys.length > 0 || view.filters.year ? (
        <Button kind="text" label="Clear" onPress={() => apply({ ...view, filters: EMPTY_FILTERS })} />
      ) : null}
    </ScrollView>
  ) : null;

  let body: ReactNode;
  if (error) {
    body = <Notice text={`Couldn't load ${title}. ${error}`} action="Try again" onAction={() => setAttempt(n => n + 1)} />;
  } else if (libraries && libraries.length === 0) {
    body = <Notice text={`This server has no ${page === 'movies' ? 'movie' : 'TV'} libraries.`} />;
  } else if (!results?.loaded) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={c.accent} size="large" />
      </View>
    );
  } else if (results.items.length === 0) {
    body = <Notice text={`No ${pageNoun(page)} match these filters.`} action="Clear filters" onAction={() => apply({ ...view, filters: EMPTY_FILTERS })} />;
  } else {
    body = (
      <FlatList
        key={columns}
        data={results.items}
        numColumns={columns}
        keyExtractor={item => item.id}
        columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
        contentContainerStyle={{ paddingHorizontal: edge, paddingBottom: 24, gap: 16 }}
        renderItem={({ item }) => <Poster item={item} width={tile} onPress={open} selected={twoPane && selected?.id === item.id} />}
        onEndReachedThreshold={1.5}
        onEndReached={() => {
          if (!results.exhausted && !results.loadingMore) {
            void ready?.controller.loadMore();
          }
        }}
        ListFooterComponent={results.loadingMore ? <ActivityIndicator color={c.accent} style={{ margin: 16 }} /> : null}
      />
    );
  }

  const sheetView =
    sheet && ready ? (
      sheet === 'sort' ? (
        <Sheet
          title="Sort by"
          onClose={() => setSheet(null)}
          actions={sortOptions(page, ready.caps).map(s => ({ label: sortLabel(s), selected: s === view.sort, onPress: () => apply({ ...view, sort: s }) }))}
        />
      ) : sheet === 'watch' ? (
        <Sheet
          title="Watched"
          onClose={() => setSheet(null)}
          actions={[null, ...watchOptions(page, ready.caps)].map(w => ({
            label: watchLabel(w),
            selected: w === view.filters.watchStatus,
            onPress: () => apply({ ...view, filters: { ...view.filters, watchStatus: w } }),
          }))}
        />
      ) : sheet === 'genre' ? (
        <Sheet
          title="Genres"
          subtitle="Titles in any of the genres you pick"
          onClose={() => setSheet(null)}
          actions={ready.facets.genres.map(g => ({
            label: g.label,
            selected: view.filters.genreKeys.includes(g.key),
            onPress: () => apply({ ...view, filters: toggleGenre(view.filters, g.key) }),
          }))}
        />
      ) : (
        <Sheet
          title="Library"
          onClose={() => setSheet(null)}
          actions={(libraries ?? []).map(l => ({
            label: l.name,
            selected: l.id === library?.id,
            onPress: () => {
              setSheet(null);
              setLibrary(l);
            },
          }))}
        />
      )
    ) : null;

  const grid = (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={title} edge={edge} right={results?.total != null ? <Text style={styles.count}>{results.total}</Text> : undefined} />
      {chips}
      {body}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {twoPane ? (
        <View style={styles.panes}>
          <View style={{ width: gridWidth, borderRightWidth: 1, borderRightColor: c.border }}>{grid}</View>
          <View style={{ flex: 1 }}>
            {selected ? renderDetail?.(selected, () => setSelected(null)) : <Notice text={`Choose a title to see it here.`} />}
          </View>
        </View>
      ) : (
        grid
      )}
      {sheetView}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  count: { color: c.textMuted, fontSize: 13, paddingRight: 4 },
  panes: { flex: 1, flexDirection: 'row' },
});
