import { useEffect } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { APP_VERSION } from '../config';
import type { LibraryPrefsStore } from '../library/prefsStore';
import type { Section } from '../navigation';
import type { MediaItem, MediaProvider } from '../providers/types';
import type { BrowseMemory } from '../screens/BrowseScreen';
import type { SearchController, SearchScope } from '../search/controller';
import type { SourceHit } from '../search/model';
import type { HiddenContinueStore } from '../storage/hiddenStore';
import { colors } from '../theme';
import { useInsets } from './device';
import { Icon, type IconName } from './Icon';
import { SheetRow, TopHeader } from './parts';
import { RAIL_MIN_WIDTH, t } from './theme';
import { TouchBrowse } from './TouchBrowse';
import { TouchHome } from './TouchHome';
import { TouchGenres } from './TouchLists';
import { TouchSearch } from './TouchSearch';

interface Props {
  provider: MediaProvider;
  section: Section;
  onSection: (section: Section) => void;
  onOpen: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  onGenre: (name: string) => void;
  onSignOut: () => void;
  hidden: HiddenContinueStore;
  onViewAllContinue: () => void;
  serverName?: string;
  /** The quick switcher. */
  onServer?: () => void;
  /** Settings → Servers. */
  onManageServers?: () => void;
  onSwitchProfile?: () => void;
  libraryPrefs: LibraryPrefsStore;
  browseMemory: Record<'movies' | 'series', { current: BrowseMemory | undefined }>;
  search: {
    controller: SearchController;
    activeKey: string | undefined;
    defaultScope: SearchScope;
    onOpen: (item: MediaItem, alternatives: SourceHit[]) => void;
    onSwitchOpen: (hit: SourceHit) => Promise<string | undefined>;
  };
}

const TABS: Array<{ section: Section; label: string; icon: IconName }> = [
  { section: 'home', label: 'Home', icon: 'home' },
  { section: 'movies', label: 'Movies', icon: 'movies' },
  { section: 'series', label: 'Series', icon: 'series' },
  { section: 'search', label: 'Search', icon: 'search' },
  { section: 'profile', label: 'More', icon: 'more' },
];

const TITLES: Partial<Record<Section, string>> = { movies: 'Movies', series: 'Series', search: 'Search', profile: 'More', genres: 'Genres' };

/**
 * The touch interface's frame: a tab bar along the bottom on phones (a rail down the left on wide screens) for
 * Home, Movies, Series, Search and More, with the chosen section above it. Back from any section goes Home;
 * on Home it leaves the app.
 */
export function TouchShell(props: Props) {
  const { section, onSection, provider } = props;
  const insets = useInsets();
  const { width } = useWindowDimensions();
  const rail = width >= RAIL_MIN_WIDTH;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (section === 'home') {
        return false;
      }
      onSection(section === 'genres' ? 'profile' : 'home');
      return true;
    });
    return () => subscription.remove();
  }, [section, onSection]);

  const contentLeft = rail ? 0 : insets.left;
  const contentWidth = width - (rail ? t.rail + insets.left : insets.left) - insets.right;
  // Room under scrolling content: the tab bar sits over nothing, so only the navigation bar on a rail layout.
  const bottomInset = rail ? insets.bottom : 0;
  const activeTab = section === 'genres' ? 'profile' : section;

  const serverChip = props.onServer ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Server: ${props.serverName ?? provider.session.server.name}. Switch server`}
      onPress={props.onServer}
      hitSlop={6}
      style={({ pressed }) => [styles.serverChip, pressed && styles.pressed]}>
      <Icon name="server" size={16} color={colors.text} />
      <Text style={styles.serverChipText} numberOfLines={1}>
        {props.serverName ?? provider.session.server.name}
      </Text>
      <Icon name="chevronDown" size={12} color={colors.text} />
    </Pressable>
  ) : null;

  const content = (() => {
    switch (section) {
      case 'home':
        return (
          <View style={styles.flex}>
            <TouchHome
              provider={provider}
              hidden={props.hidden}
              onOpen={props.onOpen}
              onPlay={props.onPlay}
              onGenre={props.onGenre}
              onViewAllContinue={props.onViewAllContinue}
              topInset={insets.top}
              bottomInset={bottomInset}
              sideInset={0}
            />
            {serverChip ? <View style={[styles.floatingChip, { top: insets.top + 8 }]}>{serverChip}</View> : null}
          </View>
        );
      case 'movies':
      case 'series':
        return (
          <TouchBrowse
            key={section}
            provider={provider}
            page={section}
            prefs={props.libraryPrefs}
            onOpen={props.onOpen}
            memory={props.browseMemory[section]}
            width={contentWidth}
            bottomInset={bottomInset}
          />
        );
      case 'search':
        return <TouchSearch {...props.search} width={contentWidth} bottomInset={bottomInset} />;
      case 'genres':
        return <TouchGenres provider={provider} onGenre={props.onGenre} width={contentWidth} bottomInset={bottomInset} />;
      default:
        return <More {...props} bottomInset={bottomInset} />;
    }
  })();

  const header =
    section === 'home' ? null : (
      <TopHeader
        title={TITLES[section]}
        onBack={section === 'genres' ? () => onSection('profile') : undefined}
        right={section === 'profile' ? null : serverChip}
        inset
      />
    );

  const tabs = TABS.map(tab => {
    const active = tab.section === activeTab;
    const color = active ? colors.accent : colors.textMuted;
    return (
      <Pressable
        key={tab.section}
        accessibilityRole="tab"
        accessibilityLabel={tab.label}
        accessibilityState={{ selected: active }}
        onPress={() => onSection(tab.section)}
        style={({ pressed }) => [rail ? styles.railItem : styles.tabItem, pressed && styles.pressed]}>
        <View style={[styles.tabIcon, active && styles.tabIconActive]}>
          <Icon name={tab.icon} size={22} color={color} />
        </View>
        <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>
          {tab.label}
        </Text>
      </Pressable>
    );
  });

  if (rail) {
    return (
      <View style={[styles.screen, styles.row]}>
        <View style={[styles.rail, { paddingTop: insets.top + 12, paddingBottom: insets.bottom, paddingLeft: insets.left, width: t.rail + insets.left }]} accessibilityRole="tablist">
          {tabs}
        </View>
        <View style={[styles.flex, { paddingRight: insets.right }]}>
          {header}
          {content}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.flex, { paddingLeft: contentLeft, paddingRight: insets.right }]}>
        {header}
        {content}
      </View>
      <View style={[styles.tabBar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]} accessibilityRole="tablist">
        {tabs}
      </View>
    </View>
  );
}

/** More: who and where you are, servers and profile, genres, sign out and the app version. */
function More(props: Props & { bottomInset: number }) {
  const { provider } = props;
  const { server, userName } = provider.session;
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: props.bottomInset + 24 }}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(userName || '?').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.profileName} numberOfLines={1}>
            {userName}
          </Text>
          <Text style={styles.profileServer} numberOfLines={1}>
            {props.serverName ?? server.name}
          </Text>
        </View>
      </View>
      {props.onServer ? <SheetRow label="Switch server" detail="Your other saved servers" icon="server" onPress={props.onServer} /> : null}
      {props.onManageServers ? <SheetRow label="Manage servers" detail="Add, rename, sign in again or remove" icon="sliders" onPress={props.onManageServers} /> : null}
      {props.onSwitchProfile ? <SheetRow label="Switch profile" detail="Who's watching?" icon="eye" onPress={props.onSwitchProfile} /> : null}
      <SheetRow label="Genres" icon="movies" onPress={() => props.onSection('genres')} />
      <SheetRow
        label="Sign out"
        detail={`Removes ${props.serverName ?? server.name} from this device`}
        icon="close"
        danger
        onPress={() =>
          Alert.alert('Sign out?', `${props.serverName ?? server.name} will be removed from this device. You can add it again later.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: props.onSignOut },
          ])
        }
      />
      <Text style={styles.version}>AnyStream {APP_VERSION}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  row: { flexDirection: 'row' },
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  tabItem: { flex: 1, height: t.tabBar, alignItems: 'center', justifyContent: 'center' },
  rail: { backgroundColor: colors.surface, alignItems: 'center' },
  railItem: { width: t.rail, height: 72, alignItems: 'center', justifyContent: 'center' },
  tabIcon: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabIconActive: { backgroundColor: 'rgba(103,216,239,0.16)' },
  tabLabel: { fontSize: t.text.tiny, fontWeight: '700', marginTop: 2 },
  floatingChip: { position: 'absolute', right: t.margin },
  serverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 200,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    backgroundColor: 'rgba(23,33,49,0.85)',
  },
  serverChipText: { color: colors.text, fontSize: t.text.small, fontWeight: '700', marginHorizontal: 6, flexShrink: 1 },
  profileCard: { flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: 8 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  avatarText: { color: colors.accentText, fontSize: 22, fontWeight: '800' },
  profileName: { color: colors.text, fontSize: t.text.title, fontWeight: '800' },
  profileServer: { color: colors.textMuted, fontSize: t.text.small, marginTop: 2 },
  version: { color: colors.textMuted, fontSize: t.text.tiny, textAlign: 'center', marginTop: 24 },
});
