import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { MediaItem } from '../providers/types';
import { colors } from '../theme';
import { Icon, type IconName } from './Icon';
import { useInsets } from './device';
import { t } from './theme';

/** A filled or quiet button with an optional icon. Pressed state dims it, as touch feedback. */
export function TButton({
  label,
  onPress,
  icon,
  primary,
  disabled,
  style,
  compact,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  primary?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const fg = primary ? colors.accentText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        primary && styles.buttonPrimary,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}>
      {icon ? (
        <View style={styles.buttonIcon}>
          <Icon name={icon} size={compact ? 16 : 20} color={fg} />
        </View>
      ) : null}
      <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A round icon-only button (back, close, favourite). */
export function IconButton({
  icon,
  label,
  onPress,
  size = 24,
  color = colors.text,
  backdrop,
  style,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
  /** A dark disc behind it, for use over artwork. */
  backdrop?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, backdrop && styles.iconBackdrop, pressed && styles.pressed, style]}>
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** A selectable pill (library, season, filter). */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  trailing,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  trailing?: IconName;
}) {
  const fg = selected ? colors.accentText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
      {icon ? (
        <View style={styles.chipIcon}>
          <Icon name={icon} size={16} color={fg} />
        </View>
      ) : null}
      <Text style={[styles.chipLabel, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {trailing ? (
        <View style={styles.chipTrailing}>
          <Icon name={trailing} size={14} color={fg} />
        </View>
      ) : null}
    </Pressable>
  );
}

export function ProgressLine({ progress, style }: { progress: number; style?: StyleProp<ViewStyle> }) {
  if (progress <= 0) {
    return null;
  }
  return (
    <View style={[styles.progress, style]}>
      <View style={[styles.progressFill, { width: `${Math.round(Math.min(1, progress) * 100)}%` }]} />
    </View>
  );
}

/** A 2:3 poster with the title under it. Long press opens the card's actions where there are any. */
export function PosterTile({
  item,
  width,
  onPress,
  onLongPress,
  subtitle,
}: {
  item: MediaItem;
  width: number;
  onPress: (item: MediaItem) => void;
  onLongPress?: (item: MediaItem) => void;
  subtitle?: string;
}) {
  const height = Math.round(width * t.poster.ratio);
  const progress = item.runtimeMs && item.resumeMs > 0 ? item.resumeMs / item.runtimeMs : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title}
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
      <View style={[styles.art, { width, height }]}>
        {item.posterUrl ? (
          <Image source={{ uri: item.posterUrl }} style={{ width, height }} resizeMode="cover" />
        ) : (
          <View style={styles.artFallback}>
            <Text style={styles.artFallbackText} numberOfLines={4}>
              {item.title}
            </Text>
          </View>
        )}
        {item.played ? (
          <View style={styles.watched}>
            <Icon name="check" size={12} color={colors.accentText} />
          </View>
        ) : null}
        <ProgressLine progress={progress} style={styles.artProgress} />
      </View>
      <Text style={styles.tileTitle} numberOfLines={1}>
        {item.title}
      </Text>
      {subtitle ? (
        <Text style={styles.tileSub} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** A 16:9 card: still, progress, title and a line or two under it. */
export function WideTile({
  title,
  subtitle,
  caption,
  imageUrl,
  progress = 0,
  width,
  onPress,
  onLongPress,
  badge,
}: {
  title: string;
  subtitle?: string;
  caption?: string;
  imageUrl?: string;
  progress?: number;
  width: number;
  onPress: () => void;
  onLongPress?: () => void;
  badge?: string;
}) {
  const height = Math.round((width * 9) / 16);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
      <View style={[styles.art, { width, height }]}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={{ width, height }} resizeMode="cover" />
        ) : (
          <View style={styles.artFallback}>
            <Text style={styles.artFallbackText} numberOfLines={2}>
              {title}
            </Text>
          </View>
        )}
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText} numberOfLines={1}>
              {badge}
            </Text>
          </View>
        ) : null}
        <ProgressLine progress={progress} style={styles.artProgress} />
      </View>
      <Text style={styles.tileTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.tileSub} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
      {caption ? (
        <Text style={styles.tileCaption} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

/**
 * A screen's top bar: back (when there is somewhere to go back to), a title, and actions on the right. It pads for
 * the status bar; the caller pads the sides.
 */
export function TopHeader({ title, onBack, right, inset = true }: { title?: string; onBack?: () => void; right?: ReactNode; inset?: boolean }) {
  const insets = useInsets();
  return (
    <View style={[styles.header, { paddingTop: inset ? insets.top : 0, paddingLeft: t.margin - (onBack ? 8 : 0), paddingRight: t.margin }]}>
      {onBack ? <IconButton icon="back" label="Back" onPress={onBack} /> : null}
      {title ? (
        <Text style={[styles.headerTitle, onBack ? styles.headerTitleAfterBack : null]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      {right}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={10} style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.sectionAction}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Loading, error with Try again, or an empty message, centred. */
export function Status({ loading, error, empty, onRetry }: { loading?: boolean; error?: string | null; empty?: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      {loading ? <ActivityIndicator color={colors.accent} size="large" /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {error && onRetry ? <TButton label="Try again" primary onPress={onRetry} style={styles.retry} /> : null}
      {!loading && !error && empty ? <Text style={styles.empty}>{empty}</Text> : null}
    </View>
  );
}

/**
 * A sheet that slides up from the bottom over a dimmed screen. The system Back button and a tap on the dim
 * area close it. Long contents scroll.
 */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title?: string; onClose: () => void; children: ReactNode }) {
  const insets = useInsets();
  const { height, width } = useWindowDimensions();
  const maxWidth = Math.min(width, 640);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.sheetRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { maxHeight: height * 0.85, width: maxWidth, paddingBottom: insets.bottom + t.margin }]}>
          <View style={styles.grabber} />
          {title ? (
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={2}>
                {title}
              </Text>
              <IconButton icon="close" label="Close" onPress={onClose} size={20} />
            </View>
          ) : null}
          <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** One choice in a sheet: a label, an optional detail line, and a tick when it is the current one. */
export function SheetRow({
  label,
  detail,
  selected,
  onPress,
  danger,
  icon,
  disabled,
}: {
  label: string;
  detail?: string;
  selected?: boolean;
  onPress: () => void;
  danger?: boolean;
  icon?: IconName;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed, disabled && styles.disabled]}>
      {icon ? (
        <View style={styles.rowIcon}>
          <Icon name={icon} size={20} color={danger ? colors.danger : colors.textMuted} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Text style={[styles.rowLabel, danger && { color: colors.danger }, selected && { color: colors.accent }]} numberOfLines={2}>
          {label}
        </Text>
        {detail ? (
          <Text style={styles.rowDetail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="check" size={18} color={colors.accent} /> : null}
    </Pressable>
  );
}

export const touchStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hscroll: { paddingHorizontal: t.margin },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
  button: {
    minHeight: t.target,
    paddingHorizontal: 18,
    borderRadius: t.radius,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: { minHeight: 38, paddingHorizontal: 14 },
  buttonPrimary: { backgroundColor: colors.accent },
  buttonIcon: { marginRight: 8 },
  buttonLabel: { fontSize: t.text.body, fontWeight: '700' },
  buttonLabelCompact: { fontSize: t.text.small },
  iconButton: { width: t.target, height: t.target, alignItems: 'center', justifyContent: 'center', borderRadius: t.target },
  iconBackdrop: { backgroundColor: 'rgba(11,16,27,0.6)' },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  chipSelected: { backgroundColor: colors.accent },
  chipIcon: { marginRight: 6 },
  chipTrailing: { marginLeft: 6 },
  chipLabel: { fontSize: t.text.small, fontWeight: '700' },
  progress: { height: 3, backgroundColor: 'rgba(255,255,255,0.25)' },
  progressFill: { height: 3, backgroundColor: colors.accent },
  art: { borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface },
  artFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 },
  artFallbackText: { color: colors.textMuted, fontSize: t.text.small, textAlign: 'center' },
  artProgress: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  watched: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 6,
    left: 6,
    maxWidth: '80%',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(11,16,27,0.85)',
  },
  badgeText: { color: colors.text, fontSize: t.text.tiny, fontWeight: '700' },
  tileTitle: { color: colors.text, fontSize: t.text.small, fontWeight: '600', marginTop: 6 },
  tileSub: { color: colors.textMuted, fontSize: t.text.tiny, marginTop: 1 },
  tileCaption: { color: colors.accent, fontSize: t.text.tiny, marginTop: 1 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 56, backgroundColor: colors.background },
  headerTitle: { flex: 1, color: colors.text, fontSize: t.text.title, fontWeight: '800' },
  headerTitleAfterBack: { marginLeft: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.margin, marginBottom: 10 },
  sectionTitle: { flex: 1, color: colors.text, fontSize: t.text.heading, fontWeight: '800' },
  sectionAction: { color: colors.accent, fontSize: t.text.small, fontWeight: '700', marginLeft: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: colors.danger, fontSize: t.text.body, textAlign: 'center' },
  empty: { color: colors.textMuted, fontSize: t.text.body, textAlign: 'center' },
  retry: { marginTop: 20 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 8 },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginBottom: 6 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingLeft: t.margin + 4, paddingRight: 4 },
  sheetTitle: { flex: 1, color: colors.text, fontSize: t.text.heading, fontWeight: '800' },
  sheetBody: { paddingHorizontal: 8, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  rowPressed: { backgroundColor: colors.surfaceFocused },
  rowIcon: { marginRight: 14 },
  rowLabel: { color: colors.text, fontSize: t.text.body, fontWeight: '600' },
  rowDetail: { color: colors.textMuted, fontSize: t.text.small, marginTop: 2 },
});
