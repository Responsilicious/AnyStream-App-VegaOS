import type { ReactNode } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import type { Section } from '../navigation';
import { useSafeInsets } from '../platform';
import { Icon, type IconName } from './Icon';
import { touchColors as c } from './theme';
import { useWindowClass } from './useWindowClass';

/** The touch tabs. Genres sits on Home; More holds the server, profile and settings. */
export const TOUCH_TABS: { section: Section; label: string; icon: IconName }[] = [
  { section: 'home', label: 'Home', icon: 'home' },
  { section: 'movies', label: 'Movies', icon: 'movies' },
  { section: 'series', label: 'Series', icon: 'series' },
  { section: 'search', label: 'Search', icon: 'search' },
  { section: 'profile', label: 'More', icon: 'more' },
];

/**
 * The frame around every touch screen: a bottom tab bar on compact windows (phones in portrait), a side rail
 * on medium and expanded ones (phones on their side, foldables, tablets). It pads the content for the status
 * bar, navigation bar and cutout, so screens only lay out their own content.
 */
export function TouchShell({ active, onSection, children }: { active: Section; onSection: (section: Section) => void; children: ReactNode }) {
  const { cls } = useWindowClass();
  const insets = useSafeInsets();
  const rail = cls !== 'compact';
  const tabs = TOUCH_TABS.map(tab => {
    const on = tab.section === active;
    const color = on ? c.accent : c.textMuted;
    return (
      <Pressable
        key={tab.section}
        accessibilityRole="tab"
        accessibilityLabel={tab.label}
        accessibilityState={{ selected: on }}
        onPress={() => onSection(tab.section)}
        style={({ pressed }) => [rail ? styles.railItem : styles.tabItem, pressed && { opacity: 0.7 }]}>
        <View style={[styles.pill, on && { backgroundColor: c.accentSoft }]}>
          <Icon name={tab.icon} color={color} size={20} />
        </View>
        <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>
          {tab.label}
        </Text>
      </Pressable>
    );
  });

  return (
    <View style={[styles.root, { flexDirection: rail ? 'row' : 'column' }]}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      {rail ? (
        <View
          accessibilityRole="tablist"
          style={[styles.rail, { paddingTop: insets.top + 16, paddingBottom: insets.bottom, paddingLeft: insets.left }]}>
          <Text style={styles.railMark} accessibilityElementsHidden importantForAccessibility="no">
            A
          </Text>
          {tabs}
        </View>
      ) : null}
      <View
        style={[
          styles.content,
          { paddingTop: insets.top, paddingRight: insets.right, paddingLeft: rail ? 0 : insets.left, paddingBottom: rail ? insets.bottom : 0 },
        ]}>
        {children}
      </View>
      {rail ? null : (
        <View accessibilityRole="tablist" style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8), paddingLeft: insets.left, paddingRight: insets.right }]}>
          {tabs}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  content: { flex: 1, minWidth: 0 },
  tabBar: { flexDirection: 'row', backgroundColor: c.bar, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 4, minHeight: 52 },
  rail: { width: 84, backgroundColor: c.bar, borderRightWidth: 1, borderRightColor: c.border, alignItems: 'center', gap: 8 },
  railMark: { color: c.accent, fontSize: 20, fontWeight: '700', marginBottom: 12 },
  railItem: { alignItems: 'center', paddingVertical: 4, minHeight: 56, width: 84 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11, fontWeight: '600', marginTop: 3 },
});
