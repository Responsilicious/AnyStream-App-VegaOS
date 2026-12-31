import { useState, type ReactNode } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeInsets } from '../platform';
import { useBack } from '../useBack';
import { useLayout } from './layout';
import { QUALITY_LABELS, settingsStore, useSettings, type Quality, type SubtitleSize, type ThemeMode } from './settings';
import { radius, space, useTheme } from './theme';
import { Btn, Sheet, SettingRow, SwitchRow, TopBar, Txt } from './ui';

interface Props {
  userName: string;
  serverName: string;
  serverKind: 'jellyfin' | 'emby' | 'plex';
  onSwitchServer: () => void;
  onManageServers: () => void;
  onAddServer: () => void;
  onSwitchProfile?: () => void;
  onSignOut: () => void;
  appVersion: string;
  onBack?: () => void;
}

type SheetName = 'qualityWifi' | 'qualityMobile' | 'skip' | 'stillWatching' | 'subtitles' | 'theme' | 'signOut';

const KIND_LABELS: Record<Props['serverKind'], string> = { jellyfin: 'Jellyfin', emby: 'Emby', plex: 'Plex' };
const QUALITIES: Quality[] = ['auto', 'original', '1080', '720', '480'];
const SKIPS = [5, 10, 15, 30] as const;
const STILL_WATCHING = [0, 2, 3, 5];
const SUBTITLE_LABELS: Record<SubtitleSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const THEME_LABELS: Record<ThemeMode, string> = { system: 'System', dark: 'Dark', light: 'Light' };
const PRIVACY_URL = 'https://anystream.app/privacy';

const stillWatchingLabel = (n: number) => (n === 0 ? 'Off' : `After ${n} episodes`);

/** Settings: the account and server actions, then how the app plays and looks. Saved on the device. */
export function MobileSettings({
  userName,
  serverName,
  serverKind,
  onSwitchServer,
  onManageServers,
  onAddServer,
  onSwitchProfile,
  onSignOut,
  appVersion,
  onBack,
}: Props) {
  const { c } = useTheme();
  const { cls, margin } = useLayout();
  const insets = useSafeInsets();
  const s = useSettings();
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const close = () => setSheet(null);
  // Material You needs Android 12 (API 31).
  const dynamicSupported = Platform.OS === 'android' && (Platform.Version as number) >= 31;

  useBack(() => {
    if (sheet) {
      close();
      return true;
    }
    return false;
  });

  const pick = (apply: () => void) => () => {
    apply();
    close();
  };

  const label = (text: string) => (
    <View accessible accessibilityRole="header" style={styles.label}>
      <Txt variant="labelSmall" color={c.accent} style={styles.labelText}>
        {text}
      </Txt>
    </View>
  );
  const group = (children: ReactNode) => <View style={[styles.group, { backgroundColor: c.surface }]}>{children}</View>;
  const divider = <View style={[styles.divider, { backgroundColor: c.outline }]} />;

  const wide = cls === 'expanded';

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <TopBar title="Settings" large onBack={onBack} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: margin,
          paddingBottom: insets.bottom + space.xxl,
          width: '100%',
          maxWidth: wide ? 720 : undefined,
          alignSelf: 'center',
        }}>
        {label('Account')}
        {group(
          <>
            <View style={styles.who} accessible accessibilityLabel={`Signed in as ${userName} on ${serverName}, ${KIND_LABELS[serverKind]}`}>
              <View style={[styles.avatar, { backgroundColor: c.accentContainer }]}>
                <Txt variant="headline" color={c.onAccentContainer}>
                  {(userName.trim()[0] ?? '?').toUpperCase()}
                </Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="title" lines={1}>
                  {userName}
                </Txt>
                <Txt variant="bodySmall" color={c.textMuted} lines={1}>
                  {serverName} · {KIND_LABELS[serverKind]}
                </Txt>
              </View>
            </View>
            {divider}
            <SettingRow icon="server" title="Switch server" detail={serverName} onPress={onSwitchServer} />
            <SettingRow icon="settings" title="Manage servers" detail="Rename, sign in again, scan for new files" onPress={onManageServers} />
            <SettingRow icon="plus" title="Add a server" onPress={onAddServer} />
            {onSwitchProfile ? <SettingRow icon="more" title="Switch profile" detail={userName} onPress={onSwitchProfile} /> : null}
            <SettingRow icon="close" title="Sign out" detail={`Of ${serverName}`} destructive onPress={() => setSheet('signOut')} />
          </>,
        )}

        {label('Playback')}
        {group(
          <>
            <SettingRow title="Quality on Wi-Fi" detail={QUALITY_LABELS[s.qualityWifi]} onPress={() => setSheet('qualityWifi')} />
            <SettingRow title="Quality on mobile data" detail={QUALITY_LABELS[s.qualityMobile]} onPress={() => setSheet('qualityMobile')} />
            <SwitchRow
              title="Warn before streaming Original on mobile data"
              detail="Original files can use several gigabytes an hour"
              value={s.dataWarning}
              onChange={v => settingsStore.set({ dataWarning: v })}
            />
            <SettingRow title="Skip buttons length" detail={`${s.skipSeconds} seconds`} onPress={() => setSheet('skip')} />
            <SwitchRow title="Autoplay next episode" detail="With a countdown you can cancel" value={s.autoplayNext} onChange={v => settingsStore.set({ autoplayNext: v })} />
            <SettingRow title={'Ask "Still watching?"'} detail={stillWatchingLabel(s.stillWatchingAfter)} onPress={() => setSheet('stillWatching')} />
            <SwitchRow
              title="Brightness and volume swipes"
              detail="Swipe up and down on the left or right of the picture"
              value={s.swipeGestures}
              onChange={v => settingsStore.set({ swipeGestures: v })}
            />
            <SwitchRow
              title="Background audio"
              detail="Keeps the sound playing when you leave the app or lock the screen"
              value={s.backgroundAudio}
              onChange={v => settingsStore.set({ backgroundAudio: v })}
            />
            <SwitchRow
              title="Picture in picture"
              detail="Keeps the video playing in a small window when you leave the app"
              value={s.pictureInPicture}
              onChange={v => settingsStore.set({ pictureInPicture: v })}
            />
          </>,
        )}

        {label('Subtitles')}
        {group(<SettingRow title="Subtitle size" detail={SUBTITLE_LABELS[s.subtitleSize]} onPress={() => setSheet('subtitles')} />)}

        {label('Appearance')}
        {group(
          <>
            <SettingRow title="Theme" detail={THEME_LABELS[s.theme]} onPress={() => setSheet('theme')} />
            {dynamicSupported ? (
              <SwitchRow
                title="Material You colours"
                detail="Use your wallpaper's colours. Android 12 and later"
                value={s.dynamicColor}
                onChange={v => settingsStore.set({ dynamicColor: v })}
              />
            ) : (
              // Shown but greyed out, so people know why it does nothing here.
              <View style={{ opacity: 0.45 }} accessibilityState={{ disabled: true }}>
                <SettingRow
                  title="Material You colours"
                  detail="Use your wallpaper's colours. Needs Android 12 or later, so it is not available on this device"
                  right={<Switch value={false} disabled importantForAccessibility="no" trackColor={{ false: c.surfaceHighest, true: c.surfaceHighest }} thumbColor={c.textMuted} />}
                />
              </View>
            )}
          </>,
        )}

        {label('About')}
        {group(
          <>
            <SettingRow title="Version" detail={appVersion} />
            <SettingRow title="AnyStream" detail="AnyStream works with your own Jellyfin, Plex and Emby servers." />
            <SettingRow title="Privacy notice" detail="anystream.app/privacy" onPress={() => Linking.openURL(PRIVACY_URL).catch(() => undefined)} />
          </>,
        )}
      </ScrollView>

      {sheet === 'qualityWifi' || sheet === 'qualityMobile' ? (
        <Sheet
          title={sheet === 'qualityWifi' ? 'Quality on Wi-Fi' : 'Quality on mobile data'}
          subtitle="Auto lets the server choose. Lower qualities use less data."
          onClose={close}
          options={QUALITIES.map(q => ({
            label: QUALITY_LABELS[q],
            selected: (sheet === 'qualityWifi' ? s.qualityWifi : s.qualityMobile) === q,
            onPress: pick(() => settingsStore.set(sheet === 'qualityWifi' ? { qualityWifi: q } : { qualityMobile: q })),
          }))}
        />
      ) : null}
      {sheet === 'skip' ? (
        <Sheet
          title="Skip buttons length"
          subtitle="How far the skip buttons and double taps move"
          onClose={close}
          options={SKIPS.map(n => ({ label: `${n} seconds`, selected: s.skipSeconds === n, onPress: pick(() => settingsStore.set({ skipSeconds: n })) }))}
        />
      ) : null}
      {sheet === 'stillWatching' ? (
        <Sheet
          title={'Ask "Still watching?"'}
          subtitle="Pauses after this many episodes in a row without a touch"
          onClose={close}
          options={STILL_WATCHING.map(n => ({
            label: stillWatchingLabel(n),
            selected: s.stillWatchingAfter === n,
            onPress: pick(() => settingsStore.set({ stillWatchingAfter: n })),
          }))}
        />
      ) : null}
      {sheet === 'subtitles' ? (
        <Sheet
          title="Subtitle size"
          onClose={close}
          options={(Object.keys(SUBTITLE_LABELS) as SubtitleSize[]).map(k => ({
            label: SUBTITLE_LABELS[k],
            selected: s.subtitleSize === k,
            onPress: pick(() => settingsStore.set({ subtitleSize: k })),
          }))}
        />
      ) : null}
      {sheet === 'theme' ? (
        <Sheet
          title="Theme"
          onClose={close}
          options={(Object.keys(THEME_LABELS) as ThemeMode[]).map(k => ({
            label: THEME_LABELS[k],
            detail: k === 'system' ? "Follows your phone's dark theme setting" : undefined,
            selected: s.theme === k,
            onPress: pick(() => settingsStore.set({ theme: k })),
          }))}
        />
      ) : null}
      {sheet === 'signOut' ? (
        <Sheet title="Sign out?" subtitle={`You will need to sign in to ${serverName} again to watch from it.`} onClose={close}>
          <View style={styles.confirm}>
            <Btn label="Cancel" kind="text" onPress={close} />
            <Btn
              label="Sign out"
              kind="filled"
              onPress={() => {
                close();
                onSignOut();
              }}
            />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: space.xl, marginBottom: space.s, marginLeft: space.l },
  labelText: { textTransform: 'uppercase', letterSpacing: 0.8 },
  group: { borderRadius: radius.m, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: space.l },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.l },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  confirm: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.s, paddingHorizontal: space.xl, paddingTop: space.l },
});
