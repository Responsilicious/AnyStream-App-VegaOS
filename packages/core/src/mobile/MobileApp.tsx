import { StatusBar, StyleSheet, View } from 'react-native';
import { selectContinuePlaying } from '../home';
import { activeSection, currentRoute, type Route } from '../navigation';
import type { MediaItem, StartChoice } from '../providers/types';
import type { TouchAppProps } from '../touch/TouchApp';
import { useBack } from '../useBack';
import { useLayout } from './layout';
import { MobileBrowse } from './MobileBrowse';
import { MobileGrid } from './MobileGrid';
import { MobileHome } from './MobileHome';
import { MobileSearch } from './MobileSearch';
import { MobileSettings } from './MobileSettings';
import { MobileShell } from './MobileShell';
import { MobileTitle } from './MobileTitle';
import { ThemeContext, useBuildTheme, useTheme } from './theme';

export interface MobileAppProps extends Omit<TouchAppProps, 'onPlay'> {
  onPlay: (item: MediaItem, choice?: StartChoice) => void;
  serverKind: 'jellyfin' | 'emby' | 'plex';
  appVersion: string;
}

/** Wraps any mobile screen (the player too) in the theme built from the user's settings. */
export function MobileTheme({ children }: { children: React.ReactNode }) {
  const theme = useBuildTheme();
  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar barStyle={theme.c.dark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
      {children}
    </ThemeContext.Provider>
  );
}

/**
 * The Android app's interface (docs/android-app.md) over the shared navigation stack, servers and player. The
 * tab's own screen stays mounted under any page opened from it, so Back returns to the same scroll position.
 */
export function MobileApp(props: MobileAppProps) {
  return (
    <MobileTheme>
      <MobileAppBody {...props} />
    </MobileTheme>
  );
}

function MobileAppBody(props: MobileAppProps) {
  const { c } = useTheme();
  const { stack, onBack } = props;
  const section = activeSection(stack);
  const top = currentRoute(stack);
  const deeper = stack.length > 1;
  const initial = (props.provider.session.userName || '?').trim().charAt(0).toUpperCase();

  // Android Back: a page first, then Home, then leave the app. Sheets inside screens take it before this.
  useBack(() => {
    if (deeper) {
      onBack();
      return true;
    }
    if (section !== 'home') {
      props.onSection('home');
      return true;
    }
    return false;
  });

  return (
    <View style={[styles.fill, { backgroundColor: c.background }]}>
      <MobileShell active={section} onSection={deeper ? props.onGoSection : props.onSection} initial={initial}>
        <View
          style={[StyleSheet.absoluteFill, deeper && styles.hidden]}
          pointerEvents={deeper ? 'none' : 'auto'}
          importantForAccessibility={deeper ? 'no-hide-descendants' : 'auto'}>
          <BaseScreen {...props} section={section} initial={initial} />
        </View>
        {deeper ? <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>{renderPage(top, props)}</View> : null}
      </MobileShell>
    </View>
  );
}

function BaseScreen(props: MobileAppProps & { section: string; initial: string }) {
  const { provider, section } = props;
  const layout = useLayout();
  switch (section) {
    case 'movies':
    case 'series':
      return (
        <MobileBrowse
          key={section}
          provider={provider}
          page={section}
          prefs={props.libraryPrefs}
          onOpen={props.onOpen}
          renderDetail={(item, close) => (
            <MobileTitle key={item.id} provider={provider} item={item} onPlay={props.onPlay} onOpen={props.onOpen} onBack={close} backIcon="close" inPane />
          )}
        />
      );
    case 'search':
      return <MobileSearch {...props.search} />;
    case 'profile':
      return (
        <MobileSettings
          userName={provider.session.userName}
          serverName={props.serverName}
          serverKind={props.serverKind}
          onSwitchServer={props.onServer}
          onManageServers={props.onManageServers}
          onAddServer={props.onAddServer}
          onSwitchProfile={props.onSwitchProfile}
          onSignOut={props.onSignOut}
          appVersion={props.appVersion}
          onBack={layout.nav === 'bar' ? () => props.onSection('home') : undefined}
        />
      );
    default:
      return (
        <MobileHome
          provider={provider}
          hidden={props.hidden}
          serverName={props.serverName}
          userInitial={props.initial}
          onServer={props.onServer}
          onSettings={() => props.onSection('profile')}
          onPlay={props.onPlay}
          onOpen={props.onOpen}
          onGenre={props.onGenre}
          onViewAllContinue={props.onViewAllContinue}
        />
      );
  }
}

function renderPage(route: Route, props: MobileAppProps) {
  const { provider } = props;
  switch (route.name) {
    case 'detail':
    case 'series':
      return (
        <MobileTitle
          key={route.item.id}
          provider={provider}
          item={route.item}
          entryEpisodeId={route.name === 'series' ? route.episodeId : undefined}
          onPlay={props.onPlay}
          onOpen={props.onOpen}
          onBack={props.onBack}
          alsoOn={props.alsoOn}
        />
      );
    case 'genre':
      return <MobileGrid title={route.genre} load={() => provider.getByGenre(route.genre, 'all', 300)} onOpen={props.onOpen} onBack={props.onBack} />;
    case 'continue':
      return (
        <MobileGrid
          title="Continue Watching"
          load={async () => {
            const { row, more } = selectContinuePlaying(await provider.getContinuePlaying(), Date.now(), props.hidden.get());
            return [...row, ...more];
          }}
          onOpen={props.onOpen}
          onBack={props.onBack}
        />
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { opacity: 0 },
});
