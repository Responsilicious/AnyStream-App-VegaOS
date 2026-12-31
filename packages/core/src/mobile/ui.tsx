import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type ColorValue,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeInsets } from '../platform';
import type { MediaItem } from '../providers/types';
import { Icon, type IconName } from './Icon';
import { motion, radius, space, TARGET, type, useTheme } from './theme';

/**
 * The mobile components (docs/android-app.md, "Design system"). Every one takes its colours and sizes from the
 * theme, has a pressed state, a TalkBack label and a touch target of at least 48 dp.
 */

type TypeName = keyof typeof type;

export function Txt({
  variant = 'body',
  color,
  style,
  children,
  lines,
  center,
}: {
  variant?: TypeName;
  color?: ColorValue;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  lines?: number;
  center?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Text
      numberOfLines={lines}
      maxFontSizeMultiplier={2}
      style={[type[variant], { color: color ?? c.text }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

export type ButtonKind = 'filled' | 'tonal' | 'outlined' | 'text';

export function Btn({
  label,
  icon,
  kind = 'filled',
  onPress,
  disabled,
  loading,
  style,
  accessibilityLabel,
  grow,
}: {
  label: string;
  icon?: IconName;
  kind?: ButtonKind;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  grow?: boolean;
}) {
  const { c } = useTheme();
  const bg = kind === 'filled' ? c.accent : kind === 'tonal' ? c.surfaceHighest : 'transparent';
  const fg = kind === 'filled' ? c.onAccent : kind === 'text' ? c.accent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      android_ripple={{ color: c.outlineStrong }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'outlined' && { borderWidth: 1, borderColor: c.outlineStrong },
        kind === 'text' && { paddingHorizontal: space.m },
        grow && { flex: 1 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg as string} size="small" /> : icon ? <Icon name={icon} color={fg} size={20} filled /> : null}
      <Txt variant="label" color={fg} lines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function IconBtn({
  icon,
  label,
  onPress,
  size = 24,
  tone = 'plain',
  selected,
  disabled,
  style,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  tone?: 'plain' | 'scrim' | 'tonal';
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const box = Math.max(TARGET, size + 24);
  const bg = selected ? c.accentContainer : tone === 'scrim' ? 'rgba(0,0,0,0.45)' : tone === 'tonal' ? c.surfaceHigh : 'transparent';
  const fg = selected ? c.onAccentContainer : tone === 'scrim' ? '#FFFFFF' : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      android_ripple={{ color: c.outlineStrong, borderless: true, radius: box / 2 }}
      style={({ pressed }) => [
        { width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        style,
      ]}>
      <Icon name={icon} color={fg} size={size} filled />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      android_ripple={{ color: c.outlineStrong }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? c.accentContainer : 'transparent', borderColor: selected ? 'transparent' : c.outlineStrong, opacity: pressed ? 0.8 : 1 },
      ]}>
      {selected ? <Icon name="check" color={c.onAccentContainer} size={16} /> : icon ? <Icon name={icon} color={c.text} size={16} /> : null}
      <Txt variant="label" color={selected ? c.onAccentContainer : c.text} lines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Artwork with a quiet placeholder (the title's initial) until, or unless, the image loads. */
export function Artwork({ uri, title, style, rounded = radius.card }: { uri?: string; title: string; style?: StyleProp<ViewStyle>; rounded?: number }) {
  const { c } = useTheme();
  return (
    <View style={[{ backgroundColor: c.surfaceHigh, borderRadius: rounded, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      <Txt variant="headline" color={c.textFaint}>
        {title.trim().charAt(0).toUpperCase()}
      </Txt>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

export function Progress({ value, style, height = 4 }: { value: number; style?: StyleProp<ViewStyle>; height?: number }) {
  const { c } = useTheme();
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' }, style]}>
      <View style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, height, backgroundColor: c.accent }} />
    </View>
  );
}

/** Where a title is in its runtime, 0..1. */
export function progressOf(item: MediaItem): number {
  if (!item.runtimeMs || item.resumeMs <= 0) {
    return 0;
  }
  return Math.min(1, item.resumeMs / item.runtimeMs);
}

export function PosterCard({
  item,
  width,
  onPress,
  onLongPress,
  selected,
  caption,
}: {
  item: MediaItem;
  width: number;
  onPress: (item: MediaItem) => void;
  onLongPress?: (item: MediaItem) => void;
  selected?: boolean;
  caption?: string;
}) {
  const { c } = useTheme();
  const p = progressOf(item);
  const label = [item.title, item.year ? String(item.year) : '', item.played ? 'watched' : p > 0 ? `${Math.round(p * 100)}% watched` : ''].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={onLongPress ? 'Long press for more options' : undefined}
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={({ pressed }) => [{ width, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <Artwork
        uri={item.posterUrl}
        title={item.title}
        style={[{ width, height: Math.round(width * 1.5) }, selected && { borderWidth: 2, borderColor: c.accent as string }]}
      />
      {item.played ? (
        <View style={[styles.badge, { backgroundColor: c.accent }]}>
          <Icon name="check" color={c.onAccent} size={12} />
        </View>
      ) : null}
      {p > 0 ? <Progress value={p} style={styles.cardProgress} /> : null}
      <Txt variant="bodySmall" lines={1} style={{ marginTop: space.s }}>
        {item.title}
      </Txt>
      {caption !== '' ? (
        <Txt variant="labelSmall" color={c.textFaint} lines={1}>
          {caption ?? (item.year ? String(item.year) : ' ')}
        </Txt>
      ) : null}
    </Pressable>
  );
}

export function LandscapeCard({
  item,
  width,
  title,
  subtitle,
  onPress,
  onLongPress,
  playIcon,
}: {
  item: MediaItem;
  width: number;
  title: string;
  subtitle?: string;
  onPress: (item: MediaItem) => void;
  onLongPress?: (item: MediaItem) => void;
  playIcon?: boolean;
}) {
  const { c } = useTheme();
  const p = progressOf(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
      accessibilityHint={onLongPress ? 'Long press for more options' : undefined}
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      style={({ pressed }) => [{ width, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <Artwork uri={item.landscapeUrl ?? item.thumbUrl ?? item.backdropUrl} title={title} style={{ width, height: Math.round((width * 9) / 16) }} />
      {playIcon ? (
        <View style={[styles.playBubble, { left: space.s, top: Math.round((width * 9) / 16) - 44 }]}>
          <Icon name="play" color="#FFFFFF" size={16} filled />
        </View>
      ) : null}
      {p > 0 ? <Progress value={p} style={[styles.cardProgress, { top: Math.round((width * 9) / 16) - 10 }]} /> : null}
      <Txt variant="bodySmall" lines={1} style={{ marginTop: space.s }}>
        {title}
      </Txt>
      {subtitle ? (
        <Txt variant="labelSmall" color={c.textFaint} lines={1}>
          {subtitle}
        </Txt>
      ) : null}
    </Pressable>
  );
}

export function Skeleton({ width, height, rounded = radius.card, style }: { width: number | `${number}%`; height: number; rounded?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessible={false} style={[{ width, height, borderRadius: rounded, backgroundColor: c.surfaceHigh, opacity: pulse }, style]} />;
}

export function Empty({ title, body, action, onAction, icon }: { title: string; body?: string; action?: string; onAction?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      {icon ? (
        <View style={[styles.emptyIcon, { backgroundColor: c.surfaceHigh }]}>
          <Icon name={icon} color={c.textMuted} size={28} />
        </View>
      ) : null}
      <Txt variant="titleSmall" center>
        {title}
      </Txt>
      {body ? (
        <Txt variant="bodySmall" color={c.textMuted} center>
          {body}
        </Txt>
      ) : null}
      {action && onAction ? <Btn label={action} kind="tonal" onPress={onAction} style={{ marginTop: space.s }} /> : null}
    </View>
  );
}

export function Loading() {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={c.accent as string} size="large" />
    </View>
  );
}

export interface SheetOption {
  label: string;
  detail?: string;
  selected?: boolean;
  icon?: IconName;
  destructive?: boolean;
  onPress: () => void;
}

/** A modal bottom sheet: a scrim, a handle, a title and either options or any content. Back closes it. */
export function Sheet({
  title,
  subtitle,
  options,
  children,
  onClose,
  error,
  maxWidth = 640,
}: {
  title?: string;
  subtitle?: string;
  options?: SheetOption[];
  children?: ReactNode;
  onClose: () => void;
  error?: string | null;
  maxWidth?: number;
}) {
  const { c } = useTheme();
  const insets = useSafeInsets();
  const rise = useRef(new Animated.Value(40)).current;
  useEffect(() => {
    Animated.spring(rise, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
  }, [rise]);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.sheetRoot}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: c.surface, paddingBottom: insets.bottom + space.l, maxWidth, transform: [{ translateY: rise }] },
          ]}>
          <View style={[styles.handle, { backgroundColor: c.outlineStrong }]} />
          {title ? (
            <Txt variant="title" style={{ paddingHorizontal: space.xl, marginTop: space.s }}>
              {title}
            </Txt>
          ) : null}
          {subtitle ? (
            <Txt variant="bodySmall" color={c.textMuted} style={{ paddingHorizontal: space.xl, marginTop: space.xs }}>
              {subtitle}
            </Txt>
          ) : null}
          {error ? (
            <Txt variant="bodySmall" color={c.error} style={{ paddingHorizontal: space.xl, marginTop: space.s }}>
              {error}
            </Txt>
          ) : null}
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingTop: space.s }}>
            {options?.map(o => (
              <Pressable
                key={o.label}
                accessibilityRole="button"
                accessibilityState={{ selected: !!o.selected }}
                accessibilityLabel={[o.label, o.detail].filter(Boolean).join(', ')}
                onPress={o.onPress}
                android_ripple={{ color: c.outline }}
                style={styles.option}>
                {o.icon ? <Icon name={o.icon} color={o.destructive ? c.error : c.text} size={22} /> : null}
                <View style={{ flex: 1 }}>
                  <Txt variant="body" color={o.destructive ? c.error : o.selected ? c.accent : c.text}>
                    {o.label}
                  </Txt>
                  {o.detail ? (
                    <Txt variant="bodySmall" color={c.textMuted}>
                      {o.detail}
                    </Txt>
                  ) : null}
                </View>
                {o.selected ? <Icon name="check" color={c.accent} size={20} /> : null}
              </Pressable>
            ))}
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

export function TopBar({
  title,
  onBack,
  right,
  large,
  backIcon = 'back',
  padTop = true,
}: {
  title?: string;
  onBack?: () => void;
  right?: ReactNode;
  large?: boolean;
  backIcon?: IconName;
  padTop?: boolean;
}) {
  const insets = useSafeInsets();
  return (
    <View style={{ paddingTop: padTop ? insets.top : 0 }}>
      <View style={styles.topBar}>
        {onBack ? <IconBtn icon={backIcon} label={backIcon === 'close' ? 'Close' : 'Back'} onPress={onBack} /> : <View style={{ width: space.s }} />}
        {!large && title ? (
          <Txt variant="title" lines={1} style={{ flex: 1, marginLeft: onBack ? 0 : space.s }}>
            {title}
          </Txt>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {right}
      </View>
      {large && title ? (
        <Txt variant="headline" style={{ paddingHorizontal: space.l, paddingBottom: space.s }} lines={2}>
          {title}
        </Txt>
      ) : null}
    </View>
  );
}

export function SectionHeader({ title, action, onAction, margin }: { title: string; action?: string; onAction?: () => void; margin: number }) {
  const { c } = useTheme();
  return (
    <View style={[styles.section, { paddingHorizontal: margin }]}>
      <Txt variant="titleSmall" lines={1} style={{ flex: 1 }}>
        {title}
      </Txt>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${action}: ${title}`} onPress={onAction} hitSlop={12} style={styles.sectionAction}>
          <Txt variant="label" color={c.accent}>
            {action}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Shelf<T>({ data, keyOf, render, margin, gap = space.m }: { data: T[]; keyOf: (t: T) => string; render: (t: T) => ReactNode; margin: number; gap?: number }) {
  return (
    <FlatList
      horizontal
      data={data}
      keyExtractor={keyOf}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: margin, gap }}
      renderItem={({ item }) => <>{render(item)}</>}
      initialNumToRender={6}
      windowSize={5}
    />
  );
}

export function SettingRow({
  title,
  detail,
  onPress,
  right,
  icon,
  destructive,
}: {
  title: string;
  detail?: string;
  onPress?: () => void;
  right?: ReactNode;
  icon?: IconName;
  destructive?: boolean;
}) {
  const { c } = useTheme();
  const body = (
    <>
      {icon ? <Icon name={icon} color={destructive ? c.error : c.textMuted} size={22} /> : null}
      <View style={{ flex: 1 }}>
        <Txt variant="body" color={destructive ? c.error : c.text}>
          {title}
        </Txt>
        {detail ? (
          <Txt variant="bodySmall" color={c.textMuted}>
            {detail}
          </Txt>
        ) : null}
      </View>
      {right}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.setting} accessible accessibilityLabel={[title, detail].filter(Boolean).join(', ')}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      onPress={onPress}
      android_ripple={{ color: c.outline }}
      style={styles.setting}>
      {body}
    </Pressable>
  );
}

export function SwitchRow({ title, detail, value, onChange, icon }: { title: string; detail?: string; value: boolean; onChange: (v: boolean) => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      android_ripple={{ color: c.outline }}
      style={styles.setting}>
      {icon ? <Icon name={icon} color={c.textMuted} size={22} /> : null}
      <View style={{ flex: 1 }}>
        <Txt variant="body">{title}</Txt>
        {detail ? (
          <Txt variant="bodySmall" color={c.textMuted}>
            {detail}
          </Txt>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        importantForAccessibility="no"
        trackColor={{ true: c.accent as string, false: c.surfaceHighest }}
        thumbColor={value ? (c.onAccent as string) : c.textMuted}
      />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  btn: {
    minHeight: TARGET,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    overflow: 'hidden',
  },
  chip: {
    minHeight: 36,
    marginVertical: 6,
    paddingHorizontal: space.m,
    borderRadius: radius.s,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badge: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardProgress: { position: 'absolute', left: 8, right: 8, top: undefined, bottom: 48 },
  playBubble: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.s },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.s },
  sheetRoot: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: space.s },
  handle: { alignSelf: 'center', width: 32, height: 4, borderRadius: 2, marginVertical: space.s },
  option: { minHeight: 56, paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.l },
  topBar: { height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs, gap: space.xs },
  section: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: space.l },
  sectionAction: { minHeight: 48, justifyContent: 'center', paddingLeft: space.l },
  setting: { minHeight: 64, paddingHorizontal: space.l, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', gap: space.l },
});

export { motion };
