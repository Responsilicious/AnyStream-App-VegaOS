import { useEffect, useState, type ReactNode } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { announce } from '../../a11y';
import type { ConnectStatus } from '../../connect';
import { useSafeInsets } from '../../platform';
import { Icon, type IconName } from '../Icon';
import { IconButton } from '../parts';
import { TOUCH_TARGET, touchColors as c, touchType as t } from '../theme';
import { useWindowClass } from '../useWindowClass';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const LOGO = require('../../assets/logo.png');

/** Width of the form column; wider windows centre it, or put `aside` beside it. */
const COLUMN = 520;
const ASIDE = 420;

interface ScreenProps {
  children: ReactNode;
  /** Back arrow top left; Android's Back does the same through each screen's own handler. */
  onBack?: () => void;
  /** Shown beside the form when the window is wide enough, under it otherwise (code steps, artwork). */
  aside?: ReactNode;
  /** Pinned under the scrolling content, above the keyboard (the main actions on a list screen). */
  footer?: ReactNode;
  /** Header text beside the back arrow, for screens inside the app (settings) rather than the entry flow. */
  title?: string;
  /** The AnyStream logo at the top of entry screens. */
  logo?: boolean;
}

/**
 * The frame every touch entry and server screen shares: safe-area padding (edge to edge, notches, foldable
 * hinges reported as insets), a scrolling column that stays above the on-screen keyboard, and on a wide window
 * an optional second column. Works the same in portrait and landscape.
 */
export function EntryScreen({ children, onBack, aside, footer, title, logo = true }: ScreenProps) {
  const insets = useSafeInsets();
  const { width, cls } = useWindowClass();
  const edge = cls === 'compact' ? 20 : 32;
  // Side by side from a phone on its side upwards; the second column narrows before it moves below.
  const side = !!aside && width >= 720;
  const asideWidth = Math.min(ASIDE, Math.max(280, (width - insets.left - insets.right) * 0.4));
  // Short content sits in the middle of a tablet rather than at the top.
  const centre = cls !== 'compact' && !footer;
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <View style={[styles.top, { paddingHorizontal: edge - (onBack ? 8 : 0) }]}>
        {onBack ? <IconButton icon="back" label="Back" onPress={onBack} /> : null}
        {title ? (
          <Text style={styles.topTitle} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        ) : logo ? (
          <Image source={LOGO} accessibilityLabel="AnyStream" style={[styles.logo, onBack ? { marginLeft: 4 } : null]} resizeMode="contain" />
        ) : null}
      </View>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, centre && styles.contentCentre, { paddingHorizontal: edge, paddingBottom: (footer ? 16 : 32) + (footer ? 0 : insets.bottom) }]}>
        <View style={[styles.columns, side && styles.columnsSide]}>
          <View style={[styles.column, side && { marginRight: edge * 1.5 }]}>{children}</View>
          {aside ? <View style={side ? { width: asideWidth } : styles.asideBelow}>{aside}</View> : null}
        </View>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingHorizontal: edge, paddingBottom: 12 + insets.bottom }]}>
          <View style={styles.footerInner}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function Hero({ children }: { children: string }) {
  return (
    <Text style={styles.hero} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <Text style={styles.lead}>{children}</Text>;
}

export function Note({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={styles.note}>{children}</Text>
    </View>
  );
}

/** A full-width action; `kind` follows the library's buttons. */
export function Action({
  label,
  onPress,
  kind = 'secondary',
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'text' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = kind === 'primary' ? c.accentText : kind === 'text' ? c.accent : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        kind === 'primary' && styles.actionPrimary,
        (kind === 'secondary' || kind === 'danger') && styles.actionSecondary,
        kind === 'danger' && { borderColor: c.danger },
        kind === 'text' && styles.actionText,
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.7 },
        style,
      ]}>
      {icon ? <Icon name={icon} color={color} size={18} /> : null}
      <Text style={[styles.actionLabel, { color }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Password: masked, with Show and Hide. */
  secret?: boolean;
  keyboard?: TextInputProps['keyboardType'];
  autoFocus?: boolean;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmit?: () => void;
  maxLength?: number;
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  editable?: boolean;
  inputRef?: React.Ref<TextInput>;
  hint?: string;
}

/**
 * A labelled text box using the device's own keyboard. Nothing is corrected or capitalised: addresses, user
 * names and passwords are sent exactly as typed. A password starts hidden every time the screen opens.
 */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secret,
  keyboard,
  autoFocus,
  returnKeyType,
  onSubmit,
  maxLength,
  autoComplete,
  textContentType,
  editable = true,
  inputRef,
  hint,
}: FieldProps) {
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputBox, focused && styles.inputFocused, !editable && { opacity: 0.6 }]}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={c.textMuted}
          secureTextEntry={secret && !shown}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType={keyboard}
          autoFocus={autoFocus}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmit}
          blurOnSubmit={!onSubmit || returnKeyType === 'go' || returnKeyType === 'done'}
          maxLength={maxLength}
          autoComplete={autoComplete}
          textContentType={textContentType}
          editable={editable}
          importantForAutofill={autoComplete ? 'yes' : 'auto'}
          selectionColor={c.accent}
          cursorColor={c.accent}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
          style={styles.input}
        />
        {secret ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            onPress={() => setShown(s => !s)}
            hitSlop={8}
            style={styles.show}>
            <Text style={styles.showLabel}>{shown ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

const DOT: Record<ConnectStatus['tone'], string> = {
  busy: c.accent,
  success: c.accent,
  info: c.borderStrong,
  error: c.danger,
};

/** A connection or sign-in state, read out when it changes. A dot rather than a spinner. */
export function Status({ status, style }: { status: ConnectStatus | null; style?: StyleProp<ViewStyle> }) {
  const spoken = status ? [status.title, status.detail].filter(Boolean).join('. ') : '';
  useEffect(() => {
    if (spoken) {
      announce(spoken);
    }
  }, [spoken]);
  if (!status) {
    return null;
  }
  const color = status.tone === 'error' ? c.danger : status.tone === 'info' ? c.textMuted : c.text;
  return (
    <View style={[styles.status, style]} accessibilityLiveRegion="polite">
      <View style={[styles.dot, { backgroundColor: DOT[status.tone] }]} />
      <View style={styles.flex}>
        <Text style={[styles.statusTitle, { color }]}>{status.title}</Text>
        {status.detail ? <Text style={styles.statusDetail}>{status.detail}</Text> : null}
      </View>
    </View>
  );
}

/** The verified server's name and address, with an optional link such as Change server. */
export function ServerCard({ name, address, action, onAction, disabled }: { name: string; address?: string; action?: string; onAction?: () => void; disabled?: boolean }) {
  return (
    <View style={styles.serverCard}>
      <Icon name="server" color={c.accent} size={22} />
      <View style={[styles.flex, { marginLeft: 12 }]}>
        <Text style={styles.serverName} numberOfLines={1}>
          {name}
        </Text>
        {address ? (
          <Text style={styles.serverAddress} numberOfLines={1}>
            {address}
          </Text>
        ) : null}
      </View>
      {action && onAction ? <Action label={action} kind="text" onPress={onAction} disabled={disabled} style={styles.inlineAction} /> : null}
    </View>
  );
}

/** Numbered steps (Quick Connect, Plex link, setup help). */
export function Steps({ steps }: { steps: ReactNode[] }) {
  return (
    <View style={styles.steps}>
      {steps.map((step, i) => (
        <View key={i} style={styles.step}>
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{i + 1}</Text>
          </View>
          <View style={styles.flex}>{typeof step === 'string' ? <Text style={styles.stepText}>{step}</Text> : step}</View>
        </View>
      ))}
    </View>
  );
}

/** A sign-in code, one cell per character, wrapping on a narrow phone rather than shrinking. */
export function CodeCells({ code, label, spoken }: { code: string | null; label: string; spoken: string }) {
  const [room, setRoom] = useState(0);
  const chars = Array.from(code ?? ' '.repeat(6));
  // As large as the card allows, 34–56 wide, eight to a line at most; long Plex codes wrap rather than shrink.
  const perLine = Math.min(chars.length, 8);
  const cell = room ? Math.max(34, Math.min(56, Math.floor((room - 8 * (perLine - 1)) / perLine))) : 48;
  return (
    <View style={styles.codeCard}>
      <Text style={styles.codeLabel}>{label}</Text>
      <View style={styles.code} accessible accessibilityLabel={spoken} onLayout={e => setRoom(e.nativeEvent.layout.width)}>
        {chars.map((ch, i) => (
          <View key={i} style={[styles.codeCell, { width: cell, height: Math.round(cell * 1.15) }]}>
            <Text style={[styles.codeChar, { fontSize: Math.round(cell * 0.6) }]}>{ch}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export type RowTone = 'ok' | 'busy' | 'warn' | 'off';
const TONE: Record<RowTone, string> = { ok: '#6EE7A8', busy: c.accent, warn: '#F5C451', off: c.textMuted };

/** A server in a list: name, detail, status with a coloured dot, and a tick box or chevron. */
export function ServerListRow({
  title,
  subtitle,
  status,
  tone,
  flags,
  checkbox,
  checked,
  selected,
  disabled,
  onPress,
  onLongPress,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  status?: string;
  tone?: RowTone;
  flags?: string[];
  checkbox?: boolean;
  checked?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole={checkbox ? 'checkbox' : 'button'}
      accessibilityState={{ checked: checkbox ? !!checked : undefined, selected: !!selected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, status].filter(Boolean).join(', ')}
      disabled={disabled || !onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, disabled && checkbox && { opacity: 0.55 }, pressed && { opacity: 0.7 }]}>
      {checkbox ? (
        <View style={[styles.box, checked && styles.boxOn]}>{checked ? <Icon name="check" color={c.accentText} size={16} /> : null}</View>
      ) : (
        <Icon name="server" color={selected ? c.accent : c.textMuted} size={22} />
      )}
      <View style={[styles.flex, { marginLeft: 14 }]}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {title}
          </Text>
          {(flags ?? []).map(f => (
            <View key={f} style={styles.flag}>
              <Text style={styles.flagText}>{f}</Text>
            </View>
          ))}
        </View>
        {subtitle ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {status ? (
          <View style={styles.rowStatus}>
            <View style={[styles.smallDot, { backgroundColor: TONE[tone ?? 'off'] }]} />
            <Text style={styles.rowStatusText} numberOfLines={1}>
              {status}
            </Text>
          </View>
        ) : null}
      </View>
      {!checkbox && onPress && !disabled ? <Icon name="chevron" color={c.textMuted} size={18} /> : null}
    </Pressable>
  );
}

/** A person: picture or initials, name and a short note (Emby users, Plex Home profiles). */
export function PersonTile({
  name,
  note,
  imageUrl,
  current,
  disabled,
  onPress,
}: {
  name: string;
  note?: string;
  imageUrl?: string;
  current?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, note].filter(Boolean).join(', ')}
      accessibilityState={{ selected: !!current, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.person, current && styles.personCurrent, pressed && { opacity: 0.7 }, disabled && { opacity: 0.5 }]}>
      {imageUrl && !failed ? (
        <Image source={{ uri: imageUrl }} style={styles.avatar} onError={() => setFailed(true)} />
      ) : (
        <View style={[styles.avatar, styles.avatarEmpty]}>
          <Text style={styles.avatarText}>{initials || '?'}</Text>
        </View>
      )}
      <Text style={styles.personName} numberOfLines={1}>
        {name}
      </Text>
      {note ? (
        <Text style={styles.personNote} numberOfLines={1}>
          {note}
        </Text>
      ) : null}
    </Pressable>
  );
}

export const entryStyles = StyleSheet.create({
  gap: { marginTop: 12 },
  gapLarge: { marginTop: 24 },
  people: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, marginTop: 8 },
  section: { color: c.textMuted, fontSize: t.caption, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 24, marginBottom: 8 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 16 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: c.background },
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  topTitle: { flex: 1, color: c.text, fontSize: t.title, fontWeight: '700', marginLeft: 4 },
  logo: { width: 120, height: 40 },
  content: { flexGrow: 1, paddingTop: 8 },
  contentCentre: { justifyContent: 'center', paddingTop: 0 },
  columns: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  columnsSide: { flexDirection: 'row', maxWidth: COLUMN + ASIDE + 64, alignItems: 'flex-start' },
  column: { flex: 1, maxWidth: COLUMN },
  asideBelow: { marginTop: 28 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, backgroundColor: c.background, paddingTop: 12 },
  footerInner: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  hero: { color: c.text, fontSize: t.display, lineHeight: t.display * 1.2, fontWeight: '800', marginBottom: 8 },
  lead: { color: c.textMuted, fontSize: 15, lineHeight: 22, marginBottom: 20 },
  note: { color: c.textMuted, fontSize: t.caption + 1, lineHeight: 18, marginTop: 16 },
  action: {
    minHeight: TOUCH_TARGET + 4,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionPrimary: { backgroundColor: c.accent },
  actionSecondary: { borderWidth: 1, borderColor: c.borderStrong },
  actionText: { minHeight: TOUCH_TARGET, paddingHorizontal: 8 },
  actionLabel: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  inlineAction: { marginLeft: 8, marginRight: -8 },
  field: { marginBottom: 16 },
  fieldLabel: { color: c.text, fontSize: t.body, fontWeight: '600', marginBottom: 6 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  inputFocused: { borderColor: c.accent, borderWidth: 2 },
  input: { flex: 1, color: c.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  show: { minHeight: TOUCH_TARGET, paddingHorizontal: 14, justifyContent: 'center' },
  showLabel: { color: c.accent, fontSize: t.body, fontWeight: '600' },
  fieldHint: { color: c.textMuted, fontSize: t.caption, marginTop: 6 },
  status: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 16 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5, marginRight: 10 },
  statusTitle: { fontSize: 15, fontWeight: '600' },
  statusDetail: { color: c.textMuted, fontSize: t.body, marginTop: 2 },
  serverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 12,
    backgroundColor: c.surface,
    marginBottom: 20,
  },
  serverName: { color: c.text, fontSize: 16, fontWeight: '700' },
  serverAddress: { color: c.textMuted, fontSize: t.caption, marginTop: 2 },
  steps: { marginTop: 4 },
  step: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  stepNumberText: { color: c.text, fontSize: t.body, fontWeight: '800' },
  stepText: { color: c.text, fontSize: 15, lineHeight: 22, paddingTop: 2 },
  codeCard: { borderRadius: 14, backgroundColor: c.surface, padding: 16, marginBottom: 8 },
  codeLabel: { color: c.textMuted, fontSize: t.body, fontWeight: '600', marginBottom: 12 },
  code: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  codeCell: { borderRadius: 10, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' },
  codeChar: { color: c.text, fontWeight: '800' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: c.surface,
    marginBottom: 8,
  },
  rowSelected: { borderWidth: 1.5, borderColor: c.accent },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  rowTitle: { color: c.text, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  rowSub: { color: c.textMuted, fontSize: t.caption + 1, marginTop: 2 },
  rowStatus: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  rowStatusText: { color: c.textMuted, fontSize: t.caption + 1, flexShrink: 1 },
  smallDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  flag: { marginLeft: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: c.accentSoft },
  flagText: { color: c.accent, fontSize: t.label, fontWeight: '700' },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: c.accent, borderColor: c.accent },
  person: {
    width: 124,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    margin: 6,
    borderRadius: 14,
    backgroundColor: c.surface,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  personCurrent: { borderColor: c.accent },
  avatar: { width: 72, height: 72, borderRadius: 36 },
  avatarEmpty: { backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: c.accentText, fontSize: 26, fontWeight: '800' },
  personName: { color: c.text, fontSize: 15, fontWeight: '700', marginTop: 10, maxWidth: 108 },
  personNote: { color: c.textMuted, fontSize: t.caption, marginTop: 2, maxWidth: 108 },
});
