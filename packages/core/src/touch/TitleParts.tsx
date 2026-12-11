import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { MediaVersion, TrackInfo, TrackSelection } from '../providers/types';
import { colors } from '../theme';
import { useInsets } from './device';
import { Icon, type IconName } from './Icon';
import { IconButton, Sheet, SheetRow } from './parts';
import { t } from './theme';

/**
 * The top of a title page: the backdrop edge to edge (under the status bar), fading into the page, with a back
 * button over it. On a wide screen it is capped so the actions stay in view.
 */
export function Backdrop({ uri, onBack }: { uri?: string; onBack: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useInsets();
  const h = Math.round(Math.min((width * 9) / 16, height * 0.42)) + insets.top;
  return (
    <View style={{ height: h, backgroundColor: colors.surface }}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <View style={[styles.fade, { top: 0, height: insets.top + 56, backgroundColor: 'rgba(11,16,27,0.35)' }]} />
      <View style={[styles.fade, { bottom: 0, height: h * 0.45, backgroundColor: 'rgba(11,16,27,0.35)' }]} />
      <View style={[styles.fade, { bottom: 0, height: h * 0.22, backgroundColor: 'rgba(11,16,27,0.55)' }]} />
      <View style={[styles.back, { top: insets.top + 4, left: insets.left + 8 }]}>
        <IconButton icon="back" label="Back" onPress={onBack} backdrop />
      </View>
    </View>
  );
}

/** Synopsis that opens fully on tap. */
export function Synopsis({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable onPress={() => setOpen(o => !o)} accessibilityRole="button" accessibilityHint={open ? 'Shows less' : 'Shows the whole synopsis'}>
      <Text style={styles.synopsis} numberOfLines={open ? undefined : 4}>
        {text}
      </Text>
    </Pressable>
  );
}

export function Badges({ badges }: { badges?: string[] }) {
  if (!badges || badges.length === 0) {
    return null;
  }
  return (
    <View style={styles.badges}>
      {badges.map(b => (
        <View key={b} style={styles.badge}>
          <Text style={styles.badgeText}>{b}</Text>
        </View>
      ))}
    </View>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Text style={styles.fact} numberOfLines={2}>
      <Text style={styles.factLabel}>{label}  </Text>
      {value}
    </Text>
  );
}

/** A labelled round action under the play button (Favourite, Watched, Audio & subtitles…). */
export function RoundAction({ label, icon, onPress, active }: { label: string; icon: IconName; onPress: () => void; active?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
      <View style={[styles.roundIcon, active && styles.roundIconActive]}>
        <Icon name={icon} size={22} color={active ? colors.accentText : colors.text} />
      </View>
      <Text style={styles.roundLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Audio and subtitle choice in a sheet, used by the title pages and the player. */
export function TrackSheet({
  visible,
  tracks,
  selection,
  busy,
  error,
  onChoose,
  onClose,
}: {
  visible: boolean;
  tracks: TrackInfo | undefined;
  selection: TrackSelection | undefined;
  busy?: boolean;
  error?: string | null;
  onChoose: (change: Partial<TrackSelection>) => void;
  onClose: () => void;
}) {
  const audio = tracks?.audio ?? [];
  const subtitles = tracks?.subtitles ?? [];
  const current = selection?.subtitleIndex ?? -1;
  return (
    <Sheet visible={visible} title="Audio and subtitles" onClose={onClose}>
      {audio.length > 0 ? <Text style={styles.group}>Audio</Text> : null}
      {audio.map(a => (
        <SheetRow key={`a${a.index}`} label={a.label} selected={a.index === selection?.audioIndex} disabled={busy} onPress={() => onChoose({ audioIndex: a.index })} />
      ))}
      <Text style={styles.group}>Subtitles</Text>
      <SheetRow label="Off" selected={current < 0} disabled={busy} onPress={() => onChoose({ subtitleIndex: -1 })} />
      {subtitles.map(s => (
        <SheetRow key={`s${s.index}`} label={s.label} selected={s.index === current} disabled={busy} onPress={() => onChoose({ subtitleIndex: s.index })} />
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Sheet>
  );
}

/** Version choice (a cut or a quality) when a title has more than one file. */
export function VersionSheet({
  visible,
  versions,
  selectedId,
  onChoose,
  onClose,
}: {
  visible: boolean;
  versions: MediaVersion[];
  selectedId?: string;
  onChoose: (version: MediaVersion) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} title="Version" onClose={onClose}>
      {versions.map(v => (
        <SheetRow
          key={v.id}
          label={v.name}
          detail={v.badges.join('  ·  ') || undefined}
          selected={v.id === selectedId}
          onPress={() => {
            onChoose(v);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

export const titleStyles = StyleSheet.create({
  body: { paddingHorizontal: t.margin, marginTop: -28 },
  title: { color: colors.text, fontSize: t.text.hero, fontWeight: '800' },
  meta: { color: colors.textMuted, fontSize: t.text.small, marginTop: 6 },
  play: { marginTop: 16 },
  secondary: { marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 },
  progressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: colors.accent },
  progressText: { color: colors.textMuted, fontSize: t.text.small, marginLeft: 10 },
  section: { marginTop: 24 },
  error: { color: colors.danger, fontSize: t.text.body, marginTop: 16 },
});

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 },
  back: { position: 'absolute' },
  synopsis: { color: colors.text, fontSize: t.text.body, lineHeight: Math.round(t.text.body * 1.45), marginTop: 14 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  badge: { borderWidth: 1, borderColor: colors.textMuted, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, marginRight: 6, marginBottom: 4 },
  badgeText: { color: colors.textMuted, fontSize: t.text.tiny, fontWeight: '800' },
  fact: { color: colors.text, fontSize: t.text.small, marginTop: 8, lineHeight: Math.round(t.text.small * 1.4) },
  factLabel: { color: colors.textMuted, fontWeight: '700' },
  round: { width: 78, alignItems: 'center', marginRight: 4, marginBottom: 8 },
  pressed: { opacity: 0.6 },
  roundIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  roundIconActive: { backgroundColor: colors.accent },
  roundLabel: { color: colors.textMuted, fontSize: t.text.tiny, textAlign: 'center', marginTop: 6 },
  group: { color: colors.textMuted, fontSize: t.text.small, fontWeight: '800', textTransform: 'uppercase', marginTop: 12, marginBottom: 4, marginLeft: 12 },
  error: { color: colors.danger, fontSize: t.text.small, padding: 12 },
});
