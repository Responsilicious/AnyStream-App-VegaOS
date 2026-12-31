import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Section } from '../navigation';
import { useSafeInsets } from '../platform';
import { Icon, type IconName } from './Icon';
import { useLayout } from './layout';
import { space, useTheme } from './theme';
import { Txt } from './ui';

export type MobileSection = 'home' | 'movies' | 'series' | 'search' | 'profile';

const DESTINATIONS: { section: MobileSection; label: string; icon: IconName }[] = [
  { section: 'home', label: 'Home', icon: 'home' },
  { section: 'movies', label: 'Movies', icon: 'movies' },
  { section: 'series', label: 'Shows', icon: 'series' },
  { section: 'search', label: 'Search', icon: 'search' },
];

/**
 * App navigation by window size (docs/android-app.md): a bottom bar on compact windows, a navigation rail on
 * medium and expanded ones, and a labelled drawer from 1200 dp. Settings sits at the foot of the rail and
 * drawer, and behind the avatar on Home in compact windows.
 */
export function MobileShell({ active, onSection, children, initial }: { active: Section; onSection: (s: Section) => void; children: ReactNode; initial: string }) {
  const { c } = useTheme();
  const insets = useSafeInsets();
  const { nav } = useLayout();
  const current: MobileSection = active === 'genres' ? 'home' : (active as MobileSection);

  if (nav === 'bar') {
    return (
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <View style={styles.fill}>{children}</View>
        <View
          accessibilityRole="tablist"
          style={[styles.bar, { backgroundColor: c.surface, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
          {DESTINATIONS.map(d => (
            <NavItem key={d.section} {...d} selected={current === d.section} onPress={() => onSection(d.section)} vertical />
          ))}
        </View>
      </View>
    );
  }

  const drawer = nav === 'drawer';
  return (
    <View style={[styles.fill, styles.row, { backgroundColor: c.background }]}>
      <View
        accessibilityRole="tablist"
        style={[
          drawer ? styles.drawer : styles.rail,
          { backgroundColor: c.surface, paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.l, paddingLeft: insets.left + (drawer ? space.m : 0) },
        ]}>
        {drawer ? (
          <Txt variant="title" style={{ paddingHorizontal: space.l, marginBottom: space.xl }}>
            AnyStream
          </Txt>
        ) : null}
        <View style={{ gap: drawer ? space.xs : space.m }}>
          {DESTINATIONS.map(d => (
            <NavItem key={d.section} {...d} selected={current === d.section} onPress={() => onSection(d.section)} vertical={!drawer} />
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <NavItem section="profile" label="Settings" icon="settings" selected={current === 'profile'} onPress={() => onSection('profile')} vertical={!drawer} avatar={initial} />
      </View>
      <View style={styles.fill}>{children}</View>
    </View>
  );
}

function NavItem({
  label,
  icon,
  selected,
  onPress,
  vertical,
  avatar,
}: {
  section: MobileSection;
  label: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
  vertical: boolean;
  avatar?: string;
}) {
  const { c } = useTheme();
  const fg = selected ? c.onAccentContainer : c.textMuted;
  const mark = avatar ? (
    <View style={[styles.avatar, { backgroundColor: selected ? c.accent : c.surfaceHighest }]}>
      <Txt variant="labelSmall" color={selected ? c.onAccent : c.text}>
        {avatar}
      </Txt>
    </View>
  ) : (
    <Icon name={icon} color={fg} size={22} filled={selected} />
  );
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={vertical ? styles.itemVertical : styles.itemRow}>
      {vertical ? (
        <>
          <View style={[styles.pill, { backgroundColor: selected ? c.accentContainer : 'transparent' }]}>{mark}</View>
          <Txt variant="labelSmall" color={selected ? c.text : c.textMuted}>
            {label}
          </Txt>
        </>
      ) : (
        <View style={[styles.drawerItem, { backgroundColor: selected ? c.accentContainer : 'transparent' }]}>
          {mark}
          <Txt variant="label" color={selected ? c.onAccentContainer : c.textMuted}>
            {label}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  bar: { flexDirection: 'row', minHeight: 80, alignItems: 'center', justifyContent: 'space-around' },
  rail: { width: 88, alignItems: 'center' },
  drawer: { width: 260, paddingRight: space.m },
  itemVertical: { minWidth: 64, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: space.xs },
  itemRow: { minHeight: 56, justifyContent: 'center' },
  pill: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  drawerItem: { height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l },
  avatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
