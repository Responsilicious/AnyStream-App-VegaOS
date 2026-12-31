import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, PanResponder, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { BrowseController, type BrowseState } from '../library/browseController';
import { type LibraryPrefsStore, type ViewScope } from '../library/prefsStore';
import {
  DEFAULT_VIEW,
  EMPTY_FILTERS,
  genreLabel,
  pageNoun,
  sortHelp,
  sortLabel,
  sortOptions,
  toggleGenre,
  validateView,
  watchHelp,
  watchLabel,
  watchOptions,
  yearFieldLabel,
  yearLabel,
  yearPresets,
} from '../library/viewState';
import { useSafeInsets } from '../platform';
import { describeError } from '../providers/jellyfin';
import type { Library, LibraryCapabilities, LibraryFacets, LibraryView, MediaItem, MediaProvider } from '../providers/types';
import { useBack } from '../useBack';
import { posterColumns, useLayout } from './layout';
import { space, useTheme } from './theme';
import { Chip, Empty, PosterCard, Sheet, Skeleton, Txt } from './ui';

const PAGE_SIZE = 60;
const GAP = space.m;
const ROW_GAP = space.l;
/** The A–Z strip shows when sorted by title and the library is bigger than this. */
const JUMP_MIN = 60;
const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

interface Ready {
  library: Library;
  caps: LibraryCapabilities;
  facets: LibraryFacets;
  controller: BrowseController<MediaItem>;
}

type SheetName = 'sort' | 'watch' | 'genre' | 'year' | 'library';

interface Props {
  provider: MediaProvider;
  page: 'movies' | 'series';
  prefs: LibraryPrefsStore;
  /** Compact and medium windows push the title page. */
  onOpen: (item: MediaItem) => void;
  /** The pane beside the grid on two-pane windows; without it a tap always pushes the title page. */
  renderDetail?: (item: MediaItem, close: () => void) => ReactNode;
}

/** The letter a title files under, skipping a leading article as servers do when they sort. */
function letterOf(title: string): string {
  const first = title
    .trim()
    .replace(/^(the|a|an)\s+/i, '')
    .charAt(0)
    .toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
}

/**
 * Movies and Shows (docs/android-app.md): the title and count, a row of chips (library, Sort, Watched, Genre,
 * Year) that open bottom sheets, then a poster grid that loads more as you scroll. On two-pane windows a tapped
 * poster opens beside the grid, so a tablet or an open foldable keeps both in view. Sorted A–Z, a letter strip
 * on the right jumps through a long library.
 */
export function MobileBrowse({ provider, page, prefs, onOpen, renderDetail }: Props) {
  const { c } = useTheme();
  const insets = useSafeInsets();
  const { cls, width, margin, nav, twoPane: twoPaneWindow } = useLayout();
  const [libraries, setLibraries] = useState<Library[] | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [results, setResults] = useState<BrowseState<MediaItem> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [measured, setMeasured] = useState<number | null>(null);
  const [rowHeight, setRowHeight] = useState(0);
  const list = useRef<FlatList<MediaItem>>(null);
  const seq = useRef(0);
  const kind = page === 'movies' ? 'movies' : 'tvshows';
  const title = page === 'movies' ? 'Movies' : 'Shows';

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
    setError(null);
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

  const twoPane = !!renderDetail && twoPaneWindow;

  useBack(() => {
    if (sheet) {
      setSheet(null);
      return true;
    }
    if (twoPane && selected) {
      setSelected(null);
      return true;
    }
    return false;
  });

  // The screen's own width: measured once laid out, estimated from the navigation until then.
  const content = measured ?? width - insets.left - insets.right - (nav === 'bar' ? 0 : nav === 'rail' ? 88 : 260);
  const gridWidth = twoPane ? Math.min(Math.round(content * 0.5), 600) : content;
  const view = results?.applied ?? DEFAULT_VIEW;
  const items = results?.items ?? [];
  const showJump = !!results?.loaded && view.sort === 'titleAsc' && (results.total ?? items.length) > JUMP_MIN;
  const jumpWidth = showJump ? 28 : 0;
  const inner = gridWidth - 2 * margin - jumpWidth;
  const columns = posterColumns(inner, twoPane ? 'compact' : cls);
  const tile = Math.floor((inner - (columns - 1) * GAP) / columns);

  const apply = (next: LibraryView, close = true) => {
    if (close) {
      setSheet(null);
    }
    list.current?.scrollToOffset({ offset: 0, animated: false });
    void ready?.controller.apply(next).then(r => r.outcome === 'failed' && setError(describeError(r.error)));
  };
  const clear = () => apply({ ...view, filters: EMPTY_FILTERS });
  const filtered = !!view.filters.watchStatus || view.filters.genreKeys.length > 0 || !!view.filters.year;

  const open = (item: MediaItem) => {
    if (twoPane) {
      setSelected(item);
    } else {
      onOpen(item);
    }
  };

  // The first loaded item for each letter, for the A–Z strip.
  const firstByLetter = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, i) => {
      const l = letterOf(item.title);
      if (!map.has(l)) {
        map.set(l, i);
      }
    });
    return map;
  }, [items]);

  const jump = (letter: string) => {
    // The nearest loaded letter at or after the one asked for, else the last one before it.
    const at = LETTERS.indexOf(letter);
    let index: number | undefined;
    for (let i = at; i < LETTERS.length && index === undefined; i++) {
      index = firstByLetter.get(LETTERS[i]);
    }
    for (let i = at - 1; i >= 0 && index === undefined; i--) {
      index = firstByLetter.get(LETTERS[i]);
    }
    if (index === undefined) {
      return;
    }
    const row = Math.floor(index / columns);
    if (rowHeight > 0) {
      list.current?.scrollToOffset({ offset: row * (rowHeight + ROW_GAP), animated: false });
    } else {
      list.current?.scrollToIndex({ index: row, animated: false });
    }
  };

  const yearChoices = useMemo(() => yearPresets(new Date().getFullYear()), []);

  const chips = ready ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: margin, gap: space.s }}>
      {libraries && libraries.length > 1 ? <Chip label={library?.name ?? 'Library'} icon="chevron" onPress={() => setSheet('library')} /> : null}
      <Chip label={sortLabel(view.sort)} icon="sort" onPress={() => setSheet('sort')} />
      {watchOptions(page, ready.caps).length > 0 ? (
        <Chip
          label={view.filters.watchStatus ? watchLabel(view.filters.watchStatus) : 'Watched'}
          selected={!!view.filters.watchStatus}
          onPress={() => setSheet('watch')}
        />
      ) : null}
      {ready.caps.genres && ready.facets.genres.length > 0 ? (
        <Chip
          label={view.filters.genreKeys.length > 0 ? genreLabel(view.filters.genreKeys, ready.facets) : 'Genre'}
          selected={view.filters.genreKeys.length > 0}
          onPress={() => setSheet('genre')}
        />
      ) : null}
      {ready.caps.years ? (
        <Chip label={view.filters.year ? yearLabel(view.filters.year) : 'Year'} selected={!!view.filters.year} onPress={() => setSheet('year')} />
      ) : null}
      {filtered ? <Chip label="Clear" icon="close" onPress={clear} /> : null}
    </ScrollView>
  ) : (
    <View style={{ flexDirection: 'row', gap: space.s, paddingHorizontal: margin, paddingVertical: 6 }}>
      {[96, 88, 72].map(w => (
        <Skeleton key={w} width={w} height={36} rounded={8} />
      ))}
    </View>
  );

  const skeleton = (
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
  );

  let body: ReactNode;
  if (error) {
    body = <Empty icon="info" title={`Couldn't load ${title}`} body={error} action="Try again" onAction={() => setAttempt(n => n + 1)} />;
  } else if (libraries && libraries.length === 0) {
    body = <Empty icon={page === 'movies' ? 'movies' : 'series'} title={`No ${page === 'movies' ? 'movie' : 'TV'} libraries`} body="This server has none to show." />;
  } else if (!results?.loaded) {
    body = skeleton;
  } else if (items.length === 0) {
    body = filtered ? (
      <Empty icon="filter" title={`No ${pageNoun(page)} match`} body="Try fewer filters." action="Clear filters" onAction={clear} />
    ) : (
      <Empty icon={page === 'movies' ? 'movies' : 'series'} title={`No ${pageNoun(page)} yet`} body="This library is empty." />
    );
  } else {
    body = (
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <FlatList
          ref={list}
          key={columns}
          style={{ flex: 1 }}
          data={items}
          numColumns={columns}
          keyExtractor={item => item.id}
          columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
          contentContainerStyle={{ paddingLeft: margin, paddingRight: showJump ? 0 : margin, paddingTop: space.s, paddingBottom: space.xxl, gap: ROW_GAP }}
          renderItem={({ item, index }) => (
            <View onLayout={index === 0 ? (e: LayoutChangeEvent) => setRowHeight(e.nativeEvent.layout.height) : undefined}>
              <PosterCard item={item} width={tile} onPress={open} selected={twoPane && selected?.id === item.id} />
            </View>
          )}
          initialNumToRender={columns * 4}
          windowSize={7}
          onEndReachedThreshold={1.5}
          onEndReached={() => {
            if (!results.exhausted && !results.loadingMore) {
              void ready?.controller.loadMore();
            }
          }}
          onScrollToIndexFailed={info => list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })}
          ListFooterComponent={results.loadingMore ? <ActivityIndicator color={c.accent as string} style={{ margin: space.l }} /> : null}
        />
        {showJump ? <LetterStrip width={jumpWidth} available={firstByLetter} onJump={jump} /> : null}
      </View>
    );
  }

  const count = results?.total ?? (results?.loaded && results.exhausted ? items.length : null);

  const grid = (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: insets.top + space.l, paddingHorizontal: margin, paddingBottom: space.xs, flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
        <Txt variant="display" lines={1} style={{ flexShrink: 1 }}>
          {title}
        </Txt>
        {count != null ? (
          <Txt variant="label" color={c.textMuted} style={{ marginLeft: 'auto' }}>
            {`${count.toLocaleString()} ${count === 1 ? (page === 'movies' ? 'title' : 'show') : page === 'movies' ? 'titles' : 'shows'}`}
          </Txt>
        ) : null}
      </View>
      {chips}
      {body}
    </View>
  );

  const sheetView =
    sheet && ready ? (
      sheet === 'sort' ? (
        <Sheet
          title="Sort by"
          onClose={() => setSheet(null)}
          options={sortOptions(page, ready.caps).map(s => ({
            label: sortLabel(s),
            detail: sortHelp(s, page),
            selected: s === view.sort,
            onPress: () => apply({ ...view, sort: s }),
          }))}
        />
      ) : sheet === 'watch' ? (
        <Sheet
          title="Watched"
          onClose={() => setSheet(null)}
          options={[null, ...watchOptions(page, ready.caps)].map(w => ({
            label: watchLabel(w),
            detail: w ? watchHelp(w) : undefined,
            selected: w === view.filters.watchStatus,
            onPress: () => apply({ ...view, filters: { ...view.filters, watchStatus: w } }),
          }))}
        />
      ) : sheet === 'genre' ? (
        <Sheet
          title="Genres"
          subtitle="Titles in any of the genres you pick"
          onClose={() => setSheet(null)}
          options={[
            ...(view.filters.genreKeys.length > 0
              ? [{ label: 'Any genre', icon: 'close' as const, onPress: () => apply({ ...view, filters: { ...view.filters, genreKeys: [] } }) }]
              : []),
            ...ready.facets.genres.map(g => ({
              label: g.label,
              selected: view.filters.genreKeys.includes(g.key),
              // Stays open so several genres can be picked in a row.
              onPress: () => apply({ ...view, filters: toggleGenre(view.filters, g.key) }, false),
            })),
          ]}
        />
      ) : sheet === 'year' ? (
        <Sheet
          title={yearFieldLabel(page)}
          onClose={() => setSheet(null)}
          options={[
            { label: 'Any', selected: !view.filters.year, onPress: () => apply({ ...view, filters: { ...view.filters, year: null } }) },
            ...yearChoices.map(p => ({
              label: p.label,
              selected: !!view.filters.year && view.filters.year.from === p.range.from && view.filters.year.to === p.range.to,
              onPress: () => apply({ ...view, filters: { ...view.filters, year: p.range } }),
            })),
          ]}
        />
      ) : (
        <Sheet
          title="Library"
          onClose={() => setSheet(null)}
          options={(libraries ?? []).map(l => ({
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

  return (
    <View style={[styles.fill, { backgroundColor: c.background }]} onLayout={e => setMeasured(e.nativeEvent.layout.width)}>
      {twoPane ? (
        <View style={[styles.fill, styles.row]}>
          <View style={{ width: gridWidth, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.outline }}>{grid}</View>
          <View style={styles.fill}>
            {selected ? (
              renderDetail?.(selected, () => setSelected(null))
            ) : (
              <View style={[styles.fill, { paddingTop: insets.top }]}>
                <Empty icon={page === 'movies' ? 'movies' : 'series'} title="Choose a title" body="Pick a poster to see its details here." />
              </View>
            )}
          </View>
        </View>
      ) : (
        grid
      )}
      {sheetView}
    </View>
  );
}

/** A slim A–Z strip: tap a letter, or drag along it, to jump to the first loaded title with that letter. */
function LetterStrip({ width, available, onJump }: { width: number; available: Map<string, number>; onJump: (letter: string) => void }) {
  const { c } = useTheme();
  const box = useRef<View>(null);
  const top = useRef(0);
  const height = useRef(0);
  const last = useRef<string | null>(null);
  const jumpRef = useRef(onJump);
  jumpRef.current = onJump;
  const [active, setActive] = useState<string | null>(null);

  const responder = useMemo(() => {
    const at = (y: number) => {
      if (height.current <= 0) {
        return;
      }
      const i = Math.max(0, Math.min(LETTERS.length - 1, Math.floor(((y - top.current) / height.current) * LETTERS.length)));
      const letter = LETTERS[i];
      if (letter !== last.current) {
        last.current = letter;
        setActive(letter);
        jumpRef.current(letter);
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      // Page coordinates: locationY would be relative to whichever letter is under the finger.
      onPanResponderGrant: e => at(e.nativeEvent.pageY),
      onPanResponderMove: e => at(e.nativeEvent.pageY),
      onPanResponderRelease: () => {
        last.current = null;
        setActive(null);
      },
      onPanResponderTerminate: () => {
        last.current = null;
        setActive(null);
      },
    });
  }, []);

  return (
    <View style={{ width, paddingVertical: space.s, marginRight: space.xs }} accessibilityLabel="Jump to letter">
      <View
        ref={box}
        style={styles.fill}
        onLayout={() =>
          box.current?.measure((_x, _y, _w, h, _px, py) => {
            top.current = py;
            height.current = h;
          })
        }
        {...responder.panHandlers}>
        {LETTERS.map(l => (
          <Pressable
            key={l}
            accessibilityRole="button"
            accessibilityLabel={l === '#' ? 'Jump to numbers and symbols' : `Jump to ${l}`}
            onPress={() => onJump(l)}
            style={styles.letter}>
            <Txt variant="labelSmall" color={active === l ? c.accent : available.has(l) ? c.textMuted : c.textFaint} style={{ fontSize: 10, lineHeight: 12 }}>
              {l}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  letter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
