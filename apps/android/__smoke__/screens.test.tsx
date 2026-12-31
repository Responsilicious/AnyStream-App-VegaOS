import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { View } from 'react-native';
import { setPlatform } from '@anystream/core';
import { MemoryStore } from '../../../packages/core/src/storage/keyValueStore';
import { HiddenContinueStore } from '../../../packages/core/src/storage/hiddenStore';
import { LibraryPrefsStore } from '../../../packages/core/src/library/prefsStore';
import { SearchController } from '../../../packages/core/src/search/controller';
import { MobileApp } from '../../../packages/core/src/mobile/MobileApp';
import { MobilePlayer } from '../../../packages/core/src/mobile/MobilePlayer';
import { MobileTheme } from '../../../packages/core/src/mobile/MobileApp';

const MOVIE = { id: 'm1', title: 'A Movie', kind: 'movie', year: 2024, resumeMs: 60000, runtimeMs: 6000000, played: false, overview: 'x', genres: ['Drama'], posterUrl: 'http://p/1.jpg', backdropUrl: 'http://p/b.jpg' } as any;
const SERIES = { id: 's1', title: 'A Show', kind: 'series', resumeMs: 0, played: false } as any;
const EP = { id: 'e1', title: 'Pilot', kind: 'episode', index: 1, seasonIndex: 1, seriesId: 's1', seriesTitle: 'A Show', resumeMs: 0, played: false, runtimeMs: 1000000 } as any;
const LIB = { id: 'lib-m', name: 'Movies', kind: 'movies' } as any;

const errors: string[] = [];
let videoMounts = 0;
const pipStore = (() => {
  let on = false;
  const ls = new Set<() => void>();
  return {
    get: () => on,
    set: (v: boolean) => { on = v; ls.forEach(l => l()); },
    subscribe: (l: () => void) => { ls.add(l); return () => ls.delete(l); },
  };
})();
const provider: any = new Proxy(
  {
    kind: 'jellyfin',
    session: { userName: 'Will', userId: 'u', server: { kind: 'jellyfin', name: 'Home', id: 'srv' } },
    getLibraries: async () => [LIB, { id: 'lib-s', name: 'Shows', kind: 'series' }],
    getItems: async () => ({ items: [MOVIE, SERIES], total: 2 }),
    getItem: async (id: string) => (id === 's1' ? SERIES : MOVIE),
    getChildren: async () => [EP],
    getEpisodes: async () => [EP],
    getContinuePlaying: async () => [MOVIE, EP],
    getUpNext: async () => [EP],
    getRecentlyAdded: async () => [MOVIE, SERIES],
    getGenres: async () => [{ name: 'Drama' }],
    getVersions: async () => [],
    getPlayback: async () => ({ method: 'DirectPlay', url: 'https://s/v.mp4', container: 'mp4', tracks: { audio: [], subtitles: [] } }),
    getSegments: async () => [],
    getSimilar: async () => [MOVIE],
    getByGenre: async () => [MOVIE],
    search: async () => [MOVIE],
    getLibraryCapabilities: async () => ({ genres: true, years: true, watchStatuses: ['unwatched', 'inProgress', 'watched'], sorts: ['title', 'added'], exactCounts: true }),
    getLibraryFacets: async () => ({ genres: [] }),
    queryLibrary: async () => ({ items: [MOVIE, SERIES], total: 2 }),
  },
  {
    get(target: any, key) {
      if (key in target) return target[key];
      if (key === 'then') return undefined;
      return async () => undefined;
    },
  },
);

const engine: any = new Proxy({ state: 'idle' }, { get: (t: any, k) => (k in t ? t[k] : k === 'then' ? undefined : () => () => undefined) });

setPlatform({
  name: 'android',
  ui: 'mobile',
  formFactor: 'touch',
  appVersion: '1.0.0',
  createPlayerEngine: () => engine,
  probeDeviceCapabilities: async () => ({}) as any,
  createKeyValueStore: () => new MemoryStore(),
  readLocalNetwork: async () => null,
  useTVEventHandler: () => {},
  VideoSurface: () => {
    React.useEffect(() => {
      videoMounts++;
    }, []);
    return <View />;
  },
  usePictureInPicture: () => React.useSyncExternalStore(pipStore.subscribe, pipStore.get),
  display: { setOrientation() {}, setImmersive() {}, setKeepAwake() {}, isPhone: () => true } as any,
} as any);

const origError = console.error;
beforeAll(() => {
  console.error = (...a: any[]) => {
    errors.push(a.map(String).join(' ').slice(0, 400));
  };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => {
  console.error = origError;
});

const store = new MemoryStore();
const search = new SearchController({
  sources: () => [],
  provider: () => undefined,
  activeKey: () => undefined,
  classify: () => 'other',
  setTimeout: (fn: any, ms: number) => setTimeout(fn, ms),
  clearTimeout: (h: any) => clearTimeout(h),
} as any);

function props(stack: any[]): any {
  const noop = () => {};
  return {
    provider, stack, hidden: new HiddenContinueStore(store, 'p'), libraryPrefs: new LibraryPrefsStore(store),
    serverName: 'Home', serverKind: 'jellyfin', appVersion: '1.0.0',
    onSection: noop, onGoSection: noop, onOpen: noop, onPlay: noop, onBack: noop, onGenre: noop,
    onViewAllContinue: noop, onServer: noop, onManageServers: noop, onAddServer: noop, onSignOut: noop,
    search: { controller: search, activeKey: undefined, defaultScope: 'all', onOpen: noop, onSwitchOpen: async () => undefined },
  };
}

const RN = require('react-native');
const sizes: Array<[string, number, number]> = [['phone', 412, 915], ['fold inner', 884, 1104], ['tablet landscape', 1280, 800]];

const routes: Array<[string, any[]]> = [
  ['home', [{ name: 'library', section: 'home' }]],
  ['movies', [{ name: 'library', section: 'movies' }]],
  ['series', [{ name: 'library', section: 'series' }]],
  ['genres', [{ name: 'library', section: 'genres' }]],
  ['search', [{ name: 'library', section: 'search' }]],
  ['profile', [{ name: 'library', section: 'profile' }]],
  ['movie title', [{ name: 'library', section: 'home' }, { name: 'detail', item: MOVIE }]],
  ['series title', [{ name: 'library', section: 'home' }, { name: 'series', item: SERIES }]],
  ['genre', [{ name: 'library', section: 'genres' }, { name: 'genre', genre: 'Drama' }]],
  ['continue', [{ name: 'library', section: 'home' }, { name: 'continue' }]],
];

for (const [sizeName, w, h] of sizes) {
  describe(sizeName, () => {
    beforeEach(() => {
      jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: w, height: h, scale: 3, fontScale: 1 });
    });
    for (const [name, stack] of routes) {
      test(name, async () => {
        errors.length = 0;
        let tree: any;
        await act(async () => {
          tree = renderer.create(<MobileApp {...props(stack)} />);
        });
        await act(async () => {
          await new Promise(r => setTimeout(r, 50));
        });
        expect(tree.toJSON()).toBeTruthy();
        const bad = errors.filter(e => !/act\(|not wrapped in act/.test(e));
        expect(bad).toEqual([]);
        await act(async () => tree.unmount());
      });
    }
    test('player', async () => {
      errors.length = 0;
      let tree: any;
      await act(async () => {
        tree = renderer.create(
          <MobileTheme>
            <MobilePlayer provider={provider} item={EP} onExit={() => {}} onPlayNext={() => {}} {...({} as any)} />
          </MobileTheme>,
        );
      });
      await act(async () => {
        await new Promise(r => setTimeout(r, 50));
      });
      expect(tree.toJSON()).toBeTruthy();
      expect(errors.filter(e => !/act\(/.test(e))).toEqual([]);
      await act(async () => tree.unmount());
    });
  });
}

test('picture in picture keeps the same video view (no restart)', async () => {
  let tree: any;
  await act(async () => {
    tree = renderer.create(
      <MobileTheme>
        <MobilePlayer provider={provider} item={EP} onExit={() => {}} onPlayNext={() => {}} {...({} as any)} />
      </MobileTheme>,
    );
  });
  const before = videoMounts;
  await act(async () => { await new Promise(r => setTimeout(r, 50)); });
  const settled = videoMounts;
  await act(async () => pipStore.set(true));
  const inPip = videoMounts;
  await act(async () => pipStore.set(false));
  expect([before, settled, inPip, videoMounts]).toEqual([before, before, before, before]);
  await act(async () => tree.unmount());
});
