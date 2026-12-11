import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { selectContinuePlaying } from '../home';
import type { LibraryPrefsStore } from '../library/prefsStore';
import { activeSection, currentRoute, type Route, type RouteStack, type Section } from '../navigation';
import type { MediaItem, MediaProvider } from '../providers/types';
import type { SearchController, SearchScope } from '../search/controller';
import type { SourceHit } from '../search/model';
import type { HiddenContinueStore } from '../storage/hiddenStore';
import { useBack } from '../useBack';
import { TouchBrowse } from './TouchBrowse';
import { TouchGrid } from './TouchGrid';
import { TouchHome } from './TouchHome';
import { TouchMore } from './TouchMore';
import { TouchSearch } from './TouchSearch';
import { TouchShell } from './TouchShell';
import { TouchTitle } from './TouchTitle';

export interface TouchAppProps {
  provider: MediaProvider;
  stack: RouteStack;
  hidden: HiddenContinueStore;
  libraryPrefs: LibraryPrefsStore;
  serverName: string;
  onSection: (section: Section) => void;
  /** A tab chosen from a pushed page: back to that tab's own screen. */
  onGoSection: (section: Section) => void;
  onOpen: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  onBack: () => void;
  onGenre: (name: string) => void;
  onViewAllContinue: () => void;
  onServer: () => void;
  onManageServers: () => void;
  onAddServer: () => void;
  onSwitchProfile?: () => void;
  onSignOut: () => void;
  alsoOn?: { label: string; onPress: () => void };
  search: {
    controller: SearchController;
    activeKey: string | undefined;
    defaultScope: SearchScope;
    onOpen: (item: MediaItem, alternatives: SourceHit[]) => void;
    onSwitchOpen: (hit: SourceHit) => Promise<string | undefined>;
  };
}

/**
 * The phone and tablet interface (docs/touch-ui.md), over the same navigation stack, servers and player as the
 * TV one. The tab's own screen stays mounted under any page opened from it, so Back returns to the same scroll
 * position without reloading. The player is not drawn here: the app shows it full screen.
 */
export function TouchApp(props: TouchAppProps) {
  const { provider, stack, onBack } = props;
  const section = activeSection(stack);
  const top = currentRoute(stack);
  const deeper = stack.length > 1;

  // Android Back (button or gesture): a page first, then Home, then leave the app.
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

  const base = (
    <BaseScreen
      {...props}
      section={section}
      // The pane beside the grid on wide windows shows a title in place, with Close instead of Back.
      renderDetail={(item, close) => (
        <TouchTitle
          key={item.id}
          provider={provider}
          item={item}
          onPlay={props.onPlay}
          onOpen={props.onOpen}
          onBack={close}
          backIcon="close"
        />
      )}
    />
  );

  return (
    <TouchShell active={section} onSection={deeper ? props.onGoSection : props.onSection}>
      <View
        style={[StyleSheet.absoluteFill, deeper && styles.hidden]}
        pointerEvents={deeper ? 'none' : 'auto'}
        importantForAccessibility={deeper ? 'no-hide-descendants' : 'auto'}>
        {base}
      </View>
      {deeper ? <View style={StyleSheet.absoluteFill}>{renderPage(top, props)}</View> : null}
    </TouchShell>
  );
}

function BaseScreen(props: TouchAppProps & { section: Section; renderDetail: (item: MediaItem, close: () => void) => ReactNode }) {
  const { provider, section } = props;
  switch (section) {
    case 'movies':
    case 'series':
      return (
        <TouchBrowse
          key={section}
          provider={provider}
          page={section}
          prefs={props.libraryPrefs}
          onOpen={props.onOpen}
          renderDetail={props.renderDetail}
        />
      );
    case 'search':
      return <TouchSearch {...props.search} />;
    case 'profile':
      return (
        <TouchMore
          userName={provider.session.userName}
          serverName={props.serverName}
          onSwitchServer={props.onServer}
          onManageServers={props.onManageServers}
          onAddServer={props.onAddServer}
          onSwitchProfile={props.onSwitchProfile}
          onSignOut={props.onSignOut}
        />
      );
    default:
      return (
        <TouchHome
          provider={provider}
          hidden={props.hidden}
          serverName={props.serverName}
          onServer={props.onServer}
          onPlay={props.onPlay}
          onOpen={props.onOpen}
          onGenre={props.onGenre}
          onViewAllContinue={props.onViewAllContinue}
        />
      );
  }
}

function renderPage(route: Route, props: TouchAppProps) {
  const { provider } = props;
  switch (route.name) {
    case 'detail':
    case 'series':
      return (
        <TouchTitle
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
      return <TouchGrid title={route.genre} load={() => provider.getByGenre(route.genre, 'all', 300)} onOpen={props.onOpen} onBack={props.onBack} />;
    case 'continue':
      return (
        <TouchGrid
          title="Continue Playing"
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
  hidden: { opacity: 0 },
});
