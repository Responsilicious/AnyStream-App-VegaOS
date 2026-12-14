import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, StyleSheet, Text, View } from 'react-native';
import { EXPIRED_NOTICE, type AuthStart } from './authFlow';
import { APP_VERSION, DEVICE_NAME, SEARCH_CONCURRENCY, SEARCH_SESSION_ENTRIES, SEARCH_SOURCE_DEADLINE_MS, STORE_BUILD } from './config';
import { describeWindow } from './layout';
import { DEFAULT_CAPABILITIES } from './player/capabilities';
import { createProvider } from './providers/create';
import { originOf } from './providers/plex/http';
import type { DeviceInfo } from './providers/jellyfin';
import { ConnectionStore } from './connections/connectionStore';
import { ContextCoordinator, type SwitchPhase } from './connections/contextCoordinator';
import type { ConnectionStatus, ConnectionView } from './connections/model';
import { checkConnection } from './connections/status';
import { statusText } from './servers';
import {
  activeSection,
  backLabel,
  currentRoute,
  goBack,
  goToSection,
  HOME,
  collectionTrail,
  openCollection,
  openContinue,
  openGenre,
  openItem,
  openSeries,
  playItem,
  playNext,
  selectSection,
  type RouteStack,
  type Section,
} from './navigation';
import { isJellyfinFamily, type AudioOutput, type DeviceCapabilities, type MediaItem, type MediaProvider, type ServerKind, type ServerRecord, type Session, type StartChoice } from './providers/types';
import { SEARCH_DEBOUNCE_MS } from './search';
import { findAlternatives, SearchController } from './search/controller';
import type { SearchSource, SourceHit } from './search/model';
import { classifySearchError, copyChoices, defaultScope, searchSources, sourceLabels } from './search/sources';
import { FocusButton } from './components/FocusButton';
import { SourceMenu } from './components/SourceMenu';
import { AddServerFlow } from './screens/AddServerFlow';
import { AuthFlow } from './screens/AuthFlow';
import { ContinueScreen } from './screens/ContinueScreen';
import { GenreScreen } from './screens/GenreScreen';
import { MainScreen } from './screens/MainScreen';
import { PlayerScreen } from './screens/PlayerScreen';
import { ServerUnavailableScreen } from './screens/ServerUnavailableScreen';
import { MoviePage } from './screens/MoviePage';
import { ProfilePickerScreen } from './screens/ProfilePickerScreen';
import { QuickSwitcher } from './screens/QuickSwitcher';
import { ServerManagerScreen } from './screens/ServerManagerScreen';
import { SeriesPage } from './screens/SeriesPage';
import { isTouch, platform } from './platform';
import { TouchApp } from './touch/TouchApp';
import { TouchProfiles, TouchServerManager, TouchServerUnavailable, TouchSwitcher } from './touch/entry/TouchServerScreens';
import { HiddenContinueStore } from './storage/hiddenStore';
import { AudioPrefsStore } from './storage/audioPrefs';
import { LibraryPrefsStore } from './library/prefsStore';
import { CollectionPrefsStore, type MemberTarget } from './library/collections';
import type { BrowseMemory } from './screens/BrowseScreen';
import { CollectionScreen, type CollectionPageMemory } from './screens/CollectionScreen';
import type { CollectionsMemory } from './screens/CollectionsScreen';
import { SessionStore } from './storage/sessionStore';
import { colors, type } from './theme';
import { px } from './layout';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const LOGO = require('./assets/logo.png');

if (STORE_BUILD) {
  // Store builds keep errors only. The diagnostic lines elsewhere help on test devices but can record LAN
  // addresses and track names, which do not belong in a shipped app's logs.
  const quiet = () => undefined;
  console.log = quiet;
  console.info = quiet;
  console.debug = quiet;
  console.warn = quiet;
}

/** Longest we hold the splash waiting for the device codec probe. */
const PROBE_BUDGET_MS = 2500;

/** Server screens that sit over the library: quick switcher, Settings → Servers, Add server. */
type Panel =
  | { name: 'switcher' }
  | { name: 'manager' }
  | { name: 'add'; start?: { provider: ServerKind; server?: ServerRecord; userName?: string } }
  | { name: 'profiles' };

class SwitchRefused extends Error {
  constructor(readonly status: ConnectionStatus) {
    super(status);
  }
}

export const App = () => {
  const kv = useMemo(() => platform().createKeyValueStore(), []);
  // SessionStore keeps the install id; servers and sign-ins live in ConnectionStore (src/connections/).
  const store = useMemo(() => new SessionStore(kv), [kv]);
  const connections = useMemo(() => new ConnectionStore(kv), [kv]);
  const libraryPrefs = useMemo(() => new LibraryPrefsStore(kv), [kv]);
  const collectionPrefs = useMemo(() => new CollectionPrefsStore(kv), [kv]);
  const audioPrefs = useMemo(() => new AudioPrefsStore(kv), [kv]);
  const saveAudioOutput = useCallback((output: AudioOutput) => audioPrefs.set(output), [audioPrefs]);
  const device = useMemo<DeviceInfo>(
    () => ({ id: store.getDeviceId(), name: platform().deviceName ?? DEVICE_NAME, version: APP_VERSION }),
    [store],
  );

  const [caps, setCaps] = useState<DeviceCapabilities | null>(null);
  // The connection being shown. At launch: the startup choice (pinned, else last used), checked below.
  const [activeId, setActiveId] = useState<string | undefined>(() => connections.startupConnection()?.connection.id);
  const [session, setSession] = useState<Session | undefined>(() => (activeId ? connections.toSession(activeId) : undefined));
  const [panel, setPanel] = useState<Panel | undefined>(undefined);
  const [switchPhase, setSwitchPhase] = useState<SwitchPhase>('idle');
  const [switchTarget, setSwitchTarget] = useState<string | undefined>(undefined);
  const [switchError, setSwitchError] = useState<string | undefined>(undefined);
  // Focus goes back to the header's server pill after the switcher closes.
  const [pillFocus, setPillFocus] = useState(false);
  const [stack, setStack] = useState<RouteStack>(HOME);
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const activeRef = useRef(activeId);
  // "Also on…" for the title page showing: copies of it on other servers, keyed by connection and item.
  const [alsoOn, setAlsoOn] = useState<{ key: string; hits: SourceHit[] } | undefined>(undefined);
  const [alsoOnMenu, setAlsoOnMenu] = useState<SourceHit[] | undefined>(undefined);
  // Start-up check of a saved sign-in (docs/sign-in.md): Home if it works, sign-in again if it expired,
  // Retry / Change server if the server does not answer. Runs alongside the codec probe, so it adds no wait.
  const [startup, setStartup] = useState<'checking' | 'retrying' | 'ok' | 'unavailable'>(() => (session ? 'checking' : 'ok'));
  // Set when the entry flow must show although a session exists (Change server), or with a server to sign in to.
  const [authStart, setAuthStart] = useState<AuthStart | undefined>(undefined);
  // The Home card that had focus, kept across screens so Back lands the user where they were.
  const homeFocus = useRef<string | undefined>(undefined);
  // Movies and Series results and focus, so Back from a title page lands where the user was. Scoped by server,
  // viewer and library inside, and dropped whenever the server, profile or section changes.
  const browseMovies = useRef<BrowseMemory | undefined>(undefined);
  const browseSeries = useRef<BrowseMemory | undefined>(undefined);
  const browseMemory = useMemo(() => ({ movies: browseMovies, series: browseSeries }), []);
  // The Collections page and each open collection page (keyed by its place on the stack), kept the same way.
  const collectionsMemory = useRef<CollectionsMemory | undefined>(undefined);
  const collectionPages = useRef(new Map<string, CollectionPageMemory>());
  const forgetBrowse = useCallback(() => {
    browseMovies.current = undefined;
    browseSeries.current = undefined;
    collectionsMemory.current = undefined;
    collectionPages.current.clear();
  }, []);

  // Cross-server search (docs/cross-server-search.md). It lives here, above the screens, so the query, results and
  // focused card survive a visit to a title page or a switch. Providers are built privately per source from the
  // saved credentials; searching never activates a connection or changes which was used last.
  const capsRef = useRef(caps);
  capsRef.current = caps;
  const searchProviders = useRef(new Map<string, MediaProvider>());
  const providerFor = useCallback(
    (source: SearchSource): MediaProvider | undefined => {
      const next = source.signedIn ? connections.toSession(source.key) : undefined;
      if (!next) {
        return undefined;
      }
      const cacheKey = `${source.key}\u0000${source.revision}\u0000${next.server.baseUrl}`;
      let found = searchProviders.current.get(cacheKey);
      if (!found) {
        found = createProvider(next, device, capsRef.current ?? DEFAULT_CAPABILITIES);
        searchProviders.current.set(cacheKey, found);
      }
      return found;
    },
    [connections, device],
  );
  // Settings → Servers builds its own providers to check scan rights and start scans on any saved server.
  const managerProvider = useCallback(
    (id: string): MediaProvider | undefined => {
      const next = connections.toSession(id);
      return next ? createProvider(next, device, capsRef.current ?? DEFAULT_CAPABILITIES) : undefined;
    },
    [connections, device],
  );
  const searchController = useMemo(
    () =>
      new SearchController({
        sources: () => searchSources(connections),
        provider: providerFor,
        activeKey: () => activeRef.current,
        classify: classifySearchError,
        recheck: async (source, signal) => {
          await checkConnection(connections, source.key, device, signal);
        },
        debounceMs: SEARCH_DEBOUNCE_MS,
        concurrency: SEARCH_CONCURRENCY,
        deadlineMs: SEARCH_SOURCE_DEADLINE_MS,
        sessionEntries: SEARCH_SESSION_ENTRIES,
      }),
    [connections, device, providerFor],
  );
  useEffect(() => () => searchController.dispose(), [searchController]);
  // Saved connections may have changed behind a server panel (removed, renamed, signed out, profile switched).
  useEffect(() => {
    if (!panel) {
      searchProviders.current.clear();
      searchController.syncSources();
    }
  }, [panel, searchController]);

  useEffect(() => {
    // The first thing to look at when sizes seem wrong: what the platform says the window is.
    console.log(`AnyStream layout: ${describeWindow()}`);
  }, []);

  useEffect(() => {
    let done = false;
    const finish = (value: DeviceCapabilities) => {
      if (!done) {
        done = true;
        // What the server is told this TV plays: the first thing to check when a file transcodes unexpectedly.
        console.log(
          `AnyStream capabilities: video=${value.videoCodecs.join(',')} audio=${value.audioCodecs.join(',')} ` +
            `direct=${value.directPlayContainers.join(',')} hls=${value.hlsContainer}:${value.hlsVideoCodecs.join(',')}/` +
            `${value.hlsAudioCodecs.join(',')} max=${value.maxWidth}x${value.maxHeight}`,
        );
        setCaps(value);
      }
    };
    const timer = setTimeout(() => finish(DEFAULT_CAPABILITIES), PROBE_BUDGET_MS);
    platform().probeDeviceCapabilities().then(finish, () => finish(DEFAULT_CAPABILITIES));
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, []);

  // The start-up check now covers Jellyfin and Plex alike, and never falls back to another server silently:
  // unavailable offers Retry and Change server, expired goes back to that server's sign-in.
  const verify = useCallback(
    (id: string, signal?: AbortSignal) => {
      checkConnection(connections, id, device, signal).then(
        result => {
          const view = connections.get(id);
          if (result.status === 'online') {
            if (result.workingEndpoint && view) {
              connections.updateEndpoints(view.server.id, [result.workingEndpoint, ...view.server.endpoints]);
              setSession(connections.toSession(id));
            }
            connections.activate(id);
            setStartup('ok');
          } else if (result.status === 'auth-required' && view) {
            connections.markAuthExpired(view.account.id);
            if (view.server.provider === 'emby') {
              // Emby signs in again through its own screens, on the same server and user.
              setPanel({ name: 'add', start: { provider: 'emby', server: serverRecord(view), userName: view.connection.profileName } });
            } else if (isJellyfinFamily(view.server.provider)) {
              store.forgetSignIn(view.server.nativeId);
              setAuthStart({ server: serverRecord(view), userName: view.connection.profileName, notice: EXPIRED_NOTICE });
            } else {
              setPanel({ name: 'add', start: { provider: 'plex' } });
            }
            setSession(undefined);
            setStartup('ok');
          } else {
            setStartup('unavailable');
          }
        },
        () => undefined, // cancelled: the app is closing
      );
    },
    [connections, device, store],
  );

  useEffect(() => {
    const id = connections.startupConnection()?.connection.id;
    if (!id || !connections.toSession(id)) {
      return undefined;
    }
    const controller = new AbortController();
    verify(id, controller.signal);
    return () => controller.abort();
  }, [connections, verify]);

  const provider = useMemo(() => (session && caps ? createProvider(session, device, caps) : null), [session, caps, device]);

  useEffect(() => {
    if (session) {
      // Which server and address the library comes from; the first thing to check when one fails to load.
      const account = activeId ? connections.get(activeId)?.account : undefined;
      console.log(
        `AnyStream active server: ${session.server.kind} ${originOf(session.server.baseUrl)}` +
          (account?.tokenKind ? ` (account sign-in: ${account.tokenKind})` : ''),
      );
    }
  }, [session, activeId, connections]);

  /**
   * Shows a connection that is already validated: its own Home (or the title a search switch opened), nothing
   * carried over from the last one except search, whose answers are per server anyway.
   */
  const show = useCallback(
    (id: string | undefined, next: RouteStack = HOME) => {
      activeRef.current = id;
      setActiveId(id);
      setSession(id ? connections.toSession(id) : undefined);
      setStack(next);
      homeFocus.current = undefined;
      forgetBrowse();
      setStartup('ok');
      searchController.syncSources();
      searchController.activeChanged();
    },
    [connections, forgetBrowse, searchController],
  );

  /**
   * Opens a connection with nothing else on screen to fall back to (first server added, or picked after the
   * active one was removed). It goes through the start-up check, so a server that does not answer gets Retry /
   * Change server instead of an empty Home.
   */
  const openChecked = useCallback(
    (id: string) => {
      show(id);
      setStartup('checking');
      verify(id);
    },
    [show, verify],
  );

  // Switching (spec §11): the current server stays on screen until the new one has answered, accepted its
  // sign-in and listed its libraries. A failure leaves everything as it was. The player has no header, so a
  // switch cannot start mid-playback.
  const coordinator = useMemo(
    () =>
      new ContextCoordinator<Session>({
        check: async (id, signal) => {
          const result = await checkConnection(connections, id, device, signal);
          if (result.status !== 'online') {
            throw new SwitchRefused(result.status);
          }
        },
        prepare: async id => {
          const next = connections.toSession(id);
          if (!next) {
            throw new SwitchRefused('auth-required');
          }
          await createProvider(next, device, caps ?? DEFAULT_CAPABILITIES).getLibraries();
          return next;
        },
        commit: id => connections.activate(id),
      }),
    [connections, device, caps],
  );

  useEffect(
    () =>
      coordinator.subscribe(({ phase, target }) => {
        setSwitchPhase(phase);
        setSwitchTarget(target);
      }),
    [coordinator],
  );

  const switchTo = useCallback(
    async (id: string) => {
      setSwitchError(undefined);
      setPanel({ name: 'switcher' });
      const result = await coordinator.switchTo(id);
      if (result.outcome === 'switched') {
        show(id);
        setPanel(undefined);
        setPillFocus(true);
      } else if (result.outcome === 'failed') {
        const name = connections.get(id)?.displayName ?? 'That server';
        const status = result.error instanceof SwitchRefused ? result.error.status : 'unavailable';
        setSwitchError(`${name}: ${statusText(status)}. You're still on your current server.`);
      }
    },
    [coordinator, connections, show],
  );

  /**
   * Opens a copy that lives on another server: the same safe switch as the quick switcher, plus the chosen title
   * fetched from its server before anything commits. Success opens that title there, over the section the user
   * came from; any failure leaves the current server, search and screen exactly as they were.
   */
  const openElsewhere = useCallback(
    async (hit: SourceHit): Promise<string | undefined> => {
      const target = connections.get(hit.sourceKey);
      if (!target) {
        return 'That server is no longer saved on this TV.';
      }
      let prepared: MediaItem | undefined;
      let reached = false;
      const result = await coordinator.switchTo(hit.sourceKey, async next => {
        reached = true;
        prepared = await createProvider(next, device, caps ?? DEFAULT_CAPABILITIES).getItem(hit.ref.itemId);
      });
      if (result.outcome === 'switched' && prepared) {
        const item = prepared;
        // The other copies of this title, so its page can offer "Also on…" back to where the user was.
        const group = searchController.snapshot().groups.find(g => g.hits.some(h => h.key === hit.key));
        const others = group?.hits.filter(h => h.sourceKey !== hit.sourceKey) ?? [];
        const pageId = item.kind === 'episode' && item.seriesId ? item.seriesId : item.id;
        setAlsoOn({ key: `${hit.sourceKey}|${pageId}`, hits: others });
        setAlsoOnMenu(undefined);
        show(hit.sourceKey, openItem([{ name: 'library', section: activeSection(stackRef.current) }], item));
        return undefined;
      }
      if (result.outcome === 'superseded') {
        return 'The switch was cancelled. You’re still on your current server.';
      }
      const name = target.displayName;
      if (result.outcome === 'failed' && reached) {
        return `${hit.item.title} isn’t available on ${name} any more. You’re still on your current server.`;
      }
      const status = result.outcome === 'failed' && result.error instanceof SwitchRefused ? result.error.status : 'unavailable';
      return `${name}: ${statusText(status)}. You’re still on your current server.`;
    },
    [connections, coordinator, device, caps, searchController, show],
  );

  const closePanel = useCallback(() => {
    coordinator.cancel();
    setSwitchError(undefined);
    setPanel(undefined);
    setPillFocus(true);
  }, [coordinator]);

  const handleSignedIn = useCallback(
    (next: Session) => {
      const view = connections.addJellyfin(
        {
          provider: next.server.kind === 'emby' ? 'emby' : 'jellyfin',
          serverNativeId: next.server.id,
          serverName: next.server.name,
          baseUrl: next.server.baseUrl,
          userId: next.userId,
          userName: next.userName,
          accessToken: next.accessToken,
        },
        { activate: true },
      );
      setAuthStart(undefined);
      show(view.connection.id);
    },
    [connections, show],
  );

  const handleSignOut = useCallback(() => {
    if (activeId) {
      connections.remove(activeId);
    }
    show(undefined);
  }, [activeId, connections, show]);

  const open = useCallback((item: MediaItem) => setStack(s => openItem(s, item)), []);
  // A search card on the active server: its title page offers the other servers' copies it already knows.
  const openFromSearch = useCallback(
    (item: MediaItem, alternatives: SourceHit[]) => {
      const pageId = item.kind === 'episode' && item.seriesId ? item.seriesId : item.id;
      setAlsoOn({ key: `${activeRef.current}|${pageId}`, hits: alternatives });
      setStack(s => openItem(s, item));
    },
    [],
  );

  // "Also on…" for a title page opened from Home or a library: ask the other servers, keeping only copies whose
  // external ids agree. Nothing is shown while it runs, and a server that fails just isn't listed.
  const topRoute = currentRoute(stack);
  const pageItem = topRoute.name === 'detail' || topRoute.name === 'series' ? topRoute.item : undefined;
  const pageKey = pageItem && activeId ? `${activeId}|${pageItem.id}` : undefined;
  useEffect(() => {
    if (!pageItem || !pageKey || !activeId || alsoOn?.key === pageKey) {
      return undefined;
    }
    const sources = searchController.sources();
    const from = sources.find(s => s.key === activeId);
    if (!from || sources.filter(s => s.signedIn).length < 2) {
      return undefined;
    }
    const controller = new AbortController();
    findAlternatives(pageItem, from, sources, providerFor, { deadlineMs: SEARCH_SOURCE_DEADLINE_MS, signal: controller.signal }).then(
      hits => {
        if (!controller.signal.aborted) {
          setAlsoOn({ key: pageKey, hits });
        }
      },
      () => undefined,
    );
    return () => controller.abort();
    // pageItem changes identity with every route; the key says when it is really another title.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey, activeId, searchController, providerFor]);
  const play = useCallback((item: MediaItem, choice?: StartChoice) => setStack(s => playItem(s, item, choice)), []);
  // A collection member with a page of its own. Nothing here plays (docs/collections.md section 4).
  const openMember = useCallback((target: Exclude<MemberTarget, { to: 'resolve' } | { to: 'unsupported' }>) => {
    setStack(s => {
      switch (target.to) {
        case 'detail':
          return openItem(s, target.item);
        case 'collection':
          return openCollection(s, target.item);
        default:
          return openSeries(s, target.series, { episodeId: target.episodeId, season: target.season });
      }
    });
  }, []);
  // A collection page's record lives while the page is on the stack, and goes when Back leaves it.
  useEffect(() => {
    for (const key of [...collectionPages.current.keys()]) {
      const [depth, id] = [Number(key.slice(0, key.indexOf(':'))), key.slice(key.indexOf(':') + 1)];
      const route = stack[depth];
      if (!route || route.name !== 'collection' || route.item.id !== id) {
        collectionPages.current.delete(key);
      }
    }
  }, [stack]);
  const back = useCallback(() => setStack(s => goBack(s)), []);
  const playNextEpisode = useCallback((item: MediaItem) => setStack(s => playNext(s, item)), []);
  const hidden = useMemo(
    () => (session ? new HiddenContinueStore(kv, `${session.server.id}.${session.userId}`) : null),
    [kv, session],
  );
  const viewAllContinue = useCallback(() => setStack(s => openContinue(s)), []);
  const genre = useCallback((name: string) => setStack(s => openGenre(s, name)), []);
  const rememberHomeFocus = useCallback((key: string) => {
    homeFocus.current = key;
  }, []);
  // A top bar choice is a fresh visit: saved filters and sort still apply, but results reload from the server.
  const select = useCallback(
    (section: Section) => {
      forgetBrowse();
      setStack(s => selectSection(s, section));
    },
    [forgetBrowse],
  );
  // From a title page the top bar leaves the pages and goes to a section.
  const goSection = useCallback(
    (section: Section) => {
      forgetBrowse();
      setStack(goToSection(section));
    },
    [forgetBrowse],
  );

  // Phones and tablets (docs/touch-ui.md): every screen but the player has a touch layout, turns freely and
  // keeps the system bars. The player locks landscape and goes full screen, as does the TV-only "also on" menu.
  const touch = isTouch();
  let touchMode: 'touch' | 'tv' | 'player' = 'touch';
  if (touch && caps && startup !== 'checking') {
    const playing = !!session && !authStart && !panel && startup === 'ok' && currentRoute(stack).name === 'player';
    touchMode = playing ? 'player' : alsoOnMenu && !panel && !authStart ? 'tv' : 'touch';
  }
  useEffect(() => {
    const display = touch ? platform().display : undefined;
    if (display) {
      display.setOrientation(touchMode === 'touch' ? 'any' : 'landscape');
      display.setImmersive(touchMode !== 'touch');
    }
  }, [touch, touchMode]);

  if (!caps || startup === 'checking') {
    return (
      <View style={styles.splash}>
        <Image source={LOGO} accessibilityLabel="AnyStream" style={styles.splashLogo} resizeMode="contain" />
      </View>
    );
  }

  const hasConnections = connections.list().length > 0;

  if (panel?.name === 'add' || (!hasConnections && !authStart)) {
    const firstRun = !session;
    return (
      <AddServerFlow
        store={connections}
        device={device}
        firstRun={firstRun}
        start={panel?.name === 'add' ? panel.start : undefined}
        onDone={(_added, open) => {
          setPanel(undefined);
          if (open && firstRun) {
            openChecked(open);
          } else if (open) {
            switchTo(open);
          }
        }}
        onCancel={() => setPanel(hasConnections ? { name: 'manager' } : undefined)}
        onManage={() => setPanel({ name: 'manager' })}
      />
    );
  }

  const Manager = touch ? TouchServerManager : ServerManagerScreen;
  const manager = (
    <Manager
      store={connections}
      device={device}
      providerFor={managerProvider}
      onSwitch={id => {
        if (session) {
          switchTo(id);
        } else {
          setPanel(undefined);
          openChecked(id);
        }
      }}
      onAddServer={() => setPanel({ name: 'add' })}
      onSignInAgain={view => {
        if (view.server.provider === 'emby') {
          setPanel({ name: 'add', start: { provider: 'emby', server: serverRecord(view), userName: view.connection.profileName } });
        } else if (isJellyfinFamily(view.server.provider)) {
          setPanel(undefined);
          setAuthStart({ server: serverRecord(view), userName: view.connection.profileName, notice: EXPIRED_NOTICE });
        } else {
          setPanel({ name: 'add', start: { provider: 'plex' } });
        }
      }}
      onActiveRemoved={() => show(undefined)}
      onBack={() => (session ? closePanel() : BackHandler.exitApp())}
    />
  );

  if (panel?.name === 'manager' && !authStart) {
    return manager;
  }

  if (session && !authStart && panel?.name !== 'switcher' && (startup === 'unavailable' || startup === 'retrying')) {
    const Unavailable = touch ? TouchServerUnavailable : ServerUnavailableScreen;
    return (
      <Unavailable
        server={session.server}
        checking={startup === 'retrying'}
        onRetry={() => {
          setStartup('retrying');
          if (activeId) {
            verify(activeId);
          }
        }}
        // With other servers saved: Switch server (the quick switcher) and Manage servers, never a silent switch.
        // With none, Change server connects a new Jellyfin server as before.
        onChangeServer={() =>
          connections.list().length > 1 ? setPanel({ name: 'switcher' }) : setAuthStart({ connect: true, server: session.server })
        }
        onManageServers={connections.list().length > 1 ? () => setPanel({ name: 'manager' }) : undefined}
      />
    );
  }

  if (authStart) {
    return <AuthFlow device={device} start={authStart} onSignedIn={handleSignedIn} />;
  }

  // Servers are saved but none is chosen (the active one was removed): show the list, never a silent pick.
  if (!session) {
    return manager;
  }

  if (panel?.name === 'switcher') {
    const Switcher = touch ? TouchSwitcher : QuickSwitcher;
    return (
      <Switcher
        store={connections}
        device={device}
        phase={switchPhase}
        target={switchTarget}
        error={switchError}
        onSwitch={switchTo}
        onClose={closePanel}
        onAddServer={() => setPanel({ name: 'add' })}
        onManage={() => setPanel({ name: 'manager' })}
      />
    );
  }

  const activeView = activeId ? connections.get(activeId) : undefined;
  if (panel?.name === 'profiles' && activeView && activeId) {
    const Profiles = touch ? TouchProfiles : ProfilePickerScreen;
    return (
      <Profiles
        store={connections}
        device={device}
        view={activeView}
        onSwitched={() => {
          setPanel(undefined);
          openChecked(activeId);
        }}
        onCancel={() => setPanel(undefined)}
      />
    );
  }

  if (!provider || !hidden) {
    return null;
  }

  const serverName = (activeId && connections.get(activeId)?.displayName) || session.server.name;
  const openSwitcher = () => {
    setPillFocus(false);
    setPanel({ name: 'switcher' });
  };

  const route = currentRoute(stack);
  const labels = sourceLabels(searchController.sources());
  const alternatives = alsoOn && pageKey && alsoOn.key === pageKey ? alsoOn.hits : [];
  const alsoOnButton =
    alternatives.length > 0
      ? {
          label:
            new Set(alternatives.map(h => h.sourceKey)).size === 1
              ? `Also on ${labels.get(alternatives[0].sourceKey) ?? 'another server'}`
              : `Also on ${new Set(alternatives.map(h => h.sourceKey)).size} servers`,
          onPress: () => setAlsoOnMenu(alternatives),
        }
      : undefined;

  if (alsoOnMenu && pageItem) {
    return (
      <SourceMenu
        title={pageItem.title}
        choices={copyChoices(alsoOnMenu, labels)}
        mode="switch"
        onOpen={() => undefined}
        onSwitch={openElsewhere}
        onClose={() => setAlsoOnMenu(undefined)}
      />
    );
  }

  if (touch && route.name !== 'player') {
    return (
      <TouchApp
        provider={provider}
        stack={stack}
        hidden={hidden}
        libraryPrefs={libraryPrefs}
        serverName={serverName}
        onSection={select}
        onGoSection={goSection}
        onOpen={open}
        onPlay={play}
        onBack={back}
        onGenre={genre}
        onViewAllContinue={viewAllContinue}
        onServer={openSwitcher}
        onManageServers={() => setPanel({ name: 'manager' })}
        onAddServer={() => setPanel({ name: 'add' })}
        onSwitchProfile={session.server.kind === 'plex' ? () => setPanel({ name: 'profiles' }) : undefined}
        onSignOut={handleSignOut}
        alsoOn={alsoOnButton}
        search={{
          controller: searchController,
          activeKey: activeId,
          defaultScope: defaultScope(searchController.sources(), activeId),
          onOpen: openFromSearch,
          onSwitchOpen: openElsewhere,
        }}
      />
    );
  }

  const nav = {
    active: activeSection(stack),
    profileName: provider.session.userName,
    backLabel: backLabel(stack),
    onSection: goSection,
    showCollections: !!provider.collections,
  };

  switch (route.name) {
    case 'player':
      return (
        <PlayerScreen
          // A new episode is a new viewing: fresh player state, markers and Up Next.
          key={route.item.id}
          provider={provider}
          item={route.item}
          choice={route.choice}
          audioOutput={audioPrefs.get()}
          onAudioOutputChange={saveAudioOutput}
          onExit={back}
          onPlayNext={playNextEpisode}
        />
      );
    case 'detail':
      return (
        <MoviePage
          provider={provider}
          item={route.item}
          nav={nav}
          onPlay={play}
          onOpen={open}
          onBack={back}
          alsoOn={alsoOnButton}
        />
      );
    case 'series':
      return (
        <SeriesPage
          provider={provider}
          series={route.item}
          entryEpisodeId={route.episodeId}
          entrySeason={route.season}
          nav={nav}
          onPlay={play}
          onBack={back}
          alsoOn={alsoOnButton}
        />
      );
    case 'collection': {
      const source = provider.collections;
      const depth = stack.length - 1;
      const pageKey = `${depth}:${route.item.id}`;
      if (!source) {
        // A server switch always lands on Home, so this only guards against a stale stack.
        return (
          <View style={styles.splash}>
            <Text style={styles.message}>Collections aren't available for this server in AnyStream yet.</Text>
            <FocusButton label="Back" primary preferred onPress={back} />
          </View>
        );
      }
      return (
        <CollectionScreen
          key={pageKey}
          provider={provider}
          source={source}
          prefs={collectionPrefs}
          collection={route.item}
          loop={route.loop}
          trail={collectionTrail(stack.slice(0, -1))}
          nav={{ ...nav, backLabel: backLabel(stack) }}
          onOpenMember={openMember}
          onBack={back}
          memory={{
            get: () => collectionPages.current.get(pageKey),
            set: m => collectionPages.current.set(pageKey, m),
          }}
        />
      );
    }
    case 'genre':
      return <GenreScreen provider={provider} genre={route.genre} onOpen={open} onBack={back} />;
    case 'continue':
      return <ContinueScreen provider={provider} hidden={hidden} onOpen={open} onBack={back} />;
    default:
      return (
        <MainScreen
          provider={provider}
          section={route.section}
          onSection={select}
          onOpen={open}
          onPlay={play}
          onGenre={genre}
          onSignOut={handleSignOut}
          hidden={hidden}
          onViewAllContinue={viewAllContinue}
          homeFocusKey={homeFocus.current}
          onHomeFocus={rememberHomeFocus}
          serverName={serverName}
          onServer={openSwitcher}
          serverPreferred={pillFocus}
          onSwitchProfile={session.server.kind === 'plex' ? () => setPanel({ name: 'profiles' }) : undefined}
          libraryPrefs={libraryPrefs}
          browseMemory={browseMemory}
          collectionPrefs={collectionPrefs}
          collectionsMemory={collectionsMemory}
          search={{
            controller: searchController,
            activeKey: activeId,
            defaultScope: defaultScope(searchController.sources(), activeId),
            onOpen: openFromSearch,
            onSwitchOpen: openElsewhere,
          }}
        />
      );
  }
};

export default App;

/** The provider-facing record for a saved connection, for screens that still take a ServerRecord. */
function serverRecord(view: ConnectionView): ServerRecord {
  return { id: view.server.nativeId, kind: view.server.provider, name: view.displayName, baseUrl: view.server.endpoints[0] ?? '' };
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  splashLogo: { width: px(720), height: px(240) },
  message: { color: colors.textMuted, fontSize: type.body, textAlign: 'center', marginBottom: px(32) },
});
