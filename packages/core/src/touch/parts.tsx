import type { ReactNode } from 'react';
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { MediaItem } from '../providers/types';
import { Icon, type IconName } from './Icon';
import { TOUCH_TARGET, touchColors as c, touchType as t } from './theme';
import { useSafeInsets } from '../platform';

/** Share of a part-watched title already seen, 0 when none. */
export function progressOf(item: MediaItem): number {
  return item.resumeMs > 0 && item.runtimeMs ? Math.min(1, item.resumeMs / item.runtimeMs) : 0;
}

/** Pressed feedback for every tappable surface: a slight dim, as Android does. */
const pressed = ({ pressed: p }: { pressed: boolean }) => (p ? { opacity: 0.7 } : null);

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  kind?: 'primary' | 'secondary' | 'chip' | 'chipOn' | 'text';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({ label, onPress, icon, kind = 'secondary', disabled, style, accessibilityLabel }: ButtonProps) {
  const primary = kind === 'primary';
  const chip = kind === 'chip' || kind === 'chipOn';
  const color = primary || kind === 'chipOn' ? c.accentText : kind === 'text' ? c.accent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={chip ? 6 : 0}
      style={state => [
        styles.button,
        primary && styles.primary,
        kind === 'secondary' && styles.secondary,
        chip && styles.chip,
        kind === 'chipOn' && styles.chipOn,
        kind === 'text' && styles.textButton,
        disabled && { opacity: 0.45 },
        pressed(state),
        style,
      ]}>
      {icon ? <Icon name={icon} color={color} size={chip ? 14 : 16} /> : null}
      <Text style={[styles.buttonLabel, chip && styles.chipLabel, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A round icon button over artwork or in a header. */
export function IconButton({ icon, label, onPress, onScrim }: { icon: IconName; label: string; onPress: () => void; onScrim?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={state => [styles.iconButton, onScrim && { backgroundColor: c.scrim }, pressed(state)]}>
      <Icon name={icon} color={c.text} size={22} />
    </Pressable>
  );
}

/** Artwork with a title placeholder when the server has none. */
export function Art({ uri, title, style }: { uri?: string; title: string; style: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.art, style]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={styles.artText} numberOfLines={3}>
          {title}
        </Text>
      )}
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  if (value <= 0) {
    return null;
  }
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${Math.round(value * 100)}%` }]} />
    </View>
  );
}

/** A 2:3 poster with its title underneath. */
export function Poster({ item, width, onPress, selected }: { item: MediaItem; width: number; onPress: (item: MediaItem) => void; selected?: boolean }) {
  const height = Math.round(width * 1.5);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.year ? `${item.title}, ${item.year}` : item.title}
      accessibilityState={{ selected: !!selected }}
      onPress={() => onPress(item)}
      style={state => [{ width }, pressed(state)]}>
      <View style={[styles.posterFrame, selected && styles.selected]}>
        <Art uri={item.posterUrl} title={item.title} style={{ width, height }} />
        <ProgressBar value={progressOf(item)} />
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {item.title}
      </Text>
    </Pressable>
  );
}

/** A 16:9 card for Continue Playing and Up Next, with a long press for more. */
export function WideTile({
  item,
  width,
  title,
  subtitle,
  onPress,
  onLongPress,
}: {
  item: MediaItem;
  width: number;
  title: string;
  subtitle?: string;
  onPress: (item: MediaItem) => void;
  onLongPress?: (item: MediaItem) => void;
}) {
  const height = Math.round((width * 9) / 16);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
      accessibilityHint={onLongPress ? 'Long press for more options' : undefined}
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={state => [{ width }, pressed(state)]}>
      <View style={styles.posterFrame}>
        <Art uri={item.landscapeUrl ?? item.thumbUrl ?? item.backdropUrl} title={title} style={{ width, height }} />
        <ProgressBar value={progressOf(item)} />
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.cardSub} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** A titled horizontal row, with an optional See all. */
export function Row<T>({
  title,
  data,
  keyOf,
  render,
  edge,
  onSeeAll,
  gap = 12,
}: {
  title: string;
  data: T[];
  keyOf: (item: T) => string;
  render: (item: T) => ReactNode;
  edge: number;
  onSeeAll?: () => void;
  gap?: number;
}) {
  if (data.length === 0) {
    return null;
  }
  return (
    <View style={styles.row}>
      <View style={[styles.rowHead, { paddingHorizontal: edge }]}>
        <Text style={styles.rowTitle} accessibilityRole="header">
          {title}
        </Text>
        {onSeeAll ? <Button label="See all" kind="text" onPress={onSeeAll} /> : null}
      </View>
      <FlatList
        horizontal
        data={data}
        keyExtractor={keyOf}
        renderItem={({ item }) => <>{render(item)}</>}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: edge }}
        ItemSeparatorComponent={() => <View style={{ width: gap }} />}
      />
    </View>
  );
}

/** A screen title with an optional back button, for pages under a tab. */
export function ScreenHeader({ title, onBack, right, edge }: { title?: string; onBack?: () => void; right?: ReactNode; edge: number }) {
  return (
    <View style={[styles.header, { paddingHorizontal: onBack ? edge - 8 : edge }]}>
      {onBack ? <IconButton icon="back" label="Back" onPress={onBack} /> : null}
      <Text style={[styles.headerTitle, onBack && { marginLeft: 4 }]} numberOfLines={1} accessibilityRole="header">
        {title ?? ''}
      </Text>
      {right}
    </View>
  );
}

export interface SheetAction {
  label: string;
  /** A heading shown above this row when it differs from the previous row's (Audio, Subtitles). */
  section?: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
}

/** A bottom sheet of choices (card menus, sort, tracks). Back or a tap outside closes it. */
export function Sheet({ title, subtitle, actions, onClose, error }: { title: string; subtitle?: string; actions: SheetAction[]; onClose: () => void; error?: string | null }) {
  const insets = useSafeInsets();
  // A phone on its side is short: the list scrolls inside the sheet so the title and the last row both stay on screen.
  const { height } = useWindowDimensions();
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.sheetScrim} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: 12 + insets.bottom }]}>
        <View style={styles.grabber} />
        <Text style={styles.sheetTitle} numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <ScrollView style={{ maxHeight: Math.min(480, height - insets.top - insets.bottom - 120) }}>
          {actions.map((action, i) => (
            <View key={`${action.section ?? ''}:${action.label}:${i}`}>
            {action.section && action.section !== actions[i - 1]?.section ? (
              <Text style={styles.sheetSection} accessibilityRole="header">
                {action.section}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !!action.selected, disabled: !!action.disabled }}
              disabled={action.disabled}
              onPress={action.onPress}
              style={state => [styles.sheetRow, action.disabled && { opacity: 0.45 }, pressed(state)]}>
              <Text style={[styles.sheetLabel, action.selected && { color: c.accent }]}>{action.label}</Text>
              {action.selected ? <Icon name="check" color={c.accent} size={18} /> : null}
            </Pressable>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Centered message with an optional action, for empty and failed states. */
export function Notice({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      {action && onAction ? <Button label={action} onPress={onAction} style={{ marginTop: 16 }} /> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET,
    paddingHorizontal: 18,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primary: { backgroundColor: c.accent },
  secondary: { borderWidth: 1, borderColor: c.borderStrong },
  chip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: c.borderStrong },
  chipOn: { backgroundColor: c.text, borderColor: c.text },
  textButton: { paddingHorizontal: 8, minHeight: 36 },
  buttonLabel: { fontSize: 15, fontWeight: '600' },
  chipLabel: { fontSize: 13 },
  iconButton: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  art: { backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  artText: { color: c.textMuted, fontSize: t.caption, textAlign: 'center', paddingHorizontal: 8 },
  posterFrame: { borderRadius: 10, overflow: 'hidden' },
  selected: { borderWidth: 3, borderColor: c.accent },
  barTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  barFill: { height: 4, backgroundColor: c.accent },
  cardTitle: { color: c.text, fontSize: t.body, fontWeight: '600', marginTop: 6 },
  cardSub: { color: c.textMuted, fontSize: t.caption, marginTop: 2 },
  row: { marginBottom: 22 },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, minHeight: 36 },
  rowTitle: { color: c.text, fontSize: t.heading, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  headerTitle: { flex: 1, color: c.text, fontSize: t.title, fontWeight: '700' },
  sheetScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: c.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 8, paddingTop: 8, maxWidth: 640, width: '100%', alignSelf: 'center' },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 12 },
  sheetTitle: { color: c.text, fontSize: t.heading, fontWeight: '700', paddingHorizontal: 12 },
  sheetSub: { color: c.textMuted, fontSize: t.caption, paddingHorizontal: 12, marginTop: 4 },
  sheetSection: { color: c.textMuted, fontSize: t.caption, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', paddingHorizontal: 12, paddingTop: 14, paddingBottom: 4 },
  sheetRow: { minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetLabel: { color: c.text, fontSize: 16 },
  error: { color: c.danger, fontSize: t.body, paddingHorizontal: 12, marginTop: 8 },
  notice: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  noticeText: { color: c.textMuted, fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
